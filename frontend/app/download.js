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
