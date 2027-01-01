import {modes} from './pacing.js';
import {effects} from './space.js';
import {serialize,restore,readImport} from './saves.js';

export const defaults={quality:modes[0],background:'Space',color:'#172742',end:'#563f69',density:100,brightness:100,
  shooting:true,twinkle:true,planets:false,nebula:false,
  villagers:true,boats:true,butterflies:false,fireflies:false,
  lighting:'Daytime',calendar:false,weather:'Off',animals:true,environment:true,pause:false,auto:false,speed:'Slow'};
export const lightingModes=['Automatic','Sunrise','Daytime','Sunset','Night'];
export function calendarSeason(date=new Date()){
  return ['Winter','Spring','Summer','Autumn'][Math.floor((date.getMonth()+1)/3)%4];
}

// Darkness plus two independent colour weights. The twilight accents fade
// to zero at both ends so the cycle joins the exact day and night palettes.
export function lightingAt(mode,date=new Date()){
  const h=date.getHours()+date.getMinutes()/60+date.getSeconds()/3600;
  const x=Math.max(0,Math.min(1,(Math.abs(h-12)-5)/2));
  const night=mode==='Automatic'?x*x*(3-2*x):
    mode==='Night'?1:mode==='Sunrise'||mode==='Sunset'?.5:0;
  const warmth=4*night*(1-night);
  const morning=mode==='Automatic'?h<12:mode==='Sunrise';
  return [night,morning?warmth:0,morning?0:warmth];
}

export function settings(p,store,planet,api){
  const $=id=>document.getElementById(id),panel=$('prefs'),sections=panel.querySelector('.sections');
  const fields={},desktop=['cx','cy','scale'];
  let group,adjusting=false;
  function section(title){
    group=document.createElement('details');
    group.innerHTML='<summary>'+title+'</summary>';
    sections.append(group);
    group.ontoggle=()=>{
      if(groupOpen(title))for(const d of sections.children)if(d!==groupOpen(title))d.open=false;
      preview();
    };
  }
  function groupOpen(title){
    return [...sections.children].find(d=>d.open&&d.firstChild.textContent===title);
  }
  function preview(){
    const next=!panel.hidden&&!!groupOpen('Desktop');
    if(next!==adjusting){adjusting=next;api.preview(next)}
    sync();
  }
  function sync(){
    const view=api.view();
    for(const [id,input] of Object.entries(fields)){
      if(input.type==='checkbox')input.checked=p[id];
      else input.value=desktop.includes(id)?Math.round(view[id]*100):p[id];
    }
    fields.color.parentElement.hidden=!['Solid','Gradient'].includes(p.background);
    fields.end.parentElement.hidden=p.background!=='Gradient';
    upload.hidden=p.background!=='Image';
    fields.speed.disabled=!p.auto;
    for(const id of ['density','brightness',...Object.keys(effects)])fields[id].parentElement.hidden=p.background!=='Space';
  }
  function field(id,label,type='checkbox'){
    const row=document.createElement('label');
    row.textContent=label;
    const menu=Array.isArray(type),input=document.createElement(menu?'select':'input');
    if(menu)for(const choice of type)input.add(new Option(choice,choice));
    else if(typeof type==='number')Object.assign(input,{type:'range',min:id==='scale'?55:0,max:type});
    else input.type=type;
    input.id=id;fields[id]=input;row.append(input);group.append(row);
    input.oninput=()=>{
      if(desktop.includes(id)){api.adjust({[id]:+input.value/100});return}
      p[id]=input.type==='checkbox'?input.checked:input.type==='range'?+input.value:input.value;
      apply(id);
    };
  }
  function apply(id){
    sync();api.update(id);store.write('settings',p);
  }
  function button(label,action){
    const b=document.createElement('button');b.textContent=label;b.onclick=action;group.append(b);return b;
  }
  function file(label,accept,action){
    const picker=document.createElement('input');
    picker.type='file';picker.accept=accept;picker.hidden=true;group.append(picker);
    picker.onchange=async()=>{
      const f=picker.files[0];if(!f)return;
      try{await action(f)}catch(e){$('notice').textContent=e.message||'Could not read file'}
      picker.value='';
    };
    return button(label,()=>picker.click());
  }
  section('Background');
  field('background','Style',['Space','Solid','Gradient','Image',...(WALLPAPER?['macOS wallpaper']:[])]);
  field('color','Colour','color');field('end','Second colour','color');
  const upload=file('Choose image…','image/png,image/jpeg,image/webp',async f=>{
    const image=new Image();image.src=URL.createObjectURL(f);
    try{
      await image.decode();
      const canvas=document.createElement('canvas'),scale=Math.min(1,2560/Math.max(image.width,image.height));
      canvas.width=image.width*scale;canvas.height=image.height*scale;
      canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
      if(store.write('image',canvas.toDataURL('image/jpeg',.88)))apply('background');
    }finally{URL.revokeObjectURL(image.src)}
  });
  field('density','Star density',200);field('brightness','Brightness',200);
  for(const [id,label] of Object.entries(effects))field(id,label);
  section('Lighting');field('lighting','Light',lightingModes);
  section('Environment');
  field('calendar','Follow calendar seasons');
  field('weather','Weather',['Off','Rain','Snow','Falling leaves']);
  section('Rotation');group.append($('rotation-row'));
  section('Living World');
  field('villagers','Villagers');field('boats','Boats');field('animals','Animals');
  field('butterflies','Day butterflies');field('fireflies','Night fireflies');
  section('Motion');field('environment','Environment');
  field('pause','Pause Animation');field('auto','Auto-Rotate');field('speed','Rotation Speed',['Slow','Normal','Fast']);
  if(WALLPAPER){section('Performance');field('quality','Wallpaper',modes)}
  section('Desktop');
  const displays=WALLPAPER&&!window.replica?displayControls(group,store,api):null;
  group.insertAdjacentHTML('beforeend','<small>Shift-drag to move · Drag to rotate · Scroll to scale</small>');
  field('cx','Horizontal',100);field('cy','Vertical',100);field('scale','Scale',320);
  if(WALLPAPER&&!window.replica){
    const row=document.createElement('label');
    row.innerHTML='Launch at Login<input type="checkbox" id="login" disabled>';
    group.append(row);
    const login=$('login');
    login.onchange=()=>{
      login.disabled=true;
      window.webkit.messageHandlers.login.postMessage(login.checked);
    };
    panel.addEventListener('show',()=>window.webkit.messageHandlers.login.postMessage(null));
  }
  button('Reset View',()=>{api.reset();sync()});
  section('World Data');
  group.insertAdjacentHTML('beforeend','<small>Import replaces the active world. Undo restores your previous layout.</small>');
  button('Export…',()=>{
    const text=JSON.stringify({season:api.season(),world:serialize(planet)});
    if(WALLPAPER)window.webkit.messageHandlers.exportWorld.postMessage(text);
    else{
      const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type:'application/json'}));
      a.download='RoundAcre '+api.season()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
    }
  });
  file('Import…','.json,application/json',async f=>{
    const target=api.worldId();
    const data=await readImport(f);
    if(!target||target!==api.worldId())throw Error('World changed during import');
    if(data.season!==api.season())throw Error('Choose the matching season first.');
    restore(planet,data.world,true);api.imported();$('notice').textContent='Imported';
  });
  $('defaults').onclick=()=>{Object.assign(p,defaults);displays?.reset();api.reset();apply('defaults');$('notice').textContent='Defaults restored'};
  panel.addEventListener('show',()=>{$('notice').textContent='';preview()});
  panel.addEventListener('dismiss',preview);
  sync();
  return {sync,displays,get adjusting(){return adjusting}};
}

export function readSettings(saved,report){
  const result={...defaults};
  if(saved==null)return result;
  const choices={quality:modes,background:['Space','Solid','Gradient','Image','macOS wallpaper'],
    lighting:lightingModes,weather:['Off','Rain','Snow','Falling leaves'],speed:['Slow','Normal','Fast']};
  for(const key of Object.keys(defaults)){
    if(!Object.hasOwn(saved,key))continue;
    const value=key==='lighting'&&saved[key]==='Day'?'Daytime':saved[key];
    const valid=choices[key]?choices[key].includes(value):
      typeof defaults[key]==='boolean'?typeof value==='boolean':
      typeof defaults[key]==='number'?Number.isFinite(value)&&value>=0&&value<=200:
      typeof value==='string'&&/^#[0-9a-f]{6}$/i.test(value);
    if(valid)result[key]=value;
    else report(new Error('Invalid setting: '+key));
  }
  return result;
}
// The editor is the only writer. Other screens consume committed records.
export function displayControls(group,store,api){
  let screens=window.orbitScreens,choice=store.read('display')||'primary';
  let framing;
  function row(title){
    const label=document.createElement('label'),select=document.createElement('select');
    label.append(title,select);group.append(label);return select;
  }
  const output=row('Display'),target=row('Adjust');
  output.id='display';target.id='framing';
  function sync(){
    const options=()=>screens.map(s=>new Option(s.name,s.id));
    output.replaceChildren(new Option('Primary Display','primary'),...options(),new Option('All Displays','all'));
    output.value=choice;
    if(!output.value)output.value='primary';
    target.replaceChildren(...options());
    target.parentElement.hidden=choice!=='all';
    if(!screens.some(s=>s.id===framing)||choice!=='all')framing=screens.find(s=>s.id===choice)?.id||screens[0].id;
    target.value=framing;
  }
  output.onchange=()=>{choice=output.value;sync();api.frame(framing);store.write('display',choice)};
  target.onchange=()=>{framing=target.value;api.frame(framing)};
  sync();
  return {reset(){output.value='primary';output.onchange()},
    refresh(list){screens=list;sync();api.frame(framing)}};
}
