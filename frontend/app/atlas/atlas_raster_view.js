import { formatRecordedDay } from "../civil_day.js";
import { numberFormatter } from "../formatting.js";
import { INDEX_KEYS } from "./atlas_evidence.js";
import { fieldGeometryKey } from "./land_core.js";
import { evidenceQuality, rasterIndex, rasterSeries, rasterDisplayRange } from "./land_raster.js";

export function createAtlasRasterView({ i18n, t, image, line, render, getRecords }) {
  function renderRasterSummary(root,d,stats,selected,scope) {
    const nf = numberFormatter(i18n.getLocale(),{maximumFractionDigits:4});
    const summary = document.createElement("div");
    summary.className = "atlas-index-summary";
    for (const key of INDEX_KEYS) {
      const result = key === selected ? stats : rasterIndex(d,key,scope);
      const cell=document.createElement("p");
      cell.dataset.indexSummary=key;
      cell.dataset.validPixels=String(result.count);
      cell.dataset.mean=result.mean===null?"":String(result.mean);
      cell.textContent=key.toUpperCase()+": "+(result.mean===null?"—":nf.format(result.mean))+" | "+nf.format(result.valid_percent)+"% · "+t("quality_"+evidenceQuality(result));
      summary.append(cell);
    }
    root.append(summary);
  }
  function analysisSelect(root,label,items,value,change){
    const wrapper=document.createElement("label"),caption=document.createElement("span"),select=document.createElement("select");
    caption.textContent=label;
    for(const [key,title] of items){const option=document.createElement("option");option.value=key;option.textContent=title;select.append(option);}
    select.value=value;
    select.addEventListener("change",()=>{change(select.value);render();});
    wrapper.append(caption,select);root.append(wrapper);
  }
  function drawIndexMap(root,d,stats,index){
    if(!stats.count)return;
    const [low,high]=rasterDisplayRange(index);
    const canvas=document.createElement("canvas");canvas.width=d.grid.width;canvas.height=d.grid.height;
    const ctx=canvas.getContext("2d"),img=ctx.createImageData(canvas.width,canvas.height);
    const water=["ndwi","mndwi"].includes(index);
    for(let i=0;i<stats.pixels.length;i++){
      const v=stats.pixels[i];if(!Number.isFinite(v))continue;
      const ratio=Math.max(0,Math.min(1,(v-low)/(high-low)));
      const strength=index==="msi"?1-ratio:ratio;
      img.data[i*4]=Math.round(255*(1-strength));
      img.data[i*4+1]=Math.round(130+90*strength);
      img.data[i*4+2]=water?Math.round(65+190*strength):64;
      img.data[i*4+3]=255;
    }
    ctx.putImageData(img,0,0);image(root,canvas.toDataURL("image/png"),index);
    line(root,t("rasterLegendScaled")+" "+low+" → "+high);
  }
  function renderSeries(root,d,f,index,scope){
    const history=getRecords().filter(r=>r.data?.kind==="raster"&&fieldGeometryKey(r.field)===fieldGeometryKey(f)&&
      r.field.crop===f.crop&&r.field.use===f.use).map(r=>r.data);
    const points=rasterSeries([d,...history],index,scope);
    if(points.length<2)return;
    line(root,t("historyActual"),"h4");
    const nf=numberFormatter(i18n.getLocale(),{maximumFractionDigits:4});
    for(const p of points)line(root,formatRecordedDay(p.date,i18n.getLocale())+" | "+(p.value===null?"—":nf.format(p.value))+" | "+nf.format(p.valid_percent)+"% | "+t("quality_"+p.quality));
  }
  return { renderRasterSummary, analysisSelect, drawIndexMap, renderSeries };
}
