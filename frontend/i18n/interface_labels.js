import { columns } from "./locale_columns.js";
const guidance = {
  "climate.readings": [
    "Enter the measured temperature and humidity; calculate first, then save the reading if you want it in the journal.",
    "دما و رطوبت اندازه‌گیری‌شده را وارد کنید؛ ابتدا محاسبه و سپس برای ثبت در سوابق ذخیره کنید.",
    "Gemessene Temperatur und Feuchte eingeben, berechnen und bei Bedarf im Journal speichern.",
    "Introduzca temperatura y humedad medidas, calcule y guarde la lectura si desea conservarla.",
    "Voer gemeten temperatuur en vochtigheid in, bereken en sla desgewenst op in het journaal.",
    "输入实测温度和湿度，先计算，再按需保存到日志。"
  ],
  "climate.planning": [
    "Choose a single planning tool. Enter its inputs and review its result; these estimates do not command equipment.",
    "یک ابزار برنامه‌ریزی انتخاب کنید، ورودی‌های آن را وارد و نتیجه را بررسی کنید؛ برآوردها فرمان تجهیزات نیستند.",
    "Ein Planungswerkzeug wählen, Eingaben prüfen und Ergebnis ansehen; keine Gerätebefehle.",
    "Elija una herramienta, introduzca sus datos y revise el resultado; no controla equipos.",
    "Kies één planningsinstrument, vul de gegevens in en bekijk de uitkomst; geen apparaatbesturing.",
    "选择一个规划工具，输入数据并查看结果；估算不会控制设备。"
  ],
  "climate.history": [
    "Select the zone and date to review saved readings; the report shows actual saved or calculated evidence.",
    "منطقه و تاریخ را برای دیدن اندازه‌گیری‌های ذخیره‌شده انتخاب کنید؛ گزارش از داده واقعی استفاده می‌کند.",
    "Zone und Datum wählen, um gespeicherte Messungen zu prüfen.",
    "Seleccione zona y fecha para consultar mediciones guardadas.",
    "Kies zone en datum om opgeslagen metingen te bekijken.",
    "选择区域和日期查看已保存的测量记录。"
  ],
  "climate.analysis": [
    "Review sensor evidence, documented references or the optional online analysis; no live control is implied.",
    "شواهد حسگر، منابع معتبر یا تحلیل آنلاین اختیاری را بررسی کنید؛ این بخش کنترل زنده تجهیزات نیست.",
    "Sensordaten, Quellen oder optionale Onlineanalyse prüfen; keine Live-Steuerung.",
    "Revise sensores, referencias o análisis en línea opcional; sin control en vivo.",
    "Bekijk sensorgegevens, bronnen of optionele onlineanalyse; geen livebesturing.",
    "查看传感器证据、参考资料或可选在线分析；不代表实时控制。"
  ],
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
  "tissue.analysis": [
    "Select crop, stage, organ and reference; enter measured nutrient concentrations before analysis.",
    "گیاه، مرحله رشد، اندام و مرجع را انتخاب کنید؛ سپس غلظت عناصر اندازه‌گیری‌شده را وارد کنید.",
    "Kultur, Stadium, Organ und Referenz wählen; gemessene Nährstoffgehalte eingeben.",
    "Elija cultivo, etapa, órgano y referencia; introduzca concentraciones medidas.",
    "Kies gewas, stadium, orgaan en referentie; voer gemeten concentraties in.",
    "选择作物、生育期、器官和参考，输入实测养分浓度。"
  ],
  "tissue.diagnosis": [
    "Review nutrient classifications and balance against the selected reference; missing norms limit conclusions.",
    "رده‌بندی عناصر و تعادل را نسبت به مرجع بررسی کنید؛ نبود هنجار معتبر نتیجه‌گیری را محدود می‌کند.",
    "Nährstoffklassen und Balance anhand der Referenz prüfen; fehlende Normen begrenzen Aussagen.",
    "Revise clasificación y equilibrio según referencia; sin normas hay límites.",
    "Beoordeel nutriënten en balans volgens de referentie; ontbrekende normen beperken conclusies.",
    "根据参考查看养分分类和平衡；缺失规范会限制结论。"
  ],
  "tissue.history": [
    "Find saved tissue analyses and compare samples with compatible contexts.",
    "آنالیزهای برگ ذخیره‌شده را پیدا و نمونه‌های دارای شرایط قابل مقایسه را مقایسه کنید.",
    "Gespeicherte Analysen finden und vergleichbare Proben vergleichen.",
    "Busque análisis guardados y compare muestras compatibles.",
    "Zoek opgeslagen analyses en vergelijk monsters met vergelijkbare context.",
    "查找已保存组织分析并比较背景相容的样本。"
  ],
  "nutrition.formula": [
    "Select a formula appropriate to the crop and growth stage before solving.",
    "پیش از محاسبه، فرمول مناسب گیاه و مرحله رشد را انتخاب کنید.",
    "Vor der Berechnung passende Formel für Kultur und Stadium wählen.",
    "Elija una fórmula adecuada al cultivo y etapa antes de calcular.",
    "Kies vóór berekening een formule voor gewas en stadium.",
    "计算前选择适合作物与生育期的配方。"
  ],
  "nutrition.fertilizer": [
    "Choose which fertilizers the solver may use; selection alone does not calculate doses.",
    "کودهای مجاز برای حل‌گر را انتخاب کنید؛ انتخاب به‌تنهایی مقدار مصرف را محاسبه نمی‌کند.",
    "Zulässige Dünger wählen; Auswahl allein berechnet keine Dosierung.",
    "Elija fertilizantes permitidos; seleccionar no calcula dosis.",
    "Kies toegestane meststoffen; selectie berekent geen dosering.",
    "选择求解器可用的肥料；选择本身不计算用量。"
  ],
  "nutrition.targets": [
    "Review or edit the desired nutrient concentrations in mg/L before calculation.",
    "غلظت هدف عناصر را بر حسب mg/L پیش از محاسبه بررسی یا ویرایش کنید.",
    "Zielkonzentrationen in mg/L vor der Berechnung prüfen oder ändern.",
    "Revise concentraciones objetivo en mg/L antes de calcular.",
    "Controleer doelconcentraties in mg/L vóór berekening.",
    "计算前检查或编辑 mg/L 养分目标浓度。"
  ],
  "nutrition.volume": [
    "Set the final solution volume and verify the volume unit.",
    "حجم نهایی محلول و واحد حجم را مشخص کنید.",
    "Endvolumen und Volumeneinheit festlegen.",
    "Configure volumen final y unidad.",
    "Stel eindvolume en volume-eenheid in.",
    "设置最终溶液体积并核对单位。"
  ],
  "nutrition.preparation": [
    "These controls share preparation settings. Review water temperature, treatment and delivery method before preparing the solution.",
    "این کنترل‌ها تنظیمات مشترک آماده‌سازی‌اند؛ دمای آب، تصفیه و روش رساندن محلول را بررسی کنید.",
    "Gemeinsame Einstellungen: Temperatur, Aufbereitung und Ausbringungsmethode prüfen.",
    "Ajustes compartidos: revise temperatura, tratamiento y método de suministro.",
    "Gedeelde instellingen: controleer temperatuur, behandeling en toedieningsmethode.",
    "这些是共用配制设置；检查水温、处理和供液方式。"
  ],
  "nutrition.report": [
    "The report uses the last available calculation; calculate first if there is no result.",
    "گزارش از آخرین محاسبه موجود استفاده می‌کند؛ اگر نتیجه نیست ابتدا محاسبه کنید.",
    "Bericht nutzt letzte Berechnung; bei fehlendem Ergebnis zuerst berechnen.",
    "El informe usa el último cálculo; calcule primero si no hay resultado.",
    "Rapport gebruikt laatste berekening; bereken eerst indien nodig.",
    "报告使用最近的计算；若无结果，请先计算。"
  ],
  "nutrition.checks": [
    "Review nutrient comparison, analytical uncertainty, chemistry and preparation prerequisites separately.",
    "مقایسه عناصر، عدم قطعیت، شیمی و پیش‌نیازهای آماده‌سازی را جداگانه بررسی کنید.",
    "Nährstoffvergleich, Unsicherheit, Chemie und Voraussetzungen einzeln prüfen.",
    "Revise comparación, incertidumbre, química y requisitos por separado.",
    "Bekijk vergelijking, onzekerheid, chemie en voorwaarden afzonderlijk.",
    "分别查看养分比较、不确定性、化学和配制前提。"
  ],
  "industrial.preparation": [
    "Review tank volume, concentration, assignments and plan before preparing stock solutions.",
    "پیش از تهیه محلول مادر، حجم مخزن، غلظت، تخصیص کودها و برنامه را بررسی کنید.",
    "Tankvolumen, Konzentration, Zuordnung und Plan vor der Herstellung prüfen.",
    "Revise volumen, concentración, asignaciones y plan antes de preparar soluciones.",
    "Controleer tankvolume, concentratie, toewijzingen en plan.",
    "配制母液前检查罐体积、浓度、分配与方案。"
  ],
  "industrial.monitor": [
    "Read verified sensor and controller evidence. No reading means unknown, not zero.",
    "شواهد معتبر حسگر و کنترلر را بخوانید؛ نبود قرائت یعنی نامشخص، نه صفر.",
    "Verifizierte Sensor- und Steuerungsdaten prüfen; fehlende Werte sind unbekannt.",
    "Revise datos verificados de sensores; sin lectura no significa cero.",
    "Bekijk geverifieerde sensordata; geen meting betekent onbekend.",
    "查看已验证的传感器和控制器证据；无读数不等于零。"
  ],
  "industrial.session": [
    "Review the planned injection session and equipment prerequisites. Physical control remains locked without verified authorization.",
    "جلسه تزریق و پیش‌نیازهای تجهیزات را بررسی کنید؛ کنترل فیزیکی بدون تأیید معتبر قفل می‌ماند.",
    "Dosierplan und Gerätevoraussetzungen prüfen; physische Steuerung bleibt ohne Freigabe gesperrt.",
    "Revise sesión y requisitos de equipos; el control físico sigue bloqueado sin autorización.",
    "Bekijk doseersessie en apparatuurvoorwaarden; fysieke besturing blijft vergrendeld zonder toestemming.",
    "查看注入计划和设备前提；没有有效授权时实体控制仍锁定。"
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
const labels = {
  "Industrial Automation": ["اتوماسیون صنعتی", "Industrieautomation", "Automatización industrial", "Industriële automatisering", "工业自动化"],
  "& Control": ["و کنترل", "& Steuerung", "y control", "& besturing", "与控制"],
  "PLC · Tanks · Pumps · Injection · Safety": ["PLC · مخازن · پمپ‌ها · تزریق · ایمنی", "PLC · Tanks · Pumpen · Dosierung · Sicherheit", "PLC · Tanques · Bombas · Inyección · Seguridad", "PLC · Tanks · Pompen · Injectie · Veiligheid", "PLC · 储罐 · 泵 · 注入 · 安全"],
  "PLC Connection": ["اتصال PLC", "PLC-Verbindung", "Conexión PLC", "PLC-verbinding", "PLC 连接"],
  "Bluetooth / Gateway": ["بلوتوث / درگاه", "Bluetooth / Gateway", "Bluetooth / pasarela", "Bluetooth / gateway", "蓝牙 / 网关"],
  "Not verified": ["تأیید نشده", "Nicht verifiziert", "Sin verificar", "Niet geverifieerd", "未验证"],
  "Verified reading": ["قرائت معتبر", "Verifizierte Messung", "Lectura verificada", "Geverifieerde meting", "已验证读数"],
  "Read-only · Physical control locked": ["فقط خواندنی · کنترل فیزیکی قفل", "Nur Lesen · Steuerung gesperrt", "Solo lectura · Control bloqueado", "Alleen lezen · Besturing vergrendeld", "只读 · 物理控制锁定"],
  "No live data": ["بدون داده زنده", "Keine Live-Daten", "Sin datos en vivo", "Geen livegegevens", "无实时数据"],
  "Measured data": ["داده اندازه‌گیری‌شده", "Messdaten", "Datos medidos", "Meetgegevens", "实测数据"],
  "Flow": ["دبی", "Durchfluss", "Caudal", "Debiet", "流量"],
  "Target": ["هدف", "Ziel", "Objetivo", "Doel", "目标"],
  "Total": ["مجموع", "Gesamt", "Total", "Totaal", "总计"],
  "Quality": ["کیفیت", "Qualität", "Calidad", "Kwaliteit", "质量"],
  "Injection Method": ["روش تزریق", "Dosierverfahren", "Método de inyección", "Injectiemethode", "注入方式"],
  "Not selected": ["انتخاب نشده", "Nicht gewählt", "Sin seleccionar", "Niet gekozen", "未选择"],
  "Proportional": ["تناسبی", "Proportional", "Proporcional", "Proportioneel", "比例式"],
  "L/m³ ratio": ["نسبت لیتر بر مترمکعب", "L/m³-Verhältnis", "Relación L/m³", "L/m³-verhouding", "L/m³ 比例"],
  "Volumetric": ["حجمی", "Volumetrisch", "Volumétrico", "Volumetrisch", "定量式"],
  "Dose / irrigation": ["دوز هر آبیاری", "Dosis/Bewässerung", "Dosis/riego", "Dosis/bewatering", "每次灌溉剂量"],
  "EC-based": ["بر مبنای EC", "EC-basiert", "Por CE", "EC-gestuurd", "EC 控制"],
  "Target EC": ["EC هدف", "Ziel-EC", "CE objetivo", "Doel-EC", "目标 EC"],
  "Combined": ["ترکیبی", "Kombiniert", "Combinado", "Gecombineerd", "组合式"],
  "Formula · EC · pH": ["فرمول · EC · pH", "Formel · EC · pH", "Fórmula · CE · pH", "Formule · EC · pH", "配方 · EC · pH"],
  "Tanks & Pumps": ["مخازن و پمپ‌ها", "Tanks & Pumpen", "Tanques y bombas", "Tanks & pompen", "储罐与泵"],
  "Up to 12 · View all": ["تا ۱۲ · نمایش همه", "Bis 12 · Alle", "Hasta 12 · Ver todos", "Tot 12 · Alles", "最多 12 · 查看全部"],
  "View all": ["نمایش همه", "Alle", "Ver todos", "Alles", "查看全部"],
  "Slot": ["جایگاه", "Platz", "Posición", "Positie", "槽位"],
  "Tank": ["مخزن", "Tank", "Tanque", "Tank", "储罐"],
  "Dose": ["دوز", "Dosis", "Dosis", "Dosis", "剂量"],
  "Planned": ["برنامه‌ریزی‌شده", "Geplant", "Planificado", "Gepland", "计划值"],
  "Automatic · locked": ["خودکار · قفل", "Automatik · gesperrt", "Automático · bloqueado", "Automatisch · vergrendeld", "自动 · 锁定"],
  "Manual review": ["بررسی دستی", "Manuelle Prüfung", "Revisión manual", "Handmatige controle", "手动审查"],
  "Pumps & Valves": ["پمپ‌ها و شیرها", "Pumpen & Ventile", "Bombas y válvulas", "Pompen & kleppen", "泵与阀门"],
  "Details": ["جزئیات", "Details", "Detalles", "Details", "详情"],
  "Main pump": ["پمپ اصلی", "Hauptpumpe", "Bomba principal", "Hoofdpomp", "主泵"],
  "Injection pump": ["پمپ تزریق", "Dosierpumpe", "Bomba de inyección", "Injectiepomp", "注入泵"],
  "Mixing pump": ["پمپ همزن", "Mischpumpe", "Bomba mezcladora", "Mengpomp", "混合泵"],
  "Irrigation valve": ["شیر آبیاری", "Bewässerungsventil", "Válvula de riego", "Irrigatieklep", "灌溉阀"],
  "Unknown": ["نامشخص", "Unbekannt", "Desconocido", "Onbekend", "未知"],
  "Recipe": ["نسخه غذایی", "Rezept", "Receta", "Recept", "配方"],
  "Live monitor": ["پایش زنده", "Live-Monitor", "Monitor en vivo", "Live-monitor", "实时监测"],
  "Equipment": ["تجهیزات", "Geräte", "Equipos", "Apparatuur", "设备"],
  "Safety & Interlocks": ["ایمنی و قفل‌ها", "Sicherheit & Verriegelung", "Seguridad y bloqueos", "Veiligheid & vergrendeling", "安全与联锁"],
  "Status unverified": ["وضعیت تأیید نشده", "Status ungeprüft", "Estado sin verificar", "Status niet geverifieerd", "状态未验证"],
  "EMERGENCY STOP": ["توقف اضطراری", "NOT-HALT", "PARADA DE EMERGENCIA", "NOODSTOP", "紧急停止"],
  "No verified control channel": ["کانال کنترل تأیید نشده", "Kein verifizierter Steuerkanal", "Sin canal de control verificado", "Geen geverifieerd besturingskanaal", "无已验证控制通道"],
  "Complete a valid stock plan first.": ["ابتدا برنامه معتبر مخزن را تکمیل کنید.", "Zuerst einen gültigen Tankplan erstellen.", "Complete primero un plan válido.", "Maak eerst een geldig tankplan.", "请先完成有效的储罐方案。"],
  "Review prerequisites": ["بررسی پیش‌نیازها", "Voraussetzungen prüfen", "Revisar requisitos", "Vereisten controleren", "查看前提条件"],
  "Back to industrial overview": ["بازگشت به نمای صنعتی", "Zur Industrieübersicht", "Volver al resumen industrial", "Terug naar industrieel overzicht", "返回工业概览"]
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
