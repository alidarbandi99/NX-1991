import { addNutritionReportActions } from "./nutrition_report_actions.js";
import { workspaceHelp } from "./workspace_help.js";
const words = {
  en: ["Nutrition Engine","Manual nutrition · Fertilizer recipes","Recipe workspace","Not calculated","Calculation available","Water & treatment","Water analysis","Enter or load sample","RO & mixing","Not configured","Crop & growth profile","Cultivation","Substrate","Crop","Growth stage","Formula & fertilizer","Formula bank","matching formulas","Fertilizer bank","fertilizers","Solution & preparation","Final volume","Acid & pH","Water temperature","Preparation method","Direct / A/B / multi","Nutrient targets","Edit","Calculate","Report","Checks","Recipe history","No current calculation. Calculate first.","Preparation checks","Analytical uncertainty","Advanced chemistry","Nutrient comparison","Preparation plan","Copy report","Close","Calculating…"],
  fa: ["موتور تغذیه","تغذیه دستی · نسخه کودی","میز کار نسخه","محاسبه نشده","نتیجه محاسبه موجود است","آب و تصفیه","آزمایش آب","ورود یا بارگذاری نمونه","اسمز معکوس و اختلاط","تنظیم نشده","کشت و مرحله رشد","نوع کشت","بستر","گیاه","مرحله رشد","فرمول و کود","بانک فرمول","فرمول منطبق","بانک کود","کود","محلول و آماده‌سازی","حجم نهایی","اسید و pH","دمای آب","روش آماده‌سازی","مستقیم / A/B / چندمخزنی","اهداف عناصر","ویرایش","محاسبه","گزارش","کنترل‌ها","تاریخچه نسخه","ابتدا محاسبه را انجام دهید.","کنترل آماده‌سازی","عدم قطعیت تحلیلی","شیمی پیشرفته","مقایسه عناصر","برنامه آماده‌سازی","کپی گزارش","بستن","در حال محاسبه…"],
  de: ["Nährstoffmotor","Manuelle Ernährung · Düngerrezepte","Rezeptarbeitsplatz","Nicht berechnet","Berechnung vorhanden","Wasser & Aufbereitung","Wasseranalyse","Probe eingeben oder laden","RO & Mischung","Nicht konfiguriert","Kultur & Wachstum","Anbau","Substrat","Pflanze","Wachstumsphase","Formel & Dünger","Formelbank","passende Formeln","Düngerbank","Dünger","Lösung & Vorbereitung","Endvolumen","Säure & pH","Wassertemperatur","Vorbereitungsmethode","Direkt / A/B / Multi","Nährstoffziele","Bearbeiten","Berechnen","Bericht","Prüfungen","Rezeptverlauf","Zuerst berechnen.","Vorbereitungsprüfung","Messunsicherheit","Erweiterte Chemie","Nährstoffvergleich","Vorbereitungsplan","Bericht kopieren","Schließen","Berechnung…"],
  es: ["Motor de nutrición","Nutrición manual · Recetas de fertilizantes","Área de receta","Sin calcular","Cálculo disponible","Agua y tratamiento","Análisis de agua","Introducir o cargar muestra","RO y mezcla","Sin configurar","Cultivo y crecimiento","Cultivo","Sustrato","Planta","Etapa de crecimiento","Fórmula y fertilizante","Banco de fórmulas","fórmulas coincidentes","Banco de fertilizantes","fertilizantes","Solución y preparación","Volumen final","Ácido y pH","Temperatura del agua","Método de preparación","Directo / A/B / multi","Objetivos de nutrientes","Editar","Calcular","Informe","Controles","Historial de recetas","Calcule primero.","Control de preparación","Incertidumbre analítica","Química avanzada","Comparación de nutrientes","Plan de preparación","Copiar informe","Cerrar","Calculando…"],
  nl: ["Voedingsmotor","Handmatige voeding · Mestrecepten","Receptwerkruimte","Niet berekend","Berekening beschikbaar","Water en behandeling","Wateranalyse","Monster invoeren of laden","RO en mengen","Niet ingesteld","Teelt en groei","Teelt","Substraat","Gewas","Groeifase","Formule en meststof","Formulebank","passende formules","Meststoffenbank","meststoffen","Oplossing en bereiding","Eindvolume","Zuur en pH","Watertemperatuur","Bereidingsmethode","Direct / A/B / multi","Voedingsdoelen","Bewerken","Berekenen","Rapport","Controles","Receptgeschiedenis","Bereken eerst.","Bereidingscontrole","Meetonzekerheid","Geavanceerde chemie","Voedingsvergelijking","Bereidingsplan","Rapport kopiëren","Sluiten","Berekenen…"],
  zh: ["营养引擎","手动营养 · 肥料配方","配方工作区","尚未计算","计算结果可用","水质与处理","水质分析","输入或加载样本","反渗透与混合","未配置","作物与生长","种植方式","基质","作物","生长阶段","配方与肥料","配方库","匹配配方","肥料库","肥料","溶液与配制","最终体积","酸与 pH","水温","配制方式","直接 / A/B / 多罐","营养目标","编辑","计算","报告","检查","配方历史","请先计算。","配制检查","分析不确定性","高级化学","营养比较","配制计划","复制报告","关闭","正在计算…"],
};
const names = ["title","subtitle","workspace","uncalculated","calculated","waterGroup","water","waterHint","ro","notConfigured","cropGroup","cultivation","substrates","crop","stage","formulaGroup","formula","matching","fertilizer","fertilizers","solutionGroup","volume","acid","temperature","method","methods","targets","edit","calculate","report","checks","history","noResult","prepChecks","inventory","chemistry","comparison","prepPlan","copy","close","calculating"];
const elements = ["N_total","P","K","Ca","Mg","S","Fe","Mn","Zn","Cu","B","Mo"];
const cropKeys = ["cultivation","substrates","crop","stage"];
const guidedSteps = ["water", "ro", ...cropKeys, "formula", "fertilizer", "targets", "volume", "acid", "temperature", "method", "report"];
const guideLabels = {
  en:["Previous","Continue","Calculate recipe","Step","Select formula"],
  fa:["مرحله قبل","ادامه","محاسبه نسخه","مرحله","انتخاب فرمول"],
  de:["Zurück","Weiter","Rezept berechnen","Schritt","Formel wählen"],
  es:["Anterior","Continuar","Calcular receta","Paso","Elegir fórmula"],
  nl:["Vorige","Verder","Recept berekenen","Stap","Formule kiezen"],
  zh:["上一步","继续","计算配方","步骤","选择配方"],
};

const q = id => document.getElementById(id);
const node = (tag, cls, value) => {
  const result = document.createElement(tag);
  if (cls) result.className = cls;
  if (value != null) result.textContent = value;
  return result;
};
function icon(symbol) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", "dash-icon");
  svg.setAttribute("aria-hidden", "true");
  const use = document.createElementNS(svg.namespaceURI, "use");
  use.setAttribute("href", "#" + symbol);
  svg.append(use);
  return svg;
}
const extraWords = {
 en:["Advanced options","No matching documented formula. Change filters or enter targets manually.","Load a formula or enter nutrient targets first.","Select available fertilizers first.","Volume presets","Confirm volume"],
 fa:["تنظیمات تخصصی","فرمول مستند منطبق موجود نیست؛ فیلترها را تغییر دهید یا اهداف را دستی وارد کنید.","ابتدا فرمول را بارگذاری کنید یا اهداف عناصر را وارد کنید.","ابتدا کودهای موجود خود را انتخاب کنید.","حجم‌های پیشنهادی","تأیید حجم"],
 de:["Erweiterte Optionen","Keine passende Formel. Filter ändern oder Ziele eingeben.","Zuerst Formel laden oder Ziele eingeben.","Zuerst verfügbare Dünger wählen.","Volumenvorgaben","Volumen bestätigen"],
 es:["Opciones avanzadas","No hay fórmula compatible. Cambie filtros o introduzca objetivos.","Cargue una fórmula o introduzca objetivos.","Seleccione fertilizantes disponibles.","Volúmenes sugeridos","Confirmar volumen"],
 nl:["Geavanceerde opties","Geen passende formule. Wijzig filters of voer doelen in.","Laad een formule of voer doelen in.","Kies beschikbare meststoffen.","Volumevoorstellen","Volume bevestigen"],
 zh:["高级选项","无匹配配方，请更改筛选或手动输入目标。","先载入配方或输入目标。","先选择可用肥料。","预设体积","确认体积"],
};
const panelNames = ["manualTitle", "labs", "mode", "output", "economics", "waterBank", "manualChoice", "smartChoice", "linked", "waitingSample", "off", "apply"];
const panelWords = {
  en: ["Manual nutrition", "Laboratory links", "Fertilizer selection mode", "Delivery route", "Prices and stock", "Water sample bank", "Manual selection", "Automatic suggestions", "Linked", "Waiting for analysis", "Off", "Apply"],
  fa: ["تغذیه دستی", "اتصال آزمایش‌ها", "روش انتخاب کود", "نوع تغذیه و مسیر خروجی", "قیمت و موجودی کود", "بانک نمونه‌های آب", "انتخاب دستی", "پیشنهاد خودکار", "متصل", "در انتظار آزمایش", "خاموش", "تأیید"],
  de: ["Manuelle Ernährung", "Laborverknüpfungen", "Düngerauswahl", "Ausbringung", "Preise und Bestand", "Wasserprobenbank", "Manuelle Auswahl", "Automatische Vorschläge", "Verknüpft", "Analyse ausstehend", "Aus", "Übernehmen"],
  es: ["Nutrición manual", "Vínculos con el laboratorio", "Selección de fertilizantes", "Modo de aplicación", "Precios y existencias", "Banco de muestras de agua", "Selección manual", "Sugerencias automáticas", "Vinculado", "Análisis pendiente", "Desactivado", "Aplicar"],
  nl: ["Handmatige voeding", "Laboratoriumkoppelingen", "Meststofselectie", "Toedieningsroute", "Prijzen en voorraad", "Watermonsterbank", "Handmatige selectie", "Automatische suggesties", "Gekoppeld", "Wacht op analyse", "Uit", "Toepassen"],
  zh: ["手动营养", "实验室关联", "肥料选择方式", "交付方式", "价格和库存", "水样库", "手动选择", "自动推荐", "已关联", "等待分析", "关闭", "应用"],
};

export function mountNutritionOverview({ i18n, shell, solver, water, stocks, profiles, units, notifications, history, onLabIndustrialReview }) {
  const root = q("nutritionOverview");
  const sectionRoot = q("nutritionSections");
  const panel = q("nutritionDetailPanel");
  const body = q("nutritionDetailBody");
  const workbench = q("nutritionWorkbench");
  const shade = q("nutritionShade");
  const t = key => (words[i18n.getLocale()] || words.en)[names.indexOf(key)]
    || (panelWords[i18n.getLocale()] || panelWords.en)[panelNames.indexOf(key)] || key;
  const ex = i => (extraWords[i18n.getLocale()] || extraWords.en)[i];
  let moved = [];
  let cleanup = [];
  const routeLabels = {
    en: ["Manual farmer report", "Industrial preparation"],
    fa: ["گزارش کوددهی دستی کشاورز", "آماده‌سازی صنعتی"],
    de: ["Manueller Düngebericht", "Industrielle Aufbereitung"],
    es: ["Informe de fertilización manual", "Preparación industrial"],
    nl: ["Handmatig bemestingsrapport", "Industriële bereiding"],
    zh: ["手动施肥报告", "工业配制"],
  };
  let industrialSelected = false;
  const currentRoutes = () => routeLabels[i18n.getLocale()] || routeLabels.en;
  const currentRoute = () => currentRoutes()[Number(industrialSelected)];
  function routeSwitch() {
    const labels = currentRoutes();
    const label = node("label", "nutrition-delivery-choice");
    const input = node("input");
    input.type = "checkbox";
    input.setAttribute("role", "switch");
    input.dataset.nutritionOutput = "";
    input.setAttribute("aria-label", labels[1]);
    input.checked = industrialSelected;
    const caption = node("strong", "", labels[Number(industrialSelected)]);
    input.addEventListener("change", () => {
      industrialSelected = input.checked;
      caption.textContent = currentRoute();
      queueRefresh();
    });
    label.append(input, node("span", "", labels[1]), caption);
    return label;
  }
  function enterIndustrial() {
    if (solver.canReviewLabResult) { void onLabIndustrialReview(); return true; }
    if (!solver.canApplyResult) return false;
    q("makeSolverStocks").click();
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
    button.append(badge,labels,node("span","nutrition-chevron","›"));
    grid.append(button);
  }
  function renderCrop(crop) {
    for (const [index, key] of cropKeys.entries()) {
      const field = q("cropFilter-" + key);
      tile(crop, key, ["green", "gold", "green", "purple"][index],
        ["home-sprout", "home-layers", "home-leaf", "home-thermal"][index],
        field?.selectedOptions[0]?.textContent || "—");
    }
  }

  const laboratoryLinks = [
    { control: "soilNutritionEnabled", context: "solverSoilContext", translation: "tissue.soilLink", short: "contextTools.soil", view: "soil", tab: "analysis" },
    { control: "tissueNutritionEnabled", context: "solverTissueContext", translation: "tissue.linkEnabled", short: "contextTools.tissue", view: "tissue", tab: "analysis" },
  ];
  function labStatus(link) {
    if (!q(link.control).checked) return t("off");
    return t(q(link.context).hidden ? "waitingSample" : "linked");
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
    tile(solution,"volume","blue","home-drop",units.formatVolumeValue(units.litersToDisplayVolume(units.liters)) + " " + units.getVolumeUnitDefinition().symbol);
    tile(solution,"acid","purple","home-flask",setup?.irrigation_acid?.target_ph ?? "—");
    const waterTemperature=setup?.carrier_temperature?.temperature_c ?? setup?.irrigation_acid?.water_temperature_c;
    tile(solution,"temperature","gold","home-thermal",waterTemperature == null ? "— °C" : waterTemperature + " °C");
    const mode = q("stockDeliveryMode");
    tile(solution,"method","aqua","home-modules",setup?.mode ? mode.selectedOptions[0]?.textContent : t("methods"));
  }
  function refresh() {
    if (!shell.isActive("nutrition") && panel.hidden) return;
    root.querySelectorAll("[data-nutrition-text]").forEach(el => { el.textContent = t(el.dataset.nutritionText); });
    root.querySelectorAll("[data-nutrition-label]").forEach(el => el.setAttribute("aria-label",t(el.dataset.nutritionLabel)));
    root.querySelector("[data-nutrition-status]").textContent = t("workspace") + " · " + t(running ? "calculating" : solver.lastResult ? "calculated" : "uncalculated");
    root.querySelector('[data-nutrition-action="calculate"]').disabled = running;
    const active = document.activeElement;
    // A running selection must not lose focus when the live table refreshes.
    const activeRow = sectionRoot.contains(active) ? active.dataset.nutritionAction : null;
    const activeTarget = active?.dataset?.targetElement;
    sectionRoot.replaceChildren();
    const first = section("waterGroup").grid;
    const waterSelect = q("waterProfileSelect");
    const waterName = water.selectedProfile ? waterSelect.selectedOptions[0]?.textContent : "";
    tile(first,"water","blue","home-drop",waterName || t("waterHint"));
    tile(first,"ro","aqua","home-drop",water.osmosisPercent == null ? "—" : String(water.osmosisPercent) + "% RO");
    tile(first, "labs", "purple", "home-compare", laboratoryLinks
      .map(link => i18n.t(link.short) + " · " + labStatus(link)).join(" / "));
    renderCrop(section("cropGroup").grid);
    const formula = section("formulaGroup").grid;
    const matching = Array.from(q("profileSelect").options).filter(o => o.value).length;
    tile(formula,"formula","green","icon-recipe",profiles.loadedSolutionName || matching + " " + t("matching"));
    tile(formula,"fertilizer","gold","home-flask",solver.allowedFertilizers.length + " / " + solver.fertilizerCount + " " + t("fertilizers"));
    renderSolution();
    tile(formula, "mode", "aqua", "cl-sliders", t(q("solverAutoRecommend").checked ? "smartChoice" : "manualChoice"));
    tile(section("output").grid, "output", "aqua", "home-expand", currentRoute());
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
      card.append(node("b","",key === "N_total" ? "N" : key),node("strong","",value ?? "—"));
      target.grid.append(card);
    }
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
    shell.show("nutrition", { detail: key, scroll: false, replace: !panel.hidden });
  }
  function leaveDetail() {
    reportRevision++;
    restore();
    panel.hidden = true;
    shade.hidden = true;
    workbench.inert = false;
    panel.scrollTop = 0;
    root.classList.remove("nutrition-detail-active");
  }
  function renderChecks() {
    const choices = [["comparison",()=>open("comparison")],["inventory",()=>open("inventory")],["chemistry",()=>open("chemistry")],["prepPlan",()=>open("prepPlan")]];
    for (const [label,action] of choices) {
      const button = node("button","btn btn--outline",t(label));
      button.type = "button";
      button.addEventListener("click", action);
      body.append(button);
    }
    if (!solver.lastResult) body.append(node("p","hint",t("noResult")));
  }
  function calculateFromOverview() {
    open("overview");
    root.querySelector('[data-nutrition-action="calculate"]').click();
  }
  function renderJourney(key) {
    const bar = q("nutritionJourney");
    const index = guidedSteps.indexOf(key);
    bar.replaceChildren();
    bar.hidden = index < 0;
    if (index < 0) return;
    const labels = guideLabels[i18n.getLocale()] || guideLabels.en;
    const progress = node("progress");
    progress.max = guidedSteps.length;
    progress.value = index + 1;
    progress.setAttribute("aria-label", labels[3]);
    const stepLabel=node("span","nutrition-step-label");
    const number=node("bdi","",new Intl.NumberFormat(i18n.getLocale()).format(index+1)+" / "+new Intl.NumberFormat(i18n.getLocale()).format(guidedSteps.length));
    number.dir="ltr";
    stepLabel.append(labels[3]+" ",number," · "+t(key));
    bar.append(stepLabel, progress);
    const add = (label, action, primary) => {
      const button = node("button", primary ? "btn btn--solver-primary" : "btn btn--outline", label);
      button.type = "button";button.addEventListener("click", action);bar.append(button);
    };
    if(index>0)add(labels[0],()=>open(guidedSteps[index-1]),false);
    if(key==="method")add(labels[2],calculateFromOverview,true);
    else if(index<guidedSteps.length-1)add(labels[1],()=>open(guidedSteps[index+1]),true);
  }
  function addPanelButton(label, action, primary = false) {
    const button = node("button", primary ? "btn btn--solver-primary" : "btn btn--outline", label);
    button.type = "button";
    button.addEventListener("click", action);
    body.append(button);
    return button;
  }

  function renderLaboratoryLinks() {
    const inputs = laboratoryLinks.map(link => {
      const control = q(link.control);
      const toggle = node("input");
      toggle.type = "checkbox";
      toggle.setAttribute("role", "switch");
      toggle.checked = control.checked;
      const label = node("label", "nutrition-lab-option");
      label.append(toggle, node("span", "", i18n.t(link.translation)), node("small", "", labStatus(link)));
      body.append(label);
      addPanelButton(i18n.t(link.short), () => shell.show(link.view, { detail: link.tab }));
      return { toggle, control };
    });
    addPanelButton(t("apply"), () => {
      for (const { toggle, control } of inputs) {
        if (toggle.checked === control.checked) continue;
        control.checked = toggle.checked;
        control.dispatchEvent(new window.Event("change", { bubbles: true }));
      }
      closePanel();
    }, true);
  }

  function renderWaterBank() {
    const source = q("waterProfileSelect");
    const search = node("input", "input-field");
    search.type = "search";
    search.placeholder = i18n.t("editor.searchPlaceholder");
    search.setAttribute("aria-label", search.placeholder);
    const list = node("div", "nutrition-formula-list");
    const render = () => {
      const term = search.value.trim().toLocaleLowerCase();
      list.replaceChildren();
      for (const option of source.options) {
        if (!option.value || !option.textContent.toLocaleLowerCase().includes(term)) continue;
        const button = node("button", "btn btn--outline", option.textContent);
        button.type = "button";
        button.setAttribute("aria-pressed", String(option.selected));
        button.addEventListener("click", () => {
          source.value = option.value;
          source.dispatchEvent(new window.Event("change", { bubbles: true }));
          q("loadWaterProfile").click();
          open("water");
        });
        list.append(button);
      }
      if (!list.childElementCount) list.append(node("p", "hint", i18n.t("home.noSearchResults")));
    };
    search.addEventListener("input", render);
    const watch = new window.MutationObserver(render);
    watch.observe(source, { childList: true, subtree: true });
    cleanup.push(() => watch.disconnect());
    body.append(search, list);
    render();
  }

  function renderMode() {
    const auto = q("solverAutoRecommend");
    for (const value of [false, true]) {
      const button = addPanelButton(t(value ? "smartChoice" : "manualChoice"), () => {
        if (auto.checked !== value) {
          auto.checked = value;
          auto.dispatchEvent(new window.Event("change", { bubbles: true }));
        }
        closePanel();
      });
      button.setAttribute("aria-pressed", String(auto.checked === value));
    }
    transfer(q("solverRecommend"));
    transfer(q("solverRecommendationStatus"));
  }

  const additionalPanels = {
    waterBank: renderWaterBank,
    labs: renderLaboratoryLinks,
    mode: renderMode,
    output() {
      body.append(routeSwitch());
      addPanelButton(t("apply"), closePanel, true);
    },
    economics() {
      const section = q("solverEconomics");
      const wasOpen = section.open;
      transfer(section);
      section.open = true;
      cleanup.push(() => { section.open = wasOpen; });
      transfer(q("solverEconomicsResult"));
    },
    prepPlan() {
      body.append(node("p", "hint", solver.lastResult ? currentRoute() : t("noResult")));
      const button = addPanelButton(t("prepPlan"), () => { closePanel(); enterIndustrial(); }, true);
      button.disabled = !solver.canApplyResult && !solver.canReviewLabResult;
    },
  };

  function renderDetail(key) {
    if (!key || key === "overview") { refresh(); focusCard(); return; }
    panel.hidden = false;
    shade.hidden = false;
    workbench.inert = true;
    root.classList.add("nutrition-detail-active");
    const notice = pendingNotice;
    pendingNotice = "";
    const revision = ++reportRevision;
    panel.dataset.navigationKey = key;
    renderJourney(key);
    q("nutritionDetailTitle").textContent = t(key);
    const menu = q("nutritionStepMenu");
    const steps = ["water", "ro", ...cropKeys, "formula", "fertilizer", "targets", "volume", "acid", "temperature", "method", "checks", "comparison", "inventory", "chemistry", "report", "history", "labs", "mode", "output", "economics", "prepPlan", "waterBank"];
    if (!steps.includes(key)) steps.push(key);
    menu.replaceChildren(...steps.map(step => {
      const option = node("option", "", t(step));
      option.value = step;
      return option;
    }));
    menu.value = key;
    menu.setAttribute("aria-label", t("workspace"));
    if(notice)body.append(node("p","nutrition-notice",notice));
    if (additionalPanels[key]) {
      additionalPanels[key]();
    } else if (cropKeys.includes(key)) {
      transfer(q("cropFilter-" + key).closest("label"));
    } else if (key === "water") {
      addPanelButton(t("waterBank"), () => open("waterBank"));
      const waterBank = q("waterProfileSelect");
      transfer(waterBank.closest(".water-control-group"));
      // Keep explicit reload available if the selected profile has not changed.
      const loadSelection = () => { if (waterBank.value) q("loadWaterProfile").click(); };
      waterBank.addEventListener("change", loadSelection);
      cleanup.push(() => waterBank.removeEventListener("change", loadSelection));
      const saveWater = q("waterProfileName").closest(".water-control-group");
      transfer(q("waterUnitToggle").closest("label"));
      const table = q("waterValuesTable").parentElement;
      const hint = table.nextElementSibling;
      transfer(table);
      transfer(hint);
      transfer(saveWater);
    } else if (key === "ro") {
      transfer(q("osmosisPercent").parentElement);
      transfer(q("useMeasuredRo").closest("label"));
      transfer(q("roAnalysisPanel"));
      transfer(q("waterSourceBreakdown"));
    } else if (key === "formula") {
      const select = q("profileSelect");
      const search = node("input");
      search.type = "search";
      search.placeholder = i18n.t("editor.searchPlaceholder");
      search.setAttribute("aria-label", search.placeholder);
      const list = node("div", "nutrition-formula-list");
      const render = () => {
        const query = search.value.trim().toLocaleLowerCase();
        list.replaceChildren();
        for (const option of select.options) {
          if (!option.value || !option.textContent.toLocaleLowerCase().includes(query)) continue;
          const item = node("button", "btn btn--outline", option.textContent);
          item.type = "button";
          item.dataset.formulaId = option.value;
          item.setAttribute("aria-pressed", String(option.selected));
          item.addEventListener("click", async () => {
            select.value = option.value;
            select.dispatchEvent(new Event("change", { bubbles: true }));
            if (await profiles.loadSelected() && revision === reportRevision) open("fertilizer");
          });
          list.append(item);
        }
        if (!list.childElementCount) list.append(node("p", "hint", ex(1)));
      };
      body.append(search);
      transfer(q("clearCropFilters"));
      body.append(list);
      const watch = new window.MutationObserver(render);
      watch.observe(select, { childList: true, subtree: true });
      search.addEventListener("input", render);
      render();
      cleanup.push(() => watch.disconnect());
    } else if (key === "fertilizer") {
      addPanelButton(t("economics"), () => open("economics"));
      transfer(q("solverAllowedFertilizers").closest(".solver-panel"));
    }
    else if (key === "targets") {
      transfer(q("solverTargetsTable").closest(".solver-panel"));
      for (const id of ["solverSoilContext", "solverTissueContext", "solverAcidSimulationReview"]) transfer(q(id));
      transfer(q("solverConfigModel").closest(".solver-model-bar"));
      transfer(q("solverUreaToggle").closest("label"));
      transfer(q("solverConfigRelativeWeighting").closest(".rail-config-grid"));
      transfer(q("solverConfigResetDefaults"));
    }
    else if(key==="volume"){
      transfer(q("configLitersStatus"));transfer(q("configVolumeUnit").closest("label"));
      const presets=node("div","nutrition-volume-presets");presets.append(node("p","",ex(4)));
      for(const liters of [100,500,1000,2000,5000]){
        const button=node("button","btn btn--outline",String(liters)+" L");button.type="button";
        button.addEventListener("click",()=>{const input=q("configLiters");input.value=units.formatVolumeValue(units.litersToDisplayVolume(liters));input.dispatchEvent(new Event("input",{bubbles:true}));});
        presets.append(button);
      }
      const done=node("button","btn btn--solver-primary",ex(5));done.type="button";
      done.addEventListener("click",()=>{const input=q("configLiters");if(units.displayVolumeToLiters(input.value)>0){input.dispatchEvent(new Event("change",{bubbles:true}));open("overview");}else input.focus();});
      body.append(presets,done);
    }
    else if (["acid","temperature","method"].includes(key)) {
      for (const element of stocks.manualSetupNodes(key)) transfer(element);
      if (key === "method") body.prepend(routeSwitch());
    } else if (key === "history") {
      const card = q("solverHistoryCard");
      const wasOpen = card.open;
      transfer(card);
      card.open = true;
      const historyDetail = node("div", "nutrition-history-detail");
      body.append(historyDetail);
      cleanup.push(history.mountInlineDetail(historyDetail));
      cleanup.push(() => { card.open = wasOpen; });
    } else if (key === "report") {
      if (!solver.lastResult) {
        body.append(node("p","hint",t("noResult")));
        const calculate=node("button","btn btn--solver-primary",t("calculate"));calculate.type="button";
        calculate.addEventListener("click",calculateFromOverview);body.append(calculate);
      } else {
        const result = solver.lastResult;
        const preference = q("solverStrictReport");
        transfer(preference.closest("label"));
        const rerender = () => { restore();renderDetail("report"); };
        preference.addEventListener("change",rerender);
        cleanup.push(()=>preference.removeEventListener("change",rerender));
        const reportContent = node("section","nutrition-report-content");
        const output = node("pre","nutrition-printable",t("calculating"));
        reportContent.append(output);
        body.append(reportContent);
        solver.buildPrintableReport().then(text => {
          if (revision !== reportRevision || panel.hidden || solver.lastResult !== result) return;
          output.textContent = text || t("noResult");
          if (!text) return;
          const current = () => revision === reportRevision && !panel.hidden && solver.lastResult === result;
          const comparison = node("button", "btn btn--outline", t("comparison"));
          comparison.type = "button";
          comparison.addEventListener("click", () => {
            open("comparison");
          });
          const commands = node("div", "nutrition-report-actions");
          addNutritionReportActions({ commands, output:reportContent, text, i18n, notifications, current, copyLabel:t("copy") });
          commands.append(comparison);
          body.insertBefore(commands, reportContent);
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
          commands.append(industrial);
        }).catch(error => {
          if (revision === reportRevision && !panel.hidden) {
            output.textContent = String(error.message || error);
            notifications.reportError(error,i18n.t("errors.copyFailed"));
          }
        });
      }
    } else if(key==="comparison"){
      if (!solver.lastResult) body.append(node("p", "hint", t("noResult")));
      transfer(q("solverTargetsResultsTable").closest(".solver-panel"));
    } else if(key==="inventory"||key==="chemistry"){
      const section=q(key==="inventory"?"solverInventory":"solverSolutionChemistry");
      const wasOpen=section.open;transfer(section);section.open=true;cleanup.push(()=>{section.open=wasOpen;});
    } else if (key === "checks") {
      renderChecks();
    }
    workspaceHelp(body, "nutrition." + (["acid","temperature","method"].includes(key) ? "preparation" : key), i18n.getLocale(), { inside: true });
    q("nutritionDetailTitle").tabIndex = -1;
    const entry = { ro: "osmosisPercent", volume: "configLiters", water: "waterProfileSelect", cultivation: "cropFilter-cultivation", substrates: "cropFilter-substrates", crop: "cropFilter-crop", stage: "cropFilter-stage" }[key];
    (q(entry) || q("nutritionDetailTitle")).focus({ preventScroll: true });
  }
  q("nutritionStepMenu").addEventListener("change", event => open(event.target.value));
  panel.addEventListener("keydown", event => {
    if (event.key === "Escape" && !event.defaultPrevented && !event.repeat) shell.back("nutrition");
  });
  function closePanel() {
    shell.show("nutrition", { detail: "overview", scroll: false, replace: true });
  }
  q("nutritionReturn").addEventListener("click", closePanel);
  shade.addEventListener("click", closePanel);
  shade.addEventListener("wheel", event => event.preventDefault(), { passive: false });
  root.addEventListener("click",async event => {
    const key = event.target.closest("[data-nutrition-action]")?.dataset.nutritionAction;
    if (!key) return;
    if (key === "calculate") {
      if (running) return;
      if(!solver.hasWueDraft&&!Object.entries(solver.targets).some(([k,v])=>!["Na","Cl"].includes(k)&&Number.isFinite(v))){open("formula",ex(2));return;}
      if(!solver.allowedFertilizers.length){open("fertilizer",ex(3));return;}
      running = true;
      refresh();
      let result;
      try { result = await solver.runSolve({ allowAutoApply:false, includeDelivery:true }); }
      finally { running = false; refresh(); }
      if (result && result === solver.lastResult && shell.isActive("nutrition")) {
        if (industrialSelected && enterIndustrial()) return;
        open("report", industrialSelected ? i18n.t("solver.diagnostic.draft_only") : "");
      }
    } else {
      const elementKey = event.target.closest("[data-target-element]")?.dataset.targetElement;
      returnFocus = { action: key, element: elementKey };
      open(key);
      if (elementKey) window.requestAnimationFrame(() => {
        if (panel.dataset.navigationKey !== "targets" || panel.hidden) return;
        const field = body.querySelector('input[data-target-key="' + elementKey + '"]');
        field?.focus();
        if (field) panel.scrollTop += field.getBoundingClientRect().top - panel.getBoundingClientRect().top - panel.clientHeight / 2;
      });
    }
  });
  function queueRefresh() {
    if (scheduled || (!shell.isActive("nutrition") && panel.hidden)) return;
    scheduled = true;
    window.requestAnimationFrame(()=>{ scheduled = false; checkReport(); refresh(); });
  }
  const observer = new window.MutationObserver(queueRefresh);
  for (const id of ["profileSelect","solverTargetsTable","solverAllowedCount","solverTargetsResultsTable","profileName","cropProfileFilters"]) {
    observer.observe(q(id),{ childList:true,subtree:true,characterData:true });
  }
  for (const { context } of laboratoryLinks) observer.observe(q(context), { attributes: true, attributeFilter: ["hidden"] });
  document.addEventListener("input",event => { if (!root.contains(event.target) || panel.contains(event.target)) queueRefresh(); });
  document.addEventListener("change",event => { if (!root.contains(event.target) || panel.contains(event.target)) queueRefresh(); });
  i18n.onLocaleChange(() => {
    if (panel.hidden) return;
    const key = panel.dataset.navigationKey;
    q("nutritionDetailTitle").textContent = t(key);
    renderJourney(key);
    workspaceHelp(body, "nutrition." + (["acid","temperature","method"].includes(key) ? "preparation" : key), i18n.getLocale(), { inside: true });
  });
  return { refresh, renderDetail, leaveDetail, startIndustrialRecipe() {
    industrialSelected = true;
    open("water");
  } };
}
