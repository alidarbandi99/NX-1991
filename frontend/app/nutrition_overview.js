import { parseAssayInput } from "./formatting.js";
import { nutritionGuideTitle, renderNutritionGuide } from "./nutrition_guide.js";
import { addNutritionReportActions } from "./nutrition_report_actions.js";
const words = {
  en: ["Nutrition Engine","Manual nutrition · Fertilizer recipes","Recipe workspace","Not calculated","Calculation available","Water & treatment","Water analysis","Enter or load sample","RO & mixing","Not configured","Crop & growth profile","Cultivation","Substrate","Crop","Growth stage","Formula & fertilizer","Formula bank","matching formulas","Fertilizer bank","fertilizers","Solution & preparation","Final solution volume","Acid & pH","Water temperature","Preparation method","Direct / A/B / multi","Nutrient targets","Edit","Calculate","Report","Checks","Recipe history","No current calculation. Calculate first.","Preparation checks","Analytical uncertainty","Advanced chemistry","Nutrient comparison","Preparation plan","Copy report","Close","Calculating…"],
  fa: ["موتور تغذیه","تغذیه دستی · نسخه کودی","میز کار نسخه","محاسبه نشده","نتیجه محاسبه موجود است","آب و تصفیه","آزمایش آب","ورود یا بارگذاری نمونه","اسمز معکوس و اختلاط","تنظیم نشده","کشت و مرحله رشد","نوع کشت","بستر کشت","انتخاب محصول","دوره رشد","فرمول و کود","بانک فرمول","فرمول منطبق","بانک کود","کود","محلول و آماده‌سازی","حجم نهایی محلول","تنظیم pH آب آبیاری","دمای آب","روش آماده‌سازی","مستقیم / A/B / چندمخزنی","اهداف عناصر","ویرایش","محاسبه","گزارش","کنترل‌ها","تاریخچه نسخه","ابتدا محاسبه را انجام دهید.","کنترل آماده‌سازی","عدم قطعیت تحلیلی","شیمی پیشرفته","مقایسه عناصر","برنامه آماده‌سازی","کپی گزارش","بستن","در حال محاسبه…"],
  de: ["Nährstoffmotor","Manuelle Ernährung · Düngerrezepte","Rezeptarbeitsplatz","Nicht berechnet","Berechnung vorhanden","Wasser & Aufbereitung","Wasseranalyse","Probe eingeben oder laden","RO & Mischung","Nicht konfiguriert","Kultur & Wachstum","Anbau","Substrat","Pflanze","Wachstumsphase","Formel & Dünger","Formelbank","passende Formeln","Düngerbank","Dünger","Lösung & Vorbereitung","Endvolumen der Nährlösung","Säure & pH","Wassertemperatur","Vorbereitungsmethode","Direkt / A/B / Multi","Nährstoffziele","Bearbeiten","Berechnen","Bericht","Prüfungen","Rezeptverlauf","Zuerst berechnen.","Vorbereitungsprüfung","Messunsicherheit","Erweiterte Chemie","Nährstoffvergleich","Vorbereitungsplan","Bericht kopieren","Schließen","Berechnung…"],
  es: ["Motor de nutrición","Nutrición manual · Recetas de fertilizantes","Área de receta","Sin calcular","Cálculo disponible","Agua y tratamiento","Análisis de agua","Introducir o cargar muestra","RO y mezcla","Sin configurar","Cultivo y crecimiento","Cultivo","Sustrato","Planta","Etapa de crecimiento","Fórmula y fertilizante","Banco de fórmulas","fórmulas coincidentes","Banco de fertilizantes","fertilizantes","Solución y preparación","Volumen final de solución","Ácido y pH","Temperatura del agua","Método de preparación","Directo / A/B / multi","Objetivos de nutrientes","Editar","Calcular","Informe","Controles","Historial de recetas","Calcule primero.","Control de preparación","Incertidumbre analítica","Química avanzada","Comparación de nutrientes","Plan de preparación","Copiar informe","Cerrar","Calculando…"],
  nl: ["Voedingsmotor","Handmatige voeding · Mestrecepten","Receptwerkruimte","Niet berekend","Berekening beschikbaar","Water en behandeling","Wateranalyse","Monster invoeren of laden","RO en mengen","Niet ingesteld","Teelt en groei","Teelt","Substraat","Gewas","Groeifase","Formule en meststof","Formulebank","passende formules","Meststoffenbank","meststoffen","Oplossing en bereiding","Eindvolume voedingsoplossing","Zuur en pH","Watertemperatuur","Bereidingsmethode","Direct / A/B / multi","Voedingsdoelen","Bewerken","Berekenen","Rapport","Controles","Receptgeschiedenis","Bereken eerst.","Bereidingscontrole","Meetonzekerheid","Geavanceerde chemie","Voedingsvergelijking","Bereidingsplan","Rapport kopiëren","Sluiten","Berekenen…"],
  zh: ["营养引擎","手动营养 · 肥料配方","配方工作区","尚未计算","计算结果可用","水质与处理","水质分析","输入或加载样本","反渗透与混合","未配置","作物与生长","种植方式","基质","作物","生长阶段","配方与肥料","配方库","匹配配方","肥料库","肥料","溶液与配制","营养液最终体积","酸与 pH","水温","配制方式","直接 / A/B / 多罐","营养目标","编辑","计算","报告","检查","配方历史","请先计算。","配制检查","分析不确定性","高级化学","营养比较","配制计划","复制报告","关闭","正在计算…"],
};
const names = ["title","subtitle","workspace","uncalculated","calculated","waterGroup","water","waterHint","ro","notConfigured","cropGroup","cultivation","substrates","crop","stage","formulaGroup","formula","matching","fertilizer","fertilizers","solutionGroup","volume","acid","temperature","method","methods","targets","edit","calculate","report","checks","history","noResult","prepChecks","inventory","chemistry","comparison","prepPlan","copy","close","calculating"];
const elements = ["N_total","P","K","Ca","Mg","S","Fe","Mn","Zn","Cu","B","Mo"];
const targetKey = key => elements.find(element => key==="target-"+element);
const isCompact = key => compactKeys.has(key)||Boolean(targetKey(key));
const flowWords = {
  en:["Final irrigation flow (L/h)","Enter the flow rate delivered to the irrigation network, not the tank capacity. Leave blank if unknown."],
  fa:["دبی آب خروجی به شبکه آبیاری (لیتر در ساعت)","حجم آبی را که در یک ساعت وارد شبکه آبیاری می‌شود وارد کنید، نه ظرفیت مخزن. اگر مشخص نیست خالی بگذارید."],
  de:["Enddurchfluss der Bewässerung (L/h)","Durchfluss zum Bewässerungsnetz, nicht Tankvolumen. Bei unbekanntem Wert leer lassen."],
  es:["Caudal final de riego (L/h)","Introduzca el caudal hacia la red de riego, no la capacidad del tanque. Déjelo vacío si se desconoce."],
  nl:["Uiteindelijk irrigatiedebiet (L/h)","Vul het debiet naar het irrigatienet in, niet de tankinhoud. Laat leeg indien onbekend."],
  zh:["最终灌溉流量（升/小时）","填写每小时进入灌溉管网的水量，而非储罐容量。未知时留空。"],
};
const cropKeys = ["cultivation","substrates","crop","stage"];
const compactKeys = new Set(["waterBank","soilLink","tissueLink",...cropKeys,"formula","fertilizer","volume","acid","prepAcid","temperature","method","output","prepPlan"]);
const bankKeys = new Set(["waterBank","formula","fertilizer","crop","substrates","stage"]);
const directTranslationKeys = { roAnalysis: "water.roAnalysis", waterBreakdown: "water.sourceBreakdown", nutrientLimits: "solver.nutrientLimits", prepAcid: "stock.waterAcidAdvice", newFormula: "common.profileNameSave", newFertilizer: "editor.labelTitle" };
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

const waterBankWords = {
  en:["New analysis (no measured data)","No saved samples."],
  fa:["آنالیز جدید (بدون داده اندازه‌گیری‌شده)","نمونه‌ای ذخیره نشده است."],
  de:["Neue Analyse (keine Messdaten)","Keine gespeicherten Proben."],
  es:["Nuevo análisis (sin datos medidos)","No hay muestras guardadas."],
  nl:["Nieuwe analyse (geen meetgegevens)","Geen opgeslagen monsters."],
  zh:["新分析（无实测数据）","没有保存的水样。"],
};
const waterFormWords = {
  en: ["Sample name","Input unit","On","Automatic draft saving","Select sample"],
  fa: ["نام نمونه","واحد ورود","روشن","ذخیره خودکار پیش‌نویس","انتخاب نمونه"],
  de: ["Probenname","Eingabeeinheit","An","Automatische Entwurfsspeicherung","Probe auswählen"],
  es: ["Nombre de muestra","Unidad de entrada","Activado","Guardado automático del borrador","Elegir muestra"],
  nl: ["Monsternaam","Invoereenheid","Aan","Automatisch concept opslaan","Monster kiezen"],
  zh: ["水样名称","输入单位","开启","自动保存草稿","选择水样"],
};
const directNames = ["waterSettings","overrides","advanced","tankSettings","soilLink","tissueLink","fertilizerTools"];
const directWords = {
  en: ["Water sample settings","Fixed fertilizer doses","Advanced solver settings","Tank and flow settings","Soil analysis link","Plant tissue link","Fertilizer selection tools"],
  fa: ["تنظیمات نمونه آب","مقادیر ثابت کود","تنظیمات تخصصی محاسبه","تنظیم حجم مخازن و دبی","اتصال آزمایش خاک","اتصال آزمایش بافت گیاه","ابزار انتخاب کود"],
  de: ["Wasserprobeneinstellungen","Feste Düngermengen","Erweiterte Berechnung","Tank- und Durchflusseinstellungen","Bodenanalyse verknüpfen","Blattanalyse verknüpfen","Düngerauswahlwerkzeuge"],
  es: ["Configuración de muestra de agua","Dosis fijas de fertilizante","Cálculo avanzado","Configuración de tanques y caudal","Vincular análisis de suelo","Vincular análisis foliar","Herramientas de selección"],
  nl: ["Watermonsterinstellingen","Vaste meststofdoseringen","Geavanceerde berekening","Tank- en debietinstellingen","Bodemanalyse koppelen","Bladanalyse koppelen","Meststofselectiehulpmiddelen"],
  zh: ["水样设置","固定肥料剂量","高级求解设置","储罐与流量设置","关联土壤分析","关联植物组织分析","肥料选择工具"],
};

export function mountNutritionOverview({ i18n, shell, solver, water, stocks, profiles, editor, units, notifications, history, onLabIndustrialReview }) {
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
  const evidenceWords = {
    en: ["Review calculation", "Automatic checks run with Calculate. Missing measurements remain unknown.", "Enter only documented limits for this formula, crop, substrate and stage. Blank means no declared limit, not zero.", "Use verified instrument error bounds and the laboratory's reported water uncertainty. Leave this calculation off when evidence is missing; zero means a verified zero error.", "For specialists: use measured final-solution data or documented chemical evidence only. Do not substitute raw-water pH or assume missing carbon, solvent mass or residual charge.", "Uncertainty not quantified", "Chemistry evaluation unavailable or incomplete"],
    fa: ["بررسی نتیجه محاسبه", "کنترل‌های خودکار همراه محاسبه اجرا می‌شوند. داده اندازه‌گیری‌نشده نامعلوم می‌ماند.", "فقط حدود مستند همین فرمول، محصول، بستر و مرحله رشد را وارد کنید. خانه خالی یعنی حد اعلام نشده، نه صفر.", "فقط حدود خطای معتبر تجهیزات و عدم قطعیت اعلام‌شده آزمایشگاه آب را وارد کنید. اگر مدرک ندارید، این محاسبه را خاموش بگذارید؛ صفر یعنی خطای صفر مستند.", "ویژه متخصص: فقط داده اندازه‌گیری‌شده محلول نهایی یا شواهد شیمیایی مستند. pH آب خام جایگزین pH محلول نهایی نیست؛ جرم حلال، کربن و بار مجهول را حدس نزنید.", "عدم قطعیت کمی‌سازی نشده", "ارزیابی شیمیایی ناموجود یا ناقص"],
    de: ["Berechnung prüfen", "Automatische Prüfungen laufen bei der Berechnung. Fehlende Messwerte bleiben unbekannt.", "Nur dokumentierte Grenzen dieser Formel, Kultur, Substrat und Phase eingeben. Leer bedeutet nicht null.", "Nur bestätigte Gerätefehler und Laborunsicherheit eingeben. Bei fehlenden Daten deaktiviert lassen; null nur bei belegtem Nullfehler.", "Nur gemessene Endlösungsdaten oder dokumentierte chemische Daten eingeben. Rohwasser-pH ist kein Ersatz; fehlende Werte nicht schätzen.", "Unsicherheit nicht quantifiziert", "Chemieprüfung fehlt oder ist unvollständig"],
    es: ["Revisar cálculo", "Los controles se ejecutan al calcular. Las mediciones ausentes siguen siendo desconocidas.", "Introduzca solo límites documentados para esta fórmula, cultivo, sustrato y etapa. Vacío no significa cero.", "Use errores verificados de instrumentos e incertidumbre del laboratorio. Desactive si faltan datos; cero solo con evidencia.", "Solo datos medidos de la solución final o evidencia química documentada. No sustituya el pH final ni estime valores ausentes.", "Incertidumbre sin cuantificar", "Evaluación química no disponible o incompleta"],
    nl: ["Berekening beoordelen", "Automatische controles lopen bij berekenen. Ontbrekende metingen blijven onbekend.", "Vul alleen gedocumenteerde grenzen voor deze formule, teelt, substraat en fase in. Leeg is niet nul.", "Gebruik geverifieerde instrumentfouten en laboratoriumonzekerheid. Laat uitgeschakeld bij ontbrekende gegevens; nul vereist bewijs.", "Gebruik alleen gemeten eindoplossing of gedocumenteerd chemisch bewijs. Vervang eind-pH niet door bronwater-pH; schat ontbrekende waarden niet.", "Onzekerheid niet gekwantificeerd", "Chemische beoordeling ontbreekt of is onvolledig"],
    zh: ["查看计算结果", "计算时自动检查。缺失测量值保持未知。", "仅输入此配方、作物、基质和生长期的有据限值。空白不等于零。", "仅使用已验证的仪器误差和实验室报告的不确定度。缺少证据时保持关闭；零须有证据。", "仅使用实测最终营养液数据或有据化学数据。不得以原水pH替代最终pH，不得猜测缺失值。", "不确定度未量化", "化学评估缺失或不完整"],
  };
  const ev = i => (evidenceWords[i18n.getLocale()] || evidenceWords.en)[i];
  const wb = i => (waterBankWords[i18n.getLocale()] || waterBankWords.en)[i];
  const wf = i => (waterFormWords[i18n.getLocale()] || waterFormWords.en)[i];
  const preparationAcidTitle = { en:"Preparation water acid dose", fa:"اسید موردنیاز آب آماده‌سازی", de:"Säurebedarf des Ansatzwassers", es:"Dosis de ácido para agua de preparación", nl:"Zuurdosis voor bereidingswater", zh:"配制用水需酸量" };
  const t = key => key === "guide" ? nutritionGuideTitle(i18n.getLocale()) : key === "checks" ? ev(0) : key === "prepAcid" ? (preparationAcidTitle[i18n.getLocale()] || preparationAcidTitle.en) : key === "waterBank" ? wf(4) : (words[i18n.getLocale()] || words.en)[names.indexOf(key)]
    || (panelWords[i18n.getLocale()] || panelWords.en)[panelNames.indexOf(key)] || (directWords[i18n.getLocale()] || directWords.en)[directNames.indexOf(key)] || (directTranslationKeys[key] ? i18n.t(directTranslationKeys[key]) : key);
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
  const cultivationUnset = () => ({ en:"Not selected", fa:"انتخاب نشده", de:"Nicht ausgewählt", es:"Sin seleccionar", nl:"Niet geselecteerd", zh:"未选择" })[i18n.getLocale()] || "Not selected";
  function renderCrop(crop) {
    for (const [index, key] of cropKeys.entries()) {
      const field = q("cropFilter-" + key);
      tile(crop, key, ["green", "gold", "green", "purple"][index],
        ["home-sprout", "home-layers", "home-leaf", "home-thermal"][index],
        key === "cultivation" && !field?.value ? cultivationUnset() : field?.selectedOptions[0]?.textContent || "—");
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
    tile(solution,"prepAcid","purple","home-flask","—");
    const waterTemperature=setup?.carrier_temperature?.temperature_c ?? setup?.irrigation_acid?.water_temperature_c;
    tile(solution,"temperature","gold","home-thermal",waterTemperature == null ? "— °C" : waterTemperature + " °C");
    const mode = q("stockDeliveryMode");
    tile(solution,"method","aqua","home-modules",setup?.mode ? mode.selectedOptions[0]?.textContent + (setup.mode === "direct" ? "" : " · " + Object.keys(setup.tanks || {}).length) : t("methods"));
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
    root.querySelector("[data-nutrition-status]").textContent = t("workspace") + " · " + t(running ? "calculating" : solver.lastResult ? "calculated" : "uncalculated");
    root.querySelector('[data-nutrition-action="calculate"]').disabled = running;
    const active = document.activeElement;
    // A running selection must not lose focus when the live table refreshes.
    const activeRow = sectionRoot.contains(active) ? active.dataset.nutritionAction : null;
    const activeTarget = active?.dataset?.targetElement;
    sectionRoot.replaceChildren();
    const first = section("waterGroup").grid;
    const waterSelect = q("waterProfileSelect");
    const selectedWater = waterSelect.selectedOptions[0];
    const waterName = q("waterProfileName").value.trim() || (!selectedWater?.value || selectedWater.value === "default.yml" ? wb(0) : selectedWater.textContent);
    tile(first,"water","blue","home-drop",waterName || t("waterHint"));
    tile(first,"ro","aqua","home-drop",(water.osmosisPercent == null ? "—" : String(water.osmosisPercent) + "% RO") + " · " + i18n.t("water.roAnalysis") + ": " + (q("useMeasuredRo").checked ? wf(2) : t("off")));
    renderCrop(section("cropGroup").grid);
    const formula = section("formulaGroup").grid;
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
    const button = node("button", primary ? "btn btn--solver-primary" : "nutrition-choice", label);
    button.type = "button";
    button.addEventListener("click", action);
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

  function renderLabLink(link, parent = body) {
    const control = q(link.control);
    const row = node("div", "nutrition-lab-link");
    const caption = node("button", "nutrition-lab-label", i18n.t(link.short));
    caption.type = "button";
    caption.addEventListener("click", () => shell.show(link.view, { detail: link.tab }));
    const state = node("small", "nutrition-lab-state");
    const toggle = node("button", "nutrition-lab-switch");
    toggle.type = "button";
    toggle.dataset.labSwitch = link.view;
    toggle.setAttribute("role", "switch");
    toggle.setAttribute("aria-label", i18n.t(link.translation));
    const sync = () => {
      toggle.setAttribute("aria-checked", String(control.checked));
      toggle.textContent = control.checked ? wf(2) : t("off");
      state.textContent = labStatus(link);
    };
    toggle.addEventListener("click", () => {
      control.checked = !control.checked;
      control.dispatchEvent(new window.Event("change", { bubbles: true }));
      sync();
    });
    control.addEventListener("change", sync);
    const watch = new window.MutationObserver(sync);
    watch.observe(q(link.context), { attributes: true, attributeFilter: ["hidden"] });
    cleanup.push(() => { control.removeEventListener("change", sync); watch.disconnect(); });
    const description = node("div", "nutrition-lab-description");
    description.append(caption, state);
    row.append(description, toggle);
    parent.append(row);
    sync();
  }

  function renderWaterUnit(parent = body) {
    const source = q("waterUnitToggle");
    const group = node("div", "nutrition-water-unit");
    const label = node("label", "", wf(1));
    const select = node("select", "input-field nutrition-water-unit-select");
    select.id = "nutritionWaterInputUnit";
    label.htmlFor = select.id;
    select.dir = "ltr";
    for (const [value, symbol] of [["mg_l","mg/L"],["g_l","g/L"],["mol_l","mmol/L"],["mole_l","mol/L"],["meq_l","meq/L"]]) {
      select.append(new window.Option(symbol, value));
    }
    const sync = () => { select.value = water.inputUnit; };
    select.addEventListener("change", () => water.setInputUnit(select.value));
    source.addEventListener("water-unit-changed", sync);
    cleanup.push(() => source.removeEventListener("water-unit-changed", sync));
    group.append(label, select);
    parent.append(group);
    sync();
  }

  function renderWaterHeader() {
    const header = node("div", "nutrition-water-header");
    const sample = node("div", "nutrition-water-sample");
    const name = q("waterProfileName");
    const label = node("label", "", wf(0));
    label.htmlFor = name.id;
    sample.append(label);
    const nameRow = node("div", "nutrition-water-name-row");
    sample.append(nameRow);
    header.append(sample);
    body.append(header);
    transfer(name, nameRow);
    const choose = node("button", "btn btn--outline nutrition-water-choose", wf(4));
    choose.type = "button";
    choose.addEventListener("click", async () => {
      const revision = reportRevision;
      choose.disabled = true;
      try {
        if (await water.saveNamedDraft() && revision === reportRevision) {
          // Keep the water form as the parent: selection, Back and Escape
          // return to this form instead of the nutrition dashboard.
          shell.show("nutrition", { detail: "waterBank", scroll: false });
        }
      } finally { choose.disabled = false; }
    });
    nameRow.append(choose);
    const links = node("div", "nutrition-water-links");
    for (const link of laboratoryLinks) renderLabLink(link, links);
    header.append(links);
    renderWaterUnit(header);
  }

  function renderChoices(source, { searchable = false } = {}) {
    const search = node("input", "input-field nutrition-search");
    search.type = "search";
    search.placeholder = i18n.t("editor.searchPlaceholder");
    search.setAttribute("aria-label", search.placeholder);
    const list = node("div", "nutrition-formula-list");
    const cultivation = source.id === "cropFilter-cultivation";
    const render = () => {
      const term = search.value.trim().toLocaleLowerCase();
      list.replaceChildren();
      for (const option of source.options) {
        const label = cultivation && !option.value ? cultivationUnset() : option.textContent;
        if (!label.toLocaleLowerCase().includes(term)) continue;
        const button = node("button", "nutrition-choice", label);
        button.type = "button";
        button.dataset.choiceValue = option.value;
        button.setAttribute("aria-pressed", String(option.selected));
        button.addEventListener("click", () => {
          const value = option.value;
          // Re-selecting the current cultivation must not clear its downstream choices.
          if (cultivation && source.value === value) { closePanel(); return; }
          source.value = value;
          source.dispatchEvent(new window.Event("change", { bubbles: true }));
          if (source.value === value) closePanel();
          else if (source.id === "stockDeliveryMode") body.append(node("p", "nutrition-notice", q("stockStatus").textContent));
        });
        list.append(button);
      }
      if (!list.childElementCount) list.append(node("p", "hint", i18n.t("home.noSearchResults")));
    };
    if (searchable) body.append(search);
    body.append(list);
    search.addEventListener("input", render);
    const watch = new window.MutationObserver(render);
    watch.observe(source, { childList: true, subtree: true });
    cleanup.push(() => watch.disconnect());
    render();
  }

  function renderWaterBank() {
    const source = q("waterProfileSelect");
    const list = node("div", "nutrition-formula-list");
    let loading = false;
    const render = () => {
      list.replaceChildren();
      const options = [...source.options].filter(option =>
        option.dataset.userWater === "true" || option.dataset.waterExample === "true");
      for (const option of options) {
        const button = node("button", "nutrition-choice", option.textContent);
        button.type = "button";
        if (option.dataset.waterExample === "true") button.dataset.waterExample = option.value;
        else button.dataset.waterProfile = option.value;
        button.setAttribute("aria-pressed", String(option.selected));
        button.disabled = loading;
        button.addEventListener("click", async () => {
          if (loading) return;
          loading = true;
          list.querySelectorAll("button").forEach(item => { item.disabled = true; });
          const previous = source.value;
          source.value = option.value;
          source.dispatchEvent(new window.Event("change", { bubbles: true }));
          const revision = reportRevision;
          const loaded = await water.loadSelectedProfile();
          if (revision !== reportRevision) return;
          if (loaded) closePanel();
          else {
            source.value = previous;
            source.dispatchEvent(new window.Event("change", { bubbles: true }));
            loading = false;
            render();
          }
        });
        list.append(button);
      }
      if (!options.length) list.append(node("p", "hint", wb(1)));
    };
    const watch = new window.MutationObserver(render);
    watch.observe(source, { childList: true, subtree: true });
    cleanup.push(() => watch.disconnect());
    body.append(list);
    render();
  }


  const additionalPanels = {
    waterBank: renderWaterBank,
    newFormula() {
      const name = q("profileName");
      transfer(name.closest(".water-control-group").querySelector("label[for=profileName]"));
      transfer(name);
      transfer(q("solverSetupOption"));
      const save = addPanelButton(i18n.t("common.save"), async () => {
        save.disabled = true;
        try { if (await profiles.save()) closePanel(); }
        finally { save.disabled = false; }
      }, true);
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
    ro() {
      const source = q("osmosisPercent");
      const measured = q("useMeasuredRo");
      const header = node("div", "nutrition-ro-header");
      const percentGroup = node("div", "nutrition-ro-control");
      const caption = node("label", "", i18n.t("water.osmosisPercent"));
      const draft = node("input", "input-field");
      draft.id = "nutritionRoDraft";
      draft.type = "text";
      draft.inputMode = "decimal";
      draft.dir = "ltr";
      draft.value = source.value;
      caption.htmlFor = draft.id;
      percentGroup.append(caption, draft);
      const switchGroup = node("div", "nutrition-ro-control");
      const switchCaption = node("span", "", i18n.t("water.roAnalysis"));
      const toggle = node("button", "nutrition-lab-switch");
      toggle.type = "button";
      toggle.id = "nutritionRoSwitch";
      toggle.setAttribute("role", "switch");
      toggle.setAttribute("aria-label", i18n.t("water.measuredRo"));
      toggle.setAttribute("aria-controls", "roAnalysisPanel");
      const sync = () => {
        toggle.setAttribute("aria-checked", String(measured.checked));
        toggle.textContent = measured.checked ? wf(2) : t("off");
      };
      toggle.addEventListener("click", () => {
        measured.checked = !measured.checked;
        measured.dispatchEvent(new window.Event("change", { bubbles: true }));
        sync();
      });
      measured.addEventListener("change", sync);
      cleanup.push(() => measured.removeEventListener("change", sync));
      switchGroup.append(switchCaption, toggle);
      header.append(percentGroup, switchGroup);
      body.append(header);
      renderWaterUnit(header);
      const feedback = node("p", "hint");
      feedback.setAttribute("aria-live", "polite");
      body.append(feedback);
      transfer(q("roAnalysisPanel"));
      water.setRoEditorVisible(true);
      cleanup.push(() => water.setRoEditorVisible(false));
      sync();
      const confirm = () => {
        const value = parseAssayInput(draft.value);
        if (!draft.value.trim() || !Number.isFinite(value) || value < 0 || value > 100) {
          feedback.textContent = i18n.t("water.invalidOsmosisPercent");
          draft.setAttribute("aria-invalid", "true");
          return;
        }
        source.value = String(value);
        source.dispatchEvent(new window.Event("input", { bubbles: true }));
        source.dispatchEvent(new window.Event("change", { bubbles: true }));
        closePanel();
      };
      draft.addEventListener("input", () => {
        draft.removeAttribute("aria-invalid");
        feedback.textContent = "";
      });
      draft.addEventListener("keydown", event => {
        if (event.key === "Enter") { event.preventDefault(); confirm(); }
      });
      addPanelButton(t("apply"), confirm, true);
    },
    waterBreakdown() {
      const breakdown = q("waterSourceBreakdown");
      if (breakdown.hidden) body.append(node("p", "hint", t("notConfigured")));
      else for (const element of Array.from(breakdown.children).filter(el => el.tagName !== "SUMMARY")) transfer(element);
    },
    nutrientLimits() {
      body.append(node("p", "hint", ev(2)));
      transfer(q("solverNutrientLimitsTable"));
      addPanelButton(t("apply"), closePanel, true);
    },
    soilLink() { renderLabLink(laboratoryLinks[0]); },
    tissueLink() { renderLabLink(laboratoryLinks[1]); },
    overrides() {
      const labels = {
        en: "Choose fertilizer for a fixed dose",
        fa: "انتخاب کود برای دوز ثابت",
        de: "Dünger für feste Dosis wählen",
        es: "Elegir fertilizante para dosis fija",
        nl: "Kies meststof voor vaste dosis",
        zh: "选择固定剂量肥料",
      };
      const caption = labels[i18n.getLocale()] || labels.en;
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
      body.append(node("p", "hint", solver.lastResult ? currentRoute() : t("noResult")));
      const button = addPanelButton(t("prepPlan"), () => { enterIndustrial(); }, true);
      button.disabled = !solver.canApplyResult && !solver.canReviewLabResult;
    },
  };

  function renderFormulaBank(revision) {
    const list = node("div", "nutrition-formula-list");
    // Keep formula creation accessible without adding prose to the bank list.
    const add = node("button", "btn btn--outline", "+");
    add.type = "button";
    add.dataset.bankAdd = "formula";
    add.setAttribute("aria-label", t("newFormula"));
    add.title = t("newFormula");
    add.addEventListener("click", () => open("newFormula"));
    q("nutritionReturn").before(add);
    cleanup.push(() => add.remove());
    const render = () => {
      list.replaceChildren();
      for (const profile of profiles.formulaBank) {
        const item = node("button", "nutrition-choice", profile.name.replaceAll(" | ", " — "));
        item.type = "button";
        item.dataset.formulaId = profile.filename;
        item.setAttribute("aria-pressed", String(profiles.loadedSolutionFilename === profile.filename));
        item.addEventListener("click", async () => {
          if (await profiles.loadBankFormula(profile.filename) && revision === reportRevision) {
            refresh();
            closePanel();
          }
        });
        list.append(item);
      }
    };
    body.append(list);
    const watch = new window.MutationObserver(render);
    watch.observe(q("profileSelect"), { childList: true, subtree: true });
    render();
    cleanup.push(() => watch.disconnect());
  }

  function renderFertilizerBank() {
      const search = q("solverAllowedSearch");
      const onlyActive = q("solverAllowedHideInactive");
      if (onlyActive.checked) {
        onlyActive.checked = false;
        onlyActive.dispatchEvent(new Event("change", { bubbles: true }));
      }
      if (search.value) {
        search.value = "";
        search.dispatchEvent(new Event("input", { bubbles: true }));
      }
      const header = node("div", "nutrition-fertilizer-toolbar");
      const add = node("button", "btn btn--solver-primary", "+ " + t("newFertilizer"));
      add.type = "button";
      add.dataset.bankAdd = "fertilizer";
      add.addEventListener("click", () => shell.show("nutrition", { detail: "newFertilizer" }));
      const auto = q("solverAutoRecommend");
      const toggle = node("button", "nutrition-lab-switch");
      toggle.type = "button";
      toggle.id = "nutritionFertilizerMode";
      toggle.setAttribute("role", "switch");
      toggle.setAttribute("aria-label", t("mode"));
      const syncMode = () => {
        toggle.setAttribute("aria-checked", String(auto.checked));
        toggle.textContent = t(auto.checked ? "smartChoice" : "manualChoice");
      };
      toggle.addEventListener("click", () => {
        auto.checked = !auto.checked;
        auto.dispatchEvent(new window.Event("change", { bubbles: true }));
      });
      auto.addEventListener("change", syncMode);
      cleanup.push(() => auto.removeEventListener("change", syncMode));
      syncMode();
      header.append(add, toggle);
      body.append(header);
      transfer(search);
      // Keep selection commands in their own bank; do not expose a duplicate workspace.
      const controls = node("details", "nutrition-bank-controls");
      controls.append(node("summary", "", t("fertilizerTools")));
      const actions = node("div", "actions");
      for (const id of ["solverRecommend", "solverAllowedFromRecipe", "solverAllowedAll", "solverAllowedClear"]) transfer(q(id), actions);
      controls.append(actions);
      transfer(q("solverRecommendationStatus"), controls);
      body.append(controls);
      const list = q("solverAllowedFertilizers");
      transfer(list);
      const confirm = addPanelButton(t("apply"), closePanel, true);
      confirm.id = "nutritionFertilizerConfirm";
      const countNode = q("solverAllowedCount");
      const syncCount = () => {
        confirm.textContent = t("apply") + " · " + new Intl.NumberFormat(i18n.getLocale()).format(solver.allowedFertilizers.length);
      };
      const observer = new window.MutationObserver(syncCount);
      observer.observe(countNode, { childList: true, subtree: true, characterData: true });
      cleanup.push(() => observer.disconnect());
      syncCount();
  }

  function presentationFor(key) {
    if (!isCompact(key)) return "page";
    if (bankKeys.has(key)) return "bank";
    return key==="volume"||targetKey(key)?"number":"popup";
  }

  function renderFarmerReport(revision) {
      if (!solver.lastResult) {
        body.append(node("p","hint",t("noResult")), node("p","hint",ev(1)));
        const calculate=node("button","btn btn--solver-primary",t("calculate"));calculate.type="button";
        calculate.addEventListener("click",calculateFromOverview);body.append(calculate);
      } else {
        const result = solver.lastResult;
        const reportContent = node("section","nutrition-report-content");
        const output = node("pre","nutrition-printable",t("calculating"));
        reportContent.append(output);
        body.append(reportContent);
        solver.buildPrintableReport({ farmerReport: true }).then(text => {
          if (revision !== reportRevision || panel.hidden || solver.lastResult !== result) return;
          output.textContent = text || t("noResult");
          if (!text) return;
          const current = () => revision === reportRevision && !panel.hidden && solver.lastResult === result;
          const comparison = node("button", "btn btn--outline", t("comparison"));
          comparison.type = "button";
          comparison.dataset.reportDetail = "comparison";
          comparison.addEventListener("click", () => {
            open("comparison");
          });
          const commands = node("div", "nutrition-report-actions");
          addNutritionReportActions({ commands, output:reportContent, text, i18n, notifications, current, copyLabel:t("copy") });
          commands.append(comparison);
          const breakdown = node("button", "btn btn--outline", t("waterBreakdown"));
          breakdown.type = "button";
          breakdown.dataset.reportDetail = "waterBreakdown";
          breakdown.addEventListener("click", () => open("waterBreakdown"));
          commands.append(breakdown);
          const preparation = node("button", "btn btn--outline", t("prepPlan"));
          preparation.type = "button";
          preparation.dataset.reportDetail = "prepPlan";
          preparation.addEventListener("click", () => open("prepPlan"));
          commands.append(preparation);
          body.insertBefore(commands, reportContent);
          const diagnostics = node("section", "nutrition-panel");
          diagnostics.dataset.reportDiagnostics = "true";
          diagnostics.append(node("h3", "", t("prepChecks")));
          const actual = result.delivery_plan?.precipitation_chemistry?.recipe_linked;
          const chemistry = result.nutrient_diagnostics?.solution_chemistry;
          const points = actual ? [[i18n.t("stock.carrierTemperature"), actual.carrier], ...Object.entries(actual.tanks || {}), [i18n.t("stock.finalTemperature"), actual.fully_mixed_final]] : [];
          for (const [label, point] of points) {
            if (point?.status) diagnostics.append(node("p", "hint", label + " — " + i18n.t("stock.chemistryStatus." + point.status)));
          }
          if (chemistry?.status) diagnostics.append(node("p", "hint", t("chemistry") + " — " + i18n.t("stock.chemistryStatus." + chemistry.status)));
          if (!points.some(([, point]) => point?.status) && !chemistry?.status) diagnostics.append(node("p", "hint", ev(6)));
          const uncertainty = result.nutrient_diagnostics?.inventory_uncertainty;
          if (uncertainty) {
            const title = node("h3", "", t("inventory"));
            diagnostics.append(title);
            transfer(q("solverInventoryResult"), diagnostics);
          } else diagnostics.append(node("p", "hint", ev(5)));
          body.append(diagnostics);
          checkReport = () => {
            if (current()) return;
            commands.remove();diagnostics.hidden = true;output.textContent = t("noResult");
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
    q("nutritionReturn").hidden = ["cultivation", "volume", "waterBank", "fertilizer"].includes(key);
    q("nutritionDetailTitle").textContent = element ? (element==="N_total"?"N":element)+" (mg/L)" : t(key);
    if(notice)body.append(node("p","nutrition-notice",notice));
    return revision;
  }

  function renderDetail(key) {
    if (key === "temperatureEvidence") { leaveDetail(); refresh(); focusCard(); return; }
    if (!key || key === "overview") { refresh(); focusCard(); return; }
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
      renderWaterHeader();
      transfer(q("waterValuesTable"));
      body.append(node("p", "nutrition-water-autosave", wf(3)));
      const apply = addPanelButton(t("apply"), async () => {
        apply.disabled = true;
        try {
          if (await water.saveNamedDraft() && revision === reportRevision) closePanel();
        } finally { apply.disabled = false; }
      }, true);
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
    else if(key==="volume"){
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
    else if (key === "method") {
      const w = flowWords[i18n.getLocale()] || flowWords.en;
      body.append(node("p", "hint", w[1]));
      const form = node("section", "nutrition-stock-setup");
      body.append(form);
      for (const control of stocks.manualSetupNodes("method")) transfer(control, form);
      const assignments = node("section", "nutrition-stock-assignment-host");
      form.append(assignments);
      const catalogue = new Map(solver.fixedDoseCatalogue.map(item => [item.name, item.label]));
      const result = solver.lastResult;
      const names = [...new Set([...solver.allowedFertilizers, ...(result?.fertilizers || []).map(item => item.name)])];
      const materials = names.map(name => ({ name, label: catalogue.get(name) || name }));
      cleanup.push(stocks.mountManualPreparation(assignments, materials, result?.delivery_plan?.settings?.assignments || {}));
      addPanelButton(t("apply"), closePanel, true);
    } else if (["acid","prepAcid","temperature"].includes(key)) {
      for (const element of stocks.manualSetupNodes(key)) transfer(element);
      addPanelButton(t("apply"), closePanel, true);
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
      cleanup.push(() => { card.open = wasOpen; });
    } else if (key === "report") {
      renderFarmerReport(revision);
    } else if(key==="comparison"){
      if (!solver.lastResult) body.append(node("p", "hint", t("noResult")));
      transfer(q("solverTargetsResultsTable").closest(".solver-panel"));
    } else if(key==="inventory"||key==="chemistry"){
      const section=q(key==="inventory"?"solverInventory":"solverSolutionChemistry");
      body.append(node("p", "hint", ev(key === "inventory" ? 3 : 4)));
      transfer(section);
      addPanelButton(t("apply"), closePanel, true);
    }
    q("nutritionDetailTitle").tabIndex = -1;
    const entry = element?"nutritionTargetDraft":{ volume: "nutritionVolumeDraft", water: null }[key];
    (q(entry) || q("nutritionDetailTitle")).focus({ preventScroll: true });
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
      if(!solver.hasWueDraft&&!Object.entries(solver.targets).some(([k,v])=>!["Na","Cl"].includes(k)&&Number.isFinite(v))){open("formula",ex(2));return;}
      const automatic = q("solverAutoRecommend").checked;
      if(!automatic&&!solver.allowedFertilizers.length){open("fertilizer",ex(3));return;}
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
      open(elementKey ? "target-"+elementKey : key);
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
    if (panel.hidden) return;
    const key = panel.dataset.navigationKey;
    q("nutritionDetailTitle").textContent = targetKey(key)?(targetKey(key)==="N_total"?"N":targetKey(key))+" (mg/L)":t(key);
    if ([...cropKeys, "formula", "water", "ro", "waterBank", "method", "output", "fertilizer", "overrides", "guide"].includes(key)) {
      restore();
      renderDetail(key);
    }
  });
  return { refresh, renderDetail, leaveDetail, startIndustrialRecipe() {
    industrialSelected = true;
    open("water");
  } };
}

