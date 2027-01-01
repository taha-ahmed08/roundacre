// Both builds use the same record keys and JSON. Only the host transports differ.
export const native=typeof WALLPAPER!=='undefined'&&WALLPAPER;
export function post(name,value=null){
  if(native)return window.webkit.messageHandlers[name].postMessage(value);
}
export function exportWorld(season,text){
  if(native)return post('exportWorld',text);
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([text],{type:'application/json'}));
  a.download='RoundAcre '+season+'.json';
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}

export function storage(native,report,corrupt=report){
  const prefix='littleOrbit.v1.';
  function read(key){
    try{
      const value=native?window.orbitFiles[key]:localStorage.getItem(prefix+key);
      return value?JSON.parse(value):null;
    }catch(error){if(error instanceof SyntaxError)corrupt(error);else report(error);return null}
  }
  function write(key,data){
    try{
      const value=JSON.stringify(data);
      if(native){
        post('save',{key,value});
        window.orbitFiles[key]=value;
      }else localStorage.setItem(prefix+key,value);
    }catch(error){report(error);return false}
    return true;
  }
  // The host supplies records on demand. Never cache inactive world bodies.
  async function load(id){
    if(native)return post('worldRead',id);
    return {[id]:localStorage.getItem(prefix+id),[id+'-backup']:localStorage.getItem(prefix+id+'-backup')};
  }
  function saveRecord(key,value,previous){
    if(native)return post('worldSave',{key,value,previous});
    if(previous)localStorage.setItem(prefix+key+'-backup',previous);
    localStorage.setItem(prefix+key,value);
    return true;
  }
  async function remove(id){
    if(native)await post('worldSave',{key:id,remove:true});
    for(const key of [id,id+'-backup','view-'+id,'thumb-'+id]){
      if(native)delete window.orbitFiles[key];
      else localStorage.removeItem(prefix+key);
    }
  }
  return {read,write,load,saveRecord,remove};
}
