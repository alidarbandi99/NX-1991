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
  const blocks=[{heading:model.title}];
  if(model.header?.length)blocks.push({meta:model.header});
  else if(model.context)blocks.push(model.context);
  const clean=lines=>[...new Set((lines||[]).filter(line=>line&&line!==model.reviewNote))];
  // Preserve every distinct actual concern; show one concise review instruction.
  blocks.push(...clean(model.notices));
  if(model.reviewNote)blocks.push(model.reviewNote);
  if(model.expertNote)blocks.push(model.expertNote);
  const sections=model.sections||[];
  const direct=sections.find(s=>s.key==="preparation")?.children?.find(s=>s.key==="directDose");
  const totals=sections.find(s=>s.key==="doses");
  const comparable=items=>JSON.stringify((items||[]).map(x=>[x.name,x.amount,x.unit]).sort((a,b)=>a[0].localeCompare(b[0])));
  const repeated=direct?.rowMeta?.length&&totals?.rowMeta?.length&&comparable(direct.rowMeta)===comparable(totals.rowMeta);
  function append(section){
    blocks.push({heading:section.title},...clean(section.leadLines));
    if(section.ratios)blocks.push({ratios:section.ratios});
    else if(section.rows?.length)blocks.push({cells:section.displayHeaders||section.headers,header:true,scope:section.title},...(section.displayRows||section.rows).map(cells=>({cells,scope:section.title})));
    blocks.push(...clean(section.lines));
    for(const child of section.children||[])append(child);
  }
  for(const section of sections)if(!(repeated&&section.key==="doses"))append(section);
  return blocks.filter(x=>x!=null);
}

