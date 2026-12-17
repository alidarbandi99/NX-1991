import { reportUnit } from "../../i18n/units.js";
export { reportUnit };
// Presentation only: canonical engine values and units are never rounded or mutated.
import { buildAlignedRows, practicalMassParts, reportNumber } from "../formatting.js";
export { reportNumber };
export function reportQuantity(value,unit,locale="en") {
  return Number.isFinite(value)?reportNumber(value,locale)+" "+reportUnit(unit,locale):"—";
}
export function reportDose(value,unit,locale="en") {
  if(!Number.isFinite(value))return "—";
  if(unit==="g") {
    const [amount,displayUnit]=practicalMassParts(value);
    return reportQuantity(Number(amount),displayUnit,locale);
  }
  if(unit==="mL"&&Math.abs(value)>=1000)return reportQuantity(value/1000,"L",locale);
  return reportQuantity(value,unit,locale);
}
export function reportSectionText(section) {
  return [section.title,...(section.leadLines||[]),
    ...(section.headers&&section.rows?.length?[section.headers.join(" | "),...section.rows.map(row=>row.join(" | "))]:[]),
    ...(section.rowLabels?.some(Boolean)?[section.rows.map((row,i)=>section.rowLabels[i]?row[0]+" — "+section.rowLabels[i]:"").filter(Boolean).join("; ")]:[]),
    ...(section.lines||[]),...(section.children||[]).flatMap(child=>["",...reportSectionText(child)])];
}

export function buildDoseTable(fertilizers, { t, units, fertilizerKinds = {} }) {
  return buildAlignedRows(
    [t("common.fertilizer"), t("common.amount"), t("common.unit")],
    fertilizers.map(({ name, grams }) => {
      const kind = fertilizerKinds[name];
      const definition = kind ? { name, liquid: kind === "liquid" } : name;
      return [name, units.formatDoseDisplay(Number(grams), definition), units.doseUnitDefinition(definition).symbol];
    }),
    [1],
  );
}
