// Nutrition-owned specialist destination captions; required by public navigation before workspace activation.
import { registerMessages } from "../runtime.js";
import { columns } from "../locale_columns.js";
const settingsLabels = {
  "Nutrition Defaults": ["پیش‌فرض‌های تغذیه","Nährstoffvorgaben","Valores de nutrición","Voedingsstandaarden","营养默认设置"],
  "Solver history limit": ["ظرفیت تاریخچه حل‌گر","Verlaufslimit","Límite del historial","Geschiedenislimiet","求解历史上限"],
  "Fertilizer & Formula Bank": ["بانک کود و فرمول","Dünger- & Rezeptbank","Banco de fertilizantes y fórmulas","Meststoffen- en formulebank","肥料与配方库"],
  "Solver and formula bank": ["حل‌گر و بانک فرمول","Solver & Rezeptbank","Solucionador y banco de fórmulas","Solver en formulebank","求解器与配方库"],
  "Clear solver history": ["پاک‌سازی تاریخچه حل‌گر","Solver-Verlauf löschen","Borrar historial del solucionador","Solvergeschiedenis wissen","清除求解历史"],
  "Fertilizer bank": ["بانک کود","Düngerbank","Banco de fertilizantes","Meststoffenbank","肥料库"],
};
registerMessages(Object.fromEntries(columns.map((locale, index) => [locale, Object.fromEntries(Object.entries(settingsLabels).map(([key, texts]) => ["settingsUi." + key, index === 0 ? key : texts[index-1]]))])), 20);
