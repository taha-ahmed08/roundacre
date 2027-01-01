import * as T from 'three';
import {Model,V,paint,basis} from './models.js';
import {paintRegions} from './appearance.js';
import {cascade,cascades} from './cascade.js';
import {offsetAt} from './landscape.js';
import {height,groundHeight,groundNormal,ground,patches,waterDistance,pondBank} from './terrain.js';
import {village} from './village.js';
import {fenceRun,boardwalk} from './fence.js';
import {seasons,seasonalAssets,replacement,atmosphere} from './seasons.js';
import {footprints} from './homestead.js';
import {isVillager} from './residents.js';
import {life,animal} from './life.js';
import {farm} from './animals.js';
import {garden} from './garden.js';

// Keep a range for each prop in the original polygon buffers. Idle rendering
// still costs a single draw for all static props, independent of object count.
class Catalog extends Model {
  assets=[];
  start(name,normal,radius,yaw=0){
    this.close();
    const origin=normal.clone().multiplyScalar(height(normal));
    this.current={index:this.assets.length,name,origin,radius,yaw,up:normal.clone(),vertex:this.positions.length/3,
      first:this.indices.length,shadeStart:patches.length};
    this.assets.push(this.current);
  }
  animate(node,tick){Object.assign(this.current,{node,tick})}
  close(){
    const a=this.current;
    if(!a)return;
    a.vertices=this.positions.length/3-a.vertex;
    a.count=this.indices.length-a.first;
    a.shadows=patches.slice(a.shadeStart);
  }
}

const foundations=new Set(['Cottage','Windmill','Barn','Rose cottage','Log cabin','Greenhouse','Gazebo','Fountain','Crop field','Vegetable garden']);
function slopeIssue(planet,item){
  if(!planet.terrain.relief)return '';
  const {name,radius}=item.asset,n=item.point.clone().normalize();
  if(foundations.has(name)){
    const along=V().crossVectors(n,Math.abs(n.y)>.9?V(1):V(0,1)).normalize();
    const center=offsetAt(n,planet.terrain.relief);
    for(let i=0;i<8;i++){
      const rim=n.clone().addScaledVector(along,radius*.09).normalize();
      if(Math.abs(offsetAt(rim,planet.terrain.relief)-center)>.42)return 'Flatten the ground around '+name.toLowerCase();
      along.applyAxisAngle(n,Math.PI/4);
    }
  }
  if(!offsetAt(n,planet.terrain.relief))return '';
  if(foundations.has(name)||animal(name)||isVillager(name)||name==='Bridge'){
    if(groundNormal(planet,n).dot(n)<(foundations.has(name)?.93:.84))return 'Slope too steep for '+name.toLowerCase();
  }
  return '';
}
const detail=new Set(['Grass','Pebble','Ripple','Flower','Fallen leaves']);
// Signed clearance from ground contact, independent of eaves and foliage.
export function clearance(item,n){
  const {name,radius,up,yaw}=item.asset;
  if(name==='Fence'){
    // Continuous rails also stop small animals between posts.
    let distance=Infinity;
    for(let i=1;i<item.centers.length;i++){
      const a=item.centers[i-1].clone().normalize(),ab=item.centers[i].clone().normalize().sub(a);
      const t=T.MathUtils.clamp(n.clone().sub(a).dot(ab)/(ab.lengthSq()||1),0,1);
      distance=Math.min(distance,a.addScaledVector(ab,t).distanceToSquared(n));
    }
    return Math.sqrt(distance)*10-.13;
  }
  if(name==='Cottage'||name==='Jetty'&&!item.asset.line){
    const local=n.clone().multiplyScalar(10).applyMatrix4(item.matrix.clone().invert())
      .applyMatrix4(basis(up,name==='Jetty'?1.02:yaw,1,item.asset.origin.length()).invert());
    if(local.y< -5)return Infinity;
    const s=(item.asset.base||item.asset).radius/2.3;
    return Math.hypot(Math.max(0,Math.abs(local.x)-(name==='Jetty'?.46:2.01*s)),
      Math.max(0,Math.abs(local.z)-(name==='Jetty'?1:1.68*s)))*(item.asset.scale||1);
  }
  const r=['Tree','Apple tree','Cherry tree','Pine','Birch'].includes(name)?radius*.26:
    name==='Windmill'?radius*.95:radius;
  let d=Infinity;
  for(const c of item.centers)d=Math.min(d,Math.max(0,2-2*c.dot(n)/c.length()));
  return Math.sqrt(d)*10-r;
}
export function pose(id,asset,point=asset.origin,orientation=new T.Quaternion()){
  const scale=asset.scale||1;
  const matrix=new T.Matrix4().makeRotationFromQuaternion(orientation).scale(V(scale,scale,scale));
  matrix.setPosition(point.clone().sub(asset.origin.clone().multiplyScalar(scale).applyQuaternion(orientation)));
  const up=asset.up.clone().applyQuaternion(orientation);
  const shadows=scale===1&&point===asset.origin&&asset.name!=='Fence'?asset.shadows:asset.shadows.map(p=>({...p,r2:p.r2*scale*scale,n:p.n.clone().multiplyScalar(height(p.n)).applyMatrix4(matrix).normalize()}));
  const centers=[point];
  if(asset.name==='Bridge'){
    const along=V(0,0,1).applyMatrix4(basis(asset.up)).applyQuaternion(orientation);
    for(const step of [-3,-2,-1,1,2,3])centers.push(point.clone().addScaledVector(along,step*.49*scale));
  }
  if(asset.name==='Jetty'&&!asset.line){
    const frame=basis(asset.up,1.02,1,asset.origin.length()+.19).premultiply(matrix);
    centers.length=0;
    for(let i=-4;i<=4;i++)centers.push(V(0,0,i*.24).applyMatrix4(frame));
  }
  if(asset.name==='Fence'){
    centers.length=0;
    for(const {n} of shadows){
      const next=n.clone().multiplyScalar(height(n));
      if(centers.length)centers.push(centers.at(-1).clone().lerp(next,.5));
      centers.push(next);
    }
  }
  return {id,asset,point,orientation,matrix,up,shadows,centers};
}

// Transport the current tangent frame between hit normals. There is no
// longitude reference to collapse at a pole or wrap at the date line.
export function moveTo(item,{point,normal}){
  const turn=new T.Quaternion().setFromUnitVectors(item.up,normal);
  return pose(item.id,item.asset,point,turn.multiply(item.orientation).normalize());
}
export function turnBy(item,radians){
  const turn=new T.Quaternion().setFromAxisAngle(item.up,radians);
  return pose(item.id,item.asset,item.point,turn.multiply(item.orientation).normalize());
}
export function collision(candidate,items,relief=false){
  const a=candidate.asset;
  // In-place turns preserve circular footprints, even for closely spaced
  // objects in the authored starter scene. Fences sweep an arc and must recheck.
  const prior=items.find(i=>i.id===candidate.id);
  if(prior?.point===candidate.point&&prior.asset.radius===a.radius&&!['Fence','Bridge'].includes(a.name))return null;
  for(const other of items){
    if(other.id===candidate.id)continue;
    const b=other.asset;
    // Ground cover may grow beneath larger scenery. Prevent stacking copies.
    if(detail.has(b.name)&&a.name!==b.name)continue;
    if(detail.has(a.name)&&a.name!==b.name&&b.name!=='Cottage'&&b.name!=='Windmill'&&!footprints[b.name])continue;
    const limit=(a.radius+b.radius)**2;
    for(const p of candidate.centers)for(const q of other.centers)
      if(p.distanceToSquared(q)<limit||relief&&200*(1-p.dot(q)/(p.length()*q.length()))<limit)return other;
  }
  return null;
}

const identityMatrix=new T.Matrix4();
function copyPart(src,a,offset,positions,colors,normals,indices,first,matrix,orientation){
  const start=a.vertex*3,end=start+a.vertices*3;
  colors.set(a.colors||src.attributes.color.array.subarray(start,end),offset*3);
  if(a.appearance)paintRegions(a,colors,offset*3);
  // Rigid transforms preserve the local normals of every disjoint model.
  if(matrix.equals(identityMatrix)){
    positions.set(src.attributes.position.array.subarray(start,end),offset*3);
    normals.set(src.attributes.normal.array.subarray(start,end),offset*3);
  }else{
    const v=V();
    for(let j=0;j<a.vertices;j++){
      v.fromBufferAttribute(src.attributes.normal,a.vertex+j).applyQuaternion(orientation).toArray(normals,3*(offset+j));
      v.fromBufferAttribute(src.attributes.position,a.vertex+j).applyMatrix4(matrix).toArray(positions,3*(offset+j));
    }
  }
  for(let j=0;j<a.count;j++)indices[first+j]=src.index.array[a.first+j]+offset-a.vertex;
}

export function geometryFor(source,items){
  let nv=0,ni=0;
  for(const {asset} of items){nv+=asset.vertices;ni+=asset.count}
  const positions=new Float32Array(nv*3), colors=new Float32Array(nv*3), indices=new Uint32Array(ni);
  const normals=new Float32Array(nv*3);
  let vertex=0,index=0;
  for(const item of items){
    copyPart(item.asset.source||source,item.asset,vertex,positions,colors,normals,indices,index,item.matrix,item.orientation);
    vertex+=item.asset.vertices;index+=item.asset.count;
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.BufferAttribute(positions,3));
  g.setAttribute('color',new T.BufferAttribute(colors,3));
  g.setAttribute('normal',new T.BufferAttribute(normals,3));
  g.setIndex(new T.BufferAttribute(indices,1));
  return g;
}

export class Planet {
  history=[]; future=[]; animated=new T.Group(); ends=[];
  constructor(world){
    patches.length=0;
    const models=new Catalog(),taken=[],claim=(n,r)=>taken.push({n,r});
    village(models,claim);farm(models,claim);garden(models,taken,claim);models.close();
    this.source=models.mesh().geometry;
    this.assets=models.assets;
    this.starter=this.assets.map((a,i)=>pose(i,a));
    this.original=this.starter;
    this.catalog=this.assets;
    this.next=this.starter.length;
    this.land=ground();this.blank=false;this.world=world;
    this.batch=new T.Mesh(this.source,paint);
    this.batch.castShadow=this.batch.receiveShadow=true;
    world.add(this.land,this.batch,this.animated);
    this.apply(this.starter);
  }
  configure(name){
    const theme=this.theme=seasons[name];
    this.weather?.dispose();
    this.weather=atmosphere(this.world,theme);
    this.history=[];this.future=[];this.next=this.original.length;
    this.assets=seasonalAssets(this.catalog,this.source,theme);
    const counts={};
    this.starter=[];
    for(const item of this.original){
      const kind=replacement(theme,item,counts);
      if(!kind)continue;
      const a=kind===item.asset.name?this.assets[item.asset.index]:this.assets.find(a=>a.name===kind);
      if(a===item.asset)this.starter.push(item);
      else if(kind===item.asset.name)this.starter.push(pose(item.id,a));
      else {
        const frame=basis(item.up,item.asset.yaw).multiply(basis(a.up).invert());
        this.starter.push(pose(item.id,a,item.point,new T.Quaternion().setFromRotationMatrix(frame)));
      }
    }
    this.blank=null;
    this.apply(this.starter);
  }
  fresh(asset){return pose(this.next++,asset)}
  duplicate(item){return pose(this.next++,item.asset,item.point,item.orientation)}
  snapshot(){return [this.items,this.blank,this.terrain]}
  apply(items,blank=false,terrain={ponds:[],path:null}){
    const rebuild=blank!==this.blank;
    if(blank!==this.blank){
      this.world.remove(this.land);
      this.land.geometry.dispose();this.land.material.dispose();
      this.land=ground(blank,this.theme);this.world.add(this.land);
      this.blank=blank;
    }
    if(rebuild?terrain.ponds.length||terrain.relief:terrain.ponds!==this.terrain?.ponds||terrain.relief!==this.terrain?.relief)
      this.land.sculpt(terrain.ponds,terrain.relief||null);
    if(rebuild?terrain.paint:terrain.paint!==this.terrain?.paint)this.land.paint(terrain.paint);
    if(rebuild?terrain.path:terrain.path!==this.terrain?.path)this.land.restorePath(terrain.path);
    const refresh=rebuild||terrain.falls!==this.terrain?.falls||terrain.relief!==this.terrain?.relief||terrain.ponds!==this.terrain?.ponds;
    this.terrain=terrain;
    this.items=items;
    if(refresh){
      if(this.falls){this.world.remove(this.falls);this.falls.geometry.dispose();this.falls=null}
      this.streams=(terrain.falls||[]).map(n=>cascade(this,n)).filter(Boolean);
      if(this.streams.length){
        this.falls=cascades(this.streams,this.theme?.ice);
        this.world.add(this.falls);
      }
    }
    if(this.batch.geometry!==this.source)this.batch.geometry.dispose();
    this.batch.geometry=items===this.original?this.source:geometryFor(this.source,items);
    this.animated.clear();
    this.ends=[];
    let end=0,vertex=0;
    this.offsets=new Map();
    for(const item of items){
      this.offsets.set(item.id,vertex);
      vertex+=item.asset.vertices;
      end+=item.asset.count;
      this.ends.push(end);
      if(item.asset.node){
        const node=item.asset.node.clone();
        node.applyMatrix4(item.matrix);
        node.userData.owner=item;
        this.animated.add(node);
      }
    }
    this.animateAnimals=life(this,clearance);
    this.land.reShade(items.flatMap(item=>item.shadows));
  }
  tick(t,stop=false,animalTime=t,options,night){
    this.weather?.tick(t);
    this.animateAnimals(animalTime,stop,options,night);
    for(const node of this.animated.children)node.userData.owner.asset.tick(node,t);
  }
  // Rotate anchors as a rigid group on the sphere, then resample each elevation.
  transformGroup(group,rotation){
    return group.map(item=>{
      const {asset,id}=item;
      if(asset.line)return this.structure(asset.name,asset.line.map(n=>n.clone().applyQuaternion(rotation)),id);
      const n=item.point.clone().normalize().applyQuaternion(rotation);
      const point=n.clone().multiplyScalar(groundHeight(this,n));
      const aligned=new T.Quaternion().setFromUnitVectors(item.up.clone().applyQuaternion(rotation),groundNormal(this,n));
      return pose(id,asset,point,aligned.multiply(rotation).multiply(item.orientation).normalize());
    });
  }
  groupIssue(group){
    const ids=new Set(group.map(i=>i.id));
    const scene=Object.create(this);
    scene.items=this.items.filter(i=>!ids.has(i.id));
    // Check movable props before runs, which have their own ground-contact rules.
    for(const item of group){
      if(item.asset.line)continue;
      const issue=scene.issue(item,true);
      if(issue)return issue;
      scene.items.push(item);
    }
    for(const item of group){
      const {name,line}=item.asset;
      if(!line)continue;
      if(scene.fenceOverlap(line,name))return 'Overlapping '+name.toLowerCase();
      for(const n of line){
        const issue=scene.brushIssue(name,n);
        if(issue)return issue;
      }
      scene.items.push(item);
    }
    return '';
  }
  saveGroup(group){
    if(!group.length||this.groupIssue(group))return false;
    const changes=new Map(group.map(i=>[i.id,i]));
    const items=this.items.map(i=>{
      const next=changes.get(i.id);changes.delete(i.id);
      return next||i;
    });
    this.commit(items.concat([...changes.values()]));
    return true;
  }
  hideGroup(group){
    if(this.batch.geometry===this.source)this.batch.geometry=this.source.clone();
    const attr=this.batch.geometry.attributes.position;
    const ids=new Set(group.map(i=>i.id));
    for(const item of group){
      const first=this.offsets.get(item.id)*3;
      attr.array.fill(0,first,first+item.asset.vertices*3);
    }
    attr.clearUpdateRanges();attr.needsUpdate=true;
    for(const node of this.animated.children)if(ids.has(node.userData.owner.id))node.visible=false;
    this.land.reShade(this.items.flatMap(i=>ids.has(i.id)?[]:i.shadows));
  }
  // Only update the selected vertex range during single-object drags.
  grab(item){
    const g=this.batch.geometry;
    if(g===this.source)this.batch.geometry=g.clone();
    const offset=this.offsets.get(item.id);
    const node=this.animated.children.find(child=>child.userData.owner===item);
    if(item.shadows.length)this.land.reShade(this.items.flatMap(i=>i===item?[]:i.shadows));
    const {position,normal}=this.batch.geometry.attributes,v=V();
    let current=item;
    return {
      move:hit=>{
        current=moveTo(current,hit);
        const a=current.asset;
        for(let j=0;j<a.vertices;j++){
          v.fromBufferAttribute((a.source||this.source).attributes.position,a.vertex+j).applyMatrix4(current.matrix);
          position.setXYZ(offset+j,v.x,v.y,v.z);
          v.fromBufferAttribute((a.source||this.source).attributes.normal,a.vertex+j).applyQuaternion(current.orientation);
          normal.setXYZ(offset+j,v.x,v.y,v.z);
        }
        for(const attr of [position,normal]){
          attr.clearUpdateRanges();attr.addUpdateRange(offset*3,a.vertices*3);attr.needsUpdate=true;
        }
        this.batch.geometry.boundingSphere=null;
        if(node){
          a.node.updateMatrix();
          current.matrix.clone().multiply(a.node.matrix).decompose(node.position,node.quaternion,node.scale);
        }
        return current;
      },
      drop:valid=>{
        if(valid&&current!==item&&this.save(current))return current;
        this.apply(...this.snapshot());
        return item;
      }
    };
  }
  commit(items,blank,terrain){
    // World replacement passes a base terrain flag, regular prop edits inherit terrain.
    terrain??=blank===undefined&&items!==this.starter?this.terrain:{ponds:[],path:null};
    blank??=items===this.starter?false:this.blank;
    this.history.push(this.snapshot());
    if(this.history.length>80)this.history.shift();
    this.future.length=0;
    this.apply(items,blank,terrain);this.onChange?.();
  }
  // Rebuild terrain-bound structures once, on release. The preview mutates only
  // the land buffers, so a cancelled or blocked stroke has no history entry.
  reseat(items,terrain,blank=this.blank,previous=this.terrain){
    const scene=Object.create(this);
    scene.terrain=terrain;scene.blank=blank;
    const result=[];
    for(const item of items){
      const {asset,point}=item;
      if(asset.line){result.push(scene.structure(asset.name,asset.line,item.id));continue}
      if(['Fence','Jetty'].includes(asset.name)&&item.centers.some(c=>{
        const p=c.clone().normalize();
        return Math.abs(offsetAt(p,terrain.relief)-offsetAt(p,previous.relief))>.001;
      })){
        result.push(scene.structure(asset.name,item.centers.map(c=>c.clone().normalize()),item.id));continue;
      }
      const n=point.clone().normalize();
      const h=groundHeight(scene,n);
      const old=height(n,waterDistance(n,blank,previous.ponds),previous.relief);
      if(foundations.has(asset.name)||asset.name==='Bridge'||Math.abs(h-old)>.001){
        const issue=slopeIssue(scene,item);
        if(issue)return {issue};
      }
      if(Math.abs(h-old)<.0001){result.push(item);continue}
      const normal=groundNormal(scene,n);
      result.push(moveTo(item,{point:n.clone().multiplyScalar(h),normal}));
    }
    return {items:result};
  }
  toggleFall(n){
    const falls=this.terrain.falls||[];
    const index=falls.findIndex(p=>p.distanceTo(n)<.075);
    if(index>=0){
      this.commit(this.items,this.blank,{...this.terrain,falls:falls.filter((_,i)=>i!==index)});
      return '';
    }
    if(falls.length>=8)return 'Waterfall limit reached';
    const line=cascade(this,n);
    if(!line)return 'Choose a higher downhill bank near water';
    if(this.items.some(i=>!detail.has(i.asset.name)&&line.some(p=>clearance(i,p.clone().normalize())<.2)))return 'Blocked waterfall';
    this.commit(this.items,this.blank,{...this.terrain,falls:[...falls,n]});
    return '';
  }
  finishLandscape(stroke,commit){
    const terrain={...this.terrain,[stroke.key]:stroke.values};
    if(stroke.key==='paint'){
      if(commit&&stroke.dirty)this.commit(this.items,this.blank,terrain);
      else this.land.paint(this.terrain.paint);
      return '';
    }
    const next=commit&&stroke.dirty?this.reseat(this.items,terrain):{};
    if(next.items)this.commit(next.items,this.blank,terrain);
    else this.land.sculpt(this.terrain.ponds);
    return next.issue||'';
  }
  brushIssue(tool,n,width=1){
    const fence=tool==='Fence',jetty=tool==='Jetty',erase=tool==='Erase water';
    if(tool==='Erase path')return '';
    const path=tool==='Draw path';
    if(this.streams?.some(line=>line.some(p=>p.clone().normalize().distanceTo(n)<.045))&&(fence||path||jetty))return 'Blocked by waterfall';
    if(this.terrain.relief&&(fence||path||jetty)&&groundNormal(this,n).dot(n)<.77)return 'Slope too steep';
    if((fence||path)&&waterDistance(n,this.blank,this.terrain.ponds)<(path?.41*width+.25:.32))return 'Too close to water';
    for(const item of this.items){
      const {name}=item.asset;
      if(detail.has(name)||name==='Bridge'&&(path||tool==='Water')||fence&&name==='Fence'||jetty&&name==='Jetty')continue;
      if(path&&!footprints[name]&&!['Cottage','Windmill','Tree','Pine','Apple tree','Cherry tree','Rock'].includes(name))continue;
      if(!erase&&!jetty&&['Duck','Lily pad','Rowboat'].includes(name))continue;
      if(erase&&!['Duck','Lily pad','Rowboat','Jetty','Reeds'].includes(name))continue;
      const margin=path?.23*width:fence?.14:jetty?.46:erase?.94*width+.06:.72*width+.67;
      if(clearance(item,n)<margin)return 'Blocked by '+name.toLowerCase();
    }
    return '';
  }
  finishWater(points,erase,width=1){
    if(!points.length||points.some(n=>this.brushIssue(erase?'Erase water':'Water',n,width))){
      this.land.sculpt(this.terrain.ponds);return false;
    }
    if(erase&&points.every(n=>waterDistance(n,this.blank,this.terrain.ponds)>.94*width+.61)){
      this.land.sculpt(this.terrain.ponds);return false;
    }
    const ponds=[...this.terrain.ponds,width===1?{points,erase}:{points,erase,width}];
    const items=this.items.filter(i=>!detail.has(i.asset.name)||
      !(erase?i.asset.name==='Ripple':true)||!points.some(n=>i.point.clone().normalize().distanceToSquared(n)<((.72*width+.8)/10)**2));
    const terrain={...this.terrain,ponds};
    const next=this.reseat(items,terrain);
    if(next.issue){this.land.sculpt(this.terrain.ponds);return false}
    this.commit(next.items,this.blank,terrain);
    return true;
  }
  snapPost(n,tool='Fence'){
    let nearest=n,best=tool==='Fence'?.065:.044;
    for(const item of this.items)if(item.asset.name===tool){
      const anchors=tool==='Jetty'?item.centers.map(c=>({n:c.clone().normalize()})):item.shadows;
      for(const p of anchors){
        const d=n.distanceTo(p.n);
        if(d<best){best=d;nearest=p.n}
      }
    }
    return nearest;
  }
  fenceOverlap(line,kind='Fence'){
    // Permit joins at end posts, but reject retracing an existing rail.
    for(const item of this.items){
      if(item.asset.name!==kind)continue;
      let length=0;
      const centers=item.centers.map(c=>c.clone().normalize());
      for(let i=1;i<line.length;i++){
        if(centers.some(c=>c.distanceToSquared(line[i])<.0012)){
          length+=line[i-1].distanceTo(line[i]);
          if(length>.087)return true;
        }else length=0;
      }
    }
    return false;
  }
  structure(name,line,id=this.next++){
    const run=(name==='Jetty'?boardwalk:fenceRun)(this,line);
    if(!run)return null;
    const {source,centers,shadows}=run;
    const asset={name,line,source,origin:centers[0],up:line[0],radius:name==='Jetty'?.45:.23,shadows,
      first:0,vertex:0,vertices:source.attributes.position.count,count:source.index.count};
    return {...pose(id,asset),centers,shadows};
  }
  finishFence(line,name='Fence'){
    if(name==='Fence'&&this.fenceOverlap(line)||line.some(n=>this.brushIssue(name,n)))return false;
    const item=this.structure(name,line);
    if(!item)return false;
    this.commit([...this.items,item]);
    return true;
  }
  pathIssue(n,width){return this.brushIssue('Draw path',n,width)}
  finishPath(){
    const path=this.land.readPath();
    this.commit(this.items,this.blank,{...this.terrain,path});
  }
  issue(candidate,grouped=false){
    const {name,radius}=candidate.asset;
    if(name==='Ripple'||!grouped&&['Fence','Jetty'].includes(name)&&!this.items.some(i=>i.id===candidate.id))return 'Use a drawing tool';
    if((isVillager(name)||name==='Rowboat')&&!this.items.some(i=>i.id===candidate.id)){
      if(isVillager(name)&&this.items.filter(i=>isVillager(i.asset.name)).length>=24)return 'Villager limit reached';
      if(name==='Rowboat'&&this.items.filter(i=>i.asset.name===name).length>=12)return 'Boat limit reached';
    }
    const aquatic=['Duck','Lily pad','Rowboat'].includes(name);
    for(const p of candidate.centers){
      const d=waterDistance(p.clone().normalize(),this.blank,this.terrain.ponds,((radius*1.18+1.5)/10)**2);
      if(aquatic&&d> -radius*(name==='Rowboat'?1:.7))return 'Needs water';
      const clearance=name==='Cottage'?radius*1.18+.28:radius+.05;
      if(!aquatic&&!['Jetty','Reeds','Bridge'].includes(name)&&d<clearance)return 'Too close to water';
      if(name==='Jetty'&&Math.abs(d)>1)return 'Needs a shoreline';
    }
    if(this.streams?.some(line=>line.some(p=>clearance(candidate,p.clone().normalize())<.2)))return 'Blocked by waterfall';
    const slope=slopeIssue(this,candidate);
    if(slope)return slope;
    const other=collision(candidate,this.items,!!this.terrain.relief);
    return other?'Blocked by '+other.asset.name.toLowerCase():'';
  }
  pondIssue(n){
    if(waterDistance(n,this.blank,this.terrain.ponds)<2.25)return 'Too close to water';
    for(const item of this.items){
      if(detail.has(item.asset.name)||['Rock','Shrub'].includes(item.asset.name))continue;
      const margin=item.asset.radius*(item.asset.name==='Cottage'?1.18:1)+.68;
      if(item.centers.some(p=>pondBank(p.clone().normalize(),n)<margin))return 'Blocked by '+item.asset.name.toLowerCase();
    }
    return '';
  }
  addPond(n){
    if(this.pondIssue(n))return false;
    const items=this.items.filter(i=>{
      if(!detail.has(i.asset.name)&&!['Rock','Shrub'].includes(i.asset.name))return true;
      return pondBank(i.point.clone().normalize(),n)>i.asset.radius+.68;
    });
    this.commit(items,this.blank,{...this.terrain,ponds:[...this.terrain.ponds,n.clone()]});
    return true;
  }
  save(candidate){
    if(this.issue(candidate))return false;
    const idx=this.items.findIndex(item=>item.id===candidate.id);
    const items=this.items.slice();
    items[idx<0?items.length:idx]=candidate;
    this.commit(items);
    return true;
  }
  remove(item){this.commit(this.items.filter(i=>i.id!==item.id))}
  undo(){
    if(this.history.length){this.future.push(this.snapshot());this.apply(...this.history.pop());this.onChange?.()}
  }
  redo(){
    if(this.future.length){this.history.push(this.snapshot());this.apply(...this.future.pop());this.onChange?.()}
  }
  // Raycaster returns world points but interpolated normals in geometry space.
  terrainHit(ray){
    const hit=ray.intersectObject(this.land,false)[0];
    if(!hit)return null;
    const point=this.land.worldToLocal(hit.point);
    const normal=hit.normal.clone().normalize();
    if(normal.dot(point)<0)normal.negate();
    return {point,normal,distance:hit.distance};
  }
  pick(ray){
    const hit=ray.intersectObjects([this.batch,this.animated],true)[0];
    if(!hit||hit.distance>(this.terrainHit(ray)?.distance??Infinity)+.001)return null;
    if(hit.object===this.batch){
      const owner=this.items[this.ends.findIndex(end=>hit.faceIndex*3<end)];
      return owner.asset.name==='Ripple'?null:owner;
    }
    return hit.object.parent.userData.owner;
  }
}
