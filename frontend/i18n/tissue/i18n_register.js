import { registerMessages } from "../runtime.js";
import { columns } from "../locale_columns.js";
import bank0 from "./tissue_messages.js";
import bank1 from "./context_messages.js";
import guidance from "./guidance.js";
registerMessages(bank0, 50);
registerMessages(bank1, 100);
registerMessages(Object.fromEntries(columns.map((locale, index) => [locale, Object.fromEntries(Object.entries(guidance).map(([key, texts]) => ["guidance." + key, texts[index]]))])), 30);
