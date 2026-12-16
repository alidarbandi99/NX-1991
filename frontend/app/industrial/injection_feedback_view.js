import { renderIndustrialVisuals } from "./industrial_visuals.js";
import { diagnosticLabel, diagnosticWarning, industrialText } from "./industrial_display.js";

function appendIndustrialEvidence(section, report, textElement, t) {
  const observations = Object.entries(report.mode_review.process_observations || {});
  if (observations.length) {
    const table = document.createElement("table");
    table.id = "stockIndependentObservations";
    table.append(textElement("caption", industrialText(t, "Independent sensor observations")));
    const head = document.createElement("tr");
    for (const name of ["Sensor", "Value", "Unit", "Quality", "Age (s)", "Time source", "Status"]) {
      head.append(textElement("th", industrialText(t, name)));
    }
    table.append(head);
    for (const [name, item] of observations) {
      const row = document.createElement("tr");
      for (const value of [diagnosticLabel(t, "sensor", name), item.value, item.unit, industrialText(t, item.quality), item.age_s, industrialText(t, item.sample_time_source), industrialText(t, item.status)]) {
        row.append(textElement("td", String(value ?? "—")));
      }
      table.append(row);
    }
    section.append(table);
  }
  const correction = report.mode_review.ec_adjustment;
  if (correction) {
    section.append(textElement("p", "EC · " + industrialText(t, correction.decision) + " · " + correction.previous_multiplier
      + " → " + correction.multiplier + " · " + correction.corrected_final_flow_l_per_h + " L/h"));
    for (const [key, item] of Object.entries(correction.session_budget || {})) {
      section.append(textElement("p", industrialText(t, "{channel} · delivered {delivered} L · projected {projected} L · limit {limit} L", {
        channel: key, delivered: item.delivered_liters, projected: item.projected_total_liters, limit: item.maximum_total_liters,
      })));
    }
  }
  if (report.stop_reasons?.length) {
    const reasons = document.createElement("ul");
    reasons.setAttribute("role", "alert");
    for (const reason of report.stop_reasons) reasons.append(textElement("li", diagnosticWarning(t, reason)));
    section.append(reasons);
  }
  const temperature = report.mode_review.water_temperature;
  if (temperature) section.append(textElement("p", t("stock.industrialTemperature", {
    temperature: temperature.measured_c ?? "—", estimate: temperature.estimated_ec_mS_cm ?? "—", status: industrialText(t, temperature.status),
  })));
  const review = report.mode_review.acid_pump_review;
  if (review) section.append(textElement("p", industrialText(t, "Acid pump diagnostic: ") + industrialText(t, review.status)
    + " · " + review.reasons.map(reason => diagnosticWarning(t, reason)).join(" ") + industrialText(t, " · no hardware command")));
  const evidence = review?.sensor_evidence;
  if (evidence) section.append(textElement("p", industrialText(t, "C16.3 sensor evidence: ") + industrialText(t, evidence.status)
    + " · " + evidence.reasons.map(reason => diagnosticWarning(t, reason)).join(" ")));
  const capacity = review?.capacity_review;
  if (capacity) {
    section.append(textElement("p", "C16.2 · " + industrialText(t, capacity.status)
      + " · " + capacity.reasons.map(reason => diagnosticWarning(t, reason)).join(" ")));
    for (const [label, value] of [["Required flow (L/h)", capacity.nominal_flow_l_per_h],
      ["Planned acid (L)", capacity.planned_liters], ["Measured acid (L)", capacity.measured_liters],
      ["Remaining acid (L)", capacity.remaining_liters], ["Opening inventory (L)", capacity.opening_inventory_liters],
      ["Shared pump demand (L/h)", capacity.shared_required_l_per_h]]) {
      section.append(textElement("p", industrialText(t, label) + ": " + (value ?? "—")));
    }
    const candidate = capacity.proposal?.setpoint_review;
    if (candidate) section.append(textElement("p", industrialText(t, "Diagnostic calibrated setpoint: ") + candidate.value + " " + candidate.unit));
  }
  const acid = report.mode_review.industrial_readiness?.acid_handoff;
  if (acid) section.append(textElement("p", t("stock.industrialAcidHandoff", {
    status: industrialText(t, acid.status), nutrients: Object.entries(acid.nutrient_contribution_mg_per_l).map(([key, value]) => key + " " + value + " mg/L").join(", ") || "—",
  })));
}

function appendFixedSessionBudget(section, report, textElement, t) {
  const budget = report.mode_review.fixed_session_budget;
  if (budget) {
    const summary = document.createElement("table");
    summary.id = "stockSessionVolumeBudget";
    summary.append(textElement("caption", industrialText(t, "Volume per irrigation · {status}", { status: diagnosticLabel(t, "status", budget.delivery_status) })));
    const heading = document.createElement("tr");
    for (const label of ["Channel", "Target L", "Delivered L", "Remaining dose L"]) {
      heading.append(textElement("th", industrialText(t, label)));
    }
    summary.append(heading);
    for (const [key, item] of Object.entries(report.mode_review.fixed_session || {})) {
      const row = document.createElement("tr");
      for (const value of [key, item.target_liters, item.measured_liters, item.remaining_liters]) {
        row.append(textElement("td", String(value ?? "—")));
      }
      summary.append(row);
    }
    section.append(summary);
  }
}

function appendSessionChemistry(section, report, textElement, t) {
  const dual = report.mode_review.dual_ec;
  if (dual) section.append(textElement("p", industrialText(t, "EC at 25 °C · inlet: {inlet} · outlet: {outlet} · diagnostic difference: {difference} mS/cm", {
      inlet: dual.inlet_mS_cm ?? "—", outlet: dual.outlet_mS_cm ?? "—", difference: dual.difference_mS_cm ?? "—",
    })));
  const ph = report.mode_review.dual_ph;
  if (ph) section.append(textElement("p", industrialText(t, "pH · inlet: {inlet} · outlet: {outlet} · measurement only (C16 diagnostic)", {
      inlet: ph.inlet ?? "—", outlet: ph.outlet ?? "—",
    })));
  const ec = report.mode_review.ec;
  if (ec) section.append(textElement("p", industrialText(t, "EC at 25 °C · estimated: {estimate} · target: {target} · measured: {measured} · difference: {difference} mS/cm", {
      estimate: ec.expected_estimate_mS_cm ?? "—", target: ec.target_mS_cm ?? "—",
      measured: ec.measured_mS_cm ?? "—", difference: ec.difference_mS_cm ?? "—",
    }) + " · " + (ec.review_required || ec.coverage_review_required ? industrialText(t, "Review required") : industrialText(t, "Within tolerance"))));
}

export function feedbackTable(report, textElement, t) {
  const section = document.createElement("section");
  section.id = "stockSessionFeedback";
  const feedback = report.feedback;
  if (!feedback) return section;
  section.append(textElement("p", industrialText(t, "Session {id} · {status} · {stability} · read only", {
    id: feedback.session_id, status: industrialText(t, feedback.status), stability: industrialText(t, feedback.stability),
  })));
  section.append(textElement("p", industrialText(t, "Consecutive observations: {count} · observed duration: {seconds} s", {
    count: feedback.consecutive_within_tolerance_samples ?? 0, seconds: feedback.observed_within_tolerance_duration_s ?? 0,
  })));
  const table = document.createElement("table");
  const header = document.createElement("tr");
  for (const name of ["Channel", "Target L/h", "Measured L/h", "Error %", "State", "Deviation s", "Volume m³", "Remaining L"]) {
    header.append(textElement("th", industrialText(t, name)));
  }
  table.append(header);
  for (const [channel, volume] of Object.entries(feedback.session_volumes)) {
    const row = document.createElement("tr");
    const comparison = feedback.channels[channel];
    for (const value of [channel, comparison?.target_l_per_h, comparison?.actual_l_per_h,
      comparison?.difference_percent, industrialText(t, comparison?.status ?? volume.counter_status), comparison?.observed_deviation_duration_s, volume.volume_m3,
      volume.remaining_inventory_liters]) {
      row.append(textElement("td", value == null ? "—" : String(value)));
    }
    table.append(row);
  }
  section.append(table);
  renderIndustrialVisuals(section, report, t);
  appendFixedSessionBudget(section, report, textElement, t);
  const consumption = document.createElement("details");
  consumption.id = "stockSessionConsumption";
  consumption.append(textElement("summary", industrialText(t, "Material use from counters and declared concentrations")));
  for (const [key, item] of Object.entries(report.session_material_amounts || {})) {
    consumption.append(textElement("p", key + " · " + industrialText(t, item.status)));
    for (const material of item.materials) {
      consumption.append(textElement("p", material.name + " · " + material.amount + " " + material.unit));
    }
  }
  section.append(consumption);
  appendIndustrialEvidence(section, report, textElement, t);
  appendSessionChemistry(section, report, textElement, t);
  return section;
}
