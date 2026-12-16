import { localeDirection, translate } from "../../i18n/runtime.js";
import { createElement as el } from "../dom.js";
import { formatLocalizedNumber } from "../formatting.js";
export { nutritionGuideTitle } from "../../i18n/nutrition/nutrition.js";

const steps = [
  ["water", ["water"]],
  ["ro", ["ro"]],
  ["cropAndFormula", ["cultivation", "substrates", "crop", "stage", "method", "formula"]],
  ["fertilizer", ["fertilizer"]],
  ["pricesAndFixedDoses", ["economics", "overrides"]],
  ["preparationAndAcid", ["method", "prepAcid"]],
  ["waterTreatment", ["water"]],
  ["reviewCalculation", ["targets", "checks", "calculate"]],
  ["saveReport", ["report", "history", "output"]],
];

// Laboratory competence and sample handling: ISO/IEC 17025 and ISO 5667-3.
// Irrigation test scope: Penn State AASL, complete irrigation water test.
export function renderNutritionGuide(body, locale, t) {
  const message = key => translate(locale, "nutritionGuide." + key);
  const guide = el("article", "nutrition-guide");
  guide.dir = localeDirection(locale);
  guide.lang = locale;
  const lab = el("section", "nutrition-guide-lab");
  lab.append(
    el("h3", "nutrition-guide-heading", message("beforeLabHeading")),
    el("p", "", message("beforeLab")),
    el("h4", "nutrition-guide-subtitle", message("lab.heading")),
    el("p", "", message("lab.sampling")),
    el("h4", "nutrition-guide-subtitle", message("parametersHeading")),
  );
  const list = el("dl", "nutrition-guide-checklist");
  for (const key of ["properties", "macro", "micro", "salinity", "supplementary"]) {
    const group = el("div", "nutrition-guide-checklist-row");
    group.append(el("dt", "", message("lab." + key)), el("dd", "", message("values." + key)));
    list.append(group);
  }
  lab.append(list, el("p", "", message("lab.reportEvidence")), el("p", "nutrition-guide-warning", message("unknownWarning")));
  guide.append(lab, el("h3", "nutrition-guide-heading", message("workflowHeading")));
  steps.forEach(([description, keys], index) => {
    const section = el("section", "nutrition-guide-step");
    const heading = el("h4", "nutrition-guide-step-title");
    heading.append(el("span", "nutrition-guide-number", formatLocalizedNumber(index + 1, locale)), el("span", "", keys.map(key => t(key)).join(" · ")));
    section.append(heading, el("p", "", message(description)));
    guide.append(section);
  });
  guide.append(el("p", "nutrition-guide-warning", message("acidSafety")));
  body.append(guide);
}
