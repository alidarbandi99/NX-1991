import { fieldIdentity, fieldGeometryKey } from "./land_core.js";
import { rasterSeries, RASTER_INDEX_KEYS } from "./land_raster.js";
import { readSoilSamples, atlasSoilHistory } from "./soil_lab_samples.js";

// Read-only composition of existing science engines. No estimates are invented.
const LINK_KEY="agrinest.field.dossier.v1";
const BANKS={water:"horticalc.waterLab.samples.v1",tissue:"horticalc.tissue.diagnoses.v1"};
export function dossierRecords(records,selected){
  if(!selected)return [];
  return records.filter(r=>fieldIdentity(r.field)===fieldIdentity(selected.field));
}
export function comparableRasters(records,selected){
  if(!selected)return [];
  const f=selected.field;
  return dossierRecords(records,selected).filter(r=>r.data?.kind==="raster"&&
    fieldGeometryKey(r.field)===fieldGeometryKey(f)&&r.field.crop===f.crop&&r.field.use===f.use).map(r=>r.data);
}
export function comparisonDelta(first,second){
  if(!first||!second||!Number.isFinite(Date.parse(first.date))||!Number.isFinite(Date.parse(second.date))||Date.parse(first.date)>=Date.parse(second.date)||first.quality!=="adequate"||second.quality!=="adequate"||
    !Number.isFinite(first.value)||!Number.isFinite(second.value))return null;
  return second.value-first.value;
}
const el=(tag,text)=>{const node=document.createElement(tag);if(text!==undefined)node.textContent=text;return node;};
function action(root,label,run){const b=el("button",label);b.type="button";b.addEventListener("click",run);root.append(b);return b;}
function select(root,label,options,selected){
  const wrapper=el("label",label),node=el("select");
  for(const [value,title] of options){const option=el("option",title);option.value=value;node.append(option);}
  if(selected!==undefined)node.value=selected;
  wrapper.append(node);root.append(wrapper);return node;
}
function table(root,headers,rows){
  const wrap=el("div");wrap.className="table-wrap";
  const t=el("table"),head=t.createTHead().insertRow();
  for(const title of headers){const th=el("th",title);th.scope="col";head.append(th);}
  const body=t.createTBody();
  for(const values of rows){const row=body.insertRow();for(const value of values)row.insertCell().textContent=value;}
  wrap.append(t);root.append(wrap);
}
function graph(root,points,t,format){
  const ns="http://www.w3.org/2000/svg";
  const svg=(tag,attrs,parent)=>{const e=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));parent.append(e);return e;};
  const valid=points.filter(p=>Number.isFinite(p.value)&&p.quality==="adequate");
  if(valid.length<2)return;
  const min=Math.min(...valid.map(p=>p.value)),max=Math.max(...valid.map(p=>p.value));
  const first=Date.parse(points[0].date),last=Date.parse(points.at(-1).date);
  const x=p=>45+270*(Date.parse(p.date)-first)/Math.max(1,last-first);
  const y=p=>120-88*(p.value-min)/(max-min||1);
  const g=svg("svg",{viewBox:"0 0 340 156",width:"100%",role:"img","aria-label":t("compare")},root);
  svg("path",{d:"M45 25 V120 H315",stroke:"currentColor",fill:"none",opacity:".5"},g);
  for(const [v,yy] of [[max,32],[min,120]])svg("text",{x:40,y:yy,"text-anchor":"end","font-size":10,fill:"currentColor"},g).textContent=format(v);
  for(let n=0;n<points.length;n++){
    const p=points[n],prev=points[n-1];
    if(!valid.includes(p))continue;
    if(valid.includes(prev))svg("line",{x1:x(prev),y1:y(prev),x2:x(p),y2:y(p),stroke:"var(--ag-green)","stroke-width":2},g);
    const dot=svg("circle",{cx:x(p),cy:y(p),r:3.5,fill:"var(--ag-green)"},g);
    svg("title",{},dot).textContent=p.date+" · "+format(p.value);
  }
  svg("text",{x:45,y:143,"font-size":10,fill:"currentColor"},g).textContent=points[0].date.slice(0,10);
  svg("text",{x:315,y:143,"text-anchor":"end","font-size":10,fill:"currentColor"},g).textContent=points.at(-1).date.slice(0,10);
}
export function renderFieldComparison(root,records,selected,i18n){
  const t=k=>i18n.t("land."+k),format=v=>Number.isFinite(v)?new Intl.NumberFormat(i18n.getLocale(),{maximumFractionDigits:4}).format(v):"—";
  root.append(el("h3",t("compare")));
  const rasters=comparableRasters(records,selected);
  const index=select(root,t("index"),RASTER_INDEX_KEYS.map(k=>[k,k.toUpperCase()]),"ndvi");
  const content=el("div");root.append(content);
  function render(){
    content.replaceChildren();
    const points=rasterSeries(rasters,index.value);
    if(points.length<2){content.append(el("p",t("compareNeed")));return;}
    const opts=points.map((p,n)=>[String(n),p.date+" · "+format(p.value)+" · "+t("quality_"+p.quality)]);
    const before=select(content,t("compareFirst"),opts,"0"),after=select(content,t("compareSecond"),opts,String(points.length-1));
    const delta=el("p");content.append(delta);
    function update(){const value=comparisonDelta(points[Number(before.value)],points[Number(after.value)]);delta.textContent=t("compareChange")+": "+(value===null?t("compareInvalid"):format(value));}
    before.addEventListener("change",update);after.addEventListener("change",update);update();
    graph(content,points,t,format);
    table(content,[t("retrieved"),index.value.toUpperCase(),t("stat_count"),t("stat_valid_percent"),t("quality")],
      points.map(p=>[p.date.slice(0,10),format(p.value),format(p.count),format(p.valid_percent),t("quality_"+p.quality)]));
    content.append(el("small",t("compareNote")));
  }
  index.addEventListener("change",render);render();
}
function storedList(key){
  const rows=JSON.parse(localStorage.getItem(key)||"[]");
  if(!Array.isArray(rows))throw new Error("storageFailed");
  return rows;
}
function linkBank(){
  const data=JSON.parse(localStorage.getItem(LINK_KEY)||"{}");
  if(!data||typeof data!=="object"||Array.isArray(data))throw new Error("storageFailed");
  return data;
}
function fieldLinks(key){const rows=linkBank()[key]??[];if(!Array.isArray(rows))throw new Error("storageFailed");return rows;}
function updateLinks(key,rows){
  if(rows.length>100)throw new Error("storageFailed");
  const bank=linkBank();bank[key]=rows;localStorage.setItem(LINK_KEY,JSON.stringify(bank));
}
function addLink(key,kind,title,data){
  const rows=fieldLinks(key);
  rows.push({id:globalThis.crypto.randomUUID(),kind,title,data,linked:new Date().toISOString()});
  updateLinks(key,rows);
}
function bankPicker(root,key,kind,t,refresh){
  const rows=storedList(BANKS[kind]).filter(r=>r&&typeof r.name==="string"&&
    (kind==="water"?r.id&&r.measurements:r.input));
  const control=select(root,t("link_"+kind),[["","—"],...rows.map((r,n)=>[String(n),r.name+" · "+(r.date||r.samplingDate||"—")])],"");
  action(root,t("linkAdd"),()=>{
    if(control.value==="")return;
    const row=rows[Number(control.value)];if(!row)return;
    try{addLink(key,kind,row.name,row);refresh();}catch{root.append(el("p",t("storageFailed")));}
  });
}
function climatePicker(root,key,t,api,refresh){
  if(!api)return;
  const inputs={};
  for(const name of ["zone","station","day"]){
    const wrapper=el("label",t("link_"+name)),input=el("input");
    input.type=name==="day"?"date":"text";input.maxLength=160;wrapper.append(input);root.append(wrapper);inputs[name]=input;
  }
  const note=el("p");root.append(note);
  const b=action(root,t("link_climate"),async()=>{
    const zone=inputs.zone.value.trim(),station=inputs.station.value.trim(),day=inputs.day.value;
    if(!zone||!day){note.textContent=t("invalidField");return;}
    b.disabled=true;note.textContent=t("loading");
    try{
      const data=await api.getJson("/climate/journal?"+new globalThis.URLSearchParams({day,zone,station}),t("providerUnavailable"));
      if(!root.isConnected)return;
      if(!Array.isArray(data.entries)||!data.entries.length){note.textContent=t("empty");return;}
      addLink(key,"climate",[zone,station,day].filter(Boolean).join(" · "),{zone,station,day,entries:data.entries});refresh();
    }catch{note.textContent=t("providerUnavailable");}finally{b.disabled=false;}
  });
}
export function renderFieldDossier(root,records,selected,i18n,api){
  const t=k=>i18n.t("land."+k);
  if(!selected){root.append(el("p",t("empty")));return;}
  const key=fieldIdentity(selected.field),f=selected.field;
  const body=el("div");root.append(body);
  function refresh(){
    body.replaceChildren();
    body.append(el("h3",t("dossier")),el("p",f.name+" · "+f.crop+" · "+f.area_ha.toFixed(3)+" ha"));
    try{
      const archive=dossierRecords(records,selected),soil=atlasSoilHistory(readSoilSamples(),records,selected),links=fieldLinks(key);
      body.append(el("h4",t("atlasArchive")));
      table(body,[t("retrieved"),t("atlasSource"),t("geometryRevision")],archive.map(r=>[
        r.data?.scene?.datetime||r.data?.retrieved||r.saved,r.data?.kind||t("field"),
        fieldGeometryKey(r.field)===fieldGeometryKey(f)?t("geometryCurrent"):t("geometryOld")]));
      body.append(el("h4",t("atlasSoilMaps")+" · "+soil.length));
      for(const row of soil)body.append(el("p",row.name+" · "+(row.input?.sample_metadata?.sample_date||"—")));
      body.append(el("h4",t("linkedRecords")),el("small",t("linkNote")));
      for(const link of links){
        const row=el("div");row.className="land-dossier-link";row.append(el("b",t("link_"+link.kind)+" · "+link.title),el("small",link.linked));
        action(row,t("linkRemove"),()=>{try{updateLinks(key,fieldLinks(key).filter(r=>r.id!==link.id));refresh();}catch{row.append(el("p",t("storageFailed")));}});body.append(row);
      }
      bankPicker(body,key,"water",t,refresh);bankPicker(body,key,"tissue",t,refresh);climatePicker(body,key,t,api,refresh);
      action(body,t("dossierExport"),()=>{
        const payload={schema:"agrinest-field-dossier-v1",field:f,archive:archive.map(r=>({id:r.id,saved:r.saved,field:r.field,kind:r.data?.kind,source:r.data?.source,scene:r.data?.scene})),soil,links};
        const url=URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)],{type:"application/json"}));
        const a=el("a");a.href=url;a.download="agrinest-field-dossier.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
      });
    }catch{body.append(el("p",t("storageFailed")));}
  }
  refresh();
}
