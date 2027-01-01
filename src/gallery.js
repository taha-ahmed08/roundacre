import {seasons} from './seasons.js';

const names=Object.keys(seasons);
const validName=s=>typeof s==='string'&&s.trim()&&s.length<=40;
export const validId=(id,season)=>typeof id==='string'&&(id===season||
  id.startsWith(season+'-')&&/^[a-f0-9]{32}$/.test(id.slice(season.length+1)));
export function validGallery(g){
  if(g?.version!==1||!names.includes(g.season)||!Array.isArray(g.entries)||!g.selected)return false;
  const seen=new Set();
  for(const entry of g.entries){
    if(!entry||!names.includes(entry.season)||!validId(entry.id,entry.season)||seen.has(entry.id)||!validName(entry.name))return false;
    seen.add(entry.id);
  }
  return names.every(s=>seen.has(g.selected[s])&&validId(g.selected[s],s));
}
export function readGallery(store,report){
  for(const key of ['gallery','gallery-backup']){
    const data=store.read(key);
    if(validGallery(data))return data;
    if(data!=null)report(Error('Invalid gallery'));
  }
  // Legacy season names already identify the data, recovery and view records.
  const active=store.read('active');
  return {version:1,season:names.includes(active)?active:'Summer',
    selected:Object.fromEntries(names.map(s=>[s,s])),
    entries:names.map(season=>({season,id:season,name:season+' home'}))};
}
export const activeId=g=>g.selected[g.season];
export function reviseGallery(g,action,value){
  const next={...g,selected:{...g.selected},entries:g.entries.slice()};
  const season=g.season,current=activeId(g);
  const list=()=>next.entries.filter(e=>e.season===season);
  function add(name){
    const bytes=crypto.getRandomValues(new Uint8Array(16));
    const id=season+'-'+Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
    next.entries.push({id,name,season});next.selected[season]=id;
  }
  if(action==='season')next.season=value;
  else if(action==='select')next.selected[season]=value;
  else if(action==='delete'){
    next.entries=next.entries.filter(e=>e.id!==current);
    if(list().length)next.selected[season]=list()[0].id;
    else add(season+' home');
  }else{
    const name=value.trim();
    if(!validName(name))throw Error('Enter a name of up to 40 characters');
    if(list().some(e=>e.name.toLowerCase()===name.toLowerCase()&&(action!=='rename'||e.id!==current)))
      throw Error('Choose a different name');
    if(action==='rename')next.entries=next.entries.map(e=>e.id===current?{...e,name}:e);
    else if(action==='create'||action==='duplicate')add(name);
    else throw Error('Unknown gallery action');
  }
  if(!validGallery(next))throw Error('Invalid gallery change');
  return next;
}
export function emptyWorld(){
  return {version:1,blank:true,next:0,path:null,ponds:[],items:[]};
}
