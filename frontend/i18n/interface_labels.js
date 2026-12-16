import labels from "./industrial/overview_labels.js";
import nutrition from "./nutrition/guidance.js";
import industrial from "./industrial/guidance.js";
import tissue from "../app/tissue/guidance.js";
import { columns } from "./locale_columns.js";
const guidance = {
  ...nutrition, ...industrial, ...tissue,
  "land.field": [
    "Name the field, select its use and set its location or boundaries before requesting maps.",
    "نام زمین و محصول را انتخاب کنید. با GPS یا مختصات، محدوده را تعیین کنید؛ سپس ذخیره کنید.",
    "Feld benennen, Nutzung und Lage oder Grenzen vor der Kartenabfrage festlegen.",
    "Identifique la parcela, su uso y sus límites antes de solicitar mapas.",
    "Geef het perceel een naam, gebruik en locatie of grenzen vóór kaartaanvragen.",
    "先填写地块名称、用途和位置或边界，再请求地图。"
  ],
  "land.layers": [
    "Set the field location or boundaries, choose the map year and layer, then load the historical map.",
    "موقعیت زمین را تعیین کنید و یکی از لایه‌های نقشه تاریخی را دریافت کنید.",
    "Lage oder Grenzen der Fläche festlegen, Kartenjahr und Ebene wählen und die historische Karte laden.",
    "Defina la ubicación o los límites de la parcela, elija el año y la capa y cargue el mapa histórico.",
    "Stel de ligging of grenzen van het perceel in, kies jaar en laag en laad de historische kaart.",
    "设置地块位置或边界，选择年份和图层，然后加载历史地图。"
  ],
  "land.scenes": [
    "Choose dates, search scenes and select an index. Check cloud coverage and data quality before interpretation.",
    "برای بررسی سبزینگی و رطوبت، تصویر ماهواره‌ای مناسب را پیدا و تحلیل کنید. ابتدا تاریخ، سپس تصویر و شاخص را انتخاب کنید.",
    "Zeitraum, Szene und Index wählen; Wolken und Datenqualität vor der Auswertung prüfen.",
    "Elija fechas, escena e índice; revise nubes y calidad antes de interpretar.",
    "Kies datums, scène en index; controleer bewolking en datakwaliteit.",
    "选择日期、影像和指数；解读前检查云量与数据质量。"
  ],
  "land.soil": [
    "Choose property and depth. SoilGrids estimates do not replace laboratory samples.",
    "ویژگی و عمق خاک را انتخاب کنید؛ برآورد SoilGrids جای آزمایش خاک را نمی‌گیرد.",
    "Eigenschaft und Tiefe wählen; SoilGrids ersetzt keine Laborprobe.",
    "Elija propiedad y profundidad; SoilGrids no sustituye el laboratorio.",
    "Kies eigenschap en diepte; SoilGrids vervangt geen laboratoriumanalyse.",
    "选择土壤属性和深度；SoilGrids 估算不能代替实验室检测。"
  ],
  "land.report": [
    "Review and export the selected field record, including the recorded source and date.",
    "رکورد انتخاب‌شده زمین و منبع و تاریخ ثبت‌شده را بررسی و صادر کنید.",
    "Den gewählten Feldeintrag mit Quelle und Datum prüfen und exportieren.",
    "Revise y exporte el registro seleccionado con su fuente y fecha.",
    "Bekijk en exporteer het gekozen perceelrecord met bron en datum.",
    "查看并导出所选地块记录及其来源和日期。"
  ],
  "land.archive": [
    "Save, open or export real field records. Deleting a record removes it from the local archive.",
    "رکورد واقعی زمین را ذخیره، باز یا صادر کنید؛ حذف، رکورد را از آرشیو محلی برمی‌دارد.",
    "Feldaufzeichnungen speichern, öffnen oder exportieren; Löschen entfernt den lokalen Eintrag.",
    "Guarde, abra o exporte registros; eliminar los quita del archivo local.",
    "Sla perceelgegevens op, open of exporteer ze; verwijderen wist het lokale record.",
    "保存、打开或导出地块记录；删除会移除本地记录。"
  ],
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
  "settings.Devices": [
    "Configure equipment profiles and calibration; physical actuation needs separate commissioning.",
    "پروفایل تجهیزات و کالیبراسیون را تنظیم کنید؛ کنترل فیزیکی به راه‌اندازی مستقل نیاز دارد.",
    "Geräteprofile und Kalibrierung konfigurieren; physische Steuerung separat in Betrieb nehmen.",
    "Configure perfiles y calibración; el control físico requiere puesta en marcha independiente.",
    "Configureer apparatuur en kalibratie; fysieke besturing vereist aparte ingebruikname.",
    "配置设备档案和校准；实体控制需要独立调试。"
  ],
  "settings.Connectivity": [
    "Check runtime, network and connection evidence. Internet access alone is not cloud sync.",
    "محیط اجرا، شبکه و شواهد اتصال را بررسی کنید؛ دسترسی اینترنت به معنی همگام‌سازی ابری نیست.",
    "Laufzeit, Netzwerk und Verbindungen prüfen; Internet allein ist keine Cloud-Synchronisierung.",
    "Revise ejecución, red y conexiones; Internet no equivale a sincronización.",
    "Controleer runtime, netwerk en verbindingen; internet is geen cloudsynchronisatie.",
    "检查运行环境、网络和连接；联网不等于云同步。"
  ],
  "settings.System": [
    "Manage preferences, records, backup and maintenance. Review the effect before clearing or restoring records.",
    "تنظیمات، سوابق، پشتیبان‌گیری و نگهداری را مدیریت کنید؛ قبل از پاک‌کردن یا بازیابی اثر آن را بررسی کنید.",
    "Einstellungen, Aufzeichnungen, Sicherung und Wartung verwalten; Folgen vor Löschen prüfen.",
    "Gestione preferencias, registros y copias; revise efectos antes de borrar o restaurar.",
    "Beheer voorkeuren, records en back-ups; controleer gevolgen vóór wissen of herstellen.",
    "管理偏好、记录、备份与维护；删除或恢复前确认影响。"
  ],
  "settings.About": [
    "Review installed version, documentation and support links.",
    "نسخه نصب‌شده، مستندات و مسیرهای پشتیبانی را بررسی کنید.",
    "Installierte Version, Dokumentation und Support prüfen.",
    "Consulte versión instalada, documentación y soporte.",
    "Bekijk geïnstalleerde versie, documentatie en ondersteuning.",
    "查看安装版本、文档和支持链接。"
  ]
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
