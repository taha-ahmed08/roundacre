import {Matrix4,Quaternion} from 'three';
import {V,basis,random,pi} from './models.js';
import {height,waterDistance} from './terrain.js';

const styles={
  Cow:['graze',.79],Sheep:['graze',1.17],Hen:['peck',2.2],Duck:['swim',1.4],
  Rabbit:['hop',2.3],Butterfly:['flutter',5],Chick:['peck',2.6],Bee:['hover',6],
  Horse:['graze',.98],Fox:['walk',1.44],Squirrel:['hop',2.9],Hedgehog:['walk',1.9],Owl:['fly',1.1],
  Reindeer:['graze',.88],'Polar bear':['walk',.72],Penguin:['waddle',1.6],'Arctic fox':['walk',1.25]
};
export const animal=name=>!!styles[name];
export function safeArc(planet,item,end,clearance,reservations=[]){
  const home=item.point.clone().normalize(),r=item.asset.radius,duck=item.asset.name==='Duck';
  const steps=Math.ceil(home.distanceTo(end)*90);
  const route=[];
  for(let i=1;i<=steps;i++){
    const n=home.clone().lerp(end,i/steps).normalize();
    const bank=waterDistance(n,planet.blank,planet.terrain.ponds);
    if(duck?bank>-.7*r:bank<r*.75)return null;
    if(reservations.some(p=>p.n.distanceToSquared(n)<((p.r+r)*.1)**2))return null;
    for(const other of planet.obstacles){
      if(other===item)continue;
      if(!['Jetty','Fence'].includes(other.asset.name)&&other.point.dot(n)<other.point.length()*.87)continue;
      if(clearance(other,n)<r)return null;
    }
    route.push({n,r});
  }
  return route;
}

// Excursions always return to the authored pose. Reserve the complete outbound
// and return corridor until the animal is home. No pathfinding in the frame loop.
// Interpolate sparse route keyframes directly at render time. The cosine
// ramps have zero speed at every stop. Turn back along the shorter arc.
export function gait(u,heading,length,duration){
  const clamp=x=>Math.min(1,Math.max(0,x));
  const ease=x=>.5-.5*Math.cos(pi*clamp(x));
  const out=clamp((u-.15)/.25),back=clamp((u-.60)/.25);
  const turn=heading>0?-pi:pi;
  const speed=length*pi/(.5*duration)*(Math.sin(pi*out)+Math.sin(pi*back));
  return {
    dist:ease(out)-ease(back),travel:length*(ease(out)+ease(back)),
    walk:speed/Math.sqrt(speed*speed+.32),
    yaw:heading*ease(u/.15)+turn*ease((u-.40)/.20)-(heading+turn)*ease((u-.85)/.15)
  };
}

export function life(planet,clearance){
  const actors=[],v=V(),frame=new Matrix4();
  const n=V(),axis=V(),rotation=new Quaternion(),turn=new Quaternion();
  const reservations=new Map();
  planet.obstacles=planet.items.filter(i=>!['Flower','Grass','Pebble','Ripple','Fallen leaves'].includes(i.asset.name));
  for(const item of planet.obstacles){
    const a=item.asset;
    if(!animal(a.name))continue;
    const [style,rate]=styles[a.name],rand=random(Math.imul(item.id+1,619039));
    const source=(a.source||planet.source).attributes.position;
    const base=basis(a.up,a.yaw,1,a.origin.length());
    const inverse=base.clone().invert(),local=new Float32Array(a.vertices*3);
    for(let j=0;j<a.vertices;j++)v.fromBufferAttribute(source,a.vertex+j).applyMatrix4(inverse).toArray(local,j*3);
    const orient=new Quaternion().setFromRotationMatrix(item.matrix.clone().multiply(base));
    const home=item.point.clone().normalize();
    actors.push({item,style,rate,rand,local,orient,home,offset:planet.offsets.get(item.id),phase:rand(0,6),wait:rand(1,14)});
  }
  planet.hasAnimals=actors.length>0;
  let last=null,elapsed=0;
  function plan(actor){
    const {home,rand,orient,item}=actor;
    actor.wait=elapsed+rand(8,21);
    for(let i=0;i<4;i++){
      const heading=rand(-pi,pi);
      const end=V(Math.sin(heading),0,Math.cos(heading)).applyQuaternion(orient).multiplyScalar(rand(.07,.19)).add(home).normalize();
      const path=safeArc(planet,item,end,clearance,[...reservations.values()].flat());
      if(!path)continue;
      reservations.set(actor,path);
      actor.trip={end,heading,start:elapsed,length:home.angleTo(end)*10,duration:rand(11,14)};
      break;
    }
  }
  return function animate(time,stop){
    if(!actors.length)return;
    if(stop&&last===null)return;
    if(!stop&&last!==null)elapsed+=Math.max(0,Math.min(.12,time-last));
    last=stop?null:time;
    if(planet.batch.geometry===planet.source)planet.batch.geometry=planet.source.clone();
    const position=planet.batch.geometry.attributes.position;
    position.clearUpdateRanges();
    for(const actor of actors){
      const {item,style,rate,phase,home,orient,local,offset}=actor;
      if(!stop&&!actor.trip&&elapsed>=actor.wait)plan(actor);
      const t=elapsed*rate+phase;
      n.copy(home);
      let yaw=0,walk=0,dist=0,travel=0;
      if(actor.trip){
        const {start,duration,end,heading}=actor.trip;
        const u=(elapsed-start)/duration;
        if(stop||u>=1){
          actor.wait=elapsed+actor.rand(5,14);
          actor.trip=null;reservations.delete(actor);
        }else{
          ({yaw,walk,dist,travel}=gait(u,heading,actor.trip.length,duration));
          n.lerp(end,dist).normalize();
        }
      }
      const stride=Math.max(.44,item.asset.radius*1.14);
      const beat=Math.sin(2*pi*travel/stride),breath=stop?0:Math.sin(t*2);
      const flying=['hover','flutter','fly'].includes(style);
      const lift=stop?0:style==='hop'?.25*beat*beat*walk:
        flying?.07*breath+(style==='fly'?.92:.28)*dist:
        style==='swim'?.028*breath:.045*beat*beat*walk;
      const base=item.point.length();
      const radius=dist?base+(height(n,waterDistance(n,planet.blank,planet.terrain.ponds))-base)*Math.min(1,dist*10):base;
      rotation.setFromUnitVectors(home,n).multiply(orient)
        .multiply(turn.setFromAxisAngle(axis.set(0,1,0),yaw));
      const sway=stop?0:style==='waddle'?.14*beat*walk:style==='swim'?.055*breath:.032*walk*beat;
      rotation.multiply(turn.setFromAxisAngle(axis.set(0,0,1),sway));
      frame.makeRotationFromQuaternion(rotation).setPosition(n.multiplyScalar(radius+lift));
      const graze=!stop&&['graze','peck'].includes(style)?Math.max(0,Math.sin(t))**4*(1-walk):0;
      const flap=flying&&!stop?Math.sin(t*5)*(style==='fly'?dist:.46):0;
      // Affine pose, with no perspective divide or temporary vertex objects.
      const e=frame.elements,out=position.array;
      const legs=!flying&&style!=='swim';
      for(let j=0;j<local.length;j+=3){
        const x=local[j],y=local[j+1],z=local[j+2],k=offset*3+j;
        let h=y+.014*y*breath,depth=z;
        if(graze&&y>.35&&z>.3)h-=graze*Math.min(.24,(z-.3)*.36);
        if(walk&&legs&&y<.4)depth+=walk*beat*Math.sign(x*z)*(.4-y)*.32;
        if(flap&&Math.abs(x)>.18)h+=(Math.abs(x)-.18)*flap;
        out[k]=e[0]*x+e[4]*h+e[8]*depth+e[12];
        out[k+1]=e[1]*x+e[5]*h+e[9]*depth+e[13];
        out[k+2]=e[2]*x+e[6]*h+e[10]*depth+e[14];
      }
      position.addUpdateRange(offset*3,local.length);
    }
    position.needsUpdate=true;
  };
}
