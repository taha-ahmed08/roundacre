import {pi,V,basis} from './models.js';
import {waterDistance} from './terrain.js';

// Append-only catalogue entries. The footprints also bound the moving hull.
export const residents={Villager:.34,Gardener:.34,Rowboat:.85};
export const isVillager=name=>name==='Villager'||name==='Gardener';
const sides=[-1,1],wood=0x734232,oak=0xc67d42,linen=0xffedcb;

export function residentModel(m,name,theme,parts){
  if(name==='Rowboat'){
    for(const s of sides){
      m.box(0x307581,.32*s,.15,0,.09,.28,.94,0,0,-s*.23);
      m.box(linen,.35*s,.29,0,.095,.055,.94);
      for(const k of sides){
        m.box(0x307581,s*.16,.15,k*.62,.095,.28,.46,0,-s*k*pi/4);
        m.beam(linen,[.35*s,.29,.46*k],[0,.29,.8*k],.078,.06);
      }
      m.box(oak,0,.22,.31*s,.65,.068,.19);
    }
    m.ball(wood,0,.035,0,.38,.11,.83,1);
    m.box(oak,0,.114,0,.53,.06,.93);
    m.beam(wood,[-.39,.32,-.57],[.29,.32,.42],.048);
    m.box(oak,-.36,.33,-.52,.12,.045,.27,0,.61);
    return;
  }
  const garden=name==='Gardener',skin=garden?0xbb704d:0xf8b886;
  const coat=garden?0x367761:0xb94638,hair=garden?0x402a29:0x683629;
  for(const s of sides){
    m.box(0x344963,s*.105,.23,0,.154,.36,.173);
    m.box(wood,s*.105,.072,.047,.17,.14,.253);
  }
  parts.body=m.positions.length;
  m.tube(coat,0,.56,0,.249,.195,.408,9);
  m.box(garden?0xd39b46:linen,0,.528,.202,.247,.259,.052);
  m.box(wood,0,.55,.23,.15,.086,.023);
  m.ball(skin,0,.96,.017,.29,.295,.272,1);
  m.ball(hair,0,1.04,-.081,.304,.274,.245,1);
  for(const s of sides){
    m.ball(0x352334,.102*s,.962,.259,.03,.044,.027,1);
    m.ball(hair,.22*s,1.06,.12,.063,.135,.081);
    m.ball(0xe58a6d,.147*s,.898,.225,.044,.023,.023);
  }
  m.ball(skin,0,.914,.277,.044);
  if(garden&&!theme.ice){
    m.tube(0xeab661,0,1.17,0,.424,.41,.064,12);
    m.tube(0xf6c978,0,1.26,0,.254,.182,.21,10);
    m.tube(coat,0,1.222,0,.26,.25,.06,10);
  }else{
    m.ball(coat,0,1.206,0,.303,.194,.293,1);
    m.tube(theme.ice?linen:coat,0,1.147,0,.317,.316,.102,10);
    m.ball(linen,0,1.403,0,.081);
  }
  if(theme.ice)m.tube(0xf29741,0,.751,0,.238,.226,.11);
  parts.arms=m.positions.length;
  for(const s of sides){
    m.beam(coat,[s*.201,.683,0],[s*.276,.47,.043],.127);
    m.ball(skin,s*.272,.438,.059,.081);
  }
  // A short handle rests against the sleeve and extends during a task.
  parts.tool=m.positions.length;
  m.box(wood,.27,.4525,.072,.042,.115,.039);
  parts.line=m.positions.length;
  m.box(0xc5d5cf,.27,.48,.085,.016,.06,.016);
}

// Cache nearby path samples and work sites only when the layout changes.
export function destinations(planet,actor){
  const {home}=actor,sites=[],paths=[];
  const {position,land}=planet.land.geometry.attributes;
  const n=V();
  for(let i=0;i<land.count;i++){
    if(land.getX(i)>-.18)continue;
    n.fromBufferAttribute(position,i).normalize();
    const d=n.distanceToSquared(home);
    if(d>.009&&d<.103)paths.push(n.clone());
  }
  for(const target of planet.obstacles){
    const {name,radius,up,yaw}=target.asset;
    const center=target.point.clone().normalize();
    if(home.distanceToSquared(center)>.2)continue;
    if(name==='Bench'){
      const forward=V(0,0,1).applyMatrix4(basis(up,yaw)).applyQuaternion(target.orientation);
      if(home.dot(forward)>.075)
        sites.push({task:'sit',target,end:center.clone().addScaledVector(forward,.016).normalize(),face:forward});
    }else if(name==='Crop field'||name==='Vegetable garden'){
      const end=center.clone().lerp(home,(radius+.43)/(10*center.distanceTo(home))).normalize();
      sites.push({task:'garden',end,face:center.clone().sub(end)});
    }
  }
  if(!planet.theme?.ice){
    for(let k=0;k<12;k++){
      const heading=k*pi/6;
      const direction=V(Math.sin(heading),0,Math.cos(heading)).applyQuaternion(actor.orient);
      for(let i=1;i<=9;i++){
        n.copy(home).addScaledVector(direction,i*.038).normalize();
        if(waterDistance(n,planet.blank,planet.terrain.ponds)>-.08)continue;
        const end=home.clone().addScaledVector(direction,Math.max(0,i-3)*.038).normalize();
        sites.push({task:'fish',end,face:direction});break;
      }
    }
  }
  actor.paths=paths;actor.sites=sites;
}
