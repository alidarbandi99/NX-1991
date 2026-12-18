import { registerMessages, registerStructuredLabels } from "../runtime.js";
import { columns } from "../locale_columns.js";
import bank0 from "./land_messages.js";
import guidance from "./guidance.js";
import * as structured from "./map_labels.js";
registerMessages(bank0, 110);
registerMessages(Object.fromEntries(columns.map((locale, index) => [locale, Object.fromEntries(Object.entries(guidance).map(([key, texts]) => ["guidance." + key, texts[index]]))])), 30);
const { walkLabels, fieldCrops, ...groups } = structured;
registerStructuredLabels(Object.fromEntries(columns.map((locale, index) => [locale, { ...Object.fromEntries(Object.entries(groups).map(([key, values]) => [key, values[locale]])), fieldCrops: Object.freeze(Object.fromEntries(Object.entries(fieldCrops).map(([key, values]) => [key, values[index]]))), walkLabels: Object.fromEntries(Object.entries(walkLabels).map(([key, values]) => [key, values[index < 2 ? 1 - index : index]])) }])));

// Former generic interface layer; its owner registers it with the original priority.
const ownerInterfaceCaptions = {
  "land.title": [
    "Satellite land assessment",
    "ارزیابی ماهواره‌ای زمین",
    "Satellitengestützte Flächenbewertung",
    "Evaluación satelital del terreno",
    "Satellietbeoordeling van land",
    "卫星土地评估"
  ],
  "land.world": [
    "ESA WorldCover — historical maps",
    "نقشه‌های تاریخی ESA WorldCover",
    "ESA WorldCover – historische Karten",
    "ESA WorldCover — mapas históricos",
    "ESA WorldCover — historische kaarten",
    "ESA WorldCover 历史地图"
  ]
};
registerMessages(Object.fromEntries(columns.map((locale,index) => [locale,Object.fromEntries(Object.entries(ownerInterfaceCaptions).map(([key,values]) => [key,values[index]]))])),30);
