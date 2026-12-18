import { columns } from "../locale_columns.js";
import { registerMessages } from "../runtime.js";
import bank0 from "./climate_messages.js";
import bank1 from "./climate_ui_catalog.js";
registerMessages(bank0, 70);
registerMessages(bank1, 130);

// Former generic interface layer; its owner registers it with the original priority.
const ownerInterfaceCaptions = {
  "science.air_temp_c": [
    "Air temperature",
    "دمای هوا",
    "Lufttemperatur",
    "Temperatura del aire",
    "Luchttemperatuur",
    "气温"
  ],
  "science.climatePrint": [
    "Print report",
    "چاپ گزارش",
    "Bericht drucken",
    "Imprimir informe",
    "Rapport afdrukken",
    "打印报告"
  ],
  "science.rh_percent": [
    "Relative humidity",
    "رطوبت نسبی",
    "Relative Feuchte",
    "Humedad relativa",
    "Relatieve vochtigheid",
    "相对湿度"
  ]
};
registerMessages(Object.fromEntries(columns.map((locale,index) => [locale,Object.fromEntries(Object.entries(ownerInterfaceCaptions).map(([key,values]) => [key,values[index]]))])),30);
registerMessages({
  "de": {
    "contextTools.climateMeasurements": "Temperatur, relative Luftfeuchte und VPD"
  },
  "en": {
    "contextTools.climateMeasurements": "Temperature, relative humidity and VPD"
  },
  "es": {
    "contextTools.climateMeasurements": "Temperatura, humedad relativa y VPD"
  },
  "fa": {
    "contextTools.climateMeasurements": "دما، رطوبت نسبی و کسری فشار بخار (VPD)"
  },
  "nl": {
    "contextTools.climateMeasurements": "Temperatuur, relatieve luchtvochtigheid en VPD"
  },
  "zh": {
    "contextTools.climateMeasurements": "温度、相对湿度和蒸气压亏缺（VPD）"
  }
},40);
