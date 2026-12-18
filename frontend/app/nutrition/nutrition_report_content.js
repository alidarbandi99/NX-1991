// Domain projections only. The output service owns rendering and pagination.
import { reportDose, reportSectionText } from "./nutrition_report_format.js";
import { materialLabel, compactFertilizerLabel } from "./fertilizer_identity.js";

export function reportMaterial(name,catalogue,locale="en") {
  const item=catalogue?.find(row=>row.name===name);
  if(!item)return name;
  const identity=item.chemical_catalogue_identity;
  const chemical=compactFertilizerLabel(item,locale);
  const family=materialLabel(item.material_family,locale);
  const label=chemical===name&&family?family:chemical;
  const declared=identity?.catalogue_name;
  // Only actual bank labels; never invent a local commercial equivalent.
  return [...new Set([label,declared,name].filter(Boolean))].join("\n");
}
export function reportDoseRows(items,catalogue,locale="en") {
  return items.filter(item=>Number.isFinite(item.amount)&&item.amount>0).map(item=>({
    values:[reportMaterial(item.name,catalogue,locale),reportDose(item.unit==="g"?item.amount/1000:item.amount,item.unit==="g"?"kg":item.unit,locale)],
    meta:{name:item.name,amount:item.amount,unit:item.unit},
  }));
}

// Use the report's own cells. Splitting the clipboard version on pipes loses
// multiline commercial labels and may detach a dose from its material.
export function nutritionBlocks(model) {
  const blocks=[{heading:model.title},model.statusTitle,...model.notices,model.context];
  function append(section){
    blocks.push({heading:section.title},...(section.leadLines||[]));
    if(section.ratios)blocks.push({ratios:section.ratios});
    else if(section.rows?.length)blocks.push({cells:section.headers,header:true,scope:section.title},...section.rows.map(cells=>({cells,scope:section.title})));
    blocks.push(...(section.lines||[]));
    for(const child of section.children||[])append(child);
  }
  for(const section of model.sections)append(section);
  return blocks.filter(x=>x!=null);
}
