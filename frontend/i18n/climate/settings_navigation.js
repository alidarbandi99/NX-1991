// Owner-declared settings navigation; no scientific state or API dependency.
import { registerMessages } from "../runtime.js";
import { columns } from "../locale_columns.js";
const captions = {
  "Available cloud providers": [
    "ارائه‌دهندگان ابری موجود",
    "Verfügbare Cloudanbieter",
    "Proveedores de nube disponibles",
    "Beschikbare cloudaanbieders",
    "可用云服务提供商"
  ],
  "Online climate analysis": [
    "تحلیل آنلاین اقلیم",
    "Online-Klimaanalyse",
    "Análisis climático en línea",
    "Online klimaatanalyse",
    "在线气候分析"
  ]
};
registerMessages(Object.fromEntries(columns.map((locale,index) => [locale,Object.fromEntries(
  Object.entries(captions).map(([key, translations]) => ["settingsUi." + key, index === 0 ? key : translations[index - 1]])
)])),20);
