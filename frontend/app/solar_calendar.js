import { solarTitle, solarDays, solarCaptions } from "../i18n/solar_calendar.js";
import { localDay, validDay } from "./dashboard_data.js";

const dayMs = 86400000;
const numericDate = new Intl.DateTimeFormat("en-u-ca-persian-nu-latn", {
  year: "numeric", month: "numeric", day: "numeric", timeZone: "UTC",
});
const monthName = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
  year: "numeric", month: "long", timeZone: "UTC",
});
const fullDate = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
  dateStyle: "long", timeZone: "UTC",
});
const digits = new Intl.NumberFormat("fa-IR");

function dateParts(timestamp) {
  return Object.fromEntries(numericDate.formatToParts(timestamp)
    .filter(({ type }) => ["year", "month", "day"].includes(type))
    .map(({ type, value }) => [type, Number(value)]));
}

function isoDay(timestamp) {
  return new Date(timestamp).toISOString().slice(0, 10);
}

export function solarMonth(iso, direction = 0) {
  if (!validDay(iso)) throw new RangeError("Invalid calendar date");
  const date = Date.parse(iso);
  const currentStart = date - (dateParts(date).day - 1) * dayMs;
  const anchor = direction < 0 ? currentStart - dayMs : direction > 0 ? currentStart + 32 * dayMs : currentStart;
  const start = anchor - (dateParts(anchor).day - 1) * dayMs;
  return Array.from({ length: 31 }, (_, index) => start + index * dayMs)
    .filter(timestamp => dateParts(timestamp).month === dateParts(start).month)
    .map(isoDay);
}

export function calendarValue(day, current, time, now = new Date()) {
  if (!validDay(day)) throw new RangeError("Invalid calendar date");
  if (!time) return day;
  const clock = current.split("T")[1] || new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(11, 16);
  return day + "T" + clock;
}

export function mountSolarCalendar(i18n) {
  const calendar = document.createElement("dialog");
  calendar.id = "solarCalendar";
  calendar.className = "science-dialog solar-calendar";
  calendar.setAttribute("aria-labelledby", "solarCalendarTitle");
  calendar.innerHTML = '<header><h2 id="solarCalendarTitle"></h2><form method="dialog"><button type="submit"></button></form></header><nav><button type="button" data-month="-1"></button><strong aria-live="polite"></strong><button type="button" data-month="1"></button></nav><div class="solar-calendar-days"></div>';
  calendar.querySelector("h2").textContent = solarTitle;
  calendar.querySelector("form button").textContent = solarCaptions.close;
  calendar.querySelector("nav").setAttribute("aria-label", solarCaptions.month);
  calendar.querySelector('[data-month="-1"]').textContent = solarCaptions.previous;
  calendar.querySelector('[data-month="1"]').textContent = solarCaptions.next;
  document.body.append(calendar);
  const heading = calendar.querySelector("nav strong");
  const grid = calendar.querySelector(".solar-calendar-days");
  const fields = new Map();
  let active;
  let month;

  function enabled(iso) {
    // Date-time bounds apply to the chosen calendar day. The native time
    // input remains responsible for validity within the chosen day.
    const [min, max] = [active.min.slice(0, 10), active.max.slice(0, 10)];
    return (!min || iso >= min) && (!max || iso <= max);
  }

  function render() {
    const dates = solarMonth(month);
    month = dates[0];
    const start = Date.parse(month);
    heading.textContent = monthName.format(start);
    grid.replaceChildren();
    for (const label of solarDays) {
      const cell = document.createElement("span");
      cell.textContent = label;
      grid.append(cell);
    }
    const offset = (new Date(start).getUTCDay() + 1) % 7;
    for (let i = 0; i < offset; i++) grid.append(document.createElement("span"));
    for (const iso of dates) {
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.date = iso;
      button.textContent = digits.format(dateParts(Date.parse(iso)).day);
      button.setAttribute("aria-label", fullDate.format(Date.parse(iso)));
      button.setAttribute("aria-pressed", String(active.value.slice(0, 10) === iso));
      if (iso === localDay()) button.setAttribute("aria-current", "date");
      button.disabled = !enabled(iso);
      grid.append(button);
    }
  }

  function open(input) {
    if (input.disabled || input.readOnly) return;
    active = input;
    month = input.value.slice(0, 10) || localDay();
    calendar.dataset.navigationKey = input.id;
    render();
    if (!calendar.open) calendar.showModal();
  }

  function updateButton(input, button) {
    const date = input.value.slice(0, 10);
    button.textContent = validDay(date) ? fullDate.format(Date.parse(date)) : solarTitle;
    button.disabled = input.disabled || input.readOnly;
  }

  for (const input of document.querySelectorAll('input[type="date"], input[type="datetime-local"]')) {
    const label = input.closest("label");
    if (!label) continue;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "solar-date-trigger";
    button.setAttribute("aria-label", solarTitle + ": " + label.textContent.trim());
    button.addEventListener("click", () => open(input));
    const refresh = () => updateButton(input, button);
    input.addEventListener("input", refresh);
    input.addEventListener("change", refresh);
    button.addEventListener("focus", refresh);
    if (input.closest("#plantTissueDialog")) { label.classList.add("tm-date-label"); label.append(button); }
    else if (input.closest("#soilTestDialog")) { label.classList.add("sl-date-label"); label.append(button); }
    else if (input.closest("#landAssessmentDialog")) { label.classList.add("land-date-label"); label.append(button); }
    else label.after(button);
    fields.set(input.id, { input, button });
    refresh();
  }

  calendar.addEventListener("click", event => {
    const move = event.target.closest("[data-month]");
    if (move) {
      month = solarMonth(month, Number(move.dataset.month))[0];
      render();
      return;
    }
    const day = event.target.closest("[data-date]");
    if (!day || day.disabled || active.disabled || active.readOnly) return;
    active.value = calendarValue(day.dataset.date, active.value, active.type === "datetime-local");
    for (const type of ["input", "change"]) active.dispatchEvent(new Event(type, { bubbles: true }));
    calendar.close();
  });

  const refreshAll = () => {
    for (const { input, button } of fields.values()) updateButton(input, button);
  };
  const dialogObserver = new window.MutationObserver(refreshAll);
  for (const dialog of new Set(Array.from(fields.values(), ({ input }) => input.closest("dialog")).filter(Boolean))) {
    dialogObserver.observe(dialog, { attributes: true, attributeFilter: ["open"] });
  }
  i18n.onLocaleChange(refreshAll);
  calendar.addEventListener("agrinest:dialog-replay", event => {
    const input = fields.get(event.detail)?.input;
    if (input && i18n.getLocale() === "fa") {
      event.preventDefault();
      open(input);
    }
  });
}
