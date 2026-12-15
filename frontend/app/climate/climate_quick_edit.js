import { parseAssayInput } from "../formatting.js";

export function mountClimateQuickEdit(i18n) {
  const dialog = document.createElement("dialog");
  dialog.id = "climateQuickEdit";
  dialog.setAttribute("aria-labelledby", "climateEditLabel");
  document.body.append(dialog);
  const panel = document.getElementById("climateDetailPanel");
  const make = (tag, text = "") => {
    const node = document.createElement(tag);
    node.textContent = text;
    return node;
  };
  let current;
  function apply(value) {
    if (!current.isConnected || current.disabled) return;
    current.value = value;
    for (const name of ["input","change"]) current.dispatchEvent(new Event(name,{bubbles:true}));
    dialog.close();
  }
  function choices(source, form) {
    const search = make("input");
    search.type = "search";
    search.placeholder = i18n.t("home.search");
    search.setAttribute("aria-label", search.placeholder);
    const list = make("div");
    const empty = make("p", i18n.t("home.noSearchResults"));
    form.append(search, list, empty);
    function render() {
      const term = search.value.trim().toLocaleLowerCase();
      search.hidden = source.options.length < 8;
      list.replaceChildren();
      for (const option of source.options) {
        if (option.hidden || !option.label.toLocaleLowerCase().includes(term)) continue;
        const item = make("button", option.label);
        item.type = "button";
        item.dataset.clBankValue = option.value;
        item.disabled = option.matches(":disabled");
        item.setAttribute("aria-pressed", String(option.selected));
        item.onclick = () => apply(option.value);
        list.append(item);
      }
      empty.hidden = !!list.childElementCount;
    }
    search.oninput = render;
    const observer = new window.MutationObserver(render);
    observer.observe(source,{subtree:true,childList:true,attributes:true,characterData:true});
    dialog.addEventListener("close",()=>observer.disconnect(),{once:true});
    render();
    return search.hidden ? list.querySelector('[aria-pressed="true"]') : null;
  }
  function open(source, title) {
    if (source.disabled || source.readOnly || dialog.open) return;
    current = source;
    dialog.dataset.navigationKey = ({climateZone:"zone",climateExpertCrop:"crop",climateExpertPeriod:"period"})[source.id] ||
      source.id || source.getAttribute("aria-label") || source.dataset.climateField || "field";
    const heading = make("strong", title);
    heading.id = "climateEditLabel";
    const form = make("form");
    form.onsubmit = e => e.preventDefault();
    const cancel = make("button", i18n.t("tissue.close"));
    cancel.type = "button";
    cancel.onclick = () => dialog.close();
    dialog.replaceChildren(heading,form,cancel);
    let focus;
    if (source.tagName === "SELECT") {
      focus = choices(source, form);
    } else {
      const input = make("input");
      input.setAttribute("aria-labelledby",heading.id);
      input.inputMode = source.inputMode || "text";
      if (source.hasAttribute("aria-label")) input.setAttribute("aria-label",source.getAttribute("aria-label"));
      input.value = source.value;
      input.placeholder = source.placeholder || "";
      if (source.maxLength > 0) input.maxLength = source.maxLength;
      const error = make("small");
      error.setAttribute("role","alert");
      const save = make("button", i18n.t("common.save"));
      save.type = "submit";
      form.append(input,error,save);
      focus = input;
      form.onsubmit = event => {
        event.preventDefault();
        const numeric = input.inputMode === "decimal";
        const value = numeric ? parseAssayInput(input.value) : input.value.trim();
        const key = source.getAttribute("aria-label") || "";
        const percent = key.endsWith("_percent");
        if ((source.required || source.id === "climateZone") && (value === null || value === "") ||
            numeric && value !== null && (!Number.isFinite(value) || percent && (value < 0 || value > 100) ||
              value < 0 && /^(co2_ppm|ppfd_umol_m2_s|illuminance_lux|outside_radiation_w_m2|wind_m_s|leaf_vpd_target_)/.test(key))) {
          error.textContent = i18n.t("science.invalid");
          input.setAttribute("aria-invalid","true");
          input.focus();
          return;
        }
        apply(value ?? "");
      };
    }
    dialog.showModal();
    focus?.focus();
    focus?.select?.();
  }
  const selector = 'input[inputmode="decimal"]:not([readonly]), select:not([multiple], [disabled])';
  for (const name of ["pointerdown","mousedown"]) panel.addEventListener(name, event => {
    if (event.target.matches(selector)) event.preventDefault();
  }, true);
  for (const name of ["click","keydown"]) panel.addEventListener(name, event => {
    const source = event.target;
    if (!source.matches(selector) || (name === "keydown" && !["Enter"," "].includes(event.key))) return;
    event.preventDefault();
    open(source, source.closest("label")?.querySelector("span")?.textContent || source.getAttribute("aria-label") || document.getElementById("climateTitle").textContent);
  },true);
  dialog.addEventListener("agrinest:dialog-replay",event=>event.preventDefault());
  i18n.onLocaleChange(()=>dialog.close());
  return open;
}
