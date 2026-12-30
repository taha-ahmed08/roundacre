import * as T from 'three';
import {random,V,pi} from './models.js';
import {storage,serialize,restore} from './saves.js';
import {Orbit} from './orbit.js';
import {seasons} from './seasons.js';
import {Planet} from './world.js';
import {editor} from './editor.js';

const $=s=>document.querySelector(s);
if(WALLPAPER) {
  $('header').style.display='none';
  $('footer').style.display='none';
}
const canvas=$('#planet'),main=$('main');
function night(w,h,ratio) {
  const el=$('#stars'),ctx=el.getContext('2d'),rand=random(817);
  el.width=w*ratio;el.height=h*ratio;
  el.style.width=w+'px';el.style.height=h+'px';ctx.scale(ratio,ratio);
  for(let i=0;i<w*h/2060;i++){
    const x=rand(0,w),y=rand(0,h),r=rand()**4*1.04+.31;
    const warm=rand()<.28;
    ctx.fillStyle=warm?'#ffe1a6':'#d5e4ff';
    ctx.globalAlpha=rand(.24,.84);
    ctx.beginPath();ctx.arc(x,y,r,0,2*pi);ctx.fill();
    if(r>1.01){
      const light=ctx.createRadialGradient(x,y,0,x,y,r*6);
      light.addColorStop(0,warm?'#ffbc5f55':'#8dbcff55');light.addColorStop(1,'#aabbff00');
      ctx.fillStyle=light;ctx.fillRect(x-9,y-9,18,18);
    }
  }
  for(const [u,v,r] of [[.144,.32,5],[.234,.69,3.9],[.086,.79,2.9],[.324,.15,3.2],[.716,.233,4],[.86,.673,5],[.788,.846,2.9],[.922,.358,3.4],[.374,.825,3],[.666,.59,2.4],[.563,.098,2.9],[.295,.44,2.7]]){
    ctx.save();ctx.translate(w*u,h*v);ctx.globalAlpha=.84;
    ctx.fillStyle=r>=4?'#ffdfa0':'#e4eaff';ctx.shadowBlur=10;ctx.shadowColor=ctx.fillStyle;
    ctx.scale(.76,1);ctx.beginPath();ctx.moveTo(0,-r);
    for(let i=0;i<4;i++){ctx.quadraticCurveTo(.08*r,-.08*r,r,0);ctx.rotate(pi/2)}
    ctx.fill();ctx.restore();
  }
}
const scene=new T.Scene(),world=new T.Group(),camera=new T.PerspectiveCamera(40,1,1,110);
camera.position.z=43;scene.add(world);
const gl=canvas.getContext('webgl2',{antialias:true,alpha:true});
if(!gl){$('#warning').hidden=false;throw Error('WebGL 2 required')}
const renderer=new T.WebGLRenderer({canvas,context:gl,antialias:true,alpha:true});
renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
const sunlight=new T.DirectionalLight(0xffedc9,2.95);
sunlight.position.set(-18,30,23);
sunlight.castShadow=true;
Object.assign(sunlight.shadow.camera,{left:-15,right:15,top:15,bottom:-15,near:10,far:64});
sunlight.shadow.mapSize.set(2048,2048);
sunlight.shadow.bias=-.00028;sunlight.shadow.normalBias=.035;
const rim=new T.DirectionalLight(0xffefbb,2.6);
rim.position.set(5,9,-11);
const fill=new T.DirectionalLight(0xc7e6ff,1.31);
fill.position.set(7,-6,3);
scene.add(sunlight,rim,fill,new T.HemisphereLight(0xfff4fb,0xb6caff,1.58));
const planet=new Planet(world);
const orbit=new Orbit(),rotation=$('#rotation');
let press=null,carrying=false;
let zoom=1,targetZoom=1,radius=200,last=0,idleTimer,changed=true;
const target=orbit.target,spin=new T.Quaternion(),identity=new T.Quaternion(),pointers=new Map();
const motion=matchMedia('(prefers-reduced-motion: reduce)');
let reduced=motion.matches, paused=false, lowPower=false, pending=0, timer=0;
let autoSpeed=0,autoLast=null,nextFrame=0;
let cx=.5,cy=.5, movingPlanet=false;
function wake(){
  clearTimeout(timer);
  if(!paused&&!pending)pending=requestAnimationFrame(frame);
}
function position(x,y){
  cx=T.MathUtils.clamp(x,0,1);cy=T.MathUtils.clamp(y,0,1);
  canvas.style.left=cx*100+'%';canvas.style.top=cy*100+'%';
}
let desktopView=null,saveTimer,dirty=false;
function saveError(error){
  console.warn('Little Orbit storage',error);
  $('#save-error').hidden=false;
}
const store=storage(WALLPAPER,saveError);
const savedSeason=store.read('active');
let season=Object.hasOwn(seasons,savedSeason)?savedSeason:'Summer';
function saveWorld(){
  if(dirty&&store.write(season,serialize(planet)))dirty=false;
  return !dirty;
}
planet.onChange=()=>{dirty=true;saveWorld()};
function saveView(){
  clearTimeout(saveTimer);
  return store.write('view-'+season,{...(desktopView||{cx,cy,scale:targetZoom}),
    orientation:target.toArray(),top:orbit.top.toArray(),mode:orbit.mode});
}
function flush(){
  return saveWorld()&&saveView();
}
function scheduleView(){
  clearTimeout(saveTimer);saveTimer=setTimeout(saveView,350);
}
function loadWorld(){
  planet.configure(season);
  const data=store.read(season);
  if(data){
    try{restore(planet,data)}catch(error){saveError(error)}
  }
  const view=store.read('view-'+season)||{cx:.5,cy:.5,scale:1,orientation:[0,0,0,1],top:[0,1,0],mode:'Orbit'};
  target.fromArray(view.orientation).normalize();world.quaternion.copy(target);
  orbit.top.fromArray(view.top).normalize();rotation.value=orbit.mode=view.mode;spin.identity();
  if(desktopView)desktopView={cx:view.cx,cy:view.cy,scale:view.scale};
  else {position(view.cx,view.cy);targetZoom=zoom=view.scale}
}
function switchSeason(name){
  if(!flush())return;
  season=name;
  loadWorld();
  store.write('active',season);
  changed=true;wake();
}
loadWorld();
const edit=editor(planet,world,camera,canvas,()=>{changed=true;wake()},()=>{
  if(WALLPAPER)window.webkit.messageHandlers.finish.postMessage(null);
},n=>{spin.identity();orbit.setTop(n);rotation.value=orbit.mode;busy()},switchSeason);
rotation.onchange=()=>{
  spin.identity();
  if(rotation.value==='Orbit')orbit.top.set(0,1,0).applyQuaternion(target.clone().invert());
  orbit.mode=rotation.value;
  rotation.blur();busy();
};
window.addEventListener('pagehide',flush);
if(WALLPAPER){
  motion.onchange=()=>{reduced=motion.matches;changed=true;wake()};
  window.orbit={
    flush,saveError,
    get orientation(){return world.quaternion.toArray()},
    power(stop,eco,speed=autoSpeed){
      if(stop||paused||speed!==autoSpeed)autoLast=null;
      autoSpeed=speed;
      paused=stop;lowPower=eco;
      if(stop){clearTimeout(timer);cancelAnimationFrame(pending);pending=0}
      else {changed=true;wake()}
    },
    reset,
    get frames(){return renderer.info.render.frame},
    editWorld(){
      desktopView={cx,cy,scale:targetZoom};
      position(.5,.5);targetZoom=zoom=1;
      edit.setEnabled(true);
    },
    escape(){edit.cancel()},
    finish(){
      edit.setEnabled(false);press=null;carrying=false;pointers.clear();movingPlanet=false;spin.identity();
      if(desktopView){
        position(desktopView.cx,desktopView.cy);
        targetZoom=zoom=desktopView.scale;
        desktopView=null;
      }
      flush();
      // Clear editor overlays before the native host can reapply manual pause.
      cancelAnimationFrame(pending);
      frame(performance.now());
    }
  };
}
function resize(){
  const w=innerWidth,h=innerHeight,dpr=Math.min(2.5,Math.max(1.5,devicePixelRatio));
  night(w,h,dpr);
  radius=Math.min(w*(w<h ? .252 : .122),h*.241);
  const side=Math.max(w,h);
  // Only the transparent part of the screen occupied by the scene needs WebGL.
  const dim=Math.min(Math.ceil(radius*4.23*zoom),side);
  renderer.setPixelRatio(dpr);renderer.setSize(Math.min(w,dim),Math.min(h,dim));
  changed=true;wake();
}
function frame(now){
  pending=0;
  if(paused)return;
  const ms=Math.min(50,now-last);
  const active=changed||pointers.size||Math.abs(zoom-targetZoom)>.0001||world.quaternion.angleTo(target)>.0001||spin.angleTo(identity)>.0001;
  // Pace idle renders against a deadline, avoiding timer + vsync drift.
  const interval=1000/(lowPower?12:30);
  if(!active&&reduced)return;
  const due=active||now+2>=nextFrame;
  if(due)nextFrame=active||Math.abs(now-nextFrame)>interval?now+interval:nextFrame+interval;
  if(lowPower&&!active)timer=setTimeout(wake,Math.max(0,nextFrame-now-18));
  else wake();
  if(!due)return;
  if(autoSpeed&&!reduced&&!edit.enabled){
    if(autoLast!==null)orbit.advance(world.quaternion,Math.min(.15,(now-autoLast)/1000),autoSpeed);
    autoLast=now;
  }else autoLast=null;
  last=now;
  const follow=1-Math.exp(-ms*.019);
  if(!pointers.size){
    target.premultiply(spin.clone().slerp(identity,1-ms/16.667)).normalize();
    spin.slerp(identity,1-Math.exp(-ms*.006));
    if(spin.angleTo(identity)<.0001){if(spin.angleTo(identity)>0)scheduleView();spin.identity()}
  }
  world.quaternion.slerp(target,pointers.size?1-Math.exp(-ms*.04):follow);
  zoom+=(targetZoom-zoom)*follow;
  const scale=10/(radius*zoom),extent=Math.ceil(radius*zoom*4.23);
  const w=Math.min(innerWidth,extent),h=Math.min(innerHeight,extent);
  if(Math.min(canvas.clientWidth-w,canvas.clientHeight-h)<-2||canvas.clientWidth>w*1.3||canvas.clientHeight>h*1.3)
    renderer.setSize(Math.min(innerWidth,Math.ceil(w*1.15)),Math.min(innerHeight,Math.ceil(h*1.15)));
  camera.aspect=canvas.clientWidth/canvas.clientHeight;
  camera.fov=360/pi*Math.atan(canvas.clientHeight*scale/(2*camera.position.z));
  camera.updateProjectionMatrix();
  document.body.classList.toggle('close',radius*zoom>innerHeight*.304);
  planet.tick(reduced?1:now*.001,reduced||edit.enabled);
  if(WALLPAPER)window.orbit.sample?.(now,planet.batch.geometry.attributes.position.version);
  edit.update(active);
  renderer.render(scene,camera);changed=false;
}
function busy(){
  scheduleView();
  if(WALLPAPER){wake();return}
  document.body.classList.add('busy');clearTimeout(idleTimer);
  idleTimer=setTimeout(()=>document.body.classList.remove('busy'),1550);
}
function rotate(dx,dy){
  orbit.rotate(dx,dy);
  busy();
}
function zoomBy(f){
  targetZoom=T.MathUtils.clamp(targetZoom*f,.55,3.2);busy();
}
function reset(){
  scheduleView();
  orbit.top.set(0,1,0);rotation.value=orbit.mode="Orbit";
  spin.identity();target.identity();targetZoom=1;changed=true;
  if(WALLPAPER){
    position(.5,.5);
    if(paused){
      zoom=1;world.quaternion.identity();
      paused=false;frame(performance.now());window.orbit.power(true,lowPower);
      return;
    }
  }
  wake();
}
let previousTime=0;
const distance=()=>{const [a,b]=pointers.values();return Math.hypot(a.x-b.x,a.y-b.y)};
main.onpointerdown=e=>{
  if(e.button!==0)return;
  main.setPointerCapture(e.pointerId);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
  movingPlanet=WALLPAPER&&!edit.enabled&&e.shiftKey;
  if(edit.enabled){
    press=pointers.size===1?{x:e.clientX,y:e.clientY}:null;
    if(!press){edit.drop(false);carrying=false;edit.drag(true)}
    target.copy(world.quaternion);
  }
  spin.identity();previousTime=e.timeStamp;
};
main.onpointermove=e=>{
  const p=pointers.get(e.pointerId);
  if(!p){edit.hover(e.clientX,e.clientY);return}
  if(press){
    if(Math.hypot(e.clientX-press.x,e.clientY-press.y)<5)return;
    carrying=edit.grab(press.x,press.y);
    press=null;if(!carrying)edit.drag(true);
  }
  if(carrying){edit.carry(e.clientX,e.clientY);return}
  const before=pointers.size===2?distance():0;
  const x=(e.clientX-p.x)/(radius*zoom),y=(e.clientY-p.y)/(radius*zoom);
  p.x=e.clientX;p.y=e.clientY;
  if(movingPlanet){scheduleView();position(cx+x*radius*zoom/innerWidth,cy+y*radius*zoom/innerHeight);return}
  if(before)zoomBy(distance()/before);
  else if(pointers.size===1){
    rotate(x,y);
    const speed=Math.min(.041,Math.hypot(x,y)*13/Math.max(e.timeStamp-previousTime,8));
    if(orbit.mode==="Free")spin.slerp(new T.Quaternion().setFromAxisAngle(V(y,x).normalize(),speed),.42);
  }
  previousTime=e.timeStamp;
};
main.onlostpointercapture=main.onpointerup=main.onpointercancel=e=>{
  if(!pointers.delete(e.pointerId))return;
  if(reduced||e.timeStamp-previousTime>70)spin.identity();
  if(!pointers.size){
    if(carrying){
      if(e.type==='pointerup')edit.carry(e.clientX,e.clientY);
      edit.drop(e.type==='pointerup');carrying=false;
    }
    edit.drag(false);
    if(press&&e.type==='pointerup'&&Math.hypot(e.clientX-press.x,e.clientY-press.y)<5)
      edit.click(e.clientX,e.clientY);
    press=null;
  }
};
main.onpointerleave=()=>edit.leave();
main.addEventListener('wheel',e=>{
  e.preventDefault();if(carrying)return;zoomBy(Math.exp(-e.deltaY*(e.deltaMode ? .038 : e.ctrlKey ? .008 : .00105)));
},{passive:false});
$('#home').onclick=reset;
function fullscreen(){
  edit.setEnabled(false);
  if(document.fullscreenElement)document.exitFullscreen();
  else if(document.fullscreenEnabled)document.documentElement.requestFullscreen().catch(()=>document.body.classList.toggle('immersive'));
  else document.body.classList.toggle('immersive');
}
document.onfullscreenchange=()=>{
  document.body.classList.toggle('immersive',!!document.fullscreenElement);resize();
};
$('#screen').onclick=fullscreen;
window.onkeydown=e=>{
  if(edit.key(e)||carrying)return;
  if((WALLPAPER||edit.enabled)&&e.key==="f")return;
  if(!WALLPAPER&&e.key==='e'&&!e.metaKey&&!e.ctrlKey&&!document.body.classList.contains('immersive'))edit.setEnabled(true);
  if(e.metaKey||e.altKey||e.ctrlKey)return;
  const step=e.shiftKey?pi/180:.17;
  const action={ArrowLeft:()=>rotate(-step,0),ArrowRight:()=>rotate(step,0),ArrowUp:()=>rotate(0,-step),ArrowDown:()=>rotate(0,step),
    '+':()=>zoomBy(1.13),'=':()=>zoomBy(1.13),'-':()=>zoomBy(.885),Home:reset,'0':reset,f:fullscreen,
    Escape:()=>document.body.classList.remove('immersive')}[e.key];
  if(action){action();e.preventDefault()}
};
window.onresize=resize;
resize();
