import {Quaternion} from 'three';
import {V} from './models.js';

export class Orbit {
  target=new Quaternion();
  top=V(0,1);
  mode='Orbit';
  setTop(n){
    this.top.copy(n).normalize();
    this.target.premultiply(new Quaternion().setFromUnitVectors(this.top.clone().applyQuaternion(this.target),V(0,1))).normalize();
    this.mode='Orbit';
  }
  advance(view,seconds,speed){
    const yaw=new Quaternion().setFromAxisAngle(this.top,seconds*speed*Math.PI/180);
    this.target.multiply(yaw).normalize();
    view.multiply(yaw).normalize();
  }
  rotate(dx,dy){
    const q=this.target,turn=new Quaternion();
    if(this.mode==='Orbit'){
      // Local yaw keeps the chosen pole fixed. Screen-space pitch has no pole clamp.
      q.multiply(turn.setFromAxisAngle(this.top,dx));
      q.premultiply(turn.setFromAxisAngle(V(1),dy));
    }else{
      const axis={X:V(1),Y:V(0,1),Z:V(0,0,1)}[this.mode];
      if(axis)q.premultiply(turn.setFromAxisAngle(axis,this.mode==='X'?dy:dx));
      else if(dx||dy)q.premultiply(turn.setFromAxisAngle(V(dy,dx).normalize(),Math.hypot(dx,dy)));
    }
    q.normalize();
  }
}
