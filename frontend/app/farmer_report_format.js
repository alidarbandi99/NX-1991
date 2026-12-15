// Presentation only: canonical engine values and units are never rounded or mutated.
import { practicalMassParts } from "./formatting.js";
import { compactFertilizerLabel } from "./fertilizer_identity.js";
const faUnits={kg:"کیلوگرم",g:"گرم",mg:"میلی‌گرم","µg":"میکروگرم",mL:"میلی‌لیتر",L:"لیتر","m³":"مترمکعب","mg/L":"میلی‌گرم بر لیتر"};
export const reportUnit=(unit,locale)=>locale==="fa"?(faUnits[unit]||unit):unit;
export function reportNumber(value,locale="en",lower=false) {
  if(!Number.isFinite(value))return "—";
  const magnitude=Math.abs(value);
  const places=magnitude===0||magnitude>=1?2:Math.min(16,Math.max(3,Math.ceil(-Math.log10(magnitude))+2));
  const scale=10**places;
  const displayed=lower&&value>=0?Math.floor(value*scale+1e-10)/scale:value;
  if(displayed!==0&&Math.abs(displayed)<1e-15)
    return new Intl.NumberFormat(locale,{notation:"scientific",maximumSignificantDigits:3}).format(displayed);
  return new Intl.NumberFormat(locale,{maximumFractionDigits:places,useGrouping:true}).format(displayed);
}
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
export function reportMaterial(name,catalogue,locale="en") {
  const item=catalogue?.find(row=>row.name===name);
  if(!item)return name;
  const identity=item.chemical_catalogue_identity;
  const chemical=compactFertilizerLabel(item,locale);
  const family=locale==="fa"?item.material_family?.label_fa:item.material_family?.label;
  const label=chemical===name&&family?family:chemical;
  const declared=identity?.catalogue_name;
  // Only actual bank labels; never invent a local commercial equivalent.
  return [...new Set([label,declared,name].filter(Boolean))].join("\n");
}
export function reportDoseRows(items,catalogue,locale="en") {
  return items.filter(item=>Number.isFinite(item.amount)&&item.amount>0).map(item=>({
    values:[reportMaterial(item.name,catalogue,locale),reportDose(item.amount,item.unit,locale)],
    meta:{name:item.name,amount:item.amount,unit:item.unit},
  }));
}
export function reportSectionText(section) {
  return [section.title,...(section.leadLines||[]),
    ...(section.headers&&section.rows?.length?[section.headers.join(" | "),...section.rows.map(row=>row.join(" | "))]:[]),
    ...(section.rowLabels?.some(Boolean)?[section.rows.map((row,i)=>section.rowLabels[i]?row[0]+" — "+section.rowLabels[i]:"").filter(Boolean).join("; ")]:[]),
    ...(section.lines||[]),...(section.children||[]).flatMap(child=>["",...reportSectionText(child)])];
}
