// Keep the editor at full resolution. Idle wallpaper needs fewer samples
// when the planet is small and the camera is stationary.
export function planetRatio(dpr,wallpaper,eco,radius){
  if(!wallpaper)return dpr;
  return Math.min(dpr,eco?1.6:radius<=210?1.8:2.5);
}

export function frameRate(wallpaper,eco,motion){
  if(!wallpaper)return eco?12:30;
  if(eco)return motion?12:10;
  return motion?30:20;
}
