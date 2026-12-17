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
    values:[reportMaterial(item.name,catalogue,locale),reportDose(item.amount,item.unit,locale)],
    meta:{name:item.name,amount:item.amount,unit:item.unit},
  }));
}

// Use the report's own cells. Splitting the clipboard version on pipes loses
// multiline commercial labels and may detach a dose from its material.
export function nutritionBlocks(model) {
  const [prep,...rest]=model.sections;
  const blocks=[{heading:model.title},model.statusTitle,...model.notices,model.context,
    ...reportSectionText({...prep,children:[]})];
  for(const scope of prep.children) {
    blocks.push({heading:scope.title},...(scope.leadLines||[]));
    if(scope.rows?.length)blocks.push({cells:scope.headers,header:true,scope:scope.title},
      ...scope.rows.map(cells=>({cells,scope:scope.title})));
    blocks.push(...(scope.lines||[]));
    for(const child of scope.children||[])blocks.push(...reportSectionText(child));
  }
  for(const section of rest)blocks.push({heading:section.title},...reportSectionText(section).slice(1));
  return blocks.filter(x=>x!=null);
}
