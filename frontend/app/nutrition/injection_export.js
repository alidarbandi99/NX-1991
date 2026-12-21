import { numericDocument } from "../../runtime/data_contract.js";

// Only documented stock-channel volumes, never application authorization.
export function buildInjectionNumericDocument(result) {
  const plan = result?.delivery_plan;
  const delivery = plan?.delivery;
  if (plan?.complete !== true || plan.exportable !== true || !Array.isArray(plan.tanks)
      || !plan.tanks.length || !Array.isArray(plan.ingredients)
      || plan.ingredients.some(item => item.assignment === "separate" || item.assignment === "direct")
      || delivery?.direct_liquid_liters !== 0) return null;
  const positive = n => typeof n === "number" && Number.isFinite(n) && n > 0;
  if (!positive(delivery.carrier_water_liters) || !positive(plan.liters) || !positive(delivery.stock_injected_liters)) return null;
  const values = { carrier_liters: delivery.carrier_water_liters };
  let total = 0;
  for (const tank of plan.tanks) {
    const key = "dose_" + tank.id + "_liters";
    if (!/^[A-L]$/.test(tank.id) || !positive(tank.dose_ml) || Object.prototype.hasOwnProperty.call(values, key)) return null;
    values[key] = tank.dose_ml / 1000;
    total += values[key];
  }
  const close = (a,b) => Math.abs(a-b) <= Math.max(1e-9, Math.abs(b)*1e-10);
  if (!close(total, delivery.stock_injected_liters) || !close(total+values.carrier_liters,plan.liters)) return null;
  return numericDocument(values,"agrinest.injection.numeric.v1","values");
}
