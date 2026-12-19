// The single product API in a local Python runtime. Never sends API requests to a host.
const asset = (path) => new URL("../" + path, import.meta.url).href;
let boot;
let queue = Promise.resolve();
let storageFailed = false;
const loadedOptionalPackages = new Set();

// The shell knows only its own two constant reads. Every owner declares its
// audited constant GET paths (IMMUTABLE_READS in its API registration) and the
// runtime adds them after start-up. Unknown paths and every mutation retain the
// original durability barrier.
const immutableReads = new Set(["/health", "/schema/units"]);

// A declaration is accepted only as a whole: a malformed, repeated or already declared path rejects
// the entire batch, so a faulty owner can never widen the set of reads that skip the barrier.
const immutablePath = /^\/(?:[A-Za-z0-9._~-]+(?:\/[A-Za-z0-9._~-]+)*)?$/;

export function declareImmutableReads(paths) {
  if (!Array.isArray(paths)) throw new TypeError("Immutable read declaration must be a list");
  const batch = new Set();
  for (const path of paths) {
    if (typeof path !== "string" || !immutablePath.test(path) || path.split("/").some(part => part === "." || part === "..")) {
      throw new TypeError("Invalid immutable read path: " + String(path));
    }
    if (batch.has(path) || immutableReads.has(path)) throw new Error("Duplicate immutable read path: " + path);
    batch.add(path);
  }
  for (const path of batch) immutableReads.add(path);
}

export function requiresPersistence(method, path) {
  return method !== "GET" || !immutableReads.has(path);
}


function sync(runtime, populate) {
  return new Promise((resolve, reject) => {
    runtime.FS.syncfs(populate, (error) => error ? reject(error) : resolve());
  });
}

// Yield between boot phases when the same runtime runs on the iOS UI thread.
const yieldBoot = () => new Promise(resolve => setTimeout(resolve, 0));

async function start() {
  const started = globalThis.performance.now();
  console.info("P0_RUNTIME: load interpreter and bundled assets");
  const interpreter = import(asset("pyodide/pyodide.mjs")).then(({ loadPyodide }) =>
    loadPyodide({ indexURL: asset("pyodide/") }));
  const [runtime, manifest, archiveBytes] = await Promise.all([
    interpreter.then(async runtime => {
      console.info("P0_RUNTIME: load scientific libraries");
      await runtime.loadPackage(["pyyaml", "micropip", "cryptography"]);
      return runtime;
    }),
    fetch(asset("runtime-wheels.json")).then(response => {
      if (!response.ok) throw new Error("Missing packaged API dependencies");
      return response.json();
    }),
    fetch(asset("product.zip")).then(response => {
      if (!response.ok) throw new Error("Missing packaged product source");
      return response.arrayBuffer();
    }),
  ]);
  globalThis.performance?.mark?.("agrinest:pyodide-ready");
  await yieldBoot();
  const wheelUrls = manifest.map((name) => asset("wheels/" + name));
  // micropip 0.11.1 rejects capacitor:// wheel URLs. Fetch the exact
  // bundled wheels through WKWebView and use micropip's supported emfs scheme.
  const stagedWheels = [];
  if (new URL(asset("wheels/")).protocol === "capacitor:") {
    runtime.FS.mkdir("/p0-local-wheels");
    for (let offset = 0; offset < manifest.length; offset += 4) {
      const batch = manifest.slice(offset, offset + 4);
      const bytes = await Promise.all(batch.map(async (name, index) => {
        const response = await fetch(wheelUrls[offset + index]);
        if (!response.ok) throw new Error("Missing packaged wheel: " + name);
        return new Uint8Array(await response.arrayBuffer());
      }));
      for (const [index, name] of batch.entries()) {
        const path = "/p0-local-wheels/" + name;
        runtime.FS.writeFile(path, bytes[index]);
        stagedWheels.push(path);
        wheelUrls[offset + index] = "emfs://" + path;
      }
      await yieldBoot();
    }
  }
  console.info("P0_RUNTIME: install pinned API dependencies");
  const urls = runtime.toPy(wheelUrls);
  runtime.globals.set("local_wheel_urls", urls);
  try {
    await runtime.runPythonAsync("import micropip\nawait micropip.install(local_wheel_urls, deps=False)");
  } finally {
    runtime.globals.delete("local_wheel_urls");
    urls.destroy();
    for (const path of stagedWheels) runtime.FS.unlink(path);
    if (stagedWheels.length) runtime.FS.rmdir("/p0-local-wheels");
  }
  await yieldBoot();
  console.info("P0_RUNTIME: unpack original application");
  runtime.unpackArchive(archiveBytes, "zip", { extractDir: "/product" });
  runtime.FS.mkdir("/product/user");
  runtime.FS.mount(runtime.FS.filesystems.IDBFS, {}, "/product/user");
  console.info("P0_RUNTIME: reopen persistent data");
  await sync(runtime, true);
  await yieldBoot();
  console.info("P0_RUNTIME: initialize FastAPI");
  await runtime.runPythonAsync(`
import sys
sys.path.insert(0, "/product")
sys.path.insert(0, "/product/src")
from functools import partial
from api.app import app
from api.science_modules import local_runtime_packages_for, local_immutable_reads
from api.browser_transport import initialize, dispatch as dispatch_asgi
initialize()
# The worker owns a single application lifetime, including all registered routers.
application_lifetime = app.router.lifespan_context(app)
await application_lifetime.__aenter__()
dispatch = partial(dispatch_asgi, app)
`);
  const declaredReads = runtime.globals.get("local_immutable_reads");
  try { declareImmutableReads(JSON.parse(declaredReads())); } finally { declaredReads.destroy(); }
  await sync(runtime, false);
  console.info("P0_RUNTIME: ready; startup_ms=" + Math.round(globalThis.performance.now() - started));
  globalThis.performance?.mark?.("agrinest:local-api-ready");
  return runtime;
}

export function localEngineRequest(method, path, body = "") {
  const operation = queue.then(async () => {
    if (storageFailed) throw new Error("Local storage failed; reopen the app before continuing.");
    boot ||= start().catch((error) => { console.error("Local runtime initialization failed", error); throw error; });
    const runtime = await boot;
    const packagesFor = runtime.globals.get("local_runtime_packages_for");
    try {
      const packages = JSON.parse(packagesFor(method, path)).filter(name => !loadedOptionalPackages.has(name));
      if (packages.length) {
        globalThis.performance?.mark?.("agrinest:optional-packages-start");
        await runtime.loadPackage(packages);
        for (const name of packages) loadedOptionalPackages.add(name);
        globalThis.performance?.mark?.("agrinest:optional-packages-ready");
      }
    } finally { packagesFor.destroy(); }
    const dispatch = runtime.globals.get("dispatch");
    try {
      const result = await dispatch(method, path, body);
      // Keep the durability barrier for every route except the explicitly
      // audited immutable reads. Startup already persisted initialization.
      if (requiresPersistence(method, path)) {
        try {
          await sync(runtime, false);
        } catch (error) {
          storageFailed = true;
          throw error;
        }
      }
      return JSON.parse(result);
    } finally {
      dispatch.destroy();
    }
  });
  queue = operation.catch(() => {});
  return operation;
}
