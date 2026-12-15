import { formatOxideValue } from "./nutrition_value_format.js";
import { nutritionIonBalanceValues } from "./nutrition_result_values.js";
import { ION_FORMATTER, NUTRIENT_FORMATTER, NITROGEN_COLUMNS, SUMMARY_COLUMN_ORDER } from "./constants.js";
import { buildAlignedRows, buildDoseTable, formatNumber, sidebarRatioRows } from "./formatting.js";

const nutrientFormatter = NUTRIENT_FORMATTER;
const ionFormatter = ION_FORMATTER;
const summaryColumnOrder = SUMMARY_COLUMN_ORDER;

function appendCalculatorEc(lines, calculation, t) {
  const solutionEc = calculation?.water_calculation_provisional ? {} : calculation?.ec?.ec_mS_per_cm ?? {};
  const waterEc = calculation?.water_calculation_provisional ? {} : calculation?.ec_water?.ec_mS_per_cm ?? {};
  lines.push("");
  lines.push(t("live.ec"));
  lines.push(
    ...buildAlignedRows(null, [
      [`${t("live.solution")} 25°C`, formatNumber(solutionEc["25.0"])],
      [`${t("live.solution")} 18°C`, formatNumber(solutionEc["18.0"])],
      [`${t("live.water")} 25°C`, formatNumber(waterEc["25.0"])],
      [`${t("live.water")} 18°C`, formatNumber(waterEc["18.0"])],
    ], [1])
  );
}

export function buildCalculatorClipboardText({ fertilizers, lastCalculation, t, units, water }) {
  const lines = [t("calculator.clipboardTitle")];
  if (lastCalculation?.water_calculation_provisional) lines.push(t("solver.diagnostic.undetermined_missing_water"));
  lines.push(
    ...buildAlignedRows(null, [
      [
        t("solver.clipboardBatchVolume", { unit: units.getVolumeUnitDefinition().symbol }),
        units.formatVolumeValue(units.litersToDisplayVolume(units.liters)),
      ],
      [t("solver.clipboardOsmosis"), formatNumber(water.osmosisPercent)],
    ], [1])
  );
  lines.push("");
  lines.push(...buildDoseTable(fertilizers, { t, units }));

  const npkMetrics = lastCalculation?.npk_metrics || {};
  lines.push("");
  lines.push(t("solver.clipboardNpk"));
  lines.push(
    ...buildAlignedRows(null, [
      [t("live.npkTotal"), npkMetrics.npk_all_pct || "-"],
      [t("live.npkPNorm"), npkMetrics.npk_p_norm || "-"],
      [t("live.npkRatio"), npkMetrics.npk_npk_pct || "-"],
    ], [1])
  );

  appendCalculatorEc(lines, lastCalculation, t);

  const elementValues = lastCalculation?.final_elements_verified_mg_per_l || lastCalculation?.elements_mg_per_l || {};
  lines.push("");
  lines.push(t("solver.clipboardIons"));
  lines.push(
    ...buildAlignedRows(
      null,
      summaryColumnOrder.flatMap((column) => [
        [t(column.ionHeaderLabelKey || column.ionHeaderLabel),
          formatNumber(elementValues[column.element], nutrientFormatter)],
        ...(column.element === "N_total" ? NITROGEN_COLUMNS.map(({ key, labelKey }) => [
          `${t(labelKey)}-N`, formatNumber(elementValues[key], nutrientFormatter),
        ]) : []),
      ]),
      [1]
    )
  );

  const oxideValues = lastCalculation?.oxides_mg_per_l || {};
  lines.push("");
  lines.push(`${t("calculator.oxideForms")} (mg/L)`);
  lines.push(
    ...buildAlignedRows(
      null,
      summaryColumnOrder.map((column) => [
        t(column.oxideHeaderLabelKey || column.oxideHeaderLabel),
        formatOxideValue(column.oxide, oxideValues[column.oxide]),
      ]),
      [1]
    )
  );

  const ionValues = lastCalculation?.ions_meq_per_l || {};
  lines.push("");
  lines.push(`${t("calculator.ions")} (meq/L)`);
  lines.push(
    ...buildAlignedRows(
      null,
      Object.entries(ionValues)
        .filter(([, value]) => Number.isFinite(value))
        .map(([key, value]) => [key, formatNumber(value, ionFormatter)]),
      [1]
    )
  );

  const balance = nutritionIonBalanceValues(lastCalculation?.ion_balance);
  const rawCbe = balance.raw_cbe_percent_signed;
  const dinCbe = balance.din_38402_62_percent_signed;
  lines.push("");
  lines.push(t("calculator.ionBalance"));
  lines.push(
    ...buildAlignedRows(
      [t("common.parameter"), t("common.value"), t("common.unit")],
      [
        [t("calculator.ionBalance.cations"), formatNumber(balance.cations_meq_per_l, ionFormatter), "meq/L"],
        [t("calculator.ionBalance.anions"), formatNumber(balance.anions_meq_per_l, ionFormatter), "meq/L"],
        [t("calculator.ionBalance.cbeRaw"), formatNumber(rawCbe, ionFormatter), "%"],
        [t("calculator.ionBalance.dinRaw"), formatNumber(dinCbe, ionFormatter), "%"],
      ],
      [1]
    )
  );

  lines.push("", t("live.ionRatios"), ...buildAlignedRows(
    null, sidebarRatioRows(npkMetrics).map(([label, value]) => [label, value]), [1],
  ));

  return lines.join("\n");
}

