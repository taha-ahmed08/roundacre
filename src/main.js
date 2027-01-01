import * as T from 'three';
import {precipitation,insects} from './weather.js';
import {spaceLayer,effects} from './space.js';
import {readSettings,settings,lightingAt,calendarSeason} from './settings.js';
import {random,V,pi,glow} from './models.js';
import {native,storage,post} from './platform.js';
import {serialize,restore,readView,worldWriter,loadSeason} from './saves.js';
import {budget} from './pacing.js';
import {Orbit} from './orbit.js';
import {Planet} from './world.js';
import {editor} from './editor.js';

import {readGallery,reviseGallery,activeId,validGallery,emptyWorld} from './gallery.js';

window.orbitReady=start();
async function start(){
const $=s=>document.querySelector(s);
if(native) {
  $('header').style.display='none';
  $('footer').style.display='none';
}
const canvas=$('#planet'),main=$('main');
let animateSpace=null;
const stars=[];
function refreshSpace(){
  animateSpace=spaceLayer($('#space'),p,stars,environmentTime);
  animateSpace?.(environmentTime,lowPower);
}
function night(w,h,ratio) {
  const el=$('#stars'),ctx=el.getContext('2d'),rand=random(817);
  stars.length=0;
  el.width=w*ratio;el.height=h*ratio;
  el.style.width=w+'px';el.style.height=h+'px';ctx.scale(ratio,ratio);
  for(let i=0;i<w*h/2060*p.density/100;i++){
    const x=rand(0,w),y=rand(0,h),r=rand()**4*1.04+.31;
    const warm=rand()<.28;
    ctx.fillStyle=warm?'#ffe1a6':'#d5e4ff';
    ctx.globalAlpha=rand(.24,.84);
    ctx.beginPath();ctx.arc(x,y,r,0,2*pi);ctx.fill();
    if(r>1.01){
      stars.push([x,y]);
      const light=ctx.createRadialGradient(x,y,0,x,y,r*6);
      light.addColorStop(0,warm?'#ffbc5f55':'#8dbcff55');light.addColorStop(1,'#aabbff00');
      ctx.fillStyle=light;ctx.fillRect(x-9,y-9,18,18);
    }
  }
  if(!p.density)return;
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
const ambient=new T.HemisphereLight(0xfff4fb,0xb6caff,1.58);
scene.add(sunlight,rim,fill,ambient);
const planet=new Planet(world);
const orbit=new Orbit(),rotation=$('#rotation');
let press=null,carrying=false;
let zoom=1,targetZoom=1,radius=200,last=0,idleTimer,changed=true;
const target=orbit.target,spin=new T.Quaternion(),identity=new T.Quaternion(),pointers=new Map();
const motion=matchMedia('(prefers-reduced-motion: reduce)');
let onBattery=false,thermal=0;
let reduced=motion.matches, paused=false, lowPower=false, pending=0, timer=0;
let contextLost=false,autoSpeed=0,autoLast=null,nextFrame=0;
let cx=.5,cy=.5, movingPlanet=false;
function wake(){
  clearTimeout(timer);
  if(!paused&&!pending&&!contextLost)pending=requestAnimationFrame(frame);
}
function position(x,y){
  cx=T.MathUtils.clamp(x,0,1);cy=T.MathUtils.clamp(y,0,1);
  canvas.style.left=cx*100+'%';canvas.style.top=cy*100+'%';
}
let desktopView=null,saveTimer,previousWorld=null;
function saveError(error){
  console.warn('RoundAcre storage',error);
  $('#save-error').textContent='Local save unavailable';
  $('#save-error').hidden=false;
}
function recoveryError(error){
  saveError(error);
  $('#save-error').textContent='Invalid save data · Loaded defaults for affected data';
}
const store=storage(native,saveError,recoveryError);
const p=readSettings(store.read('settings'),recoveryError);
let environmentTime=0,desktopPhoto='';
let gallery=readGallery(store,recoveryError),season=gallery.season,worldKey=activeId(gallery);
let thumbnailDirty=true,readFailed=false;
const writer=worldWriter(()=>serialize(planet),async data=>{
  const value=JSON.stringify(data),key=worldKey;
  const ok=await store.saveRecord(key,value,previousWorld);
  if(ok!==true)return false;
  previousWorld=value;
  if($('#save-error').dataset.pending){
    $('#save-error').hidden=true;delete $('#save-error').dataset.pending;
  }
  return true;
},error=>{
  saveError(error);
  $('#save-error').dataset.pending='yes';
  $('#save-error').textContent='World unsaved · Check disk space and permissions, then retry switching or quitting';
});
let browserDirty=false;
function saveBrowser(){
  if(browserDirty)try{
    const value=JSON.stringify(serialize(planet));
    store.saveRecord(worldKey,value,previousWorld);previousWorld=value;browserDirty=false;
  }catch(error){saveError(error)}
  return !browserDirty;
}
planet.onChange=()=>{
  if(readFailed)return saveError(Error("Unable to read current save"));
  thumbnailDirty=true;
  if(native)return writer.change();
  browserDirty=true;saveBrowser();
};
let frames={},screenID=window.orbitScreen,defaultFrame;
function framing(){
  const f=frames[screenID];
  if(f&&[f.cx,f.cy,f.scale].every(Number.isFinite)&&f.cx>=0&&f.cx<=1&&f.cy>=0&&f.cy<=1&&f.scale>=.55&&f.scale<=3.2)return f;
  return defaultFrame;
}
function saveView(){
  if(window.replica)return true;
  clearTimeout(saveTimer);
  const current=desktopView||{cx,cy,scale:targetZoom};
  if(screenID)frames[screenID]={...current};
  return store.write('view-'+worldKey,{...current,frames,
    orientation:target.toArray(),top:orbit.top.toArray(),mode:orbit.mode});
}
function flush(){
  if(!native)return saveBrowser()&&saveView();
  const saved=writer.flush();
  return saved===true?saveView():saved.then(ok=>ok&&saveView());
}
function scheduleView(){
  thumbnailDirty=true;
  clearTimeout(saveTimer);saveTimer=setTimeout(saveView,350);
}
function loadWorld(records){
  planet.configure(season);
  const result=loadSeason(planet,worldKey,records,recoveryError);
  previousWorld=result.value;
  if(result.recovered){
    $('#save-error').hidden=false;
    $('#save-error').textContent='Recovered '+season+' from backup';
    if(!window.replica)planet.onChange();
  }
  thumbnailDirty=true;
  loadView();
}
function loadView(){
  const view=readView(store.read('view-'+worldKey),recoveryError);
  frames=view.frames&&typeof view.frames==='object'&&!Array.isArray(view.frames)?view.frames:{};
  defaultFrame={cx:view.cx,cy:view.cy,scale:view.scale};
  if(window.orbitScreens)for(const s of window.orbitScreens)frames[s.id]??={...defaultFrame};
  target.fromArray(view.orientation).normalize();world.quaternion.copy(target);
  orbit.top.fromArray(view.top).normalize();rotation.value=orbit.mode=view.mode;spin.identity();
  const f=framing();
  if(desktopView)desktopView={...f};
  else {position(f.cx,f.cy);targetZoom=zoom=f.scale}
}
function selectFrame(id){
  if(!id||id===screenID)return;
  saveView();screenID=id;
  const f=framing();
  if(desktopView)desktopView={...f};
  if(!desktopView||prefs.adjusting){position(f.cx,f.cy);targetZoom=zoom=f.scale}
  prefs.sync();redraw();
}
let switching=false,operation;
function switchSeason(name,automatic=false){
  return changeGallery('season',name,automatic);
}
function changeGallery(action,value,automatic=false){
  if(switching)return Promise.resolve(false);
  switching=true;
  $('#workbench').inert=true;
  operation=performChange(action,value,automatic).catch(error=>{
    saveError(error);return false;
  }).finally(()=>{
    switching=false;$('#workbench').inert=false;
  });
  return operation;
}
async function performChange(action,value,automatic){
  const next=reviseGallery(gallery,action,value);
  const id=activeId(next),old=worldKey;
  if(!await flush()||writer.dirty()||browserDirty)return false;
  const fresh=!gallery.entries.some(e=>e.id===id);
  let records;
  if(fresh){
    const data=action==='duplicate'?serialize(planet):emptyWorld();
    const text=JSON.stringify(data);
    if(!await store.saveRecord(id,text,null))return false;
    records={[id]:text};
    if(action==='duplicate'){
      if(!store.write('view-'+id,store.read('view-'+old)))return false;
      const cached=store.read('thumb-'+old);
      if(cached)store.write('thumb-'+id,cached);
    }
  }else if(id!==old)records=await store.load(id);
  if(automatic&&(edit.enabled||paused||!p.calendar||value!==calendarSeason()))return false;
  if(writer.dirty()||browserDirty)return false;
  // The selected pointer changes only after the new data is durable.
  const text=JSON.stringify(next);
  if(!await store.saveRecord('gallery',text,JSON.stringify(gallery)))return false;
  gallery=next;
  if(id!==old){
    edit.clear();
    readFailed=false;worldKey=id;season=gallery.season;
    loadWorld(records);prefs.sync();redraw();
  }
  // Keep the recovery index in sync with world creation and deletion.
  if(fresh||action==='delete')await store.saveRecord('gallery',text,text);
  if(action==='delete')await store.remove(old);
  return true;
}
const galleryUI={
  current:()=>gallery,
  change:changeGallery,
  thumbnail(){
    if(!thumbnailDirty)return;
    // Render only the active planet when the gallery opens. No extra scene
    // or animation loop, and no snapshots of the desktop or background.
    const size=112,target=new T.WebGLRenderTarget(size,size,{colorSpace:T.SRGBColorSpace});
    const view=camera.clone(),pixels=new Uint8Array(size*size*4);
    view.aspect=1;view.fov=39;view.updateProjectionMatrix();
    const old=renderer.getRenderTarget(),shadows=renderer.shadowMap.autoUpdate;
    try{
      renderer.shadowMap.autoUpdate=false;
      renderer.setRenderTarget(target);renderer.render(scene,view);
      renderer.readRenderTargetPixels(target,0,0,size,size,pixels);
      const tile=document.createElement('canvas');tile.width=tile.height=size;
      const ctx=tile.getContext('2d'),image=ctx.createImageData(size,size);
      for(let y=0;y<size;y++)image.data.set(pixels.subarray(y*size*4,(y+1)*size*4),(size-1-y)*size*4);
      ctx.putImageData(image,0,0);
      thumbnailDirty=!store.write('thumb-'+worldKey,tile.toDataURL('image/webp',.8));
    }catch(error){console.warn('Gallery preview unavailable',error)}
    finally{renderer.setRenderTarget(old);renderer.shadowMap.autoUpdate=shadows;target.dispose()}
  }
};
try{loadWorld(await store.load(worldKey))}catch(error){readFailed=true;saveError(error);loadWorld({})}
const edit=editor(planet,world,camera,canvas,()=>{changed=true;wake()},()=>{
  if(native)post('finish');
},n=>{spin.identity();orbit.setTop(n);rotation.value=orbit.mode;busy()},switchSeason,store,refreshClock,galleryUI);
function redraw(){changed=true;wake()}
function sky(){
  const el=$('#sky'),space=p.background==='Space';
  $('#stars').hidden=!space;
  $('#stars').style.opacity=Math.min(1,p.brightness/100);
  $('#stars').style.filter=p.brightness<=100?'':'brightness('+p.brightness+'%)';
  el.style.background='';
  const image=p.background==='Image'?store.read('image'):desktopPhoto;
  if(p.background==='Solid')el.style.background=p.color;
  else if(p.background==='Gradient')el.style.background='linear-gradient(145deg,'+p.color+','+p.end+')';
  else if(!space&&typeof image==='string'&&image.startsWith('data:image/jpeg;base64,'))el.style.background='center / cover no-repeat url("'+image+'")';
  else if(!space)$('#notice').textContent=p.background==='Image'?'Choose an image':'Wallpaper unavailable';
}
function updateSettings(id){
  if(['lighting','calendar','defaults','power'].includes(id))refreshClock();
  if(id==='lighting'||id==='calendar')return;
  if(['background','color','end','brightness','defaults'].includes(id)){
    sky();
    if(native&&p.background==='macOS wallpaper')post('desktopImage');
  }
  if(['density','defaults','background'].includes(id))resize();
  else if(id in effects||id==='brightness')refreshSpace();
  autoSpeed=p.auto?({Slow:1,Normal:3,Fast:6})[p.speed]:0;
  autoLast=null;
  redraw();
}
let editorScale=1;
const prefs=settings(p,store,planet,{
  frame:selectFrame,season:()=>season,worldId:()=>switching?null:worldKey,update:updateSettings,reset,view:()=>desktopView||{cx,cy,scale:targetZoom},
  imported:()=>{edit.clear();redraw()},
  preview(on){
    if(native&&desktopView){
      if(on){editorScale=targetZoom;position(desktopView.cx,desktopView.cy);targetZoom=zoom=desktopView.scale}
      else {position(.5,.5);targetZoom=zoom=editorScale}
    }
    redraw();
  },
  adjust(values){
    const view={cx,cy,scale:targetZoom,...values};
    position(view.cx,view.cy);targetZoom=view.scale;
    desktopChanged();redraw();
  }
});
function desktopChanged(){
  if(prefs.adjusting){
    if(desktopView)Object.assign(desktopView,{cx,cy,scale:targetZoom});
    prefs.sync();
  }
  scheduleView();
}
const moon=new T.Color(0x819dff),peach=new T.Color(0xffbd88),amber=new T.Color(0xff873f);
const rose=new T.Color(0xffb9be),copper=new T.Color(0xff935e);
const light=V(),goal=V();
let clockTimer,lightDirty=true;
function refreshClock(){
  clearTimeout(clockTimer);
  if(paused||contextLost)return;
  const now=new Date();
  goal.fromArray(lightingAt(p.lighting,now));
  if(!light.equals(goal)){lightDirty=true;wake()}
  // Sample the clock independently of the render loop. Unchanged values
  // never wake the renderer. The primary host broadcasts season changes.
  let delay=Infinity;
  if(p.lighting==='Automatic'){
    const h=now.getHours();
    delay=(h===5||h===6||h===17||h===18)?15000:Math.min(300000,3600000-now.getMinutes()*60000-now.getSeconds()*1000);
  }
  if(p.calendar&&!window.replica&&!edit.enabled){
    const next=calendarSeason(now);
    const midnight=new Date(now);midnight.setHours(24,0,0,0);
    delay=Math.min(delay,midnight-now,3600000);
    if(next!==season){
      delay=Math.min(delay,60000);
      switchSeason(next,true);
    }
  }
  if(Number.isFinite(delay))clockTimer=setTimeout(refreshClock,delay);
}
function illuminate(ms){
  // Only a manual editor preview needs a short crossfade between presets.
  if(edit.enabled&&!reduced&&!p.pause)light.lerp(goal,1-Math.exp(-ms*.008));
  else light.copy(goal);
  if(light.distanceToSquared(goal)<1e-6)light.copy(goal);
  lightDirty=!light.equals(goal);
  const {x:night,y:dawn,z:dusk}=light;
  glow.value=night;
  sunlight.intensity=2.95-2.35*night;
  rim.intensity=2.6-1.43*night;
  fill.intensity=1.31-.68*night;
  ambient.intensity=1.58-1.06*night;
  sunlight.color.setHex(0xffedc9).lerp(moon,night).lerp(peach,dawn).lerp(amber,dusk);
  rim.color.setHex(0xffefbb).lerp(moon,night).lerp(rose,dawn).lerp(copper,dusk);
}
rotation.onchange=()=>{
  spin.identity();
  if(rotation.value==='Orbit')orbit.top.set(0,1,0).applyQuaternion(target.clone().invert());
  orbit.mode=rotation.value;
  rotation.blur();busy();
};
window.addEventListener('pagehide',flush);
if(native){
  const hint=$('#reopen-hint');
  let hintTimer;
  window.orbit={
    async flush(){if(switching)await operation;return flush()},
    settled:()=>operation,saveError,
    login(active,hint){
      const input=$('#login');
      input.checked=active;input.disabled=false;
      if(hint)$('#notice').textContent=hint;
    },
    screens(list,id){
      window.orbitScreens=list;window.orbitScreen=id;
      prefs.displays?.refresh(list);
      if(!edit.enabled)selectFrame(id);
    },
    async receive(key,value){
      if(key===worldKey){restore(planet,JSON.parse(value));redraw();return}
      if(key==='gallery'){
        const next=JSON.parse(value);
        if(!validGallery(next))return;
        gallery=next;
        const id=activeId(next);
        if(id!==worldKey){
          const records=await store.load(id);
          if(activeId(gallery)!==id)return;
          worldKey=id;season=gallery.season;loadWorld(records);redraw();
        }
        return;
      }
      if(/^(Spring|Summer|Autumn|Winter)(-|$)/.test(key))return;
      window.orbitFiles[key]=value;
      if(key==='view-'+worldKey)loadView();
      else if(key==='settings'){
        const next=readSettings(store.read(key),recoveryError);
        for(const id in next)if(next[id]!==p[id]){p[id]=next[id];updateSettings(id)}
      }
      else if(key==='image')sky();
      redraw();
    },
    get season(){return season},
    get weather(){return !!localWeather},
    desktopImage(data){
      desktopPhoto=data?'data:image/jpeg;base64,'+data:'';
      if(p.background==='macOS wallpaper'){sky();if(data)$('#notice').textContent=''}
    },
    get orientation(){return world.quaternion.toArray()},
    power(stop,eco,battery=onBattery,pressure=thermal){
      onBattery=battery;thermal=pressure;
      if(stop||paused){autoLast=null;nextFrame=0}
      paused=stop;lowPower=eco;
      updateSettings('power');
      if(stop){clearTimeout(timer);cancelAnimationFrame(pending);pending=0}
      else {changed=true;wake()}
    },
    reset,
    get frames(){return renderer.info.render.frame},
    editWorld(){
      if(switching){operation.then(()=>window.orbit.editWorld());return}
      clearTimeout(hintTimer);hint.hidden=true;
      desktopView={cx,cy,scale:targetZoom};
      prefs.displays?.refresh(window.orbitScreens);
      position(.5,.5);targetZoom=zoom=1;
      edit.setEnabled(true);
    },
    escape(){edit.cancel()},
    finish(showHint=false){
      edit.setEnabled(false);press=null;carrying=false;pointers.clear();movingPlanet=false;spin.identity();
      if(desktopView){
        position(desktopView.cx,desktopView.cy);
        targetZoom=zoom=desktopView.scale;
        desktopView=null;
      }
      selectFrame(window.orbitScreen);flush();
      // Clear editor overlays before the native host can reapply manual pause.
      cancelAnimationFrame(pending);
      frame(performance.now());
      if(showHint){
        hint.hidden=false;
        hintTimer=setTimeout(()=>{hint.hidden=true},8000);
      }
      return showHint;
    }
  };
}
function displayRatio(){
  return Math.min(2.5,Math.max(1.5,devicePixelRatio));
}
function renderBudget(){
  const mode=!edit.enabled?p.quality:'High Quality';
  return budget(mode,lowPower,onBattery,thermal,radius*targetZoom,autoSpeed||p.environment&&localWeather);
}
function syncSceneRatio(){
  const mode=renderBudget();
  const ratio=Math.min(displayRatio(),mode.ratio);
  const size=mode.shadow;
  if(sunlight.shadow.mapSize.x!==size){
    sunlight.shadow.map?.dispose();
    sunlight.shadow.map=null;
    sunlight.shadow.mapSize.set(size,size);
    renderer.shadowMap.needsUpdate=true;
  }
  if(renderer.getPixelRatio()!==ratio)renderer.setPixelRatio(ratio);
}
function resize(){
  const w=innerWidth,h=innerHeight,dpr=displayRatio();
  // Free the Retina-size backing store while the star field is hidden.
  if(p.background==='Space')night(w,h,dpr);
  else {
    const canvas=$('#stars');
    canvas.width=canvas.height=0;stars.length=0;
  }
  refreshSpace();
  radius=Math.min(w*(w<h ? .252 : .122),h*.241);
  const side=Math.max(w,h);
  // Only the transparent part of the screen occupied by the scene needs WebGL.
  const dim=Math.min(Math.ceil(radius*4.23*zoom),side);
  syncSceneRatio();
  if(canvas.clientWidth!==Math.min(w,dim)||canvas.clientHeight!==Math.min(h,dim))
    renderer.setSize(Math.min(w,dim),Math.min(h,dim));
  changed=true;wake();
}
let localWeather,weatherState,weatherName;
let swarm,swarmState,swarmKind,swarmTime=0;
const shadowOrientation=new T.Quaternion();
function frame(now){
  pending=0;
  if(paused||contextLost)return;
  const ms=Math.min(50,now-last);
  const active=changed||pointers.size||Math.abs(zoom-targetZoom)>.0001||world.quaternion.angleTo(target)>.0001||spin.angleTo(identity)>.0001;
  const still=reduced||p.pause;
  const actors=!edit.enabled&&(p.animals&&planet.hasAnimals||p.villagers&&planet.hasVillagers||p.boats&&planet.hasBoats);
  const kind=still||edit.enabled?false:goal.x>.55?p.fireflies&&'night':p.butterflies&&'day';
  if(swarmKind!==kind||swarmState!==planet.offsets){
    swarm?.dispose();swarmState=planet.offsets;swarmKind=kind;
    swarm=kind?insects(planet,kind==='night'):null;
  }
  if(weatherState!==planet.offsets||weatherName!==p.weather){
    localWeather?.dispose();weatherState=planet.offsets;weatherName=p.weather;
    localWeather=precipitation(planet,p.weather);
  }
  const mode=renderBudget();
  const economize=mode.fps<=15;
  const scenery=p.environment&&(localWeather||planet.weather||planet.animated.children.length);
  if(!active&&!lightDirty&&(still||(!scenery&&!actors&&!swarm&&(!autoSpeed||edit.enabled)))){
    // A cleared world may have only background animation. Leave WebGL idle.
    if(!still&&p.environment&&animateSpace){
      environmentTime+=Math.min(.2,(now-last)*.001);
      animateSpace(environmentTime,economize);last=now;
      timer=setTimeout(wake,economize?110:45);
      return;
    }
    return;
  }
  // Active interaction bypasses the idle deadline below.
  const interval=1000/mode.fps;
  const due=active||now+2>=nextFrame;
  if(due)nextFrame=active||Math.abs(now-nextFrame)>interval?now+interval:nextFrame+interval;
  if(economize&&!active)timer=setTimeout(wake,Math.max(0,nextFrame-now-18));
  else wake();
  if(!due)return;
  if(lightDirty)illuminate(ms);
  if(autoSpeed&&!still&&!edit.enabled&&!pointers.size){
    if(autoLast!==null)orbit.advance(world.quaternion,Math.min(.15,(now-autoLast)/1000),autoSpeed);
    autoLast=now;
  }else autoLast=null;
  if(p.environment&&!still)environmentTime+=Math.min(.15,(now-last)*.001);
  if(p.environment&&!still)animateSpace?.(environmentTime,economize);
  if(swarm){swarmTime+=Math.min(.15,(now-last)*.001);swarm.tick(swarmTime)}
  last=now;
  const follow=1-Math.exp(-ms*.019);
  if(!pointers.size){
    target.premultiply(spin.clone().slerp(identity,1-ms/16.667)).normalize();
    spin.slerp(identity,1-Math.exp(-ms*.006));
    if(spin.angleTo(identity)<.0001){if(spin.angleTo(identity)>0)scheduleView();spin.identity()}
  }
  world.quaternion.slerp(target,pointers.size?1-Math.exp(-ms*.04):follow);
  zoom+=(targetZoom-zoom)*follow;
  if(active){
    syncSceneRatio();
    const scale=10/(radius*zoom),extent=Math.ceil(radius*zoom*4.23);
    const w=Math.min(innerWidth,extent),h=Math.min(innerHeight,extent);
    if(Math.min(canvas.clientWidth-w,canvas.clientHeight-h)<-2||canvas.clientWidth>w*1.3||canvas.clientHeight>h*1.3)
      renderer.setSize(Math.min(innerWidth,Math.ceil(w*1.15)),Math.min(innerHeight,Math.ceil(h*1.15)));
    camera.aspect=canvas.clientWidth/canvas.clientHeight;
    camera.fov=360/pi*Math.atan(canvas.clientHeight*scale/(2*camera.position.z));
    camera.updateProjectionMatrix();
    document.body.classList.toggle('close',radius*zoom>innerHeight*.304);
  }
  localWeather?.tick(environmentTime);
  planet.tick(reduced?1:environmentTime,still||edit.enabled,now*.001,p,glow.value);
  if(native)window.orbit.sample?.(now,planet.batch.geometry.attributes.position.version);
  edit.update(active);
  // Smoke, weather and lighting colours do not move shadow casters.
  // Keep updating through the last interpolated turn and every edit.
  renderer.shadowMap.autoUpdate=active||actors&&!still||
    !shadowOrientation.equals(world.quaternion)||
    (!still&&p.environment&&planet.animated.children.some(node=>node.userData.owner.asset.name==='Windmill'));
  shadowOrientation.copy(world.quaternion);
  renderer.render(scene,camera);changed=false;
}
function busy(){
  scheduleView();
  if(native){wake();return}
  document.body.classList.add('busy');clearTimeout(idleTimer);
  idleTimer=setTimeout(()=>document.body.classList.remove('busy'),1550);
}
function rotate(dx,dy){
  orbit.rotate(dx,dy);
  busy();
}
function zoomBy(f){
  targetZoom=T.MathUtils.clamp(targetZoom*f,.55,3.2);desktopChanged();busy();
}
function reset(){
  scheduleView();
  orbit.top.set(0,1,0);rotation.value=orbit.mode="Orbit";
  spin.identity();target.identity();targetZoom=1;changed=true;
  if(desktopView)Object.assign(desktopView,{cx:.5,cy:.5,scale:1});
  position(.5,.5);prefs.sync();
  if(native){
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
  if(switching||e.button!==0)return;
  main.setPointerCapture(e.pointerId);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
  movingPlanet=prefs.adjusting&&e.shiftKey;
  if(edit.enabled&&!prefs.adjusting){
    press=pointers.size===1?{x:e.clientX,y:e.clientY,shift:e.shiftKey}:null;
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
  if(movingPlanet){position(cx+x*radius*zoom/innerWidth,cy+y*radius*zoom/innerHeight);desktopChanged();return}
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
      edit.click(e.clientX,e.clientY,press.shift||e.shiftKey);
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
  if(switching||$('#gallery-dialog').open)return;
  if(e.target.closest?.('#prefs')&&e.key!=='Escape')return;
  if(edit.key(e)||carrying)return;
  if((native||edit.enabled)&&e.key==="f")return;
  if(!native&&e.key==='e'&&!e.metaKey&&!e.ctrlKey&&!document.body.classList.contains('immersive'))edit.setEnabled(true);
  if(e.metaKey||e.altKey||e.ctrlKey)return;
  const step=e.shiftKey?pi/180:.17;
  const action={ArrowLeft:()=>rotate(-step,0),ArrowRight:()=>rotate(step,0),ArrowUp:()=>rotate(0,-step),ArrowDown:()=>rotate(0,step),
    '+':()=>zoomBy(1.13),'=':()=>zoomBy(1.13),'-':()=>zoomBy(.885),Home:reset,'0':reset,f:fullscreen,
    Escape:()=>document.body.classList.remove('immersive')}[e.key];
  if(action){action();e.preventDefault()}
};
motion.onchange=()=>{reduced=motion.matches;updateSettings('power')};
let resizeRequest;
window.onresize=()=>{
  if(!resizeRequest)resizeRequest=requestAnimationFrame(()=>{resizeRequest=0;resize()});
};
canvas.addEventListener('webglcontextlost',()=>{contextLost=true;clearTimeout(clockTimer);flush();cancelAnimationFrame(pending);pending=0;clearTimeout(timer)});
canvas.addEventListener('webglcontextrestored',()=>{contextLost=false;refreshClock();resize();redraw()});
document.addEventListener('visibilitychange',()=>{
  if(!native){
    paused=document.hidden;autoLast=null;
    if(paused){clearTimeout(timer);cancelAnimationFrame(pending);pending=0;flush()}
    else redraw();
  }
  if(!document.hidden)refreshClock();
});
updateSettings('defaults');
}
