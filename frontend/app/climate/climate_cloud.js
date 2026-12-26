import {mountChat} from "./climate_online.js";
import {mountInsights} from "./climate_insights.js";

export function mountClimateCloud({api,i18n,getLocalReport,getDay,getBank,getContext,openReadings,onBack}){
  const host=document.getElementById("climateCloudForm");
  // Dedicated cache contained only obsolete downloaded model weights, not
  // measurement or conversation records. Release storage on upgraded clients.
  try { globalThis.indexedDB?.deleteDatabase("agrinest.climate.model.v1"); } catch { /* unavailable storage */ }
  const el=(tag,content)=>{const node=document.createElement(tag);if(content)node.textContent=content;return node;};
  let latest=null;
  const chat=mountChat(host,i18n,api,getLocalReport,value=>{latest=value;},onBack,openReadings);
  // Preserve the existing journal analysis tools in Reports, separate from chat.
  const advanced=el("details"),heading=el("summary",i18n.t("climate.ai.advanced"));
  heading.dataset.i18n="climate.ai.advanced";advanced.append(heading);document.getElementById("climateSimpleReport").append(advanced);
  const insights=mountInsights({api,i18n,getLocalReport,getDay,getBank,getContext,root:advanced});

  return {
    cancel(){chat.cancel();},
    invalidate(){chat.sync();latest=null;insights.clear();},
    resetInsights(){insights.refresh();},
    showLocal(){chat.sync();},
    place(action){if(action==="online"){chat.open();}else chat.cancel();},
    getReport(){return latest?{...latest,conversation:chat.getHistory()}:null;},
  };
}
