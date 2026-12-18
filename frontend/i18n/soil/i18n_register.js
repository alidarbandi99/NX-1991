import { registerMessages, registerStructuredLabels } from "../runtime.js";
import { columns } from "../locale_columns.js";
import bank0 from "./science_messages.js";
import bank1 from "./context_messages.js";
import guidance from "./guidance.js";
import captions from "./captions.js";
import * as structured from "./laboratory_labels.js";
registerMessages(bank0, 60);
registerMessages(bank1, 90);
registerMessages(Object.fromEntries(columns.map((locale, index) => [locale, Object.fromEntries(Object.entries(guidance).map(([key, texts]) => ["guidance." + key, texts[index]]))])), 30);
registerMessages(Object.fromEntries(columns.map((locale, index) => [locale, Object.fromEntries(Object.entries(captions).map(([key, texts]) => [key, texts[index]]))])), 30);
const { soilStages, ...groups } = structured;
registerStructuredLabels(Object.fromEntries(columns.map((locale, index) => [locale, { ...Object.fromEntries(Object.entries(groups).map(([key, values]) => [key, values[locale]])), soilStages: Object.fromEntries(Object.entries(soilStages).map(([key, values]) => [key, values[index]])) }])));

// Former generic interface layer; its owner registers it with the original priority.
const ownerInterfaceCaptions = {
  "home.soilDescription": [
    "Soil fertility & texture",
    "حاصلخیزی و بافت خاک",
    "Fruchtbarkeit & Textur",
    "Fertilidad y textura",
    "Vruchtbaarheid en textuur",
    "土壤肥力与质地"
  ],
  "science.soilIssueDate": [
    "Report date",
    "تاریخ صدور گزارش",
    "Berichtsdatum",
    "Fecha del informe",
    "Rapportdatum",
    "报告日期"
  ],
  "science.soilReportHigh": [
    "Upper limit / high",
    "حد بیشبود / بالا",
    "Obergrenze / hoch",
    "Límite superior / alto",
    "Bovengrens / hoog",
    "上限 / 偏高"
  ],
  "science.soilReportLow": [
    "Lower limit / low",
    "حد کمبود / پایین",
    "Untergrenze / niedrig",
    "Límite inferior / bajo",
    "Ondergrens / laag",
    "下限 / 偏低"
  ],
  "science.soilReportTarget": [
    "Optimal / middle",
    "حد مطلوب / میانی",
    "Optimal / mittel",
    "Óptimo / medio",
    "Optimaal / midden",
    "适宜 / 中等"
  ],
  "science.soilReportValue": [
    "Soil test result",
    "نتیجه آزمایش",
    "Messwert",
    "Resultado",
    "Meetresultaat",
    "检测结果"
  ]
};
registerMessages(Object.fromEntries(columns.map((locale,index) => [locale,Object.fromEntries(Object.entries(ownerInterfaceCaptions).map(([key,values]) => [key,values[index]]))])),30);
registerMessages({
  "en": {
    "science.rating_metal_above": "Above contamination limit",
    "science.rating_metal_below": "Within this contamination limit",
    "science.labAtomic": "Atomic absorption (reported laboratory result)",
    "science.labFlame": "Flame photometry (reported laboratory result)",
    "science.rating_slightly_alkaline": "Slightly alkaline (target range)",
    "science.rating_lime_low": "Low lime",
    "science.rating_lime_medium": "Moderate lime",
    "science.rating_lime_high": "Calcareous",
    "science.rating_slight_salinity": "Slightly saline",
    "science.rating_moderate_salinity": "Moderately saline",
    "science.rating_strong_salinity": "Strongly saline",
    "science.rating_extreme_salinity": "Extremely saline",
    "science.rating_possible_toxicity": "Toxicity risk",
    "science.rating_adequate_or_higher": "At or above critical level",
    "science.rating_borderline": "Marginal",
    "science.depth": "Sample depth (cm)",
    "science.originalFa": "Detailed original soil report is in Persian; English scientific codes are retained.",
    "science.englishScope": "English structured report; detailed Persian original is preserved in the exported data."
  },
  "fa": {
    "science.rating_metal_above": "بالاتر از حد آلودگی",
    "science.rating_metal_below": "در حد مجاز این شاخص",
    "science.labAtomic": "جذب اتمی (نتیجه گزارش آزمایشگاه)",
    "science.labFlame": "شعله‌سنجی (نتیجه گزارش آزمایشگاه)",
    "science.rating_slightly_alkaline": "کمی قلیایی (مطلوب)",
    "science.rating_lime_low": "آهک کم",
    "science.rating_lime_medium": "آهک متوسط",
    "science.rating_lime_high": "آهکی",
    "science.rating_slight_salinity": "اندکی شور",
    "science.rating_moderate_salinity": "شور متوسط",
    "science.rating_strong_salinity": "شور شدید",
    "science.rating_extreme_salinity": "بسیار شور",
    "science.rating_possible_toxicity": "خطر سمیت",
    "science.rating_adequate_or_higher": "بالاتر از حد کمبود",
    "science.rating_borderline": "مرزی",
    "science.depth": "عمق نمونه (سانتی‌متر)",
    "science.originalFa": "گزارش اصلی فارسی است.",
    "science.englishScope": "گزارش ساختاریافته انگلیسی؛ متن تفصیلی فارسی در داده خروجی حفظ شده است."
  },
  "de": {
    "science.rating_metal_above": "Über der Belastungsgrenze",
    "science.rating_metal_below": "Innerhalb dieser Belastungsgrenze",
    "science.labAtomic": "Atomabsorption (Laborwert)",
    "science.labFlame": "Flammenphotometrie (Laborwert)",
    "science.rating_slightly_alkaline": "Leicht alkalisch (Zielbereich)",
    "science.rating_lime_low": "Kalkarm",
    "science.rating_lime_medium": "Mittlerer Kalkgehalt",
    "science.rating_lime_high": "Kalkreich",
    "science.rating_slight_salinity": "Leicht salzhaltig",
    "science.rating_moderate_salinity": "Mäßig salzhaltig",
    "science.rating_strong_salinity": "Stark salzhaltig",
    "science.rating_extreme_salinity": "Extrem salzhaltig",
    "science.rating_possible_toxicity": "Toxizitätsrisiko",
    "science.rating_adequate_or_higher": "Am oder über kritischem Wert",
    "science.rating_borderline": "Grenzwertig",
    "science.depth": "Probentiefe (cm)",
    "science.originalFa": "Der Originalbericht ist persisch; englische Fachcodes bleiben erhalten.",
    "science.englishScope": "Strukturierter englischer Bericht; persisches Original im Export."
  },
  "es": {
    "science.rating_metal_above": "Por encima del límite de contaminación",
    "science.rating_metal_below": "Dentro de este límite",
    "science.labAtomic": "Absorción atómica (resultado del laboratorio)",
    "science.labFlame": "Fotometría de llama (resultado del laboratorio)",
    "science.rating_slightly_alkaline": "Ligeramente alcalino (rango objetivo)",
    "science.rating_lime_low": "Cal baja",
    "science.rating_lime_medium": "Cal media",
    "science.rating_lime_high": "Calcáreo",
    "science.rating_slight_salinity": "Ligeramente salino",
    "science.rating_moderate_salinity": "Moderadamente salino",
    "science.rating_strong_salinity": "Muy salino",
    "science.rating_extreme_salinity": "Extremadamente salino",
    "science.rating_possible_toxicity": "Riesgo de toxicidad",
    "science.rating_adequate_or_higher": "En o por encima del límite crítico",
    "science.rating_borderline": "Marginal",
    "science.depth": "Profundidad (cm)",
    "science.originalFa": "El informe original está en persa; se conservan códigos científicos en inglés.",
    "science.englishScope": "Informe estructurado en inglés; original persa en la exportación."
  },
  "nl": {
    "science.rating_metal_above": "Boven verontreinigingsgrens",
    "science.rating_metal_below": "Binnen deze verontreinigingsgrens",
    "science.labAtomic": "Atoomabsorptie (laboratoriumresultaat)",
    "science.labFlame": "Vlamfotometrie (laboratoriumresultaat)",
    "science.rating_slightly_alkaline": "Licht alkalisch (streefgebied)",
    "science.rating_lime_low": "Kalkarm",
    "science.rating_lime_medium": "Matig kalkrijk",
    "science.rating_lime_high": "Kalkrijk",
    "science.rating_slight_salinity": "Licht zout",
    "science.rating_moderate_salinity": "Matig zout",
    "science.rating_strong_salinity": "Sterk zout",
    "science.rating_extreme_salinity": "Extreem zout",
    "science.rating_possible_toxicity": "Toxiciteitsrisico",
    "science.rating_adequate_or_higher": "Op of boven kritieke grens",
    "science.rating_borderline": "Grensgeval",
    "science.depth": "Monsterdiepte (cm)",
    "science.originalFa": "Origineel rapport in het Perzisch; Engelse vakcodes blijven behouden.",
    "science.englishScope": "Gestructureerd Engels rapport; Perzisch origineel in export."
  },
  "zh": {
    "science.rating_metal_above": "超过污染限值",
    "science.rating_metal_below": "在该污染限值内",
    "science.labAtomic": "原子吸收（实验室报告值）",
    "science.labFlame": "火焰光度（实验室报告值）",
    "science.rating_slightly_alkaline": "微碱性（目标范围）",
    "science.rating_lime_low": "低石灰",
    "science.rating_lime_medium": "中等石灰",
    "science.rating_lime_high": "钙质土",
    "science.rating_slight_salinity": "轻度盐渍",
    "science.rating_moderate_salinity": "中度盐渍",
    "science.rating_strong_salinity": "重度盐渍",
    "science.rating_extreme_salinity": "极重盐渍",
    "science.rating_possible_toxicity": "毒性风险",
    "science.rating_adequate_or_higher": "达到或超过临界值",
    "science.rating_borderline": "临界",
    "science.depth": "采样深度（厘米）",
    "science.originalFa": "原始报告为波斯语；保留英文科学代码。",
    "science.englishScope": "英文结构化报告；导出保留波斯语原文。"
  }
},80);
