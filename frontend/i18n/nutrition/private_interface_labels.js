import { registerMessages } from "../runtime.js";
import { columns } from "../locale_columns.js";
const labels = {
  "solver.farmer.sharePdf": ["Share PDF", "اشتراک‌گذاری PDF", "PDF teilen", "Compartir PDF", "PDF delen", "分享 PDF"],
  "home.nutrition": ["Nutrition Engine", "موتور تغذیه", "Nährstoffberechnung", "Cálculo nutricional", "Voedingsberekening", "营养计算"],
  "stock.failed": ["Unable to calculate stock preparation.", "محاسبه آماده‌سازی محلول مادر انجام نشد.", "Stammlösungsansatz konnte nicht berechnet werden.", "No se pudo calcular la preparación.", "Stockbereiding kon niet worden berekend.", "无法计算母液配制方案。"],
};
registerMessages(Object.fromEntries(columns.map((locale, index) => [locale, Object.fromEntries(Object.entries(labels).map(([key, values]) => [key, values[index]]))])));
