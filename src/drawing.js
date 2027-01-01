// Validate along the swept arc, including between widely spaced pointer events.
// Never advance a connected tool's anchor past the first blocked sample.
export function extend(planet,tool,list,n,width=1){
  const first=list.length,start=list.at(-1),structure=['Jetty','Fence'].includes(tool);
  if(!start&&structure)n=planet.snapPost(n,tool);
  const steps=start?Math.ceil(start.distanceTo(n)*58):1;
  let issue='';
  for(let i=1;i<=steps;i++){
    const p=start?start.clone().lerp(n,i/steps).normalize():n;
    if(start&&p.distanceTo(list.at(-1))<(structure?.005:.009))continue;
    issue=planet.brushIssue(tool,p,width);
    if(issue)break;
    list.push(p);
    if(tool==='Fence'&&planet.fenceOverlap(list)){
      list.pop();issue='Overlapping fence';break;
    }
  }
  return {added:list.slice(first),issue};
}
