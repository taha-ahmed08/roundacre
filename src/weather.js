import * as T from 'three';
import {random,V} from './models.js';
import {height,waterDistance} from './terrain.js';

// Planet-local coordinates keep depth testing and orbital transforms shared.
export function precipitation(planet,type){
  if(type==='Off')return null;
  const rain=type==='Rain',leaves=type==='Falling leaves',rand=random(917);
  const trees=planet.items.filter(i=>['Pine','Tree','Apple tree','Cherry tree'].includes(i.asset.name));
  if(leaves&&!trees.length)return null;
  const count=leaves?Math.min(46,trees.length*3):rain?190:136;
  const positions=new T.BufferAttribute(new Float32Array(count*(rain?6:3)),3);
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',positions);
  const material=rain?new T.LineBasicMaterial({color:0xbfeaff}):
    new T.PointsMaterial({size:leaves?.19:.105,color:leaves?0xffa335:0xffffff});
  material.transparent=true;material.depthWrite=false;material.opacity=rain?.52:.82;
  const node=rain?new T.LineSegments(geometry,material):new T.Points(geometry,material);
  node.frustumCulled=false;planet.world.add(node);
  const drops=Array.from({length:count},(_,i)=>{
    const y=rand(-1,1),a=rand(0,6.283),r=Math.sqrt(1-y*y);
    const n=leaves?trees[i%trees.length].point.clone().normalize():V(r*Math.sin(a),y,r*Math.cos(a));
    const side=V().crossVectors(n,Math.abs(n.y)>.9?V(1):V(0,1)).normalize().applyAxisAngle(n,rand(0,6.283));
    if(leaves)n.addScaledVector(side,rand(.06,.12)).normalize();
    const base=height(n,waterDistance(n,planet.blank,planet.terrain.ponds));
    return {n,side,base,phase:rand(),rate:rain?rand(.85,1.5):rand(.14,.26),span:rand(1.6,3.05)};
  });
  const v=V();
  return {node,tick(t){
    drops.forEach(({n,side,base,phase,rate,span},i)=>{
      const u=(phase+t*rate)%1,d=base+span*(1-u)-.04;
      v.copy(n);
      if(leaves)v.addScaledVector(side,.036*Math.sin(u*8+phase*6)+.04*u).normalize();
      v.multiplyScalar(d).toArray(positions.array,i*(rain?6:3));
      if(rain)v.addScaledVector(n,.27).toArray(positions.array,i*6+3);
    });
    positions.needsUpdate=true;
  },dispose(){planet.world.remove(node);geometry.dispose();material.dispose()}};
}
