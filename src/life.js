import {Matrix4,Quaternion} from 'three';
import {V,basis,random,pi} from './models.js';
import {isVillager,destinations} from './residents.js';
import {groundHeight,groundNormal,waterDistance} from './terrain.js';

const styles={
  Cow:['graze',.79],Sheep:['graze',1.17],Hen:['peck',2.2],Duck:['swim',1.4],
  Rabbit:['hop',2.3],Butterfly:['flutter',5],Chick:['peck',2.6],Bee:['hover',6],
  Horse:['graze',.98],Fox:['walk',1.44],Squirrel:['hop',2.9],Hedgehog:['walk',1.9],Owl:['fly',1.1],
  Reindeer:['graze',.88],'Polar bear':['walk',.72],Penguin:['waddle',1.6],'Arctic fox':['walk',1.25]
};
export const animal=name=>!!styles[name];
export function safeArc(planet,item,end,clearance,reservations=[],seat=null){
  const home=item.point.clone().normalize(),r=item.asset.radius,boat=item.asset.name==='Rowboat',duck=item.asset.name==='Duck';
  const steps=Math.ceil(home.distanceTo(end)*90);
  if(boat&&planet.theme?.ice)return null;
  const route=[];
  for(let i=1;i<=steps;i++){
    const n=home.clone().lerp(end,i/steps).normalize();
    const bank=waterDistance(n,planet.blank,planet.terrain.ponds);
    if(boat?bank> -r:duck?bank>-.7*r:bank<r*(isVillager(item.asset.name)?1:.75))return null;
    const normal=planet.terrain.relief&&!boat&&!duck?groundNormal(planet,n):null;
    if(normal&&normal.dot(n)<.84)return null;
    if(planet.streams?.some(line=>line.some(p=>p.dot(n)/p.length()>1-((r+.2)**2)/200)))return null;
    if(reservations.some(p=>p.n.distanceToSquared(n)<((p.r+r)*.1)**2))return null;
    for(const other of planet.obstacles){
      if(other===item||other===seat)continue;
      if(!['Jetty','Fence'].includes(other.asset.name)&&other.point.dot(n)<other.point.length()*.87)continue;
      if(clearance(other,n)<r)return null;
    }
    route.push({n,r,normal});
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

const nocturnal=new Set(['Owl','Hedgehog','Fox','Arctic fox']);
const grazers=new Set(['graze','peck']);
export function restLevel(name,night,time){
  const sleep=nocturnal.has(name)?1-night:night;
  return Math.max(Math.max(0,1-(1-sleep)/.45),Math.max(0,Math.sin(time*.21))**8*.64);
}
const ease=x=>.5-.5*Math.cos(pi*Math.min(1,Math.max(0,x)));
function headingTo(orient,v){
  const local=v.clone().applyQuaternion(orient.clone().invert());
  return Math.atan2(local.x,local.z);
}

export function life(planet,clearance){
  const actors=[],v=V(),frame=new Matrix4();
  const n=V(),axis=V(),rotation=new Quaternion(),turn=new Quaternion();
  const reservations=new Map();
  planet.obstacles=planet.items.filter(i=>!['Flower','Grass','Pebble','Ripple','Fallen leaves'].includes(i.asset.name));
  let people=0,boats=0;
  planet.hasAnimals=false;
  for(const item of planet.obstacles){
    const a=item.asset;
    let group='animals';
    if(isVillager(a.name)){
      if(people>=24)continue;
      people++;group='villagers';
    }else if(a.name==='Rowboat'){
      if(planet.theme?.ice||boats>=12)continue;
      boats++;group='boats';
    }else if(animal(a.name))planet.hasAnimals=true;
    else continue;
    const [style,rate]=styles[a.name]||[group,group==='boats'?.68:1];
    const rand=random(Math.imul(item.id+1,619039));
    const source=(a.source||planet.source).attributes.position;
    const base=basis(a.up,a.yaw,1,a.origin.length());
    const inverse=base.clone().invert(),local=new Float32Array(a.vertices*3);
    for(let j=0;j<a.vertices;j++)v.fromBufferAttribute(source,a.vertex+j).applyMatrix4(inverse).toArray(local,j*3);
    const orient=new Quaternion().setFromRotationMatrix(new Matrix4().extractRotation(item.matrix.clone().multiply(base)));
    const home=item.point.clone().normalize();
    const actor={item,group,style,rate,rand,local,orient,home,offset:planet.offsets.get(item.id),
      phase:rand(0,6),wait:rand(1,14)};
    actors.push(actor);
  }
  planet.hasVillagers=people>0;planet.hasBoats=boats>0;
  let last=null,elapsed=0;
  function plan(actor){
    const {home,rand,orient,item}=actor;
    actor.wait=elapsed+rand(8,21);
    const human=actor.group==='villagers',boat=actor.group==='boats';
    if(human&&!actor.sites)destinations(planet,actor);
    const busy=[...reservations.values()].flat();
    const pick=list=>list[Math.floor(rand(0,list.length))];
    const task=human&&actor.sites.length&&rand()<.7;
    for(let i=0;i<(human?7:4);i++){
      const site=task&&i<3?pick(actor.sites):null;
      const a=rand(-pi,pi);
      const end=site?site.end:human&&i<5&&actor.paths.length?pick(actor.paths):
        V(Math.sin(a),0,Math.cos(a)).applyQuaternion(orient).multiplyScalar(boat?rand(.024,.075):rand(.07,.19)).add(home).normalize();
      const path=safeArc(planet,item,end,clearance,busy,site?.target);
      if(!path)continue;
      const heading=home.distanceToSquared(end)<1e-8?0:headingTo(orient,end.clone().sub(home));
      const facing=site?headingTo(new Quaternion().setFromUnitVectors(home,end).multiply(orient),site.face):heading;
      reservations.set(actor,path);
      actor.trip={end,heading,facing,path,task:site?.task,start:elapsed,length:home.angleTo(end)*10,
        duration:site?24:boat?19:human?16:rand(11,14)};
      break;
    }
  }
  return function animate(time,paused,options={},night=0){
    if(!actors.length)return;
    if(paused&&last===null)return;
    const dt=paused||last===null?0:Math.max(0,Math.min(.12,time-last));
    elapsed+=dt;
    last=paused?null:time;
    let planned=false,updated=false;
    if(planet.batch.geometry===planet.source)planet.batch.geometry=planet.source.clone();
    const position=planet.batch.geometry.attributes.position;
    position.clearUpdateRanges();
    for(const actor of actors){
      const {item,style,rate,phase,home,orient,local,offset}=actor;
      const stop=paused||options[actor.group]===false;
      if(stop&&!actor.moving)continue;
      actor.moving=!stop;
      updated=true;
      const human=style==='villagers',boat=style==='boats';
      const rest=stop||human||boat?0:restLevel(item.asset.name,night,elapsed+phase*6);
      if(!stop&&!planned&&!actor.trip&&rest<.45&&elapsed>=actor.wait){plan(actor);planned=true}
      const t=elapsed*rate+phase;
      n.copy(home);
      let yaw=0,walk=0,dist=0,travel=0,action=0;
      if(actor.trip){
        const {start,duration,end,heading}=actor.trip;
        const u=(elapsed-start)/duration;
        if(stop||u>=1){
          actor.wait=elapsed+actor.rand(5,14);
          actor.trip=null;reservations.delete(actor);
        }else{
          ({yaw,walk,dist,travel}=gait(u,heading,actor.trip.length,duration));
          if(actor.trip.task){
            // Hold the arrival pose while working, then turn back along the same arc.
            const turnBack=heading>0?-pi:pi;
            const delta=actor.trip.facing-heading;
            const face=Math.atan2(Math.sin(delta),Math.cos(delta));
            const approach=ease((u-.4)/.055),depart=ease((u-.545)/.055);
            yaw+=face*(approach-depart)+turnBack*(depart-ease((u-.4)/.2));
            action=ease((u-.45)/.025)-ease((u-.525)/.025);
          }
          n.lerp(end,dist).normalize();
        }
      }
      const task=actor.trip?.task;
      const sit=task==='sit'?action:0,fish=task==='fish'?action:0;
      const dig=task==='garden'?action*(.7+.26*Math.sin(t*5)):0;
      const target=actor.trip?0:rest;
      const prior=actor.settle??target;
      const settle=actor.settle=stop?0:prior+(target-prior)*Math.min(1,dt*2);
      const stride=Math.max(.44,item.asset.radius*1.14);
      const beat=Math.sin(2*pi*travel/stride),breath=stop?0:Math.sin(t*2)*(1-.65*settle);
      const flying=['hover','flutter','fly'].includes(style);
      const lift=stop?0:style==='hop'?.25*beat*beat*walk:
        flying?.07*breath+(style==='fly'?.92:.28)*dist:
        boat?.035*breath:style==='swim'?.028*breath:.045*beat*beat*walk;
      const base=item.point.length();
      const radius=dist?base+(groundHeight(planet,n)-base)*Math.min(1,dist*10):base;
      if(boat)yaw=stop?0:.086*Math.sin(t);
      const path=actor.trip?.path;
      if(dist&&path?.[0]?.normal){
        const f=dist*path.length,i=Math.min(path.length-1,Math.floor(f));
        v.copy(i?path[i-1].normal:item.up).lerp(path[i].normal,f-i).normalize();
        rotation.setFromUnitVectors(item.up,v);
      }else rotation.setFromUnitVectors(home,n);
      rotation.multiply(orient)
        .multiply(turn.setFromAxisAngle(axis.set(0,1,0),yaw));
      const sway=stop?0:style==='waddle'?.14*beat*walk:boat?.048*Math.sin(t*1.7):style==='swim'?.055*breath:.032*walk*beat;
      rotation.multiply(turn.setFromAxisAngle(axis.set(0,0,1),sway));
      frame.makeRotationFromQuaternion(rotation).setPosition(n.multiplyScalar(radius+lift));
      if(item.asset.scale)frame.scale(v.setScalar(item.asset.scale));
      const graze=!stop&&(grazers.has(style)||item.asset.name==='Rabbit')?Math.max(0,Math.sin(t))**4*(1-walk)*(1-settle):0;
      const flap=flying&&!stop?Math.sin(t*5)*(style==='fly'?dist:.46)*(1-settle):0;
      const parts=item.asset.parts;
      const crouch=settle*(style==='graze'?.27:style==='swim'?.08:.18);
      const tuck=settle*(style==='graze'?.24:style==='walk'?.17:.09);
      const work=dig||fish,armLift=.28*work,reach=.34*work;
      // Affine pose, with no perspective divide or temporary vertex objects.
      const e=frame.elements,out=position.array;
      const legs=!boat&&!flying&&style!=='swim';
      for(let j=0;j<local.length;j+=3){
        const x=local[j],y=local[j+1],z=local[j+2],k=offset*3+j;
        let h=boat?y:y*(1+.014*breath-crouch),depth=z;
        if(human){
          if(j<parts.body){
            depth+=sit*Math.min(.32,(.41-y)*1.45);
            h+=sit*.09;
          }else{
            h+=sit*.09-dig*Math.max(0,y-.52)*.22;
            depth+=dig*Math.max(0,y-.46)*.58;
          }
          if(j>=parts.arms){
            h+=armLift;depth+=reach-Math.sign(x)*walk*beat*.115;
            if(j>=parts.tool){
              const line=j>=parts.line;
              const tip=line?1:(y-.395)/.115;
              depth+=tip*(fish*1.27+dig*.26);
              h+=tip*(fish*.56-dig*.69);
              if(line)h-=fish*(.51-y)*26;
            }
          }
        }
        if(settle){
          if(z>.23&&y>.28)h-=tuck*Math.min(1,(z-.23)*2);
          if(legs&&y<.35)depth-=settle*Math.sign(z)*(.35-y)*.32;
          if(flying)h-=settle*Math.max(0,y-.28)*.49;
        }
        if(graze&&y>.35&&z>.3)h-=graze*Math.min(.24,(z-.3)*.36);
        if(walk&&legs&&y<.4)depth+=walk*beat*Math.sign(x*z)*(.4-y)*.32;
        if(flap&&Math.abs(x)>.18)h+=(Math.abs(x)-.18)*flap;
        out[k]=e[0]*x+e[4]*h+e[8]*depth+e[12];
        out[k+1]=e[1]*x+e[5]*h+e[9]*depth+e[13];
        out[k+2]=e[2]*x+e[6]*h+e[10]*depth+e[14];
      }
      position.addUpdateRange(offset*3,local.length);
    }
    if(updated)position.needsUpdate=true;
  };
}
