import { stockScientificContract } from "../stock_scientific_contract.js";
export { finiteWithinScientificBounds } from "../stock_scientific_contract.js";
export const solutionBounds = Object.freeze({
  temperature: stockScientificContract.temperature,
  solutionFields: stockScientificContract.solutionFields,
});
