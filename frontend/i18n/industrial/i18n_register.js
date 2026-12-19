import "./settings_navigation.js";
import "./private_interface_labels.js";
import { columns } from "../locale_columns.js";
import { registerMessages, registerLazyMessages } from "../runtime.js";
import { loadIndustrialBank } from "./catalog.js";
let preparing;
export const prepareCatalog = () => preparing ??= registerLazyMessages(loadIndustrialBank, 0);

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
