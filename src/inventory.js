import * as T from 'three';
import {V,basis,paint} from './models.js';
import {seasons,species} from './seasons.js';
import {geometryFor,pose} from './world.js';
import {landscapeTools,paintTools,palette,seasonalName} from './landscape.js';
import {height} from './terrain.js';

import Spring from './seasons/Spring.webp';
import Summer from './seasons/Summer.webp';
import Autumn from './seasons/Autumn.webp';
import Winter from './seasons/Winter.webp';

const previews={Spring,Summer,Autumn,Winter};
const groups={
  Buildings:['Cottage','Blue roof','Windmill','Jetty','Rose cottage','Log cabin','Greenhouse','Barn','Gazebo','Bridge'],
  Nature:['Pine','Cherry tree','Apple tree','Tree','Shrub','Grass','Reeds','Lily pad','Birch','Lavender','Sunflower','Vegetable garden','Crop field'],
  Animals:[...species,'Hen'],
  Terrain:['Water','Erase water','Draw path','Erase path',...landscapeTools,'Waterfall'],
  Decorations:['Villager','Gardener','Rowboat','Fence','Flower','Rock','Pebble',...seasons.Autumn.decor,'Bench','Picnic table','Lantern','Fountain']
};
const paths={
  Buildings:'M3 11 12 3l9 8M5 10v11h14V10M10 21v-7h4v7',
  Nature:'M12 2 5 12h3l-5 6h18l-5-6h3ZM12 18v4',
  Animals:'M6 15Q12 5 18 15c4 7-2 6-6 5s-10 3-6-5ZM3 8a1.6 2.4 0 1 0 .1 0M9 3a1.7 2.5 0 1 0 .1 0M15 3a1.7 2.5 0 1 0 .1 0M21 8a1.6 2.4 0 1 0 .1 0',
  Terrain:'M2 19 10 4l5 9 3-5 5 11ZM7 10l3 2 3-2',
  Decorations:'M10 4q1 8 8 9-7 1-8 9-1-8-8-9 7-1 8-9ZM19 2v6m-3-3h6',
  build:'M12 2 3 7v10l9 5 9-5V7ZM3 7l9 5 9-5M12 12v10M7.5 4.5l9 5',
  undo:'M9 5 3 11l6 6M3 11h11q7 0 7 8',
  redo:'M15 5l6 6-6 6m6-6H10q-7 0-7 8',
  world:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM2 12h20M12 2q-9 10 0 20 9-10 0-20Z',
  done:'M4 12l5 5L20 6',cancel:'M6 6l12 12M6 18 18 6',
  left:'M3 4v6h6M3 10a9 9 0 1 1 2 8',
  right:'M21 4v6h-6m6 0a9 9 0 1 0-2 8',
  copy:'M9 9h12v12H9ZM5 15H3V3h12v2',
  shuffle:'M3 6h3c5 0 7 12 12 12h3m-3-3 3 3-3 3M3 18h3c2 0 3-2 4-3m4-6c1-1 2-3 4-3h3m-3-3 3 3-3 3',
  star:'M12 2l3 6.4 7 .9-5.1 5 .9 7L12 18l-6 3.3 1-7-5-5 7-.9Z',
  recent:'M3 11a9 9 0 1 1 2 7M3 5v6h6M12 7v5l3 2',
  remove:'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7'
};
const $=id=>document.getElementById(id);
function icon(button,key,title){
  button.insertAdjacentHTML('afterbegin','<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+paths[key]+'"/></svg>');
  button.title=title;button.setAttribute('aria-label',title);
}

// Crop a patch of the actual grass, dirt and shoreline shader for terrain tiles.
function patch(planet,name){
  const grid=new T.PlaneGeometry(4.2,4.2,40,40);
  const pos=grid.attributes.position,land=[],color=[],indices=[];
  const colorPatch=palette(planet.theme)[paintTools.indexOf(name)];
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),z=-pos.getY(i),n=V(x,10,z).normalize();
    let bank=5;
    if(name==='Water'||name==='Erase water'){
      bank=Math.abs(x-.55*Math.sin(1.7*z))-.72;
      if(name==='Erase water')bank=Math.max(bank,.46-Math.abs(z));
    }
    let path=Math.abs(x-.48*Math.sin(1.5*z))-.52;
    if(name==='Erase path')path=Math.max(path,.57-Math.abs(z));
    land.push(name.endsWith('path')?path:2,bank,1);
    if(colorPatch)color.push(...colorPatch.toArray());
    else color.push(.34,.65,.085);
    const peak=Math.max(0,1-(x*x+z*z)*.25)**2;
    let h=height(n,bank)-10;
    if(name==='Raise')h+=peak*1.5;
    if(name==='Lower')h-=peak*1.2;
    if(name==='Smooth')h=.56*peak;
    if(name==='Flatten')h=Math.min(.48,1.8*peak);
    if(name==='Waterfall'){
      h=.65-.42*z;
      land[land.length-2]=Math.abs(x)-.4;
    }
    pos.setXYZ(i,x,h,z);
  }
  for(let i=0;i<grid.index.count;i+=3){
    const a=grid.index.getX(i);
    if(Math.hypot(pos.getX(a),pos.getZ(a))<2)indices.push(...grid.index.array.subarray(i,i+3));
  }
  grid.setIndex(indices);grid.computeVertexNormals();
  grid.setAttribute('color',new T.Float32BufferAttribute(color,3));
  grid.setAttribute('land',new T.Float32BufferAttribute(land,3));
  return new T.Mesh(grid,planet.land.material);
}
function thumbnails(planet,entries){
  const renderer=new T.WebGLRenderer({alpha:true,antialias:true});
  renderer.setSize(160,160);
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.01,100);
  const key=new T.DirectionalLight(0xffedca,2.8);
  key.position.set(-3,6,4);
  scene.add(key,new T.HemisphereLight(0xfffaff,0xcad6ff,1.95));
  for(const {name,asset,tile} of entries){
    const object=new T.Group();
    let mesh;
    if(asset){
      const original=pose(-1,asset);
      mesh=new T.Mesh(geometryFor(planet.source,[original]),paint);
      object.add(mesh);
      if(name==='Windmill'){
        const fan=asset.node.clone();asset.tick(fan,0);object.add(fan);
      }
      object.applyMatrix4(basis(asset.up,asset.yaw,1,asset.origin.length()).invert());
    }else{mesh=patch(planet,name);object.add(mesh)}
    scene.add(object);
    const box=new T.Box3().setFromObject(object,true),center=box.getCenter(V());
    const view=asset?V(.64,.58,1):V(.25,1.6,1);
    camera.position.copy(center).addScaledVector(view.normalize(),20);
    camera.lookAt(center);camera.updateMatrixWorld();
    const bounds=new T.Box3(),v=V();
    object.traverse(o=>{
      if(!o.isMesh)return;
      const attr=o.geometry.attributes.position;
      for(let i=0;i<attr.count;i++)bounds.expandByPoint(v.fromBufferAttribute(attr,i).applyMatrix4(o.matrixWorld).applyMatrix4(camera.matrixWorldInverse));
    });
    const size=bounds.getSize(V()),mid=bounds.getCenter(V()),r=Math.max(size.x,size.y)*.56;
    Object.assign(camera,{left:mid.x-r,right:mid.x+r,top:mid.y+r,bottom:mid.y-r});
    camera.updateProjectionMatrix();renderer.render(scene,camera);
    const img=new Image();img.src=renderer.domElement.toDataURL();img.alt='';tile.prepend(img);
    scene.remove(object);mesh.geometry.dispose();
  }
  renderer.dispose();renderer.forceContextLoss();
}
export function inventory(planet,choose,replace,switchSeason,store,galleryUI){
  const drawer=$('drawer'),menu=$('world-options'),grid=$('tiles');
  const entries=[],tabs=[];
  let category='Buildings',theme;
  for(const [key,title] of Object.entries({build:'Build',world:'World',undo:'Undo',redo:'Redo',done:'Done',left:'Rotate left',right:'Rotate right',copy:'Duplicate',remove:'Delete',cancel:'Cancel'}))icon($(key),key,title);
  const search=$('search-assets'),seasonal=$('seasonal');
  const saved=store.read('catalogue')||{};
  const names=Object.values(groups).flat();
  const valid=list=>Array.isArray(list)?list.filter(name=>names.includes(name)):[];
  const favourites=new Set(valid(saved.favourites));
  let recent=valid(saved.recent).slice(0,12),collection='',filtered=false;
  function persist(){store.write('catalogue',{favourites:[...favourites],recent})}
  function used(value){
    const name=typeof value==='string'?value:entries.find(e=>e.asset===value)?.name;
    if(!name||recent[0]===name)return;
    recent=[name,...recent.filter(n=>n!==name)].slice(0,12);
    persist();
  }
  function inSeason(e){
    if(e.group==='Animals')return planet.theme.animals.includes(e.name);
    return !seasons.Autumn.decor.includes(e.name)||planet.theme===seasons.Autumn;
  }
  function show(){
    const q=search.value.trim().toLowerCase();
    for(const tab of tabs)tab.setAttribute('aria-selected',!q&&!collection&&tab.title===category);
    for(const key of ['favourites','recent'])$(key).setAttribute('aria-pressed',collection===key);
    seasonal.setAttribute('aria-pressed',filtered);
    const visible=entries.filter(e=>(!filtered||inSeason(e))&&(e.name+' '+e.tile.textContent).toLowerCase().includes(q)&&
      (collection==='recent'?recent.includes(e.name):collection?favourites.has(e.name):q||e.group===category));
    if(collection==='recent')visible.sort((a,b)=>recent.indexOf(a.name)-recent.indexOf(b.name));
    const missing=visible.filter(e=>!e.tile.querySelector('img'));
    if(missing.length)thumbnails(planet,missing);
    grid.replaceChildren(...visible.map(e=>e.wrap));
    if(!visible.length){
      const hint=document.createElement('div');hint.className='empty';
      hint.textContent=q||filtered?'No matches':collection==='recent'?'Place something to see it here':'Star an asset to save it here';
      grid.append(hint);
    }
    grid.scrollTop=0;
  }
  search.oninput=show;
  for(const key of ['favourites','recent']){
    icon($(key),key==='recent'?'recent':'star',key==='recent'?'Recently used':'Favourites');
    $(key).onclick=()=>{collection=collection===key?'':key;search.value='';show()};
  }
  seasonal.title='Show seasonal animals and decorations';
  seasonal.onclick=()=>{filtered=!filtered;show()};
  function populate(){
    theme=planet.theme;
    entries.length=tabs.length=0;
    $('categories').replaceChildren();grid.replaceChildren();
    for(const [group,names] of Object.entries(groups)){
      const tab=document.createElement('button');
      icon(tab,group,group);tab.setAttribute('role','tab');tab.onclick=()=>{category=group;collection=search.value='';show()};
      tabs.push(tab);$('categories').append(tab);
      for(const name of names){
        const choices=planet.assets.filter(a=>a.name===(name==='Blue roof'?'Cottage':name));
        // Both cottage roof palettes are present in the approved starter village.
        const asset=name==='Cottage'?choices[1]:name==='Blue roof'?choices[2]:
          choices.sort((a,b)=>a.radius-b.radius)[Math.floor(choices.length*.35)];
        const tile=document.createElement('button');
        tile.title=name;tile.textContent=name==='Vegetable garden'?'Veg garden':name==='Seasonal'?seasonalName(planet.theme):name;
        tile.onclick=()=>{close();choose(name,['Fence','Jetty'].includes(name)?null:asset)};
        const wrap=document.createElement('div'),star=document.createElement('button');
        wrap.className='entry';tile.className='asset';star.className='star';
        icon(star,'star','Favourite '+name);
        star.setAttribute('aria-pressed',favourites.has(name));
        star.onclick=()=>{
          if(!favourites.delete(name))favourites.add(name);
          star.setAttribute('aria-pressed',favourites.has(name));persist();
          if(collection==='favourites')show();
        };
        wrap.append(tile,star);entries.push({tile,wrap,group,name,asset});
      }
    }
  }
  populate();
  function close(){
    if(!$('prefs').hidden){
      $('prefs').hidden=true;$('prefs').dispatchEvent(new Event('dismiss'));
      $('settings').setAttribute('aria-expanded','false');
    }
    drawer.hidden=menu.hidden=true;
    $('world').setAttribute('aria-expanded','false');$('build').setAttribute('aria-expanded','false');
  }
  for(const [id,panel] of [['build',drawer],['world',menu],['settings',$('prefs')]]){
    $(id).onclick=()=>{
      const open=panel.hidden;close();
      if(!open)return;
      choose(null);
      panel.hidden=false;$(id).setAttribute('aria-expanded','true');
      if(id==='settings')panel.dispatchEvent(new Event('show'));
      if(id==='world')showWorld();
      if(id==='build'){if(theme!==planet.theme)populate();show()}
    };
  }
  function showGallery(){
    galleryUI.thumbnail();
    const g=galleryUI.current(),id=g.selected[g.season],list=$('world-list');
    const entries=g.entries.filter(e=>e.season===g.season);
    list.replaceChildren();
    for(const entry of entries){
      const tile=document.createElement('button'),image=new Image(),label=document.createElement('span');
      const cache=store.read('thumb-'+entry.id);
      image.src=typeof cache==='string'&&/^data:image\/(webp|png);base64,/.test(cache)?cache:previews[g.season];
      image.alt='';label.textContent=tile.title=entry.name;
      tile.append(image,label);
      if(entry.id===id)tile.setAttribute('aria-current','true');
      else tile.onclick=async()=>{close();if(await galleryUI.change('select',entry.id))populate()};
      list.append(tile);
    }
    list.querySelector('[aria-current]').scrollIntoView({block:'nearest',inline:'nearest'});
    for(const button of $('gallery-actions').children)button.onclick=()=>{
      const dialog=$('gallery-dialog'),input=$('world-name'),ok=$('gallery-ok');
      const action=button.dataset.action,remove=action==='delete',name=entries.find(e=>e.id===id).name;
      $('gallery-title').textContent=button.textContent+' world';
      $('gallery-message').textContent=remove?'Delete “'+name+'”? This cannot be undone.'+
        (entries.length===1?' A blank world will take its place.':''):g.season+' · World name';
      ok.textContent=remove?'Delete world':'Save';
      ok.classList.toggle('danger',remove);
      input.parentElement.hidden=input.disabled=remove;
      input.value=action==='rename'?name:'';
      input.placeholder=action==='duplicate'?name+' copy':'Name your world';
      input.setCustomValidity('');
      input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();ok.click()}};
      input.oninput=()=>{
        const used=entries.some(e=>(action!=='rename'||e.id!==id)&&e.name.toLowerCase()===input.value.trim().toLowerCase());
        input.setCustomValidity(used?'Choose a different name':input.value.trim()?'':'Enter a world name');
      };
      dialog.returnValue='cancel';
      dialog.onclose=async()=>{
        if(dialog.returnValue!=='yes'||galleryUI.current()!==g)return;
        if(await galleryUI.change(action,input.value)){
          if(action==='rename')showGallery();
          else{close();populate()}
        }
      };
      dialog.showModal();
      if(!remove){input.focus();input.select()}
    };
  }
  function showWorld(){
    showGallery();
    const cards=$('world-seasons'),actions=$('world-actions');
    cards.replaceChildren();
    actions.replaceChildren();
    for(const [name,theme] of Object.entries(seasons)){
      const card=document.createElement('button'),image=new Image();
      image.src=previews[name];
      image.alt='';
      card.append(image,name);
      if(theme===planet.theme)card.setAttribute('aria-current','true');
      card.onclick=async()=>{
        close();
        if(theme!==planet.theme&&await switchSeason(name))populate();
      };
      cards.append(card);
    }
    for(const [label,key,action] of [
      ['Randomize World','shuffle','Randomize World'],
      ['Clear World','remove','Clear World']
    ]){
      const button=document.createElement('button');
      button.textContent=label;
      icon(button,key,action);
      button.onclick=()=>{close();replace(action)};
      actions.append(button);
    }
  }
  document.addEventListener('click',event=>{
    if(!$('gallery-dialog').contains(event.target)&&!menu.hidden&&!menu.contains(event.target)&&!$('world').contains(event.target))close();
  });
  return {close,used,get open(){return !drawer.hidden||!menu.hidden||!$('prefs').hidden}};
}
