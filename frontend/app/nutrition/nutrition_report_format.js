import { reportUnit } from "../../i18n/units.js";
export { reportUnit };
// Presentation only: canonical engine values and units are never rounded or mutated.
import { formatLocalizedNumber, roundDisplaySignificant } from "../formatting.js";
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
    ...(section.headers&&section.rows?.length?[(section.displayHeaders||section.headers).join(" | "),...(section.displayRows||section.rows).map(row=>row.join(" | "))]:[]),
    ...(section.rowLabels?.some(Boolean)?[section.rows.map((row,i)=>section.rowLabels[i]?row[0]+" — "+section.rowLabels[i]:"").filter(Boolean).join("; ")]:[]),
    ...(section.lines||[]),...(section.children||[]).flatMap(child=>["",...reportSectionText(child)])];
}

export function buildDoseTable(fertilizers, { t, units, fertilizerKinds = {} }) {
  return buildAlignedRows(
    [t("common.fertilizer"), t("common.amount"), t("common.unit")],
    fertilizers.map(({ name, grams }) => {
      const kind = fertilizerKinds[name];
      const definition = kind ? { name, liquid: kind === "liquid" } : name;
      return [name, units.formatDoseDisplay(grams, definition), units.doseUnitDefinition(definition).symbol];
    }),
    [1],
  );
}

export function reportNumber(value,locale="en",lower=false) {
  if(!Number.isFinite(value))return "—";
  const magnitude=Math.abs(value);
  const places=magnitude===0||magnitude>=1?2:Math.min(16,Math.max(3,Math.ceil(-Math.log10(magnitude))+2));
  const scale=10**places;
  const displayed=lower&&value>=0?Math.floor(value*scale+1e-10)/scale:value;
  if(displayed!==0&&Math.abs(displayed)<1e-15)
    return formatLocalizedNumber(displayed, locale, {notation:"scientific",maximumSignificantDigits:3});
  return formatLocalizedNumber(displayed, locale, {maximumFractionDigits:places,useGrouping:true});
}

export function practicalMassParts(grams) {
  if (!Number.isFinite(grams)) return ["—", "g"];
  const magnitude=Math.abs(grams);
  const [factor,symbol]=magnitude>=1000?[1000,"kg"]:magnitude>0&&magnitude<.001?[.000001,"µg"]:magnitude>0&&magnitude<1?[.001,"mg"]:[1,"g"];
  return [String(roundDisplaySignificant((grams/factor), 8)),symbol];
}

export function buildAlignedRows(headers, rows, numericColumns = []) {
  const allRows = headers ? [headers, ...rows] : rows;
  const widths = allRows.reduce((current, row) => {
    row.forEach((cell, index) => {
      current[index] = Math.max(current[index] || 0, String(cell).length);
    });
    return current;
  }, []);
  const numeric = new Set(numericColumns);
  return allRows.map((row) => row.map((cell, index) => {
    const value = String(cell);
    return numeric.has(index) ? value.padStart(widths[index]) : value.padEnd(widths[index]);
  }).join("  ").trimEnd());
}

export function alignmentScale(ratios) {
  const max = Math.max(200, ...ratios.map(row => row.percent ?? 0));
  return {
    target: 100 / max,
    fraction: row => Math.max(0, row.percent ?? 0) / max,
    deviation: row => !row.exact || Math.abs(row.percent - 100) > 10,
  };
}
