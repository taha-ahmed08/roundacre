import {random,V,basis} from './models.js';
import {lakes,paths,shore,trail,height} from './terrain.js';
import {moveTo,turnBy,collision} from './world.js';

// Sample uniformly on the sphere. Work from large landmarks down to ground
// cover so that tiny details never crowd out the village.
export function generate(planet,seed=Math.random()*4294967296){
  const rand=random(seed),pick=list=>list[Math.floor(rand(0,list.length))],items=[];
  const bank=new Map();
  for(const asset of planet.assets){
    if(!bank.has(asset.name))bank.set(asset.name,[]);
    bank.get(asset.name).push(asset);
  }
  function anywhere(){
    const y=rand(-1,1),r=Math.sqrt(1-y*y),a=rand(0,Math.PI*2);
    return V(r*Math.cos(a),y,r*Math.sin(a));
  }
  function near(n,r){
    const a=rand(0,Math.PI*2),d=Math.sqrt(rand())*r;
    return V(d*Math.cos(a),0,d*Math.sin(a)).applyMatrix4(basis(n,0,1,10)).normalize();
  }
  function place(name,n,face=null){
    const asset=pick(bank.get(name)),r=asset.radius;
    const water=['Duck','Lily pad','Ripple'].includes(name);
    const s=shore(n);
    if(water?s> -r-.1:s<r+.15)return;
    if(!water&&!face&&trail(n)<r*.74)return;
    const point=n.clone().multiplyScalar(height(n));
    if(!['Grass','Flower','Ripple'].includes(name)&&items.some(i=>
      point.distanceToSquared(i.point)<(r+i.asset.radius+.12)**2))return;
    let obj=moveTo(planet.fresh(asset),{point,normal:n});
    let angle=rand(0,6.283);
    if(face){
      const front=V(0,0,1).applyMatrix4(basis(asset.up,asset.yaw)).applyQuaternion(obj.orientation);
      angle=Math.atan2(V().crossVectors(front,face).dot(n),front.dot(face));
    }
    obj=turnBy(obj,angle);
    if(collision(obj,items))return;
    items.push(obj);
    return obj;
  }
  for(const path of paths){
    for(let i=0;i<45;i++){
      const j=Math.floor(rand(1,path.length-1)),p=path[j];
      const side=V().crossVectors(p,path[j+1]).normalize().multiplyScalar(rand()<.5?-1:1);
      const n=p.clone().addScaledVector(side,rand(.245,.31)).normalize();
      if(trail(n)<1.25||items.some(i=>i.up.distanceTo(n)<.61))continue;
      if(place('Cottage',n,p))break;
    }
  }
  for(let i=0;i<65&&items.filter(o=>o.asset.name==='Windmill').length<2;i++){
    const n=anywhere();
    if(trail(n)<1.8)place('Windmill',n);
  }
  for(const lake of lakes){
    for(let j=0;j<4;j++)place('Duck',near(lake.center,1.55));
    for(let j=0;j<22;j++)place(j%3?'Ripple':'Lily pad',near(lake.center,3));
  }
  for(let j=0;j<19;j++){
    const n=anywhere(),kind=pick(['Cow','Sheep','Hen']);
    for(let k=0;k<5;k++)place(kind,near(n,2.3));
  }
  for(let i=0;i<33;i++){
    const n=anywhere(),kind=pick(['Pine','Pine','Apple tree','Tree','Cherry tree']);
    for(let k=0;k<8;k++)place(k%4?kind:'Pine',near(n,2.8));
  }
  for(let i=0;i<275;i++)place(pick(['Rock','Shrub']),anywhere());
  for(let i=0;i<120;i++){
    const n=anywhere();
    for(let j=0;j<6;j++)place('Flower',near(n,.68));
  }
  for(let i=0;i<1200;i++)place('Grass',anywhere());
  return items;
}
