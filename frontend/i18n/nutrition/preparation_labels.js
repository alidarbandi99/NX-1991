export const compactAcidWords = {
  en:["Acid type","Current water pH","Water alkalinity (mg/L as CaCO₃)","Desired water pH","Product concentration (% by weight)","Product density (g/mL)","Water temperature (°C)","Temperature evidence","Preparation water (L)","Measured alkalinity (meq/L)","Desired remaining alkalinity (meq/L)","Enter a value","Choose a value","Confirm","Cancel","Enter a valid number or leave blank.","Select the exact value on the product label; these are numerical choices, not verified product assays.","Optional","More details"],
  fa:["نوع اسید","pH فعلی آب آبیاری","قلیائیت آب (mg/L بر مبنای CaCO₃)","pH موردنظر آب","غلظت اسید روی برچسب محصول (درصد وزنی)","چگالی اسید روی برچسب محصول (گرم بر میلی‌لیتر)","دمای آب (°C)","روش تعیین دما","حجم آب آماده‌سازی (لیتر)","قلیائیت فعلی آب (میلی‌اکی‌والان بر لیتر)","قلیائیت مطلوب پس از اسیدزنی (میلی‌اکی‌والان بر لیتر)","عدد را وارد کنید","انتخاب کنید","تأیید","انصراف","عدد معتبر وارد کنید یا کادر را خالی بگذارید.","عدد دقیق روی برچسب محصول را انتخاب کنید؛ این فهرست، آنالیز تأییدشده محصولات نیست.","اختیاری","جزئیات تخصصی"],
  de:["Säuretyp","Aktueller Wasser-pH","Alkalinität (mg/L als CaCO₃)","Gewünschter Wasser-pH","Produktkonzentration (Gewichts-%)","Produktdichte (g/mL)","Wassertemperatur (°C)","Temperaturquelle","Ansatzwasser (L)","Gemessene Alkalinität (meq/L)","Gewünschte Restalkalinität (meq/L)","Wert eingeben","Wert wählen","Bestätigen","Abbrechen","Gültige Zahl eingeben oder leer lassen.","Genauen Etikettwert wählen; Zahlen sind keine verifizierten Produktanalysen.","Optional","Fachdetails"],
  es:["Tipo de ácido","pH actual del agua","Alcalinidad (mg/L como CaCO₃)","pH deseado del agua","Concentración del producto (% en peso)","Densidad (g/mL)","Temperatura del agua (°C)","Origen de temperatura","Agua de preparación (L)","Alcalinidad medida (meq/L)","Alcalinidad residual deseada (meq/L)","Introducir valor","Elegir valor","Confirmar","Cancelar","Introduzca un número válido o deje vacío.","Elija el valor exacto de la etiqueta; los números no son análisis de productos verificados.","Opcional","Detalles técnicos"],
  nl:["Zuurtype","Huidige pH van water","Alkaliniteit (mg/L als CaCO₃)","Gewenste water-pH","Productconcentratie (gewichts-%)","Dichtheid (g/mL)","Watertemperatuur (°C)","Temperatuurbron","Bereidingswater (L)","Gemeten alkaliniteit (meq/L)","Gewenste restalkaliniteit (meq/L)","Waarde invoeren","Waarde kiezen","Bevestigen","Annuleren","Voer een geldig getal in of laat leeg.","Kies de exacte etiketwaarde; dit zijn geen geverifieerde productanalyses.","Optioneel","Technische details"],
  zh:["酸类型","当前水 pH","碱度（mg/L，以 CaCO₃ 计）","目标水 pH","产品浓度（质量百分比）","密度（g/mL）","水温（°C）","温度来源","配制用水（L）","实测碱度（meq/L）","目标剩余碱度（meq/L）","输入数值","选择数值","确认","取消","输入有效数字或留空。","选择标签上的准确数值；这些数值不是经验证的产品分析。","可选","技术详情"],
};

export const acidNames = {
  HNO3: ["Nitric acid", "اسید نیتریک", "Salpetersäure", "Ácido nítrico", "Salpeterzuur", "硝酸"],
  H2SO4: ["Sulfuric acid", "اسید سولفوریک", "Schwefelsäure", "Ácido sulfúrico", "Zwavelzuur", "硫酸"],
  H3PO4: ["Phosphoric acid", "اسید فسفریک", "Phosphorsäure", "Ácido fosfórico", "Fosforzuur", "磷酸"],
  C6H8O7: ["Citric acid", "اسید سیتریک", "Zitronensäure", "Ácido cítrico", "Citroenzuur", "柠檬酸"],
};

export const irrigationFormWords = {
  "fa": [
    "نوع اسید",
    "پی‌اچ اولیه آب",
    "پی‌اچ هدف آب",
    "مبنای قلیائیت",
    "خودکار از آزمایش آب",
    "دستی — ⁦mg/L as CaCO₃⁩",
    "دستی — ⁦meq/L⁩",
    "قلیائیت کل",
    "پی‌اچ آب مخلوط را پیش از کوددهی اندازه بگیرید.",
    "خلوص وزنی اسید (%)",
    "چگالی اسید ⁦(g/mL)⁩",
    "دمای آب ⁦(°C)⁩",
    "منبع دما",
    "بدون آزمایش RO، آب RO بدون یون فرض می‌شود؛ در صورت نیاز قلیائیت مخلوط را دستی وارد کنید."
  ],
  "en": [
    "Acid type",
    "Initial water pH",
    "Target water pH",
    "Alkalinity basis",
    "Auto · water analysis",
    "Manual · mg/L as CaCO₃",
    "Manual · meq/L",
    "Total alkalinity",
    "Measure mixed-water pH before fertilizer.",
    "Acid purity (wt %)",
    "Acid density (g/mL)",
    "Water temperature (°C)",
    "Temperature source",
    "Without measured RO, RO is assumed ion-free; enter measured blend alkalinity manually if needed."
  ],
  "de": [
    "Säuretyp",
    "Wasser-pH vorab",
    "Ziel-pH",
    "Alkalinitätsbasis",
    "Auto · Wasseranalyse",
    "Manuell · mg/L als CaCO₃",
    "Manuell · meq/L",
    "Gesamtalkalinität",
    "Mischwasser-pH vor Düngung messen.",
    "Säurereinheit (Gew.-%)",
    "Säuredichte (g/mL)",
    "Wassertemperatur (°C)",
    "Temperaturquelle",
    "Ohne RO-Analyse wird ionenfreies RO angenommen; ggf. gemessene Mischalkalinität eingeben."
  ],
  "es": [
    "Tipo de ácido",
    "pH inicial del agua",
    "pH objetivo del agua",
    "Base de alcalinidad",
    "Auto · análisis de agua",
    "Manual · mg/L como CaCO₃",
    "Manual · meq/L",
    "Alcalinidad total",
    "Mida el pH de la mezcla antes de fertilizar.",
    "Pureza en peso (%)",
    "Densidad (g/mL)",
    "Temperatura (°C)",
    "Origen de temperatura",
    "Sin análisis de RO se supone agua sin iones; si hace falta, introduzca la alcalinidad medida de la mezcla."
  ],
  "nl": [
    "Zuurtype",
    "Water-pH vooraf",
    "Doel-pH",
    "Alkaliniteitsbasis",
    "Auto · wateranalyse",
    "Handmatig · mg/L als CaCO₃",
    "Handmatig · meq/L",
    "Totale alkaliniteit",
    "Meet de pH van het mengwater vóór bemesting.",
    "Zuiverheid (gew. %)",
    "Dichtheid (g/mL)",
    "Watertemperatuur (°C)",
    "Temperatuurbron",
    "Zonder RO-analyse wordt ionenvrij RO aangenomen; voer zo nodig gemeten mengalkaliniteit in."
  ],
  "zh": [
    "酸类型",
    "初始水 pH",
    "目标水 pH",
    "碱度依据",
    "自动 · 水质分析",
    "手动 · mg/L（CaCO₃）",
    "手动 · meq/L",
    "总碱度",
    "施肥前测量混合水 pH。",
    "酸纯度（质量%）",
    "酸密度（g/mL）",
    "水温（°C）",
    "温度来源",
    "无 RO 实测时假定 RO 无离子；需要时手动输入混合水实测碱度。"
  ]
};

export const sharedWaterTemperatureLabels = {fa:"دمای آب از فرم «آزمایش آب» خوانده می‌شود؛ نیازی به ورود دوباره نیست.",en:"Water temperature is read from the Water analysis form; no repeat entry is needed.",de:"Wassertemperatur wird aus dem Wasseranalyseformular übernommen.",es:"La temperatura se toma del formulario de análisis del agua.",nl:"Watertemperatuur komt uit het wateranalyseformulier.",zh:"水温读取自水分析表单，无需重复录入。"};

export const optionalWords = {
  "fa": [
    "حجم واقعی آب پیش از کوددهی را وارد کنید؛ قلیائیت باقیمانده پی‌اچ هدف نیست.",
    "بدون اسید"
  ],
  "en": [
    "Enter actual water before fertilizer; remaining alkalinity is not target pH.",
    "No acid"
  ],
  "de": [
    "Tatsächliches Ansatzwasser eingeben; Restalkalinität ist kein Ziel-pH.",
    "Keine Säure"
  ],
  "es": [
    "Indique el agua real antes del fertilizante; la alcalinidad residual no es el pH objetivo.",
    "Sin ácido"
  ],
  "nl": [
    "Vul werkelijk water vóór bemesting in; restalkaliniteit is geen doel-pH.",
    "Geen zuur"
  ],
  "zh": [
    "填写施肥前实际水量；剩余碱度并非目标 pH。",
    "不加酸"
  ]
};

export const scopeLabels = {
        en: ["Direct solution water", "Tank"], fa: ["آب محلول مستقیم", "مخزن"],
        de: ["Wasser für Direktlösung", "Tank"], es: ["Agua de solución directa", "Tanque"],
        nl: ["Water voor directe oplossing", "Tank"], zh: ["直接配液用水", "储液罐"],
      };

export const liquidTemperatureWords = {
  en: ["Solubility assessment method","25 °C calculation reference","Actual temperature range","The model screens at 25 °C, not a measured irrigation or root-zone temperature. Temperature changes may affect solubility and precipitation.","Enter measured temperatures and the expected minimum and maximum to check the available reference range. This is not proof that a mixture cannot precipitate.","Inlet irrigation water (before fertilizer)","Final nutrient solution (after mixing)","Measured temperature (°C)","Expected minimum (°C)","Expected maximum (°C)","Optional: enter measured temperatures only. Leave unknown values blank."],
  fa: ["روش بررسی حلالیت کودها","دمای مرجع ۲۵ درجه سانتی‌گراد","بررسی حلالیت در بازه دمای واقعی","محاسبه حلالیت بر مبنای ۲۵ درجه انجام می‌شود؛ این عدد دمای اندازه‌گیری‌شده یا دمای مطلوب آبیاری نیست. تغییر دما می‌تواند بر حلالیت و رسوب اثر بگذارد.","دمای اندازه‌گیری‌شده و کمینه و بیشینه مورد انتظار را وارد کنید تا بازه موجود در منابع بررسی شود. این بررسی تضمین نبود رسوب در مخلوط نیست.","آب ورودی آبیاری (قبل از افزودن کود)","محلول غذایی نهایی (پس از اختلاط)","دمای اندازه‌گیری‌شده (درجه سانتی‌گراد)","کمترین دمای مورد انتظار (درجه سانتی‌گراد)","بیشترین دمای مورد انتظار (درجه سانتی‌گراد)","اختیاری: فقط دمای اندازه‌گیری‌شده را ثبت کنید. اگر نمی‌دانید، خالی بگذارید."],
  de: ["Methode zur Löslichkeitsprüfung","25 °C Rechenreferenz","Tatsächlicher Temperaturbereich","Die Prüfung erfolgt bei 25 °C, nicht bei einer gemessenen Bewässerungs- oder Wurzeltemperatur. Temperaturänderungen können Löslichkeit und Ausfällung beeinflussen.","Messwert und erwartetes Minimum und Maximum eingeben, um den verfügbaren Referenzbereich zu prüfen. Keine Garantie gegen Ausfällungen.","Bewässerungswasser vor Düngergabe","Nährlösung nach dem Mischen","Gemessene Temperatur (°C)","Erwartetes Minimum (°C)","Erwartetes Maximum (°C)","Optional: Nur gemessene Temperaturen eintragen. Unbekannte Werte leer lassen."],
  es: ["Método de evaluación de solubilidad","Referencia de cálculo de 25 °C","Intervalo real de temperaturas","La evaluación usa 25 °C, no una temperatura medida de riego o de raíces. Los cambios de temperatura pueden afectar a la solubilidad y la precipitación.","Introduzca la temperatura medida y los límites previstos para comprobar el intervalo de referencia disponible. No garantiza ausencia de precipitación.","Agua de riego antes del fertilizante","Solución nutritiva después de mezclar","Temperatura medida (°C)","Mínima prevista (°C)","Máxima prevista (°C)","Opcional: introduzca solo temperaturas medidas. Deje en blanco los valores desconocidos."],
  nl: ["Methode voor oplosbaarheidscontrole","Rekenreferentie van 25 °C","Werkelijk temperatuurbereik","De controle gebruikt 25 °C, niet een gemeten irrigatie- of worteltemperatuur. Temperatuurveranderingen kunnen oplosbaarheid en neerslag beïnvloeden.","Vul de gemeten temperatuur en het verwachte minimum en maximum in om het beschikbare referentiebereik te toetsen. Geen garantie tegen neerslag.","Irrigatiewater vóór toevoeging van meststof","Voedingsoplossing na mengen","Gemeten temperatuur (°C)","Verwacht minimum (°C)","Verwacht maximum (°C)","Optioneel: vul alleen gemeten temperaturen in. Laat onbekende waarden leeg."],
  zh: ["溶解度评估方法","25 °C 计算参考温度","实际温度范围","以25 °C为计算参考，并非实测灌溉水温或根区温度。温度变化可能影响溶解度和沉淀。","输入实测温度及预计最低和最高温度，以核查可用参考范围。不能保证混合液无沉淀。","施肥前的灌溉进水","混合后的最终营养液","实测温度（°C）","预计最低温度（°C）","预计最高温度（°C）","可选：仅填写实测温度，未知值留空。"],
};

export const temperatureTitles = {fa:"تنظیمات تکمیلی دما",en:"Additional temperature settings",de:"Weitere Temperatureinstellungen",es:"Ajustes adicionales de temperatura",nl:"Aanvullende temperatuurinstellingen",zh:"其他温度设置"};

export const manualStockWords = {
  "fa": [
    "مخزن",
    "تنظیمات تخصصی مخزن",
    "تخصیص کود به مخازن",
    "خودکار",
    "ابتدا کودها را در بانک کود انتخاب کنید.",
    "فقط کودهای دارای دوز در نسخه نهایی مصرف می‌شوند. تخصیص خودکار با موتور موجود انجام می‌شود؛ انتخاب دستی در محاسبه بررسی خواهد شد.",
    "پیشنهاد محاسبه",
    "حجم نهایی از کارت حجم محلول خوانده می‌شود؛ حجم محلول مادر مستقل است."
  ],
  "en": [
    "Tank",
    "Advanced tank settings",
    "Fertilizer assignment",
    "Automatic",
    "Select fertilizers in the fertilizer bank first.",
    "Only materials with a positive recipe dose are used. Automatic assignment uses the existing planner; manual choices are reviewed by it.",
    "Calculated suggestion",
    "Final volume comes from the solution volume card; stock volume is separate."
  ],
  "de": [
    "Behälter",
    "Erweiterte Behältereinstellungen",
    "Düngerzuordnung",
    "Automatisch",
    "Zuerst Dünger auswählen.",
    "Nur Dünger mit positiver Dosis werden verwendet. Automatische und manuelle Zuordnung werden vom bestehenden Planer geprüft.",
    "Berechneter Vorschlag",
    "Endvolumen aus der Lösungskarte; Stammlösungsvolumen separat."
  ],
  "es": [
    "Tanque",
    "Ajustes avanzados del tanque",
    "Asignación de fertilizantes",
    "Automático",
    "Seleccione fertilizantes primero.",
    "Solo se utilizan productos con dosis positiva. El planificador existente asigna o revisa las asignaciones manuales.",
    "Sugerencia calculada",
    "El volumen final procede de su tarjeta; el volumen madre es independiente."
  ],
  "nl": [
    "Tank",
    "Geavanceerde tankinstellingen",
    "Meststoftoewijzing",
    "Automatisch",
    "Selecteer eerst meststoffen.",
    "Alleen producten met positieve dosering worden gebruikt. De bestaande planner wijst toe of beoordeelt handmatige keuzes.",
    "Berekend voorstel",
    "Eindvolume komt uit de volumekaart; voorraadvolume is apart."
  ],
  "zh": [
    "储罐",
    "储罐高级设置",
    "肥料分配",
    "自动",
    "请先在肥料库选择肥料。",
    "仅使用配方中剂量大于零的肥料。现有引擎自动分配或审查手动选择。",
    "计算建议",
    "最终体积来自溶液体积卡，母液体积独立。"
  ]
};

export const automaticAssignmentNotice = {"fa":"تخصیص کودها خودکار است. نتیجه و هشدارهای سازگاری در گزارش نمایش داده می‌شوند.","en":"Fertilizers are assigned automatically. The report shows allocations and compatibility warnings.","de":"Dünger werden automatisch zugeordnet. Der Bericht zeigt Zuordnungen und Warnungen.","es":"La asignación de fertilizantes es automática. El informe muestra asignaciones y avisos.","nl":"Meststoffen worden automatisch toegewezen. Het rapport toont toewijzingen en waarschuwingen.","zh":"肥料自动分配，报告显示分配结果及兼容性警告。"};
