import { stockAcidTemperatureLabel } from "../../i18n/nutrition/preparation_labels_v1.js";
import { estimateIrrigation,estimateResidual } from "./api_v1.js";
import { nutritionSourceWaterFields } from "./nutrition_water_payload.js";
import { parseAssayInput } from "../formatting.js";
import { reportQuantity,reportDose } from "./nutrition_report_format.js";
import { createElement as node } from "../dom.js";

// Water before fertilizers, independent of the stock tank plan. Never apply or
// add this estimate to the solver. Discard on edit or a source-water change.
export function irrigationEstimate(water,i18n) {
  const draft={};
  let revision=0,review;
  const source=()=>nutritionSourceWaterFields(water);
  const t=k=>i18n.t("solver.farmer."+k);
  function section(){
    if(!review)return null;
    try{if(JSON.stringify(source())!==review.signature){review=null;return null;}}
    catch{review=null;return null;}
    const {result:r,acid}=review,locale=i18n.getLocale();
    const q=(v,u)=>reportQuantity(v,u,locale);
    return {key:"waterAcidTotal",title:t("waterAcidTotal"),lines:[
      q(r.estimated_product_liters,"L")+" · "+reportDose(r.estimated_product_g,"g",locale)+" / "+q(r.carrier_liters,"L")+" "+t("prepWaterVolume"),
      t("acid"+acid.chemical)+" · "+acid.concentration_wt_percent+"% · "+acid.density_g_ml+" g/mL"+(review.residual==null?" · "+q(r.model_temperature_c,"°C")+" · "+stockAcidTemperatureLabel(i18n.t,r.temperature_source??acid.water_temperature_source):""),
      review.residual!=null?review.alkalinity+" → "+review.residual+" meq/L": "pH "+r.measured_inlet_ph+" → "+r.target_ph+" · "+review.alkalinity+" mg/L CaCO₃",
      t("waterAcidScope"),i18n.t("stock.acidSafety")
    ]};
  }
  function mount(parent,{residualOnly=false,standalonePage=false}={}){
    const box=node(standalonePage?"section":"details","nutrition-report-section water-acid-estimate");
    if(!standalonePage)box.append(node("summary","",residualOnly?i18n.t("stock.acidResidualAlkalinity")+" · "+i18n.t("nutritionWorkspace.calculate"):t("waterAcidTotal")));
    box.append(node("p","hint",t("waterAcidScope")));
    const fields=node("div","irrigation-estimate-fields");
    const output=node("output"),run=node("button","btn btn--outline",i18n.t("nutritionWorkspace.calculate"));
    run.type="button";output.setAttribute("role","status");
    const method=node("select","input-field");
    method.dataset.irrigationMethod="";
    method.append(new Option("pH","ph"),new Option(i18n.t("stock.acidResidualAlkalinity"),"residual"));
    method.value=residualOnly?"residual":draft.method??"ph";
    const methodLabel=node("label","",i18n.t("stock.irrigationAcid"));
    methodLabel.append(method);if(!residualOnly)box.append(methodLabel);
    const provenance=node("select","input-field");
    for(const value of ["approximate","measured"])provenance.add(new Option(stockAcidTemperatureLabel(i18n.t,value),value));
    provenance.value=draft.temperatureSource??"approximate";
    const sourceLabel=node("label","",i18n.t("stock.acidTemperatureSource"));
    sourceLabel.append(provenance);
    provenance.onchange=()=>{
      draft.temperatureSource=provenance.value;
      revision++;review=null;output.replaceChildren();run.disabled=false;
    };
    const keys=["chemical","volume","measured_ph","target_ph","alkalinity","concentration","density","temperature","initial","residual"];
    const labels=t("waterAcidFields").split("|");
    labels.push(i18n.t("stock.acidPreparationAlkalinity"),i18n.t("stock.acidResidualAlkalinity"));
    function updateMode(){
      const residual=method.value==="residual";
      sourceLabel.hidden=residual;
      for(const field of fields.querySelectorAll("[data-irrigation-input]")){
        const key=field.dataset.irrigationInput;
        field.closest("label").hidden=residual?["measured_ph","target_ph","alkalinity","temperature"].includes(key):["initial","residual"].includes(key);
      }
    }
    method.onchange=()=>{draft.method=method.value;review=null;revision++;output.replaceChildren();run.disabled=false;updateMode();};
    keys.forEach((key,i)=>{
      const label=node("label","",labels[i]);
      label.dir="auto";
      const input=node(i?"input":"select","input-field");
      if(!i){
        input.append(new Option("—",""));
        for(const code of ["HNO3","H2SO4","H3PO4"])input.append(new Option(t("acid"+code)+" ("+code+")",code));
      }else{input.inputMode="decimal";input.dir="ltr";}
      input.dataset.irrigationInput=key;input.value=draft[key]??"";
      const edit=()=>{draft[key]=input.value;review=null;revision++;output.replaceChildren();run.disabled=false;};
      input.addEventListener(i?"input":"change",edit);
      label.append(input);fields.append(label);
    });
    fields.append(sourceLabel);
    updateMode();
    function display(){
      const info=section();
      if(info)output.replaceChildren(...info.lines.map((line,i)=>node(i?"p":"strong","",line)));
    }
    run.onclick=async()=>{
      const id=++revision;
      run.disabled=true;review=null;output.textContent=i18n.t("nutritionWorkspace.calculating");
      try{
        const values=keys.slice(1).map(k=>parseAssayInput(draft[k]??""));
        const [liters,measured_ph,target_ph,alkalinity,concentration,density,temperature,initial,residual]=values;
        const byResidual=method.value==="residual";
        if(!draft.chemical||!(byResidual?[liters,concentration,density,initial,residual]:values.slice(0,7)).every(Number.isFinite)||
           (byResidual?residual>initial:target_ph>measured_ph))throw Error();
        const water=source(),signature=JSON.stringify(water);
        const acid={chemical:draft.chemical,target_ph,concentration_wt_percent:concentration,density_g_ml:density,
          water_temperature_c:temperature,water_temperature_source:provenance.value};
        const result=byResidual?await estimateResidual({chemical:draft.chemical,water_liters:liters,alkalinity_meq_l:initial,
          residual_meq_l:residual,concentration_wt_percent:concentration,density_g_ml:density},t("checkAcid")):await estimateIrrigation({water,liters,measured_ph,alkalinity_mg_l_as_caco3:alkalinity,acid},t("checkAcid"));
        if(revision!==id||!box.isConnected)return;
        if(result.reason==="unsupported_inventory"){
          output.textContent=t("unsupportedWater");return;
        }
        if(result.status!=="estimated"||result.hardware_command!==false||result.carrier_liters!==liters||
          result.chemical!==acid.chemical||![result.estimated_product_liters,result.estimated_product_g].every(x=>Number.isFinite(x)&&x>=0)
          ||signature!==JSON.stringify(source()))throw Error();
        review={signature,result,acid,alkalinity:byResidual?initial:alkalinity,residual:byResidual?residual:null};display();
      }catch{if(id===revision)output.textContent=t("checkAcid");}
      finally{if(id===revision)run.disabled=false;}
    };
    display();box.append(fields,run,output);parent.append(box);
    return ()=>{revision++;};
  }
  return {mount,section};
}
