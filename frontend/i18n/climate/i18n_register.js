import "./assistant.js";
import "./settings_navigation.js";
import { columns } from "../locale_columns.js";
import { registerMessages } from "../runtime.js";
import bank0 from "./climate_messages.js";
import bank1 from "./climate_ui_catalog.js";
registerMessages(bank0, 70);
registerMessages(bank1, 130);

// Former generic interface layer; its owner registers it with the original priority.
const ownerInterfaceCaptions = {
  "science.climatePrint": [
    "Print report",
    "چاپ گزارش",
    "Bericht drucken",
    "Imprimir informe",
    "Rapport afdrukken",
    "打印报告"
  ],
};
registerMessages(Object.fromEntries(columns.map((locale,index) => [locale,Object.fromEntries(Object.entries(ownerInterfaceCaptions).map(([key,values]) => [key,values[index]]))])),30);

const journalLabels = {
 title:["Ask about the selected reading and its day","پرسش از قرائت انتخابی و سوابق همان روز","Messwert und Tagesverlauf","Consulta de lectura y día","Meting en dagverloop","查询当前读数和当日记录"],
 placeholder:["How is leaf VPD changing?","مثلاً خطر میعان روی برگ چقدر است؟","Wie ändert sich der Blatt-VPD?","¿Cómo cambia el VPD foliar?","Hoe verandert de blad-VPD?","叶片 VPD 如何变化？"],
 ask:["Analyze locally","تحلیل آفلاین","Lokal auswerten","Analizar localmente","Lokaal analyseren","本地分析"],
 unknown:["Choose a metric below or enter its name.","نام شاخص را بنویسید یا از گزینه‌های زیر انتخاب کنید.","Messgröße wählen oder eingeben.","Elija o escriba una variable.","Kies of typ een meetwaarde.","选择或输入指标。"],
 wet:["Leaf at or below dew point. Check for condensation.","دمای برگ در نقطه شبنم یا پایین‌تر است. سطح برگ را از نظر میعان بررسی کنید.","Blatt am oder unter dem Taupunkt. Auf Kondensat prüfen.","Hoja en el punto de rocío o por debajo. Revisar condensación.","Blad op of onder dauwpunt. Controleer condens.","叶温达到或低于露点，请检查凝露。"],
 dry:["Leaf above dew point at this reading.","در این قرائت دمای برگ از نقطه شبنم بالاتر است.","Blatt über dem Taupunkt.","Hoja por encima del punto de rocío.","Blad boven dauwpunt.","本次叶温高于露点。"],
 stats:["Valid samples · median","نمونه‌های معتبر · میانه","Gültige Werte · Median","Muestras válidas · mediana","Geldige metingen · mediaan","有效样本 · 中位数"],
 riskCount:["Samples at or below dew point","قرائت‌های برگ در نقطه شبنم یا پایین‌تر","Werte am oder unter dem Taupunkt","Lecturas en o bajo el punto de rocío","Metingen op of onder dauwpunt","达到或低于露点的样本"],
 trend:["Recent trend","روند اخیر","Letzter Trend","Tendencia reciente","Recente trend","近期趋势"],
 error:["Mean absolute error · trend / unchanged","میانگین قدرمطلق خطا · روند / فرض ثابت‌ماندن","Mittlerer absoluter Fehler · Trend / konstant","Error absoluto medio · tendencia / constante","Gemiddelde absolute fout · trend / constant","平均绝对误差 · 趋势 / 不变"],
 estimate:["Estimate from last reading","برآورد نسبت به زمان قرائت","Schätzung ab Messzeit","Estimación desde la lectura","Schatting vanaf de meting","从读数时间起估算"],
 withheld:["Insufficient evidence for a forecast","شواهد کافی برای پیش‌بینی وجود ندارد","Keine belastbare Prognose","Datos insuficientes para pronosticar","Onvoldoende basis voor voorspelling","预测依据不足"]
};
registerMessages(Object.fromEntries(columns.map((locale,i)=>[locale,Object.fromEntries(Object.entries(journalLabels).map(([key,row])=>["climate.ask."+key,row[i]]))])),30);

const consultationLabels={
 example:["Pepper day air temperature 28 RH 85 leaf temperature 24","مثال برای محاسبه فرضی با درجه سلسیوس و درصد رطوبت: فلفل روز دما ۲۸ رطوبت ۸۵ دمای برگ ۲۴","Beispiel: Pepper day air temperature 28 RH 85","Ejemplo: Pepper day air temperature 28 RH 85","Voorbeeld: Pepper day air temperature 28 RH 85","示例：Pepper day air temperature 28 RH 85"],
 hypothesis:["Hypothetical · unsaved · °C and %","سناریوی فرضی · بدون ذخیره · سلسیوس و درصد","Szenario · ungespeichert","Escenario sin guardar","Onopgeslagen scenario","假设情景，未保存"],
 question:["Ask a question","پرسیدن سؤال","Frage stellen","Hacer una pregunta","Stel een vraag","提问"],
 consult:["Analyze and advise","محاسبه و توصیه هوش مصنوعی","Analyse und Beratung","Análisis y consejo","Analyse en advies","分析与建议"],
 spectrum:["Choose a light source to estimate PPFD.","برای تخمین شار فوتون نوع نور را انتخاب کنید.","Lichtquelle wählen.","Elija la fuente de luz.","Kies de lichtbron.","请选择光源。"],
 banana:["Banana","موز","Banane","Banano","Banaan","香蕉"],
 papaya:["Papaya","پاپایا","Papaya","Papaya","Papaja","木瓜"],
 pineapple:["Pineapple","آناناس","Ananas","Piña","Ananas","菠萝"],
 general:["General hot-climate reference · verify cultivar and stage","مرجع عمومی اقلیم گرم · رقم و مرحله رشد را بررسی کنید","Allgemeine Warmklima-Referenz · Sorte und Stadium prüfen","Referencia de clima cálido · revisar variedad y fase","Warm klimaat · controleer ras en fase","暖区参考 · 核对品种和阶段"],
 missingRange:["No verified humidity range for this crop.","برای این محصول دامنه رطوبت تأییدشده نداریم.","Kein belegter Feuchtebereich.","Sin rango de humedad verificado.","Geen bevestigd vochtbereik.","无已验证湿度范围。"],
 conflict:["RH and leaf VPD targets conflict. Recheck leaf temperature and targets.","هدف رطوبت با VPD برگ سازگار نیست. دمای برگ و محدوده‌های هدف را بازبینی کنید.","Feuchte und Blatt-VPD unvereinbar. Ziele prüfen.","Objetivos de HR y VPD incompatibles. Revise las metas.","RV en VPD botsen. Controleer doelen.","湿度与叶片 VPD 目标冲突，请复核。"],
 outsideMissing:["Check outdoor temperature and RH before venting.","پیش از تصمیم برای تهویه، دما و رطوبت بیرون را وارد کنید.","Außenwerte vor Lüftung prüfen.","Revise temperatura y HR exterior antes de ventilar.","Controleer eerst buitenlucht.","先核对室外温湿度。"],
 drier:["Outside vapour pressure is lower. Consider gradual venting while monitoring leaf cooling.","فشار بخار بیرون کمتر است. تهویه تدریجی را با پایش افت دمای برگ و فاصله تا نقطه شبنم بررسی کنید.","Außen geringerer Dampfdruck. Schrittweise lüften und Blatttemperatur prüfen.","Menor presión de vapor fuera. Valore ventilar gradualmente y vigile la hoja.","Buiten lagere dampdruk. Controleer bladafkoeling bij luchten.","室外水汽压较低，逐步通风并监测叶温。"],
 moist:["Outside air offers no drying gradient. Check dehumidification and canopy circulation.","هوای بیرون مزیت رطوبت‌گیری ندارد. رطوبت‌گیر و گردش هوا در تاج گیاه را بررسی کنید.","Kein Trocknungsgefälle. Entfeuchtung und Umluft prüfen.","Sin gradiente de secado. Revise deshumidificación y circulación.","Geen drogend effect. Controleer ontvochtiging en circulatie.","室外无除湿优势，请检查除湿和冠层循环。"],
 lowRh:["Check leaf VPD and root moisture before humidifying.","پیش از افزایش رطوبت، VPD برگ و آب ناحیه ریشه را بررسی کنید.","Blatt-VPD und Wurzelfeuchte prüfen.","Revise VPD foliar y humedad radicular.","Controleer blad-VPD en wortelvocht.","先检查叶片 VPD 与根区水分。"],
 hot:["Check cooling capacity and available light before shading.","ظرفیت سرمایش را بررسی کنید. قبل از سایه‌اندازی، نور روزانه را با نیاز محصول بسنجید.","Kühlung und Licht vor Beschattung prüfen.","Revise enfriamiento y luz antes de sombrear.","Controleer koeling en licht vóór schermen.","遮阳前检查降温能力和光照。"],
 cold:["Check heating distribution and cold zones around the canopy.","توزیع گرمایش و نقاط سرد اطراف تاج گیاه را بررسی کنید.","Heizverteilung und Kältezonen prüfen.","Revise calefacción y zonas frías.","Controleer verwarming en koude zones.","检查供暖分布及冷区。"],
 conditional:["RH for leaf VPD at unchanged temperatures","رطوبت سازگار با VPD برگ در دمای ثابت هوا و برگ","Feuchte bei konstanten Temperaturen","HR a temperaturas constantes","RV bij gelijke temperaturen","恒温下对应湿度"],
 gas:["CO₂ concentration alone cannot quantify uptake. Check PPFD, ventilation and the calibrated leaf curve.","غلظت CO₂ به‌تنهایی جذب را نشان نمی‌دهد. نور، تهویه و منحنی کالیبره برگ را در بخش طول روز بررسی کنید.","CO₂ allein misst keine Aufnahme. Licht, Lüftung und Blattkurve prüfen.","El CO₂ solo no mide la absorción. Revise luz, ventilación y curva foliar.","CO₂ alleen meet geen opname. Controleer licht, ventilatie en bladcurve.","浓度不能单独推算吸收，请核对光照、通风和叶片曲线。"]
};
const phaseLabels={
 nightHours:["Night length","طول شب","Nachtlänge","Duración de la noche","Nachtduur","夜长"],
 weekly:["Day length vs. 7 days ago","تغییر طول روز نسبت به ۷ روز پیش","Tageslänge gegenüber Vorwoche","Cambio semanal de luz diurna","Daglengte t.o.v. vorige week","日长周变化"],
 dayMean:["Day · time-weighted mean and coverage","روز · میانگین وزنی زمانی و مدت پوشش","Tag · Zeitmittel und Dauer","Día · media ponderada y duración","Dag · tijdgemiddelde en duur","白天 · 时间加权平均和时长"],
 nightMean:["Night · time-weighted mean and coverage","شب · میانگین وزنی زمانی و مدت پوشش","Nacht · Zeitmittel und Dauer","Noche · media ponderada y duración","Nacht · tijdgemiddelde en duur","夜间 · 时间加权平均和时长"],
 photons:["Integrated photons during observed intervals","مجموع فوتون در بازه‌های دارای داده","Photonensumme im Messzeitraum","Fotones en intervalos medidos","Fotonen over gemeten perioden","观测时段光子总量"],
 carbon:["Modelled net leaf exchange · observed intervals","تبادل خالص مدل‌شده برگ · فقط بازه‌های دارای داده","Modellierter Netto-Blattgasaustausch","Intercambio foliar neto modelado","Gemodelleerde netto bladuitwisseling","模型估算叶片净交换量"],
 estimated:["PPFD estimated from lux · samples","تعداد نمونه‌های شار فوتون برآوردشده از لوکس","PPFD aus Lux · Messwerte","PPFD de lux · muestras","PPFD uit lux · metingen","从勒克斯估算的样本数"]
};
for(const [prefix,bank] of [["climate.ask.",consultationLabels],["climateUi.sun.",phaseLabels]]){
 registerMessages(Object.fromEntries(columns.map((locale,i)=>[locale,Object.fromEntries(Object.entries(bank).map(([key,row])=>[prefix+key,row[i]]))])),30);
}
const productivityMessages={
 efficiency:["Dry mass per incident photon amount","بهره‌وری نور بر اساس ماده خشک","Trockenmasse pro Lichtmenge","Materia seca por luz incidente","Droge stof per lichtsom","入射光干物质效率"],
 massHelp:["Use measured dry matter gain, including removals, for the same crop, area and consecutive days. Fresh yield is not dry mass.","افزایش وزن خشک اندازه‌گیری‌شده را با احتساب برداشت و هرس برای همان محصول، سطح و روزهای متوالی وارد کنید. وزن تر میوه قابل استفاده نیست.","Trockenmassezuwachs inkl. Entnahmen derselben Fläche und Folgetage eingeben.","Indique ganancia seca con retiradas para el mismo cultivo, área y días consecutivos.","Drogestoftoename inclusief afvoer voor hetzelfde gewas, oppervlak en opeenvolgende dagen.","请输入相同作物、面积和连续日期的干物质增量，含移除量。"],
 dryGain:["Dry gain (g/m²)","افزایش ماده خشک (گرم بر متر مربع)","Trockenmassezuwachs (g/m²)","Ganancia seca (g/m²)","Drogestoftoename (g/m²)","干重增量 (g/m²)"],
 deficit:["Gap to minimum DLI","فاصله تا حداقل نور روزانه","Defizit zum Mindest-DLI","Déficit de DLI","Tekort tot minimum-DLI","最低日光积分缺口"],
 insufficient:["Positive DLI with sufficient coverage required for every day.","برای همه روزها پوشش کافی داده نور و مجموع مثبت لازم است.","Vollständige Lichtdaten nötig.","Se necesitan datos de luz suficientes.","Voldoende lichtgegevens vereist.","需要足够的每日光照数据。"]
};
registerMessages(Object.fromEntries(columns.map((locale,i)=>[locale,Object.fromEntries(Object.entries(productivityMessages).map(([key,row])=>["climateUi.sun."+key,row[i]]))])),30);

const briefLabels={
 meanLight:["Mean PPFD needed over daylight alone","میانگین PPFD لازم در طول روز برای حداقل DLI، بدون نور شب","Mittlerer PPFD-Bedarf nur bei Tageslicht","PPFD medio necesario solo durante el día","Gemiddelde PPFD alleen tijdens daglicht","仅日照时段所需平均 PPFD"],
 selectCrop:["Select a crop with a documented temperature range.","برای دمای مرجع، محصول دارای دامنهٔ مستند را انتخاب کنید.","Kultur mit Temperaturbereich wählen.","Seleccione un cultivo con rango térmico.","Kies gewas met temperatuurbereik.","选择有温度范围的作物。"],
 details:["Full expert report","گزارش کامل کارشناس","Fachbericht","Informe completo","Volledig rapport","完整报告"],
 calculations:["Calculations, trends and sources","محاسبات، روندها و منابع","Berechnungen, Trends und Quellen","Cálculos, tendencias y fuentes","Berekeningen, trends en bronnen","计算、趋势和来源"],
 reference:["Reference","مرجع","Referenz","Referencia","Referentie","参考"],
 leafEstimate:["Estimated leaf VPD","برآورد VPD برگ","Geschätztes Blatt-VPD","VPD foliar estimado","Geschatte blad-VPD","估算叶片 VPD"],
 estimateOnly:["From similar readings. Verify the leaf temperature.","بر پایه نمونه‌های مشابه؛ دمای برگ را اندازه بگیرید.","Aus ähnlichen Werten. Blatttemperatur messen.","Basado en lecturas similares. Mida la temperatura foliar.","Uit vergelijkbare waarden. Meet de bladtemperatuur.","基于相似记录，请测量叶温。"],
 leaf_missing_hint:["Measure leaf temperature for leaf VPD.","برای VPD برگ، دمای برگ لازم است؛ نمونه مشابه کافی نیست.","Für Blatt-VPD Blatttemperatur messen.","Mida la temperatura foliar para calcular VPD.","Meet de bladtemperatuur voor blad-VPD.","计算叶片 VPD 需要叶温。"],
 needVwc:["Enter measured substrate water content (VWC).","درصد حجمی آب خاک یا بستر را از حسگر VWC وارد کنید.","Gemessenen Wassergehalt eingeben.","Indique el contenido volumétrico de agua.","Voer gemeten watergehalte in.","请输入实测基质含水量。"],
 soilRange:["Select the substrate and enter its documented VWC range.","نوع بستر و بازه معتبر رطوبت حجمی آن را وارد کنید.","Substrat und VWC-Bereich angeben.","Especifique sustrato y rango VWC.","Kies substraat en VWC-bereik.","选择基质和适用含水率范围。"],
 soilWet:["Above range. Check drainage and sensor position before irrigating.","بالاتر از هدف است. پیش از آبیاری، زهکش و محل حسگر را بررسی کنید.","Zu hoch. Drainage und Sensor prüfen.","Valor alto. Revise drenaje y sensor.","Te hoog. Controleer drainage en sensor.","偏高，请检查排水和传感器。"],
 soilDry:["Below range. Check drippers and confirm in another root zone.","پایین‌تر از هدف است. قطره‌چکان‌ها را بررسی و در نقطه دیگری از ناحیه ریشه اندازه‌گیری کنید.","Zu niedrig. Tropfer und zweite Messstelle prüfen.","Bajo. Revise goteros y otro punto de medición.","Te laag. Controleer druppelaars en tweede meetpunt.","偏低，请检查滴头并在另一处根区复测。"],
 lightRequired:["Enter PPFD or lux and light source.","PPFD یا مقدار لوکس و نوع نور را وارد کنید.","PPFD oder Lux und Lichtquelle eingeben.","Indique PPFD o lux y fuente.","Voer PPFD of lux en lichtbron in.","输入 PPFD 或照度和光源。"],
 leafRate:["Modelled net leaf exchange","تبادل خالص مدل‌شده برگ","Modellierter Netto-Blattgasaustausch","Intercambio neto foliar modelado","Berekende netto bladuitwisseling","模型估算叶片净交换"],
 needCurve:["Net uptake needs a matching calibrated leaf curve.","برای برآورد جذب خالص، منحنی کالیبرهٔ همین محصول در شرایط مشابه را وارد کنید.","Passende kalibrierte Blattkurve erforderlich.","Se requiere una curva foliar calibrada.","Een gekalibreerde bladcurve is nodig.","需要适用的校准叶片曲线。"],
 cam:["CAM needs a separate night exchange model.","آناناس به مدل جداگانهٔ تبادل گاز شبانه نیاز دارد.","CAM benötigt ein Nachtmodell.","CAM requiere un modelo nocturno.","CAM vereist een nachtmodel.","CAM 需要夜间气体交换模型。"],
 curveInvalid:["Check crop and curve parameters.","محصول و پارامترهای منحنی فتوسنتز را بررسی کنید.","Kultur und Kurve prüfen.","Revise cultivo y curva.","Controleer gewas en curve.","检查作物与曲线参数。"],
 needDay:["DLI requires readings throughout the day.","محاسبه نور روزانه به ثبت نور در طول شبانه‌روز نیاز دارد.","DLI erfordert Tagesmessreihe.","DLI requiere registros del día completo.","DLI vereist een hele dag metingen.","日光积分需要全天数据。"],
 dayLength:["Day length","طول روز","Tageslänge","Duración del día","Daglengte","日长"],
 periodMismatch:["Check the selected day/night period against local daylight.","دورهٔ انتخابی روز یا شب با زمان خورشیدی هم‌خوان نیست؛ نور مصنوعی را هم بررسی کنید.","Tag/Nacht mit Ortszeit abgleichen.","Verifique día y noche con la luz local.","Controleer dag/nacht met lokaal daglicht.","请核对昼夜选择和当地日照。"],
 locationNeeded:["Enter greenhouse latitude in settings.","عرض جغرافیایی گلخانه را در تنظیمات وارد کنید و طول جغرافیایی را بررسی کنید.","Breitengrad angeben.","Indique la latitud del invernadero.","Voer breedtegraad in.","请输入温室纬度。"],
 contextFailed:["Some contextual estimates are unavailable.","بخشی از برآوردها در دسترس نیست.","Einige Schätzungen fehlen.","Faltan algunas estimaciones.","Enkele schattingen ontbreken.","部分估算不可用。"]
};
registerMessages(Object.fromEntries(columns.map((locale,i)=>[locale,Object.fromEntries(Object.entries(briefLabels).map(([key,row])=>["climate.ask."+key,row[i]]))])),30);
const mapLabels={
 trial:["Explore","فرضی","Simulation","Simular","Simulatie","模拟"],
 now:["Current","فعلی","Ist","Actual","Nu","当前"],
 pick:["Touch the map","نقشه را لمس کنید","Karte antippen","Toca el mapa","Tik op de kaart","点击图表"]
};
registerMessages(Object.fromEntries(columns.map((locale,i)=>[locale,Object.fromEntries(Object.entries(mapLabels).map(([key,row])=>["climate.map."+key,row[i]]))])),30);


// Climate-owned, six-language captions for measured light and opt-in photosynthesis.
const advancedSolarLabels={
 advanced:["Advanced photosynthesis settings","تنظیمات پیشرفته فتوسنتز","Erweiterte Photosynthese-Einstellungen","Ajustes avanzados de fotosíntesis","Geavanceerde fotosynthese-instellingen","高级光合作用设置"],
 gps:["Get GPS location","دریافت موقعیت GPS","GPS-Position abrufen","Obtener ubicación GPS","GPS-locatie ophalen","获取 GPS 位置"],
 deviceTime:["Use device UTC offset","اختلاف ساعت دستگاه","Geräte-UTC-Abweichung","Usar desfase UTC del dispositivo","UTC-offset van apparaat","使用设备 UTC 时差"],
 locationHelp:["Use GPS at the greenhouse, or enter its coordinates manually. Verify the greenhouse time zone; the device offset may differ.","در محل گلخانه GPS را بزنید یا مختصات گلخانه را دستی وارد کنید. اختلاف ساعت دستگاه ممکن است با محل گلخانه متفاوت باشد؛ آن را بررسی کنید.","GPS am Gewächshaus verwenden oder Koordinaten eingeben. Zeitzone prüfen.","Use GPS en el invernadero o introduzca las coordenadas. Verifique la zona horaria.","Gebruik GPS bij de kas of voer coördinaten in. Controleer de tijdzone.","在温室使用 GPS 或手动输入坐标，并核对时区。"],
 gpsWaiting:["Waiting for location permission…","در انتظار مجوز و موقعیت دستگاه…","Warte auf Standort…","Esperando ubicación…","Wachten op locatie…","正在等待定位许可…"],
 gpsUnavailable:["Location unavailable or denied. Enter greenhouse coordinates manually.","موقعیت در دسترس نیست یا مجوز داده نشده است؛ مختصات گلخانه را دستی وارد کنید.","Standort nicht verfügbar; Koordinaten manuell eingeben.","Ubicación no disponible; introduzca coordenadas manualmente.","Locatie niet beschikbaar; voer coördinaten handmatig in.","定位不可用，请手动输入温室坐标。"],
 gpsSet:["Device coordinates and UTC offset entered. Verify greenhouse location and time zone.","مختصات و اختلاف ساعت دستگاه وارد شد؛ محل گلخانه و منطقه زمانی را بررسی کنید.","Koordinaten und UTC-Abweichung gesetzt; Zeitzone prüfen.","Coordenadas y desfase UTC establecidos; verifique la zona horaria.","Coördinaten en UTC-offset ingevuld; controleer de tijdzone.","已填写设备坐标和 UTC 时差，请核对温室位置和时区。"],
 deviceTimeSet:["Device UTC offset for the selected date entered. Verify the greenhouse time zone.","اختلاف ساعت دستگاه برای تاریخ انتخاب‌شده وارد شد؛ منطقه زمانی گلخانه را بررسی کنید.","UTC-Abweichung für das Datum gesetzt; Zeitzone prüfen.","Desfase UTC de la fecha establecido; verifique la zona horaria.","UTC-offset voor de datum ingesteld; controleer de tijdzone.","已填写所选日期的设备 UTC 时差，请核对时区。"],
 alphaHelp:["Fit the initial slope of a measured leaf gas-exchange light-response curve (e.g. LI-6800).","شیب اولیه منحنی پاسخ به نور را با آزمون تبادل گازی برگ، مثلاً دستگاه LI-6800، برازش کنید.","Anfangssteigung einer gemessenen Lichtantwortkurve anpassen.","Ajuste la pendiente inicial de la curva de intercambio gaseoso foliar.","Pas de initiële helling van de gemeten bladlichtcurve aan.","拟合实测叶片光响应曲线的初始斜率。"],
 grossHelp:["Fit gross asymptotic assimilation from the measured light-response curve; do not enter net assimilation directly.","حد اشباع ناخالص را از منحنی اندازه‌گیری‌شده برازش کنید؛ فتوسنتز خالص را مستقیماً وارد نکنید.","Brutto-Assimilationsasymptote aus Messkurve bestimmen.","Ajuste la asíntota bruta de asimilación medida.","Bepaal de bruto-assimilatieasymptoot uit de meetcurve.","拟合实测曲线的总同化渐近值。"],
 darkHelp:["Measure CO₂ release at zero PPFD; enter its positive magnitude.","آزادسازی دی‌اکسید کربن در تاریکی کامل (PPFD صفر) را اندازه بگیرید و قدر مطلق مثبت آن را وارد کنید.","CO₂-Abgabe bei PPFD null als positiven Betrag eingeben.","Mida la emisión de CO₂ con PPFD cero; introduzca su magnitud positiva.","Meet CO₂-afgifte bij PPFD nul en voer de positieve grootte in.","测量零 PPFD 的 CO₂ 释放量，输入正值。"],
 sourceHelp:["Record instrument, crop/cultivar, leaf temperature, CO₂ and date or calibration report. The model estimates exchange at calibration conditions only.","نام دستگاه، محصول و رقم، دمای برگ، غلظت CO₂ و تاریخ یا شماره گزارش آزمون را بنویسید. مدل فقط برآورد در شرایط کالیبراسیون است.","Gerät, Sorte, Blatttemperatur, CO₂ und Datum dokumentieren.","Anote instrumento, variedad, temperatura foliar, CO₂ y fecha.","Noteer instrument, ras, bladtemperatuur, CO₂ en datum.","记录仪器、品种、叶温、CO₂ 和日期。"],
};
const measuredLightLabels={
 lightIndependent:["Enter the measured value for the selected unit; changing units does not copy readings.","مقدار اندازه‌گیری‌شده را در واحد انتخابی وارد کنید؛ تغییر واحد، عدد قبلی را کپی نمی‌کند.","Messwert in der gewählten Einheit eingeben; kein Kopieren beim Wechsel.","Introduzca el valor medido en la unidad elegida; no se copia al cambiar.","Voer de gemeten waarde in de gekozen eenheid in; wijzigen kopieert niet.","输入所选单位的实测值；切换单位不复制读数。"],
 radiationHint:["Optional: outdoor solar irradiance from a pyranometer (W/m²); leave blank if unavailable.","اختیاری: تابش خورشیدی بیرون گلخانه با پیرانومتر (وات بر متر مربع). اگر دستگاه ندارید، خالی بگذارید.","Optional: Außen-Solarstrahlung vom Pyranometer (W/m²).","Opcional: irradiancia exterior medida con piranómetro (W/m²).","Optioneel: buitenstraling gemeten met pyranometer (W/m²).","可选：用总辐射表测量室外太阳辐照度（W/m²），无仪器则留空。"],
};
registerMessages(Object.fromEntries(columns.map((locale,i)=>[locale,Object.fromEntries(Object.entries(advancedSolarLabels).map(([key,row])=>["climateUi.sun."+key,row[i]]))])),130);
registerMessages(Object.fromEntries(columns.map((locale,i)=>[locale,Object.fromEntries(Object.entries(measuredLightLabels).map(([key,row])=>["climateUi.settings."+key,row[i]]))])),130);

const physiologyGroups={
 leaf:["Coupled leaf energy & gas exchange","حل همزمان انرژی و تبادل گاز برگ","Gekoppelte Blattenergie und Gasaustausch","Energía foliar e intercambio gaseoso","Gekoppelde bladenergie en gasuitwisseling","叶片能量和气体交换耦合"],
 canopy:["Canopy light & daily carbon","نور تاج پوشش و کربن روزانه","Bestandslicht und Tageskohlenstoff","Luz del dosel y carbono diario","Gewaslicht en dagelijkse koolstof","冠层光照与日碳平衡"],
 calibration:["Crop-specific calibration","کالیبراسیون اختصاصی محصول","Kulturspezifische Kalibrierung","Calibración del cultivo","Gewasspecifieke kalibratie","作物专属校准"],
 projection:["Conditional future forcing","شرایط فرضی آینده","Bedingte zukünftige Randbedingungen","Condiciones futuras hipotéticas","Voorwaardelijke toekomstige omstandigheden","假设未来条件"],
 uncertainty:["Absolute measurement error bounds","حدود مطلق خطای اندازه‌گیری","Absolute Messfehlergrenzen","Límites absolutos del error de medición","Absolute meetfoutgrenzen","绝对测量误差范围"]
};
registerMessages(Object.fromEntries(columns.map((locale,i)=>[locale,Object.fromEntries(Object.entries(physiologyGroups).map(([key,row])=>["climate.physiology."+key,row[i]]))])),130);
