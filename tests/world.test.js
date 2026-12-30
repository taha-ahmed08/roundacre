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
