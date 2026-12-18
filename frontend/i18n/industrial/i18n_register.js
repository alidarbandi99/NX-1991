import "./private_interface_labels.js";
import { columns } from "../locale_columns.js";
import { registerMessages } from "../runtime.js";
import bank0 from "./catalog.js";
registerMessages(bank0, 0);

// Former generic interface layer; its owner registers it with the original priority.
const ownerInterfaceCaptions = {
  "industrial.ui.Check the solution inputs": [
    "Check the solution inputs",
    "ورودی‌های محلول را بررسی کنید",
    "Lösungsdaten prüfen",
    "Revisar los datos de la solución",
    "Controleer de oplossingsgegevens",
    "请检查溶液参数"
  ]
};
registerMessages(Object.fromEntries(columns.map((locale,index) => [locale,Object.fromEntries(Object.entries(ownerInterfaceCaptions).map(([key,values]) => [key,values[index]]))])),30);
