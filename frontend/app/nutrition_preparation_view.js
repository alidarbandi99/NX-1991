// Views of existing volume and stock controls; no separate calculation or settings state.
export function renderVolumeDetail({ q, node, units, i18n, t, body, addPanelButton, closePanel }) {
      const source=q("configLiters");
      const sourceUnit=q("configVolumeUnit");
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
        if(sourceUnit.value!==draftUnit){sourceUnit.value=draftUnit;sourceUnit.dispatchEvent(new window.Event("change",{bubbles:true}));}
        if(Math.abs(liters-units.liters)>Number.EPSILON*Math.max(1,liters,units.liters)*4){
          source.value=String(units.litersToDisplayVolume(liters,draftUnit));
          source.dispatchEvent(new window.Event("input",{bubbles:true}));
          source.dispatchEvent(new window.Event("change",{bubbles:true}));
        }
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
      const done=addPanelButton(t("apply"),()=>commit(parseDraft()),true);
      done.dataset.volumeApply="true";
    }

export function renderMethodDetail({ node, hint, body, stocks, transfer, cleanup, addPanelButton, t, closePanel }) {
      body.append(node("p", "hint", hint));
      const form = node("section", "nutrition-stock-setup");
      body.append(form);
      for (const control of stocks.manualSetupNodes("method")) transfer(control, form);
      const assignments = node("section", "nutrition-stock-assignment-host");
      form.append(assignments);
      cleanup.push(stocks.mountManualPreparation(assignments));
      addPanelButton(t("apply"), closePanel, true);
    }

export function renderFarmerLiquidDetail({ key, stocks, transfer, cleanup, addPanelButton, t, closePanel }) {
  if (key !== "prepAcid") cleanup.push(stocks.mountFarmerLiquidView(key));
  for (const element of stocks.manualSetupNodes(key)) transfer(element);
  addPanelButton(t("apply"),closePanel,true);
}
