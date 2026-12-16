// Public entry points for the climate feature; all implementation lives in this directory.
export { mountClimateWorkspace } from "./climate_workspace.js";
export { climateJournalPoints } from "./climate_visuals.js";

export { climateDetailKeys, climateNavigationEvents, setClimateModuleView } from "./climate_routes.js";
export { readLatestClimateReading } from "./report_archive.js";
export { readClimateDayV1, climateVpdStatusV1 } from "./climate_shared_context.js";
