import * as T from 'three';
import {mergeVertices} from 'three/addons/utils/BufferGeometryUtils.js';
export const V = (x=0,y=0,z=0)=>new T.Vector3(x,y,z);
export const pi = Math.PI, rad = pi/180;
export function random(seed) {
  return (a=0,b=1)=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0; return a+(b-a)*seed/4294967296};
}
export const rnd=random(1241), pick=list=>list[Math.floor(rnd(0,list.length))];
export function sphere(lon,lat){
  const a=lon*rad,b=lat*rad;
  return V(Math.sin(a)*Math.cos(b),Math.sin(b),Math.cos(a)*Math.cos(b));
}
export function basis(n, yaw=0, size=1, radius=0){
  const x=V(n.z,0,-n.x).normalize(),z=V().crossVectors(x,n);
  return new T.Matrix4().makeBasis(x,n,z).multiply(new T.Matrix4().makeRotationY(yaw))
    .scale(V(size,size,size)).setPosition(n.clone().multiplyScalar(radius));
}
export const transform=(x,y,z,rx=0,ry=0,rz=0)=>new T.Matrix4().makeRotationFromEuler(new T.Euler(rx,ry,rz,'YXZ')).setPosition(x,y,z);
const cache=new Map();
function unit(id,generate) {
  if(!cache.has(id)){
    const geo=generate();
    geo.deleteAttribute('normal');geo.deleteAttribute('uv');
    cache.set(id,mergeVertices(geo));
  }
  return cache.get(id);
}
const vec=V(),color=new T.Color();
export const paint=new T.MeshLambertMaterial({vertexColors:true,flatShading:true});
// HDR vertex colors distinguish windows and lantern glass from painted surfaces.
export const glow={value:0};
paint.onBeforeCompile=shader=>{
  shader.uniforms.nightGlow=glow;
  shader.fragmentShader='uniform float nightGlow;\n'+shader.fragmentShader;
  shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>', `
    #include <emissivemap_fragment>
    totalEmissiveRadiance+=step(1.35,diffuseColor.r)*vec3(.76,.326,.024)+step(1.05,diffuseColor.r)*nightGlow*vec3(1.14,.52,.075);
  `);
};
// Stamp the parts into one indexed mesh per batch, including a subtle baked gradient.
export class Model {
  positions=[]; colors=[]; indices=[]; matrix=new T.Matrix4();
  region(key,hex,draw){
    const owner=this.current||this,offset=(owner.vertex||0)*3;
    const regions=owner.regions??={};
    const region=regions[key]??={color:'#'+hex.toString(16).padStart(6,'0'),ranges:[]};
    const start=this.positions.length;
    draw();
    region.ranges.push([start-offset,this.positions.length-offset]);
  }
  group(frame,draw){
    const prev=this.matrix;
    this.matrix=prev.clone().multiply(frame);
    draw();this.matrix=prev;
  }
  shape(geo,frame,w,h,d,tint,shade=0){
    const mat=frame.premultiply(this.matrix).scale(V(w,h,d));
    const attr=geo.attributes.position,first=this.positions.length/3;
    color.set(tint);
    for(let i=0;i<attr.count;i++){
      vec.fromBufferAttribute(attr,i);
      const lum=1+shade*(vec.y-1);
      vec.applyMatrix4(mat);
      this.positions.push(vec.x,vec.y,vec.z);
      this.colors.push(color.r*lum,color.g*lum,color.b*lum);
    }
    const ids=geo.index.array;
    for(let i=0;i<ids.length;i++)this.indices.push(first+ids[i]);
  }
  box(c,x,y,z,w,h,d,rx,ry,rz){
    this.shape(unit('box',()=>new T.BoxGeometry()),transform(x,y,z,rx,ry,rz),w,h,d,c);
  }
  ball(c,x,y,z,w,h=w,d=w,detail=0,ry=0,rz=0,rx=0){
    this.shape(unit('ball'+detail,()=>new T.IcosahedronGeometry(1,detail)),transform(x,y,z,rx,ry,rz),w,h,d,c,.19);
  }
  tube(c,x,y,z,bottom,top,h,n=8,rx,ry,rz){
    const ratio=Math.round(top/bottom*100)/100;
    this.shape(unit('t'+n+'-'+ratio,()=>new T.CylinderGeometry(ratio,1,1,n)),transform(x,y,z,rx,ry,rz),bottom,h,bottom,c,.14);
  }
  beam(c,a,b,w,d=w,round=false){
    const start=V(...a),end=V(...b),v=end.clone().sub(start),len=v.length();
    const frame=new T.Matrix4().makeRotationFromQuaternion(new T.Quaternion().setFromUnitVectors(V(0,1),v.normalize())).setPosition(start.lerp(end,.5));
    this.shape(round?unit('rod',()=>new T.CylinderGeometry(.42,.5,1,7)):unit('box',()=>new T.BoxGeometry()),frame,w,len,d,c);
  }
  mesh(mat=paint){
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(this.positions,3));
    geo.setAttribute('color',new T.Float32BufferAttribute(this.colors,3));
    geo.setIndex(this.indices);geo.computeVertexNormals();
    const mesh=new T.Mesh(geo,mat);mesh.castShadow=mesh.receiveShadow=true;
    this.positions=[];this.colors=[];this.indices=[];
    return mesh;
  }
}
