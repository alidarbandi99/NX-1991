// The existing AI navigation now mounts the private expert chat directly.
// The report below it is the engine report, not a second language model.
import {mountChat} from "./climate_online.js";
import {mountInsights} from "./climate_insights.js";

export function mountClimateCloud({api,i18n,getLocalReport,getDay,getBank,getContext,openReadings}){
  const host=document.getElementById("climateCloudForm");
  // Dedicated cache contained only obsolete downloaded model weights, not
  // measurement or conversation records. Release storage on upgraded clients.
  try { globalThis.indexedDB?.deleteDatabase("agrinest.climate.model.v1"); } catch { /* unavailable storage */ }
  const el=(tag,content)=>{const node=document.createElement(tag);if(content)node.textContent=content;return node;};
  const tr=(fa,en)=>i18n.getLocale()==="fa"?fa:en;
  const analysis=el("section"),title=el("h3"),body=el("div"),enter=el("button");
  analysis.className="cl-expert-analysis";body.className="cl-analysis-body";body.setAttribute("aria-live","polite");
  enter.type="button";enter.onclick=openReadings;analysis.append(title,body,enter);
  let latest=null;
  function paragraphs(lines){
    for(const line of [...new Set(lines.filter(x=>typeof x==="string"&&x.trim()))]){
      const p=el("p",line);p.dir="auto";body.append(p);
    }
  }
  function render(){
    title.textContent=tr("تحلیل تخصصی","Expert analysis");
    enter.textContent=tr("ثبت شرایط گلخانه","Record greenhouse conditions");
    const local=getLocalReport(),report=local?.scientific_report;
    enter.hidden=!!local;body.replaceChildren();
    if(latest){
      const text=i18n.getLocale()==="fa"?latest.answer_fa:latest.answer||latest.answer_fa;
      const deep=latest.coordinated_assessment?.findings_fa||[];
      paragraphs([text,...deep,...(Array.isArray(latest.recommendations)?latest.recommendations:[])]);
      return;
    }
    if(!local){
      paragraphs([tr("بدون ثبت شرایط هم می‌توانید سؤال علمی بپرسید. برای تحلیل اختصاصی گلخانه، داده‌ها را در تنظیمات ثبت کنید.","Ask scientific questions without a reading, or record the greenhouse conditions for a site-specific analysis.")]);return;
    }
    if(i18n.getLocale()==="fa"){
      paragraphs([report?.executive_summary_fa,...(local.farmer_advice_fa||[]),...(report?.coordinated_assessment?.findings_fa||[])]);
    }else{
      const item=local.reading;
      const rows=[["Temperature",item.air_temp_c,"°C"],["Humidity",item.rh_percent,"%"],["Air VPD",local.physics?.air_vpd_kpa,"kPa"],["Leaf VPD",local.physics?.leaf_vpd_kpa,"kPa"]];
      paragraphs(rows.filter(x=>Number.isFinite(x[1])).map(([label,v,u])=>label+": "+Number(v.toPrecision(4))+" "+u));
    }
    if(!body.children.length)paragraphs([tr("در مورد شرایط ثبت‌شده سؤال بپرسید.","Ask about the recorded conditions.")]);
  }
  const chat=mountChat(host,i18n,api,getLocalReport,value=>{latest=value;render();});
  host.append(analysis);
  // Preserve the existing journal analysis tools in Reports, separate from chat.
  const advanced=el("details"),heading=el("summary",i18n.t("climate.ai.advanced"));
  heading.dataset.i18n="climate.ai.advanced";advanced.append(heading);document.getElementById("climateSimpleReport").append(advanced);
  const insights=mountInsights({api,i18n,getLocalReport,getDay,getBank,getContext,root:advanced});
  i18n.onLocaleChange(render);
  render();
  return {
    cancel(){chat.cancel();},
    invalidate(){chat.sync();latest=null;insights.clear();render();},
    resetInsights(){insights.refresh();render();},
    showLocal(){chat.sync();render();},
    place(action){if(action==="online"){chat.sync();render();}else chat.cancel();},
    getReport(){return latest?{...latest,conversation:chat.getHistory()}:null;},
  };
}
