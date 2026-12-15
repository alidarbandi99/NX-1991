// Canvas and PDF use the same font families as the application stylesheet.
export function reportFontFamily(style, rtl) {
  return style.getPropertyValue(rtl ? "--ag-font-fa" : "--ag-font-latin").trim() || style.fontFamily;
}

export async function loadReportFontFamily(rtl) {
  const family = reportFontFamily(window.getComputedStyle(document.documentElement), rtl);
  if (document.fonts) {
    await document.fonts.load("26px " + family);
    await document.fonts.ready;
  }
  return family;
}
