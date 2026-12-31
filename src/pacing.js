export const modes=['Automatic','High Quality','Balanced','Battery Saver'];
const high={fps:30,ratio:Infinity,shadow:2048};
const balanced={fps:30,ratio:1.6,shadow:1536};
const quietBalanced={...balanced,fps:20};
const saver={fps:10,ratio:1.25,shadow:1024};
const battery={fps:15,ratio:1.6,shadow:1536};
const adaptive={fps:20,ratio:1.8,shadow:2048};
const large={...adaptive,ratio:Infinity};
const moving={...adaptive,fps:30};

// Manual choices override system hints only in wallpaper mode.
export function budget(mode,eco,onBattery,thermal,radius,motion){
  if(mode==='High Quality')return high;
  if(mode==='Balanced')return !motion&&radius<=210?quietBalanced:balanced;
  if(mode==='Battery Saver'||eco||thermal>=2)return saver;
  if(onBattery||thermal===1)return battery;
  if(radius>210)return motion?high:large;
  return motion?moving:adaptive;
}
