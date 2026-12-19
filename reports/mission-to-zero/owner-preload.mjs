// Test setup only: reproduce explicit registration before testing owner controls.
import { readdir } from "node:fs/promises";
import { prepareOwnerCatalog } from "../../frontend/app/science_modules.js";
import { supportedLocales, prepareLocale } from "../../frontend/i18n/runtime.js";
const root = new URL("../../frontend/i18n/", import.meta.url);
for (const dir of await readdir(root, {withFileTypes:true})) {
  if (dir.isDirectory()) {
    const url = new URL(dir.name + "/i18n_register.js", root);
    try { await prepareOwnerCatalog(url); }
    catch (error) { if (error.code !== "ERR_MODULE_NOT_FOUND" || error.url !== url.href) throw error; }
  }
}
for (const locale of supportedLocales) await prepareLocale(locale);
