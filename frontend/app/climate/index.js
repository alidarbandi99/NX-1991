// OWNER LAW — MODULE REMOVABILITY (AGENTS.md): every function must preserve other domains when this domain or its UI is physically removed. Cross-domain runtime coupling is forbidden; violations block acceptance.
// Public entry points for the climate feature; all implementation lives in this directory.
export { mountClimateWorkspace } from "./climate_workspace.js";
export { climateJournalPoints } from "./climate_visuals.js";

export { climateDetailKeys, climateNavigationEvents, setClimateModuleView } from "./climate_routes.js";
export { readLatestClimateReading } from "./report_archive.js";
export { readClimateDayV1, climateVpdStatusV1 } from "./climate_shared_context.js";
