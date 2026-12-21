import { parseAssayInput } from "../formatting.js";
import { waterDocumentWords } from "./display_labels.js";

// Reset values and units explicitly, including dynamically hydrated controls.
export function resetWaterMeasurements(fields) {
  for(const {input,unitSelect} of fields.values()){
    input.value="";
    if(unitSelect)unitSelect.selectedIndex=0;
  }
}
export function createWaterLabMeasurements({ q, t, tr, i18n, fields, node }) {
  let measurementGroup = "standard";
  const standardKeys = new Set(["ECw","pH","Ca","Mg","Na","K","HCO3","Cl","SO4","CO3"]);
  function refreshMeasurementGroups(group = measurementGroup) {
    measurementGroup = group;
    const groupButtons = q("MeasurementGroups");
    const headings = Array.from(q("Measurements").querySelectorAll("[data-water-group]"));
    const choices = [["standard", waterDocumentWords(i18n.getLocale()).standard], [null, i18n.t("common.all")], ...headings.map(heading => [heading.dataset.waterGroup, tr(heading.dataset.waterGroup)])];
    groupButtons.replaceChildren(...choices.map(([key, label]) => {
      const button = node("button", label);
      button.type = "button"; button.dataset.waterMeasurementGroup=key??"all";
      button.setAttribute("aria-pressed", String(key === measurementGroup));
      button.addEventListener("click", () => {
        measurementGroup = key;
        applyMeasurementGroup();
        Array.from(groupButtons.children).forEach((control, index) =>
          control.setAttribute("aria-pressed", String(choices[index][0] === key)));
      });
      return button;
    }));
    applyMeasurementGroup();
  }

  function applyMeasurementGroup(){
    for(const row of q("Measurements").tBodies[0].rows){
      const key=row.dataset.measurementKey;
      const hidden=measurementGroup==="standard" ? !standardKeys.has(key) : measurementGroup!==null && row.dataset.wlMeasurementGroup!==measurementGroup;
      row.toggleAttribute("data-wl-filtered",hidden);
    }
  }

  function drawMeasurements(schema) {
      const tbody = q("Measurements").tBodies[0];
      tbody.replaceChildren();
      fields.clear();
      const groups={basic:["ECw","pH","TDS","temperature","turbidity","suspended_solids"],cation:["Ca","Mg","Na","K"],anion:["Cl","SO4","S","NO3","NO3_N","NH4","NH4_N","PO4","P"],hardness:["HCO3","CO3","CaCO3","KH","hardness","SAR"],micro:["B","Fe","Mn","Cu","Zn","Mo","SiO2"]};
      const used=new Set(Object.values(groups).flat());groups.other=Object.keys(schema.measurements).filter(k=>!used.has(k));
      for(const [group,keys] of Object.entries(groups)) {
        const heading=tbody.insertRow();heading.className="water-lab-group";heading.dataset.wlMeasurementGroup=group;
        const th=node("th");th.colSpan=3;th.dataset.waterGroup=group;heading.append(th);
        th.textContent=tr(group);
      for (const key of keys) {
        const unit=schema.measurements[key];if(!unit)continue;
        const row = tbody.insertRow();
        row.dataset.wlMeasurementGroup = group;
        row.dataset.measurementKey = key;
        const label = node("label");
        const input = node("input");
        input.id = "waterLabMeasure-" + key;
        input.maxLength = 48;
        input.setAttribute("inputmode","text");input.dir="ltr";
        input.setAttribute("autocomplete","off");
        label.htmlFor = input.id;
        row.insertCell().append(label);
        row.insertCell().append(input);
        const unitCell = row.insertCell();
        let unitSelect;
        if(schema.equivalent_keys?.includes(key)){
          unitSelect=node("select");unitSelect.id="waterLabUnit-"+key;
          unitSelect.setAttribute("aria-label",key+" "+t("unit"));
          unitSelect.append(new window.Option(unit,unit),new window.Option("meq/L","meq/L"));
          unitCell.append(unitSelect);
        }else unitCell.textContent=unit;
        fields.set(key, { input, label, unitSelect });
      }}
  }
  function readMeasurements() {
    const measurements = {}, units = {};
    for (const [key, { input, unitSelect }] of fields) {
      const raw = input.value.trim();
      if (!raw) continue;
      const limit = raw.startsWith("<");
      const value = parseAssayInput(limit ? raw.slice(1) : raw);
      measurements[key] = Number.isFinite(value) ? limit ? "<" + value : value : raw;
      if(unitSelect)units[key]=unitSelect.value;
    }
    return { measurements, units, use: q("Use").value };
  }
  return { drawMeasurements, readMeasurements, refreshMeasurementGroups };
}

