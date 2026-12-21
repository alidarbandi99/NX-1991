import { reportDoseRows } from "./nutrition_report_content.js";
import { farmerReportPrefix } from "../../i18n/nutrition/nutrition.js";
import { reportNumber, reportQuantity, reportDose, reportSectionText } from "./nutrition_report_format.js";
import { stockAcidReasonLabel } from "../../i18n/nutrition/preparation_labels_v1.js";
import { formatDisplayList } from "../formatting.js";
const key=name=>farmerReportPrefix+name;
function acidLines(advice,t,locale) {
  if(!advice)return [];
  if(advice.status!=="estimated")return [stockAcidReasonLabel(t,advice.reason)||t(key("prepAcidUnavailable"))];
  const dose=Number.isFinite(advice.estimated_product_ml)?reportQuantity(advice.estimated_product_ml>=1000?advice.estimated_product_ml/1000:advice.estimated_product_ml,advice.estimated_product_ml>=1000?"L":"mL",locale):"—";
  const mass=Number.isFinite(advice.estimated_product_g)?reportQuantity(advice.estimated_product_g,"g",locale):null;
  const product=advice.product_declaration;
  const strength=Number.isFinite(product?.concentration_wt_percent)?reportNumber(product.concentration_wt_percent,locale)+"%":null;
  const knownAcid=["HNO3","H2SO4","H3PO4"].includes(advice.chemical);
  const acidName=knownAcid?t(key("acid"+advice.chemical))+" ("+advice.chemical+")":advice.chemical;
  const lines=[t(key("prepAcidEstimate"))+": "+[acidName,strength,dose,mass].filter(Boolean).join(" · ")];
  if(Number.isFinite(advice.water_liters))lines.push(t(key("prepWaterVolume"))+": "+reportQuantity(advice.water_liters,"L",locale));
  if(advice.element&&Number.isFinite(advice.estimated_final_mg_l))lines.push(t(key("prepAcidNutrient"),{element:advice.element,amount:reportQuantity(advice.estimated_final_mg_l,"mg/L",locale)}));
  return [...lines,t("stock.acidSafety")];
}
function finalVolume(m3,locale) {
  return reportQuantity(m3,"m³",locale)+" ("+reportQuantity(m3*1000,"L",locale)+")";
}
function scopeAcidDetails(reading,declared,t,locale) {
  const advice=reading.water_treatment;
  const phLines=[];
  if(Number.isFinite(reading.measured_ph))phLines.push(t(key("prepMeasuredPh"))+": "+reportNumber(reading.measured_ph,locale));
  phLines.push(t(key(Number.isFinite(reading.measured_ph)?"prepPhNotApproval":"prepPhMissing")));
  const acidStatus=advice?.status==="estimated"&&Number.isFinite(advice.estimated_product_ml)
    ? (advice.estimated_product_ml===0?"prepAcidZero":"prepAcidPlanned")
    : declared||advice?"prepAcidUnavailable":"prepAcidNotSelected";
  const acidDetails=[...new Set([t(key(acidStatus)),...acidLines(advice,t,locale),...phLines])];
  return {acidStatus,acidDetails};
}
function scopeDeliveryLines(tank,declared,plan,t,locale,verified) {
  const lines=[];
  if(Number.isFinite(declared?.residual_meq_l))lines.push(t(key("prepResidual"))+": "+reportNumber(declared.residual_meq_l,locale));
  if(tank&&Number.isFinite(tank.factor))lines.push(t(key("prepFactor"))+": "+reportNumber(tank.factor,locale)+"×");
  if(verified&&tank&&Number.isFinite(tank.dose_l_per_final_m3)&&tank.dose_l_per_final_m3>0&&plan.complete) {
    if(Number.isFinite(tank.capacity_final_m3))lines.push(t(key("prepTankYield"),{volume:finalVolume(tank.capacity_final_m3,locale)}));
    const limiting=plan.delivery?.preparation?.limiting_stock_final_m3;
    if(!Number.isFinite(tank.dose_ml)&&Number.isFinite(limiting)&&limiting>0) {
      const dose=Math.min(100,limiting*tank.dose_l_per_final_m3);
      if(dose>0)lines.push(t(key("prepTankWithdrawal"),{dose:reportQuantity(dose,"L",locale),volume:finalVolume(dose/tank.dose_l_per_final_m3,locale)}));
    }
  }
  return lines;
}
function tankGuidance(tank,plan,t,locale) {
  const guide=tank.preparation_guide;
  const lines=[];
  const findings=(plan.findings||[]).filter(f=>f.tank===tank.id);
  if(findings.some(f=>f.risks?.includes("magnesium_phosphorus")&&f.ph_condition))
    lines.push(t(key("maxMgPh")));
  else if(guide?.profile==="nitrate"||guide?.profile==="phosphate_sulfate"&&!guide.chelates?.length)
    lines.push(t(key("stockPh"),{range:guide.profile==="nitrate"?"⁦pH 5–7⁩":"⁦pH < 5⁩"}));
  if(!guide||!plan.complete||tank.prepared||findings.some(f=>f.blocks_export||f.severity==="block"||f.code==="pair_risk"&&f.ph_condition!=="met"))return lines;
  if(guide.ordered?.length)lines.push(t(key("mixOrder")),...guide.ordered.map((name,i)=>reportNumber(i+1,locale)+". "+name));
  if(guide.chelates?.length)lines.push(t(key("lateChelates"))+" · "+guide.chelates.join(" · "));
  return lines;
}
function batchDetails(tank,plan,t,locale,leadLines) {
  const lines=[];
  if(tank && plan.complete && Number.isFinite(tank.dose_ml) && tank.dose_ml>0 && Number.isFinite(plan.liters))
    lines.push(t(key("batchShare"),{dose:tank.dose_ml%1000===0?reportDose(tank.dose_ml,"mL",locale):reportQuantity(tank.dose_ml,"mL",locale),volume:reportQuantity(plan.liters,"L",locale)}));
  if(tank&&Number.isFinite(tank.preparation_water_liters))leadLines.push(t(key("prepWaterVolume"))+" · "+reportQuantity(tank.preparation_water_liters,"L",locale));
  if(tank&&Number.isFinite(tank.dose_l_per_final_m3)&&plan.complete)
    lines.push(t(key("feedRatio"),{dose:reportQuantity(tank.dose_l_per_final_m3,"L",locale)}));
  if(tank)lines.push(...tankGuidance(tank,plan,t,locale));
  return lines;
}
function scopeSection({id,title,items,plan,t,locale,catalogue,tank,verified}) {
  const reading=plan.delivery?.manual_ph?.[id]||{};
  const advice=reading.water_treatment;
  const declared=plan.settings?.water_acid_advice?.[id];
  const accounted=advice?.accounted_in_stock||(id==="direct"&&!plan.delivery?.acid_accounting?.requires_review);
  const doses=reportDoseRows(items.filter(item=>!(accounted&&advice?.matched_solver_product===item.name)).map(item=>({
    name:item.name,amount:item.stock_amount??item.separate_delivery_ml??item.recipe_amount,unit:item.unit,
  })),catalogue,locale);
  const leadLines=[...(tank?.prepared?[t(key("prepExisting"))]:[])];
  if(tank&&Number.isFinite(tank.liters))leadLines.push(t(key("prepFinishedVolume"),{volume:reportQuantity(tank.liters,"L",locale)}));
  const lines=batchDetails(tank,plan,t,locale,leadLines);
  if(doses.some(row=>row.meta.unit==="g"&&row.meta.amount<.001))lines.push(t(key("traceDoseNote")));
  const {acidStatus,acidDetails}=scopeAcidDetails(reading,declared,t,locale);
  lines.push(...scopeDeliveryLines(tank,declared,plan,t,locale,verified));
  const children=[{key:"tankAcid",title:t(key("prepTankAcidTitle")),lines:acidDetails,expandable:!declared&&!advice&&!Number.isFinite(reading.measured_ph)}];
  if(verified&&!tank?.prepared)children.push({key:"tankSteps",title:t(key("prepTankStepsTitle")),lines:[
    t(key("prepStepWater")),
    ...(acidStatus==="prepAcidPlanned"?[t(key("prepStepAcid"))]:[]),
    ...["prepStepFertilizer","prepStepFinish"].map((step,i)=>acidStatus==="prepAcidPlanned"?t(key(step)):
      t(key(step)).replace(/^[0-9۰-۹]/,reportNumber(i+2,locale))),
  ]});
  return {key:tank?"tank":"directDose",scope:id,title,leadLines,headers:[t("common.fertilizer"),t("common.amount")],
    rows:doses.map(row=>row.values),rowMeta:doses.map(row=>row.meta),lines,children};
}
function appendStockScopes(section,plan,t,verified,locale,fertilizerCatalogue) {
  if(plan.mode!=="direct") {
    const capacity=plan.delivery?.preparation?.limiting_stock_final_m3;
    if(verified&&plan.complete&&Number.isFinite(capacity)&&capacity>=0)section.leadLines.push(t(key("prepSetYield"),{volume:finalVolume(capacity,locale)}));
    for(const tank of [...(plan.tanks||[])].sort((a,b)=>a.id.localeCompare(b.id)))section.children.push(scopeSection({id:tank.id,title:t(key("prepTank"),{tank:tank.id})+" · "+reportQuantity(tank.liters,"L",locale),items:tank.ingredients||[],plan,t,locale,catalogue:fertilizerCatalogue,tank,verified}));
    const used=new Set((plan.tanks||[]).map(tank=>tank.id));
    const unused=Object.keys(plan.settings?.tanks||{}).sort().filter(id=>!used.has(id));
    if(unused.length)section.children.push({key:"unusedTanks",title:t(key("unusedTankList"),{tanks:formatDisplayList(unused, locale)}),lines:[]});
  }
}
function appendPreparationChecks(section,plan,separate,t,verified) {
  const scopes=plan.mode==="direct"?["direct"]:(plan.tanks||[]).map(tank=>tank.id);
  if(plan.mode!=="direct"&&separate.length)scopes.push("final");
  const measured=scopes.length>0&&scopes.every(id=>Number.isFinite(plan.delivery?.manual_ph?.[id]?.measured_ph));
  const phCheck=t(key(measured?"prepRecheckPh":"prepUnknownPh"));
  section.children.push({key:"sequence",title:t(key("prepSequenceTitle")),lines:[phCheck,
    ...(verified?[t(key("prepSequence")),t(key("prepCheckBeforeUse")),...(plan.mode!=="direct"?[t(key("prepSeparate"))]:[])]:[])]});
  if(plan.mode!=="direct")section.children.push({key:"storage",title:t(key("prepStorageTitle")),lines:[
    t(key("prepStoragePlace")),t(key("prepStorageLabel")),t(key("prepStorageInspect")),t(key("prepStorageDuration")),t(key("prepSeparate")),
  ]});
}
export function farmerPreparationSection(plan,t,verified,{locale="en",fertilizerCatalogue=[]}={}) {
  const section={key:"preparation",title:t(key("prepTitle")),leadLines:[],lines:[],children:[]};
  if(!plan){section.lines.push(t(key("prepDraft")),t(key("prepMissing")));return section;}
  if(!verified)section.leadLines.push(t(key("prepDraft")));
  if(plan.mode==="direct"&&Number.isFinite(plan.liters))
    section.leadLines.push(t(key("directVolume"),{volume:reportQuantity(plan.liters,"L",locale)}));
  if(plan.complete&&Number.isFinite(plan.liters)&&Number.isFinite(plan.delivery?.carrier_water_liters)) {
    const carrier=plan.delivery.carrier_water_liters;
    section.leadLines.push(t(key("waterBasis"),{water:reportQuantity(carrier,"L",locale),volume:reportQuantity(plan.liters,"L",locale)}));
  }
  appendStockScopes(section,plan,t,verified,locale,fertilizerCatalogue);
  if(plan.ingredients?.some(item=>item.parts?.length>1))
    section.leadLines.push(t(key("splitNote")));
  const scope=plan.mode==="direct"?"direct":"final";
  const separate=(plan.ingredients||[]).filter(item=>item.assignment==="separate"&&(item.separate_delivery_ml??item.recipe_amount)!==0);
  if(separate.length||plan.delivery?.manual_ph?.[scope]?.water_treatment||plan.mode==="direct")
    section.children.push(scopeSection({id:scope,title:t(key("prepDirect")),items:separate,plan,t,locale,catalogue:fertilizerCatalogue,verified}));
  const unassigned=(plan.ingredients||[]).filter(item=>item.assignment==null);
  if(unassigned.length) {
    const pending=reportDoseRows(unassigned.map(item=>({name:item.name,amount:item.recipe_amount,unit:item.unit})),fertilizerCatalogue,locale);
    section.children.push({key:"unassigned",title:t("stock.finding.unassigned"),
      headers:[t("common.fertilizer"),t("common.amount")],rows:pending.map(row=>row.values),rowMeta:pending.map(row=>row.meta),
      lines:unassigned.filter(item=>!Number.isFinite(item.recipe_amount)).map(item=>item.name)});
  }
  const acid=plan.delivery?.irrigation_acid;
  if(acid) {
    const lines=acidLines(acid,t,locale);
    if(Number.isFinite(acid.target_ph))lines.unshift(t(key("prepTargetPh"))+": "+reportNumber(acid.target_ph,locale));
    section.children.push({key:"irrigationAcid",title:t(key("irrigationAcidLegacy")),lines});
  }
  appendPreparationChecks(section,plan,separate,t,verified);
  // Keep the farmer view concise; retain actual doses, acid and essential safety checks.
  for(const child of section.children){
    if(child.key==="tank"||child.key==="directDose"){
      child.children=child.children.filter(item=>item.key!=="tankAcid"||!item.expandable);
    }
  }
  return section;
}
export function farmerPreparationLines(plan,t,verified,options) {
  return reportSectionText(farmerPreparationSection(plan,t,verified,options));
}
