import { registerMessages } from "../runtime.js";
import { columns } from "../locale_columns.js";
const labels = {
  "industrial.stock.failed": ["Industrial operation failed.", "عملیات صنعتی انجام نشد.", "Industrievorgang fehlgeschlagen.", "La operación industrial ha fallado.", "Industriële bewerking mislukt.", "工业操作失败。"],
  "industrial.stock.stale": ["Inputs changed. Update the plan before preparing or exporting.", "ورودی‌ها تغییر کرده‌اند. قبل از تهیه یا دریافت خروجی، برنامه را به‌روزرسانی کنید.", "Eingaben geändert. Vor dem Ansetzen oder Export neu berechnen.", "Los datos han cambiado. Actualizar antes de preparar o exportar.", "Invoer gewijzigd. Werk het plan bij vóór bereiding of export.", "输入已变更。配制或导出前请更新方案。"],
};
registerMessages(Object.fromEntries(columns.map((locale, index) => [locale, Object.fromEntries(Object.entries(labels).map(([key, values]) => [key, values[index]]))])));
