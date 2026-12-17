import { roundDisplaySignificant } from "../formatting.js";
import { compactFertilizerLabel, fertilizerDisplayName, fertilizerSearchNames } from "./fertilizer_identity.js";
import { createCombobox } from "../combobox.js";

export function createSearchableCombobox({ options, locale = "en", ...settings }) {
  return createCombobox({
    ...settings,
    displayName: name => fertilizerDisplayName(options.find(row => row.name === name), locale),
    searchNames: query => fertilizerSearchNames(options, query),
  });
}

export function appendFertilizerIdentity(cell, item, locale) {
  const full = fertilizerDisplayName(item, locale);
  const short = compactFertilizerLabel(item, locale);
  const name = document.createElement("strong");
  name.className = "fertilizer-entry-name";
  name.textContent = short;
  cell.classList.add("fertilizer-entry-identity");
  cell.append(name);
  if (full !== short) {
    const detail = document.createElement("small");
    detail.className = "fertilizer-entry-assay";
    detail.textContent = full.startsWith(short) ? full.slice(short.length).replace(/^\s*[—·]\s*/, "") : full;
    cell.append(detail);
  }
  return full;
}

export function appendDoseInput(cell, input, unitSymbol) {
  const wrapper = document.createElement("span");
  wrapper.className = "dose-input";
  const unit = document.createElement("span");
  unit.className = "dose-input-unit";
  unit.textContent = unitSymbol;
  wrapper.append(input, unit);
  cell.appendChild(wrapper);
}

// Shared step behavior; callers retain their established precision and step units.
export function applyNonnegativeStep(input, { direction, step, parse, precision = 15 }) {
  const raw = input.value.trim();
  const current = raw ? parse(raw) : 0;
  if (!Number.isFinite(current) || current < 0 || (!raw && direction < 0)) return;
  input.value = String(Math.max(0, roundDisplaySignificant(current + direction * step, precision)));
  input.dispatchEvent(new Event("input", { bubbles: true }));
  input.dispatchEvent(new Event("change", { bubbles: true }));
}

// Both typed edits and +/- use the same validated input/change path.
export function numericStepControl(input, { step, parse }) {
  const wrapper = document.createElement("div");
  wrapper.className = "fertilizer-numeric-step";
  input.step = String(step);
  const make = direction => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "fertilizer-step";
    button.dataset.numericStep = direction > 0 ? "plus" : "minus";
    button.textContent = direction > 0 ? "+" : "−";
    button.setAttribute("aria-label", button.textContent + " " + (input.getAttribute("aria-label") || ""));
    button.addEventListener("click", () => {
      applyNonnegativeStep(input, { direction, step, parse });
    });
    return button;
  };
  wrapper.append(make(-1), input, make(1));
  return wrapper;
}

export function bindNonnegativeInput(input, { invalidText, message, parse, readDisplay, onEdit }) {
  input.value = invalidText ?? readDisplay();
  const showValidity = (invalid) => {
    input.setAttribute("aria-invalid", String(invalid));
    input.title = invalid ? message : "";
  };
  showValidity(invalidText != null);
  input.addEventListener("input", () => {
    const raw = input.value;
    const value = raw.trim() ? parse(raw) : null;
    const invalid = Boolean(raw.trim()) && (!Number.isFinite(value) || value < 0);
    showValidity(invalid);
    onEdit(value, invalid ? raw : null);
  });
  input.addEventListener("change", () => {
    if (input.getAttribute("aria-invalid") !== "true") input.value = readDisplay();
  });
}
