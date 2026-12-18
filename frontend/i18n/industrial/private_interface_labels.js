import { registerMessages } from "../runtime.js";
import { columns } from "../locale_columns.js";
const labels = {
  "home.industrialDescription": ["Equipment · injection · monitoring", "تجهیزات · تزریق · پایش", "Geräte · Injektion · Überwachung", "Equipos · inyección · monitorización", "Apparatuur · injectie · monitoring", "设备 · 注入 · 监测"],
  "stock.failed": ["Unable to calculate stock preparation.", "محاسبه آماده‌سازی محلول مادر انجام نشد.", "Stammlösungsansatz konnte nicht berechnet werden.", "No se pudo calcular la preparación.", "Stockbereiding kon niet worden berekend.", "无法计算母液配制方案。"],
};
registerMessages(Object.fromEntries(columns.map((locale, index) => [locale, Object.fromEntries(Object.entries(labels).map(([key, values]) => [key, values[index]]))])));
