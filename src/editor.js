import * as T from 'three';
import {moveTo,turnBy,geometryFor,collision} from './world.js';
import {V,paint} from './models.js';

const $=id=>document.getElementById(id);
const aqua=0x6effcd,red=0xff594f,gold=0xffda79;

export function editor(planet,world,camera,canvas,redraw,finish){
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
    for(const id of ['move','copy','remove']){
      $(id).disabled=!selected;
      $(id).hidden=!!draft;
    }
    $('left').disabled=$('right').disabled=!current;
    $('undo').disabled=!planet.history.length;
    $('redo').disabled=!planet.future.length;
    $('restore').disabled=planet.items===planet.starter;
    $('cancel').hidden=!draft;
    const hint=$('hint');
    hint.dataset.tone=draft&&hovering?(problem?'bad':'good'):'';
    const name=current?.asset.name;
    const text=message||(draft?
      name+' · '+(!hovering?'Point at the planet to place':problem||'Click to place')+' · Drag to orbit':
      selected?name+' selected · Drag to orbit':'Select an object or choose Place · Drag to orbit');
    if(hint.textContent!==text)hint.textContent=text;
  }
  function clearMesh(){
    shape?.geometry.dispose();overlay.clear();shape=ghost=null;
  }
  function draw(){
    const item=draft||selected;
    overlay.visible=!!item&&(!draft||hovering);
    if(!item){clearMesh();return}
    if(!shape){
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
    shape.matrix.copy(item.matrix);shape.matrixWorldNeedsUpdate=true;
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
    if(!draft||!last||dragging)return;
    setRay(...last);
    const hit=planet.terrainHit(ray);
    hovering=!!hit;
    if(hit)draft=moveTo(draft,hit);
    validate();
  }
  function hover(x,y){
    if(!draft||dragging)return;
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
  function setEnabled(value){
    enabled=value;dragging=false;
    document.body.classList.toggle('editing',value);
    ui.hidden=!value;select(null);
  }
  function cancel(){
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
  $('move').onclick=()=>begin(selected);
  $('left').onclick=()=>turn(1);
  $('right').onclick=()=>turn(-1);
  $('remove').onclick=()=>change(()=>planet.remove(selected));
  $('undo').onclick=()=>change(()=>planet.undo());
  $('redo').onclick=()=>change(()=>planet.redo());
  $('restore').onclick=()=>change(()=>planet.commit(planet.starter));
  function key(e){
    if(!enabled||e.target===$('add'))return false;
    const k=e.key.toLowerCase();
    const id=(e.metaKey||e.ctrlKey)?
      (k==='z'?(e.shiftKey?'redo':'undo'):k==='y'?'redo':null):
      ({q:'left',r:'right',m:'move',d:'copy',delete:'remove',backspace:'remove',escape:draft?'cancel':'done'})[k];
    if(!id)return false;
    if(!$(id).hidden)$(id).click();
    e.preventDefault();return true;
  }
  return {setEnabled,click,key,hover,cancel,get enabled(){return enabled},
    drag(value){dragging=value;if(value&&draft){last=null;hovering=false;draw();controls();redraw()}},
    leave(){if(draft){last=null;hovering=false;draw();controls();redraw()}},
    update(viewChanged){if(viewChanged){project();showRing()}},
  };
}
