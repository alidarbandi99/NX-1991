import { loadAtlasVendors } from "./land_raster.js";
import { fetchExternal } from "../../runtime/external.js";
// Display-only terrain adapter. Actual Mapzen/AWS Terrarium height data and
// the native Sentinel-2 true-colour image; never used for nutrient or index calculations.
const HOST="https://elevation-tiles-prod.s3.amazonaws.com/terrarium";
const LEVEL=13, TILE=256, MAX_TILES=16;
const invalid=()=>new Error("invalidProvider");
export function terrariumHeight(r,g,b){
  if(![r,g,b].every(v=>Number.isInteger(v)&&v>=0&&v<=255))throw invalid();
  return r*256+g+b/256-32768;
}
export function terrainTileAt(lon,lat,zoom=LEVEL){
  if(!Number.isFinite(lon)||!Number.isFinite(lat)||lon< -180||lon>180||Math.abs(lat)>85||
    !Number.isInteger(zoom)||zoom<0||zoom>15)throw invalid();
  const scale=2**zoom*TILE;
  const x=Math.min(scale-1,Math.max(0,Math.floor((lon+180)/360*scale)));
  const y=Math.min(scale-1,Math.max(0,Math.floor((1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)/2*scale)));
  const tx=Math.floor(x/TILE),ty=Math.floor(y/TILE);
  return {url:HOST+"/"+zoom+"/"+tx+"/"+ty+".png",x:x%TILE,y:y%TILE};
}
function utm(grid){
  if(!Number.isInteger(grid?.epsg)||!(grid.epsg>=32601&&grid.epsg<=32660||grid.epsg>=32701&&grid.epsg<=32760))throw invalid();
  if(!Number.isFinite(grid.west)||!Number.isFinite(grid.north)||
    !Number.isInteger(grid.width)||!Number.isInteger(grid.height)||grid.width<1||grid.height<1||grid.width*grid.height>400000)throw invalid();
  return "+proj=utm +zone="+(grid.epsg%100)+(grid.epsg>=32700?" +south":"")+" +datum=WGS84 +units=m +no_defs";
}
export function terrainMeshLocations(grid,project){
  const crs=utm(grid);
  const width=grid.width*10,height=grid.height*10;
  const nx=Math.max(2,Math.min(24,Math.ceil(width/30)));
  const ny=Math.max(2,Math.min(24,Math.ceil(height/30)));
  const points=[];
  for(let row=0;row<=ny;row++)for(let col=0;col<=nx;col++){
    const u=col/nx,v=row/ny;
    const [lon,lat]=project(crs,"EPSG:4326",[grid.west+u*width,grid.north-v*height]);
    points.push({u,v,x:(u-.5)*width,y:(.5-v)*height,tile:terrainTileAt(lon,lat)});
  }
  return {nx,ny,points,width,height};
}
async function terrainPixels(url,signal){
  const response=await fetchExternal(url,{signal});
  if(!response.ok||!response.headers.get("content-type")?.toLowerCase().includes("image/png"))throw new Error("providerUnavailable");
  const bytes=new Uint8Array(await response.arrayBuffer());
  if(bytes.length<24||bytes.length>1000000||![137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v))throw invalid();
  const bitmap=await globalThis.createImageBitmap(new Blob([bytes],{type:"image/png"}),{colorSpaceConversion:"none",premultiplyAlpha:"none"});
  try{
    if(bitmap.width!==TILE||bitmap.height!==TILE)throw invalid();
    const canvas=document.createElement("canvas");canvas.width=TILE;canvas.height=TILE;
    const ctx=canvas.getContext("2d",{willReadFrequently:true});
    ctx.drawImage(bitmap,0,0);
    return ctx.getImageData(0,0,TILE,TILE).data;
  }finally{bitmap.close();}
}
export async function downloadTerrainMesh(grid){
  await loadAtlasVendors(["proj4"]);
  if(typeof globalThis.proj4!=="function"||typeof globalThis.createImageBitmap!=="function")throw invalid();
  const mesh=terrainMeshLocations(grid,globalThis.proj4);
  const urls=[...new Set(mesh.points.map(p=>p.tile.url))];
  if(urls.length>MAX_TILES)throw invalid();
  const signal=globalThis.AbortSignal.timeout(45000);
  const entries=await Promise.all(urls.map(async url=>[url,await terrainPixels(url,signal)]));
  const images=new Map(entries);
  const points=mesh.points.map(p=>{
    const pixels=images.get(p.tile.url),offset=(p.tile.y*TILE+p.tile.x)*4;
    if(pixels[offset+3]!==255)throw invalid();
    const z=terrariumHeight(pixels[offset],pixels[offset+1],pixels[offset+2]);
    if(z< -12000||z>10000)throw invalid();
    return {u:p.u,v:p.v,x:p.x,y:p.y,z};
  });
  const min=Math.min(...points.map(p=>p.z)),max=Math.max(...points.map(p=>p.z));
  return {...mesh,points,min,max,source:"https://registry.opendata.aws/terrain-tiles/",tile_zoom:LEVEL,tile_count:urls.length};
}
// Orthographic oblique view of the measured elevation mesh, at 1x vertical scale.
// No invented terrain heights, extrapolated plant heights or health colours.
export function projectTerrain(mesh,yaw,pitch,width,height){
  if(![yaw,pitch,width,height].every(Number.isFinite)||width<=0||height<=0||pitch<0||pitch>75)throw invalid();
  const a=yaw*Math.PI/180,b=pitch*Math.PI/180,ca=Math.cos(a),sa=Math.sin(a),cb=Math.cos(b),sb=Math.sin(b);
  const points=mesh.points.map(p=>{
    const x=ca*p.x-sa*p.y,y=sa*p.x+ca*p.y,z=p.z-mesh.min;
    return {...p,sx:x,sy:cb*y+sb*z,depth:-sb*y+cb*z};
  });
  const xmin=Math.min(...points.map(p=>p.sx)),xmax=Math.max(...points.map(p=>p.sx));
  const ymin=Math.min(...points.map(p=>p.sy)),ymax=Math.max(...points.map(p=>p.sy));
  const scale=Math.min(width*.92/Math.max(1,xmax-xmin),height*.88/Math.max(1,ymax-ymin));
  return points.map(p=>({...p,sx:width/2+(p.sx-(xmin+xmax)/2)*scale,sy:height/2-(p.sy-(ymin+ymax)/2)*scale}));
}
function meshFaces(mesh,points){
  const faces=[],stride=mesh.nx+1;
  for(let row=0;row<mesh.ny;row++)for(let col=0;col<mesh.nx;col++){
    const i=row*stride+col;
    for(const ids of [[i,i+1,i+stride],[i+1,i+stride+1,i+stride]]){
      const p=ids.map(id=>points[id]);
      faces.push({p,depth:p.reduce((sum,v)=>sum+v.depth,0)/3});
    }
  }
  return faces.sort((a,b)=>a.depth-b.depth);
}
function textureTriangle(ctx,image,points){
  const [a,b,c]=points;
  const x0=a.u*image.width,y0=a.v*image.height;
  const sx1=(b.u-a.u)*image.width,sy1=(b.v-a.v)*image.height;
  const sx2=(c.u-a.u)*image.width,sy2=(c.v-a.v)*image.height;
  const dx1=b.sx-a.sx,dy1=b.sy-a.sy,dx2=c.sx-a.sx,dy2=c.sy-a.sy;
  const det=sx1*sy2-sx2*sy1;
  if(!det||Math.abs(dx1*dy2-dx2*dy1)<.01)return;
  const m00=(dx1*sy2-dx2*sy1)/det,m01=(dx2*sx1-dx1*sx2)/det;
  const m10=(dy1*sy2-dy2*sy1)/det,m11=(dy2*sx1-dy1*sx2)/det;
  ctx.save();ctx.beginPath();ctx.moveTo(a.sx,a.sy);ctx.lineTo(b.sx,b.sy);ctx.lineTo(c.sx,c.sy);ctx.closePath();ctx.clip();
  ctx.transform(m00,m10,m01,m11,a.sx-m00*x0-m01*y0,a.sy-m10*x0-m11*y0);
  ctx.drawImage(image,0,0);ctx.restore();
}
export function paintTerrain(canvas,image,mesh,yaw=25,pitch=50){
  const ctx=canvas.getContext("2d");
  if(!ctx)throw invalid();
  const points=projectTerrain(mesh,yaw,pitch,canvas.width,canvas.height);
  ctx.clearRect(0,0,canvas.width,canvas.height);
  ctx.fillStyle=window.getComputedStyle(canvas).getPropertyValue("--ag-terrain-background").trim();ctx.fillRect(0,0,canvas.width,canvas.height);
  for(const face of meshFaces(mesh,points))textureTriangle(ctx,image,face.p);
}
function slider(root,label,min,max,value,change){
  const wrapper=document.createElement("label"),input=document.createElement("input"),caption=document.createElement("span");
  caption.textContent=label;input.type="range";input.min=String(min);input.max=String(max);input.value=String(value);
  input.addEventListener("input",()=>change(Number(input.value)));
  wrapper.append(caption,input);root.append(wrapper);
}
export function mountTerrainPreview(root,image,grid,t,{start=false}={}){
  const button=document.createElement("button"),output=document.createElement("div");
  button.type="button";button.textContent=t("terrainOpen");output.setAttribute("aria-live","polite");root.append(button,output);
  button.addEventListener("click",async()=>{
    if(!window.confirm(t("notice")))return;
    button.disabled=true;output.textContent=t("loading");
    try{
      const mesh=await downloadTerrainMesh(grid);
      if(!output.isConnected)return;
      output.replaceChildren();
      const caption=document.createElement("p");caption.textContent=t("terrainEvidence")+" · "+Math.round(mesh.min)+" – "+Math.round(mesh.max)+" m";
      const canvas=document.createElement("canvas");canvas.width=768;canvas.height=512;canvas.className="atlas-terrain-canvas";canvas.setAttribute("aria-label",t("terrainEvidence"));
      output.append(caption,canvas);
      let yaw=25,pitch=50;
      const draw=()=>paintTerrain(canvas,image,mesh,yaw,pitch);
      slider(output,t("terrainRotate"),-180,180,yaw,value=>{yaw=value;draw();});
      slider(output,t("terrainTilt"),0,75,pitch,value=>{pitch=value;draw();});
      const attribution=document.createElement("a");attribution.href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md";attribution.target="_blank";attribution.rel="noopener noreferrer";attribution.textContent="Terrain Tiles / Mapzen — USGS, NOAA, Copernicus and source credits";
      output.append(attribution);
      draw();
    }catch{if(output.isConnected)output.textContent=t("providerUnavailable");}
    finally{button.disabled=false;}
  });
  if(start)button.click();
}
