import {transform,sphere,pi} from './models.js';
import {surface,shade} from './terrain.js';

export function farm(m,claim){
  const fleece=0xfffae8, ink=0x352334, wool=0xf9e5c4, face=0x54404a, pink=0xff9892;
  function animal(lon,lat,yaw,size,draw,r=.86){
    const n=sphere(lon,lat);
    m.start(draw===cow?'Cow':draw===sheep?'Sheep':'Hen',n,r*size*.84,yaw);
    claim(n,r*size);shade(n,1.32*r*size,.7);
    m.group(surface(n,yaw,size),draw);
  }
  function eyes(w,h,z,r){
    for(const j of [-1,1]){
      m.ball(ink,w*j,h,z,r,r*1.17,r);
      m.ball(0xffffff,w*j-.016,h+r*.37,z+r*.79,r*.32);
    }
  }
  function sheep(){
    for(const i of [-1,1])for(const j of [-1,1])m.tube(face,.27*i,.205,.34*j,.096,.124,.5,7);
    m.ball(wool,0,.69,0,.574,.52,.752,1);
    for(let k=0;k<8;k++){
      const a=k*pi/4;
      m.ball(fleece,.37*Math.sin(a),.77,.46*Math.cos(a),.345,.384,.38,1);
    }
    m.ball(fleece,0,1.03,0,.553,.32,.542,1);
    m.ball(fleece,0,.75,-.769,.243,.23,.2,1);
    m.group(transform(0,.94,.72,-1.01,.16),()=>{
      for(const i of [-1,1])m.ball(face,i*.42,.128,.031,.233,.115,.141,1,0,.38*i);
      m.ball(face,0,0,0,.429,.43,.378,1);
      m.ball(0x715359,0,-.14,.23,.269,.189,.172,1);
      eyes(.203,.048,.335,.062);
      for(const i of [-1,0,1])m.ball(fleece,.196*i,.342-.04*i*i,.089,.19,.18,.205,1);
    });
  }
  function cow(){
    for(const i of [-1,1])for(const j of [-1,1]){
      m.tube(fleece,.36*i,.41,.49*j,.138,.173,.61,8);
      m.tube(ink,.36*i,.081,.49*j,.151,.146,.24,8);
    }
    m.ball(fleece,0,.98,0,.692,.669,1.04,1);
    m.ball(ink,-.22,1.32,-.24,.471,.364,.53,1);
    m.ball(ink,.466,.945,.323,.256,.44,.411,1);
    m.ball(ink,.355,1.03,-.556,.251,.44,.35,1);
    m.beam(woodColor,[0,1.21,-.82],[.22,.64,-1.221],.075,.075,true);
    m.ball(ink,.22,.598,-1.22,.112,.202,.112);
    m.tube(0xdd402a,0,1.16,.71,.496,.458,.24,10,1.39);
    m.ball(0xffb62e,0,.628,.81,.162);
    m.group(transform(0,1.397,.841,-.96,-.34),()=>{
      for(const i of [-1,1]){
        m.tube(0xffcf76,.344*i,.512,0,.145,.031,.378,7,0,0,-.31*i);
        m.ball(ink,.59*i,.273,0,.292,.14,.207,1,0,.32*i);
        m.ball(pink,.63*i,.276,.128,.16,.077,.069,1,0,.32*i);
      }
      m.ball(fleece,0,0,0,.651,.574,.525,1);
      m.ball(ink,.276,.163,.211,.296,.371,.267,1);
      m.ball(pink,0,-.211,.433,.518,.304,.254,1);
      for(const i of [-1,1])m.ball(0x8f5159,.18*i,-.195,.657,.054,.072,.038);
      eyes(.274,.11,.476,.078);
    });
  }
  function bird(duck=false){
    const c=duck?0xffdf63:fleece;
    if(!duck)for(const i of [-1,1])m.tube(0xf28b25,i*.099,.119,0,.042,.039,.3,5);
    const h=duck?.11:.39;
    m.ball(c,0,h,0,.305,.3,.421,1);
    m.ball(c,0,h+.259,.262,.257,.26,.235,1);
    for(const j of [-1,1])m.ball(duck?0xffb520:wool,.268*j,h+.02,-.045,.096,.171,.229,1);
    m.ball(0xff8b16,0,h+.21,.504,.147,.075,.158);
    eyes(.131,h+.306,.455,.04);
    if(!duck){
      for(const j of [-1,0,1])m.ball(0xef3925,0,h+.506,.28+j*.11,.072,.152,.092);
      m.ball(0xeb4923,0,h+.068,.441,.068,.107,.076);
    }
    m.ball(c,0,h+.14,-.324,.137,.218,.134,0,0,0,-.7);
  }
  const woodColor=0x673e2d;
  animal(19,9,-1.11,1.06,cow,1.24);
  animal(-12,-38,1.99,.98,cow,1.23);
  animal(-151,12,.96,1.04,cow,1.25);
  animal(86,-3,-1.13,1,cow,1.24);
  for(const a of [[-5,-1,.98,.99],[-16,4,1.49,.84],[18,-32,-1.86,1.03],[27,-41,-2.49,.75],[-59,26,1.34,.88],[140,4,-1,.95],[153,-3,-.2,.73],[-111,-5,.34,.92],[50,65,1.02,.88],[-76,-44,.16,.96],[61,-2,-1.16,.91]])animal(...a,sheep);
  for(const a of [[-26,24,.7,.88],[-28,18,1.65,.73],[28,-13,-1.47,.89],[33,-19,-1.13,.78],[178,12,2,.86],[113,-30,1,.93]])animal(...a,()=>bird(false),.48);
  for(const a of [[-23,-17,1.97,1.01],[-29,-21,2.03,.69],[115,8,1,1.13],[111,4,1.13,.76],[-152,-40,-1.32,.98]]){
    m.start('Duck',sphere(a[0],a[1]),.44*a[3],a[2]);
    m.group(surface(sphere(a[0],a[1]),a[2],a[3]),()=>bird(true));
  }
}
