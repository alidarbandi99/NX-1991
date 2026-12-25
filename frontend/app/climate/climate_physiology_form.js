// Private climate form. Scientific bounds and units are enforced by its API.
import { parseAssayInput } from "../formatting.js";

const leafNumeric = [
  "air_pressure_kpa","oxygen_mmol_mol","effective_quantum_yield","electron_transport_curvature",
  "medlyn_g0","medlyn_g1","boundary_conductance_water_mol_m2_s","boundary_conductance_co2_mol_m2_s",
  "root_water_potential_mpa","hydraulic_conductance_mmol_m2_s_mpa","stomatal_psi50_mpa",
  "stomatal_psi_slope_per_mpa","air_density_kg_m3","heat_transfer_resistance_s_m",
  "absorbed_shortwave_w_m2","incident_longwave_w_m2","leaf_emissivity","energy_storage_w_m2",
  "leaf_solver_min_c","leaf_solver_max_c"
];
const groups = {
  leaf: [
    ["leaf_coupling_inputs.photosynthetic_pathway","choice",["C3"]],
    ["leaf_coupling_inputs.parameter_reference","text"],
    ...leafNumeric.map(key=>["leaf_coupling_inputs."+key,"number"]),
    ["leaf_coupling_inputs.energy_area_basis","choice",["one_sided_leaf"]],
    ["leaf_coupling_inputs.temperature_parameter_bank","object"]
  ],
  canopy: [
    ...["incident_ppfd","extinction_coefficient"].map(key=>["canopy_light_inputs."+key,"number"]),
    ...["extinction_reference","photosynthesis_reference"].map(key=>["canopy_light_inputs."+key,"text"]),
    ...["amax","alpha","theta","rd"].map(key=>["canopy_light_inputs.photosynthesis_parameters."+key,"number"]),
    ["canopy_carbon_inputs.history_scope","choice",["complete_local_day"]],
    ["canopy_carbon_inputs.history_local_date","text"],
    ["canopy_carbon_inputs.history_reference","text"],
    ["canopy_carbon_inputs.day_length_seconds","number"],
    ["canopy_carbon_inputs.maximum_gap_seconds","number"],
    ["canopy_carbon_inputs.daily_light_history","array"],
    ["canopy_carbon_inputs.demand_reference","text"],
    ["canopy_carbon_inputs.additional_cost_excludes_leaf_respiration","boolean"],
    ...["fruit_dry_growth_g_per_fruit_day","fruit_carbon_fraction","vegetative_dry_growth_g_per_plant_day","vegetative_carbon_fraction","additional_carbon_cost_g_m2_day"].map(key=>["canopy_carbon_inputs."+key,"number"])
  ],
  calibration: [
    ["cultivar","text"],["growth_stage","text"],
    ["crop_calibration.crop","text"],["crop_calibration.cultivar","text"],["crop_calibration.growth_stage","text"],
    ["crop_calibration.temperature_valid_min_c","number"],["crop_calibration.temperature_valid_max_c","number"],
    ["crop_calibration.parameters","object"],["field_calibration_campaigns","array"],["leaf_field_validation","object"]
  ],
  projection: [["coupled_future_forcing","array"],["advanced_model_inputs","object"]],
  uncertainty: [
    ...["air_temp_c","rh_percent","leaf_temp_c"].map(key=>["sensor_error_bounds."+key,"number"]),
    ...["air_pressure_kpa","stomatal_water_conductance_mol_m2_s","boundary_water_conductance_mol_m2_s",
      "hydraulic_conductance_mmol_m2_s_mpa","root_water_potential_mpa","leaf_water_potential_mpa",
      "net_assimilation_umol_m2_s","co2_ppm","ppfd_umol_m2_s"].map(key=>["physiology_error_bounds."+key,"number"])
  ]
};
const persian = {
  cultivar:"رقم محصول",growth_stage:"مرحله رشد",crop:"محصول",temperature_valid_min_c:"حد پایین اعتبار دمایی (°C)",
  temperature_valid_max_c:"حد بالای اعتبار دمایی (°C)",parameters:"پارامترهای مستند (JSON)",
  field_calibration_campaigns:"داده‌های برازش و اعتبارسنجی مستقل (JSON)",leaf_field_validation:"اعتبارسنجی مستقل حلگر برگ (JSON)",
  photosynthetic_pathway:"مسیر فتوسنتزی",parameter_reference:"مرجع پارامترها",air_pressure_kpa:"فشار هوا (kPa)",
  oxygen_mmol_mol:"اکسیژن (mmol/mol)",effective_quantum_yield:"بازده کوانتومی مؤثر",electron_transport_curvature:"انحنای انتقال الکترون",
  medlyn_g0:"هدایت پایه روزنه (mol/m²/s)",medlyn_g1:"پارامتر Medlyn g1",
  boundary_conductance_water_mol_m2_s:"هدایت لایه مرزی آب (mol/m²/s)",boundary_conductance_co2_mol_m2_s:"هدایت لایه مرزی CO₂ (mol/m²/s)",
  root_water_potential_mpa:"پتانسیل آب ریشه (MPa)",hydraulic_conductance_mmol_m2_s_mpa:"هدایت هیدرولیکی برگ (mmol/m²/s/MPa)",
  stomatal_psi50_mpa:"پتانسیل نیمه پاسخ روزنه (MPa)",stomatal_psi_slope_per_mpa:"شیب پاسخ روزنه به پتانسیل آب",
  air_density_kg_m3:"چگالی هوا (kg/m³)",heat_transfer_resistance_s_m:"مقاومت انتقال گرما (s/m)",absorbed_shortwave_w_m2:"جذب تابش کوتاه‌موج (W/m²)",
  incident_longwave_w_m2:"تابش بلندموج ورودی (W/m²)",leaf_emissivity:"گسیلندگی برگ",energy_storage_w_m2:"ذخیره انرژی (W/m²)",
  leaf_solver_min_c:"حد پایین حل دمای برگ (°C)",leaf_solver_max_c:"حد بالای حل دمای برگ (°C)",energy_area_basis:"مبنای سطح انرژی",
  temperature_parameter_bank:"بانک پارامترهای وابسته به دما (JSON)",incident_ppfd:"نور تابشی تاج (µmol/m²/s)",extinction_coefficient:"ضریب تضعیف نور",
  extinction_reference:"مرجع ضریب تضعیف",photosynthesis_reference:"مرجع فتوسنتز",amax:"ظرفیت جذب کربن",alpha:"آلفا",theta:"تتا",rd:"تنفس تاریکی",
  history_scope:"دامنه تاریخچه",history_local_date:"تاریخ محلی تاریخچه (میلادی YYYY-MM-DD)",history_reference:"مرجع تاریخچه",
  day_length_seconds:"طول شبانه‌روز (s)",maximum_gap_seconds:"حداکثر فاصله داده (s)",daily_light_history:"تاریخچه نور روزانه (JSON)",
  demand_reference:"مرجع تقاضای کربن",additional_cost_excludes_leaf_respiration:"هزینه اضافی بدون تنفس برگ",
  fruit_dry_growth_g_per_fruit_day:"رشد خشک هر میوه (g/day)",fruit_carbon_fraction:"سهم جرمی کربن میوه",
  vegetative_dry_growth_g_per_plant_day:"رشد خشک رویشی بوته (g/day)",vegetative_carbon_fraction:"سهم جرمی کربن رویشی",
  additional_carbon_cost_g_m2_day:"هزینه اضافی کربن (g/m²/day)",coupled_future_forcing:"شرایط آینده (JSON)",advanced_model_inputs:"ورودی سایر مدل‌های علمی (JSON)",
  air_temp_c:"خطای مطلق دمای هوا (°C)",rh_percent:"خطای مطلق رطوبت نسبی (٪)",leaf_temp_c:"خطای مطلق دمای برگ (°C)",
  stomatal_water_conductance_mol_m2_s:"هدایت آب روزنه (mol/m²/s)",boundary_water_conductance_mol_m2_s:"هدایت آب لایه مرزی (mol/m²/s)",
  leaf_water_potential_mpa:"پتانسیل آب برگ (MPa)",net_assimilation_umol_m2_s:"جذب خالص کربن (µmol/m²/s)",co2_ppm:"CO₂ (ppm)",ppfd_umol_m2_s:"PPFD (µmol/m²/s)"
};
function assign(data,path,value) {
  const keys=path.split(".");
  let node=data;
  for(const key of keys.slice(0,-1))node=node[key]??=( {});
  node[keys.at(-1)]=value;
}
export function collectPhysiology(controls) {
  const output={};
  for(const entries of Object.values(groups))for(const [path,type] of entries){
    const value=controls[path]?.value?.trim();
    if(!value)continue;
    let parsed=value;
    if(type==="number"){
      parsed=parseAssayInput(value);
      if(!Number.isFinite(parsed))throw Error(path);
    }else if(type==="object"||type==="array"){
      parsed=JSON.parse(value);
      if(type==="array"?!Array.isArray(parsed):(!parsed||typeof parsed!=="object"||Array.isArray(parsed)))throw Error(path);
    }else if(type==="boolean")parsed=value==="true";
    assign(output,path,parsed);
  }
  return output;
}
export function mountPhysiologyForm({element,i18n,onChange,root}) {
  const controls={},panels=[];
  for(const [group,entries] of Object.entries(groups)){
    const section=element("section");section.className="climate-card cs-group cl134-fold";
    const button=element("button");button.type="button";button.className="cl134-toggle";
    button.setAttribute("aria-expanded","false");
    button.onclick=()=>button.setAttribute("aria-expanded",String(section.classList.toggle("cl134-open")));
    const localize=()=>button.textContent=i18n.t("climate.physiology."+group);
    localize();i18n.onLocaleChange(localize);
    const grid=element("div");grid.className="climate-grid cs-grid";
    section.append(button,grid);
    for(const [path,type,choices] of entries){
      const key=path.split(".").at(-1);
      const label=element("label"),title=element("span");
      const labelText=()=>{title.textContent=i18n.getLocale()==="fa"?(persian[key]??key):key.replaceAll("_"," ");};
      labelText();i18n.onLocaleChange(labelText);
      let input;
      if(type==="choice"||type==="boolean"){
        input=element("select");
        input.append(new Option("—",""));
        for(const v of choices||["true","false"])input.append(new Option(v,v));
      }else if(type==="object"||type==="array"){
        input=element("textarea");input.placeholder=type==="array"?"[]":"{}"; label.className="cs-wide";
      }else{
        input=element("input");input.type="text";
        if(type==="number")input.inputMode="decimal";
      }
      input.id="climate-physiology-"+path.replaceAll(".","-");
      // Stable scientific identifiers are shown verbatim; group headings are translated.
      input.title=path;
      label.append(title,input);grid.append(label);controls[path]=input;
      input.addEventListener("input",onChange);
      if(input.tagName==="SELECT")input.addEventListener("change",onChange);
    }
    root.append(section);panels.push(section);
  }
  return {controls,panels,collect:()=>collectPhysiology(controls)};
}
