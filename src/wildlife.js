import {Model,V,basis,pi} from './models.js';
import {footprints,homestead} from './homestead.js';
import {residents,residentModel} from './residents.js';
import {height} from './terrain.js';

const ink=0x352334,cream=0xfff3d7,white=0xfffcf3,honey=0xffbd31,orange=0xff822e;
const pair=[-1,1];
function eyes(m,w,y,z,r=.045){
  for(const j of pair){
    m.ball(ink,j*w,y,z,r,r*1.18,r,1);
    m.ball(white,j*w-r*.23,y+r*.4,z+r*.8,r*.31);
  }
}
function insect(m,bee){
  const y=1.18;
  m.ball(ink,0,y,0,.105,.115,.34,1);
  if(bee)for(const z of [-.16,.06])m.ball(honey,0,y,z,.168,.168,.135,1);
  m.ball(bee?honey:ink,0,y,.265,.17,.16,.15,1);
  eyes(m,.082,y+.02,.394,.032);
  for(const j of pair){
    m.beam(ink,[j*.05,y+.1,.27],[j*.15,y+.31,.32],.028);
    m.ball(ink,j*.15,y+.31,.32,.033);
    if(bee)m.ball(0xd3faff,j*.235,y+.17,-.015,.25,.056,.151,1,0,.55*j);
    else for(const k of pair){
      const w=k>0?.38:.29,x=j*w,z=k*.18;
      m.ball(0x65305d,x,y+.155,z,w,.067,.258,1,-.28*j,.42*j);
      m.ball(k>0?0xff7952:0xffbe44,x,y+.19,z,w*.84,.069,.205,1,-.28*j,.42*j);
      m.ball(cream,x*1.42,y+.32,z,.067,.032,.071);
    }
  }
}
function bird(m,name){
  const owl=name==='Owl',chick=name==='Chick',c=owl?0x995330:chick?0xffda49:0x253554;
  const h=chick?.38:.55;
  for(const j of pair)m.ball(orange,j*.14,.067,.092,.132,.079,.204);
  m.ball(c,0,h,0,.388,h,.352,1);
  m.ball(chick?0xffed99:cream,0,h-.064,.158,.302,h*.79,.24,1);
  m.ball(c,0,h+.34,.07,owl?.47:.338,.345,.344,1);
  for(const j of pair){
    m.ball(owl?0x773d34:chick?honey:ink,.34*j,h,0,.125,.318,.19,1,0,j*.29);
    if(owl){
      m.tube(c,j*.3,h+.628,.06,.14,.01,.29,5,0,0,-j*.45);
      m.ball(cream,j*.19,h+.389,.333,.213,.22,.096,1);
      m.ball(honey,j*.19,h+.389,.411,.121,.132,.068,1);
    }else if(!chick)m.ball(white,j*.106,h+.349,.305,.159,.17,.088,1);
  }
  if(chick)m.ball(honey,0,h+.675,.08,.071,.136,.059,0,0,.45);
  eyes(m,owl?.19:.139,h+.389,owl?.47:.405,owl?.084:.052);
  m.tube(orange,0,h+.268,.445,.098,.018,.174,5,pi/2);
}
function ungulate(m,deer){
  const coat=deer?0xb67443:0xab522d,mane=0x4d2a2a;
  for(const i of pair)for(const j of pair){
    m.tube(coat,i*.265,.45,j*.48,.083,.144,.83,7);
    m.tube(ink,i*.265,.088,j*.48,.108,.093,.212,7);
    m.tube(cream,i*.265,.245,j*.48,.096,.1,.16,7);
  }
  m.ball(coat,0,.971,0,.469,.507,.904,1);
  m.ball(coat,0,1.39,.571,.325,.697,.349,1,0,0,.394);
  m.ball(deer?cream:mane,0,1,-.88,.158,.49,.189,1,0,0,.36);
  if(!deer)for(let i=0;i<5;i++)m.ball(mane,0,1.23+i*.142,.167+i*.079,.158,.218,.205);
  m.ball(coat,0,1.83,.834,.378,.403,.451,1);
  m.ball(deer?cream:0xf5b283,0,1.663,1.163,.293,.229,.247,1);
  for(const j of pair){
    m.ball(coat,j*.244,2.173,.79,.109,.217,.095,1,0,-j*.41);
    m.ball(ink,j*.124,1.702,1.376,.043);
    if(deer){
      m.beam(0xe5bc82,[j*.14,2,.679],[j*.514,2.65,.55],.095);
      for(let k=0;k<2;k++)m.beam(0xe5bc82,[j*(.27+k*.11),2.22+k*.18,.64],[j*(.51+k*.14),2.34+k*.2,.68],.076);
    }
  }
  if(deer)m.ball(0xd53e38,0,1.78,1.37,.114);
  else m.ball(cream,0,1.945,1.201,.087,.236,.073,1);
  eyes(m,.231,1.876,1.139,.059);
}
function mammal(m,name){
  const bear=name==='Polar bear',rabbit=name==='Rabbit',spiky=name==='Hedgehog',squirrel=name==='Squirrel';
  const fox=name==='Fox'||name==='Arctic fox';
  const coat=({Fox:0xe56321,'Arctic fox':0xe1edfc,Squirrel:0xb55426,Hedgehog:0x94512e,Rabbit:0xffeed9})[name]||white;
  const h=bear?.66:.419;
  for(const i of pair)for(const j of pair)m.ball(fox?ink:coat,i*.203,h*.29,j*.27,bear?.154:.117,h*.36,.165,1);
  m.ball(coat,0,h,0,bear?.51:.37,h*.79,bear?.79:.532,1);
  const y=h+(spiky?.019:.264),z=bear?.66:.362;
  if(spiky){
    for(let i=0;i<29;i++){
      const a=i*2.4,r=Math.sqrt(i/29);
      m.tube(i%2?0x683b28:0xba7854,.35*r*Math.cos(a),.809-.192*r*r,.45*r*Math.sin(a)-.09,.13,.006,.281,5,0,0,-.61*r*Math.cos(a));
    }
  }else if(fox||squirrel){
    m.ball(coat,.15,h+.16,-.59,.215,.472,.222,1,0,.22,squirrel?.26:-.89);
    m.ball(squirrel?0xe28a42:white,.065,h+.447,squirrel?-.54:-.918,.205,.23,.19,1);
  }else m.ball(white,0,h+.1,bear?-.72:-.48,.169);
  m.ball(spiky?cream:coat,0,y,z,.389,.343,.359,1);
  for(const j of pair){
    if(rabbit){
      m.ball(coat,j*.166,y+.467,z,.118,.372,.108,1,0,-.21*j);
      m.ball(0xf39991,j*.166,y+.467,z+.072,.071,.275,.046,1,0,-.21*j);
    }else if(fox){
      m.tube(coat,j*.232,y+.294,z,.187,.013,.429,5,0,0,-j*.22);
      m.tube(ink,j*.25,y+.325,z+.079,.099,.008,.26,4,0,0,-j*.22);
      m.ball(white,j*.145,y-.1,z+.247,.205,.142,.125,1);
    }else if(!spiky)m.ball(coat,j*.256,y+.254,z,.132,.149,.105,1);
  }
  m.ball(cream,0,y-.078,z+.29,.207,.146,.167,1);
  m.ball(rabbit?0xf28383:ink,0,y-.038,z+.434,.077,.056,.061,1);
  eyes(m,.166,y+.039,z+.312,.048);
}
function autumn(m,pumpkin){
  if(pumpkin){
    for(let j=0;j<8;j++)m.ball(j%2?0xff8620:0xe75a16,.184*Math.sin(j*pi/4),.228,.184*Math.cos(j*pi/4),.185,.255,.185,1);
    m.tube(0x648036,0,.501,0,.065,.044,.153,6,0,0,.28);
    m.ball(0x92ab31,.1,.45,0,.14,.043,.063);
  }else for(let i=0;i<4;i++)m.ball([0xef7834,0xfab72f,0xc64026,0xffda66][i],.18*Math.cos(i*2),.043,.17*Math.sin(i*2),.159,.044,.081,0,i);
}
export function extraAsset(name,index,theme){
  const [radius,size]=({
    Bee:[.23,.78],Butterfly:[.36,.83],Owl:[.49,1],Chick:[.32,.73],Penguin:[.38,.87],
    Rabbit:[.48,.83],Horse:[1,1],Reindeer:[.89,.89],Fox:[.65,1.04],'Arctic fox':[.56,.91],
    'Polar bear':[.92,1.14],Hedgehog:[.39,.75],Squirrel:[.43,.77],Pumpkin:[.37,1],'Fallen leaves':[.12,1]
  })[name]??[footprints[name]??residents[name],1];
  const up=V(0,0,1),origin=up.clone().multiplyScalar(height(up));
  const parts={},regions={};
  let geometry;
  function build(){
    const m=new Model();m.regions=regions;
    m.group(basis(up,0,size,origin.length()),()=>{
      if(residents[name])residentModel(m,name,theme,parts);
      else if(footprints[name])homestead(m,name,theme);
      else if(['Pumpkin','Fallen leaves'].includes(name))autumn(m,name==='Pumpkin');
      else if(['Bee','Butterfly'].includes(name))insect(m,name==='Bee');
      else if(['Owl','Chick','Penguin'].includes(name))bird(m,name);
      else if(['Horse','Reindeer'].includes(name))ungulate(m,name==='Reindeer');
      else mammal(m,name);
    });
    return m.mesh().geometry;
  }
  // One local template per asset, built only on preview, placement or load.
  return {name,index,up,origin,radius,parts,regions,yaw:0,first:0,vertex:0,
    get source(){return geometry??=build()},
    get count(){return this.source.index.count},
    get vertices(){return this.source.attributes.position.count},
    shadows:[{n:up,r2:(radius*.16)**2,strength:.55}]};
}
