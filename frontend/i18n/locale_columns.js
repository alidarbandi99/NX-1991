// Column order is part of the reference data format, independent of menu order.
export const columns = Object.freeze(["en", "fa", "de", "es", "nl", "zh"]);

// Domain dictionaries are optional composition inputs, never startup requirements.
export async function optionalTranslationModule(path) {
  try { return await import(path); }
  catch (error) {
    if (error?.code === "ERR_MODULE_NOT_FOUND" || (error instanceof TypeError && /failed to fetch dynamically imported module|importing a module script failed|error loading dynamically imported module|load failed/i.test(error.message))) return {};
    throw error;
  }
}
