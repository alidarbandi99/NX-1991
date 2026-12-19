// OWNER: industrial. Private, dependency-free archive of a non-executable injection draft and the
// request that produced it. No import from nutrition or any other owner: the draft is supplied by
// the caller as plain data and is validated here against the industrial draft contract.
const key = "horticalc.industrial.injection_archive.v1";
const fingerprint = /^[0-9a-f]{64}$/;
const flowBases = new Set(["carrier", "final"]);
const pumpNumbers = ["min_flow_l_per_h", "max_flow_l_per_h", "calibrated_pressure_bar", "available_liters"];

const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const isNumber = (value) => typeof value === "number" && Number.isFinite(value);

// Malformed evidence stays distinct from optional readings that are simply absent (null/undefined).
export function invalidInjectionNumericField(request) {
  if (!isObject(request)) return "request";
  if (!isNumber(request.flow_l_per_h)) return "flow_l_per_h";
  const simultaneous = request.simultaneous_max_flow_l_per_h;
  if (simultaneous != null && !isNumber(simultaneous)) return "simultaneous_max_flow_l_per_h";
  const pumps = request.pumps ?? {};
  if (!isObject(pumps)) return "pumps";
  for (const [channel, pump] of Object.entries(pumps)) {
    if (!isObject(pump)) return channel;
    for (const field of pumpNumbers) {
      if (pump[field] != null && !isNumber(pump[field])) return `${channel} · ${field}`;
    }
  }
  return null;
}

function validRequest(request) {
  if (!isObject(request) || !flowBases.has(request.flow_basis) || !(request.flow_l_per_h > 0)) return false;
  if (request.pumps !== undefined && !isObject(request.pumps)) return false;
  for (const [channel, pump] of Object.entries(request.pumps ?? {})) {
    if (channel === "main" || !isObject(pump)) return false;
  }
  return invalidInjectionNumericField(request) === null;
}

function validEquipment(descriptor) {
  if (descriptor === undefined) return true;
  return isObject(descriptor) && isObject(descriptor.profile) && fingerprint.test(descriptor.fingerprint ?? "")
    && descriptor.hardware_command !== true;
}

// The draft is evidence for operator review only; it can never carry execution authority.
function validDraft(draft) {
  return isObject(draft) && draft.schema === "agrinest.injection-targets" && draft.schema_version === 1
    && draft.hardware_command === false && draft.authorization === "not_authorized"
    && draft.requires_operator_review === true
    && fingerprint.test(draft.preparation_fingerprint ?? "") && fingerprint.test(draft.draft_fingerprint ?? "")
    && validEquipment(draft.equipment_profile);
}

export function readInjectionArchive(storage = globalThis.localStorage) {
  try {
    const raw = storage?.getItem(key);
    if (raw == null) return null;
    const saved = JSON.parse(raw);
    return isObject(saved) && saved.version === 1 && validRequest(saved.request) && validDraft(saved.draft)
      ? { version: 1, request: saved.request, draft: saved.draft } : null;
  } catch { return null; }
}

export function saveInjectionArchive(request, draft, storage = globalThis.localStorage) {
  if (!storage || !validRequest(request) || !validDraft(draft)) return false;
  try {
    storage.setItem(key, JSON.stringify({ version: 1, request, draft }));
    return true;
  } catch { return false; }
}

// A restored draft applies only while the identical preparation and draft fingerprints are current.
export function matchesInjectionArchive(saved, draft) {
  return Boolean(saved) && validDraft(saved.draft) && validDraft(draft)
    && saved.draft.preparation_fingerprint === draft.preparation_fingerprint
    && saved.draft.draft_fingerprint === draft.draft_fingerprint;
}
