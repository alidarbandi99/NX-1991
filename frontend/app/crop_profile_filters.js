import metadata from "./crop_profile_metadata.js";
import { storageGet, storageSet } from "./storage.js";

const order = ["cultivation", "substrates", "crop", "stage"];
// Water culture is an explicitly documented subset of hydroponics; never
// map aeroponics/aquaponics to a formula with no supporting metadata.
const waterSubstrates = new Set(["water", "dwc", "nft"]);
export const cultivationChoices = ["soil", "hydro", "water", "aeroponic", "aquaponic"];
export const growthChoices = ["seedling", "vegetative", "flowering", "fruiting", "harvest"];
const choiceLabels = {
  en: { soil:"Soil cultivation", hydro:"Hydroponics", water:"Water culture (DWC / NFT)", aeroponic:"Aeroponics", aquaponic:"Aquaponics", seedling:"Seedling / establishment", fruiting:"Fruit development", harvest:"Harvest" },
  fa: { soil:"کشت خاکی", hydro:"کشت هیدروپونیک", water:"کشت آبی (DWC / NFT)", aeroponic:"کشت ایروپونیک (هواکشت)", aquaponic:"کشت آکواپونیک", seedling:"نشا و استقرار", fruiting:"میوه‌دهی", harvest:"برداشت" },
  de: { soil:"Bodenkultur", hydro:"Hydroponik", water:"Wasserkultur (DWC / NFT)", aeroponic:"Aeroponik", aquaponic:"Aquaponik", seedling:"Keimling / Anwachsen", fruiting:"Fruchtentwicklung", harvest:"Ernte" },
  es: { soil:"Cultivo en suelo", hydro:"Hidroponía", water:"Cultivo en agua (DWC / NFT)", aeroponic:"Aeroponía", aquaponic:"Acuaponía", seedling:"Plántula / establecimiento", fruiting:"Fructificación", harvest:"Cosecha" },
  nl: { soil:"Grondteelt", hydro:"Hydrocultuur", water:"Waterteelt (DWC / NFT)", aeroponic:"Aeroponics", aquaponic:"Aquaponics", seedling:"Zaailing / vestiging", fruiting:"Vruchtontwikkeling", harvest:"Oogst" },
  zh: { soil:"土壤栽培", hydro:"水培", water:"水耕 (DWC / NFT)", aeroponic:"雾培", aquaponic:"鱼菜共生", seedling:"苗期 / 定植", fruiting:"结果期", harvest:"采收期" },
};
export function cultivationOrStageLabel(value, key, t, locale) {
  return (key === "cultivation" || key === "stage" ? choiceLabels[locale]?.[value] : null) || t("cropFilter.value." + value);
}
const storageKey = "horticalc.cropProfileFilters.v1";
export function filterCropProfiles(profiles, filters = {}) {
  const active = order.filter(key => Boolean(filters[key]));
  if (filters.cultivation === "water" && filters.substrates && !waterSubstrates.has(filters.substrates)) return [];
  if (!active.length) return profiles;
  return profiles.filter(profile => {
    const meta = profile.deletable ? null : metadata[profile.filename];
    return meta && active.every(key => key === "substrates"
      ? meta.substrates.includes(filters[key])
      : key === "cultivation" && filters[key] === "water"
        ? meta.cultivation === "hydro" && meta.substrates.some(item => waterSubstrates.has(item))
        : meta[key] === filters[key]);
  });
}
export function cropFilterValues(profiles, filters, key) {
  const prefix = Object.fromEntries(order.slice(0, order.indexOf(key)).map(k => [k, filters[k]]));
  const values = [...new Set(filterCropProfiles(profiles, prefix).flatMap(profile => {
    const meta = profile.deletable ? null : metadata[profile.filename];
    return meta ? [meta[key]].flat() : [];
  }))].sort();
  return key === "substrates" && prefix.cultivation === "water" ? values.filter(value => waterSubstrates.has(value)) : values;
}
export function availableStageChoices(profiles) { return cropFilterValues(profiles, {}, 'stage'); }
export function createCropProfileFilters({ select, t, onChange, getLocale = () => "en" }) {
  const stored = storageGet(storageKey, {}) || {};
  const filters = Object.fromEntries(order.map(key => [key, typeof stored[key] === "string" ? stored[key] : ""]));
  const root = document.createElement("fieldset");
  root.id = "cropProfileFilters";
  root.hidden = true;
  select.closest(".water-control-group").before(root);
  const legend = document.createElement("legend");
  const choices = document.createElement("div");
  choices.className = "crop-filter-options";
  root.append(legend, choices);
  const controls = order.map((key, index) => {
    const label = document.createElement("label");
    const caption = document.createElement("span");
    const control = document.createElement("select");
    control.id = "cropFilter-" + key;
    control.addEventListener("change", () => {
      filters[key] = control.value;
      for (const later of order.slice(index + 1)) filters[later] = "";
      storageSet(storageKey, filters);
      onChange();
    });
    label.append(caption, control);
    choices.append(label);
    return { key, caption, control };
  });
  const note = document.createElement("p");
  note.className = "hint";
  const clear = document.createElement("button");
  clear.type = "button";
  clear.id = "clearCropFilters";
  clear.className = "btn btn--outline";
  clear.addEventListener("click", () => {
    for (const key of order) filters[key] = "";
    storageSet(storageKey, filters);
    onChange();
  });
  root.append(note, clear);

  function refresh(profiles, enabled) {
    root.hidden = !enabled;
    if (!enabled) return;
    legend.textContent = t("cropFilter.title");
    for (const { key, caption, control } of controls) {
      const matched = cropFilterValues(profiles, filters, key);
      const values = key === "cultivation" ? [...new Set([...cultivationChoices, ...matched])]
        : key === "stage" ? [...new Set([...growthChoices, ...matched])]
          : key === "substrates" && filters.cultivation ? matched
            : matched.length ? matched : cropFilterValues(profiles, {}, key);
      // A valid user selection with no documented formula must stay selected.
      // Only drop retired/invalid stored choices, never silently broaden a filter.
      if (profiles.length && !values.includes(filters[key]) && (key === "substrates" && filters.cultivation || !cropFilterValues(profiles, {}, key).includes(filters[key]))) filters[key] = "";
      if (filters[key] && !values.includes(filters[key])) values.push(filters[key]);
      caption.textContent = t("cropFilter." + key);
      control.replaceChildren(new window.Option(t("cropFilter.all"), ""), ...values.map(value =>
        new window.Option(cultivationOrStageLabel(value, key, t, getLocale()), value)));
      control.value = filters[key];
    }
    note.textContent = t("cropFilter.hint");
    clear.textContent = t("cropFilter.clear");
  }
  return { refresh, apply: profiles => filterCropProfiles(profiles, filters) };
}

