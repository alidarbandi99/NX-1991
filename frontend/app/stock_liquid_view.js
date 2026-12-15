import { installCompactAcidFields } from "./acid_compact_editor.js";
import { numericDraft } from "./formatting.js";
import { chemistryFields } from "./stock_explicit_chemistry_view.js";

const liquidTemperatureWords = {
  en: ["Solubility assessment method","25 °C calculation reference","Actual temperature range","The model screens at 25 °C, not a measured irrigation or root-zone temperature. Temperature changes may affect solubility and precipitation.","Enter measured temperatures and the expected minimum and maximum to check the available reference range. This is not proof that a mixture cannot precipitate.","Inlet irrigation water (before fertilizer)","Final nutrient solution (after mixing)","Measured temperature (°C)","Expected minimum (°C)","Expected maximum (°C)","Optional: enter measured temperatures only. Leave unknown values blank."],
  fa: ["روش بررسی حلالیت کودها","دمای مرجع ۲۵ درجه سانتی‌گراد","بررسی حلالیت در بازه دمای واقعی","محاسبه حلالیت بر مبنای ۲۵ درجه انجام می‌شود؛ این عدد دمای اندازه‌گیری‌شده یا دمای مطلوب آبیاری نیست. تغییر دما می‌تواند بر حلالیت و رسوب اثر بگذارد.","دمای اندازه‌گیری‌شده و کمینه و بیشینه مورد انتظار را وارد کنید تا بازه موجود در منابع بررسی شود. این بررسی تضمین نبود رسوب در مخلوط نیست.","آب ورودی آبیاری (قبل از افزودن کود)","محلول غذایی نهایی (پس از اختلاط)","دمای اندازه‌گیری‌شده (درجه سانتی‌گراد)","کمترین دمای مورد انتظار (درجه سانتی‌گراد)","بیشترین دمای مورد انتظار (درجه سانتی‌گراد)","اختیاری: فقط دمای اندازه‌گیری‌شده را ثبت کنید. اگر نمی‌دانید، خالی بگذارید."],
  de: ["Methode zur Löslichkeitsprüfung","25 °C Rechenreferenz","Tatsächlicher Temperaturbereich","Die Prüfung erfolgt bei 25 °C, nicht bei einer gemessenen Bewässerungs- oder Wurzeltemperatur. Temperaturänderungen können Löslichkeit und Ausfällung beeinflussen.","Messwert und erwartetes Minimum und Maximum eingeben, um den verfügbaren Referenzbereich zu prüfen. Keine Garantie gegen Ausfällungen.","Bewässerungswasser vor Düngergabe","Nährlösung nach dem Mischen","Gemessene Temperatur (°C)","Erwartetes Minimum (°C)","Erwartetes Maximum (°C)","Optional: Nur gemessene Temperaturen eintragen. Unbekannte Werte leer lassen."],
  es: ["Método de evaluación de solubilidad","Referencia de cálculo de 25 °C","Intervalo real de temperaturas","La evaluación usa 25 °C, no una temperatura medida de riego o de raíces. Los cambios de temperatura pueden afectar a la solubilidad y la precipitación.","Introduzca la temperatura medida y los límites previstos para comprobar el intervalo de referencia disponible. No garantiza ausencia de precipitación.","Agua de riego antes del fertilizante","Solución nutritiva después de mezclar","Temperatura medida (°C)","Mínima prevista (°C)","Máxima prevista (°C)","Opcional: introduzca solo temperaturas medidas. Deje en blanco los valores desconocidos."],
  nl: ["Methode voor oplosbaarheidscontrole","Rekenreferentie van 25 °C","Werkelijk temperatuurbereik","De controle gebruikt 25 °C, niet een gemeten irrigatie- of worteltemperatuur. Temperatuurveranderingen kunnen oplosbaarheid en neerslag beïnvloeden.","Vul de gemeten temperatuur en het verwachte minimum en maximum in om het beschikbare referentiebereik te toetsen. Geen garantie tegen neerslag.","Irrigatiewater vóór toevoeging van meststof","Voedingsoplossing na mengen","Gemeten temperatuur (°C)","Verwacht minimum (°C)","Verwacht maximum (°C)","Optioneel: vul alleen gemeten temperaturen in. Laat onbekende waarden leeg."],
  zh: ["溶解度评估方法","25 °C 计算参考温度","实际温度范围","以25 °C为计算参考，并非实测灌溉水温或根区温度。温度变化可能影响溶解度和沉淀。","输入实测温度及预计最低和最高温度，以核查可用参考范围。不能保证混合液无沉淀。","施肥前的灌溉进水","混合后的最终营养液","实测温度（°C）","预计最低温度（°C）","预计最高温度（°C）","可选：仅填写实测温度，未知值留空。"],
};

export function renderLiquidControls({ variableTemperature, liquidTemperatureFields, farmerInline = false, inletOnly = false, i18n, t, textElement, settings, changed, renderSettings, chemistryToggle, chemistryEnabled, chemistryToggleLabel, temperatureControls, temperatureEvidenceControls, allocationControl }) {
  const locale=i18n.getLocale();
  const w=liquidTemperatureWords[locale]||liquidTemperatureWords.en;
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
    advanced.append(textElement("legend", t(labelKey)));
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
    advanced.append(allocationControl(t(labelKey), settings[scope]?.chemistry_evidence, (choice) => {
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
  const titles={fa:"تنظیمات تکمیلی دما",en:"Additional temperature settings",de:"Weitere Temperatureinstellungen",es:"Ajustes adicionales de temperatura",nl:"Aanvullende temperatuurinstellingen",zh:"其他温度设置"};
  const main=container.querySelector('[data-liquid-scope="carrier_temperature"][data-liquid-field="temperature_c"]')?.closest("label");
  if (!main) return;
  main.classList.add("nutrition-temperature-primary");
  if (inletOnly) {
    // Only the optional actual inlet measurement belongs to the sample form.
    container.replaceChildren(main, textElement("p", liquidTemperatureWords[locale]?.[10] || liquidTemperatureWords.en[10], "hint"));
    return;
  }
  const children=[...container.children];
  const details=document.createElement("details");
  details.className="nutrition-temperature-more";
  details.append(textElement("summary", titles[locale] || titles.en));
  container.append(main,details);
  for (const child of children) details.append(child);
}
