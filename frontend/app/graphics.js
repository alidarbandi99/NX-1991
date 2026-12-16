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
