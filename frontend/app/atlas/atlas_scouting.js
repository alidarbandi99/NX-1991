import { scoutingBands, evidenceQuality, ATLAS_QUALITY_POLICY } from "./land_raster.js";

// Relative screening for field visits, not irrigation thresholds. Use whole
// field pixels in the denominator, including cloudy and rejected samples.
function sectors(grid,mask) {
  const groups=[[],[],[],[]];
  for(let i=0;i<mask.length;i++){
    if(!mask[i])continue;
    const east=(i%grid.width+.5)>=grid.width/2;
    const south=(Math.floor(i/grid.width)+.5)>=grid.height/2;
    groups[Number(east)+2*Number(south)].push(i);
  }
  return groups;
}

function spread(group,stats){
  const values=[];
  for(const i of group) if(Number.isFinite(stats.pixels[i]))values.push(stats.pixels[i]);
  const count=values.length;
  if(evidenceQuality({count,field_count:group.length,valid_percent:100*count/group.length})!=="adequate")return null;
  values.sort((a,b)=>a-b);
  return [values[Math.floor((count-1)*.25)],values[Math.ceil((count-1)*.75)]];
}

function relative(group,other,stats){
  if(stats.quality!=="adequate")return null;
  const here=spread(group,stats),there=spread(other,stats);
  if(!here||!there)return null;
  if(here[1]<there[0])return -1;
  if(here[0]>there[1])return 1;
  return 0;
}

function surfaceWater(group,{indices,scl}){
  const {ndwi,mndwi}=indices;
  if(ndwi.quality!=="adequate"||mndwi.quality!=="adequate")return false;
  let common=0,water=0;
  for(const i of group){
    if(!Number.isFinite(ndwi.pixels[i])||!Number.isFinite(mndwi.pixels[i]))continue;
    common++;
    if(scl[i]===6 && ndwi.pixels[i]>0 && mndwi.pixels[i]>0)water++;
  }
  return evidenceQuality({count:common,field_count:group.length,valid_percent:100*common/group.length})==="adequate" &&
    water>=ATLAS_QUALITY_POLICY.minPixels;
}

function compare(group,other,bands){
  const move={};
  for(const [key,stats] of Object.entries(bands.indices)){
    if(stats.scope==="vegetation")move[key]=relative(group,other,stats);
  }
  const flags=[];
  if(surfaceWater(group,bands))flags.push("pond");
  // MSI and NDMI share bands. Check direction consistency, never count as independent proof.
  // A simultaneous shift in cover can explain a moisture ratio change.
  // Do not infer water status where the canopy signal is also changing.
  const comparableCover=["ndvi","savi","msavi2","evi2"].every(key=>move[key]===0);
  if(comparableCover && move.ndmi===-1 && move.msi===1)flags.push("dry");
  if(comparableCover && move.ndmi===1 && move.msi===-1)flags.push("moist");
  if(move.ndvi===-1 && [move.savi,move.msavi2,move.evi2].every(v=>v===-1))flags.push("thin");
  if(move.ndre===-1 && move.cire===-1 && move.gndvi===-1)flags.push("pale");
  const complete=Object.values(move).every(v=>v!==null) && (flags.length>0 || Object.values(move).every(v=>v===0));
  return {flags,complete};
}

const cache=new WeakMap();
export function fieldWalk(data,use){
  if(use==="greenhouse")return {state:"roof",zones:[]};
  if(!["open","orchard"].includes(use) || !data?.footprint || data.kind!=="raster")return {state:"limited",zones:[]};
  if(cache.has(data))return cache.get(data);
  const bands=scoutingBands(data);
  const groups=sectors(data.grid,bands.mask);
  const zones=groups.map((group,i)=>{
    const other=groups.filter((g,k)=>k!==i).flat();
    return compare(group,other,bands);
  });
  const covered=zones.filter((z,i)=>groups[i].length);
  const complete=covered.length>=2 && covered.every(z=>z.complete);
  const any=zones.some(z=>z.flags.length);
  const state=any?"visit":complete?"even":"limited";
  const result={zones,state,partial:any&&!complete};
  cache.set(data,result);
  return result;
}
