import {Model,V} from './models.js';
import {groundHeight,sea} from './terrain.js';

// Find a downhill run to a nearby submerged vertex. Only runs on edits/load.
export function cascade(planet,source){
  const {position,land}=planet.land.geometry.attributes;
  const n=V(),end=V();
  let nearest=.1024;
  if(groundHeight(planet,source)<sea+.46)return null;
  for(let i=0;i<land.count;i++){
    if(land.getY(i)>-.09)continue;
    n.fromBufferAttribute(position,i).normalize();
    const d=source.distanceToSquared(n);
    if(d<nearest){nearest=d;end.copy(n)}
  }
  if(!end.lengthSq())return null;
  const line=[];
  let previous=Infinity;
  for(let j=0;j<=14;j++){
    const up=source.clone().lerp(end,j/14).normalize();
    const h=groundHeight(planet,up);
    if(h>previous+.038)return null;
    line.push(up.multiplyScalar(h+.046));
    previous=h;
  }
  return line;
}
export function cascades(lines,ice){
  const m=new Model();
  for(const line of lines){
    const side=V().crossVectors(line[0],line.at(-1)).normalize();
    for(let j=1;j<line.length;j++){
      const a=line[j-1],b=line[j];
      for(const s of [-1,0,1]){
        const p=a.clone().addScaledVector(side,s*.102);
        const q=b.clone().addScaledVector(side,s*.102);
        m.beam(ice?0xc1eafa:s?0x44c5de:0x98f8f7,p.toArray(),q.toArray(),.132);
      }
    }
    for(let i=-2;i<=2;i++){
      const v=line.at(-1).clone().addScaledVector(side,i*.109);
      m.ball(i%2?0xb6f4ff:0xfaffff,v.x,v.y,v.z,.115);
    }
  }
  const mesh=m.mesh();mesh.castShadow=false;return mesh;
}
