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
  if(end.distanceTo(posts.at(-1))<.005)return null;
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

// A shared cross section at each bend keeps adjoining plank edges together.
// Build in planet coordinates so there is no preferred compass direction.
export function boardwalk(planet,line){
  if(line.length<2)return null;
  const m=new Model(),centers=[],shadows=[];
  const nodes=[line[0]];
  for(let i=1;i<line.length;i++){
    const a=nodes.at(-1),steps=Math.ceil(a.distanceTo(line[i])*40);
    for(let j=1;j<=steps;j++)nodes.push(a.clone().lerp(line[i],j/steps).normalize());
  }
  if(nodes.length<2)return null;
  let prev,travel=0;
  for(let i=0;i<nodes.length;i++){
    const n=nodes[i];
    const dir=V().subVectors(nodes[i+1]||n,nodes[i-1]||n);
    if(dir.lengthSq()<1e-10)dir.subVectors(n,nodes[i-1]);
    const side=V().crossVectors(n,dir).normalize();
    // Keep the uphill edge above the bank when following a shoreline.
    let h=height(n,waterDistance(n,planet.blank,planet.terrain.ponds));
    for(const sign of [-1,1]){
      const rim=n.clone().addScaledVector(side,.045*sign).normalize();
      h=Math.max(h,height(rim,waterDistance(rim,planet.blank,planet.terrain.ponds))-.09);
    }
    const c=n.clone().multiplyScalar(h+.19);
    const edge=[-1,1].map(k=>c.clone().addScaledVector(side,k*.45));
    if(prev){
      travel+=c.distanceTo(prev.c);
      // Warp each box into the two end frames of this plank.
      const first=m.positions.length;
      m.box(i%4?0xcb874d:0xebac61,0,0,0,1,1,1);
      for(let j=first;j<m.positions.length;j+=3){
        const [x,y,z]=m.positions.slice(j,j+3),k=x>0?1:0;
        const p=z>0?edge[k]:prev.edge[k],other=z>0?prev.edge[k]:edge[k];
        p.clone().lerp(other,.022).addScaledVector(z>0?n:prev.n,y*.12).toArray(m.positions,j);
      }
    }
    if(!i||travel>=1.28||i===nodes.length-1&&travel>.52){
      for(const p of edge)m.beam(0x925332,p.clone().addScaledVector(n,-.58).toArray(),p.clone().addScaledVector(n,.21).toArray(),.15,.15,true);
      shadows.push({n,r2:.004,strength:.45});travel=0;
    }
    // cap joins for perpendicular extensions
    if(!i||i===nodes.length-1)m.beam(0xb97440,c.clone().addScaledVector(n,-.065).toArray(),c.clone().addScaledVector(n,.052).toArray(),1,1,true);
    centers.push(c);prev={c,edge,n};
  }
  return {source:m.mesh().geometry,centers,shadows};
}
