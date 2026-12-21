// Mirrors lazy owner activation for integration tests without importing private owners into the production shell.
import { prepareLocale, supportedLocales } from "../../frontend/i18n/runtime.js";
import { prepareCatalog as nutrition } from "../../frontend/i18n/nutrition/i18n_register.js";
import { prepareCatalog as industrial } from "../../frontend/i18n/industrial/i18n_register.js";
import "../../frontend/i18n/atlas/i18n_register.js";
import "../../frontend/i18n/climate/i18n_register.js";
import "../../frontend/i18n/dashboard/i18n_register.js";
import "../../frontend/i18n/settings/i18n_register.js";
import "../../frontend/i18n/soil/i18n_register.js";
import "../../frontend/i18n/tissue/i18n_register.js";
import "../../frontend/i18n/water/i18n_register.js";
await Promise.all([nutrition(), industrial()]);
await Promise.all(supportedLocales.map(prepareLocale));
