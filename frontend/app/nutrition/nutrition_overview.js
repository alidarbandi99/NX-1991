import { irrigationEstimate } from "./irrigation_estimate.js";
import { reportQuantity } from "./nutrition_report_format.js";
import { byId as q } from "../element_lookup.js";
import { createNutritionCards } from "./nutrition_cards.js";
import { bindPanelKeyboard, createPanelContent } from "./panel.js";
import { createNutritionWaterViews } from "./nutrition_water_view.js";
import { cropKeys, targetKey, isCompact, presentationFor, normalizeNutritionDetail } from "./nutrition_routes.js";
import { createElement as node, createButton, commitControlEdit } from "../dom.js";
import { createNutritionBanks } from "./nutrition_banks.js";
import { createNutritionTranslator } from "../../i18n/nutrition/nutrition.js";
import { parseAssayInput } from "../formatting.js";
import { nutrientTargetLabel } from "./nutrient_display.js";
import { farmerComparisonSections, finalReviewLines, farmerDocumentText } from "./solver_printable.js";
import { renderFarmerReportSection } from "./nutrition_report_view.js";
import { renderNutritionGuide } from "./nutrition_guide.js";
import { renderMethodDetail, renderFarmerLiquidDetail } from "./nutrition_preparation_view.js";
import { makeTextPagesPdf } from "./nutrition_report_pdf.js";
import { nutritionBlocks } from "./nutrition_report_content.js";
import { downloadBlob } from "../download.js";
import { localeDirection } from "../../i18n/runtime.js";
export function mountNutritionOverview({ i18n, shell, solver, water, stocks, openSolverStocks, profiles, editor, units, notifications, history }) {

  const irrigation = irrigationEstimate(water,i18n);
  const root = q("nutritionOverview");
  const panel = q("nutritionDetailPanel");
  const body = q("nutritionDetailBody");
  const workbench = q("nutritionWorkbench");
  const toolbar = root.querySelector(".nutrition-toolbar");
  const backdrop = node("div","nutrition-popup-backdrop");
  backdrop.hidden = true;
  backdrop.setAttribute("aria-hidden","true");
  panel.before(backdrop);
  backdrop.addEventListener("click", () => closePanel());
  const t = createNutritionTranslator(i18n);
  const { cleanup, transfer, restore: restoreContent } = createPanelContent(body);
  bindPanelKeyboard(panel, closePanel);
  function restore() {
    checkReport = () => {};
    restoreContent();
  }
  let pendingNotice = "";
  let running = false;
  let scheduled = false;
  let reportRevision = 0;
  let checkReport = () => {};
  const refresh = createNutritionCards({
    q, root, panel, shell, stocks, units, solver, water, profiles, t, i18n,
    isRunning: () => running,
  });

  function focusCard() {
    if (!returnFocus) return;
    const { action, element } = returnFocus;
    const selector = element ? `[data-target-element="${element}"]` : `[data-nutrition-action="${action}"]`;
    root.querySelector(selector)?.focus({ preventScroll: true });
    returnFocus = null;
  }
  let returnFocus;
  function open(key, notice = "") {
    pendingNotice = notice;
    shell.show("nutrition", { detail: key, scroll: !isCompact(key), replace: !panel.hidden });
  }
  function leaveDetail() {
    reportRevision++;
    restore();
    panel.hidden = true;
    backdrop.hidden = true;
    panel.removeAttribute("data-presentation");
    panel.removeAttribute("role");
    panel.removeAttribute("aria-modal");
    toolbar.hidden = false;
    toolbar.inert = false;
    workbench.hidden = false;
    workbench.inert = false;
    panel.scrollTop = 0;
    root.classList.remove("nutrition-detail-active");
  }
  function calculateFromOverview() {
    open("overview");
    root.querySelector('[data-nutrition-action="calculate"]').click();
  }
  function addPanelButton(label, action, primary = false) {
    const button = createButton(primary ? "btn btn--solver-primary" : "nutrition-choice", label, action);
    body.append(button);
    return button;
  }

  function renderNumericDraft({source, id, label, parse=parseAssayInput, valid, allowBlank=false, error=i18n.t("chemistry.invalidInput")}) {
    const caption=node("label","nutrition-number-label",label);
    const draft=node("input","input-field");
    draft.id=id;
    draft.type="text";
    draft.inputMode="decimal";
    draft.value=source.value;
    caption.htmlFor=id;
    const feedback=node("p","hint");
    feedback.setAttribute("aria-live","polite");
    body.append(caption,draft,feedback);
    const confirm=()=>{
      const blank=draft.value.trim()==="";
      const value=parse(draft.value);
      if((blank&&!allowBlank)||(!blank&&(!Number.isFinite(value)||!valid(value)))){
        feedback.textContent=error;
        draft.setAttribute("aria-invalid","true");
        return;
      }
      source.value=blank?"":String(parseAssayInput(draft.value));
      commitControlEdit(source);
      closePanel();
    };
    draft.addEventListener("keydown",event=>{if(event.key==="Enter"){event.preventDefault();confirm();}});
    addPanelButton(t("apply"),confirm,true);
    return draft;
  }

  const { renderChoices, renderWaterBank, renderFormulaBank, renderFertilizerBank } = createNutritionBanks({
    q, body, cleanup, closePanel, transfer, addPanelButton, refresh, t, i18n,
    water, solver, shell, profiles, getRevision: () => reportRevision,
  });

  const { renderWater, waterPanels } = createNutritionWaterViews({
    q, body, cleanup, closePanel, transfer, addPanelButton, t, i18n,
    water, solver, shell, stocks, getRevision: () => reportRevision,
  });

  const additionalPanels = {
    ...waterPanels,
    specialist() {
      body.append(node("p","hint",t("specialistHint")));
      for(const [key,hint] of [["advanced","specialistSolverHint"],["chemistry","specialistChemistryHint"],["tankChemistry","specialistTankHint"],["inventory","specialistInventoryHint"],["lot","specialistLotHint"],["residualAcid","residualAcidHint"]]){
        const button=createButton("nutrition-choice", "",()=>open(key));
        button.append(node("strong","",t(key)),node("small","hint",t(hint)));
        body.append(button);
      }
    },
    residualAcid() {
      cleanup.push(irrigation.mount(body,{residualOnly:true,standalonePage:true}));
    },
    tankChemistry() {
      body.append(node("p","hint",t("specialistTankHint")));
      renderFarmerLiquidDetail({key:"temperatureEvidence",stocks,transfer,cleanup,addPanelButton,t,closePanel});
    },
    waterBank: renderWaterBank,
    lot() {
      const card = q("fertLotReview");
      transfer(card);
      card.open = true;
      cleanup.push(() => { card.open = false; });
    },
    newFertilizer() {
      const form = q("fertLabelPanel");
      for (const element of [...form.children]) {
        if (element.tagName !== "SUMMARY" && element.id !== "fertLabelSave") transfer(element);
      }
      const save = addPanelButton(i18n.t("common.save"), async () => {
        save.disabled = true;
        try { if (await editor.saveLabelProduct()) closePanel(); }
        finally { save.disabled = false; }
      }, true);
    },
    nutrientLimits() {
      body.append(node("p", "hint", t("documentedLimits")));
      transfer(q("solverNutrientLimitsTable"));
      addPanelButton(t("apply"), closePanel, true);
    },
    overrides() {
      const caption = t("chooseFixedFertilizer");
      const group = node("div", "nutrition-fixed-bank");
      const label = node("label", "", caption);
      const picker = node("select", "input-field");
      picker.id = "nutritionFixedFertilizer";
      label.htmlFor = picker.id;
      picker.append(new window.Option(i18n.t("common.selectEmpty"), ""));
      for (const item of solver.fixedDoseCatalogue) {
        picker.append(new window.Option(item.label, item.name));
      }
      picker.addEventListener("change", () => {
        const name = picker.value;
        if (!name || !solver.addFixedDoseFertilizer(name)) return;
        picker.value = "";
        const input = [...q("solverFixedTable").querySelectorAll("[data-fixed-for]")].find(field => field.dataset.fixedFor === name);
        if (input) {
          input.scrollIntoView({ block: "nearest" });
          input.focus({ preventScroll: true });
        }
      });
      group.append(label, picker);
      body.append(group);
      solver.setCompactFixedDoseEditor(true);
      cleanup.push(() => solver.setCompactFixedDoseEditor(false));
      transfer(q("solverOverrides"));
      addPanelButton(t("apply"), closePanel, true);
    },
    advanced() {
      transfer(q("solverAcidSimulationReview"));
      transfer(q("solverConfigModel").closest(".solver-model-bar"));
      transfer(q("solverUreaToggle").closest("label"));
      transfer(q("solverConfigRelativeWeighting").closest(".rail-config-grid"));
      transfer(q("solverConfigResetDefaults"));
      addPanelButton(t("apply"), closePanel, true);
    },
    economics() {
      transfer(q("solverEconomics"));
      transfer(q("solverEconomicsResult"));
    },
    prepPlan() {
      if (!solver.lastResult) body.append(node("p","hint",t("noResult")));
      else {
        if (solver.canApplyResult) addPanelButton(i18n.t("nutrition.measurements"), openSolverStocks);
        const result=solver.lastResult,revision=reportRevision;

        const output=node("div","nutrition-printable",t("calculating"));
        body.append(output);
        solver.buildPrintableReport({farmerReport:true,structured:true}).then(report=>{
          if(revision!==reportRevision||solver.lastResult!==result||panel.hidden)return;
          output.replaceChildren();
          const section=report?.document?.sections.find(item=>item.key==="preparation");
          if(section) {
            for(const warning of section.safetyNotices||[])output.append(node("p","nutrition-report-notice",warning));
            renderFarmerReportSection(output,section,i18n.getLocale());
          }
          else output.textContent=t("noResult");
        }).catch(error=>{if(revision===reportRevision){output.textContent=t("noResult");notifications.reportError(error);}});
      }
      addPanelButton(t("close"),()=>open("report"),true);
    },
  };

  let pdfBusy = false;
  async function downloadReport() {
    if (pdfBusy) return;
    const result = solver.lastResult;
    if (!result) { open("formula", t("noResult")); return; }
    pdfBusy = true;
    try {
      const report = await solver.buildPrintableReport({ farmerReport: true, structured: true });
      if (!report?.document || solver.lastResult !== result) return;
      const standalone = irrigation.section();
      if (standalone && !result.delivery_plan?.delivery?.irrigation_acid) report.document.sections.unshift(standalone);
      const locale = i18n.getLocale();
      const blob = await makeTextPagesPdf(farmerDocumentText(report.document), localeDirection(locale) === "rtl", nutritionBlocks(report.document), locale);
      if (solver.lastResult === result && i18n.getLocale() === locale) downloadBlob(blob, "agrinest-nutrilab-nutrition-report.pdf", {attach:true});
    } catch (error) { notifications.reportError(error); }
    finally { pdfBusy = false; }
  }
  function renderFarmerReport() {
    addPanelButton(i18n.t("solver.farmer.downloadPdf"), downloadReport, true);
    if (!solver.lastResult) addPanelButton(t("calculate"), calculateFromOverview, true);
  }

  function renderDetailTitle(key, element) {
    q("nutritionDetailTitle").textContent = element ? nutrientTargetLabel(element) : t(key);
  }

  function prepareDetailPanel(key, element) {
    const compact = isCompact(key);
    panel.dataset.presentation = presentationFor(key);
    panel.hidden = false;
    backdrop.hidden = !compact;
    toolbar.hidden = !compact;
    toolbar.inert = compact;
    workbench.hidden = !compact;
    workbench.inert = true;
    if (compact) {
      panel.setAttribute("role","dialog");
      panel.setAttribute("aria-modal","true");
    }
    root.classList.add("nutrition-detail-active");
    const notice = pendingNotice;
    pendingNotice = "";
    const revision = ++reportRevision;
    panel.dataset.navigationKey = key;
    q("nutritionReturn").hidden = ["cultivation", "waterBank", "fertilizer"].includes(key);
    renderDetailTitle(key, element);
    if(notice)body.append(node("p","nutrition-notice",notice));
    return revision;
  }

  function renderDetail(key) {
    if (key === "temperatureEvidence") { leaveDetail(); refresh(); focusCard(); return; }
    key = normalizeNutritionDetail(key);
    if (key === "overview") { refresh(); focusCard(); return; }
    const element=targetKey(key);
    const revision = prepareDetailPanel(key, element);
    if (element) {
      const source=q("solverTargetsTable").querySelector('input[data-target-key="'+element+'"]');
      renderNumericDraft({source,id:"nutritionTargetDraft",label:nutrientTargetLabel(element),valid:value=>value>=0,allowBlank:true});
    } else if (Object.prototype.hasOwnProperty.call(additionalPanels, key) && typeof additionalPanels[key] === "function") {
      additionalPanels[key]();
    } else if (cropKeys.includes(key)) {
      const source=q("cropFilter-" + key);
      renderChoices(source, { searchable: source.options.length>30 });
    } else if (key === "water") {
      renderWater(revision);
    } else if (key === "formula") {
      renderFormulaBank(revision);
    } else if (key === "fertilizer") {
      renderFertilizerBank();
    }
    else if (key === "targets") {
      transfer(q("solverTargetScaleDown").closest(".actions"));
      transfer(q("solverTargetsTable").closest(".solver-target-wrap"));
      addPanelButton(t("apply"), closePanel, true);
    }
    else renderSecondaryDetail(key);
    if(["advanced","chemistry","tankChemistry","inventory","lot","residualAcid"].includes(key)){
      const back=createButton("nutrition-choice",t("specialist"),()=>open("specialist"));
      body.prepend(back);
    }
    q("nutritionDetailTitle").tabIndex = -1;
    const entry = element?"nutritionTargetDraft":null;
    (q(entry) || q("nutritionDetailTitle")).focus({ preventScroll: true });
  }
  function renderSecondaryDetail(key) {
    if (key === "method") renderMethodDetail({ q, node, units, i18n, body, stocks, transfer, cleanup, addPanelButton, t, closePanel });
    else if (key === "prepAcid") {
      renderFarmerLiquidDetail({ key, stocks, transfer, cleanup, addPanelButton, t, closePanel });
    } else if(key==="irrigationAcid"){
      const volume=node("div","nutrition-acid-volume");
      const liters=stocks.recipeBatchLiters;
      const label=node("span","",t("volume"));
      const quantity=node("strong","",Number.isFinite(liters)&&liters>0?reportQuantity(liters,"L",i18n.getLocale()):"—");
      quantity.dir="ltr";
      volume.append(label,quantity,node("small","",t("irrigationVolumeSource")));
      body.append(volume);
      renderFarmerLiquidDetail({key:"acid",stocks,transfer,cleanup,addPanelButton,t,closePanel});
    } else if (key === "guide") {
      renderNutritionGuide(body, i18n.getLocale(), t);
    } else if (key === "history") {
      const card = q("solverHistoryCard");
      const wasOpen = card.open;
      const settings=card.querySelector(".nutrition-history-settings");
      const wasSettingsOpen=settings.open;
      transfer(card);
      card.open=true;
      settings.open=false;
      settings.id="nutritionHistoryInlineSettings";
      const bar=node("div","nutrition-history-toolbar");
      const count=node("div","nutrition-history-total",i18n.t("history.title"));
      transfer(q("solverHistoryCount"),count);
      const settingsButton=createButton("btn btn--outline",i18n.t("config.settings"));
      settingsButton.setAttribute("aria-controls",settings.id);
      settingsButton.setAttribute("aria-expanded","false");
      settingsButton.addEventListener("click",()=>{
        settings.open=!settings.open;
        settingsButton.setAttribute("aria-expanded",String(settings.open));
      });
      bar.append(count,settingsButton);
      card.prepend(bar);
      const historyDetail = node("div", "nutrition-history-detail");
      body.append(historyDetail);
      cleanup.push(history.mountInlineDetail(historyDetail));
      void history.refresh();
      cleanup.push(()=>{bar.remove();card.open=wasOpen;settings.open=wasSettingsOpen;settings.removeAttribute("id");});
    } else if (key === "report") {
      renderFarmerReport();
    } else if(key==="comparison"){
      if (!solver.lastResult) body.append(node("p", "hint", t("noResult")));
      else {
        for(const section of farmerComparisonSections(solver.lastResult,i18n.t,i18n.getLocale()))
          renderFarmerReportSection(body,section,i18n.getLocale());
        const warnings=finalReviewLines(solver.lastResult,i18n.t,i18n.getLocale());
        if(warnings.length)renderFarmerReportSection(body,{key:"warnings",title:i18n.t("solver.farmer.warnings"),lines:warnings,expandable:true},i18n.getLocale());
        const nominal=node("details","nutrition-report-section nutrition-legacy-comparison");
        nominal.append(node("summary","",i18n.t("solver.farmer.nominalDiagnostics")));
        body.append(nominal);
        transfer(q("solverTargetsResultsTable").closest(".solver-panel"),nominal);
      }
    } else if(key==="inventory"||key==="chemistry"){
      const section=q(key==="inventory"?"solverInventory":"solverSolutionChemistry");
      body.append(node("p", "hint", t(key === "inventory" ? "verifiedUncertainty" : "documentedChemistry")));
      transfer(section);
      addPanelButton(t("apply"), closePanel, true);
    }
  }
  function closePanel() {
    shell.back("nutrition");
  }
  q("nutritionReturn").addEventListener("click", closePanel);

  root.addEventListener("click",async event => {
    const key = event.target.closest("[data-nutrition-action]")?.dataset.nutritionAction;
    if (!key) return;
    if (key === "report") { await downloadReport(); return; }
    if (key === "calculate") {
      if (running) return;
      if(!Object.values(solver.targets).some(Number.isFinite)){open("formula",t("chooseFormulaFirst"));return;}
      const automatic = q("solverAutoRecommend").checked;
      if(!automatic&&!solver.allowedFertilizers.length){open("fertilizer",t("chooseFertilizerFirst"));return;}
      running = true;
      refresh();
      let result;
      try { result = await solver.runSolve({ allowAutoApply:false, includeDelivery:true, balanceFarmerDraft:true, ensureAutomaticSelection:automatic }); }
      finally { running = false; refresh(); }
      // Calculation stays on the workbench. Report is opened only by its own action.
      if (result && result === solver.lastResult && shell.isActive("nutrition")) refresh();
    } else {
      const elementKey = event.target.closest("[data-target-element]")?.dataset.targetElement;
      returnFocus = { action: key, element: elementKey };
      open(elementKey ? "target-" + elementKey : normalizeNutritionDetail(key));
    }
  });
  function queueRefresh() {
    if (scheduled || (!shell.isActive("nutrition") && panel.hidden)) return;
    scheduled = true;
    window.requestAnimationFrame(()=>{ scheduled = false; checkReport(); refresh(); });
  }
  const observer = new window.MutationObserver(queueRefresh);
  for (const id of ["profileSelect","solverTargetsTable","solverAllowedCount","solverOverrideSummary","solverTargetsResultsTable","profileName","cropProfileFilters","waterProfileSelect"]) {
    const target = q(id);
    if (target) observer.observe(target,{ childList:true,subtree:true,characterData:true });
  }
  // Only edits inside Nutrition-owned workspace roots can refresh this view.
  // Transferred controls live inside its detail panel while it is open.
  const ownerRoots = document.querySelectorAll('[data-workspace-owner="nutrition"], [data-module-name="nutrition"]');
  const onOwnerEdit = event => {
    if (!root.contains(event.target) || panel.contains(event.target)) queueRefresh();
  };
  for (const ownerRoot of ownerRoots) {
    ownerRoot.addEventListener("input", onOwnerEdit);
    ownerRoot.addEventListener("change", onOwnerEdit);
  }
  i18n.onLocaleChange(() => {
    if (panel.hidden) { queueRefresh(); return; }
    const key = panel.dataset.navigationKey;
    renderDetailTitle(key, targetKey(key));
    // Rebuild computed report views from the current result so all text and
    // export callbacks use the new locale. Keep numeric draft editors intact.
    if ([...cropKeys, "formula", "water", "ro", "waterBank", "method", "fertilizer", "overrides", "guide", "report", "comparison", "waterBreakdown", "prepPlan", "specialist", "irrigationAcid", "prepAcid", "tankChemistry", "residualAcid", "history"].includes(key)) {
      restore();
      renderDetail(key);
    }
  });
  return { refresh, renderDetail, leaveDetail };
}

