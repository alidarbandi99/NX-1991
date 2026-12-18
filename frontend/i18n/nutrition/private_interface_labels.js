import { registerMessages } from "../runtime.js";
import { columns } from "../locale_columns.js";
const labels = {
  "home.nutritionDetail": ["Fertilizer recipe · EC", "فرمول کود · EC", "Düngerrezept · EC", "Receta de fertilizante · CE", "Mestrecept · EC", "肥料配方 · EC"],
  "solver.farmer.sharePdf": ["Share PDF", "اشتراک‌گذاری PDF", "PDF teilen", "Compartir PDF", "PDF delen", "分享 PDF"],
  "home.nutrition": ["Nutrition Engine", "موتور تغذیه", "Nährstoffberechnung", "Cálculo nutricional", "Voedingsberekening", "营养计算"],
  "stock.failed": ["Unable to calculate stock preparation.", "محاسبه آماده‌سازی محلول مادر انجام نشد.", "Stammlösungsansatz konnte nicht berechnet werden.", "No se pudo calcular la preparación.", "Stockbereiding kon niet worden berekend.", "无法计算母液配制方案。"],
};
registerMessages(Object.fromEntries(columns.map((locale, index) => [locale, Object.fromEntries(Object.entries(labels).map(([key, values]) => [key, values[index]]))])));

// Former generic interface layer; its owner registers it with the original priority.
const ownerInterfaceCaptions = {
  "stock.chemistryStatus.insufficient_evidence": [
    "Check the solution inputs",
    "ورودی‌های محلول را بررسی کنید",
    "Lösungsdaten prüfen",
    "Revisar los datos de la solución",
    "Controleer de oplossingsgegevens",
    "请检查溶液参数"
  ],
  "stock.choose": [
    "Choose…",
    "انتخاب کنید…",
    "Auswählen…",
    "Elegir…",
    "Kiezen…",
    "请选择…"
  ],
  "stock.migrationFailed": [
    "Unable to migrate saved stock settings. The original data is retained; create a new plan using RO/distilled water.",
    "تنظیمات قبلی مخازن منتقل نشد. داده اصلی محفوظ است. برنامه تازه‌ای با آب RO یا مقطر بسازید.",
    "Gespeicherte Stammlösungseinstellungen konnten nicht umgestellt werden. Die ursprünglichen Daten bleiben erhalten; einen neuen Ansatz mit RO-/destilliertem Wasser anlegen.",
    "No se pudieron migrar los ajustes guardados. Los datos originales se conservan; cree un nuevo plan con agua RO/destilada.",
    "Opgeslagen stockinstellingen konden niet worden omgezet. De oorspronkelijke gegevens blijven bewaard; maak een nieuw plan met RO/gedestilleerd water.",
    "无法迁移已保存的母液设置。原始数据仍保留；请使用反渗透水或蒸馏水建立新方案。"
  ],
  "stock.stale": [
    "Inputs changed. Update the plan before preparing or exporting.",
    "ورودی‌ها تغییر کرده‌اند. قبل از تهیه یا دریافت خروجی، برنامه را به‌روزرسانی کنید.",
    "Eingaben geändert. Vor dem Ansetzen oder Export neu berechnen.",
    "Los datos han cambiado. Actualizar antes de preparar o exportar.",
    "Invoer gewijzigd. Werk het plan bij vóór bereiding of export.",
    "输入已变更。配制或导出前请更新方案。"
  ]
};
registerMessages(Object.fromEntries(columns.map((locale,index) => [locale,Object.fromEntries(Object.entries(ownerInterfaceCaptions).map(([key,values]) => [key,values[index]]))])),30);
