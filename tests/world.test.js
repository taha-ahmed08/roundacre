import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import * as T from 'three';
import {V,sphere} from '../src/models.js';
import {Planet,moveTo,turnBy,collision} from '../src/world.js';

const globe=new T.Group(),world=new Planet(globe);
const ray=new T.Raycaster(V(0,0,43),V(0,0,-1));
const get=name=>world.starter.find(i=>i.asset.name===name);
function face(n){
  globe.quaternion.setFromUnitVectors(n,V(0,0,1));
  globe.updateMatrixWorld(true);
}
function checksum(geometry){
  const hash=createHash('sha256');
  for(const attribute of [geometry.index,...Object.values(geometry.attributes)])hash.update(attribute.array);
  return hash.digest('hex');
}
test('starter buffers match the approved M1 release',()=>{
  assert.equal(checksum(world.source),'ca8317a5aae1a44e4620b14606247aea628fc1f0267698e45a566ee603e07433');
  assert.equal(checksum(world.land.geometry),'6349ff5c2c7d3468b8f7f3492c1f5d49f5015c43751392e36ea9d8f954465c40');
  assert.equal(world.items.length,2218);
  let end=0;
  for(const {asset:a} of world.items){
    assert.ok(a.count>0&&a.name);
    assert.equal(a.first,end);
    end+=a.count;
  }
  assert.equal(end,world.source.index.count);
});
test('raycast and tangent rotation at 264 globe grid points, both poles and their neighborhoods',()=>{
  const points=[V(0,1),V(0,-1)];
  for(const lat of [-89.999,89.999])for(const lon of [0,90,180,-90])points.push(sphere(lon,lat));
  for(let lat=-75;lat<=75;lat+=15)for(let lon=-180;lon<180;lon+=15)points.push(sphere(lon,lat));
  let item=get('Sheep');
  for(const n of points){
    face(n);
    const hit=world.terrainHit(ray);
    assert.ok(hit,'no hit at '+n.toArray());
    assert.ok(hit.point.clone().normalize().distanceTo(n)<1e-7);
    assert.ok(hit.normal.dot(n)>.35);
    item=turnBy(moveTo(item,hit),Math.PI/12);
    assert.ok(item.up.distanceTo(hit.normal)<1e-6);
    assert.ok(Math.abs(item.matrix.determinant()-1)<1e-6);
    assert.ok(item.asset.origin.clone().applyMatrix4(item.matrix).distanceTo(hit.point)<1e-6);
  }
});
test('pick the visible surface on both sides, including exact pole placements',()=>{
  const before=world.items;
  try {
    for(const n of [V(0,1),V(0,-1),V(0,0,-1),V(1),V(-1),V(0,0,1)]){
      face(n);
      const hit=world.terrainHit(ray);
      const placed=moveTo(world.fresh(get('Cow').asset),hit);
      world.apply([placed]);
      face(n);assert.equal(world.pick(ray),placed);
      face(n.clone().negate());assert.equal(world.pick(ray),null);
    }
  }finally{world.apply(before)}
});
test('move, duplicate, overlap rejection, rotation, deletion and branching history',()=>{
  const original=get('Hen');
  const duplicate=world.duplicate(original);
  assert.equal(collision(duplicate,world.items),original);
  assert.equal(world.save(duplicate),false);
  assert.equal(world.history.length,0);
  function free(item){
    for(let lon=-180;lon<180;lon+=7){
      face(sphere(lon,20));
      const moved=moveTo(item,world.terrainHit(ray));
      if(!collision(moved,world.items))return moved;
    }
    assert.fail('no free spot');
  }
  const copy=free(duplicate);
  assert.ok(world.save(copy));
  assert.ok(world.items.includes(original));
  assert.equal(world.items.length,world.starter.length+1);
  const moved=free(copy);
  assert.ok(world.save(moved));
  const rotated=turnBy(moved,Math.PI/4);
  assert.ok(world.save(rotated));
  world.remove(rotated);assert.ok(!world.items.includes(rotated));
  world.undo();assert.ok(world.items.includes(rotated));
  world.undo();assert.ok(world.items.includes(moved));
  world.redo();assert.ok(world.items.includes(rotated));
  world.commit(world.starter);assert.equal(world.future.length,0);
  world.undo();assert.ok(world.items.includes(rotated));
  world.redo();assert.equal(world.items,world.starter);
  assert.equal(world.batch.geometry,world.source);
});
test('animation and baked shadows follow the edited owner and restore exactly',()=>{
  const before=checksum(world.land.geometry);
  for(const name of ['Cottage','Windmill']){
    const item=get(name);
    face(item.up.clone().negate());
    const copy=moveTo(world.duplicate(item),world.terrainHit(ray));
    world.apply([item,copy]);
    const [a,b]=world.animated.children;
    assert.ok(a.position.distanceTo(b.position)>16);
    assert.notEqual(a.children[0],b.children[0]);
    world.tick(1);
    const m=b.children[0];m.updateMatrix();
    const old=m.matrix.clone();world.tick(2);m.updateMatrix();
    assert.ok(!m.matrix.equals(old));
    assert.notEqual(checksum(world.land.geometry),before);
    world.apply(world.starter);
    assert.equal(checksum(world.land.geometry),before);
  }
});

test('direct drag edits the original range, commits once and rolls back invalid releases',()=>{
  const original=get('Hen');
  world.apply([original,get('Cow')]);
  const previous=world.items, count=world.history.length;
  const drag=world.grab(original);
  for(const n of [V(0,1),V(0,0,-1),V(0,-1)]){
    face(n);
    const hit=world.terrainHit(ray),current=drag.move(hit);
    assert.equal(current.id,original.id);
    assert.ok(current.up.distanceTo(hit.normal)<1e-6);
    assert.equal(world.pick(ray).id,original.id);
    assert.equal(world.history.length,count);
  }
  const moved=drag.drop(true);
  assert.notEqual(moved,original);
  assert.equal(world.items.length,2);
  assert.equal(world.history.length,count+1);
  const blocked=world.grab(moved);
  face(get('Cow').up);
  blocked.move(world.terrainHit(ray));
  assert.equal(blocked.drop(true),moved);
  const cancelled=world.grab(moved);
  face(V(1));cancelled.move(world.terrainHit(ray));cancelled.drop(false);
  assert.equal(world.history.length,count+1);
  world.undo();assert.equal(world.items,previous);
  world.apply(world.starter);
  assert.equal(checksum(world.source),'ca8317a5aae1a44e4620b14606247aea628fc1f0267698e45a566ee603e07433');
});

test('clear, randomize and restore retain terrain and layout through undo/redo',async()=>{
  const {generate}=await import('../src/generate.js');
  world.configure('Summer');
  world.commit([],true);
  assert.equal(world.items.length,0);
  assert.equal(world.animated.children.length,0);
  const land=world.land.geometry.attributes.land;
  for(let i=0;i<land.count;i++)assert.ok(land.getX(i)>0&&land.getY(i)>0);
  const {items:generated,ponds}=generate(world,42);
  assert.ok(generated.length>300);
  assert.ok(generated.some(i=>['Cottage','Rose cottage','Log cabin'].includes(i.asset.name)));
  assert.ok(generated.some(i=>i.asset.name==='Duck'));
  assert.ok(generated[0].point.distanceTo(generate(world,99).items[0].point)>.001);
  const placed=[];
  for(const item of generated){
    const water=['Duck','Ripple','Lily pad'].includes(item.asset.name);
    if(item.asset.name!=='Bridge')assert.equal(waterDistance(item.up,true,ponds)<0,water);
    assert.equal(collision(item,placed),null);
    placed.push(item);
  }
  world.commit(generated,true,{ponds,path:null});
  world.commit(world.starter,false);
  world.undo();assert.equal(world.items,generated);
  world.undo();assert.ok(world.blank);assert.equal(world.items.length,0);
  world.undo();assert.equal(world.items,world.starter);assert.ok(!world.blank);
  world.redo();assert.ok(world.blank);
  world.redo();assert.equal(world.items,generated);
  world.redo();assert.equal(world.items,world.starter);
});

test('pond sculpting, land and water compatibility, and history on all base layouts',async()=>{
  const {generate}=await import('../src/generate.js');
  const {sea}=await import('../src/terrain.js');
  const {height}=await import('../src/terrain.js');
  world.configure('Summer');
  const plan=generate(world,31);
  for(const [items,blank,ponds=[]] of [[[],true],[world.starter,false],[plan.items,true,plan.ponds]]){
    world.commit(items,blank,{ponds,path:null});
    const previous=checksum(world.land.geometry);
    let site;
    for(let lat=90;lat>=-90&&!site;lat-=10)for(let lon=0;lon<360;lon+=10){
      const n=sphere(lon,lat);
      if(!world.pondIssue(n)){site=n;break}
    }
    assert.ok(site&&world.addPond(site));face(site);
    const hit=world.terrainHit(ray);
    assert.ok(Math.abs(hit.point.length()-sea)<.02);
    assert.ok(world.pathIssue(site));
    assert.ok(!world.addPond(site));
    const overWater=name=>moveTo(world.fresh(get(name).asset),hit);
    for(const name of ['Cottage','Windmill','Pine','Sheep'])assert.equal(world.save(overWater(name)),false);
    assert.equal(world.issue(overWater('Duck')),'');
    world.undo();assert.equal(checksum(world.land.geometry),previous);
    world.redo();assert.equal(world.terrain.ponds.length,ponds.length+1);
    world.commit(world.starter,false);
    assert.equal(world.terrain.ponds.length,0);
  }
  world.commit([],true);
  const n=V(0,0,1);
  const put=name=>moveTo(world.fresh(get(name).asset),{normal:n,point:n.clone().multiplyScalar(height(n,5))});
  assert.ok(!world.save(put('Duck')));
  assert.ok(world.save(put('Cottage')));
  assert.ok(!world.addPond(n));
  assert.ok(world.pathIssue(n));
});

test('connected paths cross a pole, erase locally and survive prop edits, redo and restoration',()=>{
  world.commit([],true);
  const original=world.land.readPath();
  const a=sphere(0,73),b=V(0,1),c=sphere(180,73);
  world.land.stroke(a,b,false);world.land.stroke(b,c,false);world.finishPath();
  const path=world.land.readPath();
  function value(n){
    const {position,land}=world.land.geometry.attributes;
    let best=Infinity,result;
    for(let j=0;j<position.count;j++){
      const d=V().fromBufferAttribute(position,j).normalize().distanceTo(n);
      if(d<best){best=d;result=land.getX(j)}
    }
    return result;
  }
  for(const n of [a,b,c])assert.ok(value(n)<0);
  world.land.stroke(b,b,true);world.finishPath();
  assert.ok(value(b)>0&&value(a)<0&&value(c)<0);
  world.undo();assert.deepEqual(world.land.readPath(),path);
  world.undo();assert.deepEqual(world.land.readPath(),original);
  world.redo();assert.deepEqual(world.land.readPath(),path);
  face(V(0,0,1));
  assert.ok(world.save(moveTo(world.fresh(get('Pine').asset),world.terrainHit(ray))));
  assert.deepEqual(world.land.readPath(),path);
  world.commit(world.starter,false);
  world.undo();assert.deepEqual(world.land.readPath(),path);
  world.redo();assert.equal(world.terrain.path,null);
});

test('drawing and erasing connected water across a pole with cancellation and history',()=>{
  world.commit([],true);
  const stream=Array.from({length:49},(_,i)=>sphere(0,66+i));
  const dry=checksum(world.land.geometry);
  world.land.waterBrush(stream,false);
  world.land.sculpt(world.terrain.ponds);
  assert.equal(checksum(world.land.geometry),dry);
  assert.ok(world.finishWater(stream,false));
  const wet=checksum(world.land.geometry);
  for(const n of stream){
    face(n);assert.ok(world.terrainHit(ray).point.length()<9.76);
    assert.ok(world.brushIssue('Fence',n));
  }
  assert.ok(world.finishWater([V(0,1)],true));
  face(V(0,1));assert.ok(world.terrainHit(ray).point.length()>9.8);
  world.undo();assert.equal(checksum(world.land.geometry),wet);
  world.undo();assert.equal(checksum(world.land.geometry),dry);
  world.redo();assert.equal(checksum(world.land.geometry),wet);
  world.redo();assert.ok(!world.pathIssue(V(0,1)));
});

test('curved fences close, snap, validate, delete and undo as runs',()=>{
  world.commit([],true);
  const loop=Array.from({length:91},(_,i)=>sphere(i*4,76));
  assert.ok(world.finishFence(loop));
  const fence=world.items[0];
  assert.ok(fence.centers[0].distanceTo(fence.centers.at(-1))<1e-6);
  assert.ok(world.snapPost(sphere(1,76)).distanceTo(loop[0])<1e-6);
  assert.ok(!world.finishFence(loop));
  assert.ok(!world.finishWater([loop[0]],false));
  world.remove(fence);assert.equal(world.items.length,0);
  world.undo();assert.equal(world.items[0],fence);
  world.redo();assert.ok(world.finishWater([loop[0]],false));
  assert.ok(!world.finishFence(loop));
  world.commit(world.starter,false);
  assert.ok(!world.save(world.duplicate(get('Ripple'))));
});

test('legacy pond centers survive erasing, redrawing and history',()=>{
  const n=V(0,0,1);
  world.apply([],true,{ponds:[n],path:null});
  face(n);
  const original=checksum(world.land.geometry);
  const wet=()=>world.terrainHit(ray).point.length()<9.76;
  assert.ok(wet());
  assert.ok(world.finishWater([n],true));
  assert.ok(!wet());
  assert.ok(world.finishWater([n],false));
  assert.ok(wet());
  assert.equal(world.terrain.ponds[0],n);
  world.undo();assert.ok(!wet());
  world.undo();assert.equal(checksum(world.land.geometry),original);
  world.redo();world.redo();assert.ok(wet());
});

import {extend} from '../src/drawing.js';
test('ground contacts and incremental progress survive blocked samples',()=>{
  world.apply([get('Tree')],true);
  const tree=get('Tree'),n=tree.asset.up;
  const edge=n.clone().addScaledVector(V().crossVectors(n,V(0,1)).normalize(),tree.asset.radius*.09).normalize();
  assert.equal(world.brushIssue('Fence',edge),'');
  for(const tool of ['Water','Fence','Jetty','Draw path']){
    const list=[];
    extend(world,tool,list,n.clone().addScaledVector(V(0,1),1).normalize());
    assert.ok(extend(world,tool,list,n).issue);
    assert.ok(list.length>2);
    const end=list.at(-1);
    extend(world,tool,list,n);
    assert.ok(end.distanceTo(list.at(-1))<.018);
    assert.ok(list.every(p=>!world.brushIssue(tool,p)));
  }
});
test('boardwalk from land through water, corner, extension and deletion',()=>{
  world.apply([],true);
  world.finishWater([V(0,1)],false);
  const line=[];
  for(const n of [sphere(0,75),V(0,1),sphere(90,81)])extend(world,'Jetty',line,n);
  assert.ok(world.finishFence(line,'Jetty'));
  const dock=world.items[0];
  assert.ok(dock.centers.some(p=>p.length()<10));
  assert.ok(dock.asset.source.attributes.position.array.every(Number.isFinite));
  assert.ok(world.snapPost(sphere(90,81.1),'Jetty').distanceTo(line.at(-1))<.01);
  assert.ok(world.finishFence([line.at(-1),sphere(90,66)],'Jetty'));
  world.remove(dock);world.undo();assert.equal(world.items.length,2);
  world.redo();assert.equal(world.items.length,1);
});

import {Orbit} from '../src/orbit.js';
test('custom top remains stable under yaw, full tilt, roll and locked axes',()=>{
  const o=new Orbit();
  for(const n of [V(0,-1),sphere(112,24),sphere(-78,-56)]){
    o.setTop(n);o.rotate(2,0);
    assert.ok(n.clone().applyQuaternion(o.target).distanceTo(V(0,1))<1e-6);
    o.rotate(1,Math.PI);
    assert.ok(n.clone().applyQuaternion(o.target).distanceTo(V(0,-1))<1e-6);
  }
  for(const [mode,axis] of [['X',V(1)],['Y',V(0,1)],['Z',V(0,0,1)]]){
    o.target.identity();o.mode=mode;o.rotate(1,2);
    assert.ok(axis.clone().applyQuaternion(o.target).distanceTo(axis)<1e-7);
  }
});

import {serialize,restore} from '../src/saves.js';
test('save round trip retains edits, legacy ponds, paths and drawn runs',()=>{
  world.apply([],true,{ponds:[V(0,1)],path:null});
  world.finishWater([V(0,-1)],false);
  world.land.stroke(sphere(0,0),sphere(5,0),false);world.finishPath();
  world.finishFence([sphere(0,0),sphere(5,0)]);
  world.finishFence([sphere(90,75),V(0,1)],'Jetty');
  world.save(turnBy(world.fresh(get('Pine').asset),.53));
  const saved=JSON.stringify(serialize(world)),mesh=checksum(world.batch.geometry),land=checksum(world.land.geometry);
  world.apply(world.starter);
  restore(world,JSON.parse(saved));
  assert.equal(JSON.stringify(serialize(world)),saved);
  assert.equal(checksum(world.batch.geometry),mesh);
  assert.equal(checksum(world.land.geometry),land);
  assert.ok(world.terrain.ponds[0].isVector3);
});

import {safeArc} from '../src/life.js';
import {clearance} from '../src/world.js';
test('animal motion pauses at the authored pose, avoids fences and stays in habitat',()=>{
  const n=sphere(0,0),item=moveTo(world.fresh(world.assets.find(a=>a.name==='Hen')),{point:n.clone().multiplyScalar(10),normal:n});
  world.apply([item],true);
  const still=checksum(world.batch.geometry);
  world.tick(1);world.tick(2);
  assert.notEqual(checksum(world.batch.geometry),still);
  world.tick(3,true);
  const paused=checksum(world.batch.geometry);world.tick(4,true);
  assert.equal(checksum(world.batch.geometry),paused);
  assert.ok(safeArc(world,item,sphere(10,0),clearance));
  world.finishFence([sphere(5,-3),sphere(5,3)],'Fence');
  assert.equal(safeArc(world,item,sphere(10,0),clearance),null);
  const duck=moveTo(get('Duck'),{point:n.clone().multiplyScalar(9.75),normal:n});
  world.apply([duck],true,{ponds:[n],path:null});
  assert.ok(safeArc(world,duck,sphere(3,0),clearance));
  assert.equal(safeArc(world,duck,sphere(12,0),clearance),null);
});

import {seasons} from '../src/seasons.js';
import {animal} from '../src/life.js';
import {generate} from '../src/generate.js';
test('season starters and generated populations match four assigned species, with editable templates and isolated saves',()=>{
  const saves={},colors=new Set();
  for(const [name,theme] of Object.entries(seasons)){
    world.configure(name);
    colors.add(checksum(world.land.geometry));
    const species=items=>new Set(items.map(i=>i.asset.name).filter(animal));
    assert.equal(theme.animals.length,4);
    assert.deepEqual(species(world.items),new Set(theme.animals));
    assert.deepEqual(species(generate(world,534).items),new Set(theme.animals));
    for(const kind of theme.animals){
      const item=world.starter.find(i=>i.asset.name===kind);
      const grab=world.grab(item);grab.move({point:V(0,10),normal:V(0,1)});
      grab.drop(false);
      assert.ok(world.batch.geometry.attributes.position.array.every(Number.isFinite));
    }
    world.tick(1);world.tick(1.2);world.tick(2,true);
    world.remove(world.items[0]);
    saves[name]=JSON.stringify(serialize(world));
    world.commit([],true);world.undo();
    assert.equal(JSON.stringify(serialize(world)),saves[name]);
  }
  assert.equal(colors.size,4);
  for(const name of Object.keys(seasons)){
    world.configure(name);
    assert.equal(world.history.length,0);
    restore(world,JSON.parse(saves[name]));
    assert.equal(JSON.stringify(serialize(world)),saves[name]);
    assert.equal(world.items.length,world.starter.length-1);
  }
});

test('custom animal, rotated prop and randomized season survive a different active world',()=>{
  world.configure('Winter');
  const {items:herd,ponds}=generate(world,2026);
  world.commit(herd,true,{ponds,path:null});
  const fox=herd.find(i=>i.asset.name==='Arctic fox');
  assert.ok(world.save(turnBy(fox,.6)));
  const saved=JSON.parse(JSON.stringify(serialize(world)));
  const expected=checksum(world.batch.geometry);
  world.configure('Summer');
  world.commit([],true);
  const summerFox=world.assets.find(a=>a.name==='Arctic fox');
  assert.ok(world.save(world.fresh(summerFox)));
  assert.equal(world.items[0].asset.name,'Arctic fox');
  world.configure('Winter');
  restore(world,saved);
  assert.equal(checksum(world.batch.geometry),expected);
  assert.ok(world.items.find(i=>i.id===fox.id).asset.name==='Arctic fox');
});

test('drawing can resume around a trunk after a blocked sample',()=>{
  world.configure('Spring');
  const tree=moveTo(world.fresh(world.assets.find(a=>a.name==='Tree')),{point:V(0,0,10),normal:V(0,0,1)});
  world.apply([tree],true);
  for(const tool of ['Fence','Jetty','Draw path','Water']){
    const list=[];
    extend(world,tool,list,sphere(-24,0));
    assert.ok(extend(world,tool,list,sphere(24,0)).issue);
    const prefix=list.slice();
    for(const n of [sphere(-20,25),sphere(20,25),sphere(24,0)])extend(world,tool,list,n);
    assert.deepEqual(list.slice(0,prefix.length),prefix);
    assert.ok(list.at(-1).distanceTo(sphere(24,0))<.01);
  }
});

import {gait} from '../src/life.js';
test('continuous route interpolation, short turns and distance-driven stride',()=>{
  for(const heading of [-Math.PI,-.5,.5,Math.PI]){
    let previous=gait(0,heading,1.6,12);
    for(let i=1;i<=720;i++){
      const pose=gait(i/720,heading,1.6,12);
      assert.ok(Math.abs(pose.yaw-previous.yaw)<.05);
      assert.ok(pose.travel>=previous.travel);
      assert.ok(Math.abs(pose.walk-previous.walk)<.04);
      previous=pose;
    }
    assert.ok(Math.abs(previous.yaw)<1e-8);
    assert.equal(previous.dist,0);
    assert.equal(previous.travel,3.2);
  }
});
test('automatic rotation preserves the chosen tilted axis regardless of manual mode and cadence',()=>{
  for(const fps of [12,30,60,120]){
    const o=new Orbit();
    o.setTop(sphere(47,-81));o.rotate(.4,.6);o.mode='Z';
    const view=o.target.clone(),initial=view.clone(),pole=o.top.clone().applyQuaternion(view);
    for(let i=0;i<fps*10;i++)o.advance(view,1/fps,6);
    assert.ok(Math.abs(view.angleTo(initial)-Math.PI/3)<1e-6);
    assert.ok(o.top.clone().applyQuaternion(view).distanceTo(pole)<1e-6);
    assert.equal(o.mode,'Z');
  }
});

import {lightingAt,lightingModes,calendarSeason,defaults} from '../src/settings.js';
test('local automatic lighting joins all four presets smoothly',()=>{
  assert.equal(defaults.lighting,'Daytime');
  assert.equal(readSettings({lighting:'Day'},assert.fail).lighting,'Daytime');
  for(const mode of lightingModes)assert.equal(readSettings({lighting:mode},assert.fail).lighting,mode);
  const sample=(hour,sec=0)=>lightingAt('Automatic',new Date(2026,1,1,hour,0,sec));
  for(const [h,mode] of [[0,'Night'],[5,'Night'],[6,'Sunrise'],[7,'Daytime'],[12,'Daytime'],[17,'Daytime'],[18,'Sunset'],[19,'Night']]){
    assert.deepEqual(sample(h),lightingAt(mode));
    assert.ok(sample(h,-1).every((v,i)=>Math.abs(v-sample(h,1)[i])<.001));
  }
  assert.deepEqual(sample(6),[.5,1,0]);
  assert.deepEqual(sample(18),[.5,0,1]);
});
test('calendar follows local month boundaries only when enabled',()=>{
  assert.equal(readSettings({},assert.fail).calendar,false);
  assert.equal(readSettings({calendar:true},assert.fail).calendar,true);
  for(const [m,before,after] of [[2,'Winter','Spring'],[5,'Spring','Summer'],[8,'Summer','Autumn'],[11,'Autumn','Winter']]){
    assert.equal(calendarSeason(new Date(2026,m,1,0,0,-1)),before);
    assert.equal(calendarSeason(new Date(2026,m,1)),after);
  }
});
test('imports validate before replacement and retain undo history',()=>{
  world.configure('Autumn');
  const data=serialize(world);
  world.commit([],true);
  assert.throws(()=>restore(world,{...data,items:[0,0]},true));
  assert.throws(()=>restore(world,{...data,ponds:[[1,2,3]]},true));
  assert.equal(world.items.length,0);
  restore(world,data,true);
  assert.equal(world.items.length,data.items.length);
  world.undo();assert.equal(world.items.length,0);
  world.redo();assert.equal(world.items.length,data.items.length);
});

import {spaceLayer} from '../src/space.js';
test('Space overlays have independent timing, eco pacing and no non-space residue',()=>{
  const nodes=[],layer={replaceChildren(){nodes.length=0},append(node){nodes.push(node)}};
  const original=globalThis.document;
  try{
    globalThis.document={createElement:()=>({style:{},classList:{add(){}}})};
    const animate=spaceLayer(layer,defaults,[[5,9],[11,23]],0);
    animate(0,false);
    assert.equal(nodes.length,3);
    assert.notEqual(nodes[0].style.opacity,nodes[1].style.opacity);
    const before=nodes[0].style.opacity;
    animate(.08,true);assert.equal(nodes[0].style.opacity,before);
    animate(.16,true);assert.notEqual(nodes[0].style.opacity,before);
    let streaks=0,visible=false;
    for(let i=1;i<=300;i++){
      animate(i/10,false);
      const lit=nodes[2].style.opacity>0;
      if(lit&&!visible)streaks++;
      visible=lit;
    }
    assert.equal(streaks,1);
    for(const background of ['Solid','Gradient','Image','macOS wallpaper']){
      assert.equal(spaceLayer(layer,{...defaults,background,planets:true,nebula:true},[],0),null);
      assert.equal(nodes.length,0);
    }
  }finally{if(original)globalThis.document=original;else delete globalThis.document}
});

import {readView} from '../src/saves.js';
import {storage} from '../src/platform.js';
import {readSettings} from '../src/settings.js';
test('malformed saves fall back independently and keep healthy preferences',()=>{
  const errors=[],report=e=>errors.push(e.message);
  const old=globalThis.window;
  try{
    globalThis.window={orbitFiles:{Winter:'{"version":',Autumn:'{"version":1}'}};
    const store=storage(true,report);
    assert.equal(store.read('Winter'),null);
    assert.equal(store.read('Autumn').version,1);
    const clean=readView(null,report);
    for(const bad of [{cx:Infinity},{scale:-1},{orientation:null},{mode:'bad'},{top:[0,0,0]}])
      assert.deepEqual(readView({...clean,...bad},report),clean);
    const settings=readSettings({density:1e20,lighting:'Night',auto:'false',speed:42},report);
    assert.deepEqual(settings,{...defaults,lighting:'Night'});
    assert.equal(errors.length,9);
  }finally{if(old)globalThis.window=old;else delete globalThis.window}
});

test('all seasons export, import, undo and reject damaged terrain without mutation',()=>{
  for(const name of Object.keys(seasons)){
    world.configure(name);
    world.remove(world.items[0]);
    const data=JSON.parse(JSON.stringify({season:name,world:serialize(world)}));
    const before=checksum(world.batch.geometry);
    world.commit([],true);
    restore(world,data.world,true);
    assert.equal(checksum(world.batch.geometry),before);
    for(const broken of [{path:'AAAA'},{items:[999999]},{next:0},{version:-1},{ponds:[{points:[],erase:true}]}])
      assert.throws(()=>restore(world,{...data.world,...broken},true));
    assert.equal(checksum(world.batch.geometry),before);
    world.undo();assert.equal(world.items.length,0);
  }
});

import {precipitation} from '../src/weather.js';
import {randomize} from '../src/generate.js';
test('local precipitation falls radially, follows rotations and leaves require vegetation',()=>{
  world.configure('Autumn');
  for(const type of ['Rain','Snow','Falling leaves']){
    const effect=precipitation(world,type),pos=effect.node.geometry.attributes.position;
    assert.equal(effect.node.parent,world.world);
    effect.tick(1);
    const a=V().fromBufferAttribute(pos,0);
    effect.tick(1.001);
    const b=V().fromBufferAttribute(pos,0);
    assert.ok(a.length()<14&&b.length()<a.length());
    if(type!=='Falling leaves')assert.ok(a.angleTo(b)<.00001);
    effect.dispose();assert.equal(effect.node.parent,null);
  }
  world.apply([],true);
  assert.equal(precipitation(world,'Falling leaves'),null);
});
test('24 seeds per season produce distinct, navigable landscapes with valid habitats',()=>{
  for(const name of Object.keys(seasons)){
    world.configure(name);
    const layouts=new Set(),styles=new Set();
    for(let seed=1;seed<=24;seed++){
      const {items,ponds,route,style}=generate(world,seed);
      const scene={blank:true,terrain:{ponds},items};
      styles.add(style);
      layouts.add(JSON.stringify([route[0],ponds[0],items[0].point]));
      assert.ok(items.length>250&&items.length<=760);
      assert.ok(items.some(i=>['Cottage','Log cabin','Rose cottage'].includes(i.asset.name)));
      assert.deepEqual(new Set(items.map(i=>i.asset.name).filter(animal)),new Set(seasons[name].animals));
      for(const item of items){
        assert.equal(world.issue.call(scene,{...item,point:item.point.clone()}),'',name+' '+seed+' '+item.asset.name);
        if(item.asset.name==='Bridge'){
          const bank=p=>waterDistance(p.clone().normalize(),true,ponds);
          assert.ok(bank(item.point)<0&&bank(item.centers[1])>0&&bank(item.centers.at(-1))>0);
        }
      }
      assert.ok(route.length>80);
      for(const n of route)assert.equal(world.brushIssue.call(scene,'Draw path',n),'',name+' '+seed);
    }
    assert.equal(layouts.size,24);
    assert.equal(styles.size,6);
    const replay=()=>generate(world,3).items.map(i=>[i.asset.index,i.point,i.orientation]);
    assert.deepEqual(replay(),replay());
    randomize(world,2);
    assert.ok(world.terrain.path.some(d=>d<0));
    const saved=serialize(world);
    world.undo();world.redo();
    assert.deepEqual(serialize(world),saved);
  }
});

import {worldWriter,loadSeason,readImport} from '../src/saves.js';
test('write acknowledgement, edits during a write and retry after disk failure',async()=>{
  let value=1;
  const attempts=[],errors=[];
  const writer=worldWriter(()=>value,v=>new Promise((resolve,reject)=>attempts.push({v,resolve,reject})),e=>errors.push(e));
  const first=writer.change();
  assert.ok(writer.dirty());
  value=2;writer.change();
  attempts[0].resolve(true);
  await Promise.resolve();
  assert.equal(attempts[1].v,2);
  assert.ok(writer.dirty());
  attempts[1].reject(Error('disk full'));
  assert.equal(await first,false);
  assert.equal(errors.length,1);
  assert.ok(writer.dirty());
  const retry=writer.flush();
  assert.equal(attempts[2].v,2);
  attempts[2].resolve(true);
  assert.equal(await retry,true);
  assert.equal(writer.dirty(),false);
});
test('recover only valid backups for the affected season',()=>{
  const planet=new Planet(new T.Group());
  for(const key of ['Spring','Summer','Autumn','Winter']){
    planet.configure(key);
    const original=JSON.stringify(serialize(planet));
    const files={[key+'-backup']:original};
    for(const primary of [undefined,'{','{}','null']){
      files[key]=primary;
      const result=loadSeason(planet,key,files,()=>{});
      assert.deepEqual(result,{value:original,recovered:true});
      assert.equal(JSON.stringify(serialize(planet)),original);
    }
    files[key]=original;
    assert.equal(loadSeason(planet,key,files,assert.fail).recovered,false);
    assert.equal(loadSeason(planet,key,{[key]:'{',[key+'-backup']:'{}'},()=>{}).value,null);
  }
});
test('oversized imports fail before reading or constructing geometry',async()=>{
  await assert.rejects(readImport({size:17*1024*1024,text:assert.fail}),/16 MiB/);
  const planet=new Planet(new T.Group()),before=serialize(planet);
  for(const extra of [
    {items:Array(10001).fill(0)},
    {ponds:[{points:Array(8193).fill([1,0,0]),erase:false}]},
    {items:[[1,'Jetty',Array.from({length:300},(_,i)=>[i%2?1:-1,0,0])]]},
    {items:Array(9999).fill(planet.starter.findIndex(i=>i.asset.vertices>210))}
  ]){
    assert.throws(()=>restore(planet,{...before,...extra},true),/complexity/);
    assert.deepEqual(serialize(planet),before);
    assert.equal(planet.history.length,0);
  }
});

test('seasonal meshes isolate water edits and restore the seeded path grid',async()=>{
  const {ground}=await import('../src/terrain.js');
  const first=ground(),second=ground(),blank=ground(true);
  const before=checksum(second.geometry);
  const trail=first.readPath();
  first.restorePath(blank.readPath());
  first.sculpt([sphere(0,0)]);
  assert.notEqual(checksum(first.geometry),before);
  assert.equal(checksum(second.geometry),before);
  first.restorePath(null);
  first.sculpt([]);
  assert.deepEqual(first.readPath(),trail);
  assert.equal(checksum(first.geometry),before);
  assert.ok(blank.readPath().every(x=>x===2));
});

test('automatic wallpaper budgets follow power, motion and thermal pressure',async()=>{
  const {budget}=await import('../src/pacing.js');
  const auto=(eco,battery,thermal,radius=180,motion=false)=>budget('Automatic',eco,battery,thermal,radius,motion);
  assert.equal(auto(false,false,0).fps,20);
  assert.equal(auto(false,false,0,180,true).fps,30);
  assert.equal(auto(false,false,0,300).ratio,Infinity);
  assert.equal(auto(false,true,0).fps,15);
  assert.equal(auto(false,false,1).fps,15);
  assert.equal(auto(true,false,0).fps,10);
  assert.equal(auto(false,true,2).fps,10);
  assert.equal(auto(false,false,3).shadow,1024);
});

test('performance choices persist and override Automatic safely',async()=>{
  const {budget,modes}=await import('../src/pacing.js');
  assert.equal(readSettings({},assert.fail).quality,'Automatic');
  assert.equal(readSettings({quality:'invalid'},()=>{}).quality,'Automatic');
  for(const mode of modes)assert.equal(readSettings({quality:mode},assert.fail).quality,mode);
  assert.equal(budget('High Quality',true,true,3).shadow,2048);
  assert.equal(budget('Balanced',true,true,3).fps,30);
  assert.equal(budget('Balanced',false,false,0,180,false).fps,20);
  assert.equal(budget('Balanced',false,false,0,180,true).fps,30);
  assert.equal(budget('Balanced',false,false,0,300,false).fps,30);
  assert.equal(budget('Battery Saver',false,false,0).fps,10);
});

import {footprints} from '../src/homestead.js';
import {species} from '../src/seasons.js';
import {height,lakes,sea,waterDistance} from '../src/terrain.js';

test('all seasons retain legacy indices and accept the shared catalogue',()=>{
  assert.equal(new Set(species).size,16);
  const names=[...species,'Hen','Fallen leaves','Pumpkin',...Object.keys(footprints)];
  for(const season of Object.keys(seasons)){
    world.configure(season);
    const theme=seasons[season];
    const old=[...theme.animals,...theme.decor||[]].filter(n=>!world.catalog.some(a=>a.name===n));
    assert.deepEqual(world.assets.slice(world.catalog.length,world.catalog.length+old.length).map(a=>a.name),old);
    world.commit([],false);
    const entries=names.map((name,i)=>{
      const a=world.assets.find(a=>a.name===name);
      const normal=name==='Duck'?lakes[0].center:sphere(i*137,67-i*4);
      const point=normal.clone().multiplyScalar(height(normal));
      const item=moveTo(world.fresh(a),{normal,point});
      if(name==='Duck'){
        assert.equal(world.issue(moveTo(item,{normal:V(0,0,1),point:V(0,0,10)})),'Needs water');
      }else if(name==='Barn'){
        const n=lakes[0].center;
        assert.equal(world.issue(moveTo(item,{normal:n,point:n.clone().multiplyScalar(sea)})),'Too close to water');
      }
      return item;
    });
    world.commit([],true);
    for(const item of entries)if(item.asset.name!=='Duck')assert.equal(world.issue(item),'',item.asset.name);
    world.commit(entries,false);
    const saved=JSON.parse(JSON.stringify(serialize(world)));
    world.configure(season);
    restore(world,saved,true);
    assert.deepEqual(world.items.map(i=>i.asset.name),names);
    world.tick(0);world.tick(.2);
    for(const attr of Object.values(world.batch.geometry.attributes))assert.ok(attr.array.every(Number.isFinite));
  }
});

test('bridge spans water and checks both approaches while turning',()=>{
  world.configure('Spring');world.commit([],false);
  const n=lakes[0].center;
  const bridge=moveTo(world.fresh(world.assets.find(a=>a.name==='Bridge')),{normal:n,point:n.clone().multiplyScalar(sea)});
  assert.ok(world.save(bridge));
  assert.ok(world.save(turnBy(bridge,Math.PI/2)));
  const point=bridge.centers.at(-1);
  const lamp=moveTo(world.fresh(world.assets.find(a=>a.name==='Lantern')),{point,normal:point.clone().normalize()});
  assert.ok(collision(bridge,[lamp]));
  assert.equal(collision(turnBy(bridge,Math.PI/2),[lamp]),null);
  world.undo();assert.equal(world.items[0],bridge);
  world.redo();assert.equal(world.items[0].asset.name,'Bridge');
});

import {destinations,residents} from '../src/residents.js';
import {restLevel} from '../src/life.js';
import {insects} from '../src/weather.js';

function residentAt(name,n,bank=5){
  const asset=world.assets.find(a=>a.name===name);
  return moveTo(world.fresh(asset),{point:n.clone().multiplyScalar(height(n,bank)),normal:n});
}
test('resident templates append without populating starters or generated layouts',()=>{
  for(const season of Object.keys(seasons)){
    world.configure(season);
    assert.deepEqual(world.assets.slice(-3).map(a=>a.name),Object.keys(residents));
    for(const items of [world.items,generate(world,7).items])
      assert.ok(!items.some(i=>residents[i.asset.name]));
    const pond=sphere(0,0);
    world.commit([],true,{ponds:[pond],path:null});
    for(const [name,lon] of [['Gardener',26],['Villager',38],['Rowboat',0]])
      assert.ok(world.save(residentAt(name,sphere(lon,0),lon?5:-1)));
    const data=serialize(world);
    const original=checksum(world.batch.geometry);
    world.tick(0);world.tick(.1);
    assert.notEqual(checksum(world.batch.geometry),original);
    world.tick(.2,true);
    const still=checksum(world.batch.geometry);
    world.tick(1,true);assert.equal(checksum(world.batch.geometry),still);
    assert.deepEqual(serialize(world),data);
    world.configure(season);restore(world,data,true);
    assert.equal(checksum(world.batch.geometry),original);
    assert.equal(world.hasBoats,season!=='Winter');
  }
});

test('villagers use nearby lanes, garden beds, shore and bench access and respect barriers',()=>{
  world.configure('Summer');
  const home=sphere(0,0),person=residentAt('Villager',home);
  const actor={home,orient:new T.Quaternion().setFromRotationMatrix(
    new T.Matrix4().makeBasis(V(1,0,0),home,V(0,-1,0)))};
  const garden=residentAt('Vegetable garden',sphere(19,0));
  const bench=residentAt('Bench',sphere(0,13));
  world.apply([person,garden,bench],true,{ponds:[sphere(-21,0)],path:null});
  world.land.stroke(home,sphere(0,-16),false);world.finishPath();
  destinations(world,actor);
  assert.ok(actor.paths.length>0);
  for(const task of ['garden','sit','fish']){
    const site=actor.sites.find(s=>s.task===task);
    assert.ok(site,task);
    assert.ok(safeArc(world,person,site.end,clearance,[],site.target),task);
  }
  const target=actor.paths.at(-1);
  assert.ok(safeArc(world,person,target,clearance));
  const gardenGoal=actor.sites.find(s=>s.task==='garden').end;
  assert.ok(world.finishFence([sphere(5,-3),sphere(5,3)],'Fence'));
  assert.equal(safeArc(world,person,gardenGoal,clearance),null);
  for(let i=0;i<850;i++)world.tick(i*.1);
  assert.ok(world.batch.geometry.attributes.position.array.every(Number.isFinite));
});
test('boats need full hull clearance, avoid land and freeze on ice',()=>{
  world.configure('Summer');
  const n=sphere(0,0),boat=residentAt('Rowboat',n,-1);
  world.apply([],true);
  assert.equal(world.issue(boat),'Needs water');
  world.apply([],true,{ponds:[n],path:null});
  assert.ok(world.save(boat));
  assert.ok(safeArc(world,boat,sphere(1,0),clearance));
  assert.equal(safeArc(world,boat,sphere(9,0),clearance),null);
  assert.ok(world.brushIssue('Erase water',n));
  const still=checksum(world.batch.geometry);
  world.tick(1,false,1,{boats:false});assert.equal(checksum(world.batch.geometry),still);
  world.tick(2);world.tick(2.1);assert.notEqual(checksum(world.batch.geometry),still);
  world.configure('Winter');
  assert.equal(safeArc(world,boat,n,clearance),null);
});
test('living preferences, animal sleep cycles and bounded optional insects',()=>{
  assert.equal(defaults.fireflies||defaults.butterflies,false);
  const saved={...defaults,villagers:false,boats:false,fireflies:true,butterflies:true};
  assert.deepEqual(readSettings(saved,assert.fail),saved);
  assert.equal(restLevel('Owl',0,0),1);assert.equal(restLevel('Owl',1,0),0);
  assert.equal(restLevel('Sheep',0,0),0);assert.equal(restLevel('Sheep',1,0),1);
  world.configure('Spring');
  for(const night of [false,true]){
    const bugs=insects(world,night),attr=bugs.node.geometry.attributes.position;
    assert.ok(attr.count<=(night?24:72));
    bugs.tick(0);const before=attr.array.slice();bugs.tick(1);
    assert.notDeepEqual(attr.array,before);
    assert.ok(attr.array.every(Number.isFinite));
    bugs.dispose();assert.equal(bugs.node.parent,null);
  }
  world.apply([],true);assert.equal(insects(world,true),null);
});

import {customize,limits} from '../src/appearance.js';
import {pose,geometryFor} from '../src/world.js';
function styled(item,appearance){
  return pose(item.id,customize(item.asset,appearance),item.point,item.orientation);
}
test('custom regions, scale, reset and version 1 import preserve shared originals',()=>{
  world.configure('Summer');
  const cottage=residentAt('Cottage',sphere(0,0)),original=checksum(world.source);
  world.commit([cottage],true);
  const appearance={scale:1.2,roof:'#377a96',walls:'#eecbad'};
  const home=styled(cottage,appearance);
  assert.equal(home.asset.radius,cottage.asset.radius*1.2);
  assert.ok(home.asset.origin.clone().applyMatrix4(home.matrix).distanceTo(home.point)<1e-6);
  assert.ok(world.save(home));
  const colors=world.batch.geometry.attributes.color.array;
  const before=geometryFor(world.source,[cottage]).attributes.color.array;
  for(const key of ['roof','walls']){
    const [j]=home.asset.regions[key].ranges[0];
    assert.notDeepEqual(colors.slice(j,j+3),before.slice(j,j+3));
  }
  assert.equal(checksum(world.source),original);
  const data=JSON.parse(JSON.stringify(serialize(world)));
  const expected=checksum(world.batch.geometry);
  world.commit([],true);restore(world,data,true);
  assert.equal(checksum(world.batch.geometry),expected);
  assert.deepEqual(world.items[0].asset.appearance,appearance);
  const reset=styled(world.items[0],{});
  assert.equal(reset.asset,cottage.asset);
  assert.ok(world.save(reset));world.undo();assert.equal(checksum(world.batch.geometry),expected);
  assert.equal(world.duplicate(world.items[0]).asset,world.items[0].asset);
  for(const invalid of [{scale:40},{scale:-1},{roof:'red'},{unknown:'#ffffff'}]){
    data.items[0][4]=invalid;
    assert.throws(()=>restore(world,data,true));
    assert.equal(checksum(world.batch.geometry),expected);
  }
});
test('scaled actors retain geometry and reject overlapping or unsuitable footprints',()=>{
  world.configure('Summer');world.commit([],true);
  const a=residentAt('Bench',sphere(0,0)),b=residentAt('Bench',sphere(9,0));
  assert.ok(world.save(a)&&world.save(b));
  assert.ok(!world.save(styled(a,{scale:1.5})));
  const pond=V(0,0,1);
  world.commit([],true,{ponds:[{points:[pond],erase:false}],path:null});
  const boat=residentAt('Rowboat',pond,-1);
  assert.equal(world.issue(boat),'Needs water');
  assert.ok(world.save(styled(boat,{scale:.75})));
  const fox=styled(residentAt('Fox',sphere(40,0)),{scale:1.2});
  assert.ok(world.save(fox));
  const size=()=>new T.Box3().setFromBufferAttribute(world.batch.geometry.attributes.position).getSize(V()).length();
  const init=size();world.tick(1);world.tick(1.1,true);assert.ok(Math.abs(size()-init)<.001);
  assert.deepEqual(limits(fox.asset),[.8,1.25]);
});
test('spherical groups cross poles, duplicate, undo and reject invalid moves atomically',()=>{
  world.configure('Spring');world.commit([],true);
  const pair=[styled(residentAt('Lantern',sphere(-8,0)),{scale:1.4}),residentAt('Bench',sphere(8,0))];
  world.commit(pair,true);
  const rotation=new T.Quaternion().setFromAxisAngle(V(1),-Math.PI/2);
  const moved=world.transformGroup(pair,rotation);
  assert.ok(moved.every(i=>i.up.y>.98&&Math.abs(i.point.length()-height(i.up,5))<1e-6));
  const depth=world.history.length;
  assert.ok(world.saveGroup(moved));assert.equal(world.history.length,depth+1);
  world.undo();assert.deepEqual(world.items,pair);world.redo();assert.deepEqual(world.items,moved);
  const copies=pair.map(i=>world.duplicate(i));
  assert.ok(world.saveGroup(copies));assert.equal(world.items.length,4);
  assert.ok(!world.saveGroup(world.transformGroup(copies,rotation)));
  assert.equal(world.items.length,4);
  world.undo();assert.equal(world.items.length,2);
  world.commit(pair,true,{ponds:[moved[0].up],path:null});
  const current=world.items;
  assert.ok(!world.saveGroup(moved));assert.equal(world.items,current);
  world.hideGroup(pair);world.apply(...world.snapshot());
  assert.equal(checksum(world.batch.geometry),checksum(geometryFor(world.source,pair)));
});
test('variable water and path widths match previews, history, validation and saved terrain',()=>{
  world.configure('Winter');world.commit([],true);
  const n=sphere(0,0),edge=sphere(5,0);
  world.land.waterBrush([n],false,1.6);
  const nearest=()=>Math.min(...world.land.geometry.attributes.land.array.filter((_,i)=>i%3===1));
  const preview=nearest();assert.ok(world.finishWater([n],false,1.6));
  assert.equal(nearest(),preview);
  assert.ok(waterDistance(edge,true,world.terrain.ponds)<0);
  world.undo();assert.ok(waterDistance(edge,true,world.terrain.ponds)>0);world.redo();
  const path=sphere(70,0);world.land.stroke(path,path,false,1.6);world.finishPath();
  const saved=JSON.parse(JSON.stringify(serialize(world))),expected=checksum(world.land.geometry);
  world.commit([],true);restore(world,saved,true);assert.equal(checksum(world.land.geometry),expected);
  saved.ponds[0].width=10;assert.throws(()=>restore(world,saved,true));
  world.commit([],true);
  world.land.stroke(path,path,false,.6);
  assert.ok(Math.min(...world.land.readPath())>Math.min(...world.history.at(-1)[2].path));
  world.commit([residentAt('Lantern',sphere(10,0))],true);
  assert.equal(world.brushIssue('Water',n,.6),'');assert.ok(world.brushIssue('Water',n,1.6));
});

test('groups resample drawn structures and reject retracing without changing history',()=>{
  world.configure('Autumn');
  for(const name of ['Fence','Jetty']){
    world.commit([],true);
    const line=Array.from({length:20},(_,i)=>sphere(i*.6,5));
    const original=[world.structure(name,line),residentAt('Lantern',sphere(0,-9))];
    world.commit(original,true);
    const copies=original.map(i=>({...i,id:world.next++}));
    const depth=world.history.length;
    assert.ok(!world.saveGroup(copies));assert.equal(world.history.length,depth);
    const rotated=world.transformGroup(copies,new T.Quaternion().setFromAxisAngle(V(0,1),1));
    assert.ok(world.saveGroup(rotated));assert.equal(world.items.length,4);
    const saved=serialize(world);
    world.undo();assert.equal(world.items.length,2);
    world.redo();assert.deepEqual(serialize(world),saved);
    restore(world,JSON.parse(JSON.stringify(saved)),true);
    assert.deepEqual(serialize(world),saved);
  }
});

import {groundHeight,groundNormal} from '../src/terrain.js';
import {offsetAt,reliefCount} from '../src/landscape.js';
function landscape(tool,n,r=2,strength=.85,commit=true){
  const job=world.land.beginLandscape(world.terrain,tool,r,strength);
  world.land.previewLandscape(job,job.add(n));
  return world.finishLandscape(job,commit);
}
test('bounded sculpting spans seams and poles without new triangles, cancellation or history leaks',()=>{
  world.configure('Spring');world.commit([],true);
  const mesh=world.land.geometry,initial=checksum(mesh),count=mesh.index.count,n=V(1,1,1).normalize();
  landscape('Raise',n,2,1,false);assert.equal(checksum(mesh),initial);
  landscape('Raise',n,2,1);const hill=checksum(mesh);
  assert.ok(offsetAt(n,world.terrain.relief)>.5);
  for(const axis of [V(1),V(0,1),V(0,0,1)])assert.ok(Math.abs(offsetAt(n.clone().addScaledVector(axis,.00001),world.terrain.relief)-.55)<.001);
  world.undo();assert.equal(checksum(mesh),initial);world.redo();assert.equal(checksum(mesh),hill);
  for(let i=0;i<5;i++)landscape('Raise',n);
  assert.equal(world.terrain.relief.length,reliefCount);
  assert.equal(Math.max(...world.terrain.relief),1750);
  landscape('Smooth',n);assert.ok(Math.max(...world.terrain.relief)<=1750);
  landscape('Flatten',n,3,1);
  for(let i=0;i<4;i++)landscape('Lower',V(0,-1));
  assert.equal(Math.min(...world.terrain.relief),-720);
  assert.equal(mesh.index.count,count);assert.equal(mesh,world.land.geometry);
});
test('seasonal paint and relief survive import and reject malformed data without mutation',()=>{
  const palettes=new Set();
  for(const name of Object.keys(seasons)){
    world.configure(name);world.commit([],true);
    const before=checksum(world.land.geometry);
    for(const [i,tool] of ['Dirt','Sand','Stone','Seasonal'].entries())landscape(tool,sphere(i*30,0));
    landscape('Raise',V(0,1));
    const saved=JSON.parse(JSON.stringify(serialize(world))),expected=checksum(world.land.geometry);
    assert.notEqual(expected,before);palettes.add(expected);
    landscape('Grass paint',sphere(0,0),2,1);
    assert.notEqual(checksum(world.land.geometry),expected);
    world.commit([],true);assert.equal(checksum(world.land.geometry),before);
    restore(world,saved,true);assert.equal(checksum(world.land.geometry),expected);
    for(const key of ['paint','relief'])assert.throws(()=>restore(world,{...saved,[key]:'AAAA'},true));
    assert.equal(checksum(world.land.geometry),expected);
  }
  assert.equal(palettes.size,4);
});
test('landscaping reseats actors, plants and drawn rails while preserving paths and water level',()=>{
  world.configure('Summer');world.commit([],true);
  const n=V(0,0,1),lake=sphere(90,0);
  const items=[residentAt('Villager',n),residentAt('Birch',sphere(10,0)),residentAt('Duck',lake,-1)];
  world.commit(items,true,{ponds:[lake],path:null});
  world.land.stroke(n,sphere(0,9),false);world.finishPath();
  const line=[sphere(-6,-6),sphere(0,-6),sphere(6,-6)];
  assert.ok(world.finishFence(line));
  const path=world.land.readPath(),post=world.items.at(-1).centers[0].length();
  assert.equal(landscape('Raise',n,3,.62),'');
  for(const item of world.items.slice(0,2)){
    const d=item.point.clone().normalize();
    assert.ok(Math.abs(item.point.length()-groundHeight(world,d))<.0001);
    assert.ok(item.up.dot(groundNormal(world,d))>.999);
  }
  assert.ok(world.items.at(-1).centers[0].length()>post);
  assert.deepEqual(world.land.readPath(),path);
  landscape('Raise',lake);assert.equal(groundHeight(world,lake),sea);
  assert.equal(world.items[2].point.length(),sea);
  for(let j=0;j<200;j++)world.tick(j*.1);
  assert.ok(world.batch.geometry.attributes.position.array.every(Number.isFinite));
  const saved=serialize(world),land=checksum(world.land.geometry);
  world.commit([],true);restore(world,saved);assert.equal(checksum(world.land.geometry),land);
});
test('steep building edits roll back and cascades require a downhill shore',()=>{
  world.configure('Autumn');world.commit([residentAt('Cottage',V(0,0,1))],true);
  const before=world.history.length;
  assert.ok(landscape('Raise',V(0,0,1),1.4,1));assert.equal(world.history.length,before);
  const n=sphere(14,0);
  world.commit([],true,{ponds:[V(0,0,1)],path:null});
  assert.ok(world.toggleFall(sphere(60,0)));
  landscape('Raise',n,2,1);
  assert.equal(world.toggleFall(n),'');assert.ok(world.falls);
  assert.ok(world.falls.geometry.attributes.position.array.every(Number.isFinite));
  const saved=serialize(world);
  world.undo();assert.ok(!world.falls);world.redo();assert.ok(world.falls);
  world.commit([],true);restore(world,saved,true);assert.ok(world.falls);
  world.toggleFall(n);assert.ok(!world.falls);
});
test('generated landscape fields are repeatable, varied and seasonal',()=>{
  for(const season of Object.keys(seasons)){
    world.configure(season);randomize(world,5);
    const {relief,paint}=world.terrain;
    assert.ok(relief.some(Boolean)&&paint.some(Boolean));
    randomize(world,6);assert.notDeepEqual(world.terrain.relief,relief);
    randomize(world,5);
    assert.deepEqual(world.terrain.relief,relief);assert.deepEqual(world.terrain.paint,paint);
  }
});

import {activeId,readGallery,reviseGallery,validGallery,emptyWorld} from '../src/gallery.js';

test('gallery adopts existing slots in place and remembers each seasonal selection',()=>{
  const legacy=readGallery({read:key=>key==='active'?'Winter':null},assert.fail);
  assert.equal(activeId(legacy),'Winter');
  let g=legacy;
  for(const season of Object.keys(g.selected)){
    g=reviseGallery(g,'season',season);
    assert.equal(activeId(g),season);
    g=reviseGallery(g,'duplicate','Hillside');
    assert.throws(()=>reviseGallery(g,'create',' hillside '));
    assert.equal(validGallery(g),true);
  }
  const restored=readGallery({read:key=>key==='gallery'?{}:g},()=>{});
  assert.equal(activeId(reviseGallery(restored,'season','Winter')),g.selected.Winter);
  assert.throws(()=>reviseGallery(g,'select','Summer/../settings'));
  assert.equal(legacy.entries.length,4);
});
test('gallery rename keeps identity and deletion always leaves a usable slot',()=>{
  let g=readGallery({read:()=>null},assert.fail);
  g=reviseGallery(g,'create','Lake');
  const id=activeId(g);
  g=reviseGallery(g,'rename',' Cove ');
  assert.equal(activeId(g),id);
  assert.equal(g.entries.at(-1).name,'Cove');
  g=reviseGallery(g,'delete');
  assert.equal(activeId(g),'Summer');
  g=reviseGallery(g,'delete');
  assert.notEqual(activeId(g),'Summer');
  assert.equal(g.entries.length,4);
  assert.equal(validGallery(g),true);
  assert.deepEqual(emptyWorld().items,[]);
});

test('web storage keeps the legacy prefix, separates worlds and rotates recovery records',async()=>{
  const old=globalThis.localStorage,records=new Map();
  globalThis.localStorage={
    getItem:key=>records.get(key)??null,
    setItem:(key,value)=>records.set(key,value),
    removeItem:key=>records.delete(key)
  };
  try{
    const store=storage(false,assert.fail);
    const first=JSON.stringify(emptyWorld());
    records.set('littleOrbit.v1.Summer',first);
    assert.equal((await store.load('Summer')).Summer,first);
    const g=reviseGallery(readGallery(store,assert.fail),'duplicate','Lake');
    const id=activeId(g);
    store.saveRecord(id,first,null);
    store.saveRecord(id,'{',first);
    const saved=await store.load(id);
    assert.equal(saved[id+'-backup'],first);
    await store.remove(id);
    assert.equal((await store.load(id))[id],null);
    assert.equal((await store.load('Summer')).Summer,first);
  }finally{
    if(old===undefined)delete globalThis.localStorage;
    else globalThis.localStorage=old;
  }
});
