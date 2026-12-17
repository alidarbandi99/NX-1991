// All exports release their object URL, including when the host rejects a click.
export function downloadBlob(blob, filename, { attach = false } = {}) {
  const url = window.URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  try {
    anchor.href = url;
    anchor.download = filename;
    if (attach) document.body.append(anchor);
    anchor.click();
  } finally {
    if (attach) anchor.remove();
    window.setTimeout(() => window.URL.revokeObjectURL(url), 1000);
  }
}

export function downloadJson(data, filename, options) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  downloadBlob(blob, filename, options);
}

export function downloadText(text, filename) {
  if (typeof text !== "string" || !text.trim()) return;
  downloadBlob(new Blob([text], { type: "text/plain;charset=utf-8" }), filename);
}

// Data-neutral assembly of UTF-8 fragments and binary chunks, preserving byte offsets.
export function byteSequence() {
  const chunks = [];
  const encoder = new TextEncoder();
  let length = 0;
  return {
    append(...parts) {
      const start = length;
      for (const part of parts) {
        const bytes = typeof part === "string" ? encoder.encode(part) : part;
        chunks.push(bytes);
        length += bytes.byteLength;
      }
      return start;
    },
    appendRecords(records, prefix, suffix) {
      return records.map((parts, index) => this.append(String(index + 1), prefix, ...parts, suffix));
    },
    blob(type) { return new Blob(chunks, { type }); },
  };
}
