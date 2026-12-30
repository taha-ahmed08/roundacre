import {sphere,pi,rnd,pick,V} from './models.js';
import {surface,shade,shore,trail,lakes,paths} from './terrain.js';

export function garden(m,taken,claim){
  const free=(n,r)=>taken.every(p=>n.distanceToSquared(p.n)*100>(p.r+r)**2);
  function plant(n,s,kind){
    m.start(({fir:'Pine',cherry:'Cherry tree',apple:'Apple tree',leaf:'Tree'})[kind],n,s*(kind==='fir'?.79:.99));
    claim(n,s*(kind==='fir'?.79:.99));shade(n,1.82*s,.74);
    m.group(surface(n,rnd(0,6.28),s),()=>{
      m.tube(0x905432,0,.743,0,.229,.131,1.776,8);
      if(kind==='fir'){
        const greens=pick([[0x236b55,0x2c9061,0x60b560],[0x195a53,0x267760,0x349672],[0x2f7248,0x479348,0x8cb747]]);
        for(let k=0;k<3;k++){
          const r=1.03-k*.155,y=1.28+k*.723;
          m.tube(greens[k],0,y-.534,0,r*.7,r,.26,9,0,k);
          m.tube(greens[k],0,y+.3,0,r,.028,1.42,9,0,k);
        }
        return;
      }
      const flowers=kind==='cherry';
      const cols=flowers?[0xee777c,0xff9b96,0xffc3aa]:
        pick([[0x469546,0x7fbf41,0xb4d648],[0x2f8746,0x47ad52,0x83cd54],[0x61972f,0xa5ca36,0xe6df46]]);
      for(let i=0;i<3;i++){
        const a=i*2.094;
        m.beam(0x8d5133,[0,.86,0],[.79*Math.sin(a),1.857,.79*Math.cos(a)],.175,.158,true);
        m.ball(cols[i===0?0:1],.563*Math.sin(a),1.987+.129*i,.563*Math.cos(a),.811,.863,.88,1,a);
      }
      m.ball(cols[2],0,2.85,0,1.017,1.05,.949,1,.5);
      if(flowers||kind==='apple')for(let i=0;i<13;i++){
        const a=i*2.4,y=rnd(2,3.26),r=y<2.68?1.24:.96;
        m.ball(flowers?pick([0xffd5bd,0xff8ea1]):0xf33821,r*Math.sin(a),y,r*Math.cos(a),flowers?.199:.155,undefined,undefined,1);
      }
    });
  }
  for(const [x,y,s,k='fir'] of [
    [-47,34,1.09,'cherry'],[-61,40,.97],[-78,48,.81],[-95,61,1.09],[-43,65,1.04],[18,63,1.21],[33,49,.72],
    [15,39,.97,'apple'],[38,32,.79],[83,57,.79],[90,16,.82],[76,5,.95,'apple'],[51,-2,.75],[62,-12,.84],
    [82,-33,1.11],[81,-53,.82],[56,-48,1.04,'cherry'],[35,-68,1.17],[1,-66,.82],[-33,-61,1.01],[-60,-61,.71],
    [-46,-42,1.11,'apple'],[-66,-34,1.03],[-84,-23,1.03],[-70,-14,.76],[-64,-3,1.03,'apple'],[-89,0,.96],
    [-40,1,.76],[-31,-34,.67],[14,-13,.74,'apple'],[34,15,.67],
    [130,55,1.1,'cherry'],[142,28,.83],[152,6,.98,'apple'],[-123,-28,1.05,'cherry'],[-92,-46,.97,'apple']
  ])plant(sphere(x,y),s,k);
  const point=()=>sphere(rnd(-180,180),Math.asin(rnd(-1,1))*180/pi);
  for(let i=0;i<205;i++){
    const n=point(),s=rnd(.62,1.09);
    if(n.z<-.36&&free(n,1.39*s)&&shore(n)>.62&&trail(n)>1)plant(n,s,pick(['fir','fir','apple','leaf','leaf','cherry']));
  }
  function rock(n,size){
    m.start('Rock',n,size*.85);
    shade(n,size*1.65,.6);
    m.group(surface(n,rnd(0,6),size),()=>{
      const c=pick([0xaaa699,0x919696,0xb9aa93,0x777f84]);
      m.ball(c,0,.24,0,.94,.769,.876,0,.57);
      m.ball(0xcfc0a8,.635,.113,.468,.58,.415,.49,0,1);
    });
  }
  for(let i=0;i<285;i++){
    const n=point(),s=rnd(.23,.56);
    if(!free(n,s)||trail(n)<.26||shore(n)<-.14)continue;
    claim(n,s);
    if(i<121||shore(n)<.5)rock(n,s);
    else {
      m.start('Shrub',n,s);
      shade(n,s*1.94,.48);
      m.group(surface(n,rnd(0,6),s),()=>{
        m.ball(0x54a448,0,.535,0,1.06,1,.98,1);
        m.ball(0x8cc442,.896,.32,.344,.813,.67,.67,1);
        m.ball(0x45964e,-.582,.347,.545,.661,.69,.62,1);
      });
    }
  }
  for(const lake of lakes){
    const near=(x,y)=>lake.center.clone().addScaledVector(lake.x,x*.1).addScaledVector(lake.y,y*.1).normalize();
    for(let j=0;j<34;j++){
      const a=j*2.399;
      let n=near(lake.w*Math.cos(a),lake.h*Math.sin(a));
      if(trail(n)>.35&&free(n,.23)&&rnd()>.53){
        if(j%3===0)rock(n,rnd(.24,.44));
        else m.group(surface(n,rnd(0,6)),()=>{
          m.start('Reeds',n,.24);
          for(let i=0;i<6;i++){
            const h=rnd(.4,.98),x=rnd(-.26,.26),z=rnd(-.173,.173);
            m.tube(i%2?0x679534:0x9fb535,x,h/2-.08,z,.055,.013,h,5,0,0,rnd(-.28,.28));
            if(i<2)m.ball(0xba5a2e,x,h-.051,z,.063,.152,.074);
          }
        });
      }
      n=near(rnd(-lake.w,lake.w),rnd(-lake.h,lake.h));
      const s=shore(n);
      if(s<-.78){
        m.start('Ripple',n,.09);
        m.group(surface(n,-.3,1,.027),()=>m.ball(0xb7fffa,0,0,0,rnd(.114,.31),.023,.043));
      }else if(s<-.23&&j%2===0){
        m.start('Lily pad',n,.23);
        m.group(surface(n,rnd(0,6),1,.015),()=>{
          m.tube(0x499f54,0,0,0,.245,.242,.053,10);
          if(j%4)m.ball(0xffafa4,0,.087,0,.13,.124,.135);
        });
      }
    }
  }
  for(const path of paths)for(let i=0;i<path.length;i+=Math.floor(rnd(3,9))){
    const n=path[i],east=V().crossVectors(n,path[i+1]||path[i-1]).normalize();
    n.addScaledVector(east,rnd(-.038,.038)).normalize();
    if(shore(n)<.34)continue;
    m.start('Pebble',n,.08);
    m.group(surface(n,rnd(0,pi),rnd(.36,1),.02),()=>{
      m.ball(pick([0xffdc93,0xffebaf,0xda995b]),0,0,0,.146,.041,.105);
    });
  }
  function daisy(n,c,s){
    m.start('Flower',n,.16*s);
    m.group(surface(n,rnd(0,6),s),()=>{
      m.tube(0x4e922e,0,.162,0,.036,.031,.36,5);
      m.ball(0x398140,.067,.152,0,.119,.053,.07,0,0,.58);
      for(let i=0;i<5;i++)m.ball(c,.099*Math.sin(i*1.257),.377,.099*Math.cos(i*1.257),.098,.082,.098);
      m.ball(0xffb314,0,.43,0,.085,.076,.084);
    });
  }
  for(let i=0;i<260;i++){
    const n=point(),c=pick([0xfffef0,0xfffef0,0xff603c,0xffc21a,0xff8a98,0xffd62f]);
    if(!free(n,.12)||trail(n)<.25||shore(n)<.38)continue;
    for(let j=0;j<4;j++){
      const p=n.clone().add(V(rnd(-.047,.047),rnd(-.047,.047),rnd(-.047,.047))).normalize();
      if(trail(p)>.06&&shore(p)>.25)daisy(p,j===3?0xfff8ec:c,rnd(.57,1.02));
    }
  }
  for(const [lon,lat] of [[3,14],[-28,12],[34,1],[9,-27],[-15,-35],[-32,27],[27,-14]]){
    for(let j=0;j<6;j++){
      const p=sphere(lon+2.45*Math.cos(j*2.4),lat+1.7*Math.sin(j*2.4));
      if(free(p,.1)&&shore(p)>.4&&trail(p)>.05)daisy(p,pick([0xff5b37,0xffffee,0xffcb13]),rnd(.94,1.37));
    }
  }
  for(let i=0;i<1500;i++){
    const n=point();
    if(trail(n)<.12||shore(n)<.32)continue;
    m.start('Grass',n,.09);
    m.group(surface(n,rnd(0,pi),rnd(.47,1.14)),()=>{
      const c=pick([0x73a932,0x70a831,0xe4e864,0x97c934,0x589d38]);
      for(const j of [-1,0,1])m.tube(c,j*.084,.083,0,.069,0,j?.214:.33,4,0,0,-j*.47);
    });
  }
}
