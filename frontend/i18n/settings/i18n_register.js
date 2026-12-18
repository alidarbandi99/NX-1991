import { registerMessages } from "../runtime.js";
import { columns } from "../locale_columns.js";
import bank0 from "./settings_messages.js";
import guidance from "./guidance.js";
registerMessages(bank0, 20);
registerMessages(Object.fromEntries(columns.map((locale, index) => [locale, Object.fromEntries(Object.entries(guidance).map(([key, texts]) => ["guidance." + key, texts[index]]))])), 30);
