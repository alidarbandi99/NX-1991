import { loadCatalog } from "./load_catalog.js";
const [messages] = await Promise.all([
  loadCatalog("./climate/climate_ui_catalog.js"),
]);
// Compatibility entry point for the central six-language catalogue.
export default messages;
