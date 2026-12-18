import { registerMessages } from "../runtime.js";
import { columns } from "../locale_columns.js";
import bank0 from "./tissue_messages.js";
import bank1 from "./context_messages.js";
import guidance from "./guidance.js";
registerMessages(bank0, 50);
registerMessages(bank1, 100);
registerMessages(Object.fromEntries(columns.map((locale, index) => [locale, Object.fromEntries(Object.entries(guidance).map(([key, texts]) => ["guidance." + key, texts[index]]))])), 30);

// Former generic interface layer; its owner registers it with the original priority.
const ownerInterfaceCaptions = {
  "tissue.above": [
    "Above range",
    "بالاتر از کفایت",
    "Über Bereich",
    "Sobre rango",
    "Boven bereik",
    "高于范围"
  ],
  "tissue.below": [
    "Below range",
    "کمتر از کفایت",
    "Unter Bereich",
    "Bajo rango",
    "Onder bereik",
    "低于范围"
  ],
  "tissue.deficient": [
    "Deficient",
    "کمبود",
    "Mangel",
    "Deficiencia",
    "Gebrek",
    "缺乏"
  ],
  "tissue.excess": [
    "Excess",
    "بیشبود",
    "Überschuss",
    "Exceso",
    "Overschot",
    "过量"
  ],
  "tissue.toxicity": [
    "Toxicity risk",
    "خطر سمیت",
    "Toxizitätsrisiko",
    "Riesgo de toxicidad",
    "Toxiciteitsrisico",
    "毒害风险"
  ],
  "tissue.sufficient": [
    "Sufficient",
    "کفایت",
    "Ausreichend",
    "Suficiente",
    "Voldoende",
    "充足"
  ]
};
registerMessages(Object.fromEntries(columns.map((locale,index) => [locale,Object.fromEntries(Object.entries(ownerInterfaceCaptions).map(([key,values]) => [key,values[index]]))])),30);
