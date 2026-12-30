import {Quaternion} from 'three';
import {V} from './models.js';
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
export function restore(planet,data){
  if(!data||data.version!==1)throw Error('Unsupported world save');
  const path=data.path?new Float32Array(Uint8Array.from(atob(data.path),c=>c.charCodeAt(0)).buffer):null;
  if(path&&path.length!==planet.land.geometry.attributes.land.count)throw Error('Invalid path grid');
  const ponds=data.ponds.map(p=>p.points?{erase:p.erase,points:p.points.map(vector)}:vector(p));
  const terrain={ponds,path};
  // Reconstruct terrain-bound runs against their own world before changing the scene.
  const items=data.items.map(row=>{
    if(typeof row==='number')return planet.starter[row];
    const [id,key,point,q]=row;
    if(typeof key==='string')return planet.structure.call({blank:data.blank,terrain},key,point.map(vector),id);
    return pose(id,planet.assets[key],vector(point),new Quaternion().fromArray(q));
  });
  if(items.some(i=>!i||!Number.isFinite(i.point.lengthSq())))throw Error('Invalid item');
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
