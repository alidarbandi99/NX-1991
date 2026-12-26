import { columns } from "../locale_columns.js";
import { registerMessages } from "../runtime.js";
import bank0 from "./dashboard_messages.js";
registerMessages(bank0, 120);

// Former generic interface layer; its owner registers it with the original priority.
const ownerInterfaceCaptions = {
  "home.climateDetail": ["Climate details","جزئیات اقلیم","Klimadetails","Detalles del clima","Klimaatdetails","气候详情"],
  "home.fieldBounds": ["Field bounding area","محدوده زمین (شماتیک)","Feldbegrenzung","Límite de parcela","Perceelgrens","地块范围"],
  "home.airVpd": ["Air VPD","VPD هوا","Luft-VPD","DPV aire","Lucht-VPD","空气 VPD"],
  "home.dew": ["Dew point","نقطه شبنم","Taupunkt","Punto de rocío","Dauwpunt","露点"],
  "home.outsideTemp": ["Outside temperature","دمای بیرون","Außentemperatur","Temperatura exterior","Buitentemperatuur","室外温度"],
  "home.leafTemp": ["Leaf temperature","دمای برگ","Blatttemperatur","Temperatura foliar","Bladtemperatuur","叶温"],
  "home.rootTemp": ["Root temperature","دمای ریشه","Wurzeltemperatur","Temperatura de raíz","Worteltemperatuur","根温"],
  "home.carbon": ["CO₂","CO₂","CO₂","CO₂","CO₂","CO₂"],

  "home.importSnapshot":["Field dossier or climate JSON","ورود پرونده زمین یا JSON اقلیم","Fläche oder Klima-JSON","Parcela o JSON climático","Perceel of klimaat-JSON","地块或气候 JSON"],
  "home.attach":["Attach to","اتصال به زمین","Zuordnen","Asignar a","Koppel aan","关联"],
  "home.invalidSnapshot":["Check field selection, file, date and storage.","انتخاب زمین، فایل، تاریخ و فضای ذخیره را بررسی کنید.","Auswahl, Datei, Datum und Speicher prüfen.","Revise selección, archivo, fecha y espacio.","Controleer selectie, bestand, datum en opslag.","检查地块、文件、日期和存储。"],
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
