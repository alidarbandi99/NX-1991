import { labelsFor } from "../i18n/runtime.js";
import { cropKeys as order } from "./nutrition/nutrition_routes.js";
import metadata from "./crop_profile_metadata.js";
import { storageGet, storageSet } from "./storage.js";


// Water culture is an explicitly documented subset of hydroponics; never
// map aeroponics/aquaponics to a formula with no supporting metadata.
const waterSubstrates = new Set(["water", "dwc", "nft"]);
export const cultivationChoices = ["soil", "hydro", "water", "aeroponic", "aquaponic"];
export const growthChoices = ["seedling", "vegetative", "flowering", "fruiting", "harvest"];
// Additional crop identities are selectable even before a nutrient formula is documented.
// These labels are catalogue entries only: they do not create nutrient targets or compatibility claims.
// A selectable growing medium is not proof of a compatible nutrient formula.
export function cultivationOrStageLabel(value, key, t, locale) {
  const { additionalSubstrateLabels, additionalCropLabels, choiceLabels } = labelsFor(locale);
  if (key === "substrates" && additionalSubstrateLabels[value]) return additionalSubstrateLabels[value];
  if (key === "crop" && additionalCropLabels[value]) return additionalCropLabels[value];
  return (key === "cultivation" || key === "stage" ? choiceLabels[value] : null) || t("cropFilter.value." + value);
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
export function availableSubstrateChoices(profiles, filters = {}) {
  const documented = cropFilterValues(profiles, filters, "substrates");
  if (!filters.cultivation || filters.cultivation === "hydro") {
    return [...new Set([...documented, ...Object.keys(labelsFor().additionalSubstrateLabels)])];
  }
  return documented;
}
export function allGrowingMediaChoices() {
  return availableSubstrateChoices(Object.keys(metadata).map(filename => ({filename})));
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
          : key === "crop" ? [...new Set([...matched, ...cropFilterValues(profiles, {}, "crop"), ...Object.keys(labelsFor().additionalCropLabels)])]
          : key === "substrates" ? availableSubstrateChoices(profiles, filters)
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

