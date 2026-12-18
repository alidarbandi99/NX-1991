import { columns } from "./locale_columns.js";
import { loadCatalog } from "./load_catalog.js";
const [atlas, settings, nutrition, tissue, waterGuidance, waterCaptions, soilGuidance, soilCaptions] = await Promise.all([
  loadCatalog("./atlas/guidance.js"),
  loadCatalog("./settings/guidance.js"),
  loadCatalog("./nutrition/guidance.js"),
  loadCatalog("./tissue/guidance.js"),
  loadCatalog("./water/guidance.js"),
  loadCatalog("./water/captions.js"),
  loadCatalog("./soil/guidance.js"),
  loadCatalog("./soil/captions.js"),
]);
const guidance = { ...atlas, ...settings, ...nutrition, ...tissue, ...soilGuidance, ...waterGuidance };
// Captions needed even when an optional workspace and its catalog are absent.
const commonCaptions = {
  "errors.profileNameRequired": ["Please enter a profile name.", "نام پروفایل را وارد کنید.", "Bitte einen Profilnamen angeben.", "Introduce un nombre de perfil.", "Voer een profielnaam in.", "请输入配置文件名。"],
  "home.alerts": ["Alerts", "هشدارها", "Warnungen", "Alertas", "Meldingen", "警报"],
  "home.automation": ["Automation", "اتوماسیون", "Automatisierung", "Automatización", "Automatisering", "自动化"],
  "home.back": ["Back", "بازگشت", "Zurück", "Atrás", "Terug", "返回"],
  "home.center": ["Locate field", "موقعیت قطعه", "Feld suchen", "Localizar parcela", "Perceel zoeken", "定位地块"],
  "home.chooseField": ["Choose field", "انتخاب قطعه", "Feld wählen", "Elegir parcela", "Perceel kiezen", "选择地块"],
  "home.compare": ["Compare", "مقایسه", "Vergleichen", "Comparar", "Vergelijken", "比较"],
  "home.fieldArea": ["Field area", "مساحت قطعه", "Feldfläche", "Superficie", "Perceeloppervlak", "地块面积"],
  "home.fieldAtlas": ["Field Atlas", "اطلس زمین", "Feldatlas", "Atlas de parcelas", "Perceelatlas", "地块图集"],
  "home.layers": ["Layers", "لایه‌ها", "Ebenen", "Capas", "Lagen", "图层"],
  "home.map": ["Map", "نقشه", "Karte", "Mapa", "Kaart", "地图"],
  "home.modules": ["Modules", "بخش‌ها", "Module", "Módulos", "Modules", "模块"],
  "home.navHome": ["Home", "خانه", "Start", "Inicio", "Start", "主页"],
  "home.noSearchResults": ["No matching modules", "بخشی پیدا نشد", "Keine passenden Module", "No hay módulos coincidentes", "Geen passende modules", "没有匹配的模块"],
  "home.nutrition": ["Nutrition Engine", "موتور تغذیه", "Nährstoffberechnung", "Cálculo nutricional", "Voedingsberekening", "营养计算"],
  "home.profile": ["Profile", "پروفایل", "Profil", "Perfil", "Profiel", "个人资料"],
  "home.reports": ["Reports", "گزارش‌ها", "Berichte", "Informes", "Rapporten", "报告"],
  "home.search": ["Search modules", "جست‌وجوی بخش‌ها", "Module suchen", "Buscar módulos", "Modules zoeken", "搜索模块"],
  "home.soilDescription": ["Soil fertility & texture", "حاصلخیزی و بافت خاک", "Fruchtbarkeit & Textur", "Fertilidad y textura", "Vruchtbaarheid en textuur", "土壤肥力与质地"],
  "home.soilLab": ["Soil Laboratory", "آزمایشگاه خاک", "Bodenlabor", "Laboratorio de suelo", "Bodemlaboratorium", "土壤实验室"],
  "home.title": ["Dashboard", "داشبورد", "Übersicht", "Panel", "Dashboard", "仪表板"],
  "land.title": ["Satellite land assessment", "ارزیابی ماهواره‌ای زمین", "Satellitengestützte Flächenbewertung", "Evaluación satelital del terreno", "Satellietbeoordeling van land", "卫星土地评估"],
  "land.world": ["ESA WorldCover — historical maps", "نقشه‌های تاریخی ESA WorldCover", "ESA WorldCover – historische Karten", "ESA WorldCover — mapas históricos", "ESA WorldCover — historische kaarten", "ESA WorldCover 历史地图"],
  "live.solution": ["Solution", "محلول", "Lösung", "Solución", "Oplossing", "溶液"],
  "science.air_temp_c": ["Air temperature", "دمای هوا", "Lufttemperatur", "Temperatura del aire", "Luchttemperatuur", "气温"],
  "science.climatePrint": ["Print report", "چاپ گزارش", "Bericht drucken", "Imprimir informe", "Rapport afdrukken", "打印报告"],
  "science.localNotice": ["Local calculation; no internet required.", "محاسبه محلی؛ بدون نیاز به اینترنت.", "Lokale Berechnung ohne Internet.", "Cálculo local sin internet.", "Lokale berekening zonder internet.", "本地计算，无需互联网。"],
  "science.rh_percent": ["Relative humidity", "رطوبت نسبی", "Relative Feuchte", "Humedad relativa", "Relatieve vochtigheid", "相对湿度"],
  "science.soilIssueDate": ["Report date", "تاریخ صدور گزارش", "Berichtsdatum", "Fecha del informe", "Rapportdatum", "报告日期"],
  "science.soilReportHigh": ["Upper limit / high", "حد بیشبود / بالا", "Obergrenze / hoch", "Límite superior / alto", "Bovengrens / hoog", "上限 / 偏高"],
  "science.soilReportLow": ["Lower limit / low", "حد کمبود / پایین", "Untergrenze / niedrig", "Límite inferior / bajo", "Ondergrens / laag", "下限 / 偏低"],
  "science.soilReportTarget": ["Optimal / middle", "حد مطلوب / میانی", "Optimal / mittel", "Óptimo / medio", "Optimaal / midden", "适宜 / 中等"],
  "science.soilReportValue": ["Soil test result", "نتیجه آزمایش", "Messwert", "Resultado", "Meetresultaat", "检测结果"],
  "stock.chemistryStatus.insufficient_evidence": ["Check the solution inputs", "ورودی‌های محلول را بررسی کنید", "Lösungsdaten prüfen", "Revisar los datos de la solución", "Controleer de oplossingsgegevens", "请检查溶液参数"],
  "stock.choose": ["Choose…", "انتخاب کنید…", "Auswählen…", "Elegir…", "Kiezen…", "请选择…"],
  "stock.failed": ["Unable to calculate stock preparation.", "محاسبه آماده‌سازی محلول مادر انجام نشد.", "Stammlösungsansatz konnte nicht berechnet werden.", "No se pudo calcular la preparación.", "Stockbereiding kon niet worden berekend.", "无法计算母液配制方案。"],
  "stock.migrationFailed": ["Unable to migrate saved stock settings. The original data is retained; create a new plan using RO/distilled water.", "تنظیمات قبلی مخازن منتقل نشد. داده اصلی محفوظ است. برنامه تازه‌ای با آب RO یا مقطر بسازید.", "Gespeicherte Stammlösungseinstellungen konnten nicht umgestellt werden. Die ursprünglichen Daten bleiben erhalten; einen neuen Ansatz mit RO-/destilliertem Wasser anlegen.", "No se pudieron migrar los ajustes guardados. Los datos originales se conservan; cree un nuevo plan con agua RO/destilada.", "Opgeslagen stockinstellingen konden niet worden omgezet. De oorspronkelijke gegevens blijven bewaard; maak een nieuw plan met RO/gedestilleerd water.", "无法迁移已保存的母液设置。原始数据仍保留；请使用反渗透水或蒸馏水建立新方案。"],
  "stock.stale": ["Inputs changed. Update the plan before preparing or exporting.", "ورودی‌ها تغییر کرده‌اند. قبل از تهیه یا دریافت خروجی، برنامه را به‌روزرسانی کنید.", "Eingaben geändert. Vor dem Ansetzen oder Export neu berechnen.", "Los datos han cambiado. Actualizar antes de preparar o exportar.", "Invoer gewijzigd. Werk het plan bij vóór bereiding of export.", "输入已变更。配制或导出前请更新方案。"],
  "tissue.close": ["Close", "بستن", "Schließen", "Cerrar", "Sluiten", "关闭"],
  "tissue.sufficient": ["Sufficient", "کفایت", "Ausreichend", "Suficiente", "Voldoende", "充足"],
  "waterLab.title": ["Water laboratory", "آزمایشگاه آب", "Wasserlabor", "Laboratorio de agua", "Waterlaboratorium", "水质实验室"],
  "workflow.stocksHint": ["Prepare direct solution or concentrates from your recipe", "تهیه محلول مستقیم یا محلول مادر از نسخه", "A/B/C aus dem aktuellen Rezept", "Preparar A/B/C a partir de la receta", "A/B/C uit het huidige recept", "根据当前配方配制 A/B/C 母液"],
};
const labCaptions = { ...commonCaptions, ...soilCaptions, ...waterCaptions };

export default Object.fromEntries(columns.map((locale, index) => [locale, Object.fromEntries([
  ...Object.entries(labCaptions).map(([key, texts]) => [key, texts[index]]),
  ...Object.entries(guidance).map(([key, texts]) => ["guidance." + key, texts[index]]),
])]));
