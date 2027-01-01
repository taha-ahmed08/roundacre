import {customize,limits} from './appearance.js';
import {landscapeTools} from './landscape.js';
import {extend} from './drawing.js';
import {fenceRun,boardwalk} from './fence.js';
import {inventory} from './inventory.js';
import {randomize} from './generate.js';
import * as T from 'three';
import {pose,moveTo,turnBy,geometryFor} from './world.js';
import {V,paint} from './models.js';

const $=id=>document.getElementById(id);
const aqua=0x6effcd,red=0xff594f,gold=0xffda79;

export function editor(planet,world,camera,canvas,redraw,finish,setTop,switchSeason,store,refreshClock,galleryUI){
  const dialog=$('confirm-world');
  let held=null,invalid=false,selection=[],pendingGroup=null;
  const widths={'Draw path':1,'Erase path':1,Water:1,'Erase water':1};
  const landscaping=()=>landscapeTools.includes(tool);
  const size=()=>+$('land-size').value;
  const width=()=>widths[tool]??1;
  const percent=x=>Math.round(x*100)+'%';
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
  let surface=null;
  let enabled=false,selected=null,draft=null,shape=null,ghost=null,last=null;
  let hovering=false,dragging=false,problem='',message='';
  function showRing(){
    if(!selected||draft)return;
    const point=world.localToWorld(selected.point.clone());
    ring.visible=point.dot(camera.position.clone().sub(point))>0;
  }
  const ui=$('workbench');
  let tool=null,stroke=null,repeat=false;
  const brush=new T.Group();
  const edge=new T.Mesh(new T.RingGeometry(.93,1,56),ring.material.clone());
  const fill=new T.Mesh(new T.CircleGeometry(.94,56),ring.material.clone());
  fill.material.opacity=.44;brush.add(edge,fill);world.add(brush);brush.visible=false;
  const panels=inventory(planet,(name,asset)=>{
    select(null);
    if(asset){repeat=true;begin(planet.fresh(asset))}
    else if(name){tool=name;properties();document.body.classList.add('placing');controls()}
  },replaceWorld,name=>{select(null);return switchSeason(name)},store,galleryUI);

  const drawing=()=>['Water','Erase water','Fence','Jetty'].includes(tool);
  let rails=null;
  function clearRails(){
    if(rails){world.remove(rails);rails.geometry.dispose();rails=null}
  }
  function properties(){
    const a=selection.length===1&&!draft&&selected?.asset;
    const panel=$('properties'),slider=$('object-scale');
    panel.hidden=!a||limits(a)[0]===1;
    if(!panel.hidden){
      const [min,max]=limits(a);
      slider.min=min;slider.max=max;slider.value=a.scale||1;
      $('scale-value').value=percent(+slider.value);
      for(const key of ['roof','walls']){
        const input=$(key),region=a.regions?.[key];
        input.parentElement.hidden=!region;
        if(region)input.value=a.appearance?.[key]||region.color;
      }
      $('reset-look').disabled=!a.appearance;
    }
    $('land-brush').hidden=!landscaping();
    $('brush-width').hidden=!Object.hasOwn(widths,tool);
    $('width-factor').value=width();$('width-value').value=percent(width());
  }
  function applyLook(values){
    if(!selected||draft||selection.length!==1)return;
    const a=customize(selected.asset,values);
    const item=pose(selected.id,a,selected.point,selected.orientation);
    if(a.radius===selected.asset.radius){
      planet.commit(planet.items.map(i=>i===selected?item:i));
    }else if(!planet.save(item)){
      message=planet.issue(item);properties();controls();return;
    }
    select(item);
  }
  $('object-scale').oninput=e=>$('scale-value').value=percent(+e.target.value);
  $('object-scale').onchange=e=>applyLook({...selected.asset.appearance,scale:+e.target.value});
  for(const key of ['roof','walls'])$(key).onchange=e=>applyLook({...selected.asset.appearance,[key]:e.target.value});
  $('reset-look').onclick=()=>applyLook({});
  $('land-size').oninput=()=>{project();redraw()};
  $('width-factor').oninput=e=>{
    widths[tool]=+e.target.value;$('width-value').value=percent(width());project();redraw();
  };
  function controls(){
    $('remove').hidden=!selected;
    $('copy').hidden=!selected||selection.length===1&&['Fence','Jetty'].includes(selected.asset.name);
    $('left').hidden=$('right').hidden=!selected||selection.length===1&&!!selected.asset.line;
    $('context').hidden=(!selected&&!surface)||!!draft;
    $('undo').disabled=!planet.history.length;
    $('redo').disabled=!planet.future.length;
    $('cancel').hidden=!!held||(!tool&&!draft);
    const hint=$('hint');
    const text=message||problem||(tool==='Waterfall'?'Click a high bank to add or remove a waterfall':tool?tool+(stroke?' · Release to finish · Esc cancels':' · Drag to draw · Esc exits'):
      draft?draft.asset.name+(held?' · Release to place · Esc reverts':' · Click to place · Esc exits'):surface?'Set as Top changes the orbit axis':selection.length>1?selection.length+' selected · Drag to move · Q / R to rotate':selected?'Shift-click to group · Drag to move':'');
    hint.hidden=!text;
    hint.dataset.tone=problem?'bad':hovering?'good':'';
    if($('feedback').textContent!==text)$('feedback').textContent=text;
  }
  function sample(x,y){
    setRay(x,y);
    const hit=planet.terrainHit(ray);
    brush.visible=!!hit;
    hovering=!!hit;problem='';
    if(!hit){controls();return null}
    const n=hit.point.clone().normalize();
    const erase=tool==='Erase path';
    if(landscaping()||tool==='Waterfall')problem='';
    else if(drawing())problem=planet.brushIssue(tool,n,width());
    else if(!erase)problem=planet.pathIssue(n,width());
    brush.position.copy(hit.point);
    brush.quaternion.setFromUnitVectors(V(0,0,1),hit.normal);
    brush.scale.setScalar(landscaping()?size():width()*(tool==='Jetty'?.46:tool==='Fence'?.24:tool==='Water'?.72:tool==='Erase water'?.94:erase?.68:.41));
    edge.material.color.setHex(problem?red:aqua);
    fill.material.color.setHex(problem?red:tool==='Water'?0x30dafa:erase?0x9dcc53:0xffba62);
    controls();
    return n;
  }
  function paintAt(x,y){
    const n=sample(x,y);
    if(!n)return;
    if(landscaping()){
      const job=stroke.land??=planet.land.beginLandscape(planet.terrain,tool,size(),+$('land-strength').value/100);
      planet.land.previewLandscape(job,job.add(n));
      message='';redraw();return;
    }
    if(tool==='Waterfall'){stroke.anchor=n;return}
    const list=stroke.points??=[];
    const start=list.at(-1);
    const {added,issue}=extend(planet,tool,list,n,width());
    problem=issue;message='';
    if(issue)edge.material.color.setHex(red);
    if(tool==='Fence'||tool==='Jetty'){
      clearRails();
      const run=(tool==='Fence'?fenceRun:boardwalk)(planet,list);
      if(run){
        rails=new T.Mesh(run.source,paint);world.add(rails);
        if(run.closed)message='Closed enclosure';
      }
    }else if(drawing()){
      if(added.length)planet.land.waterBrush(added,tool==='Erase water',width());
    }else{
      let prev=start;
      for(const p of added){
        if(planet.land.stroke(prev||p,p,tool==='Erase path',width()))stroke.dirty=true;
        prev=p;
      }
    }
    controls();redraw();
  }
  function endStroke(commit){
    if(!stroke)return;
    const before=planet.terrain,items=planet.items;
    const list=stroke.points||[];
    clearRails();message='';
    if(landscaping()){
      if(stroke.land)message=planet.finishLandscape(stroke.land,commit);
    }else if(tool==='Waterfall'){
      if(commit&&stroke.anchor)message=planet.toggleFall(stroke.anchor);
    }else if(tool==='Fence'||tool==='Jetty'){
      if(commit&&list.length>1){
        const snap=planet.snapPost(list.at(-1),tool);
        const joined=list.slice();
        const result=extend(planet,tool,joined,snap);
        if(!result.added.length||result.issue||!planet.finishFence(joined,tool))planet.finishFence(list,tool);
      }
    }else if(drawing()){
      if(commit)planet.finishWater(list,tool==='Erase water',width());
      else planet.land.sculpt(planet.terrain.ponds);
    }else if(commit&&stroke.dirty)planet.finishPath();
    else planet.land.restorePath(planet.terrain.path);
    if(items!==planet.items||before!==planet.terrain)panels.used(tool);
    stroke=null;controls();redraw();
  }
  function clearMesh(){
    shape?.geometry.dispose();overlay.clear();shape=ghost=null;
  }
  function drawGroup(group){
    clearMesh();
    shape=new T.Mesh(geometryFor(planet.source,group),tint);
    tint.color.setHex(!draft?gold:problem?red:aqua);
    shape.renderOrder=2;overlay.add(shape);
    if(draft){
      ghost=new T.Mesh(shape.geometry,held?paint:preview);
      overlay.add(ghost);
      for(const item of group)if(item.asset.node){
        const node=item.asset.node.clone();node.applyMatrix4(item.matrix);ghost.add(node);
      }
    }
  }
  function draw(){
    const item=draft||selected;
    overlay.visible=!!item&&(!draft||hovering);
    if(!item){clearMesh();return}
    if(pendingGroup||!draft&&selection.length>1){drawGroup(pendingGroup||selection);return}
    if(held){
      if(!ring.parent)overlay.add(ring);
    }else if(!shape){
      const base={asset:item.asset,matrix:new T.Matrix4(),orientation:new T.Quaternion()};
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
  function select(item,ground=null,group=item?[item]:[]){
    selection=group;pendingGroup=null;
    surface=ground;
    panels.close();brush.visible=false;tool=null;repeat=false;
    selected=item;draft=null;message=problem='';hovering=false;last=null;
    document.body.classList.remove('placing');
    clearMesh();properties();controls();draw();redraw();
  }
  function begin(item){
    draft=item;message=problem='';hovering=false;last=null;
    document.body.classList.add('placing');
    clearMesh();properties();controls();draw();redraw();
  }
  function setRay(x,y){
    const bounds=canvas.getBoundingClientRect();
    camera.updateMatrixWorld();world.updateMatrixWorld();
    ray.setFromCamera({x:2*(x-bounds.left)/bounds.width-1,y:1-2*(y-bounds.top)/bounds.height},camera);
  }
  function validate(){
    problem=pendingGroup?planet.groupIssue(pendingGroup):planet.issue(draft);
    controls();draw();
  }
  function transformDraft(q){
    pendingGroup=planet.transformGroup(pendingGroup,q);
    draft=pendingGroup[0];
  }
  function toHit(hit){
    return new T.Quaternion().setFromUnitVectors(draft.point.clone().normalize(),hit.point.clone().normalize());
  }
  function project(){
    if(!last||dragging||held||stroke)return;
    if(tool){sample(...last);return}
    if(!draft)return;
    setRay(...last);
    const hit=planet.terrainHit(ray);
    hovering=!!hit;
    if(hit){
      if(pendingGroup)transformDraft(toHit(hit));
      else draft=moveTo(draft,hit);
    }
    validate();
  }
  function hover(x,y){
    if((!draft&&!tool)||dragging||held)return;
    last=[x,y];project();redraw();
  }
  function click(x,y,shift=false){
    if(!enabled)return;
    if(panels.open){panels.close();return}
    if(tool){
      stroke={};paintAt(x,y);endStroke(true);
      redraw();return;
    }
    if(!draft){
      setRay(x,y);
      const item=planet.pick(ray);
      if(shift&&item){
        const group=selection.includes(item)?selection.filter(i=>i!==item):[item,...selection];
        select(group[0]||null,null,group);
      }else select(item,item?null:planet.terrainHit(ray)?.point);
      return;
    }
    hover(x,y);
    if(pendingGroup){
      if(hovering&&!problem&&planet.saveGroup(pendingGroup))select(draft,null,pendingGroup);
      return;
    }
    if(hovering&&!problem&&planet.save(draft)){
      if(repeat){panels.used(draft.asset);begin(planet.duplicate(draft))}
      else select(draft);
    }
  }
  function turn(direction){
    if(pendingGroup||!draft&&selection.length>1){
      const group=pendingGroup||selection;
      const pivot=group.reduce((sum,i)=>sum.add(i.point),V());
      if(pivot.lengthSq()<1e-8)pivot.copy(group[0].point);
      const q=new T.Quaternion().setFromAxisAngle(pivot.normalize(),direction*Math.PI/12);
      if(pendingGroup){transformDraft(q);validate();redraw();return}
      const next=planet.transformGroup(group,q);
      if(planet.saveGroup(next))select(next[0],null,next);
      else {message=planet.groupIssue(next);controls()}
      return;
    }
    if(!draft&&(!selected||selected.asset.line))return;
    const item=turnBy(draft||selected,direction*Math.PI/12);
    if(draft){draft=item;validate();redraw()}
    else if(planet.save(item))select(item);
    else {message='Rotation blocked · Try moving this object first';controls()}
  }
  function change(action){
    const ids=new Set(selection.map(i=>i.id));
    action();
    const group=planet.items.filter(i=>ids.has(i.id));
    select(group[0]||null,null,group);
  }
  // Only start a transaction once the press has crossed the drag threshold.
  function grab(x,y){
    if(!enabled||draft)return false;
    panels.close();
    if(tool){
      setRay(x,y);
      if(!planet.terrainHit(ray))return false;
      stroke={};paintAt(x,y);return true;
    }
    setRay(x,y);
    const item=planet.pick(ray);
    const multi=selection.length>1&&selection.includes(item);
    if(!item||item.asset.line&&!multi)return false;
    const rect=canvas.getBoundingClientRect();
    const anchor=world.localToWorld(item.point.clone()).project(camera);
    if(multi){
      pendingGroup=[item,...selection.filter(i=>i!==item)];
      planet.hideGroup(pendingGroup);
    }else selection=[item];
    held={transaction:multi?null:planet.grab(item),dx:rect.left+(anchor.x+1)*rect.width/2-x,
      dy:rect.top+(1-anchor.y)*rect.height/2-y};
    selected=item;
    begin(item);
    document.body.classList.add('holding');
    return true;
  }
  function carry(x,y){
    if(stroke){paintAt(x,y);return}
    if(!held)return;
    setRay(x+held.dx,y+held.dy);
    const hit=planet.terrainHit(ray);
    invalid=!hit;
    hovering=true;
    if(hit){
      if(pendingGroup)transformDraft(toHit(hit));
      else draft=held.transaction.move(hit);
      validate();
    }else{
      problem='Outside planet · Release to revert';controls();draw();
    }
    redraw();
  }
  function drop(commit){
    if(stroke){endStroke(commit);return}
    if(!held)return;
    const valid=commit&&!invalid&&!problem;
    let result;
    if(pendingGroup){
      if(valid&&planet.saveGroup(pendingGroup))selection=pendingGroup;
      else planet.apply(...planet.snapshot());
      result=selection[0];
    }else result=held.transaction.drop(valid);
    held=null;
    document.body.classList.remove('holding');
    select(result,null,pendingGroup?selection:[result]);
  }
  function setEnabled(value){
    drop(false);
    if($('gallery-dialog').open)$('gallery-dialog').close('cancel');
    if(dialog.open)dialog.close('cancel');
    enabled=value;dragging=false;
    document.body.classList.toggle('editing',value);
    ui.hidden=!value;select(null);
    queueMicrotask(refreshClock);
  }
  function cancel(){
    if($('gallery-dialog').open){$('gallery-dialog').close('cancel');return}
    if(dialog.open){dialog.close('cancel');return}
    if(panels.open){panels.close();return}
    if(held||stroke){drop(false);return}
    if(draft||tool){select(selected,null,selection);return}
    setEnabled(false);finish();
  }
  $('edit-world').onclick=()=>setEnabled(true);
  $('done').onclick=()=>{setEnabled(false);finish()};
  $('cancel').onclick=cancel;
  $('top').onclick=()=>{setTop(selected?.point||surface);select(null)};
  $('copy').onclick=()=>{
    if(selection.length>1){
      pendingGroup=selection.map(i=>({...i,id:planet.next++}));
      begin(pendingGroup[0]);
    }else begin(planet.duplicate(selected));
  };

  $('left').onclick=()=>turn(1);
  $('right').onclick=()=>turn(-1);
  $('remove').onclick=()=>change(()=>{
    const ids=new Set(selection.map(i=>i.id));
    planet.commit(planet.items.filter(i=>!ids.has(i.id)));
  });
  $('undo').onclick=()=>change(()=>planet.undo());
  $('redo').onclick=()=>change(()=>planet.redo());
  function replaceWorld(action){
    $('question').textContent=action+'?';
    const blank=action==='Clear World';
    $('explain').textContent=(blank?'Remove every object, path and pond from this world.':
      'Replace this world with a new landscape, homes and wildlife.')+' You can undo this change.';
    dialog.returnValue='cancel';
    dialog.onclose=()=>{
      if(dialog.returnValue!=='yes'||!enabled)return;
      if(blank)planet.commit([],true);
      else randomize(planet,undefined,store);
      select(null);
    };
    dialog.showModal();
  };
  function key(e){
    if(!enabled)return false;
    if(e.target.closest?.('#properties,#brush-width,#land-brush')&&e.key.startsWith('Arrow'))return true;
    if(dialog.open||e.target.tagName==='SELECT'||e.target.id==='search-assets'&&e.key!=='Escape')return true;
    if(e.key==='Escape'){cancel();e.preventDefault();return true}
    if(held||stroke)return true;
    const k=e.key.toLowerCase();
    const id=(e.metaKey||e.ctrlKey)?
      (k==='z'?(e.shiftKey?'redo':'undo'):k==='y'?'redo':null):
      ({q:'left',r:'right',d:'copy',delete:'remove',backspace:'remove',})[k];
    if(!id)return false;
    if(id==='left'||id==='right')turn(id==='left'?1:-1);
    else if($(id).hidden)return true;
    else if(id==='undo'||id==='redo'||(selected&&!draft))$(id).click();
    e.preventDefault();return true;
  }
  return {clear:()=>select(null),setEnabled,click,key,hover,cancel,grab,carry,drop,get enabled(){return enabled},
    drag(value){dragging=value;if(value&&(draft||tool)){brush.visible=false;last=null;hovering=false;draw();controls();redraw()}},
    leave(){if((draft||tool)&&!held){brush.visible=false;last=null;hovering=false;draw();controls();redraw()}},
    update(viewChanged){if(viewChanged){project();showRing()}},
  };
}
