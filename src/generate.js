import {Quaternion} from 'three';
import {random,V,basis,pi} from './models.js';
import {waterDistance,height} from './terrain.js';
import {moveTo,turnBy,collision,clearance} from './world.js';

export const styles=['Countryside farm','Woodland retreat','Lakeside village','Village square','Open meadow','Landscaped garden'];

// Mix adjacent integer seeds before choosing the large-scale features.
function design(seed){
  const mixed=Math.imul(seed^(seed>>>16),0x45d9f3b);
  const rand=random(Math.imul(mixed^(mixed>>>16),0x45d9f3b));
  const style=Math.floor(rand(0,styles.length));
  const angle=rand(-.95,.95),side=rand()<.5?-1:1;
  return {style,angle,side,rand};
}
function freshSeed(store){
  const log=store?.read('layouts');
  const recent=Array.isArray(log)?log.filter(Number.isInteger).slice(0,10):[];
  const previous=recent.map(design);
  let seed;
  for(let i=0;i<64;i++){
    seed=crypto.getRandomValues(new Uint32Array(1))[0];
    const {style,side,angle}=design(seed);
    if(!recent.includes(seed)&&!previous.some((p,j)=>p.style===style&&
      (j<3||p.side===side&&Math.abs(angle-p.angle)<.52)))break;
  }
  store?.write('layouts',[seed,...recent.slice(0,9)]);
  return seed;
}

export function generate(planet,seed,front=V(0,0,1)){
  const {style,angle,side,rand}=design(seed);
  const farm=style===0,woods=style===1,lake=style===2,square=style===3,meadow=style===4,garden=style===5;
  const pick=list=>list[Math.floor(rand(0,list.length))],sign=()=>rand()<.5?-1:1;
  const bank=new Map(),items=[],route=[],ponds=[];
  for(const asset of planet.assets){
    if(!bank.has(asset.name))bank.set(asset.name,[]);
    bank.get(asset.name).push(asset);
  }
  // Spherical coordinates in a local frame keep the new settlement in view.
  const east=V(1,0,0).applyAxisAngle(V(0,0,1),angle).applyQuaternion(new Quaternion().setFromUnitVectors(V(0,0,1),front));
  const north=V().crossVectors(front,east).normalize();
  function at(x,y){
    return front.clone().applyAxisAngle(north,x*.1).multiplyScalar(Math.cos(y*.1))
      .addScaledVector(north,Math.sin(y*.1));
  }
  function near(n,r,min=0){
    const a=rand(0,2*pi),d=rand(min,r);
    return V(d*Math.cos(a),0,d*Math.sin(a)).applyMatrix4(basis(n,0,1,10)).normalize();
  }
  const anywhere=()=>at(rand(-31,31),Math.asin(rand(-1,1))*10);
  const wet=n=>waterDistance(n,true,ponds);
  const trail=n=>{
    let sq=1;
    for(const p of route)sq=Math.min(sq,p.distanceToSquared(n));
    return Math.sqrt(sq)*10;
  };
  const axis=side*rand(4.8,6.2),phase=rand(0,6.28),bend=rand(.56,1.61);
  const lane=x=>bend*Math.sin((x-axis)*.43+phase);
  const crossing=lane(axis),flow=sign();
  const stream=lake||farm||garden||rand()<.38;
  // Vary the shoreline with overlapping pond stamps and a narrow winding outlet.
  const water=[];
  function pool(x,y,count){
    const a=rand(0,pi);
    for(let i=0;i<count;i++){
      const t=(i-(count-1)/2)*.89;
      const n=at(x+Math.cos(a)*t,y+Math.sin(a)*t+.32*Math.sin(t*2));
      water.push(n);ponds.push(n);
    }
  }
  if(stream){
    const points=[],length=rand(6,10),drift=rand(-1.7,1.7);
    for(let t=-3;t<length;t+=.23){
      const x=axis+drift*Math.sin(t*.72)*Math.min(1,t*t*.055);
      points.push(at(x,crossing+t*flow));
    }
    ponds.push({points,erase:false});
  }
  pool(axis,crossing+flow*4.6,lake?6:meadow?1:3);
  if(lake)pool(axis+side*1.75,crossing+flow*3.9,4);
  const satellite=rand(27,35);
  for(let i=0;i<3;i++)pool(satellite+rand(-2,2)+(i-1)*11,sign()*rand(4,9),Math.floor(rand(1,5)));
  const loop=square||garden,rx=rand(2.05,3),ry=square?rx:rand(2.9,4.1);
  const road=(x,y)=>{
    const n=at(x,y);
    if(wet(n)>.69)route.push(n);
  };
  if(loop){
    for(let a=0;a<2*pi;a+=.05){
      const shape=v=>square?Math.sign(v)*Math.abs(v)**.55:v;
      road(rx*shape(Math.cos(a)),ry*shape(Math.sin(a)));
    }
  }
  const length=rand(8,12);
  for(let x=-length;x<length;x+=.15){
    if(loop&&Math.abs(x)<rx)continue;
    road(x,lane(x)*(loop?Math.min(1,(Math.abs(x)-rx)*.54):1));
  }
  if(!meadow){
    const fork=loop?0:rand(-2,2),direction=sign(),reach=rand(6,10);
    for(let t=0;t<reach;t+=.16)road(fork+1.35*Math.sin(t*.55),direction*t+(loop?direction*ry:lane(fork)));
  }
  const streets=route.slice();
  for(let x=-5;x<=5;x+=.17)road(satellite+x,Math.sin(x*.56+phase)*bend);
  const rear=route.slice(streets.length);
  function place(name,n,face=null){
    if(items.length>=760)return;
    const a=pick(bank.get(name)),r=a.radius;
    const d=waterDistance(n,true,ponds,((r*1.18+1.5)/10)**2);
    const aquatic=name==='Duck'||name==='Lily pad';
    if(name!=='Bridge'){
      if(aquatic?d> -r-.1:d<(name==='Cottage'?r*1.18+.32:r+.14))return;
      if(trail(n)<r+.46)return;
    }
    const point=n.clone().multiplyScalar(height(n,d));
    if(items.some(i=>i.point.distanceToSquared(point)<(r+i.asset.radius+.045)**2))return;
    let item=moveTo(planet.fresh(a),{normal:n,point});
    let yaw=rand(0,2*pi);
    if(face){
      const forward=V(0,0,1).applyMatrix4(basis(a.up,a.yaw)).applyQuaternion(item.orientation);
      yaw=Math.atan2(V().crossVectors(forward,face).dot(n),forward.dot(face));
    }
    item=turnBy(item,yaw);
    if(collision(item,items))return;
    if(name==='Cottage'&&route.some(p=>clearance(item,p)<.28))return;
    items.push(item);
    return item;
  }
  if(stream){
    const bridge=place('Bridge',at(axis,crossing),at(axis+.1,lane(axis+.1)));
    if([bridge.centers[1],bridge.centers.at(-1)].some(p=>wet(p.clone().normalize())<.08))items.pop();
  }
  if(loop)place(garden?'Gazebo':'Fountain',front);
  const homes=[];
  function lot(name,roadway,focus,reach){
    for(let j=0;j<95;j++){
      const p=pick(roadway);
      if(j<58&&p.distanceTo(focus)*10>reach)continue;
      const n=near(p,3.94,2.54);
      if(trail(n)<2.35)continue;
      const drive=[];
      for(let k=0;k<24;k++){
        const q=p.clone().lerp(n,k/24).normalize();
        if(q.distanceTo(n)*10<2.42)break;
        if(wet(q)<.69||items.some(i=>i.asset.name!=='Bridge'&&clearance(i,q)<.32))break;
        drive.push(q);
      }
      if(!drive.length||drive.at(-1).distanceTo(n)*10>2.61)continue;
      const item=place(name,n,p);
      if(item){
        homes.push(item);
        for(let k=drive.length;k<24;k++){
          const q=p.clone().lerp(n,k/24).normalize();
          if(wet(q)<.69||items.some(i=>i.asset.name!=='Bridge'&&clearance(i,q)<.29))break;
          drive.push(q);
        }
        route.push(...drive);
        return item;
      }
    }
  }
  const cottage=()=>pick(['Cottage','Rose cottage','Log cabin']);
  lot(woods?'Log cabin':'Cottage',streets,front,2.6);
  const count=Math.floor(rand(2,5));
  if(farm){
    lot('Barn',streets,front,5);
    lot(rand()<.5?'Windmill':'Greenhouse',streets,front,6);
  }else if(square||lake){
    for(let i=0;i<count;i++)lot(cottage(),streets,lake?at(axis,crossing):front,5);
  }else if(garden)lot('Greenhouse',streets,front,5);
  else if(rand()<.5)lot(woods?'Gazebo':'Windmill',streets,front,6);
  lot(cottage(),rear,at(satellite,0),4);
  if(!meadow)lot(pick(['Gazebo','Barn','Windmill','Rose cottage']),rear,at(satellite,0),5);

  const reserved=at(-side*rand(3,7),-flow*rand(3,6));
  function cluster(name,n,num,r,min=0){
    for(let i=0;i<num;i++)place(name,near(n,r,min));
  }
  if(farm){
    // Pair the fields along a common growing direction beside the farmyard.
    const row=sign();
    for(const y of [row,-row]){
      for(let j=0;j<4;j++){
        const n=at(-side*(1+j*1.78),y*rand(3.3,5.4));
        if(place('Crop field',n,at(0,0))){
          place('Vegetable garden',near(n,3.3,2.75),front);
          cluster('Sunflower',n,6,2.3,1.84);
          break;
        }
      }
    }
  }
  if(garden){
    for(const s of [-1,1]){
      const kind=pick(['Flower','Lavender','Sunflower']);
      for(let j=0;j<36;j++){
        const a=j*pi/18;
        place(kind,at((rx+1.15*s)*Math.cos(a),(ry+1.15*s)*Math.sin(a)));
      }
    }
  }
  for(const home of homes){
    const n=home.up;
    const bed=near(n,3.55,2.78);
    if(farm||garden||rand()<.46)place(farm?'Crop field':'Vegetable garden',bed,n);
    cluster(garden?'Lavender':'Flower',bed,10,1.13);
    cluster('Shrub',n,4,3.57,2.6);
  }
  for(let i=0;i<(garden?46:square?26:14);i++){
    const p=pick(streets);
    const kind=pick(garden?['Lavender','Sunflower','Bench','Lantern']:['Bench','Lantern','Picnic table','Lantern']);
    place(kind,near(p,2.1,.8),p);
  }
  const animals=planet.theme?.animals||['Cow','Sheep','Hen','Duck'];
  for(const kind of animals){
    const aquatic=kind==='Duck';
    for(let j=0;j<80;j++){
      const n=aquatic?pick(water):j<5?near(reserved,3.7):anywhere();
      if(!place(kind,n))continue;
      cluster(kind,n,aquatic?4:6,aquatic?1.3:2.6);
      break;
    }
  }
  for(const n of water){
    cluster('Lily pad',n,3,1.35);
    cluster('Reeds',n,5,2.07,1.62);
  }
  const trees=woods?['Pine','Pine','Birch','Tree']:garden?['Cherry tree','Apple tree','Birch']:['Pine','Tree','Apple tree','Birch','Cherry tree'];
  for(let i=0;i<(woods?45:meadow?11:24);i++){
    const n=i<4?near(pick(streets),5,3):anywhere();
    if(n.distanceTo(reserved)<.5)continue;
    const kind=pick(trees);
    cluster(kind,n,woods?12:7,rand(2.2,3.8));
    cluster('Rock',n,3,2.8);
    cluster('Shrub',n,4,2.9);
  }
  for(const name of planet.theme?.decor||[])for(const home of homes)cluster(name,home.up,10,4.5,2.5);
  for(let i=0;i<(meadow?81:45);i++){
    const n=i<12?near(pick(streets),2.5):anywhere();
    cluster(i%6?'Flower':pick(['Lavender','Sunflower']),n,7,.86);
  }
  for(let i=0;i<340;i++)place('Grass',anywhere());
  return {items,ponds,route,style:styles[style],seed};
}

// Rasterize the same editable distance field as hand-drawn paths.
export function randomize(planet,seed,store){
  const front=V(0,0,1);
  if(seed===undefined){
    seed=freshSeed(store);
    front.applyQuaternion(planet.world.quaternion.clone().invert());
  }
  const {items,ponds,route}=generate(planet,seed,front);
  const pos=planet.land.geometry.attributes.position,n=V();
  const path=Float32Array.from({length:pos.count},(_,i)=>{
    n.fromBufferAttribute(pos,i).normalize();
    let sq=.06;
    for(const p of route)sq=Math.min(sq,n.distanceToSquared(p));
    return Math.sqrt(sq)*10-.41;
  });
  // Keep village foundations clear and concentrate ridges in the open uplands.
  const rand=random(seed^0x729f00),terrain={ponds,path};
  const stamp=(name,n,size,strength)=>{
    const job=planet.land.beginLandscape(terrain,name,size,strength,true);
    job.add(n);terrain[job.key]=job.values;
  };
  const large=items.filter(i=>i.asset.radius>1||i.asset.name==='Bridge');
  let ridges=0;
  for(let i=0;i<30&&ridges<8;i++){
    const y=rand(-1,1),a=rand(0,2*pi),r=Math.sqrt(1-y*y);
    const n=V(r*Math.sin(a),y,r*Math.cos(a));
    const size=rand(2.3,3.5);
    if(large.some(p=>p.up.distanceTo(n)*10<size+p.asset.radius+1)||waterDistance(n,true,ponds)<1.2)continue;
    const valley=ridges++>0&&rand()<.25;
    stamp(valley?'Lower':'Raise',n,size,rand(.55,.95));
    if(!valley&&rand()<.55)stamp('Raise',n,size*.84,.85);
    stamp(valley?'Seasonal':'Stone',n,size*.63,rand(.35,.85));
  }
  stamp('Sand',ponds.find(p=>p.isVector3),3,.86);
  stamp('Dirt',route[Math.floor(route.length*.4)],1.45,.55);
  let result=planet.reseat(items,terrain,true,{ponds});
  for(let i=0;result.issue&&terrain.relief&&i<3;i++){
    terrain.relief=terrain.relief.map(x=>x*.5);
    result=planet.reseat(items,terrain,true,{ponds});
  }
  if(result.issue)delete terrain.relief;
  planet.commit(result.items||items,true,terrain);
}
