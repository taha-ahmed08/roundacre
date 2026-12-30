import {random} from './models.js';

export const effects={shooting:'Shooting stars',twinkle:'Star twinkling',planets:'Drifting planets',nebula:'Nebula clouds'};

// Reuse the environment clock. Small overlays leave the seeded star canvas intact.
export function spaceLayer(layer,p,stars,start){
  layer.replaceChildren();
  if(p.background!=='Space')return null;
  const rand=random(872),updates=[];
  function add(kind,x,y){
    const el=document.createElement('i');
    el.className=kind;
    el.style.left=x;el.style.top=y;layer.append(el);
    return el;
  }
  if(p.nebula){
    for(const [x,y,angle] of [[-8,12,-25],[64,57,23]]){
      const cloud=add('nebula',x+'%',y+'%');
      updates.push(t=>{cloud.style.transform='translateX('+Math.sin(t*.014+angle)*3+'vw) rotate('+angle+'deg)'});
    }
  }
  if(p.planets){
    for(const [x,y,size] of [[13,66,34],[81,16,21]]){
      const planet=add('satellite',x+'%',y+'%');
      planet.style.width=size+'px';
      if(size>30)planet.classList.add('ringed');
      updates.push(t=>{planet.style.transform='translate('+Math.sin(t*.012+x)*5+'vw,'+Math.cos(t*.017+y)*3+'vh)'});
    }
  }
  const intensity=Math.min(1,p.brightness/100);
  if(p.twinkle&&intensity){
    for(const [x,y] of stars.slice(0,24)){
      const star=add('glint',x+'px',y+'px'),phase=rand(0,6.28),rate=rand(.42,1.12);
      // Avoid invalidating styles when the displayed alpha is unchanged.
      let previous=-1;
      updates.push(t=>{
        const alpha=Math.round(255*intensity*.62*(.5+.5*Math.sin(t*rate+phase))**4);
        if(alpha!==previous)star.style.opacity=(previous=alpha)/255;
      });
    }
  }
  if(p.shooting&&p.density&&intensity){
    const streak=add('meteor','0','0');
    let next=start+rand(12,26),angle=0;
    updates.push(t=>{
      if(t<next)return;
      const u=(t-next)/1.35;
      if(u>=1){streak.style.opacity=0;angle=0;next=t+rand(38,94);return}
      if(!angle){
        angle=rand(14,32);
        streak.style.left=rand(3,69)+'%';streak.style.top=rand(4,46)+'%';
      }
      streak.style.opacity=.58*intensity*Math.sin(Math.PI*u)**2;
      streak.style.transform='rotate('+angle+'deg) translateX('+u*21+'vw)';
    });
  }
  if(!updates.length)return null;
  let last=-Infinity;
  return (time,eco)=>{
    if(time-last<(eco?.12:.05))return;
    last=time;
    for(const update of updates)update(time);
  };
}
