// One authoritative, validated reading for the entire climate feature.
// A revision rejects late replies; an identical save must not erase other tool results.
export function createClimateSession() {
  let report = null, revision = 0, signature = null;
  const listeners = new Set();
  const publish = () => { for (const listener of listeners) listener(report?.reading ?? null); };
  return {
    get report() { return report; },
    get revision() { return revision; },
    invalidate() {
      revision++;
      if (report === null) return;
      report = null;
      signature = null;
      publish();
    },
    matches(input) { return report !== null && signature === JSON.stringify(input); },
    accept(expected, input, next) {
      if (expected !== revision) return false;
      const nextSignature = JSON.stringify(input);
      const changed = report === null || signature !== nextSignature;
      report = next;
      signature = nextSignature;
      if (changed) publish();
      return true;
    },
    subscribe(listener) {
      listeners.add(listener);
      listener(report?.reading ?? null);
      return () => listeners.delete(listener);
    },
  };
}
