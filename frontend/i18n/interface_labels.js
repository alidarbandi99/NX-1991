import atlas from "./atlas/guidance.js";
import settings from "./settings/guidance.js";
import labels from "./industrial/overview_labels.js";
import nutrition from "./nutrition/guidance.js";
import industrial from "./industrial/guidance.js";
import tissue from "../app/tissue/guidance.js";
import { columns } from "./locale_columns.js";
const guidance = {
  ...atlas, ...settings, ...nutrition, ...industrial, ...tissue,
  "soil.analysis": [
    "Enter laboratory values with the stated units and method, then calculate and save the sample.",
    "اعداد برگه آزمایش را با واحد و روش صحیح وارد، محاسبه و نمونه را ذخیره کنید.",
    "Laborwerte mit Einheit und Methode eingeben, berechnen und Probe speichern.",
    "Introduzca valores, unidades y método del laboratorio; calcule y guarde la muestra.",
    "Voer labwaarden, eenheden en methode in; bereken en bewaar het monster.",
    "输入实验室数值、单位和方法，计算并保存样本。"
  ],
  "soil.texture": [
    "Review sand, silt and clay from the measured sample; the texture class needs sufficient data.",
    "درصد شن، سیلت و رس نمونه را بررسی کنید؛ تعیین کلاس بافت به داده کافی نیاز دارد.",
    "Sand, Schluff und Ton prüfen; die Texturklasse benötigt ausreichende Daten.",
    "Revise arena, limo y arcilla; la clase textural requiere datos suficientes.",
    "Bekijk zand, silt en klei; de textuurklasse vereist voldoende gegevens.",
    "查看砂、粉砂和黏土；质地分类需要充分数据。"
  ],
  "soil.fertility": [
    "Review nutrient and fertility classifications against the selected reference, not a fertilizer prescription.",
    "رده‌بندی عناصر و حاصلخیزی را با مرجع انتخابی بررسی کنید؛ این بخش نسخه کودی نیست.",
    "Nährstoffe anhand der Referenz bewerten; kein Düngeplan.",
    "Revise nutrientes y fertilidad según la referencia; no es una receta de fertilización.",
    "Beoordeel nutriënten volgens de referentie; geen bemestingsrecept.",
    "根据所选参考评估养分与肥力；不是施肥处方。"
  ],
  "soil.history": [
    "Open a saved sample, compare samples or review their field records.",
    "نمونه ذخیره‌شده را باز کنید، نمونه‌ها را مقایسه یا سوابق زمین را بررسی کنید.",
    "Gespeicherte Proben öffnen, vergleichen oder Feldaufzeichnungen prüfen.",
    "Abra o compare muestras guardadas y consulte registros de parcelas.",
    "Open of vergelijk opgeslagen monsters en bekijk perceelgegevens.",
    "打开或比较已保存样本，查看地块记录。"
  ],
  "soil.reference": [
    "Choose the appropriate reference, field and crop context for interpretation.",
    "مرجع، زمین و شرایط گیاه مناسب را برای تفسیر انتخاب کنید.",
    "Passende Referenz, Feld und Kulturkontext wählen.",
    "Elija referencia, parcela y cultivo adecuados.",
    "Kies de passende referentie, het perceel en de gewascontext.",
    "选择适当参考、地块和作物背景。"
  ],
  "soil.physical": [
    "Review measured soil physical properties and root depth; missing values are not zero.",
    "ویژگی‌های فیزیکی اندازه‌گیری‌شده و عمق ریشه را بررسی کنید؛ داده ناموجود صفر نیست.",
    "Bodenphysik und Wurzeltiefe prüfen; fehlende Werte sind nicht null.",
    "Revise propiedades físicas y profundidad radicular; los datos ausentes no son cero.",
    "Bekijk fysische eigenschappen en worteldiepte; ontbrekende waarden zijn geen nul.",
    "查看土壤物理性质和根深；缺失值不等于零。"
  ],
  "water.analysis": [
    "Enter the lab report in the displayed units. Leave unmeasured values empty.",
    "نتایج برگه آزمایش را با واحد نمایش‌داده‌شده وارد کنید؛ مقدار اندازه‌گیری‌نشده را خالی بگذارید.",
    "Laborwerte in angezeigten Einheiten eingeben; nicht gemessene Werte leer lassen.",
    "Introduzca los valores en las unidades indicadas; deje vacíos los no medidos.",
    "Voer labwaarden in de getoonde eenheden in; laat ongemeten waarden leeg.",
    "按显示单位输入实验室结果；未测数值留空。"
  ],
  "water.ions": [
    "Review the measured ion composition and ionic balance before interpreting water quality.",
    "ترکیب یون‌ها و تعادل یونی اندازه‌گیری‌شده را پیش از تفسیر کیفیت آب بررسی کنید.",
    "Ionenzusammensetzung und Ionenbilanz vor der Auswertung prüfen.",
    "Revise composición iónica y balance antes de interpretar la calidad.",
    "Controleer ionensamenstelling en ionenbalans vóór interpretatie.",
    "解读水质前检查实测离子组成和离子平衡。"
  ],
  "water.charts": [
    "Read the plots using the sample values and stated method; missing data can limit a chart.",
    "نمودارها را با اعداد نمونه و روش ذکرشده بخوانید؛ کمبود داده ممکن است نمودار را محدود کند.",
    "Diagramme anhand der Probe und Methode lesen; fehlende Werte begrenzen die Aussage.",
    "Lea los gráficos con los valores y método indicados; los datos faltantes limitan su interpretación.",
    "Lees grafieken met monsterwaarden en methode; ontbrekende gegevens beperken de grafiek.",
    "结合样本数值和方法阅读图表；缺失数据会限制图表解读。"
  ],
  "water.history": [
    "Open a saved water sample or compare results from different sampling dates.",
    "نمونه آب ذخیره‌شده را باز کنید یا نتایج تاریخ‌های مختلف را مقایسه کنید.",
    "Gespeicherte Wasserproben öffnen oder Probenahmedaten vergleichen.",
    "Abra muestras guardadas o compare distintas fechas.",
    "Open opgeslagen watermonsters of vergelijk verschillende datums.",
    "打开已保存水样或比较不同采样日期的结果。"
  ],
  "water.report": [
    "Review the interpretation and export the report for the selected sample.",
    "تفسیر را بررسی و گزارش نمونه انتخابی را صادر کنید.",
    "Auswertung prüfen und Bericht der gewählten Probe exportieren.",
    "Revise la interpretación y exporte el informe de la muestra.",
    "Bekijk de interpretatie en exporteer het monsterrapport.",
    "查看解读并导出所选样本报告。"
  ],
  "water.settings": [
    "Set the default water use and display precision; this does not change measured values.",
    "نوع مصرف پیش‌فرض و دقت نمایش را تعیین کنید؛ مقدار اندازه‌گیری‌شده تغییر نمی‌کند.",
    "Standardnutzung und Anzeigegenauigkeit einstellen; Messwerte bleiben unverändert.",
    "Configure uso y precisión de pantalla; no cambia los valores medidos.",
    "Stel gebruik en weergaveprecisie in; meetwaarden veranderen niet.",
    "设置默认用途和显示精度；不会改变实测数值。"
  ],
};
const labCaptions = {
  "science.drySoilUnit": ["mg/kg · dry soil", "mg/kg · خاک خشک", "mg/kg · trockener Boden", "mg/kg · suelo seco", "mg/kg · droge grond", "mg/kg · 干土"],
  "waterLab.workspace.balanceScreen": ["Measured-ion QA screen", "کنترل بار یون‌های اندازه‌گیری‌شده", "Prüfung der gemessenen Ionen", "Control de iones medidos", "Controle van gemeten ionen", "实测离子质量检查"],
  "waterLab.workspace.balanceReview": ["Review laboratory data", "بازبینی برگه آزمایش لازم است", "Labordaten prüfen", "Revisar datos de laboratorio", "Controleer de laboratoriumgegevens", "请复核实验室数据"],
  "waterLab.workspace.balanceWithin": ["Within 10% screening band", "در محدوده غربالگری ۱۰٪", "Im Prüfbereich von 10 %", "Dentro del margen del 10 %", "Binnen de controlemarge van 10%", "在 10% 筛查范围内"],
  "waterLab.workspace.screening.above": ["Above screening threshold", "بالاتر از حد غربالگری", "Über dem Prüfwert", "Por encima del umbral", "Boven de grenswaarde", "高于筛查阈值"],
  "waterLab.workspace.screening.below": ["Below screening threshold", "پایین‌تر از حد غربالگری", "Unter dem Prüfwert", "Por debajo del umbral", "Onder de grenswaarde", "低于筛查阈值"],
  "waterLab.workspace.screening.boundary": ["At screening threshold", "روی مرز", "Am Prüfwert", "En el umbral", "Op de grenswaarde", "达到筛查阈值"],
};

export const hasIndustrialLabel = value => Object.prototype.hasOwnProperty.call(labels, value);
export default Object.fromEntries(columns.map((locale, index) => [locale, Object.fromEntries([
  ...Object.entries(labCaptions).map(([key, texts]) => [key, texts[index]]),
  ...Object.entries(guidance).map(([key, texts]) => ["guidance." + key, texts[index]]),
  ...Object.entries(labels).map(([key, texts]) => ["industrialOverview." + key, index ? texts[index - 1] : key]),
])]));
