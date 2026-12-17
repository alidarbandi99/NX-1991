// Canvas and PDF use the same font families as the application stylesheet.
export function reportFontFamily(style, rtl) {
  return style.getPropertyValue(rtl ? "--ag-font-fa" : "--ag-font-latin").trim() || style.fontFamily;
}

function paperType(style, name) {
  const value = style.getPropertyValue("--ag-paper-type-" + name).trim();
  if (!value) throw new Error("Missing report typography: " + name);
  return value;
}

export async function loadReportFontFamily(rtl) {
  const style = window.getComputedStyle(document.documentElement);
  const family = reportFontFamily(style, rtl);
  if (document.fonts) {
    await document.fonts.load(paperType(style, "body") + " " + family);
    await document.fonts.ready;
  }
  return family;
}

export function canvasLabelFont(style, sizeToken) {
  return `${style.getPropertyValue(sizeToken).trim()} ${style.fontFamily}`;
}

// Canvas cannot resolve CSS custom properties in ctx.font; resolve them at the shared boundary.
export async function loadReportTypography(rtl) {
  const family = await loadReportFontFamily(rtl);
  const style = window.getComputedStyle(document.documentElement);
  const font = name => paperType(style, name) + " " + family;
  const leading = name => Number.parseFloat(paperType(style, name));
  return {
    body: font("body"), pageNumber: font("page-number"), lineHeight: leading("leading"),
    table: font("table"), tablePageNumber: font("table-page-number"),
    tableBody: font("table-body"), tableHeading: style.getPropertyValue("--ag-type-weight-bold").trim() + " " + font("table-heading"),
    tableLineHeight: leading("table-leading"), tableBodyLineHeight: leading("table-body-leading"),
  };
}

export function wrapParagraph(ctx, paragraph, max) {
  const lines = [];
  let line = "";
  for (const word of paragraph.split(/\s+/)) {
    const next = line ? line + " " + word : word;
    if (ctx.measureText(next).width <= max) { line = next; continue; }
    if (line) { lines.push(line); line = ""; }
    for (const char of word) {
      if (ctx.measureText(line + char).width > max) { lines.push(line); line = ""; }
      line += char;
    }
  }
  if (line) lines.push(line);
  return lines;
}
