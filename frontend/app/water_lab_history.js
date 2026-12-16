import { waterHistoryChart } from "./water_lab_charts.js";
import { waterHistoryGroups, waterSourceKey, searchWaterSamples, waterHistorySeries } from "./water_lab_display.js";

export function createWaterLabHistory({ q, t, tr, i18n, node, display, compact, icon, addTable, sampleOptions, getSamples }) {
  function renderHistoryTrend() {
    const samples = getSamples();
    const root=q("HistoryTrend");root.replaceChildren();
    const group=q("TrendGroup").value;
    const series=waterHistorySeries(samples,q("TrendSource").value,waterHistoryGroups[group] || []);
    const unit=group==="ions"?"mg/L":group==="ECw"?"dS/m":"pH";
    const chart=waterHistoryChart(series,unit,display);
    if(!chart){root.append(node("p",t("caption.sourceNeeded")));return;}
    root.append(chart);
    addTable([tr("date"),tr("sample"),i18n.t("science.labElement"),t("caption.measuredValue")],series.flatMap(item=>item.points.filter(point=>point.value!==null).map(point=>[point.date,point.id,item.key,display(point.value)+" "+unit])),root);
    root.append(node("p",t("caption.trendNote")));
  }
  function renderHistory() {
    const samples = getSamples();
    const root=q("HistoryList");root.replaceChildren();
    const selectedSource=q("TrendSource").value;
    const sources=new Map(samples.filter(s=>waterSourceKey(s)).map(s=>[waterSourceKey(s),s.source||waterSourceKey(s)]));
    q("TrendSource").replaceChildren(new window.Option(i18n.t("common.selectEmpty"),""),...Array.from(sources,([key,name])=>new window.Option(name,key)));
    q("TrendSource").value=sources.has(selectedSource)?selectedSource:"";
    const rows=searchWaterSamples(samples,q("HistorySearch").value);
    q("HistoryCount").textContent=display(rows.length)+" / "+display(samples.length);
    renderHistoryTrend();
    if(!samples.length){root.append(node("p",t("caption.noSavedSamples")));return;}
    for(const {index,sample} of rows){
      const button=node("button");button.type="button";button.className="wl-history-card";
      const heading=node("strong",sample.name);const meta=node("span",[sample.id,sample.source||tr("sourceUnknown"),sample.date||"—"].join(" · "));
      button.append(icon("home-flask"),heading,meta,node("small","EC "+compact(sample.measurements?.ECw)+" dS/m · pH "+compact(sample.measurements?.pH)));
      button.addEventListener("click",()=>{sampleOptions(String(index));q("Load").click();});root.append(button);
    }
  }
  return { renderHistoryTrend, renderHistory };
}
