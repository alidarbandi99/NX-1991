import extra from "./extended.js";
import guidance from "./guidance.js";
import labels from "./overview_labels.js";
import { columns } from "../locale_columns.js";
export async function loadIndustrialBank(locale) {
  const index = columns.indexOf(locale);
  if (index < 0) throw new Error("Unsupported industrial locale");
  const [{ default: base }, { default: form }, { default: ui }] = await Promise.all(
    ["base_", "industrial_form_", "industrial_ui_"].map(prefix =>
      import(new URL("./" + prefix + locale + ".js", import.meta.url).href))
  );
  return {
    ...base, ...form, ...ui, ...extra[locale],
    ...Object.fromEntries(Object.entries(guidance).map(([key, texts]) => ["guidance." + key, texts[index]])),
    ...Object.fromEntries(Object.entries(labels).map(([key, texts]) => ["industrialOverview." + key, index ? texts[index - 1] : key])),
  };
}
