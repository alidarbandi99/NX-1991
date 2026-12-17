// Compatibility entry point for the central six-language catalogue.
import { optionalTranslationModule } from "./locale_columns.js";
const { default: messages = {} } = await optionalTranslationModule("../app/climate/climate_ui_catalog.js");
export default messages;
