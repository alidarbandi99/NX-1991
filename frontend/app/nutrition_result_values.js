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
