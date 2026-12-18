export const locationCaptions = {
  en: ["Select on map", "Move or zoom, then tap two opposite field corners.", "Tap the opposite corner.", "Use this boundary"],
  fa: ["انتخاب روی نقشه", "نقشه را جابه‌جا یا بزرگ کنید و دو گوشهٔ مقابل زمین را لمس کنید.", "گوشهٔ مقابل زمین را لمس کنید.", "تأیید محدودهٔ زمین"],
  de: ["Auf Karte auswählen", "Karte verschieben oder zoomen, dann zwei gegenüberliegende Feldecken wählen.", "Gegenüberliegende Ecke wählen.", "Grenzen übernehmen"],
  es: ["Elegir en el mapa", "Mueva o amplíe el mapa y toque dos esquinas opuestas de la parcela.", "Toque la esquina opuesta.", "Usar estos límites"],
  nl: ["Kies op de kaart", "Verplaats of vergroot de kaart en tik op twee tegenoverliggende hoeken.", "Tik op de tegenoverliggende hoek.", "Gebruik deze grenzen"],
  zh: ["在地图上选择", "平移或缩放地图，然后点按地块的两个对角。", "点按另一个对角。", "使用此范围"],
};

export const layerWords = {
  en:["Satellite","Land cover","Infrared","Road map","2021 · historical composite"],
  fa:["ماهواره","پوشش زمین","مادون قرمز","نقشه راه","۲۰۲۱ · تصویر ترکیبی تاریخی"],
  de:["Satellit","Landbedeckung","Infrarot","Straßenkarte","2021 · historisches Komposit"],
  es:["Satélite","Cobertura","Infrarrojo","Calles","2021 · mosaico histórico"],
  nl:["Satelliet","Landbedekking","Infrarood","Straten","2021 · historisch composiet"],
  zh:["卫星","土地覆盖","红外","道路","2021 · 历史合成影像"],
};

export const analyzeWords = {
    en:"Calculate NDVI, NDMI, NDWI and NDRE from one scene",
    fa:"تحلیل تصویر و تهیه گزارش بازدید زمین",
    de:"NDVI, NDMI, NDWI und NDRE aus einer Szene berechnen",
    es:"Calcular NDVI, NDMI, NDWI y NDRE de una escena",
    nl:"Bereken NDVI, NDMI, NDWI en NDRE uit één opname",
    zh:"从同一影像计算 NDVI、NDMI、NDWI 和 NDRE"
  };

export const advancedWords = {en:"Advanced satellite controls",fa:"تنظیمات پیشرفته ماهواره",de:"Erweiterte Satellitenoptionen",es:"Opciones avanzadas",nl:"Geavanceerde satellietopties",zh:"高级卫星选项"};

// Each observation and its field check are paired for print and small screens.
export const walkLabels={
  title:["راهنمای بازدید زمین","Field walk","Feldbegehung","Recorrido de campo","Veldbezoek","田间巡查"],
  date:["تاریخ تصویر","Image date","Aufnahme","Fecha de imagen","Opnamedatum","影像日期"],
  place:["کجا؟","Where","Wo","Dónde","Waar","方位"],
  finding:["آنچه در تصویر دیده می‌شود","Image finding","Bildbefund","Observación","Beeld","影像表现"],
  task:["در زمین چه کار کنم؟","What to check","Prüfung","Qué revisar","Controle","现场检查"],
  visit:["در تاریخ تصویر این بخش‌ها با بقیه زمین فرق داشتند. پیش از تغییر برنامه آبیاری، وضعیت امروز را در مزرعه بررسی کن.","These areas differed on the image date. Check them today before changing irrigation.","Diese Bereiche wichen am Aufnahmetag ab. Vor Änderungen der Bewässerung vor Ort prüfen.","Estas zonas diferían en la fecha indicada. Revísalas antes de cambiar el riego.","Deze zones weken af op de opnamedatum. Controleer ze vóór aanpassing van de irrigatie.","这些区域在影像日期有差异。改变灌溉前请实地核查。"],
  roof:["تصویر سقف گلخانه را نشان می‌دهد. داخل سالن، رطوبت بستر و خروجی قطره‌چکان‌های ابتدا، وسط و انتهای خط را مقایسه کن.","The roof hides the crop. Compare root-zone moisture and emitter flow at the start, middle and end of each line.","Das Dach verdeckt die Pflanzen. Feuchte und Tropfer am Anfang, in der Mitte und am Ende prüfen.","La cubierta oculta el cultivo. Compara humedad y caudal al inicio, centro y fin de la línea.","Het dak bedekt het gewas. Vergelijk vocht en druppelaars aan begin, midden en einde.","棚顶遮挡作物。比较管线首、中、末端的根区水分和滴头流量。"],
  limited:["برای مقایسه بخش‌های زمین تصویر کافی نداریم. تصویر کم‌ابر دیگری بگیر و رطوبت کنار ریشه را در چند نقطه مقایسه کن.","Insufficient clear crop area. Try another clear image and compare root-zone moisture at several points.","Zu wenig klare Fläche. Anderes Bild wählen und Bodenfeuchte an mehreren Stellen prüfen.","Falta cobertura útil. Elige otra imagen y compara la humedad en varias raíces.","Te weinig bruikbaar beeld. Kies een heldere opname en meet op meerdere plekken.","可用影像不足。请换用少云影像，并在多处测量根区水分。"],
  partial:["بعضی قسمت‌ها داده کافی نداشتند. جاهای بدون علامت را هم بازدید کن.","Some areas lacked data. Check unmarked areas too.","Datenlücken vorhanden. Auch unmarkierte Bereiche prüfen.","Faltan datos en algunas zonas. Revisa también las no marcadas.","Gegevens ontbreken deels. Controleer ook ongemarkeerde zones.","部分区域数据不足，也请检查未标记区域。"],
  even:["اختلاف روشنی بین بخش‌ها دیده نشد. برای اطمینان، رطوبت عمق ریشه را در ابتدا و انتهای خطوط آبیاری اندازه بگیر.","No clear zone differences. Measure root-zone moisture at both ends of the lines.","Kein klarer Unterschied. Wurzelfeuchte an beiden Leitungsenden prüfen.","Sin diferencias claras. Mide la humedad de raíces en ambos extremos.","Geen duidelijk verschil. Meet wortelvocht aan beide uiteinden.","区域差异不明显。测量管线两端根区水分。"],
  nw:["شمال‌غرب","Northwest","Nordwest","Noroeste","Noordwest","西北"],
  ne:["شمال‌شرق","Northeast","Nordost","Noreste","Noordoost","东北"],
  sw:["جنوب‌غرب","Southwest","Südwest","Suroeste","Zuidwest","西南"],
  se:["جنوب‌شرق","Southeast","Südost","Sureste","Zuidoost","东南"],
  dry:["شاخ‌وبرگ نسبت به بقیه زمین خشک‌تر به نظر می‌رسد","Possibly drier foliage","Laub wirkt trockener","Follaje aparentemente más seco","Mogelijk droger blad","叶片可能偏干"],
  dryDo:["رطوبت عمق ریشه را با بخش مجاور مقایسه کن. اگر خاک خشک‌تر بود، گرفتگی قطره‌چکان و افت فشار انتهای خط را بررسی کن.","Compare root moisture nearby. If drier, check blocked emitters and line pressure.","Wurzelfeuchte vergleichen. Bei Trockenheit Tropfer und Druck prüfen.","Compara la humedad radicular. Si es menor, revisa goteros y presión.","Vergelijk wortelvocht. Controleer bij droogte druppelaars en druk.","与邻区比较根区水分，若偏干请检查滴头堵塞及管压。"],
  moist:["شاخ‌وبرگ مرطوب‌تر به نظر می‌رسد","Possibly wetter foliage","Laub wirkt feuchter","Follaje aparentemente más húmedo","Mogelijk vochtiger blad","叶片可能偏湿"],
  moistDo:["خاک کنار ریشه را با ردیف کناری مقایسه کن. اگر خیس‌تر بود، نشتی اتصال‌ها و خروج آب را بررسی کن.","Compare soil in adjacent rows. If wetter, check leaks and drainage.","Nachbarreihe vergleichen. Bei Nässe Lecks und Drainage prüfen.","Compara filas contiguas. Si hay más humedad, revisa fugas y drenaje.","Vergelijk rijen. Controleer bij natte grond lekken en afvoer.","比较邻行土壤，若偏湿请检查渗漏和排水。"],
  pond:["احتمال وجود آب سطحی","Possible surface water","Mögliches Oberflächenwasser","Posible agua superficial","Mogelijk oppervlaktewater","可能有地表水"],
  pondDo:["اول استخر و جوی آب را از محدوده کشت جدا کن. اگر بین بوته‌ها آب ایستاده، مسیر زهکش را بررسی کن.","Exclude ponds and canals. Check drains where water stands between plants.","Teiche und Gräben ausschließen. Bei Staunässe Abfluss prüfen.","Descarta estanques y canales. Revisa el drenaje si hay charcos.","Sluit vijvers en sloten uit. Controleer afvoer bij plassen.","先排除水塘和渠道，株间有积水时检查排水沟。"],
  thin:["پوشش سبز ضعیف‌تر است","Weaker green cover","Schwächerer Bewuchs","Menor cobertura verde","Minder groene bedekking","绿色覆盖较弱"],
  thinDo:["تعداد بوته‌ها و جاهای خالی را با ردیف هم‌سن مقایسه کن. پیش از تغییر آبیاری، رطوبت کنار ریشه را اندازه بگیر.","Compare plant counts and gaps with a row of the same age. Check root moisture before changing irrigation.","Lücken, Pflanzenzahl und Triebe mit gleichaltriger Reihe vergleichen.","Compara huecos, plantas y brotes con una fila de igual edad.","Vergelijk uitval en scheuten met even oude planten.","与同龄行比较缺株、株数和新梢。"],
  pale:["برگ‌ها احتمالاً کم‌رنگ‌ترند","Possibly paler leaves","Möglicherweise blassere Blätter","Posibles hojas pálidas","Mogelijk bleker blad","叶色可能较浅"],
  paleDo:["برگ هم‌سن را در دو بخش مقایسه کن. اگر زردی دیدی، پیش از تغییر کود از هر بخش جداگانه نمونه برگ بگیر.","Compare similar leaves. If yellow, sample separately before changing fertilizer.","Gleich alte Blätter vergleichen. Bei Gelbfärbung vor Düngeänderung getrennt beproben.","Compara hojas de igual edad. Si amarillean, toma muestras antes de abonar.","Vergelijk even oud blad. Neem bij vergeling aparte monsters vóór bemesting.","比较同龄叶片。如有黄化，调整施肥前分区取样。"],
  more:["جزئیات اندازه‌گیری و منبع تصویر","Measurements and source","Messwerte und Quelle","Mediciones y fuente","Metingen en bron","测量数据及来源"]
};

export const fieldCrops = {
 wheat:["Wheat","گندم","Weizen","Trigo","Tarwe","小麦"],
 barley:["Barley","جو","Gerste","Cebada","Gerst","大麦"],
 maize:["Maize","ذرت","Mais","Maíz","Maïs","玉米"],
 rice:["Rice","برنج","Reis","Arroz","Rijst","水稻"],
 cotton:["Cotton","پنبه","Baumwolle","Algodón","Katoen","棉花"],
 potato:["Potato","سیب‌زمینی","Kartoffel","Patata","Aardappel","马铃薯"],
 onion:["Onion","پیاز","Zwiebel","Cebolla","Ui","洋葱"],
 pistachio:["Pistachio","پسته","Pistazie","Pistacho","Pistache","开心果"],
 datePalm:["Date palm","نخل خرما","Dattelpalme","Palmera datilera","Dadelpalm","海枣"],
 citrus:["Citrus","مرکبات","Zitrusfrüchte","Cítricos","Citrus","柑橘"],
 grape:["Grape","انگور","Weintraube","Uva","Druif","葡萄"],
 apple:["Apple","سیب","Apfel","Manzana","Appel","苹果"],
 pomegranate:["Pomegranate","انار","Granatapfel","Granada","Granaatappel","石榴"],
 olive:["Olive","زیتون","Olive","Oliva","Olijf","橄榄"],
 saffron:["Saffron","زعفران","Safran","Azafrán","Saffraan","藏红花"],
 alfalfa:["Alfalfa","یونجه","Luzerne","Alfalfa","Luzerne","苜蓿"],
 chickpea:["Chickpea","نخود","Kichererbse","Garbanzo","Kikkererwt","鹰嘴豆"],
 lentil:["Lentil","عدس","Linse","Lenteja","Linze","扁豆"],
 sunflower:["Sunflower","آفتابگردان","Sonnenblume","Girasol","Zonnebloem","向日葵"],
 rapeseed:["Rapeseed","کلزا","Raps","Colza","Koolzaad","油菜"],
 watermelon:["Watermelon","هندوانه","Wassermelone","Sandía","Watermeloen","西瓜"],
 sugarBeet:["Sugar beet","چغندرقند","Zuckerrübe","Remolacha azucarera","Suikerbiet","甜菜"],
};
