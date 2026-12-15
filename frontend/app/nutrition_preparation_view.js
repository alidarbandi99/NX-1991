import { preferenceIds, batchVolumeControlId } from "./settings_routes.js";
// Views of existing volume and stock controls; no separate calculation or settings state.
import { farmerBatchLiters } from "./farmer_stock_settings.js";

function applyRecipeVolume({q,units}, liters, unit=units.volumeUnit) {
  const source=q(batchVolumeControlId);
  const sourceUnit=q(preferenceIds.volume_unit);
  if(sourceUnit.value!==unit){sourceUnit.value=unit;sourceUnit.dispatchEvent(new window.Event("change",{bubbles:true}));}
  if(Math.abs(liters-units.liters)>Number.EPSILON*Math.max(1,liters,units.liters)*4){
    source.value=String(units.litersToDisplayVolume(liters,unit));
    source.dispatchEvent(new window.Event("input",{bubbles:true}));
    source.dispatchEvent(new window.Event("change",{bubbles:true}));
  }
}

function renderDirectVolumeEditor({ q, node, units, i18n, t, body, closePanel }) {
      let draftUnit=units.volumeUnit;
      let draftLiters=units.liters;
      const row=node("div","nutrition-volume-row");
      const input=node("input","input-field");
      input.id="nutritionVolumeDraft";
      input.type="text";
      input.inputMode="decimal";
      input.setAttribute("aria-label",t("volume"));
      const select=node("select","input-field");
      select.id="nutritionVolumeUnit";
      select.setAttribute("aria-label",i18n.t("aria.volumeUnit"));
      for(const unit of units.volumeUnits) select.append(new window.Option(unit.symbol,unit.key));
      select.value=draftUnit;
      const showDraft=()=>{ input.value=String(units.litersToDisplayVolume(draftLiters,draftUnit)); input.setAttribute("aria-invalid","false"); };
      const parseDraft=()=>{const value=units.displayVolumeToLiters(input.value,draftUnit); return Number.isFinite(value)&&value>0?value:null;};
      showDraft();
      input.addEventListener("input",()=>{ const value=parseDraft(); input.setAttribute("aria-invalid",String(value===null)); if(value!==null) draftLiters=value; });
      select.addEventListener("change",()=>{const value=parseDraft();if(value===null){select.value=draftUnit;input.focus();return;}draftLiters=value;draftUnit=select.value;showDraft();});
      const commit=(liters)=>{
        if(!Number.isFinite(liters)||liters<=0){input.setAttribute("aria-invalid","true");input.focus();return;}
        applyRecipeVolume({q,units},liters,draftUnit);
        closePanel();
      };
      input.addEventListener("keydown",event=>{if(event.key==="Enter"){event.preventDefault();commit(parseDraft());}});
      row.append(input,select);
      body.append(row);
      const presets=node("div","nutrition-volume-presets");
      for(const liters of [100,500,1000,2000,5000]){
        const button=node("button","btn btn--outline",String(liters)+" L");button.type="button";button.dataset.volumePreset=String(liters);
        button.setAttribute("aria-pressed",String(liters===draftLiters));
        button.addEventListener("click",()=>commit(liters));
        presets.append(button);
      }
      body.append(presets);
      return ()=>commit(parseDraft());
    }

export function renderMethodDetail({ q, node, units, i18n, body, stocks, transfer, cleanup, addPanelButton, t, closePanel }) {
      const form = node("section", "nutrition-stock-setup");
      body.append(form);
      for (const control of stocks.manualSetupNodes("method")) transfer(control, form);
      const assignments = node("section", "nutrition-stock-assignment-host");
      form.append(assignments);
      cleanup.push(stocks.mountManualPreparation(assignments));
      const mode=q("stockDeliveryMode");
      const direct=node("section","nutrition-direct-volume");
      direct.append(node("label","",t("volume")));
      direct.firstChild.htmlFor="nutritionVolumeDraft";
      const applyDirect=renderDirectVolumeEditor({q,node,units,i18n,t,body:direct,closePanel});
      const feedback=node("p","nutrition-notice");
      feedback.setAttribute("aria-live","polite");
      feedback.hidden=true;
      form.append(feedback);
      const syncMode=()=>{
        feedback.hidden=true;
        if(mode.value==="direct") form.insertBefore(direct,form.children[1]);
        else direct.remove();
      };
      mode.addEventListener("change",syncMode);
      cleanup.push(()=>mode.removeEventListener("change",syncMode));
      syncMode();
      const done=addPanelButton(t("apply"),()=>{
        if(mode.value==="direct"){applyDirect();return;}
        try {
          const liters=farmerBatchLiters(stocks.attachment,units.liters);
          if(!Number.isFinite(liters)||liters<=0) throw new RangeError();
          applyRecipeVolume({q,units},liters);
          closePanel();
        } catch {
          feedback.textContent=i18n.t("stock.invalidSettings");
          feedback.hidden=false;
        }
      },true);
      done.dataset.volumeApply="true";
    }

export function renderFarmerLiquidDetail({ key, stocks, transfer, cleanup, addPanelButton, t, closePanel }) {
  cleanup.push(stocks.mountFarmerLiquidView(key));
  for (const element of stocks.manualSetupNodes(key)) transfer(element);
  addPanelButton(t("apply"),closePanel,true);
}
