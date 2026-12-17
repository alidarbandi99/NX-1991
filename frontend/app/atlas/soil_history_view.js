import { readAtlasSoilHistoryV1 } from "../soil/soil_atlas_history.js";

export function renderAtlasSoilHistory(root, record, records, i18n) {
  root.replaceChildren();
  if (!record) return;
  const t = key => i18n.t("science." + key);
  const line = (value, tag = "p") => {
    const el = document.createElement(tag);
    el.textContent = value;
    root.append(el);
  };
  line(t("soilAtlasHistory"), "h3");
  try {
    const samples = readAtlasSoilHistoryV1( records, record);
    line(t("soilSampleCount") + ": " + samples.length);
    for (const sample of samples) {
      const input = sample.input;
      const measurements = input.measurements || {};
      const values = ["pH", "EC", "P", "K", "penetration_resistance"].flatMap(key => {
        const row = measurements[key];
        return row ? [key + ": " + row.value + " " + row.unit + " (" + row.method + ")"] : [];
      });
      line([sample.name, input.sample_metadata?.sample_date, input.sample_depth_cm?.join("–"), ...values].filter(Boolean).join(" | "));
    }
  } catch {
    line(i18n.t("land.storageFailed"));
  }
}
