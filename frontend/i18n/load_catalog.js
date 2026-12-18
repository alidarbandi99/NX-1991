// Only the absence of the requested owner is optional. A broken import
// inside an installed translation bank must still surface at startup.
export async function loadCatalog(path, namespace = false) {
  const url = new URL(path, import.meta.url);
  try {
    const module = await import(url.href);
    return namespace ? module : module.default;
  } catch (error) {
    if (error.code === "ERR_MODULE_NOT_FOUND" && error.url === url.href) return {};
    if (["http:", "https:"].includes(url.protocol)) {
      const probe = await fetch(url);
      if (probe.status === 404) return {};
    }
    throw error;
  }
}
