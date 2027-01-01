import * as T from 'three';
import {Model,transform,V,pi,sphere,rnd,pick} from './models.js';
import {shade,surface,height} from './terrain.js';
const oak=0x88432d,wood=0x64372b,cream=0xffedc4,gold=0xffbd47,slate=0x817670;
const glass=new T.Color(1.53,.72,.125);
const red=[0xe4482e,0xd23b26,0xf35c30,0xe54b29,0xf7683f],blue=[0x42748a,0x4e91a0,0x3c636e,0x417987];
export function village(m,claim){
  function windowPane(x,y,z,angle,shutters){
    m.group(transform(x,y,z,0,angle),()=>{
      m.box(wood,0,0,0,.72,.85,.095);
      m.box(glass,0,0,.045,.56,.67,.043);
      m.box(oak,0,0,.078,.055,.72,.054);
      m.box(oak,0,.045,.078,.61,.06,.054);
      m.box(cream,0,-.44,.065,.86,.093,.18);
      if(shutters)for(const j of [-1,1])m.box(0x398184,.49*j,0,.01,.23,.77,.088);
    });
  }
  function door(z){
    m.group(transform(0,0,z),()=>{
      for(const [r,c,depth] of [[.55,wood,.04],[.432,0x379094,.095]]){
        m.tube(c,0,.96,depth,r,r,.088,14,pi/2);
        m.box(c,0,.46,depth,2*r,1.06,.088);
      }
      m.tube(wood,0,1.03,.153,.202,.202,.06,10,pi/2);
      m.tube(gold,0,1.03,.19,.148,.148,.026,10,pi/2);
      m.ball(gold,.285,.55,.154,.087,.087,.091,1);
      for(let j=0;j<2;j++)m.box(j?0xb6a294:slate,0,-.12*j-.012,.18+j*.32,1.3+j*.21,.20,.42);
    });
  }
  function house(lon,lat,yaw,size,palette=red){
    const n=sphere(lon,lat),frame=surface(n,yaw,size,-.034);
    m.start('Cottage',n,2.3*size,yaw);
    shade(n,3.56*size,.88);claim(n,size*2.57);
    m.group(frame,()=>{
      const wall=palette===red?0xffebbd:0xffd78c;
      m.region('walls',wall,()=>{
        m.box(wall,0,.83,0,3.9,2.59,3.22);
        m.box(wall,0,2.11,0,2.75,2.75,3.21,0,0,pi/4);
      });
      m.box(slate,0,-.345,0,4.02,.97,3.36);
      for(const j of [-1,1]){
        for(const k of [-1,1])m.box(oak,1.9*j,1.09,1.58*k,.17,2.16,.17);
        m.box(oak,0,2.07,1.62*j,3.89,.145,.14);
        m.box(oak,0,3.59,1.62*j,.13,.82,.10);
        m.tube(wood,0,2.76,j*1.65,.43,.43,.125,12,pi/2);
        m.tube(glass,0,2.76,j*1.725,.309,.309,.06,12,pi/2);
        m.box(oak,0,2.76,j*1.77,.07,.69,.045);
        m.box(oak,0,2.76,j*1.77,.69,.07,.045);
        windowPane(j*1.22,1.16,1.61,0,false);
        windowPane(j*1.01,1.16,-1.61,pi,true);
        for(const k of [-1,1])windowPane(j*1.95,1.08,k*.78,j*pi/2,true);
        m.box(oak,1.24*j,.57,1.75,.98,.21,.39);
        for(let i=0;i<6;i++){
          const x=1.24*j-.39+i*.16;
          m.ball(0x4c9c49,x,.72,1.8,.15,.15,.16);
          m.ball(pick([0xff5039,0xff947c,0xffce55]),x,rnd(.77,.9),1.9,.098);
        }
        m.group(transform(0,4.1,0,0,0,-j*pi/4),()=>{
          m.box(wood,1.645*j,0,0,3.46,.24,4);
          m.region('roof',palette[0],()=>{
            for(let k=0;k<5;k++){
              const tiles=(k%2)?9:8;
              for(let i=0;i<tiles;i++){
                const w=4.14/tiles;
                m.box(pick(palette),j*(.35+.68*k),.212,rnd(-.018,.018)+(i+.5)*w-2.07,.765,.165,w-.008,0,0,j*.073);
              }
            }
          });
          for(const k of [-1,1])m.box(0xffcf8e,1.675*j,.033,2.022*k,3.49,.132,.109);
        });
      }
      m.region('roof',palette[0],()=>m.tube(palette[1],0,4.328,0,.196,.196,4.26,8,pi/2));
      door(1.62);
      m.box(0xb64c33,.99,3.97,-.9,.68,1.91,.7);
      for(const h of [3.87,4.25,4.58])m.box(0xed8d59,1.15,h,-.535,.29,.142,.032);
      m.box(wood,.99,4.9,-.9,.86,.24,.84);
      m.box(0xde6d41,.99,5.062,-.9,.94,.17,.9);
      m.box(0x452d30,.99,5.153,-.9,.62,.03,.59);
    });
    const soot=new T.Group();soot.applyMatrix4(frame);
    for(let j=0;j<4;j++){
      const model=new Model();
      model.ball(0xfff7f0,0,0,0,.32,.275,.302,1);
      model.ball(0xfff7f0,.212,-.047,.035,.189,.172,.205,1);
      model.ball(0xfff7f0,-.195,-.073,-.04,.222,.162,.216,1);
      const puff=model.mesh(new T.MeshLambertMaterial({flatShading:true,vertexColors:true,transparent:true,depthWrite:false}));
      puff.castShadow=puff.receiveShadow=false;
      soot.add(puff);
    }
    m.animate(soot,(node,t)=>{
      node.children.forEach((puff,j)=>{
        const f=(t*.182+j*.25+size*.133)%1;
        puff.position.set(.99+f*f*1.12+.105*Math.sin(8*f),5.15+f*2.73,-.9+Math.sin(f*7)*.18);
        puff.material.opacity=.82*(1-T.MathUtils.smoothstep(f,.45,1));
        puff.scale.setScalar(.05+Math.pow(f,.62)*1.45);
      });
    });
  }
  house(-12,43,-.19,1.02);
  house(49,-27,-1.63,.79);
  house(-71,14,1.14,.8,blue);
  house(165,32,.43,1);
  house(-130,4,-1.21,.78);
  house(130,-27,1.04,.85,blue);
  function windmill(lon,lat,yaw,size){
    const n=sphere(lon,lat),frame=surface(n,yaw,size);
    m.start('Windmill',n,1.66*size);
    claim(n,1.66*size);shade(n,2.52*size,.92);
    m.group(frame,()=>{
      m.tube(cream,0,1.76,0,1.52,1,4.1,12);
      m.tube(0x987263,0,.07,0,1.59,1.5,.67,12);
      m.tube(oak,0,3.78,0,1.21,1.21,.33,12);
      m.tube(red[0],0,4.65,0,1.47,.12,1.56,12);
      m.ball(gold,0,5.45,0,.19);
      door(1.4);
      for(const a of [pi/2,pi,-pi/2])windowPane(Math.sin(a)*1.28,1.58,Math.cos(a)*1.28,a,false);
      m.tube(wood,0,3.41,1.46,.25,.25,1,10,pi/2);
    });
    const rotor=new Model();
    for(let i=0;i<4;i++)rotor.group(transform(0,0,0,0,0,i*pi/2),()=>{
      rotor.box(oak,0,1.45,0,.135,3.1,.152);
      rotor.box(cream,.33,1.98,0,.58,2,.083);
      rotor.box(wood,.626,1.98,0,.056,2,.12);
      for(let j=0;j<=4;j++)rotor.box(oak,.306,1+j*.49,.05,.68,.068,.08);
    });
    rotor.tube(wood,0,0,.06,.376,.36,.34,12,pi/2);
    rotor.ball(gold,0,0,.24,.21,.21,.13,1);
    const mount=new T.Group(),sails=rotor.mesh();
    mount.applyMatrix4(frame.multiply(transform(0,3.41,1.93)));
    mount.add(sails);
    m.animate(mount,(node,t)=>{node.children[0].rotation.z=.67-t*.24});
  }
  windmill(61,29,-1.22,.87);
  windmill(-167,-17,-.38,.83);

  function fence(points,count){
    const curve=new T.CatmullRomCurve3(points.map(p=>sphere(...p)));
    m.start('Fence',curve.getPointAt(.5).normalize(),.23);
    let last;
    for(const n of curve.getSpacedPoints(count)){
      n.normalize();
      const h=height(n);
      claim(n,.24);shade(n,.48,.53);
      m.group(surface(n),()=>{
        m.box(0xc68448,0,.354,0,.182,1.02,.19);
        m.tube(0xe5a96a,0,.898,0,.151,.072,.118,4,0,pi/4);
      });
      for(const y of [.24,.65])if(last){
        const from=last.n.clone().multiplyScalar(last.h+y),to=n.clone().multiplyScalar(h+y);
        m.beam(0xf1bc76,from.toArray(),to.toArray(),.134);
      }
      last={n,h};
    }
  }
  fence([[-8,21],[2,18],[13,20],[21,26]],5);
  fence([[-46,-2],[-54,-6],[-59,-16]],3);
  fence([[13,-18],[22,-21],[25,-31]],3);
  fence([[-83,32],[-76,39],[-52,48]],4);
  fence([[138,23],[144,16],[159,14]],4);
  fence([[-118,-10],[-109,-19],[-106,-30]],4);
  fence([[79,-41],[93,-44],[104,-36]],4);
  // A short plank jetty tangent to the pond at its midpoint.
  const dock=sphere(-39,-13);
  m.start('Jetty',dock,.89);
  m.group(surface(dock,1.02,1,.19),()=>{
    for(let j=0;j<8;j++)m.box(j%3?0xcb874d:0xebac61,0,0,(j-3.5)*.246,rnd(.86,.93),.114,.221,0,rnd(-.03,.03));
    for(const j of [-1,1])for(const k of [-1,1])m.tube(oak,.4*j,-.05,.68*k,.087,.081,.62,7);
  });
}
