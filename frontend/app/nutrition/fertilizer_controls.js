import { compactFertilizerLabel, fertilizerDisplayName, fertilizerSearchNames } from "./fertilizer_identity.js";
import { createCombobox } from "../combobox.js";

export function createSearchableCombobox({ options, locale = "en", ...settings }) {
  return createCombobox({
    ...settings,
    displayName: name => fertilizerDisplayName(options.find(row => row.name === name), locale),
    searchNames: query => fertilizerSearchNames(options, query),
  });
}

export function appendFertilizerIdentity(cell, item, locale) {
  const full = fertilizerDisplayName(item, locale);
  const short = compactFertilizerLabel(item, locale);
  const name = document.createElement("strong");
  name.className = "fertilizer-entry-name";
  name.textContent = short;
  cell.classList.add("fertilizer-entry-identity");
  cell.append(name);
  if (full !== short) {
    const detail = document.createElement("small");
    detail.className = "fertilizer-entry-assay";
    detail.textContent = full.startsWith(short) ? full.slice(short.length).replace(/^\s*[—·]\s*/, "") : full;
    cell.append(detail);
  }
  return full;
}
