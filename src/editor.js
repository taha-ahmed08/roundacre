import {generate} from './generate.js';
import * as T from 'three';
import {moveTo,turnBy,geometryFor,collision} from './world.js';
import {V,paint} from './models.js';

const $=id=>document.getElementById(id);
const aqua=0x6effcd,red=0xff594f,gold=0xffda79;

export function editor(planet,world,camera,canvas,redraw,finish){
  const dialog=$('confirm-world');
  let held=null,invalid=false;
  const ray=new T.Raycaster();
  const overlay=new T.Group();
  world.add(overlay);
  const tint=new T.MeshBasicMaterial({transparent:true,opacity:.28,depthWrite:false,
    polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
  const ring=new T.Mesh(new T.RingGeometry(.93,1,64),new T.MeshBasicMaterial({
    side:T.DoubleSide,depthTest:false,transparent:true,depthWrite:false}));
  ring.renderOrder=3;
  const preview=paint.clone();
  preview.transparent=true;preview.opacity=.72;
  let enabled=false,selected=null,draft=null,shape=null,ghost=null,last=null;
  let hovering=false,dragging=false,problem='',message='';
  function showRing(){
    if(!selected||draft)return;
    const point=world.localToWorld(selected.point.clone());
    ring.visible=point.dot(camera.position.clone().sub(point))>0;
  }
  const ui=$('workbench');
  const presets=new Map();
  for(const asset of planet.assets){
    if(!presets.has(asset.name)||asset.radius<presets.get(asset.name).radius)presets.set(asset.name,asset);
  }
  for(const [name] of presets)$('add').add(new Option(name,name));

  function controls(){
    const current=draft||selected;
    $('add').hidden=!!draft;
    for(const id of ['copy','remove']){
      $(id).disabled=!selected;
      $(id).hidden=!!draft;
    }
    $('left').disabled=$('right').disabled=!current;
    $('undo').disabled=!planet.history.length;
    $('redo').disabled=!planet.future.length;
    $('world-menu').hidden=!!draft;
    $('cancel').hidden=!draft;
    const hint=$('hint');
    hint.dataset.tone=draft&&hovering?(problem?'bad':'good'):'';
    const name=current?.asset.name;
    const text=held?name+' · '+(problem||'Release to place'):message||(draft?
      name+' · '+(!hovering?'Point at the planet to place':problem||'Click to place')+' · Drag to orbit':
      selected?name+' selected · Drag the object to move':'Drag objects to move · Drag empty space to orbit');
    if(hint.textContent!==text)hint.textContent=text;
  }
  function clearMesh(){
    shape?.geometry.dispose();overlay.clear();shape=ghost=null;
  }
  function draw(){
    const item=draft||selected;
    overlay.visible=!!item&&(!draft||hovering);
    if(!item){clearMesh();return}
    if(held){
      if(!ring.parent)overlay.add(ring);
    }else if(!shape){
      const base=planet.starter[item.asset.index];
      shape=new T.Mesh(geometryFor(planet.source,[base]),tint);
      shape.matrixAutoUpdate=false;
      overlay.add(shape,ring);
      if(draft){
        ghost=new T.Mesh(shape.geometry,preview);
        ghost.matrixAutoUpdate=false;
        overlay.add(ghost);
        if(item.asset.name==='Windmill'){
          const detail=item.asset.node.clone();
          detail.traverse(node=>{if(node.isMesh){node.material=preview;node.castShadow=false}});
          ghost.add(detail);
        }
      }
    }
    const color=!draft?gold:problem?red:aqua;
    ring.material.color.setHex(color);tint.color.setHex(color);
    if(shape){shape.matrix.copy(item.matrix);shape.matrixWorldNeedsUpdate=true;}
    if(ghost){
      ghost.matrix.copy(item.matrix);ghost.matrixWorldNeedsUpdate=true;
      // The ghost and tint share a surface, with the tint drawn last.
      shape.renderOrder=2;
    }
    ring.visible=true;showRing();
    ring.position.copy(item.point).addScaledVector(item.up,.045);
    ring.quaternion.setFromUnitVectors(V(0,0,1),item.up);
    ring.scale.setScalar(Math.max(item.asset.radius,.2)+.095);
  }
  function select(item){
    selected=item;draft=null;message=problem='';hovering=false;last=null;
    document.body.classList.remove('placing');
    clearMesh();controls();draw();redraw();
  }
  function begin(item){
    draft=item;message=problem='';hovering=false;last=null;
    document.body.classList.add('placing');
    clearMesh();controls();draw();redraw();
  }
  function setRay(x,y){
    const bounds=canvas.getBoundingClientRect();
    camera.updateMatrixWorld();world.updateMatrixWorld();
    ray.setFromCamera({x:2*(x-bounds.left)/bounds.width-1,y:1-2*(y-bounds.top)/bounds.height},camera);
  }
  function validate(){
    const conflict=collision(draft,planet.items);
    problem=conflict?'Blocked by '+conflict.asset.name.toLowerCase():'';
    controls();draw();
  }
  function project(){
    if(!draft||!last||dragging||held)return;
    setRay(...last);
    const hit=planet.terrainHit(ray);
    hovering=!!hit;
    if(hit)draft=moveTo(draft,hit);
    validate();
  }
  function hover(x,y){
    if(!draft||dragging||held)return;
    last=[x,y];project();redraw();
  }
  function click(x,y){
    if(!enabled)return;
    if(!draft){
      setRay(x,y);
      select(planet.pick(ray));
      return;
    }
    hover(x,y);
    if(hovering&&!problem&&planet.save(draft))select(draft);
  }
  function turn(direction){
    if(!draft&&!selected)return;
    const item=turnBy(draft||selected,direction*Math.PI/12);
    if(draft){draft=item;validate();redraw()}
    else if(planet.save(item))select(item);
    else {message='Rotation blocked · Try moving this object first';controls()}
  }
  function change(action){
    const id=selected?.id;
    action();
    select(planet.items.find(i=>i.id===id)||null);
  }
  // Only start a transaction once the press has crossed the drag threshold.
  function grab(x,y){
    if(!enabled||draft)return false;
    setRay(x,y);
    const item=planet.pick(ray);
    if(!item)return false;
    const rect=canvas.getBoundingClientRect();
    const anchor=world.localToWorld(item.point.clone()).project(camera);
    held={transaction:planet.grab(item),dx:rect.left+(anchor.x+1)*rect.width/2-x,
      dy:rect.top+(1-anchor.y)*rect.height/2-y};
    selected=item;
    begin(item);
    document.body.classList.add('holding');
    return true;
  }
  function carry(x,y){
    if(!held)return;
    setRay(x+held.dx,y+held.dy);
    const hit=planet.terrainHit(ray);
    invalid=!hit;
    hovering=true;
    if(hit){
      draft=held.transaction.move(hit);
      validate();
    }else{
      problem='Outside planet · Release to revert';controls();draw();
    }
    redraw();
  }
  function drop(commit){
    if(!held)return;
    const result=held.transaction.drop(commit&&!invalid&&!problem);
    held=null;
    document.body.classList.remove('holding');
    select(result);
  }
  function setEnabled(value){
    drop(false);
    if(dialog.open)dialog.close('cancel');
    enabled=value;dragging=false;
    document.body.classList.toggle('editing',value);
    ui.hidden=!value;select(null);
  }
  function cancel(){
    if(dialog.open){dialog.close('cancel');return}
    if(held){drop(false);return}
    if(draft){select(selected);return}
    setEnabled(false);finish();
  }
  $('edit-world').onclick=()=>setEnabled(true);
  $('done').onclick=()=>{setEnabled(false);finish()};
  $('cancel').onclick=cancel;
  $('add').onchange=e=>{
    const asset=presets.get(e.target.value);
    e.target.value='';e.target.blur();
    if(asset)begin(planet.fresh(asset));
  };
  $('copy').onclick=()=>begin(planet.duplicate(selected));

  $('left').onclick=()=>turn(1);
  $('right').onclick=()=>turn(-1);
  $('remove').onclick=()=>change(()=>planet.remove(selected));
  $('undo').onclick=()=>change(()=>planet.undo());
  $('redo').onclick=()=>change(()=>planet.redo());
  $('world-menu').onchange=e=>{
    const action=e.target.value;
    e.target.selectedIndex=0;e.target.blur();
    if(!action)return;
    $('question').textContent=action+'?';
    const blank=action==='Clear World',starter=action==='Restore Starter World';
    $('explain').textContent=(blank?'Remove every object, path and pond to leave a grassy planet.':
      starter?'Replace this layout with the original populated planet.':
      'Replace this layout with a new village, animals and woodland.')+' You can undo this change.';
    dialog.returnValue='cancel';
    dialog.onclose=()=>{
      if(dialog.returnValue!=='yes'||!enabled)return;
      planet.commit(blank?[]:starter?planet.starter:generate(planet),blank);
      select(null);
    };
    dialog.showModal();
  };
  function key(e){
    if(!enabled)return false;
    if(dialog.open||e.target.tagName==='SELECT')return true;
    if(held){if(e.key==='Escape')drop(false);return true}
    const k=e.key.toLowerCase();
    const id=(e.metaKey||e.ctrlKey)?
      (k==='z'?(e.shiftKey?'redo':'undo'):k==='y'?'redo':null):
      ({q:'left',r:'right',d:'copy',delete:'remove',backspace:'remove',escape:draft?'cancel':'done'})[k];
    if(!id)return false;
    if(!$(id).hidden)$(id).click();
    e.preventDefault();return true;
  }
  return {setEnabled,click,key,hover,cancel,grab,carry,drop,get enabled(){return enabled},
    drag(value){dragging=value;if(value&&draft){last=null;hovering=false;draw();controls();redraw()}},
    leave(){if(draft&&!held){last=null;hovering=false;draw();controls();redraw()}},
    update(viewChanged){if(viewChanged){project();showRing()}},
  };
}
