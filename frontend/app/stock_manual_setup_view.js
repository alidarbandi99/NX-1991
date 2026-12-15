import { labelsFor } from "../i18n/runtime.js";
// View adapters only: all inputs edit the single existing StockSettings object.
import { numericDraft } from "./formatting.js";
import { chemistryFields } from "./stock_explicit_chemistry_view.js";
import { renderStockRoleAndInventory } from "./stock_inventory_view.js";

export function renderManualAssignments({ manualPreparation, settings, i18n, textElement }) {
  if (!manualPreparation) return;
  const { host } = manualPreparation;
  host.replaceChildren();
  host.hidden = settings.mode === "direct";
  if (!host.hidden) host.append(textElement("p", labelsFor(i18n.getLocale()).automaticAssignmentNotice, "hint nutrition-auto-assignment"));
}

// Existing specialist data must remain visible and editable; do not silently
// discard measurements, inventory or non-default roles from a restored draft.
function hasSpecialistTankData(tank) {
    return Boolean(tank.prepared || (tank.role && tank.role !== "fertilizer")
      || ["temperature_c", "temperature_min_c", "temperature_max_c", "preparation_water_mass_kg", "preparation_water_liters"].some(key => tank[key] != null)
      || Object.values(tank.chemistry_evidence || {}).some(value => value != null));
}

function manualTankSections(id, parent, { manualPreparation, i18n, textElement, independentInput, tank }) {
    if (!manualPreparation) return { basic: parent, advanced: parent };
    const w = labelsFor(i18n.getLocale()).manualStockWords;
    const section = document.createElement("fieldset");
    section.className = "nutrition-stock-tank";
    section.dataset.manualTank = id;
    section.append(textElement("legend", w[0] + " " + id));
    const basic = document.createElement("div");
    basic.className = "nutrition-stock-tank-basic";
    basic.hidden = !independentInput.checked;
    const showSpecialist = hasSpecialistTankData(tank);
    const advanced = showSpecialist ? document.createElement("details") : null;
    section.append(basic);
    if (advanced) {
      advanced.className = "nutrition-stock-tank-advanced";
      advanced.append(textElement("summary", w[1]));
      section.append(advanced);
    }
    section.hidden = !independentInput.checked && !showSpecialist;
    parent.append(section);
    return { basic, advanced };
  }

export function renderTankSettingsFields({ settings, tankControls, liquidTemperatureFields, manualPreparation, i18n, textElement, independentInput, t, units, stockVolumeValue, changed, plan, injectionInput, renderSettings, allocationControl }) {
    for (const [id, tank] of Object.entries(settings.tanks)) {
      const { basic, advanced } = manualTankSections(id, tankControls, { manualPreparation, i18n, textElement, independentInput, tank });
      for (const [key, translation] of [["liters", "stock.volume"], ["factor", "stock.factor"], ...liquidTemperatureFields, ...chemistryFields, ["preparation_water_mass_kg", "stock.preparationWaterMass"], ["preparation_water_liters", "stock.preparationWaterVolume"], ["injection_flow_l_per_h", "stock.injectorFlow"]]) {
        if (manualPreparation && key === "injection_flow_l_per_h") continue;
        const destination = key === "liters" || key === "factor" ? basic : advanced;
        if (!destination) continue;
        const label = textElement("label", `${id} · ${t(translation)}${key === "liters" ? ` (${units.getVolumeUnitDefinition().symbol})` : ""}`);
        const input = document.createElement("input");
        input.type = "text";
        input.className = "input-field";
        input.inputMode = "decimal";
        input.dataset.tank = id;
        input.dataset.field = key;
        input.disabled = (["liters", "factor"].includes(key) && !independentInput.checked) || (key === "factor" && Boolean(tank.prepared));
        const isChemistry = chemistryFields.some(([name]) => name === key);
        input.value = key === "liters" ? stockVolumeValue(tank[key], units) : (isChemistry ? tank.chemistry_evidence?.[key] : tank[key]) ?? "";
        input.placeholder = key === "temperature_min_c" ? "15" : key === "temperature_max_c" ? "40" : "";
        input.addEventListener("input", () => {
          const value = numericDraft(input.value, key === "liters" ? units.getVolumeUnitDefinition().liters_per_unit : 1);
          if (isChemistry) {
            tank.chemistry_evidence = { ...tank.chemistry_evidence, [key]: value };
          }
          else tank[key] = value;
          changed();
        });
        label.append(input);
        destination.append(label);
      }
      if (!advanced) continue;
      renderStockRoleAndInventory({ id, tank, parent: advanced, settings, plan, t, textElement, injectionInput, changed, renderSettings });
      advanced.append(allocationControl(id, tank.chemistry_evidence, (choice) => {
        tank.chemistry_evidence = { ...tank.chemistry_evidence, ...choice };
      }));
    }
}
