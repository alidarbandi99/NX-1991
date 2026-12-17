import { roundDisplaySignificant } from "./formatting.js";

export function createElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text != null) element.textContent = String(text);
  return element;
}

// Text-first adapter shared by stock and report renderers; keep the native
// textContent conversion and explicit empty class attribute when requested.
export function createTextElement(tag, text, className) {
  const element = createElement(tag);
  element.textContent = text;
  if (className !== undefined) element.className = className;
  return element;
}

export function createButton(className, label, onClick) {
  const button = createElement("button", className, label);
  button.type = "button";
  if (onClick) button.addEventListener("click", onClick);
  return button;
}

// A projected switch never owns its checked value. Keep the original input and
// its change listeners authoritative, including when a listener rejects an edit.
export function bindCheckboxProjection(toggle, control, { label, onSync, syncAfterClick = false }) {
  const sync = () => {
    toggle.setAttribute("aria-checked", String(control.checked));
    toggle.textContent = label(control.checked);
    onSync?.(control.checked);
  };
  const activate = () => {
    control.checked = !control.checked;
    dispatchControlEvent(control, "change", window.Event);
    if (syncAfterClick) sync();
  };
  toggle.addEventListener("click", activate);
  control.addEventListener("change", sync);
  return { sync, dispose: () => {
    toggle.removeEventListener("click", activate);
    control.removeEventListener("change", sync);
  } };
}

// Forward edits to the original control. Its existing listeners remain the state owners.
export function dispatchControlEvent(control, type, EventType = Event) {
  control.dispatchEvent(new EventType(type, { bubbles: true }));
}

export function commitControlEdit(control) {
  dispatchControlEvent(control, "input", window.Event);
  dispatchControlEvent(control, "change", window.Event);
}

export function observeChildren(source, render, cleanup, options = {}) {
  const observer = new window.MutationObserver(render);
  observer.observe(source, { childList: true, subtree: true, ...options });
  cleanup.push(() => observer.disconnect());
  render();
}

export const qs = (selector, root = document) => root.querySelector(selector);
export const qsa = (selector, root = document) => root.querySelectorAll(selector);

export function syncSelectedOptionTitle(select) {
  const selectedOption = select.selectedOptions[0];
  select.title = select.value && selectedOption ? selectedOption.textContent.trim() : "";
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

export function createTable({ id, className, colgroupClasses, headerCells }) {
  const table = document.createElement("table");
  table.id = id;
  table.className = className;

  const colgroup = document.createElement("colgroup");
  colgroupClasses.forEach((colClass) => {
    const col = document.createElement("col");
    col.className = colClass;
    colgroup.appendChild(col);
  });
  table.appendChild(colgroup);

  const thead = document.createElement("thead");
  const headerRow = document.createElement("tr");
  headerCells.forEach((cell) => {
    const th = document.createElement("th");
    const label = cell.label;
    if (cell.onClick) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "table-sort-button";
      button.textContent = label;
      button.addEventListener("click", cell.onClick);
      th.classList.add("is-sortable");
      th.setAttribute("aria-sort", cell.sortDirection || "none");
      th.appendChild(button);
    } else {
      if (cell.labelKey) th.dataset.i18n = cell.labelKey;
      th.textContent = label;
    }
    if (cell.colSpan) {
      th.colSpan = cell.colSpan;
    }
    if (cell.title) {
      th.title = cell.title;
    }
    headerRow.appendChild(th);
  });
  thead.appendChild(headerRow);
  table.appendChild(thead);

  const tbody = document.createElement("tbody");
  table.appendChild(tbody);

  return { table, tbody };
}

export function renderTableRows(tableBody, rowCount, buildRow) {
  tableBody.replaceChildren();
  for (let i = 0; i < rowCount; i += 1) {
    tableBody.appendChild(buildRow(i));
  }
}

// Copy DOM content without introducing duplicate identifiers in the live document.
export function copyChildren(source, target) {
  target.append(...Array.from(source.children, child => child.cloneNode(true)));
  for (const child of target.querySelectorAll("[id]")) child.removeAttribute("id");
}

export function tableTextRows(table) {
  return [table.caption?.textContent.trim() || "",
    ...Array.from(table.rows, row => Array.from(row.cells, cell => cell.textContent.trim()).join(" | "))];
}

export function mountTransient(node, target, eventName) {
  if (node.id) document.getElementById(node.id)?.remove();
  document.body.append(node);
  function cleanup() {
    target.removeEventListener(eventName, cleanup);
    node.remove();
  }
  target.addEventListener(eventName, cleanup, { once: true });
  return cleanup;
}
