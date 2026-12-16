const keys = [
  "title", "tagline", "greenhouse", "mapPreview", "chooseField", "layers", "center",
  "leafVpd", "plantNutrition", "npkShare", "irrigation", "batchVolume", "quick", "viewAll",
  "newRecipe", "waterTest", "tissueTest", "compare", "navHome", "modules", "map", "reports",
  "profile", "nutrition", "nutritionDetail", "laboratory", "labDetail", "climate", "climateDetail",
  "automation", "automationDetail", "alerts", "noAlerts", "lastReading", "vpdBelow", "vpdAbove", "back",
];

const values = {
  en: [
    "Dashboard", "Smart Farming Platform", "My greenhouse", "Illustration", "Choose field", "Layers", "Locate field",
    "VPD (leaf)", "Plant nutrition", "N · P · K share (%)", "Irrigation & water", "Recipe volume", "Quick actions", "View all",
    "New recipe", "Water test", "Tissue test", "Compare", "Home", "Modules", "Map", "Reports",
    "Profile", "Nutrition Engine", "Fertilizer recipe · EC", "Laboratory", "Water · Soil · Tissue", "Climate Management", "VPD · Light · Ventilation",
    "Automation", "Pumps · Tanks · Dosing", "Alerts", "No climate alert recorded", "Last reading", "Leaf VPD below target", "Leaf VPD above target",
    "Back",
  ],
  fa: [
    "داشبورد", "سامانه هوشمند کشاورزی", "گلخانهٔ من", "تصویر نمونه", "انتخاب قطعه", "لایه‌ها", "موقعیت قطعه",
    "VPD برگ", "تغذیه گیاه", "سهم N · P · K (٪)", "آبیاری و آب", "حجم نسخه", "اقدامات سریع", "مشاهدهٔ همه",
    "فرمول جدید", "آزمایش آب", "آزمایش بافت", "مقایسه", "خانه", "بخش‌ها", "نقشه", "گزارش‌ها",
    "پروفایل", "موتور تغذیه", "فرمول کود · EC", "آزمایشگاه", "آب · خاک · بافت", "مدیریت اقلیم", "VPD · نور · تهویه",
    "اتوماسیون", "پمپ · مخزن · تزریق", "هشدارها", "هشدار اقلیمی ثبت نشده", "آخرین قرائت", "VPD برگ پایین‌تر از هدف", "VPD برگ بالاتر از هدف",
    "بازگشت",
  ],
  de: [
    "Übersicht", "Intelligente Landwirtschaft", "Mein Gewächshaus", "Beispielbild", "Feld wählen", "Ebenen", "Feld suchen",
    "Blatt-VPD", "Pflanzenernährung", "N · P · K-Anteil (%)", "Bewässerung und Wasser", "Rezeptvolumen", "Schnellzugriff", "Alle anzeigen",
    "Neues Rezept", "Wassertest", "Gewebeanalyse", "Vergleichen", "Start", "Module", "Karte", "Berichte",
    "Profil", "Nährstoffberechnung", "Düngerrezept · EC", "Labor", "Wasser · Boden · Gewebe", "Klimamanagement", "VPD · Licht · Lüftung",
    "Automatisierung", "Pumpen · Tanks · Dosierung", "Warnungen", "Keine Klimawarnung erfasst", "Letzte Messung", "Blatt-VPD unter Ziel", "Blatt-VPD über Ziel",
    "Zurück",
  ],
  es: [
    "Panel", "Agricultura inteligente", "Mi invernadero", "Ilustración", "Elegir parcela", "Capas", "Localizar parcela",
    "DPV foliar", "Nutrición vegetal", "Proporción N · P · K (%)", "Riego y agua", "Volumen de la receta", "Acciones rápidas", "Ver todo",
    "Nueva receta", "Análisis de agua", "Análisis foliar", "Comparar", "Inicio", "Módulos", "Mapa", "Informes",
    "Perfil", "Cálculo nutricional", "Receta de fertilizante · CE", "Laboratorio", "Agua · Suelo · Tejidos", "Gestión del clima", "DPV · Luz · Ventilación",
    "Automatización", "Bombas · Tanques · Dosis", "Alertas", "Sin alertas climáticas registradas", "Última lectura", "DPV foliar bajo el objetivo", "DPV foliar sobre el objetivo",
    "Atrás",
  ],
  nl: [
    "Dashboard", "Slimme landbouw", "Mijn kas", "Voorbeeldafbeelding", "Perceel kiezen", "Lagen", "Perceel zoeken",
    "Blad-VPD", "Plantenvoeding", "N · P · K-aandeel (%)", "Irrigatie en water", "Receptvolume", "Snelle acties", "Alles bekijken",
    "Nieuw recept", "Watertest", "Weefseltest", "Vergelijken", "Start", "Modules", "Kaart", "Rapporten",
    "Profiel", "Voedingsberekening", "Mestrecept · EC", "Laboratorium", "Water · Bodem · Weefsel", "Klimaatbeheer", "VPD · Licht · Ventilatie",
    "Automatisering", "Pompen · Tanks · Dosering", "Meldingen", "Geen klimaatmelding geregistreerd", "Laatste meting", "Blad-VPD onder doel", "Blad-VPD boven doel",
    "Terug",
  ],
  zh: [
    "仪表板", "智慧农业平台", "我的温室", "示意图片", "选择地块", "图层", "定位地块",
    "叶片 VPD", "植物营养", "N · P · K 占比 (%)", "灌溉与用水", "配方水量", "快捷操作", "查看全部",
    "新建配方", "水质检测", "组织检测", "比较", "主页", "模块", "地图", "报告",
    "个人资料", "营养计算", "肥料配方 · EC", "实验室", "水 · 土壤 · 组织", "气候管理", "VPD · 光照 · 通风",
    "自动化", "泵 · 储罐 · 加药", "警报", "未记录气候警报", "最近读数", "叶片 VPD 低于目标", "叶片 VPD 高于目标",
    "返回",
  ],
};

const additionalKeys = ["growthDay", "unavailable", "outsideTarget", "optimal", "targetUnavailable", "search", "noSearchResults"];
const additionalValues = {
  "en": [
    "Growth day",
    "No data",
    "Outside target",
    "Optimal",
    "Target not set",
    "Search modules",
    "No matching modules"
  ],
  "fa": [
    "روز رشد",
    "بدون داده",
    "خارج از هدف",
    "مطلوب",
    "هدف تنظیم نشده",
    "جست‌وجوی بخش‌ها",
    "بخشی پیدا نشد"
  ],
  "de": [
    "Wachstumstag",
    "Keine Daten",
    "Außerhalb des Ziels",
    "Optimal",
    "Kein Ziel",
    "Module suchen",
    "Keine passenden Module"
  ],
  "es": [
    "Día de crecimiento",
    "Sin datos",
    "Fuera del objetivo",
    "Óptimo",
    "Sin objetivo",
    "Buscar módulos",
    "No hay módulos coincidentes"
  ],
  "nl": [
    "Groeidag",
    "Geen gegevens",
    "Buiten doel",
    "Optimaal",
    "Geen doel",
    "Modules zoeken",
    "Geen passende modules"
  ],
  "zh": [
    "生长天数",
    "无数据",
    "超出目标",
    "适宜",
    "未设目标",
    "搜索模块",
    "没有匹配的模块"
  ]
};

const workspaceKeys = [
  "modulesDescription", "fieldAtlas", "atlasDescription", "parcels", "fieldArea",
  "soilLab", "soilDescription", "waterDescription", "tissueLab", "tissueDescription",
  "analytics", "reportsDescription", "settingsDescription",
];
const workspaceValues = {
  en: ["Access every AGRINEST workspace", "Field Atlas", "Satellite map & parcels", "Parcels", "Field area",
    "Soil Laboratory", "Soil fertility & texture", "Water quality & irrigation", "Plant Tissue Lab", "Leaf & tissue diagnostics",
    "Reports & Analytics", "Insights & exports", "System & preferences"],
  fa: ["دسترسی به بخش‌های آگرینست", "اطلس زمین", "نقشهٔ ماهواره‌ای و قطعه‌ها", "قطعه‌ها", "مساحت قطعه",
    "آزمایشگاه خاک", "حاصلخیزی و بافت خاک", "کیفیت آب و آبیاری", "آزمایشگاه بافت گیاه", "تحلیل برگ و بافت",
    "گزارش و تحلیل", "نتایج و خروجی‌ها", "سامانه و ترجیحات"],
  de: ["Alle AGRINEST-Arbeitsbereiche", "Feldatlas", "Satellitenkarte & Flächen", "Flächen", "Feldfläche",
    "Bodenlabor", "Fruchtbarkeit & Textur", "Wasserqualität & Bewässerung", "Pflanzengewebelabor", "Blatt- & Gewebediagnostik",
    "Berichte & Analysen", "Erkenntnisse & Exporte", "System & Einstellungen"],
  es: ["Espacios de trabajo de AGRINEST", "Atlas de parcelas", "Mapa satelital y parcelas", "Parcelas", "Superficie",
    "Laboratorio de suelo", "Fertilidad y textura", "Calidad del agua y riego", "Laboratorio vegetal", "Diagnóstico foliar y tisular",
    "Informes y análisis", "Resultados y exportación", "Sistema y preferencias"],
  nl: ["Alle AGRINEST-werkruimten", "Perceelatlas", "Satellietkaart en percelen", "Percelen", "Perceeloppervlak",
    "Bodemlaboratorium", "Vruchtbaarheid en textuur", "Waterkwaliteit en irrigatie", "Plantenweefsellab", "Blad- en weefselanalyse",
    "Rapporten en analyse", "Inzichten en export", "Systeem en voorkeuren"],
  zh: ["访问全部 AGRINEST 工作区", "地块图集", "卫星地图和地块", "地块", "地块面积",
    "土壤实验室", "土壤肥力与质地", "水质与灌溉", "植物组织实验室", "叶片与组织诊断",
    "报告与分析", "分析结果与导出", "系统与偏好"],
};

const homeRecordKeys = ["selectedPlot", "lastTissue", "low", "high", "recordedToday", "fieldLog", "manualNote", "plantingDate", "recordTime", "measuredVolume", "removeRecord", "referenceRange", "recordSaved", "lastSample"];
const homeRecordValues = {
  en: ["Selected plot", "Last tissue diagnosis", "Low", "High", "Recorded today · manual", "Field records", "Recorded measurements only; no PLC commands.", "Planting date", "Measurement time", "Measured water volume (m³)", "Remove record", "Reference", "Record saved", "Last analyzed sample"],
  fa: ["قطعه انتخاب‌شده", "آخرین تشخیص بافت", "کم", "زیاد", "ثبت امروز · دستی", "سوابق قطعه", "فقط اندازه‌گیری ثبت‌شده؛ بدون فرمان PLC.", "تاریخ کاشت", "زمان اندازه‌گیری", "حجم آب اندازه‌گیری‌شده (مترمکعب)", "حذف رکورد", "مرجع", "رکورد ذخیره شد", "آخرین نمونه آنالیزشده"],
  de: ["Gewählte Fläche", "Letzte Gewebediagnose", "Niedrig", "Hoch", "Heute erfasst · manuell", "Flächenprotokoll", "Nur erfasste Messwerte; keine SPS-Befehle.", "Pflanzdatum", "Messzeit", "Gemessene Wassermenge (m³)", "Eintrag löschen", "Referenz", "Eintrag gespeichert", "Letzte analysierte Probe"],
  es: ["Parcela seleccionada", "Último diagnóstico foliar", "Bajo", "Alto", "Registrado hoy · manual", "Registros de parcela", "Solo mediciones registradas; sin comandos PLC.", "Fecha de siembra", "Hora de medición", "Volumen de agua medido (m³)", "Eliminar registro", "Referencia", "Registro guardado", "Última muestra analizada"],
  nl: ["Gekozen perceel", "Laatste weefseldiagnose", "Laag", "Hoog", "Vandaag vastgelegd · handmatig", "Perceelregistratie", "Alleen geregistreerde metingen; geen PLC-opdrachten.", "Plantdatum", "Meettijd", "Gemeten watervolume (m³)", "Record verwijderen", "Referentie", "Record opgeslagen", "Laatst geanalyseerde monster"],
  zh: ["选定地块", "最近组织诊断", "低", "高", "今日记录 · 手动", "地块记录", "仅记录实测数据，不发送 PLC 指令。", "种植日期", "测量时间", "实测水量 (m³)", "删除记录", "参考范围", "记录已保存", "最近分析的样本"],
};

const approvedHomeKeys = ["logWater", "addReading", "noSatellite"];
const approvedHomeValues = {
  en: ["Log Water", "Add Reading", "No satellite data"],
  fa: ["ثبت آب", "ثبت قرائت", "بدون داده ماهواره‌ای"],
  de: ["Wasser erfassen", "Messwert erfassen", "Keine Satellitendaten"],
  es: ["Registrar agua", "Añadir lectura", "Sin datos satelitales"],
  nl: ["Water registreren", "Meting toevoegen", "Geen satellietgegevens"],
  zh: ["记录用水", "添加读数", "无卫星数据"],
};

const approvedModuleKeys = ["industrialModule", "industrialModuleDetail", "reportsCenter", "reportsSubtitle"];
const approvedModuleValues = {
  en: ["Industrial Automation", "PLC · Pumps · Tanks", "Reports center", "Records & scientific documents"],
  fa: ["اتوماسیون صنعتی", "PLC · پمپ · مخزن", "مرکز گزارش‌ها", "سوابق و مستندات علمی"],
  de: ["Industrieautomation", "SPS · Pumpen · Tanks", "Berichtszentrum", "Verlauf und wissenschaftliche Dokumente"],
  es: ["Automatización industrial", "PLC · Bombas · Tanques", "Centro de informes", "Historial y documentos científicos"],
  nl: ["Industriële automatisering", "PLC · Pompen · Tanks", "Rapportencentrum", "Historie en wetenschappelijke documenten"],
  zh: ["工业自动化", "PLC · 泵 · 储罐", "报告中心", "记录与科学文档"],
};

const homeV3Keys = ["monitorClimate","temperatureHumidityTrend","trendIndependentScale","nutritionLabs","irrigationToday","alertCenter","noEvidence","newNutrition","lightIntensity","noRecord","recordedVolume","addField"];
const homeV3Values = {
  "en": [
    "Climate monitoring",
    "Temperature & humidity trend",
    "Independent scales",
    "Nutrition & labs",
    "Today's irrigation",
    "Alert center",
    "Insufficient evidence",
    "New nutrition",
    "Light intensity",
    "No record",
    "Recorded volume",
    "Add field"
  ],
  "fa": [
    "پایش اقلیم",
    "روند دما و رطوبت",
    "مقیاس‌های مستقل",
    "تغذیه و آزمایش‌ها",
    "آبیاری امروز",
    "مرکز هشدار",
    "داده کافی برای ارزیابی وجود ندارد",
    "تغذیه جدید",
    "شدت نور",
    "بدون ثبت",
    "حجم ثبت‌شده",
    "افزودن مزرعه"
  ],
  "de": [
    "Klimamonitoring",
    "Temperatur- und Feuchteverlauf",
    "Getrennte Skalen",
    "Nährstoffe und Labore",
    "Heutige Bewässerung",
    "Warnzentrum",
    "Unzureichende Daten",
    "Neue Nährlösung",
    "Lichtintensität",
    "Kein Eintrag",
    "Erfasstes Volumen",
    "Feld hinzufügen"
  ],
  "es": [
    "Monitoreo climático",
    "Tendencia de temperatura y humedad",
    "Escalas independientes",
    "Nutrición y análisis",
    "Riego de hoy",
    "Centro de alertas",
    "Datos insuficientes",
    "Nueva nutrición",
    "Intensidad de luz",
    "Sin registro",
    "Volumen registrado",
    "Añadir parcela"
  ],
  "nl": [
    "Klimaatmonitoring",
    "Temperatuur- en vochttrend",
    "Onafhankelijke schalen",
    "Voeding en laboratoria",
    "Irrigatie vandaag",
    "Meldingscentrum",
    "Onvoldoende gegevens",
    "Nieuwe voeding",
    "Lichtintensiteit",
    "Geen registratie",
    "Geregistreerd volume",
    "Perceel toevoegen"
  ],
  "zh": [
    "气候监测",
    "温湿度趋势",
    "独立刻度",
    "营养与检测",
    "今日灌溉",
    "警报中心",
    "证据不足",
    "新建营养方案",
    "光照强度",
    "无记录",
    "已记录水量",
    "添加地块"
  ]
};

export default Object.fromEntries(Object.entries(values).map(([locale, messages]) => [
  locale, Object.fromEntries([...keys, ...additionalKeys, ...workspaceKeys, ...homeRecordKeys, ...approvedHomeKeys, ...approvedModuleKeys, ...homeV3Keys].map((key, index) => ["home." + key, [...messages, ...additionalValues[locale], ...workspaceValues[locale], ...homeRecordValues[locale], ...approvedHomeValues[locale], ...approvedModuleValues[locale], ...homeV3Values[locale]][index]])),
]));
