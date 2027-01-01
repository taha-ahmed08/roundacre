import {Color} from 'three';
import {animal} from './life.js';
import {isVillager} from './residents.js';

export function limits({name}){
  if(['Fence','Jetty','Ripple'].includes(name))return [1,1];
  if(animal(name)||isVillager(name))return [.8,1.25];
  if(['Bridge','Rowboat','Lily pad','Reeds'].includes(name))return [.75,1.2];
  if(['Cottage','Windmill','Barn','Greenhouse','Rose cottage','Log cabin','Gazebo'].includes(name))return [.7,1.3];
  if(['Grass','Flower','Pebble','Lantern','Sunflower','Lavender'].includes(name))return [.6,2];
  return [.65,1.55];
}

// A customized template shares the source buffers, animation and part ranges.
export function customize(asset,values={}){
  const base=asset.base||asset;
  const [min,max]=limits(base);
  if(!values||typeof values!=='object'||Array.isArray(values))throw Error('Invalid appearance');
  const {scale=1,...tints}=values;
  if(!Number.isFinite(scale)||scale<min||scale>max)throw Error('Invalid scale');
  if(Object.keys(tints).length){
    // Build lazy templates before validating their tagged material regions.
    void base.source;
    for(const [key,value] of Object.entries(tints)){
      if(!Object.hasOwn(base.regions||{},key)||typeof value!=='string'||!/^#[a-f0-9]{6}$/i.test(value))
        throw Error('Invalid colour');
    }
  }
  if(scale===1&&!Object.keys(tints).length)return base;
  return {...base,base,appearance:{scale,...tints},scale,radius:base.radius*scale};
}

export function paintRegions(asset,colors,offset){
  const paint=new Color();
  for(const [key,region] of Object.entries(asset.regions||{})){
    if(!asset.appearance[key])continue;
    paint.set(asset.appearance[key]);
    for(const [start,end] of region.ranges){
      for(let j=offset+start;j<offset+end;j+=3){
        const shade=.72+.28*Math.max(colors[j],colors[j+1],colors[j+2]);
        colors[j]=paint.r*shade;colors[j+1]=paint.g*shade;colors[j+2]=paint.b*shade;
      }
    }
  }
}
