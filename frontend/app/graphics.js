const ns = "http://www.w3.org/2000/svg";

export function svgNode(tag, attrs = {}, parent, text) {
  const node = document.createElementNS(ns, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  if (text !== undefined) node.textContent = text;
  if (parent) parent.append(node);
  return node;
}

/** Summarize all finite readings without argument-list limits. */
export function finiteStatistics(values) {
  let count = 0, sum = 0, min = Infinity, max = -Infinity;
  for (const value of values) {
    if (!Number.isFinite(value)) continue;
    count += 1;
    sum += value;
    min = Math.min(min, value);
    max = Math.max(max, value);
  }
  return count ? { count, mean: sum / count, min, max } : { count: 0, mean: null, min: null, max: null };
}

export function appendDeleteIcon(parent) {
  const icon = svgNode("svg", {
    width: 20, height: 20, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor",
    "stroke-width": 1.8, "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": true,
  }, parent);
  svgNode("path", { d: "M3 6h18M9 6V4h6v2M5 6l1 14h12l1-14M10 10v6M14 10v6" }, icon);
}

export function paperPalette() {
  const style = window.getComputedStyle(document.documentElement);
  const color = name => {
    const value = style.getPropertyValue("--ag-paper-" + name).trim();
    if (!value) throw new Error("Missing report color: " + name);
    return value;
  };
  return Object.fromEntries([
    "background", "ink", "rule", "heading", "low", "low-bg", "high", "high-bg", "ok-bg",
    "neutral", "neutral-bg", "accent", "text", "band", "row",
  ].map(name => [name, color(name)]));
}

export function createCanvasContext(width, height, background) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, width, height);
  return ctx;
}

export async function captureJpeg(ctx, quality) {
  const { canvas } = ctx;
  const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/jpeg", quality));
  if (!blob) throw new Error("JPEG encoding failed");
  return { width: canvas.width, height: canvas.height, jpeg: new Uint8Array(await blob.arrayBuffer()) };
}

// Geometry only. Callers choose angles, colors, data intervals and their meaning.
export function circularArcPath(cx, cy, radius, start, end) {
  return "M" + (cx + radius * Math.cos(start)) + " " + (cy - radius * Math.sin(start))
    + " A" + radius + " " + radius + " 0 0 1 " + (cx + radius * Math.cos(end)) + " " + (cy - radius * Math.sin(end));
}

// Reusable shape drawing; callers supply geometry and colors, never measurements.
export function drawRectAndMarker(graph, rect, marker) {
  svgNode("rect", rect, graph);
  svgNode("circle", marker, graph);
}

export function drawArc(graph, cx, cy, radius, from, to, attributes) {
  return svgNode("path", { d: circularArcPath(cx, cy, radius, from, to), ...attributes }, graph);
}
