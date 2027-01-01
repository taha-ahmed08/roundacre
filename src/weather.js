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

// One optional, unlit batch anchored to flowering plants. No shadow casters.
export function insects(planet,night){
  const sites=planet.items.filter(i=>['Flower','Lavender','Sunflower','Shrub','Vegetable garden','Crop field','Reeds'].includes(i.asset.name));
  if(!sites.length)return null;
  const count=Math.min(night?24:12,sites.length),rand=random(5789);
  const geo=new T.BufferGeometry(),size=night?1:6;
  const pos=new T.BufferAttribute(new Float32Array(count*size*3),3);
  const colors=new T.BufferAttribute(new Float32Array(count*size*3),3);
  geo.setAttribute('position',pos);geo.setAttribute('color',colors);
  const node=night?new T.Points(geo,new T.PointsMaterial({size:.117,vertexColors:true,transparent:true,depthWrite:false,blending:T.AdditiveBlending})):
    new T.Mesh(geo,new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true}));
  node.frustumCulled=false;planet.world.add(node);
  const bugs=Array.from({length:count},(_,i)=>{
    const plant=sites[Math.floor(i*sites.length/count)];
    const up=plant.point.clone().normalize(),side=V().crossVectors(up,Math.abs(up.y)>.9?V(1):V(0,1)).normalize();
    const along=V().crossVectors(side,up);
    if(!night){
      const c=new T.Color([0xff9237,0xffea83,0xff9fba][i%3]);
      for(let k=0;k<6;k++)colors.setXYZ(i*6+k,c.r,c.g,c.b);
    }
    return {point:plant.point,up,side,along,phase:rand(0,6.28),rate:rand(.54,1.24)};
  });
  const v=V(),tip=V();
  return {node,tick(time){
    for(let i=0;i<count;i++){
      const {point,up,side,along,phase,rate}=bugs[i],t=time*rate+phase;
      v.copy(point).addScaledVector(up,1.04+.23*Math.sin(2*t)).addScaledVector(side,.77*Math.cos(t)).addScaledVector(along,.46*Math.sin(t));
      if(night){
        const intensity=.08+.92*(.5+.5*Math.sin(2.6*t))**3;
        colors.setXYZ(i,intensity,intensity*.89,intensity*.22);
        v.toArray(pos.array,i*3);
      }else{
        const flap=.11*Math.sin(time*11+phase);
        for(let k=0;k<2;k++){
          const j=(6*i+k*3)*3;
          tip.copy(v).addScaledVector(along,-.105).toArray(pos.array,j);
          tip.copy(v).addScaledVector(along,.11).toArray(pos.array,j+3);
          tip.copy(v).addScaledVector(side,k?.162:-.162).addScaledVector(up,flap).toArray(pos.array,j+6);
        }
      }
    }
    pos.needsUpdate=true;if(night)colors.needsUpdate=true;
  },dispose(){planet.world.remove(node);geo.dispose();node.material.dispose()}};
}
