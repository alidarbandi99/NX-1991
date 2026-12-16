import { createTextElement } from "../dom.js";
import { roundDisplaySignificant } from "../formatting.js";
import { pairedValueBars, reportVisuals } from "../report_visuals.js";
import { industrialText } from "./industrial_display.js";

const numeric = value => Number.isFinite(value) && value >= 0 ? value : null;

// Session observations are read-only, not an assertion of a live connection or authorization.
export function industrialVisualRows(report) {
  const feedback = report?.feedback;
  if (!feedback) return { flows: [], volumes: [] };
  const flows = Object.entries(feedback.channels || {}).map(([name, row]) => ({
    name, values: [numeric(row.target_l_per_h), numeric(row.actual_l_per_h)],
    deviation: Number.isFinite(row.difference_percent) ? row.difference_percent : null, status: row.status,
  }));
  const volumes = Object.entries(report.mode_review?.fixed_session || {}).map(([name, row]) => ({
    name, values: [numeric(row.target_liters), numeric(row.measured_liters), numeric(row.remaining_liters)],
  }));
  return { flows, volumes };
}

export function renderIndustrialVisuals(root, report, t) {
  const format = value => roundDisplaySignificant(value, 6).toString();
  const label = (value, params) => industrialText(t, value, params);
  const { flows, volumes } = industrialVisualRows(report);
  const flow = pairedValueBars(label("Independent sensor observations"), flows, [label("Target L/h"), label("Measured L/h")], format, "L/h");
  if (flow) {
    const groups = new Map(Array.from(flow.querySelectorAll("[data-numeric-series]"), node => [node.dataset.numericSeries, node]));
    for (const row of flows) {
      const group = groups.get(row.name);
      const note = createTextElement("small", [row.status ? label(row.status) : "—", row.deviation === null ? "—" : format(row.deviation) + "%"].join(" · "));
      group?.append(note);
    }
  }
  const ec = report.mode_review?.ec;
  const chemistry = ec ? pairedValueBars("EC · 25 °C", [{ name: "EC", values: [numeric(ec.target_mS_cm), numeric(ec.measured_mS_cm), numeric(ec.expected_estimate_mS_cm)] }], [t("common.target"),
      t("science.value"),
      t("live.solution")], format, "mS/cm") : null;
  reportVisuals(root, [flow, pairedValueBars(label("Volume per irrigation · {status}", { status: "" }), volumes, [label("Target L"),label("Delivered L"),label("Remaining dose L")],format,"L"), chemistry]);
}

export function renderTankPreparationVisual(card, tank, t) {
  // Prepared recipe litres are not a physical sensor reading. No level % is inferred.
  const row = { name: tank.id, values: [numeric(tank.liters), numeric(tank.available_liters)] };
  reportVisuals(card, [pairedValueBars(t("stock.preparedAvailable"), [row], [t("stock.volume"), t("stock.preparedAvailable")], value => roundDisplaySignificant(value, 6).toString(), "L")]);
}
