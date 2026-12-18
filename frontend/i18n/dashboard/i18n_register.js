import { columns } from "../locale_columns.js";
import { registerMessages } from "../runtime.js";
import bank0 from "./dashboard_messages.js";
registerMessages(bank0, 120);

// Former generic interface layer; its owner registers it with the original priority.
const ownerInterfaceCaptions = {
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
