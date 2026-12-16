import { parseAssayInput } from "../formatting.js";

export const standardSoilKeys = Object.freeze("EC pH OC N_total P K Zn Fe Cu Mn TNV sand silt clay".split(" "));

export function createSoilMeasurements({ q, t, i18n, node, option, invalidate }) {
  const soilRows = new Map();
  const metadataFields = { applicant_name: "soilApplicantName", lab_number: "soilLabNumber", field_id: "soilField", sample_date: "soilSamplingDate", analysis_date: "soilAnalysisDate", target_yield_t_ha: "soilYield", root_depth_cm: "soilRootDepth", atlas_record_id: "soilAtlasField" };
  function methodLabel(method) {
    if (method === "unknown") return t("none");
    if (["water_1_2_5", "loss_on_ignition", "lab_reported_organic_matter"].includes(method)) return t("method_" + method);
    if (method === "lab_reported_atomic_absorption") return t("labAtomic");
    if (method === "lab_reported_flame_photometry") return t("labFlame");
    return t("method_" + method);
  }
  function number(input) {
    const value = parseAssayInput(input.value);
    if (value !== null && !Number.isFinite(value)) throw new Error(t("invalid"));
    return value;
  }
  function makeInput() {
    const input = document.createElement("input");
    input.inputMode = "decimal";
    input.addEventListener("input", invalidate);
    return input;
  }
  function formatSoilMeasurementLabel(label,spec,key) {
    const fa=i18n.getLocale()==="fa";
    const unit=spec.unit==="mg/kg_dry_soil"?t("drySoilUnit"):spec.unit==="mg/L_as_CaCO3"?"mg/L · CaCO₃":spec.unit==="cmolc/kg"?"cmol₍c₎/kg":spec.unit==="g/cm3"?"g/cm³":spec.unit;
    const fullName = fa ? spec.name_fa : spec.name_en;
    const short = {EC:"EC",pH:"pH",OC:"OC",OM:"OM",N_total:"N total",P:"P",K:"K",Fe:"Fe",Zn:"Zn",Cu:"Cu",Mn:"Mn",TNV:"TNV",Ca:"Ca",Mg:"Mg",S:"S",N:"N",B:"B",Mo:"Mo",Na:"Na",Cl:"Cl",CEC:"CEC",SAR:"SAR",ESP:"ESP"}[key];
    const name=node("span",short || fullName);
    if (short) { name.title = fullName; name.setAttribute("aria-label", fullName); }
    const units=node("small",unit);units.className="sl-measure-unit";units.dir="auto";
    const detail=node("small",short && short!==fullName ? fullName : "");
    detail.className="sl-measure-name";
    label.replaceChildren(name,detail,units);
  }
  function drawSoil(soilSchema) {
    const table = q("soilMeasurements").querySelector("tbody");
    table.replaceChildren();
    soilRows.clear();

    const keys = [...new Set([...standardSoilKeys, ...Object.keys(soilSchema.measurements)])];
    for (const key of keys) {
      const spec = soilSchema.measurements[key];
      if (!spec) continue;
      const row = table.insertRow();
      const label = row.insertCell();
      formatSoilMeasurementLabel(label,spec,key);
      const input = makeInput();
      input.setAttribute("aria-label", key);
      input.setAttribute("autocomplete","off");
      const valueCell=row.insertCell();valueCell.dataset.slValueLabel=t("value");valueCell.append(input);
      const method = document.createElement("select");
      method.setAttribute("aria-label", key + " " + t("method"));
      method.append(...spec.methods.map((item) => option(methodLabel(item), item)));
      method.addEventListener("change", () => invalidate());
      const methodCell=row.insertCell();methodCell.dataset.slMethodLabel=t("method");methodCell.append(method);
      soilRows.set(key, { input, method, spec, label });
    }
  }
  function soilPayload() {
    const measurements = {};
    for (const [key, { input, method, spec }] of soilRows) {
      const value = number(input);
      if (value !== null) measurements[key] = { value, method: method.value, unit: spec.unit };
    }
    const data = { measurements };
    for (const [key, id] of [["profile", "soilReference"], ["crop", "soilCrop"], ["stage", "soilStage"]]) {
      if (q(id).value.trim()) data[key] = q(id).value.trim();
    }
    if (data.profile === "iran_lab_general") data.lab_reference_profile = "royan_report_examples";
    const depth = [number(q("soilDepthStart")), number(q("soilDepthEnd"))];
    if (depth.some((value) => value !== null)) {
      if (depth.some((value) => value === null)) throw new Error(t("invalid"));
      data.sample_depth_cm = depth;
    }
    const metadata = {};
    for (const [key, id] of Object.entries(metadataFields)) {
      const value = q(id).value.trim();
      if (value) metadata[key] = ["target_yield_t_ha", "root_depth_cm"].includes(key) ? String(number(q(id))) : value;
    }
    if (Object.keys(metadata).length) data.sample_metadata = metadata;
    return { data };
  }
  return { soilRows, metadataFields, methodLabel, formatSoilMeasurementLabel, drawSoil, soilPayload };
}

export function soilMeasurementGroup(key){
 if(["pH","EC","OM","OC","TNV","SP","gypsum","CEC","BS"].includes(key))return "basic";
 if(["N","N_total","NO3_N","NH4_N","P","K","Ca","Mg","S","Fe","Mn","Zn","Cu","B","Mo"].includes(key))return "nutrients";
 if(["sand","silt","clay","bulk_density","penetration_resistance","infiltration_rate","aggregate_stability"].includes(key))return "physical";
 if(key.endsWith("_exchangeable")||key.endsWith("_extract")||["Na","Cl","SAR","ESP","RSC","hardness"].includes(key))return "salts";
 return "special";
}
