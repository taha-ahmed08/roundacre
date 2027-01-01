import {Color} from 'three';
import {pi,transform} from './models.js';

// Append only. The order of templates is part of the version 1 save format.
export const footprints={
  Greenhouse:1.52,Barn:1.94,Gazebo:1.21,'Vegetable garden':1.06,'Crop field':1.46,
  Bridge:.56,Bench:.74,'Picnic table':.98,Lantern:.26,Fountain:.86,
  'Rose cottage':1.56,'Log cabin':1.69,Birch:.84,Lavender:.44,Sunflower:.3
};
const sides=[-1,1],wood=0x794131,oak=0xb86c3e,honey=0xe39c54,cream=0xffedc7,
  slate=0x495668,snow=0xeaf7ff,stone=0x9c9590,glass=new Color(1.54,.72,.12);

function house(m,name,ice){
  const barn=name==='Barn',green=name==='Greenhouse',log=name==='Log cabin';
  const wall=green?0x80cfbe:barn?0xc34932:log?oak:0xffdbad;
  const trim=green||barn?cream:wood;
  const roof=green?0x66bdbb:barn?slate:log?0x34766b:0xc64e57;
  m.box(stone,0,-.1,0,2.48,.48,2.09);
  m.region('walls',wall,()=>{
    m.box(wall,0,.78,0,2.4,1.4,2);
    m.box(wall,0,1.47,0,1.69,1.69,1.99,0,0,pi/4);
  });
  for(const s of sides){
    for(const k of sides)m.box(trim,s*1.18,.81,k*.99,.1,1.46,.1);
    m.box(trim,0,1.46,s,2.43,.11,.1);
    m.box(trim,s*1.2,1.46,0,.1,.11,2.12);
    m.region('roof',roof,()=>m.box(roof,s*.67,2,0,1.98,.16,2.43,0,0,-s*pi/4));
    if(ice)m.box(snow,s*.72,2.08,0,1.98,.11,2.44,0,0,-s*pi/4);
    for(let i=-2;i<=2;i++){
      if(log)m.box(i%2?oak:0x995332,s*1.2,.79+i*.26,0,.1,.25,2.16);
      if(green||barn){
        m.box(trim,s*1.21,.8,i*.4,.054,1.4,.05);
        m.box(trim,i*.4,.8,s*1.01,.05,1.4,.05);
        m.box(trim,s*.73,2.07,i*.51,1.93,.044,.054,0,0,-s*pi/4);
      }
    }
    if(!green){
      for(const z of [-.48,.48])m.group(transform(s*1.26,.89,z,0,s*pi/2),()=>pane(m));
      if(!barn)m.group(transform(s*.8,.87,1.01),()=>pane(m));
    }
  }
  m.box(ice?snow:trim,0,2.71,0,.16,.15,2.5);
  if(!green){
    m.tube(trim,0,1.94,1.02,.26,.26,.08,10,pi/2);
    m.tube(glass,0,1.94,1.07,.174,.174,.04,10,pi/2);
  }
  if(barn){
    for(const s of sides){
      m.box(wood,s*.44,.72,1.05,.875,1.33,.08);
      for(const k of sides)m.beam(cream,[s*.83,.72+k*.6,1.11],[s*.05,.72-k*.6,1.11],.078);
      m.box(cream,s*.9,.73,1.1,.084,1.42,.11);
    }
  }else{
    m.box(trim,0,.67,1.05,.73,1.26,.09);
    m.box(green?0x5eaca5:log?0xb4432f:0x377978,0,.6,1.11,.58,1.2,.06);
    m.ball(honey,.19,.6,1.16,.055);
    m.box(stone,0,.02,1.22,.86,.18,.35);
    if(!green){
      m.box(wood,-.71,2.22,-.46,.32,1,.36);
      m.box(ice?snow:oak,-.71,2.73,-.46,.42,.14,.46);
      if(!log)for(const s of sides){
        m.box(oak,s*.8,.51,1.15,.63,.16,.25);
        for(let i=-1;i<=1;i++)m.ball(ice?snow:i?0xe14357:0xff965a,s*.8+i*.19,.65,1.2,.126);
      }
    }
  }
}
function pane(m){
  m.box(wood,0,0,0,.52,.58,.09);
  m.box(glass,0,0,.05,.41,.47,.05);
  m.box(cream,0,0,.09,.045,.49,.04);
  m.box(cream,0,0,.09,.43,.045,.04);
}

export function homestead(m,name,theme){
  const ice=theme.ice,fall=!!theme.decor,leaf=ice?0x74a49c:fall?0xd27723:theme.canopy?0x88cb43:0x599638;
  const top=ice?snow:honey;
  if(['Greenhouse','Barn','Rose cottage','Log cabin'].includes(name)){
    const scale=name==='Barn'?1.12:name==='Rose cottage'?.88:.96;
    m.group(transform(0,0,0).scale({x:scale,y:scale,z:scale}),()=>house(m,name,ice));
  }else if(name==='Gazebo'){
    m.tube(oak,0,0,0,1.26,1.21,.32,8);
    for(let i=0;i<8;i++)m.group(transform(0,0,0,0,i*pi/4),()=>{
      m.box(cream,.41,.94,.99,.112,1.62,.112);
      if(i%2){
        m.box(wood,0,.63,.99,.85,.091,.12);
        for(let j=-1;j<=1;j++)m.box(cream,j*.2,.38,.99,.056,.5,.056);
      }
    });
    m.tube(cream,0,1.67,0,1.3,1.3,.14,8);
    m.tube(0x347872,0,2,0,1.46,.16,.69,8);
    if(ice)m.tube(snow,0,2.09,0,1.46,.16,.69,8);
    m.ball(honey,0,2.44,0,.14);
  }else if(name==='Bridge'){
    for(let i=-5;i<=5;i++){
      const y=.49-.01*i*i,z=i*.31;
      m.box(i%2?oak:honey,0,y,z,1.12,.14,.3);
      for(const s of sides){
        if(i%3===0||Math.abs(i)===5){
          m.box(wood,s*.5,y-.07,z,.12,1.36,.12);
          m.box(top,s*.5,y+.61,z,.16,.1,.16);
        }
        if(i<5)m.beam(ice?snow:oak,[s*.5,y+.49,z],[s*.5,y+.49-.01*(2*i+1),z+.31],.096);
      }
    }
  }else if(name==='Bench'||name==='Picnic table'){
    const table=name==='Picnic table';
    for(const s of sides){
      for(const k of sides)m.beam(wood,[s*.46,-.12,k*(table?.52:.22)],[s*.46,table?.72:.38,k*.13],.106);
      if(table){
        m.box(oak,s*.46,.29,0,.11,.11,1.41);
        m.box(top,0,.39,s*.59,1.47,.105,.265);
      }else{
        m.box(oak,0,.37,s*.12,1.42,.12,.23);
        m.box(wood,s*.53,.62,-.22,.09,.68,.1,-.14);
      }
    }
    if(table)for(let i=-1;i<=1;i++)m.box(top,0,.77,i*.23,1.56,.1,.22);
    else for(const y of [.66,.87])m.box(top,0,y,-.2,1.42,.18,.09,-.14);
  }else if(name==='Lantern'){
    m.tube(slate,0,.1,0,.245,.14,.43);
    m.tube(wood,0,.74,0,.087,.069,1.2);
    m.tube(slate,0,1.29,0,.12,.26,.16);
    m.tube(glass,0,1.55,0,.18,.21,.38,6);
    m.tube(ice?snow:slate,0,1.82,0,.326,.055,.23);
    m.ball(honey,0,1.97,0,.069);
  }else if(name==='Fountain'){
    for(const [y,r] of [[.22,.85],[.79,.45]]){
      m.tube(stone,0,y-.14,0,r*.63,r,.32,12);
      m.tube(0xd3cbbb,0,y,0,r,r,.11,12);
      m.tube(ice?0xb9e9fa:0x48bfc7,0,y+.06,0,r*.86,r*.86,.03,12);
      m.tube(cream,0,y+.22,0,.17,.105,.43);
    }
    m.ball(ice?snow:honey,0,1.28,0,.143);
  }else if(name==='Vegetable garden'||name==='Crop field'){
    const field=name==='Crop field',r=field?1:.73;
    m.box(ice?snow:0x874531,0,0,0,2*r,.29,2*r);
    for(const s of sides){
      m.box(oak,s*r,.083,0,.08,.24,r*2);
      m.box(oak,0,.083,s*r,r*2,.24,.08);
    }
    for(let i=-1;i<=1;i++)for(let j=-2;j<=2;j++){
      const x=i*r*.62,z=j*r*.36;
      if(field){
        const h=.48+.047*Math.sin(i+5*j);
        m.box(leaf,x,h/2,z,.084,h,.08);
        m.ball(ice?snow:fall?0xf59426:0xffcf51,x,h,z,.147,.224,.13,0,0,i*.15);
      }else{
        m.ball(i?0xf16029:leaf,x,.22,z,.151,.146,.143);
        for(const s of sides)m.ball(ice?snow:leaf,x+s*.066,.342,z,.066,.145,.071,0,0,-s*.58);
      }
    }
  }else if(name==='Birch'){
    m.tube(cream,0,.86,0,.146,.09,2);
    for(let i=0;i<4;i++)m.box(slate,i%2?.058:-.058,.23+i*.29,0,.125,.063,.23);
    for(const [x,y,z,r] of [[-.37,1.57,.09,.55],[.32,1.8,-.1,.67],[0,2.31,.04,.62]]){
      m.ball(leaf,x,y,z,r,r*1.23,r,1);
      m.ball(ice?snow:fall?0xffbf31:0xb7da52,x,y+r*.53,z,r*.9,r*.81,r*.9);
    }
  }else{
    const tall=name==='Sunflower';
    for(let i=-3;i<=3;i++){
      const x=.29*Math.sin(i*2.4),z=.27*Math.cos(i*2.4);
      m.ball(leaf,x*.6,.17,z*.6,.094,.237,.09,0,i*2.4,-.94);
      if(tall)continue;
      const h=.54+.084*Math.cos(i*4);
      m.beam(leaf,[0,0,0],[x,h,z],.039);
      m.ball(ice?snow:i%2?0x8859c5:0xb99ae8,x,h,z,.084,.19,.083);
    }
    if(tall){
      m.tube(leaf,0,.51,0,.05,.04,1.17);
      for(let i=0;i<9;i++)m.ball(ice?snow:0xffbd25,.194*Math.cos(i*.698),1+.194*Math.sin(i*.698),0,.112);
      m.ball(wood,0,1,.05,.169,.169,.104,1);
    }
  }
}
