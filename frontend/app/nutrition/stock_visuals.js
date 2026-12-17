import { roundDisplaySignificant } from "../formatting.js";
import { pairedValueBars, reportVisuals } from "./nutrition_visuals.js";
const numeric = value => Number.isFinite(value) && value >= 0 ? value : null;

export function renderTankPreparationVisual(card, tank, t) {
  // Prepared recipe litres are not a physical sensor reading. No level % is inferred.
  const row = { name: tank.id, values: [numeric(tank.liters), numeric(tank.available_liters)] };
  reportVisuals(card, [pairedValueBars(t("stock.preparedAvailable"), [row], [t("stock.volume"), t("stock.preparedAvailable")], value => roundDisplaySignificant(value, 6).toString(), "L")]);
}
