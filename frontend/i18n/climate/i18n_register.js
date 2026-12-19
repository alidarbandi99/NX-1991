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
