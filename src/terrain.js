import {liftAt,landscapeStroke,palette} from './landscape.js';
import * as T from 'three';
import {V,rad,rnd,random,sphere,basis} from './models.js';
const {sin,cos,max,min,sqrt} = Math;
const smooth=(x,a,b)=>T.MathUtils.smoothstep(x,a,b);
export const sea=9.75;
export const lakes=[[-26,-18,3.37,2.33,.31],[115,8,3.3,2.15,-.8],[-155,-39,3.6,2.15,.13],[-108,37,2.62,1.84,.5]].map(([lon,lat,w,h,yaw])=>{
  const center=sphere(lon,lat), frame=basis(center,yaw);
  return {center,x:V(1).applyMatrix4(frame),y:V(0,0,1).applyMatrix4(frame),w,h}
});
export function shore(n){
  for(const lake of lakes){
    if(n.dot(lake.center)<.85)continue;
    const u=n.dot(lake.x)*10/lake.w,v=n.dot(lake.y)*10/lake.h;
    return (sqrt(u*u+v*v)-1+.082*cos(5*u+v)*sin(4*v-u)+.065*sin(6*v+3*u))*lake.h;
  }
  return 5;
}
const roads=[];
export const paths=[];
function path(coords,width=.49){
  const curve=new T.CatmullRomCurve3(coords.map(([lon,lat])=>sphere(lon,lat)));
  const length=curve.getLength()*10;
  const samples=curve.getSpacedPoints(Math.ceil(length/.1)).map(p=>p.normalize());
  paths.push(samples);
  for(let i=0;i<samples.length;i+=18){
    const part=samples.slice(i,i+18);
    roads.push({center:part[part.length>>1],part,width});
  }
}
path([[-12,43],[-15,26],[-15,17],[-3,10],[5,2],[15,-3],[30,-6],[39,-15],[47,-28]]);
path([[6,1],[3,-10],[-1,-22],[1,-34],[14,-47],[30,-58],[83,-69],[128,-61],[152,-35],[164,-20],[175,0],[180,17],[165,32]]);
path([[-16,19],[-32,15],[-44,7],[-56,6],[-71,14],[-86,9],[-110,11],[-130,4],[-157,7],[-177,-1]],.39);
path([[29,-6],[36,5],[43,11],[50,14],[61,29]],.38);
path([[164,-20],[141,-16],[130,-27],[111,-25],[92,-19],[78,-24],[62,-32],[47,-28]],.4);
path([[-131,4],[-136,14],[-150,26],[-174,30],[166,32],[144,39],[117,45],[85,48],[56,41],[61,29]],.38);
export function trail(n){
  let distance=2;
  for(const r of roads){
    if(n.dot(r.center)<.957)continue;
    let d=.05;
    for(const p of r.part)d=min(d,p.distanceToSquared(n));
    distance=min(distance,sqrt(d)*10-r.width);
  }
  return distance+.038*sin(n.x*43+sin(n.z*34))*cos(n.y*36);
}
const hills=[[-12,43,.43],[29,58,.47],[-69,16,.32],[90,-2,.46],[48,-28,.39],[167,31,.43],[-129,-3,.44],[130,-56,.46],[-52,-68,.47]].map(([x,y,h])=>[sphere(x,y),h]);
export function height(n,s=shore(n),relief){
  const {x,y,z}=n;
  let h=10.01+.114*sin(7*x+2*y)*cos(8*y-4*z)+.10*sin(9*z+5*y)*cos(x*11+z)+.045*sin(17*x+8*z)*sin(y*15-z*5);
  for(const [p,a] of hills)h+=a*max(0,1-n.distanceToSquared(p)*4.8)**2;
  return sea+.055*smooth(s,0,.10)+(h-sea-.055)*smooth(s,.075,.68)+(relief?liftAt(n,relief,s):0);
}
export function groundHeight(planet,n){
  return height(n,waterDistance(n,planet.blank,planet.terrain.ponds),planet.terrain.relief);
}

// Estimate the tangent from four nearby samples on edited ground.
export function groundNormal(planet,n){
  if(!planet.terrain.relief)return n;
  const x=V().crossVectors(n,Math.abs(n.y)>.95?V(1):V(0,1)).normalize();
  const z=V().crossVectors(n,x);
  const sample=(axis,d)=>groundHeight(planet,n.clone().addScaledVector(axis,d).normalize());
  const dx=sample(x,-.016)-sample(x,.016),dz=sample(z,-.016)-sample(z,.016);
  return n.clone().addScaledVector(x,dx/.32).addScaledVector(z,dz/.32).normalize();
}
// Each starter asset owns the shade samples it generated.
export const patches=[];
export function shade(n,radius,strength=.6){
  patches.push({n,r2:radius*radius*.01,strength});
}
// The seeded grid is shared. Only mutable terrain buffers belong to a season.
let grid;
function createGrid(){
  const rand=random(91),ids=[],grain=[],directions=[],tints=[];
  // Six spherified faces share identical boundary positions.
  const count=78;
  for(let f=0;f<6;f++){
    for(let j=0;j<=count;j++)for(let i=0;i<=count;i++){
      const id=directions.length;
      let u=i,v=j;
      if(i&&j&&i<count&&j<count){u+=rand(-.29,.29);v+=rand(-.29,.29)}
      const a=Math.tan((u/count-.5)*Math.PI/2),b=Math.tan((v/count-.5)*Math.PI/2);
      const side=f<3?1:-1;
      const n=[V(side,a*side,b),V(b,side,a*side),V(a*side,b,side)][f%3].normalize();
      const {x,y,z}=n;
      directions.push(n);
      tints.push(.51+.19*sin(9*x+3*z)*cos(12*y-5*x)+.15*cos(18*z+6*y)+.12*sin(18*x-13*y+9*z)+rand(-.065,.065));
      grain.push(rand(.955,1.045));
      if(i<count&&j<count){
        const k=id+count+1;
        if(rand()>.5)ids.push(id,id+1,k,k,id+1,k+1);
        else ids.push(id,id+1,k+1,id,k+1,k);
      }
    }
  }
  return {directions,tints,grain,index:new Uint16Array(ids),paths:Float32Array.from(directions,trail)};
}
export function ground(blank=false,theme={}){
  const {directions,tints,grain,index,paths}=grid??=createGrid();
  const light=new T.Color(theme.grass?.[1]??0xbedb52),dark=new T.Color(theme.grass?.[0]??0x55b951),c=new T.Color();
  const geo=new T.BufferGeometry();
  const attribute=()=>new T.BufferAttribute(new Float32Array(directions.length*3),3);
  const pos=attribute(),colors=attribute(),params=attribute();
  const basePath=blank?new Float32Array(paths.length).fill(2):paths;
  directions.forEach((n,i)=>{
    const bank=blank?5:shore(n),h=height(n,bank);
    pos.setXYZ(i,n.x*h,n.y*h,n.z*h);
    c.copy(dark).lerp(light,tints[i]);
    colors.setXYZ(i,c.r,c.g,c.b);
    params.setXYZ(i,basePath[i],bank,1);
  });
  geo.setAttribute('position',pos).setAttribute('color',colors).setAttribute('land',params);
  geo.setIndex(new T.BufferAttribute(index,1));geo.computeVertexNormals();
  const mat=new T.MeshLambertMaterial({vertexColors:true,flatShading:true});
  mat.customProgramCacheKey=()=>theme.ice?'ice':'pond';
  mat.onBeforeCompile=shader=>{
    // A wider disk filter on the meadow softens distant cast shadows.
    // Estimate the receiver plane to keep grazing slopes free of self-shadow.
    const shadows=T.ShaderChunk.shadowmap_pars_fragment.replace(
      /#elif defined\( SHADOWMAP_TYPE_PCF_SOFT \)[\s\S]*?(?=#elif defined\( SHADOWMAP_TYPE_VSM \))/,
      `#elif defined( SHADOWMAP_TYPE_PCF_SOFT )
        vec3 du=dFdx(shadowCoord.xyz), dv=dFdy(shadowCoord.xyz);
        vec3 plane=cross(du,dv);
        vec2 slope=clamp(-plane.xy / (sign(plane.z)*max(abs(plane.z),1.e-12)),vec2(-1.5),vec2(1.5));
        vec2 dir=vec2(1.,0.);
        shadow=0.;
        for(int i=0;i<24;i++){
          dir=mat2(-.7374,.6755,-.6755,-.7374)*dir;
          vec2 offset=dir*(.00016+.0036*float(i)/24.);
          shadow+=texture2DCompare(shadowMap,shadowCoord.xy+offset,shadowCoord.z+dot(slope,offset));
        }
        shadow/=24.;
      `);
    shader.fragmentShader=shader.fragmentShader.replace('#include <shadowmap_pars_fragment>',shadows);
    shader.vertexShader='attribute vec3 land; varying vec3 vLand;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvLand=land;');
    shader.fragmentShader='varying vec3 vLand;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float bank = vLand.y;
      vec3 sand = mix(vec3(.76,.41,.135),vec3(1.,.741,.35),smoothstep(-.04,.16,bank));
      vec3 path = mix(vec3(.965,.69,.33),vec3(.795,.47,.175),smoothstep(-.34,-.025,vLand.x));
      diffuseColor.rgb=mix(path,diffuseColor.rgb,smoothstep(-.055,.065,vLand.x));
      diffuseColor.rgb=mix(sand,diffuseColor.rgb,smoothstep(.225,.31,bank));
      vec3 pond = mix(vec3(.013,.451,.764),vec3(.041,.79,.774),smoothstep(-1.45,-.13,bank));
      pond = mix(pond,vec3(.58,.96,.84),smoothstep(-.16,-.055,bank));
      ${theme.ice?`pond=mix(vec3(.29,.65,.87),vec3(.73,.96,1.),smoothstep(-1.6,.08,bank));
      sand=vec3(.89,.96,1.);
      diffuseColor.rgb=mix(sand,diffuseColor.rgb,smoothstep(.225,.31,bank));`:''}
      diffuseColor.rgb = mix(pond,diffuseColor.rgb,smoothstep(-.034,.017,bank))*vLand.z;
    `);
  };
  const mesh=new T.Mesh(geo,mat);
  mesh.receiveShadow=mesh.castShadow=true;
  let relief;
  const swatches=palette(theme);
  function tint(i,value){
    c.copy(dark).lerp(light,tints[i]);
    if(value)c.lerp(swatches[value%8],(value>>3)/31);
    colors.setXYZ(i,c.r,c.g,c.b);
  }
  mesh.paint=values=>{
    for(let i=0;i<directions.length;i++)tint(i,values?.[i]);
    colors.needsUpdate=true;
  };
  mesh.beginLandscape=(terrain,tool,radius,strength,empty=blank)=>
    landscapeStroke(terrain,tool,radius,strength,directions,n=>height(n,waterDistance(n,empty,terrain.ponds)));
  mesh.previewLandscape=(stroke,cap)=>{
    const painting=stroke.key==='paint';
    const limit=2*(cap.start.distanceToSquared(cap.end)+(cap.radius*.1)**2);
    for(let i=0;i<directions.length;i++){
      const n=directions[i];
      if(n.distanceToSquared(cap.start)>limit)continue;
      if(painting)tint(i,stroke.values[i]);
      else pos.setXYZ(i,...n.clone().multiplyScalar(height(n,params.getY(i),stroke.values)).toArray());
    }
    if(painting)colors.needsUpdate=true;
    else {pos.needsUpdate=true;geo.boundingSphere=null}
  };
  mesh.readPath=()=>Float32Array.from(directions,(_,i)=>geo.attributes.land.getX(i));
  mesh.restorePath=values=>{
    const {land}=geo.attributes;
    for(let i=0;i<directions.length;i++)land.setX(i,(values||basePath)[i]);
    land.needsUpdate=true;
  };
  mesh.stroke=(a,b,erase,width=1)=>{
    const {land}=geo.attributes,ab=b.clone().sub(a),len=ab.lengthSq();
    const r=(erase?.68:.41)*width;
    let changed=false;
    for(let i=0;i<directions.length;i++){
      const n=directions[i];
      if(n.distanceToSquared(a)>2*len+.05)continue;
      const delta=n.clone().sub(a);
      if(len)delta.addScaledVector(ab,-T.MathUtils.clamp(delta.dot(ab)/len,0,1));
      const d=delta.length()*10-r,old=land.getX(i);
      if(d>.18||land.getY(i)<.25)continue;
      const next=Math.fround(erase?max(old,-d):min(old,d));
      if(old!==next){land.setX(i,next);changed=true}
    }
    if(changed)land.needsUpdate=true;
    return changed;
  };
  // Preview only the newly touched cap. History stores the same brush
  // samples in planet coordinates so overlapping strokes have a common rim.
  mesh.waterBrush=(points,erase,width=1)=>{
    const {position,land}=geo.attributes;
    for(const center of points){
      for(let i=0;i<directions.length;i++){
        const n=directions[i],sq=n.distanceToSquared(center);
        if(sq>waterReach(width))continue;
        const d=brushBank(land.getY(i),sqrt(sq)*10,erase,width);
        if(d===land.getY(i))continue;
        position.setXYZ(i,...n.clone().multiplyScalar(height(n,d,relief)).toArray());
        land.setY(i,d);
      }
    }
    position.needsUpdate=land.needsUpdate=true;
    geo.boundingSphere=null;
  };
  mesh.sculpt=(ponds,values=relief)=>{
    relief=values;
    const {position,land}=geo.attributes;
    directions.forEach((n,i)=>{
      const bank=waterDistance(n,blank,ponds),h=height(n,bank,relief);
      position.setXYZ(i,n.x*h,n.y*h,n.z*h);
      land.setY(i,bank);
    });
    position.needsUpdate=land.needsUpdate=true;
    geo.computeVertexNormals();geo.boundingSphere=null;
  };
  // Cache each immutable footprint's sparse influence. Terrain edits change
  // height but never the radial sample directions. Keep multiplication order.
  const influence=new WeakMap(),shadeValues=new Float64Array(directions.length);
  mesh.reShade=samples=>{
    const {land}=geo.attributes;
    shadeValues.fill(1);
    for(const p of samples){
      let hits=influence.get(p);
      if(!hits){
        hits=[];
        for(let i=0;i<directions.length;i++){
          const dist=directions[i].distanceToSquared(p.n);
          if(dist<p.r2)hits.push(i,1-p.strength*(1-dist/p.r2)**1.55);
        }
        influence.set(p,hits);
      }
      for(let j=0;j<hits.length;j+=2)shadeValues[hits[j]]*=hits[j+1];
    }
    for(let i=0;i<directions.length;i++)land.setZ(i,max(.22,shadeValues[i])*grain[i]);
    land.needsUpdate=true;
  };
  return mesh;
}
export function surface(n,yaw=0,size=1,offset=0){
  return basis(n,yaw,size,height(n)+offset);
}

// Signed distance in world units on the sphere. A fixed, mild undulation
// keeps the rim identical in the preview, validation and final shoreline.
export function pondBank(n,center){
  return n.distanceTo(center)*10-1.34+.11*sin(26*n.x+13*n.y)*cos(21*n.z-7*n.y);
}
const waterReach=(width=1)=>.03*Math.max(1,width)**2;
export function waterDistance(n,blank,ponds,reach=0){
  let d=blank?5:shore(n);
  for(const entry of ponds){
    if(!entry.points){d=min(d,pondBank(n,entry));continue}
    let sq=Infinity;
    for(const p of entry.points)sq=min(sq,n.distanceToSquared(p));
    if(sq<=Math.max(waterReach(entry.width),reach))d=brushBank(d,sqrt(sq)*10,entry.erase,entry.width);
  }
  return d;
}
function brushBank(old,distance,erase,width=1){
  return erase?max(old,.94*width-distance):min(old,distance-.72*width);
}
