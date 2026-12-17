import base_de from "./base_de.js";
import form_de from "./industrial_form_de.js";
import base_en from "./base_en.js";
import form_en from "./industrial_form_en.js";
import base_es from "./base_es.js";
import form_es from "./industrial_form_es.js";
import base_fa from "./base_fa.js";
import form_fa from "./industrial_form_fa.js";
import base_nl from "./base_nl.js";
import form_nl from "./industrial_form_nl.js";
import base_zh from "./base_zh.js";
import form_zh from "./industrial_form_zh.js";
import extra from "./extended.js";
import ui from "./industrial_ui.js";
import guidance from "./guidance.js";
import labels from "./overview_labels.js";
import { columns } from "../locale_columns.js";
const bases = { de: base_de, en: base_en, es: base_es, fa: base_fa, nl: base_nl, zh: base_zh };
const forms = { de: form_de, en: form_en, es: form_es, fa: form_fa, nl: form_nl, zh: form_zh };
export default Object.fromEntries(columns.map((locale, index) => [locale, {
  ...bases[locale], ...forms[locale], ...ui[locale], ...extra[locale],
  ...Object.fromEntries(Object.entries(guidance).map(([key, texts]) => ["guidance." + key, texts[index]])),
  ...Object.fromEntries(Object.entries(labels).map(([key, texts]) => ["industrialOverview." + key, index ? texts[index - 1] : key])),
}]));
