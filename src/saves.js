import {Quaternion} from 'three';
import {V} from './models.js';
import {animal} from './life.js';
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
    ponds:ponds.map(p=>p.points?{erase:p.erase,points:p.points.map(array)}:array(p)),
    items:planet.items.map(i=>{
      if(originals.has(i))return originals.get(i);
      if(i.asset.line)return [i.id,i.asset.name,i.asset.line.map(array)];
      return [i.id,i.asset.index,array(i.point),i.orientation.toArray()];
    })
  };
}
export function restore(planet,data,importing=false){
  if(!data||data.version!==1)throw Error('Unsupported world save');
  if(typeof data.blank!=='boolean'||!Number.isSafeInteger(data.next)||data.next<0)throw Error('Invalid world');
  const unit=(a,size=3)=>Array.isArray(a)&&a.length===size&&a.every(Number.isFinite)&&Math.abs(Math.hypot(...a)-1)<.001;
  for(const p of data.ponds){
    if(p.points?(!p.points.length||!p.points.every(n=>unit(n))||typeof p.erase!=='boolean'):!unit(p))throw Error('Invalid shoreline');
  }
  const path=data.path?new Float32Array(Uint8Array.from(atob(data.path),c=>c.charCodeAt(0)).buffer):null;
  if(path&&(!path.every(Number.isFinite)||path.length!==planet.land.geometry.attributes.land.count))throw Error('Invalid path grid');
  const ponds=data.ponds.map(p=>p.points?{erase:p.erase,points:p.points.map(vector)}:vector(p));
  const terrain={ponds,path};
  // Reconstruct terrain-bound runs against their own world before changing the scene.
  const items=data.items.map(row=>{
    if(typeof row==='number')return planet.starter[row];
    const [id,key,point,q]=row;
    if(typeof key==='string'){
      if(!['Fence','Jetty'].includes(key)||!point.every(n=>unit(n)))throw Error('Invalid structure');
      return planet.structure.call({blank:data.blank,terrain},key,point.map(vector),id);
    }
    const a=planet.assets[key];
    if(!Number.isInteger(key)||!a||!unit(q,4)||point.length!==3||!point.every(Number.isFinite)||
      Math.abs(Math.hypot(...point)-10)>1||planet.theme&&animal(a.name)&&!planet.theme.animals.includes(a.name))
      throw Error('Invalid object');
    return pose(id,planet.assets[key],vector(point),new Quaternion().fromArray(q));
  });
  if(items.some(i=>!i||!Number.isFinite(i.point.lengthSq())))throw Error('Invalid item');
  if(new Set(items.map(i=>i.id)).size!==items.length||items.some(i=>!Number.isSafeInteger(i.id)||i.id<0||i.id>=data.next))
    throw Error('Invalid object IDs');
  if(importing){
    planet.next=Math.max(data.next,planet.next);
    planet.commit(items,data.blank,terrain);
    return;
  }
  planet.next=data.next;
  planet.apply(items,data.blank,terrain);
}

// Browser storage is scoped to this origin. The desktop host supplies an
// isolated file store so rebuilding or moving the application keeps the saves.
export function storage(native,report){
  const prefix='littleOrbit.v1.';
  function read(key){
    try{
      const value=native?window.orbitFiles[key]:localStorage.getItem(prefix+key);
      return value?JSON.parse(value):null;
    }catch(error){report(error);return null}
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
  return {read,write};
}
