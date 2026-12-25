import { svgNode } from "../graphics.js";
import { createElement as node, createButton } from "../dom.js";
import { elements, cropKeys } from "./nutrition_routes.js";
import { parseAssayInput, formatDisplayList, formatLocalizedNumber } from "../formatting.js";
import { nutrientSymbol } from "./nutrient_display.js";
import { reportDose } from "./nutrition_report_format.js";

function icon(symbol) {
  const svg = svgNode("svg");
  svg.setAttribute("class", "dash-icon");
  svg.setAttribute("aria-hidden", "true");
  const use = svgNode("use");
  use.setAttribute("href", "#" + symbol);
  svg.append(use);
  return svg;
}

export function createNutritionCards({
  q, root, panel, shell, stocks, units, solver, water, profiles, t, i18n, isRunning,
}) {
  const sectionRoot = q("nutritionSections");
  const number = value => formatLocalizedNumber(value, i18n.getLocale(), {maximumFractionDigits:6,useGrouping:false});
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
    const button = createButton("nutrition-tile nutrition-" + tone);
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

  function renderSolution(setup) {
    const solution = section("solutionGroup").grid;
    const scopes = setup?.mode === "direct" || !setup ? ["direct"] : Object.keys(setup.tanks || {});
    const selected = scopes.filter(id => setup?.water_acid_advice?.[id]?.chemical);
    tile(solution,"prepAcid","gold","nutrition-prep-acid",selected.length ? selected.map(id=>id==="direct" ? t("method") : id).join(" · ") : t("tankAcidHint"));
    tile(solution,"irrigationAcid","gold","home-drop",setup?.irrigation_acid?.chemical || t("irrigationAcidHint"));
  }
  function renderPreparationMethod(grid, setup) {
    const mode = q("stockDeliveryMode");
    const directVolume=formatLocalizedNumber(units.litersToDisplayVolume(units.liters), i18n.getLocale(), {maximumFractionDigits:2,useGrouping:true})+" "+units.getVolumeUnitDefinition().symbol;
    const summary=setup?.mode ? mode.selectedOptions[0]?.textContent + (setup.mode === "direct" ? " · "+directVolume : " · " + number(Object.keys(setup.tanks || {}).length) + " · " + t("volume") + ": " + directVolume) : (setup ? t("methods") : i18n.t("stock.mode.direct")+" · "+directVolume);
    tile(grid,"method","aqua","nutrition-tanks",summary);
  }
  function renderTargetCards() {
    const target = section("targets");
    target.heading.append(node("small","nutrition-unit","mg/L"));
    const edit = createButton("nutrition-edit",t("edit") + " ›");
    edit.dataset.nutritionAction = "targets";
    target.heading.append(edit);
    target.grid.classList.add("nutrition-targets");
    for (const [index,key] of elements.entries()) {
      const card = createButton("nutrition-target nutrition-target-" + index % 6);
      card.dataset.nutritionAction = "targets";
      card.dataset.targetElement = key;
      const input = q("solverTargetsTable").querySelector('input[data-target-key="' + key + '"]');
      const value = input?.getAttribute("aria-invalid") === "true" ? null : (input ? input.value.trim() || null : solver.targets[key]);
      const numeric = parseAssayInput(value);
      const display = value == null ? "—" : Number.isFinite(numeric) ? formatLocalizedNumber(numeric, i18n.getLocale(), { maximumSignificantDigits: 4, useGrouping: false }) : value;
      card.append(node("b","",nutrientSymbol(key)),node("strong","",display));
      if (value != null) card.title = String(value) + " mg/L";
      target.grid.append(card);
    }
  }
  function refresh() {
    const running = isRunning();
    if (!shell.isActive("nutrition") || !panel.hidden) return;
    function refreshToolbar(){
    root.querySelectorAll("[data-nutrition-text]").forEach(el => { el.textContent = t(el.dataset.nutritionText); });
    root.querySelectorAll("[data-nutrition-label]").forEach(el => el.setAttribute("aria-label",t(el.dataset.nutritionLabel)));
    const status=root.querySelector("[data-nutrition-status]");
    status.textContent=t("workspace")+" · "+t(running?"calculating":solver.lastResult?"calculated":"uncalculated");
    status.parentElement.dataset.state=running?"running":solver.lastResult?"available":"empty";
    root.querySelector('[data-nutrition-action="calculate"]').disabled = running;
    }
    refreshToolbar();
    const active = document.activeElement;
    // A running selection must not lose focus when the live table refreshes.
    const activeRow = sectionRoot.contains(active) ? active.dataset.nutritionAction : null;
    const activeTarget = active?.dataset?.targetElement;
    sectionRoot.replaceChildren();
    const first = section("waterGroup").grid;
    function renderWaterTiles(){
    const waterSelect = q("waterProfileSelect");
    const selectedWater = waterSelect.selectedOptions[0];
    const waterName = q("waterProfileName").value.trim() || (!selectedWater?.value || selectedWater.value === "default.yml" ? t("newWaterAnalysis") : selectedWater.textContent);
    tile(first,"water","aqua","home-drop",waterName || t("waterHint"));
    tile(first,"ro","aqua","home-compare",(water.osmosisPercent == null ? "—" : number(water.osmosisPercent) + "% RO") + " · " + i18n.t("water.roAnalysis") + ": " + (q("useMeasuredRo").checked ? t("on") : t("off")));
    }
    renderWaterTiles();
    renderCrop(section("cropGroup").grid);
    const formula = section("formulaGroup").grid;
    const setup = (() => { try { return stocks.attachment; } catch { return null; } })();
    renderPreparationMethod(formula, setup);
    const bank = profiles.formulaBank;
    const matched = bank.filter(profile => profile.matches).length;
    const counts = matched === bank.length ? number(matched) : number(matched) + " / " + number(bank.length);
    tile(formula,"formula","green","icon-recipe",profiles.loadedSolutionName || counts);
    function renderFertilizerTile(){
    const selectedFertilizers=[...q("solverAllowedFertilizers").querySelectorAll('[aria-selected="true"] .nutrition-fertilizer-name')].map(el=>el.textContent);
    const count=solver.allowedFertilizers.length;
    const fertilizerSummary=number(count)+" / "+number(solver.fertilizerCount)+" "+t("fertilizers");
    tile(formula,"fertilizer","gold","home-flask",t(q("solverAutoRecommend").checked ? "smartChoice" : "manualChoice") + " · " + (selectedFertilizers.length ? formatDisplayList(selectedFertilizers.slice(0,2), i18n.getLocale())+(count>2?" +"+number(count-2):"")+" · "+fertilizerSummary : fertilizerSummary));
    }
    renderFertilizerTile();
    tile(formula, "economics", "gold", "home-flask", i18n.t("solver.economicsTitle"));
    tile(formula, "overrides", "purple", "cl-sliders", q("solverOverrideSummary").textContent || "—");
    tile(formula, "nutrientLimits", "purple", "cl-sliders", t("limitsHint"));
    renderSolution(setup);
    renderTargetCards();
    const specialist = node("div","nutrition-grid nutrition-specialist-entry");
    tile(specialist,"specialist","purple","cl-sliders",t("specialistHint"));
    sectionRoot.append(specialist);
    const resultBox=root.querySelector("[data-nutrition-calculation-result]");
    resultBox.replaceChildren();
    resultBox.hidden=running||!solver.lastResult;
    if(!resultBox.hidden){
      resultBox.append(node("h3","",t("calculationResult")));
      const result=solver.lastResult;
      const materials=new Map(solver.fixedDoseCatalogue.map(item=>[item.name,item]));
      const delivery=result.delivery_plan?.ingredients||[];
      const doses=node("div","nutrition-calculation-doses");
      for(const row of result.fertilizers||[]){
        if(!(row.grams>0))continue;
        const item=delivery.find(dose=>dose.name===row.name);
        const material=materials.get(row.name);
        const unit=item?.unit||(material?.liquid===true?"mL":material?.liquid===false?"g":"—"), amount=item?.recipe_amount??row.grams;
        const quantity=reportDose(amount,unit,i18n.getLocale());
        const line=node("div","nutrition-calculation-dose");
        line.append(node("span","",material?.label||row.name),node("strong","",quantity));
        doses.append(line);
      }
      resultBox.append(doses);
      if(!solver.canApplyResult)resultBox.append(node("p","hint",i18n.t("solver.farmer.expertNote")));
    }
    if (activeRow) sectionRoot.querySelector(activeTarget
      ? `[data-target-element="${activeTarget}"]`
      : `[data-nutrition-action="${activeRow}"]`)?.focus({ preventScroll: true });
  }
  return refresh;
}
