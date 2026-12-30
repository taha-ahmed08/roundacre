import {random,V,basis} from './models.js';
import {lakes,shore,height} from './terrain.js';
import {moveTo,turnBy,collision} from './world.js';

// Sample uniformly on the sphere. Work from large landmarks down to ground
// cover so that tiny details never crowd out the village.
export function generate(planet,seed=Math.random()*4294967296,route=[]){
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
  // A meandering lane climbs from the near pond into the pasture.
  const slope=rand(.38,.54),village=rand()>.42, bend=rand(-.12,.17),bias=rand(-.055,.055);
  const lane=[];
  for(let j=0;j<=96;j++){
    const t=j/96;
    const n=V(-.065+t*slope+bias+bend*Math.sin(t*5),-.27+t*1.05,1).normalize();
    if(shore(n)>.32)lane.push(n);
  }
  route.push(...lane);
  function trail(n){
    let nearest=Infinity;
    for(const p of route)nearest=Math.min(nearest,p.distanceToSquared(n));
    return Math.sqrt(nearest)*10-.41;
  }
  function place(name,n,face=null){
    const asset=pick(bank.get(name)),r=asset.radius;
    const water=['Duck','Lily pad'].includes(name);
    const s=shore(n);
    if(water?s> -r-.1:s<r+.15)return;
    if(!water&&!face&&trail(n)<r*.74)return;
    const point=n.clone().multiplyScalar(height(n));
    if(!['Grass','Flower'].includes(name)&&items.some(i=>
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
  function lot(kind,t,sign){
    const j=Math.floor(t*(lane.length-1)),p=lane[j];
    const side=V().crossVectors(p,lane[j+1]).normalize().multiplyScalar(sign);
    const n=p.clone().addScaledVector(side,rand(.285,.35)).normalize();
    if(trail(n)<1.85||!place(kind,n,p))return false;
    for(let k=1;k<=12;k++)route.push(p.clone().lerp(n,k/12).normalize());
    return true;
  }
  const lots=village?[[.66,1],[.28,-1],[.9,-1],[.17,1]]:[[.68,1]];
  for(const [t,side] of lots){
    for(let i=0;i<12;i++)if(lot('Cottage',t+rand(-.065,.065),side))break;
  }
  if(village&&rand()<.68)lot('Windmill',.52,-1);
  if(!items.length)lot('Cottage',.82,-1);
  const animals=planet.theme?.animals||['Cow','Sheep','Hen','Duck'];
  const landAnimals=animals.filter(name=>name!=='Duck');
  for(const lake of lakes){
    // Offset planting pockets hug one side of each pond.
    const azimuth=rand(0,Math.PI*2);
    for(let i=0;i<9;i++){
      const angle=azimuth+rand(-.7,.7);
      const n=lake.center.clone().addScaledVector(lake.x,lake.w*.1*Math.cos(angle))
        .addScaledVector(lake.y,lake.h*.1*Math.sin(angle)).normalize();
      if(shore(n)>.43&&shore(n)<.85)place('Reeds',n);
    }
    if(animals.includes('Duck'))for(let j=0;j<2;j++)place('Duck',near(lake.center,1.55));
    for(let j=0;j<8;j++)place('Lily pad',near(lake.center,3));
  }
  for(let j=0;j<(village?10:7);j++){
    const n=anywhere(),kind=landAnimals[j%landAnimals.length];
    for(let k=0;k<3;k++)place(kind,near(n,2.3));
  }
  for(const name of animals){
    for(let k=0;k<120&&!items.some(i=>i.asset.name===name);k++)
      place(name,name==='Duck'?near(pick(lakes).center,1.3):anywhere());
  }
  for(const name of planet.theme?.decor||[])for(let i=0;i<16;i++)place(name,anywhere());
  for(let i=0;i<22;i++){
    const n=anywhere(),kind=pick(['Pine','Pine','Apple tree','Tree','Cherry tree']);
    for(let k=0;k<7;k++)place(k%4?kind:'Pine',near(n,2.8));
  }
  for(let i=0;i<55;i++)place(pick(['Rock','Shrub']),anywhere());
  for(const house of items.filter(i=>i.asset.name==='Cottage')){
    const garden=near(house.up,3.6);
    for(let i=0;i<12;i++)place('Flower',near(garden,1));
  }
  for(let i=0;i<53;i++){
    const n=anywhere();
    for(let j=0;j<6;j++)place('Flower',near(n,.68));
  }
  for(let i=0;i<425;i++)place('Grass',anywhere());
  return items;
}


// Store the generated lanes in the same editable distance field as hand-drawn paths.
export function randomize(planet,seed){
  const route=[],items=generate(planet,seed,route);
  const pos=planet.land.geometry.attributes.position,n=V();
  const path=Float32Array.from({length:pos.count},(_,i)=>{
    n.fromBufferAttribute(pos,i).normalize();
    let sq=.06;
    for(const p of route)sq=Math.min(sq,n.distanceToSquared(p));
    return Math.sqrt(sq)*10-.41;
  });
  planet.commit(items,false,{ponds:[],path});
}
