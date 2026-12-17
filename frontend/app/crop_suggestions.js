import { labelsFor } from "../i18n/runtime.js";
const crops = ["lettuce","pepper","cucumber","general","tomato","eggplant","melon","blueberry","strawberry","herbs","microgreens","alstroemeria","anthurium","carnation","gerbera","rose","calla","bedding","poinsettia","floweringPlants","foliage","phalaenopsis","orchid"];

// Field identification only, not a bank of nutrient prescriptions.

export function bindCropSuggestions(input, i18n, bank = () => crops) {
  const list = document.createElement("datalist");
  list.id = input.id + "-crop-options";
  input.setAttribute("list", list.id);
  input.after(list);
  const picker = input.id === "landCrop" ? document.createElement("select") : null;
  if (picker) {
    picker.id = input.id + "-bank";
    picker.className = "land-crop-bank";
    input.closest("label").append(picker);
    picker.addEventListener("change", () => {
      if (!picker.value) return;
      input.value = picker.selectedOptions[0].textContent;
      input.dispatchEvent(new window.Event("input", { bubbles: true }));
    });
    input.addEventListener("input", () => {
      picker.value = [...picker.options].find(o=>o.value===input.value||o.textContent===input.value)?.value || "";
      if (!picker.value) picker.selectedIndex = 0;
    });
  }
  function refresh() {
    const locale = i18n.getLocale();
    const { fieldCrops } = labelsFor(locale);
    const values = picker ? [...bank(), ...Object.keys(fieldCrops)] : bank();
    const labels = [...new Set(values)].map(value => {
      const key = "cropFilter.value." + value;
      const title = i18n.t(key);
      const fieldTitle=picker&&fieldCrops[value];
      return [value, fieldTitle || (title === key ? value : title)];
    });
    labels.sort((a, b) => a[1].localeCompare(b[1], locale));
    list.replaceChildren(...labels.map(([value, label]) => new window.Option(label, value)));
    if (picker) {
      picker.setAttribute("aria-label", i18n.t("science.crop"));
      picker.replaceChildren(new window.Option(i18n.t("stock.choose"), ""),
        ...labels.map(([value, label]) => new window.Option(label, value)));
      picker.value = [...picker.options].find(o=>o.value===input.value||o.textContent===input.value)?.value || "";
      if (!picker.value) picker.selectedIndex = 0;
    }
  }
  refresh();
  i18n.onLocaleChange(refresh);
  return refresh;
}
