import {reliefCount} from './landscape.js';
import {Quaternion} from 'three';
import {V} from './models.js';
import {customize} from './appearance.js';
import {pose} from './world.js';

const vector=a=>V().fromArray(a);
const array=n=>n.toArray();
function encode(path){
  const bytes=new Uint8Array(path.buffer,path.byteOffset,path.byteLength);
  let s='';
  for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));
  return btoa(s);
}
export function serialize(planet){
  const originals=new Map(planet.starter.map((item,i)=>[item,i]));
  const {ponds,path}=planet.terrain;
  return {
    version:1,blank:planet.blank,next:planet.next,
    path:path&&encode(path),
    ...(planet.terrain.falls?.length?{falls:planet.terrain.falls.map(array)}:{}),
    ...(planet.terrain.relief?{relief:encode(planet.terrain.relief)}:{}),
    ...(planet.terrain.paint?{paint:encode(planet.terrain.paint)}:{}),
    ponds:ponds.map(p=>p.points?{erase:p.erase,points:p.points.map(array),...(p.width===undefined?{}:{width:p.width})}:array(p)),
    items:planet.items.map(i=>{
      if(originals.has(i))return originals.get(i);
      if(i.asset.line)return [i.id,i.asset.name,i.asset.line.map(array)];
      const row=[i.id,i.asset.index,array(i.point),i.orientation.toArray()];
      if(i.asset.appearance)row.push(i.asset.appearance);
      return row;
    })
  };
}
export function restore(planet,data,importing=false){
  if(!data||data.version!==1)throw Error('Unsupported world save');
  if(typeof data.blank!=='boolean'||!Number.isSafeInteger(data.next)||data.next<0)throw Error('Invalid world');
  if(importing)checkBudget(planet,data);
  const unit=(a,size=3)=>Array.isArray(a)&&a.length===size&&a.every(Number.isFinite)&&Math.abs(Math.hypot(...a)-1)<.001;
  for(const p of data.ponds){
    if(p.width!==undefined&&(!Number.isFinite(p.width)||p.width<.6||p.width>1.6))throw Error('Invalid brush width');
    if(p.points?(!p.points.length||!p.points.every(n=>unit(n))||typeof p.erase!=='boolean'):!unit(p))throw Error('Invalid shoreline');
  }
  if(data.path!=null&&(typeof data.path!=='string'||data.path.length!==Math.ceil(planet.land.geometry.attributes.land.count*4/3)*4))
    throw Error('Invalid path length');
  const path=data.path?new Float32Array(Uint8Array.from(atob(data.path),c=>c.charCodeAt(0)).buffer):null;
  if(path&&(!path.every(Number.isFinite)||path.length!==planet.land.geometry.attributes.land.count))throw Error('Invalid path grid');
  const ponds=data.ponds.map(p=>p.points?{erase:p.erase,points:p.points.map(vector),...(p.width===undefined?{}:{width:p.width})}:vector(p));
  const terrain={ponds,path};
  for(const [key,Type,count] of [['relief',Int16Array,reliefCount],['paint',Uint8Array,planet.land.geometry.attributes.land.count]]){
    if(data[key]===undefined)continue;
    if(typeof data[key]!=='string'||data[key].length!==Math.ceil(count*Type.BYTES_PER_ELEMENT/3)*4)throw Error('Invalid landscape length');
    const values=new Type(Uint8Array.from(atob(data[key]),c=>c.charCodeAt(0)).buffer);
    if(values.length!==count||!values.every(x=>key==='paint'?x===0||x%8>=1&&x%8<=4:x>=-720&&x<=1750))throw Error('Invalid landscape');
    terrain[key]=values;
  }
  if(data.falls!==undefined){
    if(!Array.isArray(data.falls)||data.falls.length>8||!data.falls.every(n=>unit(n)))throw Error('Invalid waterfall');
    terrain.falls=data.falls.map(vector);
  }
  // Reconstruct terrain-bound runs against their own world before changing the scene.
  const items=data.items.map(row=>{
    if(typeof row==='number')return planet.starter[row];
    const [id,key,point,q]=row;
    if(typeof key==='string'){
      if(!['Fence','Jetty'].includes(key)||!Array.isArray(point)||point.length<2||!point.every(n=>unit(n)))throw Error('Invalid structure');
      return planet.structure.call({blank:data.blank,terrain},key,point.map(vector),id);
    }
    const a=planet.assets[key];
    if(!Number.isInteger(key)||!a||!unit(q,4)||point.length!==3||!point.every(Number.isFinite)||
      Math.abs(Math.hypot(...point)-10)>(terrain.relief?2.6:1))
      throw Error('Invalid object');
    return pose(id,customize(a,row[4]),vector(point),new Quaternion().fromArray(q));
  });
  if(items.some(i=>!i||!Number.isFinite(i.point.lengthSq())))throw Error('Invalid item');
  if(new Set(items.map(i=>i.id)).size!==items.length||items.some(i=>!Number.isSafeInteger(i.id)||i.id<0||i.id>=data.next))
    throw Error('Invalid object IDs');
  if(importing){
    if(items.reduce((sum,i)=>sum+i.asset.vertices,0)>2000000)throw Error("World exceeds import complexity limits");
    planet.next=Math.max(data.next,planet.next);
    planet.commit(items,data.blank,terrain);
    return;
  }
  planet.next=data.next;
  planet.apply(items,data.blank,terrain);
}

// Browser storage is scoped to this origin. The desktop host supplies an
// isolated file store so rebuilding or moving the application keeps the saves.
export function storage(native,report,corrupt=report){
  const prefix='littleOrbit.v1.';
  function read(key){
    try{
      const value=native?window.orbitFiles[key]:localStorage.getItem(prefix+key);
      return value?JSON.parse(value):null;
    }catch(error){if(error instanceof SyntaxError)corrupt(error);else report(error);return null}
  }
  function write(key,data){
    try{
      const value=JSON.stringify(data);
      if(native){
        window.webkit.messageHandlers.save.postMessage({key,value});
        window.orbitFiles[key]=value;
      }else localStorage.setItem(prefix+key,value);
    }catch(error){report(error);return false}
    return true;
  }
  // The host supplies records on demand. Never cache inactive world bodies.
  async function load(id){
    if(native)return window.webkit.messageHandlers.worldRead.postMessage(id);
    return {[id]:localStorage.getItem(prefix+id),[id+'-backup']:localStorage.getItem(prefix+id+'-backup')};
  }
  function saveRecord(key,value,previous){
    if(native)return window.webkit.messageHandlers.worldSave.postMessage({key,value,previous});
    if(previous)localStorage.setItem(prefix+key+'-backup',previous);
    localStorage.setItem(prefix+key,value);
    return true;
  }
  async function remove(id){
    if(native)await window.webkit.messageHandlers.worldSave.postMessage({key:id,remove:true});
    for(const key of [id,id+'-backup','view-'+id,'thumb-'+id]){
      if(native)delete window.orbitFiles[key];
      else localStorage.removeItem(prefix+key);
    }
  }
  return {read,write,load,saveRecord,remove};
}

export function readView(view,report){
  const unit=(a,n)=>Array.isArray(a)&&a.length===n&&a.every(Number.isFinite)&&Math.abs(Math.hypot(...a)-1)<.001;
  if(view&&unit(view.orientation,4)&&unit(view.top,3)&&['Orbit','Free','X','Y','Z'].includes(view.mode)
    &&[view.cx,view.cy,view.scale].every(Number.isFinite)&&view.cx>=0&&view.cx<=1&&view.cy>=0&&view.cy<=1
    &&view.scale>=.55&&view.scale<=3.2)return view;
  if(view!=null)report(new Error('Invalid framing, using default view'));
  return {cx:.5,cy:.5,scale:1,orientation:[0,0,0,1],top:[0,1,0],mode:'Orbit'};
}

// Only external imports have budgets. Existing local worlds remain readable.
export async function readImport(file){
  if(file.size>16*1024*1024)throw Error('World exceeds 16 MiB');
  return JSON.parse(await file.text());
}
function checkBudget(planet,data){
  const reject=()=>{throw Error('World exceeds import complexity limits')};
  if(!Array.isArray(data.items)||!Array.isArray(data.ponds)||data.items.length>10000)reject();
  let water=0,vertices=0,samples=0;
  for(const p of data.ponds){
    water+=p.points?.length??1;
    if(water>8192)reject();
  }
  for(const row of data.items){
    if(typeof row==='number')vertices+=planet.starter[row]?.asset.vertices??0;
    else if(Array.isArray(row)&&typeof row[1]==='string'){
      const line=row[2];
      if(!Array.isArray(line)||line.length>20000)reject();
      for(let i=0;i<line.length;i++){
        const n=line[i];
        if(!Array.isArray(n)||n.length!==3||!n.every(Number.isFinite))reject();
        samples+=i?Math.max(1,Math.ceil(vector(n).distanceTo(vector(line[i-1]))*40)):1;
        if(samples>20000)reject();
      }
    }else if(Array.isArray(row)&&Number.isInteger(row[1]))vertices+=planet.assets[row[1]]?.vertices??0;
    if(vertices>2000000)reject();
  }
}

// Serialize writes. An older acknowledgement cannot clear a later edit.
export function worldWriter(snapshot,write,report){
  let revision=0,confirmed=0,pending;
  const dirty=()=>revision!==confirmed;
  async function drain(){
    try{
      while(dirty()){
        const version=revision;
        if(!await write(snapshot()))throw Error('World write failed');
        confirmed=version;
      }
      return true;
    }catch(error){report(error);return false}
  }
  function flush(){
    if(!dirty())return true;
    return pending??=drain().finally(()=>{pending=null});
  }
  return {dirty,flush,change(){revision++;return flush()}};
}

export function loadSeason(planet,key,files,report){
  for(const name of [key,key+'-backup']){
    const value=files[name];
    if(value==null)continue;
    try{
      restore(planet,JSON.parse(value));
      return {value,recovered:name!==key};
    }catch(error){report(error)}
  }
  return {value:null,recovered:false};
}
