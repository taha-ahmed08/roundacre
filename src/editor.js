import {extend} from './drawing.js';
import {fenceRun,boardwalk} from './fence.js';
import {inventory} from './inventory.js';
import {randomize} from './generate.js';
import * as T from 'three';
import {pose,moveTo,turnBy,geometryFor} from './world.js';
import {V,paint} from './models.js';

const $=id=>document.getElementById(id);
const aqua=0x6effcd,red=0xff594f,gold=0xffda79;

export function editor(planet,world,camera,canvas,redraw,finish,setTop,switchSeason,store,refreshClock){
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
    else if(name){tool=name;document.body.classList.add('placing');controls()}
  },replaceWorld,name=>{select(null);return switchSeason(name)},store);

  const drawing=()=>['Water','Erase water','Fence','Jetty'].includes(tool);
  let rails=null;
  function clearRails(){
    if(rails){world.remove(rails);rails.geometry.dispose();rails=null}
  }
  function controls(){
    $('remove').hidden=!selected;
    $('copy').hidden=!selected||['Fence','Jetty'].includes(selected?.asset.name);
    $('left').hidden=$('right').hidden=!selected||!!selected.asset.line;
    $('context').hidden=(!selected&&!surface)||!!draft;
    $('undo').disabled=!planet.history.length;
    $('redo').disabled=!planet.future.length;
    $('cancel').hidden=!!held||(!tool&&!draft);
    const hint=$('hint');
    const text=message||problem||(tool?tool+(stroke?' · Release to finish · Esc cancels':' · Drag to draw · Esc exits'):
      draft?draft.asset.name+(held?' · Release to place · Esc reverts':' · Click to place · Esc exits'):surface?'Set as Top changes the orbit axis':selected&&!selected.asset.line?'Drag to move · Q / R to rotate':'');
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
    if(drawing())problem=planet.brushIssue(tool,n);
    else if(!erase)problem=planet.pathIssue(n);
    brush.position.copy(hit.point);
    brush.quaternion.setFromUnitVectors(V(0,0,1),hit.normal);
    brush.scale.setScalar(tool==='Jetty'?.46:tool==='Fence'?.24:tool==='Water'?.72:tool==='Erase water'?.94:erase?.68:.41);
    edge.material.color.setHex(problem?red:aqua);
    fill.material.color.setHex(problem?red:tool==='Water'?0x30dafa:erase?0x9dcc53:0xffba62);
    controls();
    return n;
  }
  function paintAt(x,y){
    const n=sample(x,y);
    if(!n)return;
    const list=stroke.points??=[];
    const start=list.at(-1);
    const {added,issue}=extend(planet,tool,list,n);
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
      if(added.length)planet.land.waterBrush(added,tool==='Erase water');
    }else{
      let prev=start;
      for(const p of added){
        if(planet.land.stroke(prev||p,p,tool==='Erase path'))stroke.dirty=true;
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
    if(tool==='Fence'||tool==='Jetty'){
      if(commit&&list.length>1){
        const snap=planet.snapPost(list.at(-1),tool);
        const joined=list.slice();
        const result=extend(planet,tool,joined,snap);
        if(!result.added.length||result.issue||!planet.finishFence(joined,tool))planet.finishFence(list,tool);
      }
    }else if(drawing()){
      if(commit)planet.finishWater(list,tool==='Erase water');
      else planet.land.sculpt(planet.terrain.ponds);
    }else if(commit&&stroke.dirty)planet.finishPath();
    else planet.land.restorePath(planet.terrain.path);
    if(items!==planet.items||before!==planet.terrain)panels.used(tool);
    stroke=null;controls();redraw();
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
      const base=item.asset.line?item:pose(-1,item.asset);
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
  function select(item,ground=null){
    surface=ground;
    panels.close();brush.visible=false;tool=null;repeat=false;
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
    problem=planet.issue(draft);
    controls();draw();
  }
  function project(){
    if(!last||dragging||held||stroke)return;
    if(tool){sample(...last);return}
    if(!draft)return;
    setRay(...last);
    const hit=planet.terrainHit(ray);
    hovering=!!hit;
    if(hit)draft=moveTo(draft,hit);
    validate();
  }
  function hover(x,y){
    if((!draft&&!tool)||dragging||held)return;
    last=[x,y];project();redraw();
  }
  function click(x,y){
    if(!enabled)return;
    if(panels.open){panels.close();return}
    if(tool){
      stroke={};paintAt(x,y);endStroke(true);
      redraw();return;
    }
    if(!draft){
      setRay(x,y);
      const item=planet.pick(ray);
      select(item,item?null:planet.terrainHit(ray)?.point);
      return;
    }
    hover(x,y);
    if(hovering&&!problem&&planet.save(draft)){
      if(repeat){panels.used(draft.asset);begin(planet.duplicate(draft))}
      else select(draft);
    }
  }
  function turn(direction){
    if(!draft&&(!selected||selected.asset.line))return;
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
    panels.close();
    if(tool){
      setRay(x,y);
      if(!planet.terrainHit(ray))return false;
      stroke={};paintAt(x,y);return true;
    }
    setRay(x,y);
    const item=planet.pick(ray);
    if(!item||item.asset.line)return false;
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
    if(stroke){paintAt(x,y);return}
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
    if(stroke){endStroke(commit);return}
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
    queueMicrotask(refreshClock);
  }
  function cancel(){
    if(dialog.open){dialog.close('cancel');return}
    if(panels.open){panels.close();return}
    if(held||stroke){drop(false);return}
    if(draft||tool){select(selected);return}
    setEnabled(false);finish();
  }
  $('edit-world').onclick=()=>setEnabled(true);
  $('done').onclick=()=>{setEnabled(false);finish()};
  $('cancel').onclick=cancel;
  $('top').onclick=()=>{setTop(selected?.point||surface);select(null)};
  $('copy').onclick=()=>begin(planet.duplicate(selected));

  $('left').onclick=()=>turn(1);
  $('right').onclick=()=>turn(-1);
  $('remove').onclick=()=>change(()=>planet.remove(selected));
  $('undo').onclick=()=>change(()=>planet.undo());
  $('redo').onclick=()=>change(()=>planet.redo());
  function replaceWorld(action){
    $('question').textContent=action+'?';
    const blank=action==='Clear World';
    $('explain').textContent=(blank?'Remove every object, path and pond from this season.':
      'Replace this season with a new landscape, homes and wildlife.')+' You can undo this change.';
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
