import { formatRecordedTimestamp } from "../civil_day.js";
import { cultivationOrStageLabel } from "./climate_v4_messages.js";
import { reportDial, reportVisuals } from "./climate_visuals.js";
import { renderClimateReferenceVisuals } from "./climate_visuals.js";
import { reportFields, physicsFields } from "./climate_shared_context.js";

export function createReadingView({ q, t, i18n, formatNumber, element, cropLabel }) {
  function snapshotPpfd(data) {return data.light_snapshot?.inside?.ppfd_umol_m2_s ?? data.reading.ppfd_umol_m2_s;}

  function renderSnapshotDetails(data,root) {
    if(data.reading.rootzone_substrate) root.append(element("p",t("rootzone_substrate")+" · "+cultivationOrStageLabel(data.reading.rootzone_substrate,"substrates",i18n.t,i18n.getLocale())));
    for (const [key,value,unit] of [["climateInsidePpfd",data.light_snapshot?.inside?.ppfd_umol_m2_s,"µmol/m²/s"],["climateOutsidePpfd",data.light_snapshot?.outside?.ppfd_umol_m2_s,"µmol/m²/s"],["climatePpfdRatio",data.light_snapshot?.inside_outside_ppfd_ratio_percent,"%"],["climateCo2Difference",data.inside_minus_outside_co2_ppm,"ppm"]]) {
      if(Number.isFinite(value)) root.append(element("p",t(key)+" · "+formatNumber(value)+" "+unit));
    }
    if ([data.light_snapshot?.inside,data.light_snapshot?.outside].some(point=>point?.method==="spectral_estimate")) root.append(element("p",t("lightSpectralEstimate")));
  }

  function renderReading(data) {
    const root = q("climateResult");
    const metric = data.vpd_chart.metric;
    const value = data.physics[metric];
    const summary = element("div");
    summary.className = "climate-reading-summary";
    const dial = element("div");
    dial.className = "climate-dial";
    const meter = element("meter");
    meter.min = Math.min(0, value);
    meter.max = Math.max(3, value);
    meter.value = value;
    meter.setAttribute("aria-label", t(metric));
    const range = element("span", `${formatNumber(meter.min)}–${formatNumber(meter.max)}`);
    range.className = "climate-dial-range";
    const ring = element("canvas");
    ring.width = ring.height = 240;
    ring.setAttribute("aria-hidden", "true");
    dial.append(ring, element("strong", formatNumber(value)), element("span", "kPa"), range, meter);
    const metrics = element("div");
    metrics.append(element("h3", t(metric)));
    for (const [key, unit, digits] of [
      ...physicsFields,
      ["leaf_dewpoint_margin_c", "°C"],
    ]) {
      metrics.append(element("p", `${t(key)} · ${formatNumber(data.physics[key], digits)} ${unit}`));
    }
    if (data.physics.humidity_ratio_kg_kg_dry_air == null) metrics.append(element("p", t("humidityRatioPressureMissing")));
    summary.append(dial, metrics);
    const meta = element("section");
    meta.className = "cl-report-meta";
    for (const [key,value] of [["zone",data.reading.zone_id],["station",data.reading.station_id],["crop",data.reading.crop ? cropLabel(data.reading.crop) : null],["expertPeriod",data.reading.period ? t(data.reading.period==="day"?"expertDay":"expertNight") : null],["timestamp",formatRecordedTimestamp(data.reading.timestamp,i18n.getLocale())]]) {
      if (value) meta.append(element("p", t(key)+" · "+value));
    }
    for (const [key,unit] of reportFields) {
      if (Number.isFinite(data.reading[key])) meta.append(element("p",t(key)+" · "+formatNumber(data.reading[key])+" "+unit));
    }
    root.replaceChildren(meta, summary);
    renderSnapshotDetails(data,root);
    const overview = q("climateOverviewMetrics");
    overview.replaceChildren(element("h3", data.reading.zone_id));
    const band = data.vpd_chart.target_kpa;
    const validBand = Array.isArray(band) && band.length === 2 && band.every(Number.isFinite) && band[1] > band[0];
    reportVisuals(overview, [reportDial({
      label: t(metric), value, unit: "kPa", low: validBand ? Math.min(0,band[0]) : 0, high: validBand ? Math.max(3,band[1]) : 3, format: formatNumber,
      note: validBand ? t("targetClimate")+" · "+band.map(item => formatNumber(item)).join("–") : t("none"),
      bands: validBand ? [{upper:band[0],status:"low"},{upper:band[1],status:"adequate"},{upper:null,status:"high"}] : [],
    })]);
    overview.append(element("p", t("air_temp_c") + " · " + formatNumber(data.reading.air_temp_c) + " °C"),
      element("p", t("rh_percent") + " · " + formatNumber(data.reading.rh_percent) + " %"),
      element("p", t("ppfd_umol_m2_s") + " · " + formatNumber(snapshotPpfd(data)) + " µmol/m²/s"),
      element("p", t("co2_ppm") + " · " + formatNumber(data.reading.co2_ppm) + " ppm"),
      element("p", t("timestamp") + " · " + formatRecordedTimestamp(data.reading.timestamp,i18n.getLocale())));
    renderClimateReferenceVisuals(overview,data,t,formatNumber);
    const ctx = ring.getContext("2d");
    if (ctx) {
      const colors = window.getComputedStyle(dial);
      const start = -Math.PI / 2;
      ctx.lineWidth = 17;
      for (const [fraction, variable] of [
        [1, "--ag-border"],
        [(value - meter.min) / (meter.max - meter.min), "--ag-green"],
      ]) {
        ctx.beginPath();
        ctx.strokeStyle = colors.getPropertyValue(variable).trim() || colors.color;
        ctx.arc(120, 120, 110, start, start + fraction * 2 * Math.PI);
        ctx.stroke();
      }
    }
    for (const advice of data.decision_support.advice) {
      const item = element("p", t(advice.code));
      if (advice.code === "condensation") item.className = "climate-warning";
      root.append(item);
    }
    const expert = data.expert;
    if (expert) renderExpert(expert, root, t, formatNumber, element);
    const target = data.vpd_chart.conditional_target_rh;
    if (target) {
      root.append(element("p", `${t("conditionalRh")} · ${formatNumber(target.min_percent, 1)}–${formatNumber(target.max_percent, 1)} %`));
    }
    renderVpdTable(data.vpd_chart, root);
  }

  function renderVpdTable(chart, root) {
    const details = element("details");
    details.dataset.reportExclude = "true";
    details.append(element("summary", t("vpdMatrix")));
    const wrapper = element("div");
    wrapper.className = "climate-table-scroll";
    const table = element("table");
    table.createCaption().textContent = t(chart.metric) + " (kPa)";
    const head = table.createTHead().insertRow();
    head.append(element("th", "°C / RH %"));
    for (const rh of chart.rh_percent) head.append(element("th", formatNumber(rh, 1)));
    const body = table.createTBody();
    for (const row of chart.rows) {
      const tr = body.insertRow();
      tr.append(element("th", formatNumber(row.air_temp_c, 1)));
      for (const cell of row.cells) {
        const td = tr.insertCell();
        td.textContent = formatNumber(cell.vpd_kpa);
        td.dataset.vpdState = cell.state;
        td.title = t("vpdState_" + cell.state);
        if (cell.state === "condensation") td.className = "climate-warning";
        if (cell.state === "within_target") td.style.fontWeight = "var(--ag-type-weight-bold)";
      }
    }
    wrapper.append(table);
    details.append(wrapper);
    root.append(details);
  }

  return renderReading;
}

export function appendExpertAction(root, row, t, formatNumber, element) {
  const relation = row.relation === "greater_than" ? "> " : "";
  root.append(element("p", t("expert_" + row.code) + " · " + t(row.metric) + ": " +
    formatNumber(row.current) + " → " + relation + formatNumber(row.target) + " " + row.unit));
}

export function renderExpert(expert, root, t, formatNumber, element) {
  root.append(element("h3", t("expertTitle")));
  const contextLabels = {crop: "crop", period: "expertPeriod", leaf_vpd_target: "targetClimate"};
  for (const key of expert.required_context || []) {
    root.append(element("p", t(contextLabels[key]) + " · " + t("none")));
  }
  for (const key of expert.missing_documented_ranges || []) root.append(element("p",t(key)+" · "+t("climateMissingRange")));
  for (const row of expert.diagnoses) {
    root.append(element("p", t(row.metric) + ": " + formatNumber(row.value) + " " + row.unit +
      " | " + t("expert_" + row.status) + " | " + formatNumber(row.min) + "–" + formatNumber(row.max)
      + (row.reference ? " | " + t("targetSource") + " · " + row.reference : "")));
  }
  for (const row of expert.actions) {
    appendExpertAction(root, row, t, formatNumber, element);
  }
  if (expert.actions.some(a => a.code === "vpd_rh_correction") &&
      expert.actions.some(a => a.code === "vpd_leaf_temperature_alternative"))
    root.append(element("p", t("expertAlternatives")));
  const co2Review = expert.co2_enrichment_review;
  if (co2Review) root.append(element("p", t("co2Review_" + co2Review.reason)));
  if (expert.constraint_conflict) root.append(element("p", t("expertConflict")));
}
