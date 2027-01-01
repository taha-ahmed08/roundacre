import * as T from 'three';
import {V,random} from './models.js';
import {footprints} from './homestead.js';
import {residents} from './residents.js';
import {extraAsset} from './wildlife.js';
import {animal} from './life.js';

export const seasons={
  Spring:{animals:['Rabbit','Butterfly','Chick','Bee'],grass:[0x54bc65,0xd4ee72],canopy:[0xffacc1,0xffe4cf,0x89d95a],particle:0xffc8da},
  Summer:{animals:['Cow','Sheep','Duck','Horse']},
  Autumn:{animals:['Fox','Squirrel','Hedgehog','Owl'],grass:[0x9ca940,0xefd264],canopy:[0xd84b20,0xff9829,0xfabc32],
    decor:['Pumpkin','Fallen leaves'],particle:0xffab3b},
  Winter:{animals:['Reindeer','Polar bear','Penguin','Arctic fox'],grass:[0xaacde6,0xf6fbff],canopy:[0x7bb2c2,0xc8e6f2,0xf5fbff],ice:true,particle:0xf6fbff}
};

export const species=Object.values(seasons).flatMap(s=>s.animals);
function foliage(a,source,theme){
  if(!theme.canopy||!['Tree','Pine','Apple tree','Cherry tree','Grass','Shrub','Reeds','Flower','Lily pad'].includes(a.name))return a;
  if(theme===seasons.Spring&&!['Cherry tree','Tree','Apple tree'].includes(a.name))return a;
  const colors=source.attributes.color.array.slice(3*a.vertex,3*(a.vertex+a.vertices));
  const c=new T.Color(),tint=new T.Color();
  for(let i=0;i<colors.length;i+=3){
    c.fromArray(colors,i);
    const green=c.g>c.r*.84&&c.g>c.b;
    if(!green&&a.name!=='Cherry tree'&&!theme.ice)continue;
    if(!green&&c.g<.19&&c.b<.1&&c.r<.45)continue; // timber
    const light=Math.min(1,c.g+.3*c.r);
    const k=theme.ice?(light>.41?2:light>.21?1:0):a.index%3;
    tint.setHex(theme.canopy[k]).multiplyScalar(.67+.39*light);
    if(theme.ice&&a.name==='Pine'&&light<.25)tint.lerp(c,.56);
    tint.toArray(colors,i);
  }
  return {...a,colors};
}
export function seasonalAssets(base,source,theme){
  const assets=base.map(a=>foliage(a,source,theme));
  // Keep the original season-specific indices first for existing saves.
  const names=new Set(assets.map(a=>a.name));
  for(const name of [...theme.animals,...theme.decor||[],...species,...seasons.Autumn.decor,...Object.keys(footprints),...Object.keys(residents)]){
    if(names.has(name))continue;
    names.add(name);
    assets.push(extraAsset(name,assets.length,theme));
  }
  return assets;
}
export function replacement(theme,item,counts){
  const {name,index}=item.asset;
  const i=counts[name]=(counts[name]??-1)+1;
  if(theme.decor&&name==='Grass'&&index%5===0)return 'Fallen leaves';
  if(theme.decor&&name==='Shrub'&&i%4===0)return 'Pumpkin';
  if(!animal(name))return name;
  if(theme===seasons.Summer)return name==='Hen'?null:name==='Cow'&&i%2?'Horse':name;
  if(name==='Duck')return null;
  const [large,medium,small,last]=theme.animals;
  if(name==='Cow')return i%2&&theme.ice?medium:large;
  if(name==='Hen')return small;
  return i%2?last:theme.ice?small:medium;
}

// One small point batch drifts around the globe. No extra render loop.
export function atmosphere(world,theme){
  if(!theme.particle)return null;
  const rand=random(392),geometry=new T.BufferGeometry(),points=[];
  for(let i=0;i<(theme.ice?105:48);i++){
    const y=rand(-1,1),r=Math.sqrt(1-y*y),a=rand(0,Math.PI*2);
    points.push(V(Math.cos(a)*r,y,Math.sin(a)*r).multiplyScalar(rand(10.45,12.9)));
  }
  geometry.setFromPoints(points);
  const dust=new T.Points(geometry,new T.PointsMaterial({color:theme.particle,size:theme.ice?.092:.128,transparent:true,opacity:.78,depthWrite:false}));
  world.add(dust);
  return {tick(t){dust.rotation.set(.029*t,.052*t,.018*t)},
    dispose(){world.remove(dust);geometry.dispose();dust.material.dispose()}};
}
