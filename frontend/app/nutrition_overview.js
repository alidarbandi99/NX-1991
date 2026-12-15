import { createNutritionWaterViews, laboratoryLinks } from "./nutrition_water_view.js";
import { elements, cropKeys, targetKey, isCompact, presentationFor, normalizeNutritionDetail } from "./nutrition_routes.js";
import { createElement as node, createButton } from "./dom.js";
import { createNutritionBanks } from "./nutrition_banks.js";
import { createNutritionTranslator } from "../i18n/nutrition.js";
import { parseAssayInput } from "./formatting.js";
import { farmerComparisonSections, finalReviewLines } from "./solver_printable.js";
import { renderFarmerDocument, renderFarmerReportSection } from "./nutrition_report_view.js";
import { renderNutritionGuide } from "./nutrition_guide.js";
import { renderMethodDetail, renderFarmerLiquidDetail } from "./nutrition_preparation_view.js";
import { addNutritionReportActions } from "./nutrition_report_actions.js";
const q = id => document.getElementById(id);
function icon(symbol) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", "dash-icon");
  svg.setAttribute("aria-hidden", "true");
  const use = document.createElementNS(svg.namespaceURI, "use");
  use.setAttribute("href", "#" + symbol);
  svg.append(use);
  return svg;
}



export function mountNutritionOverview({ i18n, shell, solver, water, stocks, profiles, editor, units, notifications, history, onLabIndustrialReview, onIndustrialPreparation }) {
  const root = q("nutritionOverview");
  const sectionRoot = q("nutritionSections");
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
  let moved = [];
  let cleanup = [];
  let industrialSelected = false;
  const currentRoutes = () => [t("manualFarmerReport"), t("industrialPreparation")];
  const currentRoute = () => currentRoutes()[Number(industrialSelected)];
  function enterIndustrial() {
    if (solver.canReviewLabResult) { void onLabIndustrialReview(); return true; }
    if (!solver.canApplyResult) return false;
    void onIndustrialPreparation();
    return true;
  }
  let pendingNotice = "";
  let running = false;
  let scheduled = false;
  let reportRevision = 0;
  let checkReport = () => {};
  function section(title) {
    const panel = node("section", "nutrition-panel");
    const heading = node("h3");
    heading.append(node("span","nutrition-text",t(title)));
    const grid = node("div","nutrition-grid");
    panel.append(heading,grid);
    sectionRoot.append(panel);
    return { heading, grid };
  }
  function tile(grid, key, tone, symbol, summary) {
    const button = node("button","nutrition-tile nutrition-" + tone);
    button.type = "button";
    button.dataset.nutritionAction = key;
    const badge = node("span","nutrition-icon");
    badge.append(icon(symbol));
    const labels = node("span","nutrition-label");
    labels.append(node("strong","nutrition-text",t(key)),node("small","nutrition-text",summary));
    const chevron=node("span","nutrition-chevron","›");
    chevron.setAttribute("aria-hidden","true");
    button.append(badge,labels,chevron);
    grid.append(button);
  }
  const cultivationUnset = () => t("notSelected");
  function renderCrop(crop) {
    for (const [index, key] of cropKeys.entries()) {
      const field = q("cropFilter-" + key);
      tile(crop, key, ["green", "gold", "green", "purple"][index],
        ["home-sprout", "home-layers", "home-leaf", "cl-calendar"][index],
        key === "cultivation" && !field?.value ? cultivationUnset() : field?.selectedOptions[0]?.textContent || "—");
    }
  }

  function focusCard() {
    if (!returnFocus) return;
    const { action, element } = returnFocus;
    const selector = element ? `[data-target-element="${element}"]` : `[data-nutrition-action="${action}"]`;
    root.querySelector(selector)?.focus({ preventScroll: true });
    returnFocus = null;
  }
  let returnFocus;
  function renderSolution() {
    const solution = section("solutionGroup").grid;
    const setup = (() => { try { return stocks.attachment; } catch { return null; } })();
    const scopes = setup?.mode === "direct" || !setup ? ["direct"] : Object.keys(setup.tanks || {});
    const selected = scopes.filter(id => setup?.water_acid_advice?.[id]?.chemical);
    tile(solution,"prepAcid","gold","nutrition-prep-acid",selected.length ? selected.map(id=>id==="direct" ? t("method") : id).join(" · ") : "—");
  }
  function renderPreparationMethod(grid) {
    const setup = (() => { try { return stocks.attachment; } catch { return null; } })();
    const mode = q("stockDeliveryMode");
    const directVolume=units.formatVolumeValue(units.litersToDisplayVolume(units.liters))+" "+units.getVolumeUnitDefinition().symbol;
    const summary=setup?.mode ? mode.selectedOptions[0]?.textContent + (setup.mode === "direct" ? " · "+directVolume : " · " + Object.keys(setup.tanks || {}).length + " · " + t("volume") + ": " + directVolume) : (setup ? t("methods") : i18n.t("stock.mode.direct")+" · "+directVolume);
    tile(grid,"method","aqua","nutrition-tanks",summary);
  }
  function renderTargetCards() {
    const target = section("targets");
    target.heading.append(node("small","nutrition-unit","mg/L"));
    const edit = node("button","nutrition-edit",t("edit") + " ›");
    edit.type = "button";
    edit.dataset.nutritionAction = "targets";
    target.heading.append(edit);
    target.grid.classList.add("nutrition-targets");
    for (const [index,key] of elements.entries()) {
      const card = node("button","nutrition-target nutrition-target-" + index % 6);
      card.type = "button";
      card.dataset.nutritionAction = "targets";
      card.dataset.targetElement = key;
      const input = q("solverTargetsTable").querySelector('input[data-target-key="' + key + '"]');
      const value = input?.getAttribute("aria-invalid") === "true" ? null : (input ? input.value.trim() || null : solver.targets[key]);
      const numeric = parseAssayInput(value);
      const display = value == null ? "—" : Number.isFinite(numeric) ? new Intl.NumberFormat(i18n.getLocale(), { maximumSignificantDigits: 4, useGrouping: false }).format(numeric) : value;
      card.append(node("b","",key === "N_total" ? "N" : key),node("strong","",display));
      if (value != null) card.title = String(value) + " mg/L";
      target.grid.append(card);
    }
  }
  function refresh() {
    if (!shell.isActive("nutrition") || !panel.hidden) return;
    root.querySelectorAll("[data-nutrition-text]").forEach(el => { el.textContent = t(el.dataset.nutritionText); });
    root.querySelectorAll("[data-nutrition-label]").forEach(el => el.setAttribute("aria-label",t(el.dataset.nutritionLabel)));
    const status=root.querySelector("[data-nutrition-status]");
    status.textContent=t("workspace")+" · "+t(running?"calculating":solver.lastResult?"calculated":"uncalculated");
    status.parentElement.dataset.state=running?"running":solver.lastResult?"available":"empty";
    root.querySelector('[data-nutrition-action="calculate"]').disabled = running;
    const active = document.activeElement;
    // A running selection must not lose focus when the live table refreshes.
    const activeRow = sectionRoot.contains(active) ? active.dataset.nutritionAction : null;
    const activeTarget = active?.dataset?.targetElement;
    sectionRoot.replaceChildren();
    const first = section("waterGroup").grid;
    const waterSelect = q("waterProfileSelect");
    const selectedWater = waterSelect.selectedOptions[0];
    const waterName = q("waterProfileName").value.trim() || (!selectedWater?.value || selectedWater.value === "default.yml" ? t("newWaterAnalysis") : selectedWater.textContent);
    tile(first,"water","aqua","home-drop",waterName || t("waterHint"));
    tile(first,"ro","aqua","home-compare",(water.osmosisPercent == null ? "—" : String(water.osmosisPercent) + "% RO") + " · " + i18n.t("water.roAnalysis") + ": " + (q("useMeasuredRo").checked ? t("on") : t("off")));
    renderCrop(section("cropGroup").grid);
    const formula = section("formulaGroup").grid;
    renderPreparationMethod(formula);
    tile(formula,"formula","green","icon-recipe",profiles.loadedSolutionName || String(profiles.formulaBank.length));
    const selectedFertilizers=[...q("solverAllowedFertilizers").querySelectorAll('[aria-selected="true"] .nutrition-fertilizer-name')].map(el=>el.textContent);
    const count=solver.allowedFertilizers.length;
    const fertilizerSummary=count+" / "+solver.fertilizerCount+" "+t("fertilizers");
    tile(formula,"fertilizer","gold","home-flask",t(q("solverAutoRecommend").checked ? "smartChoice" : "manualChoice") + " · " + (selectedFertilizers.length ? selectedFertilizers.slice(0,2).join("، ")+(count>2?" +"+(count-2):"")+" · "+fertilizerSummary : fertilizerSummary));
    tile(formula, "economics", "gold", "home-flask", "—");
    tile(formula, "overrides", "purple", "cl-sliders", q("solverOverrideSummary").textContent || "—");
    renderSolution();
    const output = section("output").grid;
    tile(output, "output", "aqua", "home-expand", currentRoute());
    renderTargetCards();
    // Scientific controls are executed by the existing solver. Specialist
    // inputs are reached via Settings; computed views belong to the report.
    if (activeRow) sectionRoot.querySelector(activeTarget
      ? `[data-target-element="${activeTarget}"]`
      : `[data-nutrition-action="${activeRow}"]`)?.focus({ preventScroll: true });
  }
  function restore() {
    checkReport = () => {};
    for (const reset of cleanup.splice(0).reverse()) reset();
    for (const { element, placeholder, hidden } of moved.reverse()) {
      placeholder.replaceWith(element);
      if (hidden) element.classList.add("is-hidden");
    }
    moved = [];
    body.replaceChildren();
  }
  function transfer(element, destination = body) {
    if (!element || moved.some(entry => entry.element === element)) return;
    const placeholder = document.createComment("nutrition original position");
    const hidden = element.classList.contains("is-hidden");
    element.before(placeholder);
    element.classList.remove("is-hidden");
    destination.append(element);
    moved.push({ element, placeholder, hidden });
  }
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
      source.dispatchEvent(new window.Event("input",{bubbles:true}));
      source.dispatchEvent(new window.Event("change",{bubbles:true}));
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
    water, shell, stocks, getRevision: () => reportRevision,
  });

  const additionalPanels = {
    ...waterPanels,
    waterBank: renderWaterBank,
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
      for (const id of ["solverSoilContext", "solverTissueContext", "solverAcidSimulationReview"]) transfer(q(id));
      transfer(q("solverConfigModel").closest(".solver-model-bar"));
      transfer(q("solverUreaToggle").closest("label"));
      transfer(q("solverConfigRelativeWeighting").closest(".rail-config-grid"));
      transfer(q("solverConfigResetDefaults"));
      addPanelButton(t("apply"), closePanel, true);
    },
    output() {
      for (const value of [false, true]) {
        const button = addPanelButton(currentRoutes()[Number(value)], () => {
          industrialSelected = value;
          closePanel();
        });
        button.setAttribute("aria-pressed", String(industrialSelected === value));
      }
    },
    economics() {
      transfer(q("solverEconomics"));
      transfer(q("solverEconomicsResult"));
    },
    prepPlan() {
      if (!solver.lastResult) body.append(node("p","hint",t("noResult")));
      else {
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

  function renderFarmerReport(revision) {
      if (!solver.lastResult) {
        body.append(node("p","hint",t("noResult")), node("p","hint",t("automaticChecks")));
        const calculate=node("button","btn btn--solver-primary",t("calculate"));calculate.type="button";
        calculate.addEventListener("click",calculateFromOverview);body.append(calculate);
      } else {
        const result = solver.lastResult;
        const reportContent = node("section","nutrition-report-content");
        const output = node("article","nutrition-printable",t("calculating"));
        reportContent.append(output);
        body.append(reportContent);
        solver.buildPrintableReport({ farmerReport: true, structured: true }).then(report => {
          if (revision !== reportRevision || panel.hidden || solver.lastResult !== result) return;
          if (!report?.document) { output.textContent=t("noResult"); return; }
          renderFarmerDocument(output,report.document,i18n.getLocale());
          const text=report.text;
          const current = () => revision === reportRevision && !panel.hidden && solver.lastResult === result;
          const commands = node("div", "nutrition-report-actions");
          for (const key of ["comparison", "waterBreakdown", "prepPlan"]) {
            const button = createButton("btn btn--outline", t(key), () => open(key));
            button.dataset.reportDetail = key;
            commands.append(button);
          }
          addNutritionReportActions({commands,text,model:report.document,i18n,notifications,current,copyLabel:t("copy")});
          body.insertBefore(commands, reportContent);
          const diagnostics=output.querySelector("[data-report-diagnostics]");
          if(diagnostics&&result.nutrient_diagnostics?.inventory_uncertainty)transfer(q("solverInventoryResult"),diagnostics);
          checkReport = () => {
            if (current()) return;
            commands.remove();output.textContent = t("noResult");
          };
          const industrial = node("label", "toggle");
          const toggle = node("input");
          toggle.type = "checkbox";
          toggle.setAttribute("role", "switch");
          toggle.disabled = !(solver.canReviewLabResult || solver.canApplyResult);
          toggle.addEventListener("change", () => {
            if (!toggle.checked || solver.lastResult !== result) return;
            toggle.checked = false;
            enterIndustrial();
          });
          industrial.append(toggle, node("span", "", i18n.t("tissue.industrialReview")));
          if (industrialSelected) body.insertBefore(industrial,reportContent);
        }).catch(error => {
          if (revision === reportRevision && !panel.hidden) {
            output.textContent = String(error.message || error);
            notifications.reportError(error,i18n.t("errors.copyFailed"));
          }
        });
      }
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
    q("nutritionDetailTitle").textContent = element ? (element==="N_total"?"N":element)+" (mg/L)" : t(key);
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
      renderNumericDraft({source,id:"nutritionTargetDraft",label:(element==="N_total"?"N":element)+" (mg/L)",valid:value=>value>=0,allowBlank:true});
    } else if (additionalPanels[key]) {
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
    else renderSecondaryDetail(key, revision);
    q("nutritionDetailTitle").tabIndex = -1;
    const entry = element?"nutritionTargetDraft":null;
    (q(entry) || q("nutritionDetailTitle")).focus({ preventScroll: true });
  }
  function renderSecondaryDetail(key, revision) {
    if (key === "method") renderMethodDetail({ q, node, units, i18n, body, stocks, transfer, cleanup, addPanelButton, t, closePanel });
    else if (key === "prepAcid") {
      renderFarmerLiquidDetail({ key, stocks, transfer, cleanup, addPanelButton, t, closePanel });
    } else if (key === "guide") {
      renderNutritionGuide(body, i18n.getLocale(), t);
    } else if (key === "history") {
      const card = q("solverHistoryCard");
      const wasOpen = card.open;
      transfer(card);
      card.open = true;
      const historyDetail = node("div", "nutrition-history-detail");
      body.append(historyDetail);
      cleanup.push(history.mountInlineDetail(historyDetail));
      void history.refresh();
      cleanup.push(() => { card.open = wasOpen; });
    } else if (key === "report") {
      renderFarmerReport(revision);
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
  panel.addEventListener("keydown", event => {
    if (event.defaultPrevented || event.target.closest("dialog[open]")) return;
    if (event.key === "Escape" && !event.repeat) { event.preventDefault(); shell.back("nutrition"); }
    if (event.key === "Tab" && panel.getAttribute("aria-modal")==="true") {
      const focusable=[...panel.querySelectorAll("button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex='0']")].filter(el=>el.getClientRects().length&&!el.closest("[hidden]"));
      if (!focusable.length) return;
      if (event.shiftKey && (document.activeElement===focusable[0] || !focusable.includes(document.activeElement))) { event.preventDefault(); focusable.at(-1).focus(); }
      else if (!event.shiftKey && document.activeElement===focusable.at(-1)) { event.preventDefault(); focusable[0].focus(); }
    }
  });
  function closePanel() {
    shell.back("nutrition");
  }
  q("nutritionReturn").addEventListener("click", closePanel);

  root.addEventListener("click",async event => {
    const key = event.target.closest("[data-nutrition-action]")?.dataset.nutritionAction;
    if (!key) return;
    if (key === "calculate") {
      if (running) return;
      if(!solver.hasWueDraft&&!Object.entries(solver.targets).some(([k,v])=>!["Na","Cl"].includes(k)&&Number.isFinite(v))){open("formula",t("chooseFormulaFirst"));return;}
      const automatic = q("solverAutoRecommend").checked;
      if(!automatic&&!solver.allowedFertilizers.length){open("fertilizer",t("chooseFertilizerFirst"));return;}
      running = true;
      refresh();
      let result;
      try { result = await solver.runSolve({ allowAutoApply:false, includeDelivery:true, balanceFarmerDraft:true, ensureAutomaticSelection:automatic }); }
      finally { running = false; refresh(); }
      if (result && result === solver.lastResult && shell.isActive("nutrition")) {
        if (industrialSelected && enterIndustrial()) return;
        open("report", industrialSelected ? i18n.t("solver.reportStatus.applicationUnverified") : "");
      }
    } else if (key === "checks") {
      open("report");
    } else {
      const elementKey = event.target.closest("[data-target-element]")?.dataset.targetElement;
      returnFocus = { action: key, element: elementKey };
      open(elementKey ? "target-"+elementKey : key === "volume" ? "method" : key);
    }
  });
  function queueRefresh() {
    if (scheduled || (!shell.isActive("nutrition") && panel.hidden)) return;
    scheduled = true;
    window.requestAnimationFrame(()=>{ scheduled = false; checkReport(); refresh(); });
  }
  const observer = new window.MutationObserver(queueRefresh);
  for (const id of ["profileSelect","solverTargetsTable","solverAllowedCount","solverOverrideSummary","solverTargetsResultsTable","profileName","cropProfileFilters","waterProfileSelect"]) {
    observer.observe(q(id),{ childList:true,subtree:true,characterData:true });
  }
  for (const { context } of laboratoryLinks) observer.observe(q(context), { attributes: true, attributeFilter: ["hidden"] });
  document.addEventListener("input",event => { if (!root.contains(event.target) || panel.contains(event.target)) queueRefresh(); });
  document.addEventListener("change",event => { if (!root.contains(event.target) || panel.contains(event.target)) queueRefresh(); });
  i18n.onLocaleChange(() => {
    if (panel.hidden) { queueRefresh(); return; }
    const key = panel.dataset.navigationKey;
    q("nutritionDetailTitle").textContent = targetKey(key)?(targetKey(key)==="N_total"?"N":targetKey(key))+" (mg/L)":t(key);
    // Rebuild computed report views from the current result so all text and
    // export callbacks use the new locale. Keep numeric draft editors intact.
    if ([...cropKeys, "formula", "water", "ro", "waterBank", "method", "output", "fertilizer", "overrides", "guide", "report", "comparison", "waterBreakdown", "prepPlan"].includes(key)) {
      restore();
      renderDetail(key);
    }
  });
  return { refresh, renderDetail, leaveDetail, startIndustrialRecipe() {
    industrialSelected = true;
    open("water");
  } };
}

