import {Color,MathUtils} from 'three';
import {V} from './models.js';

export const sculptTools=['Raise','Lower','Smooth','Flatten'];
export const paintTools=['Grass paint','Dirt','Sand','Stone','Seasonal'];
export const landscapeTools=[...sculptTools,...paintTools];
export const seasonalName=theme=>theme?.ice?'Snow':theme?.decor?'Leaves':theme?.canopy?'Blossom':'Clover';
export function palette(theme){
  const winter=theme?.ice;
  return [null,new Color(winter?0xa99286:0xaa6842),new Color(winter?0xeadac1:0xf4ce88),
    new Color(winter?0x9eacc2:0x888788),new Color(winter?0xffffff:theme?.decor?0xe58c36:theme?.canopy?0xffadc1:0x53aa54)];
}

// Shared cube lattice. Adjacent faces address the same edge and corner samples.
// Millimetres keep history bounded and bilinear lookup is constant time.
const N=40,W=N+1;
export const reliefCount=6*N*N+2;
let lattice;
function createLattice(){
  const faces=[],ids=new Map(),points=[],neighbors=[];
  for(let f=0;f<6;f++){
    const face=new Uint16Array(W*W);
    faces.push(face);
    for(let j=0;j<=N;j++)for(let i=0;i<=N;i++){
      const xyz=[];
      xyz[f%3]=f<3?N:0;xyz[(f+1)%3]=i;xyz[(f+2)%3]=j;
      const key=xyz.join(',');
      if(!ids.has(key)){
        ids.set(key,points.length);
        points.push(V(...xyz).addScalar(-N/2).normalize());neighbors.push(new Set());
      }
      const k=j*W+i,id=face[k]=ids.get(key);
      for(const prev of [i?face[k-1]:id,j?face[k-W]:id])if(prev!==id){
        neighbors[id].add(prev);neighbors[prev].add(id);
      }
    }
  }
  return {faces,points,neighbors};
}
export function offsetAt(n,relief){
  if(!relief)return 0;
  const {x,y,z}=n,ax=Math.abs(x),ay=Math.abs(y),az=Math.abs(z);
  const axis=ax>=ay&&ax>=az?0:ay>=az?1:2;
  const d=axis===0?x:axis===1?y:z;
  const face=(lattice??=createLattice()).faces[axis+(d<0?3:0)];
  const mul=N*.5/Math.abs(d);
  const u=(axis===0?y:axis===1?z:x)*mul+N*.5,v=(axis===0?z:axis===1?x:y)*mul+N*.5;
  const i=MathUtils.clamp(Math.floor(u),0,N-1),j=MathUtils.clamp(Math.floor(v),0,N-1);
  const a=u-i,b=v-j,k=j*W+i;
  return ((1-b)*((1-a)*relief[face[k]]+a*relief[face[k+1]])+
    b*((1-a)*relief[face[k+W]]+a*relief[face[k+W+1]]))*.001;
}
export const liftAt=(n,relief,bank)=>offsetAt(n,relief)*MathUtils.smoothstep(bank,.08,1.6);

// Use the strongest pass per sample, independent of pointer event frequency.
export function landscapeStroke(terrain,tool,radius,strength,directions,baseHeight){
  const paint=paintTools.indexOf(tool),painting=paint>=0;
  const {points,neighbors}=lattice??=createLattice();
  const samples=painting?directions:points,key=painting?'paint':'relief';
  const original=terrain[key]||new (painting?Uint8Array:Int16Array)(samples.length);
  const values=original.slice(),weights=new Float32Array(values.length);
  let last,level,dirty=false;
  function add(n){
    if(!last){
      last=n;level=baseHeight(n)+offsetAt(n,terrain.relief);
    }
    const delta=n.clone().sub(last),len=delta.lengthSq(),v=V();
    const span=radius*.1;
    for(let i=0;i<samples.length;i++){
      const p=samples[i];
      if(p.distanceToSquared(last)>2*(len+span*span))continue;
      v.subVectors(p,last);
      if(len)v.addScaledVector(delta,-MathUtils.clamp(v.dot(delta)/len,0,1));
      const d=v.length()/span;
      if(d>=1)continue;
      const w=strength*(1-MathUtils.smoothstep(d,.14,1));
      if(w<=weights[i])continue;
      weights[i]=w;
      if(painting){
        const alpha=original[i]>>3;
        const amount=Math.round(paint===0?alpha*(1-w):original[i]%8===paint?alpha+(31-alpha)*w:31*w);
        if(paint&&amount===0)continue;
        values[i]=amount?amount*8+(paint||original[i]%8):0;
      }else{
        const base=baseHeight(p),current=original[i]*.001;
        let target=current;
        if(tool==='Flatten')target=level-base;
        else if(tool==='Smooth'){
          let sum=0;
          for(const j of neighbors[i])sum+=baseHeight(points[j])+original[j]*.001;
          target=sum/neighbors[i].size-base;
        }else target+=(tool==='Raise'?1:-1)*Math.min(.55,radius*.42);
        values[i]=Math.round(1000*MathUtils.clamp(current+(target-current)*w,-.72,1.75));
      }
      dirty||=values[i]!==original[i];
    }
    const start=last;last=n;
    return {start,end:n,radius:radius+1};
  }
  return {add,key,values,get dirty(){return dirty}};
}
