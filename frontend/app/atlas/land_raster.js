import { fetchExternal } from "../../runtime/external.js";
import { bounds, EARTH, COLLECTION, PLANETARY, PC_COLLECTION, validatePolygon, pointInPolygon } from "./land_core.js";

const vendors = Object.freeze({ GeoTIFF: "geotiff.js", proj4: "proj4.js" });
const vendorLoads = new Map();
export function loadAtlasVendors(names = Object.keys(vendors)) {
  return Promise.all(names.map(name => {
    if (!Object.prototype.hasOwnProperty.call(vendors, name)) return Promise.reject(new Error("invalidProvider"));
    if (globalThis[name]) return Promise.resolve();
    if (vendorLoads.has(name)) return vendorLoads.get(name);
    const pending = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = new URL("./vendor/" + vendors[name], import.meta.url).href;
      const fail = () => { script.remove(); reject(new Error("invalidProvider")); };
      script.onload = () => globalThis[name] ? resolve() : fail();
      script.onerror = fail;
      document.head.append(script);
    }).catch(error => { vendorLoads.delete(name); throw error; });
    vendorLoads.set(name, pending);
    return pending;
  }));
}

export const BAND_KEYS=["green","red","rededge1","nir","nir08","swir16","scl"];
export const RATIOS={ndvi:["nir","red"],ndmi:["nir08","swir16"],ndwi:["green","nir"],ndre:["nir08","rededge1"]};
const HOST="e84-earth-search-sentinel-data.s3.us-west-2.amazonaws.com";
const PC_HOST="sentinel2l2a01.blob.core.windows.net";
const PC_BANDS={green:"B03",red:"B04",rededge1:"B05",nir:"B08",nir08:"B8A",swir16:"B11",scl:"SCL"};
const PC_BAND_IDS={green:2,red:3,rededge1:4,nir:7,nir08:8,swir16:11};
const PC_TOKEN="https://planetarycomputer.microsoft.com/api/sas/v1/token/sentinel-2-l2a";
const LIMIT=100000;
const GOOD=new Set([4,5,6]);
// Conservative application policy, not a crop-specific scientific threshold.
// Require enough field-centred samples and clear usable coverage before marking evidence adequate.
export const ATLAS_QUALITY_POLICY=Object.freeze({minPixels:9,minCoverage:70});
export const EXTRA_INDEX_BANDS=Object.freeze({
  savi:["nir","red"],msavi2:["nir","red"],evi2:["nir","red"],
  gndvi:["nir","green"],msi:["swir16","nir08"],mndwi:["green","swir16"],cire:["nir08","rededge1"]
});
export const RASTER_INDEX_KEYS=Object.freeze([...Object.keys(RATIOS),...Object.keys(EXTRA_INDEX_BANDS)]);
const SURFACE_SCOPES={surface:GOOD,land:new Set([4,5]),vegetation:new Set([4])};
export function evidenceQuality(stats) {
  if (!Number.isInteger(stats.field_count)||stats.field_count<=0) return "unknown";
  return stats.count>=ATLAS_QUALITY_POLICY.minPixels &&
    stats.valid_percent>=ATLAS_QUALITY_POLICY.minCoverage ? "adequate" : "limited";
}
function indexValue(index,x,y) {
  if(index==="savi")return 1.5*(x-y)/(x+y+.5);
  if(index==="evi2")return 2.5*(x-y)/(x+2.4*y+1);
  if(index==="msavi2"){
    const a=2*x+1,disc=a*a-8*(x-y);
    return disc>=0?4*(x-y)/(a+Math.sqrt(disc)):NaN;
  }
  if(index==="msi"||index==="cire")return y>0?x/y-(index==="cire"?1:0):NaN;
  const total=x+y,scale=Math.max(x,y);
  if(total<=0)return NaN;
  return Number.isFinite(total)?(x-y)/total:(x/scale-y/scale)/(x/scale+y/scale);
}
const invalid=()=>new Error("invalidProvider");

function checkedAssetURL(href,provider,metadata=false){
  const u=new URL(href);
  if(u.protocol!=="https:"||u.port||u.username||u.password||u.search||u.hash)throw invalid();
  const pc=provider==="planetary";
  if(u.hostname!==(pc?PC_HOST:HOST)||!u.pathname.startsWith(pc?"/sentinel2-l2/":"/sentinel-2-c1-l2a/"))throw invalid();
  if(metadata?(!pc||!u.pathname.endsWith(".xml")):!u.pathname.toLowerCase().endsWith(".tif"))throw invalid();
  return u.href;
}
function assetInfo(asset,key,provider="earth"){
  const href=checkedAssetURL(asset?.href,provider);
  if(key==="scl")return {href,scale:1,offset:0,nodata:0};
  const b=asset["raster:bands"]?.[0];
  if(!b||!Number.isFinite(b.scale)||b.scale<=0||!Number.isFinite(b.offset)||!Number.isInteger(b.nodata))throw invalid();
  return {href,scale:b.scale,offset:b.offset,nodata:b.nodata};
}
function pack(values){
  let binary="";
  for(let i=0;i<values.length;i++){const v=values[i];if(!Number.isInteger(v)||v<0||v>65535)throw invalid();binary+=String.fromCharCode(v&255,v>>8);}
  return globalThis.btoa(binary);
}
function unpack(encoded,n){
  if(typeof encoded!=="string"||encoded.length!==4*Math.ceil(2*n/3))throw invalid();
  const b=globalThis.atob(encoded);
  if(b.length!==2*n)throw invalid();
  const a=new Uint16Array(n);for(let i=0;i<n;i++)a[i]=b.charCodeAt(2*i)+256*b.charCodeAt(2*i+1);return a;
}
function sourceFor(id,provider="earth"){
  if(typeof id!=="string"||!/^S2[A-Z]_[A-Za-z0-9_]{8,180}$/.test(id))throw invalid();
  if(provider==="earth")return EARTH+"/collections/"+COLLECTION+"/items/"+encodeURIComponent(id);
  if(provider==="planetary")return PLANETARY+"/collections/"+PC_COLLECTION+"/items/"+encodeURIComponent(id);
  throw invalid();
}
async function providerResponse(url,signal){
  // Retry the same endpoint only. Never log signed URLs or substitute raster evidence.
  const endpoint=new URL(url);
  const label=endpoint.hostname+(endpoint.pathname.includes("/api/sas/")?" SAS":"");
  for(let attempt=0;attempt<2;attempt++){
    let response;
    try{response=await fetchExternal(url,{signal});}
    catch(error){
      if(attempt||signal.aborted||error.name!=="TypeError")throw new Error("providerUnavailable",{cause:new Error(label+" network failure")});
    }
    if(response?.ok)return response;
    if(response&&(attempt||![408,429,500,502,503,504].includes(response.status)))
      throw new Error("providerUnavailable",{cause:new Error(label+" HTTP "+response.status)});
    if(response?.body)await response.body.cancel().catch(()=>{});
    if(!attempt)await new Promise(resolve=>setTimeout(resolve,750));
  }
  throw new Error("providerUnavailable",{cause:new Error(label+" unavailable")});
}
async function publicToken(signal){
  const response=await providerResponse(PC_TOKEN,signal);
  const data=await response.json();
  if(typeof data.token!=="string"||data.token.length>4096)throw invalid();
  const token=new globalThis.URLSearchParams(data.token);
  const expires=Date.parse(data["msft:expiry"]||token.get("se"));
  if(!token.get("sig")||!Number.isFinite(expires)||expires<=Date.now()+120000)throw invalid();
  return data.token.replace(/^\?/,"");
}
export function planetaryCalibration(xml){
  // Read BOA calibration from the official product metadata, not acquisition date.
  if(typeof xml!=="string"||xml.length>8000000||/<!DOCTYPE|<!ENTITY/i.test(xml))throw invalid();
  const doc=new globalThis.DOMParser().parseFromString(xml,"application/xml");
  if(doc.querySelector("parsererror"))throw invalid();
  const value=name=>[...doc.getElementsByTagNameNS("*",name)][0]?.textContent?.trim();
  const baseline=Number(value("PROCESSING_BASELINE"));
  const quant=Number(value("BOA_QUANTIFICATION_VALUE"));
  if(!Number.isFinite(baseline)||baseline<=0||!Number.isFinite(quant)||quant<=0)throw invalid();
  const offsets=new Map();
  for(const node of doc.getElementsByTagNameNS("*","BOA_ADD_OFFSET")){
    const id=Number(node.getAttribute("band_id")), offset=Number(node.textContent);
    if(!node.hasAttribute("band_id")||!Number.isInteger(id)||!Number.isFinite(offset)||offsets.has(id))throw invalid();
    offsets.set(id,offset);
  }
  const calibration={};
  for(const [key,id] of Object.entries(PC_BAND_IDS)){
    if((baseline>=4||offsets.size)&&!offsets.has(id))throw invalid();
    calibration[key]={scale:1/quant,offset:(offsets.get(id)??0)/quant,nodata:0};
  }
  return calibration;
}
async function planetaryAssets(item,signal){
  const token=await publicToken(signal);
  const metadata=checkedAssetURL(item.assets?.["product-metadata"]?.href,"planetary",true);
  const response=await providerResponse(metadata+"?"+token,signal);
  const calibration=planetaryCalibration(await response.text());
  const info=Object.fromEntries(BAND_KEYS.map(key=>[key,assetInfo({
    href:item.assets?.[PC_BANDS[key]]?.href,"raster:bands":[calibration[key]]
  },key,"planetary")]));
  return {info,token,metadata};
}
function projection(epsg){
  if(!Number.isInteger(epsg)||!(epsg>=32601&&epsg<=32660||epsg>=32701&&epsg<=32760))throw invalid();
  return "+proj=utm +zone="+(epsg%100)+(epsg>=32700?" +south":"")+" +datum=WGS84 +units=m +no_defs";
}
function gridFor(image,box,cell=20){
  const epsg=image.getGeoKeys().ProjectedCSTypeGeoKey;
  const crs=projection(epsg),p=globalThis.proj4;
  const points=[];for(const x of [box[0],box[2]])for(const y of [box[1],box[3]])points.push(p("EPSG:4326",crs,[x,y]));
  const [ox,oy]=image.getOrigin(),[dx,dy]=image.getResolution();
  if(dx!==cell||dy!==-cell)throw invalid();
  const x0=Math.floor((Math.min(...points.map(v=>v[0]))-ox)/cell),x1=Math.ceil((Math.max(...points.map(v=>v[0]))-ox)/cell);
  const y0=Math.floor((oy-Math.max(...points.map(v=>v[1])))/cell),y1=Math.ceil((oy-Math.min(...points.map(v=>v[1])))/cell);
  const width=x1-x0,height=y1-y0;
  if(width<1||height<1||width*height>LIMIT*(20/cell)**2||x0<0||y0<0||x1>image.getWidth()||y1>image.getHeight())throw invalid();
  return {epsg,width,height,west:ox+cell*x0,north:oy-cell*y0};
}
async function getImage(info,signal,token){
  const tif=await globalThis.GeoTIFF.fromUrl(token?info.href+"?"+token:info.href,{allowFullFile:false},signal);
  return tif.getImage();
}
async function sample(image,grid,signal){
  if(image.getGeoKeys().ProjectedCSTypeGeoKey!==grid.epsg)throw invalid();
  const [ox,oy]=image.getOrigin(),[dx,dy]=image.getResolution();
  if(![10,20].includes(dx)||dy!==-dx)throw invalid();
  const window=[(grid.west-ox)/dx,(oy-grid.north)/dx,(grid.west+20*grid.width-ox)/dx,(oy-grid.north+20*grid.height)/dx];
  if(!window.every(Number.isInteger)||window[0]<0||window[1]<0||window[2]>image.getWidth()||window[3]>image.getHeight())throw invalid();
  const v=await image.readRasters({window,width:grid.width,height:grid.height,samples:[0],interleave:true,resampleMethod:"nearest",signal});
  if(v.length!==grid.width*grid.height)throw invalid();return v;
}
export async function downloadRaster(box,scene,vertices=null){
  await loadAtlasVendors();
  const polygon=vertices==null?null:validatePolygon(vertices,box);
  const provider=scene.source?.startsWith(PLANETARY+"/collections/")?"planetary":"earth";
  bounds(...box);const source=sourceFor(scene.id,provider),signal=globalThis.AbortSignal.timeout(120000);
  if(!globalThis.GeoTIFF||!globalThis.proj4||scene.source!==source)throw invalid();
  const response=await providerResponse(source,signal);
  const item=await response.json();
  if(item.id!==scene.id||item.collection!==(provider==="earth"?COLLECTION:PC_COLLECTION)||Date.parse(item.properties?.datetime)!==Date.parse(scene.datetime))throw invalid();
  const {info,token,metadata}=provider==="planetary"?await planetaryAssets(item,signal):{
    info:Object.fromEntries(BAND_KEYS.map(k=>[k,assetInfo(item.assets?.[k],k)]))
  };
  const mask=await getImage(info.scl,signal,token),grid=gridFor(mask,box);
  const bands={},footprint=new Uint16Array(grid.width*grid.height);
  for(const k of BAND_KEYS){
    const image=k==="scl"?mask:await getImage(info[k],signal,token);
    const raw=await sample(image,grid,signal);
    if(k==="scl"){
      const p=globalThis.proj4,crs=projection(grid.epsg);
      for(let i=0;i<raw.length;i++){
        const [lon,lat]=p(crs,"EPSG:4326",[grid.west+20*(i%grid.width+.5),grid.north-20*(Math.floor(i/grid.width)+.5)]);
        if(lon<box[0]||lon>box[2]||lat<box[1]||lat>box[3]||(polygon&&!pointInPolygon([lon,lat],polygon)))raw[i]=0;
        else footprint[i]=1;
      }
    }
    bands[k]={...info[k],raw:pack(raw)};
  }
  return validateRaster({kind:"raster",box,source,provider,...(metadata?{calibration_source:metadata}:{}),scene:{id:scene.id,datetime:scene.datetime},retrieved:new Date().toISOString(),grid,bands,...(polygon?{polygon}:{}),footprint:pack(footprint),resolution_m:20,cloud_masked:true});
}
// Actual Sentinel-2 visual COG, not an enlarged analytical grid or generated imagery.
// Read only the requested native 10 m window. Do not mix it into index computation.
export async function downloadTrueColor(box,scene){
  await loadAtlasVendors();
  bounds(...box);
  const source=sourceFor(scene.id,"earth"),signal=globalThis.AbortSignal.timeout(90000);
  if(!globalThis.GeoTIFF||!globalThis.proj4||scene.source!==source)throw invalid();
  const response=await providerResponse(source,signal),item=await response.json();
  if(item.id!==scene.id||item.collection!==COLLECTION||Date.parse(item.properties?.datetime)!==Date.parse(scene.datetime))throw invalid();
  const href=checkedAssetURL(item.assets?.visual?.href,"earth");
  const image=await getImage({href},signal);
  if(image.getSamplesPerPixel()!==3)throw invalid();
  const grid=gridFor(image,box,10),[ox,oy]=image.getOrigin();
  const x=(grid.west-ox)/10,y=(oy-grid.north)/10;
  const pixels=await image.readRasters({window:[x,y,x+grid.width,y+grid.height],samples:[0,1,2],interleave:true,signal});
  if(!(pixels instanceof Uint8Array)||pixels.length!==grid.width*grid.height*3)throw invalid();
  return {pixels,grid,resolution_m:10,source,asset:href,datetime:scene.datetime};
}
export function validateRaster(d){
  if(!Array.isArray(d?.box)||d.box.length!==4)throw invalid();
  bounds(...d.box);
  const provider=d.provider??"earth";
  if(d.kind!=="raster"||d.source!==sourceFor(d.scene?.id,provider)||!Number.isFinite(Date.parse(d.scene.datetime))||
      !Number.isFinite(Date.parse(d.retrieved))||d.resolution_m!==20||d.cloud_masked!==true)throw invalid();
  const g=d.grid,n=g?.width*g?.height;
  if(!g||!Number.isInteger(g.width)||!Number.isInteger(g.height)||g.width<1||g.height<1||n>LIMIT||
     !Number.isFinite(g.west)||!Number.isFinite(g.north))throw invalid();
  projection(g.epsg);
  if(provider==="planetary")checkedAssetURL(d.calibration_source,provider,true);
  for(const k of BAND_KEYS){const b=d.bands?.[k];if(!b)throw invalid();
    const info=assetInfo({href:b.href,"raster:bands":[b]},k,provider);
    if(info.scale!==b.scale||info.offset!==b.offset||info.nodata!==b.nodata)throw invalid();unpack(b.raw,n);
  }
  validateRasterPolygon(d);
  validateFootprint(d,n);
  return d;
}
function validateRasterPolygon(d){
  if(d.polygon==null)return;
  validatePolygon(d.polygon,d.box);
  if(d.footprint===undefined)throw invalid();
}
function validateFootprint(d,n){
  if(d.footprint===undefined)return;
  const mask=unpack(d.footprint,n),scl=unpack(d.bands.scl.raw,n);
  for(let i=0;i<n;i++)if(mask[i]>1||(!mask[i]&&scl[i]!==0))throw invalid();
}
function calibratedIndex(index,a,b,av,bv){
  if(av===a.nodata||bv===b.nodata)return NaN;
  const x=av*a.scale+a.offset,y=bv*b.scale+b.offset;
  if(!Number.isFinite(x)||!Number.isFinite(y)||x<0||y<0||Math.max(x,y)<=0)return NaN;
  const value=indexValue(index,x,y);
  return Number.isFinite(Math.fround(value))?value:NaN;
}
export function rasterIndex(d,index,scope="surface"){
  validateRaster(d);if(!RASTER_INDEX_KEYS.includes(index)||!Object.prototype.hasOwnProperty.call(SURFACE_SCOPES,scope))throw invalid();
  return computeIndex(d,index,scope,decodedBands(d));
}

function decodedBands(d) {
  const n=d.grid.width*d.grid.height, values=new Map();
  const band=key=>{
    if(!values.has(key))values.set(key,unpack(d.bands[key].raw,n));
    return values.get(key);
  };
  return {n,band,scl:band("scl"),mask:d.footprint===undefined?null:unpack(d.footprint,n)};
}

// Reuse the calibrated calculation and a single decoded scene for field scouting.
export function scoutingBands(d) {
  validateRaster(d);
  const decoded=decodedBands(d);
  const indices={};
  for(const key of RASTER_INDEX_KEYS){
    const scope=["ndwi","mndwi"].includes(key)?"surface":"vegetation";
    indices[key]=computeIndex(d,key,scope,decoded);
  }
  return {indices,mask:decoded.mask,scl:decoded.scl};
}

function computeIndex(d,index,scope,{n,band,scl,mask}){
  const [ak,bk]=RATIOS[index]||EXTRA_INDEX_BANDS[index],a=d.bands[ak],b=d.bands[bk];
  const av=band(ak),bv=band(bk);
  const pixels=new Float32Array(n).fill(NaN);let count=0,sum=0,min=Infinity,max=-Infinity,inside=0,clear=0,vegetation=0;
  for(let i=0;i<n;i++){
    if(mask&&!mask[i])continue;
    inside++;
    if(GOOD.has(scl[i]))clear++;
    if(scl[i]===4)vegetation++;
    if(!SURFACE_SCOPES[scope].has(scl[i]))continue;
    const value=calibratedIndex(index,a,b,av[i],bv[i]);
    if(!Number.isFinite(value)||!Number.isFinite(sum+value))continue;
    pixels[i]=value;count++;sum+=value;min=Math.min(min,value);max=Math.max(max,value);
  }
  const result={pixels,count,mean:count?sum/count:null,min:count?min:null,max:count?max:null,
    valid_percent:inside?100*count/inside:0,field_count:mask?inside:null,
    clear_percent:mask&&inside?100*clear/inside:null,
    vegetation_percent:mask&&clear?100*vegetation/clear:null,scope};
  return {...result,quality:evidenceQuality(result)};
}

/** Actual saved acquisitions only; duplicate acquisition times never create artificial trend points.
 * Caller must provide records for the same geometry, crop and use. */
export function rasterSeries(rasters,index,scope="surface",limit=12){
  if(!Number.isInteger(limit)||limit<1||limit>100)throw invalid();
  const recent=[...rasters].sort((a,b)=>Date.parse(b.scene.datetime)-Date.parse(a.scene.datetime));
  const points=new Map();
  for(const d of recent){
    const time=Date.parse(d.scene.datetime);
    if(points.size>=limit&&!points.has(time))break;
    const stats=rasterIndex(d,index,scope);
    const point={date:d.scene.datetime,scene_id:d.scene.id,source:d.source,provider:d.provider??"earth",
      value:stats.mean,quality:stats.quality,count:stats.count,valid_percent:stats.valid_percent};
    const old=points.get(time);
    if(!old||point.quality==="adequate"&&old.quality!=="adequate"||
      point.quality===old.quality&&point.valid_percent>old.valid_percent)points.set(time,point);
  }
  return [...points.values()].reverse();
}
export function rasterDisplayRange(index){
  if(!RASTER_INDEX_KEYS.includes(index))throw invalid();
  // Fixed visual scale, never a crop threshold or a clamp on numerical output.
  if(index==="msi")return [0,3];
  if(index==="cire")return [-1,5];
  return [-1,1];
}
