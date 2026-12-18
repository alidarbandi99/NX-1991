import { formatLocalizedNumber } from "../formatting.js";
import { createCanvasContext, captureJpeg, paperPalette } from "../graphics.js";
import { loadReportTypography, wrapParagraph } from "../typography.js";
import { localeDirection } from "../../i18n/runtime.js";
import { byteSequence } from "../download.js";

const width = 1240, height = 1754;

// Tissue diagnoses consist of heading, evidence and interpretation lines.
export async function textReportPdf(text, locale) {
  const rtl = localeDirection(locale) === "rtl";
  const colors = paperPalette(), type = await loadReportTypography(rtl);
  const pages = [];
  const margin = 84, x = rtl ? width - margin : margin;
  let ctx = createCanvasContext(width, height, colors.background);
  ctx.font = type.body;
  const lines = text.split("\n").flatMap(para => para.trim()
    ? wrapParagraph(ctx, para, width - 2 * margin) : [null]);
  let cursor = 0;
  do {
    if (cursor) ctx = createCanvasContext(width, height, colors.background);
    ctx.direction = rtl ? "rtl" : "ltr";
    ctx.fillStyle = colors.accent;
    ctx.fillRect(margin, 54, width - 2 * margin, 5);
    ctx.font = type.body;
    ctx.textAlign = rtl ? "right" : "left";
    ctx.fillStyle = colors.text;
    let y = 112;
    while (cursor < lines.length) {
      const line = lines[cursor];
      if (line !== null && y > 112 && y > height - margin - type.lineHeight) break;
      cursor++;
      if (line !== null) ctx.fillText(line, x, y);
      y += line === null ? type.lineHeight / 2 : type.lineHeight;
    }
    ctx.font = type.pageNumber;
    ctx.fillStyle = colors.accent;
    ctx.textAlign = "center";
    ctx.fillText(formatLocalizedNumber(pages.length + 1, locale, {useGrouping:false}), width / 2, height - 50);
    pages.push(await captureJpeg(ctx, 0.93));
  } while (cursor < lines.length);

  const output = byteSequence();
  output.append("%PDF-1.4\n");
  const objects = [
    ["<< /Type /Catalog /Pages 2 0 R >>"],
    ["<< /Type /Pages /Count " + pages.length + " /Kids [" +
      pages.map((_, i) => (4 + 2 * i) + " 0 R").join(" ") + "] >>"],
  ];
  const paint = "q 595 0 0 842 0 0 cm /Tissue Do Q\n";
  objects.push(["<< /Length " + paint.length + " >>\nstream\n", paint, "endstream"]);
  for (const page of pages) {
    const image = objects.length + 2;
    objects.push(["<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 3 0 R " +
      "/Resources << /XObject << /Tissue " + image + " 0 R >> >> >>"]);
    objects.push(["<< /Type /XObject /Subtype /Image /ColorSpace /DeviceRGB /BitsPerComponent 8 " +
      "/Width " + page.width + " /Height " + page.height + " /Filter /DCTDecode /Length " +
      page.jpeg.byteLength + " >>\nstream\n", page.jpeg, "\nendstream"]);
  }
  const offsets = [0, ...output.appendRecords(objects, " 0 obj\n", "\nendobj\n")];
  const xref = output.append("xref\n0 " + offsets.length + "\n0000000000 65535 f \n");
  for (const offset of offsets.slice(1)) output.append(String(offset).padStart(10, "0"), " 00000 n \n");
  output.append("trailer\n<< /Size " + offsets.length + " /Root 1 0 R >>\nstartxref\n" + xref + "\n%%EOF\n");
  return output.blob("application/pdf");
}
