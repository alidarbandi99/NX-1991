// Present the engine's signed balance values; legacy responses expose only error_percent_signed.
// Missing evidence must never be rendered as a measured zero.
export function nutritionIonBalanceValues(balance = {}) {
  const raw = balance.raw_cbe_percent_signed ?? balance.error_percent_signed;
  const din = balance.din_38402_62_percent_signed ?? (Number.isFinite(raw) ? raw * 2 : null);
  return {
    ...balance,
    raw_cbe_percent_signed: Number.isFinite(raw) ? raw : null,
    din_38402_62_percent_signed: Number.isFinite(din) ? din : null,
  };
}

// One presentation contract for the on-screen and clipboard ion-balance reports.
// Keep the signed evidence, field order, translation keys and units together.
export function nutritionIonBalanceRows(balance, t) {
  const values = nutritionIonBalanceValues(balance);
  return [
    ["cations_meq_per_l", "calculator.ionBalance.cations", "meq/L"],
    ["anions_meq_per_l", "calculator.ionBalance.anions", "meq/L"],
    ["raw_cbe_percent_signed", "calculator.ionBalance.cbeRaw", "%"],
    ["din_38402_62_percent_signed", "calculator.ionBalance.dinRaw", "%"],
  ].map(([key, labelKey, unit]) => ({ key, label: t(labelKey), value: values[key], unit }));
}
