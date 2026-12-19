import { columns } from "../locale_columns.js";
import { registerMessages } from "../runtime.js";
import bank0 from "./dashboard_messages.js";
registerMessages(bank0, 120);

// Former generic interface layer; its owner registers it with the original priority.
const ownerInterfaceCaptions = {
  "home.tissueSufficient": ["Sufficient", "کفایت", "Ausreichend", "Suficiente", "Voldoende", "充足"],
  "home.worldCover": ["ESA WorldCover — historical maps", "نقشه‌های تاریخی ESA WorldCover", "ESA WorldCover – historische Karten", "ESA WorldCover — mapas históricos", "ESA WorldCover — historische kaarten", "ESA WorldCover 历史地图"],
  "home.tissueStatus.deficient": ["Deficient", "کمبود", "Mangel", "Deficiencia", "Gebrek", "缺乏"],
  "home.tissueStatus.below": ["Below range", "کمتر از کفایت", "Unter Bereich", "Bajo rango", "Onder bereik", "低于范围"],
  "home.tissueStatus.above": ["Above range", "بالاتر از کفایت", "Über Bereich", "Sobre rango", "Boven bereik", "高于范围"],
  "home.tissueStatus.excess": ["Excess", "بیشبود", "Überschuss", "Exceso", "Overschot", "过量"],
  "home.tissueStatus.toxicity": ["Toxicity risk", "خطر سمیت", "Toxizitätsrisiko", "Riesgo de toxicidad", "Toxiciteitsrisico", "毒害风险"],
  "home.title": [
    "Dashboard",
    "داشبورد",
    "Übersicht",
    "Panel",
    "Dashboard",
    "仪表板"
  ]
};
registerMessages(Object.fromEntries(columns.map((locale,index) => [locale,Object.fromEntries(Object.entries(ownerInterfaceCaptions).map(([key,values]) => [key,values[index]]))])),30);
