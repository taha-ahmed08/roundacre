import {Model,basis,V,pi} from './models.js';
import {height,waterDistance} from './terrain.js';

// Follow the sampled arc at roughly one post per world unit, retaining corners.
export function fenceRun(planet,line){
  if(line.length<2)return null;
  const posts=[line[0]];
  for(let i=1;i<line.length-1;i++){
    const prev=posts.at(-1),p=line[i],distance=p.distanceTo(prev);
    const bend=V().subVectors(p,prev).angleTo(V().subVectors(line[i+1],p));
    if(distance>.096||distance>.043&&bend>.6)posts.push(p);
  }
  let end=line.at(-1);
  const closed=posts.length>=3&&end.distanceTo(posts[0])<.085;
  if(closed)end=posts[0];
  if(posts.length>1&&end.distanceTo(posts.at(-1))<.04)posts.pop();
  if(end.distanceTo(posts.at(-1))<.032)return null;
  posts.push(end);
  const m=new Model(),centers=[],shadows=[];
  let previous;
  for(const n of posts){
    const h=height(n,waterDistance(n,planet.blank,planet.terrain.ponds));
    const point=n.clone().multiplyScalar(h);
    if(previous){
      for(const y of [.24,.65]){
        const a=previous.clone().addScaledVector(previous.clone().normalize(),y);
        const b=point.clone().addScaledVector(n,y);
        m.beam(0xf1bc76,a.toArray(),b.toArray(),.134);
      }
      centers.push(previous.clone().lerp(point,.5));
    }
    centers.push(point);
    if(!previous||n!==posts[0]){
      const frame=basis(n,0,1,h);
      if(Math.abs(n.y)>.999999)frame.makeRotationX(n.y>0?0:pi).setPosition(point);
      m.group(frame,()=>{
        m.box(0xc68448,0,.354,0,.182,1.02,.19);
        m.tube(0xe5a96a,0,.898,0,.151,.072,.118,4,0,pi/4);
      });
      shadows.push({n,r2:.002304,strength:.53});
    }
    previous=point;
  }
  const source=m.mesh().geometry;
  return {source,centers,shadows,closed};
}
