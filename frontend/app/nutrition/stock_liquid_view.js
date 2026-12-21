import { labelsFor } from "../../i18n/runtime.js";
import { installCompactAcidFields } from "./acid_compact_editor.js";
import { numericDraft, parseAssayInput } from "../formatting.js";
import { chemistryFields } from "./stock_chemistry_model.js";


export function renderLiquidControls({ variableTemperature, liquidTemperatureFields, farmerInline = false, inletOnly = false, i18n, t, textElement, settings, changed, renderSettings, chemistryToggle, chemistryEnabled, chemistryToggleLabel, temperatureControls, temperatureEvidenceControls, allocationControl }) {
  const locale=i18n.getLocale();
  const w=labelsFor(locale).liquidTemperatureWords;
  const policyLabel = textElement("label", w[0]);
  const policy = document.createElement("select");
  policy.add(new window.Option(w[1], "fixed_25"));
  policy.add(new window.Option(w[2], "research_range"));
  policy.dataset.acidEditorKey = "temperature_policy";
  policy.dataset.compactTitle = w[0];
  policy.value = variableTemperature ? "research_range" : "fixed_25";
  policy.dataset.stockTemperaturePolicy = "";
  policy.addEventListener("change", () => {
    settings.temperature_policy = policy.value;
    changed();
    renderSettings();
  });
  policyLabel.append(policy);
  chemistryToggle.checked = chemistryEnabled;
  chemistryToggleLabel.replaceChildren(chemistryToggle, document.createTextNode(" " + t("stock.chemistryEnabled")));
  temperatureControls.replaceChildren(policyLabel);
  temperatureEvidenceControls.replaceChildren(chemistryToggleLabel);
  temperatureControls.append(textElement("p", variableTemperature ? w[4] : w[3], "hint"));
  temperatureControls.append(textElement("p", w[10], "hint"));
  for (const [scope, labelKey] of [["carrier_temperature", "stock.carrierTemperature"], ["final_temperature", "stock.finalTemperature"]]) {
    const fields = scope === "carrier_temperature" ? chemistryFields.filter(([key]) => key !== "measured_ph") : chemistryFields;
    const section = document.createElement("fieldset");
    section.className = "stock-liquid-fields";
    section.append(textElement("legend", scope === "carrier_temperature" ? w[5] : w[6]));
    const advanced = document.createElement("fieldset");
    advanced.className = "stock-liquid-fields";
    const labelTitle = t(labelKey);
    advanced.append(textElement("legend", labelTitle));
    for (const [key, translation] of [...liquidTemperatureFields, ...fields]) {
      const label = textElement("label", t(translation));
      const input = document.createElement("input");
      input.type = "text";
      input.className = "input-field";
      input.inputMode = "decimal";
      input.dataset.liquidScope = scope;
      input.dataset.liquidField = key;
      const isChemistry = fields.some(([name]) => name === key);
      if (!isChemistry) {
        const title = w[key === "temperature_min_c" ? 8 : key === "temperature_max_c" ? 9 : 7];
        label.textContent = title;
        input.dataset.acidEditorKey = key;
        input.dataset.compactTitle = title;
      }
      input.value = (isChemistry ? settings[scope]?.chemistry_evidence?.[key] : settings[scope]?.[key]) ?? "";
      input.placeholder = "";
      input.addEventListener("input", () => {
        const value = numericDraft(input.value);
        const existing = settings[scope] || {};
        settings[scope] = isChemistry
          ? { ...existing, chemistry_evidence: { ...existing.chemistry_evidence, [key]: value } }
          : { ...existing, [key]: value };
        if (farmerInline && scope === "carrier_temperature" && key === "temperature_c" && settings.irrigation_acid) {
          // The measured inlet temperature is the shared source for irrigation acid.
          if (Number.isFinite(value)) {
            settings.irrigation_acid.water_temperature_c = value;
            settings.irrigation_acid.water_temperature_source = "measured";
          } else if (value == null || value === "") {
            delete settings.irrigation_acid.water_temperature_c;
            delete settings.irrigation_acid.water_temperature_source;
          }
        }
        changed();
      });
      label.append(input);
      (isChemistry ? advanced : section).append(label);
    }
    advanced.append(allocationControl(labelTitle, settings[scope]?.chemistry_evidence, (choice) => {
      const existing = settings[scope] || {};
      settings[scope] = { ...existing, chemistry_evidence: { ...existing.chemistry_evidence, ...choice } };
    }));
    temperatureControls.append(section);
    temperatureEvidenceControls.append(advanced);
  }
  if (farmerInline) simplifyFarmerTemperature(temperatureControls, locale, textElement, inletOnly);
  else installCompactAcidFields(temperatureControls,{locale});
}

function simplifyFarmerTemperature(container, locale, textElement, inletOnly) {
  const main=container.querySelector('[data-liquid-scope="carrier_temperature"][data-liquid-field="temperature_c"]')?.closest("label");
  if (!main) return;
  main.classList.add("nutrition-temperature-primary");
  if (inletOnly) {
    // Only the optional actual inlet measurement belongs to the sample form.
    const input=main.querySelector("input");
    const controls=document.createElement("span");controls.className="nutrition-temperature-stepper";
    const step=delta=>{
      const value=parseAssayInput(input.value);
      if(!Number.isFinite(value))return;
      input.value=String(Number((value+delta).toFixed(2)));
      input.dispatchEvent(new Event("input",{bubbles:true}));
    };
    const minus=textElement("button","−"),plus=textElement("button","+");
    for(const button of [minus,plus])button.type="button";
    minus.setAttribute("aria-label","− 1 °C");plus.setAttribute("aria-label","+ 1 °C");
    const sync=()=>{minus.disabled=plus.disabled=!Number.isFinite(parseAssayInput(input.value));};
    minus.addEventListener("click",()=>step(-1));plus.addEventListener("click",()=>step(1));
    input.addEventListener("input",sync);sync();
    controls.append(minus,input,plus);main.append(controls);
    container.classList.add("nutrition-compact-water-temperature");
    container.replaceChildren(main, textElement("p", labelsFor(locale).liquidTemperatureWords[10], "hint"));
    return;
  }
  const children=[...container.children];
  const details=document.createElement("details");
  details.className="nutrition-temperature-more";
  details.append(textElement("summary", labelsFor(locale).temperatureTitles));
  container.append(main,details);
  for (const child of children) details.append(child);
}
