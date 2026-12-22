import { numberFormatter, parseAssayInput } from "./formatting.js";
import { solarTitle, solarDays, solarCaptions } from "../i18n/solar_calendar.js";
import { dateFormatter, localDateTime, localDay, validDay } from "./civil_day.js";

const dayMs = 86400000;
const numericDate = dateFormatter("en-u-ca-persian-nu-latn", {
  year: "numeric", month: "numeric", day: "numeric", timeZone: "UTC",
});
const monthName = dateFormatter("fa-IR-u-ca-persian", {
  year: "numeric", month: "long", timeZone: "UTC",
});
const fullDate = dateFormatter("fa-IR-u-ca-persian", {
  dateStyle: "long", timeZone: "UTC",
});
const digits = numberFormatter("fa-IR");

export function solarDateParts(timestamp) {
  if (numericDate.resolvedOptions().calendar !== "persian") throw new RangeError("calendar");
  return Object.fromEntries(numericDate.formatToParts(timestamp)
    .filter(({ type }) => ["year", "month", "day"].includes(type))
    .map(({ type, value }) => [type, Number(value)]));
}

function isoDay(timestamp) {
  return new Date(timestamp).toISOString().slice(0, 10);
}

// Invert the same platform calendar used for display. Never guess the leap day.
export function parseCalendarDay(raw, { gregorian, persian }) {
  const parts = raw.trim().split(/[-/]/);
  if (parts.length !== 3 || !parts.every(part => /^[0-9۰-۹٠-٩]+$/.test(part))) throw new RangeError("date");
  const [y,m,d] = parts.map(parseAssayInput);
  if (y >= gregorian[0] && y <= gregorian[1]) {
    const iso = isoDay(Date.UTC(y,m-1,d));
    if (iso !== [y,String(m).padStart(2,"0"),String(d).padStart(2,"0")].join("-")) throw new RangeError("date");
    return iso;
  }
  if (y < persian[0] || y > persian[1] || !m || !d || m > 12 || d > 31) throw new RangeError("date");
  let lo = Date.UTC(y+621,2,18)/dayMs, hi = lo+372;
  while (lo <= hi) {
    const mid = Math.floor((lo+hi)/2), date = new Date(mid*dayMs);
    const {year,month,day} = solarDateParts(date);
    const diff = year-y || month-m || day-d;
    if (!diff) return isoDay(date);
    if (diff < 0) lo=mid+1; else hi=mid-1;
  }
  throw new RangeError("date");
}

export function solarMonth(iso, direction = 0) {
  if (!validDay(iso)) throw new RangeError("Invalid calendar date");
  const date = Date.parse(iso);
  const currentStart = date - (solarDateParts(date).day - 1) * dayMs;
  const anchor = direction < 0 ? currentStart - dayMs : direction > 0 ? currentStart + 32 * dayMs : currentStart;
  const start = anchor - (solarDateParts(anchor).day - 1) * dayMs;
  return Array.from({ length: 31 }, (_, index) => start + index * dayMs)
    .filter(timestamp => solarDateParts(timestamp).month === solarDateParts(start).month)
    .map(isoDay);
}

export function calendarValue(day, current, time, now = new Date()) {
  if (!validDay(day)) throw new RangeError("Invalid calendar date");
  if (!time) return day;
  const clock = current.split("T")[1] || localDateTime(now).slice(11);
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
      button.textContent = digits.format(solarDateParts(Date.parse(iso)).day);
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
    const fa = i18n.getLocale() === "fa";
    input.hidden = fa;
    input.style.display = fa ? "none" : "";
    button.hidden = !fa;
    button.style.display = fa ? "" : "none";
    const clock = input.value.split("T")[1];
    if (clock) button.textContent += "، " + clock.replace(/\d/g, d => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);
    const time = fields.get(input.id)?.time;
    if(time){time.hidden=!fa;time.style.display=fa?"":"none";time.value=clock?.slice(0,5)||"";time.disabled=input.disabled||input.readOnly;}
    button.disabled = input.disabled || input.readOnly;
  }

  function registerDates() {
  for (const input of document.querySelectorAll('input[type="date"], input[type="datetime-local"]')) {
    const label = input.closest("label");
    if (!label || !input.id || fields.get(input.id)?.input === input) continue;
    fields.get(input.id)?.button.remove();
    const button = document.createElement("button");
    button.type = "button";
    button.className = "solar-date-trigger";
    button.setAttribute("aria-label", solarTitle + ": " + label.textContent.trim());
    button.addEventListener("click", () => open(input));
    const refresh = () => updateButton(input, button);
    input.addEventListener("input", refresh);
    input.addEventListener("change", refresh);
    button.addEventListener("focus", refresh);
    input.after(button);
    button.style.width="100%";
    let time;
    if(input.type==="datetime-local"){
      time=document.createElement("input");time.type="time";time.setAttribute("aria-label","زمان");
      time.addEventListener("change",()=>{if(!time.value)return;input.value=(input.value.slice(0,10)||localDay())+"T"+time.value;for(const type of ["input","change"])input.dispatchEvent(new Event(type,{bubbles:true}));});
      button.after(time);
    }
    fields.set(input.id, { input, button, time });
    refresh();
  }
  }
  registerDates();
  const dateObserver = new window.MutationObserver(records => {
    if (records.some(record => Array.from(record.addedNodes).some(node => node.nodeType === 1 && (node.matches('input[type="date"], input[type="datetime-local"]') || node.querySelector('input[type="date"], input[type="datetime-local"]'))))) registerDates();
  });
  dateObserver.observe(document.body, { childList: true, subtree: true });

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
