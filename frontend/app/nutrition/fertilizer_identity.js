export function materialLabel(identity, locale) {
  return locale === "fa" ? identity?.label_fa : identity?.label;
}

export function fertilizerDisplayName(fertilizer, locale = "en") {
  const identity = fertilizer?.chemical_catalogue_identity;
  const name = fertilizer?.name || "";
  const chemical = materialLabel(identity, String(locale).startsWith("fa") ? "fa" : locale);
  return chemical ? [chemical, identity.catalogue_name || name].filter(Boolean).join(" · ") : name;
}

// Display only the chemical family/formula in the compact bank. The original
// name and full analysis continue to identify the solver record.
export function compactFertilizerLabel(fertilizer, locale = "en") {
  const label = materialLabel(fertilizer?.chemical_catalogue_identity, locale);
  return label?.split(" — ", 1)[0].replace(/\s*\[fert-[^\]]+\]$/, "") || fertilizer?.name || "";
}

function normalizeFertilizerQuery(value) {
  return String(value ?? "").normalize("NFKC").toLowerCase()
    .replaceAll("ي", "ی").replaceAll("ك", "ک").replaceAll("\u200c", " ").trim();
}

export function fertilizerMatchesQuery(fertilizer, rawQuery) {
  const query = normalizeFertilizerQuery(rawQuery);
  const identity = fertilizer.chemical_catalogue_identity;
  return !query || [fertilizer.name, fertilizer.material_family?.label, fertilizer.material_family?.label_fa,
    identity?.label, identity?.label_fa, identity?.npk, identity?.id, identity?.catalogue_name]
    .some((value) => normalizeFertilizerQuery(value).includes(query));
}

// Preserve the catalogue key: a substring/alias match must not outrank a
// unique exact material name when the user confirms the search with Enter.
export function fertilizerSearchNames(options, rawQuery) {
  const matches = options.filter((fertilizer) => fertilizerMatchesQuery(fertilizer, rawQuery));
  const query = normalizeFertilizerQuery(rawQuery);
  if (!query) return ["", ...matches.map(({ name }) => name)];
  const exact = matches.filter(({ name }) => name === String(rawQuery).trim());
  const normalized = matches.filter(({ name }) => normalizeFertilizerQuery(name) === query);
  const preferred = exact.length === 1 ? exact[0] : normalized.length === 1 ? normalized[0] : null;
  return (preferred ? [preferred, ...matches.filter((row) => row !== preferred)] : matches)
    .map(({ name }) => name);
}

export function fertilizerSelectionLabel(item, locale, fallback = item.name) {
  const catalogue = item.chemical_catalogue_identity?.catalogue_name || fallback;
  return [...new Set([compactFertilizerLabel(item, locale), catalogue].filter(Boolean))].join(" · ");
}
