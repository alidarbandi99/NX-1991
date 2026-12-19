import { formatLocalizedNumber } from "../formatting.js";
import { createCanvasContext, captureJpeg, paperPalette } from "../graphics.js";
import { loadReportTypography, wrapParagraph } from "../typography.js";
import { localeDirection } from "../../i18n/runtime.js";
import { byteSequence } from "../download.js";

const width = 1240, height = 1754;

export async function industrialReportPdf(text, locale) {
  const rtl = localeDirection(locale) === "rtl";
  const colors = paperPalette();
  const typography = await loadReportTypography(rtl);
  const margin=84,lineHeight=typography.lineHeight,pages=[];
  let ctx,y;
  function start() {
    ctx = createCanvasContext(width, height, colors.background);
    ctx.fillStyle=colors.accent;ctx.fillRect(margin,54,width-2*margin,5);
    ctx.fillStyle=colors.text;ctx.font=typography.body;ctx.direction=rtl?"rtl":"ltr";ctx.textAlign=rtl?"right":"left";y=112;
  }
  async function finish() {
    ctx.fillStyle=colors.accent;ctx.font=typography.pageNumber;ctx.textAlign="center";ctx.fillText(formatLocalizedNumber(pages.length+1, locale, {useGrouping:false}),width/2,height-50);
    pages.push(await captureJpeg(ctx, 0.93));
  }
  async function write(line) {
    if(y>height-margin-lineHeight) {await finish();start();}
    ctx.fillText(line,rtl?width-margin:margin,y);y+=lineHeight;
  }
  start();
  for (const para of text.split("\n")) {
    if (!para.trim()) { y += lineHeight / 2; continue; }
    for (const line of wrapParagraph(ctx, para, width - 2 * margin)) await write(line);
  }
  await finish();

  const output = byteSequence();
  output.append("%PDF-1.4\n");
  const objects = [
    ["<< /Type /Catalog /Pages 2 0 R >>"],
    ["<< /Type /Pages /Count " + pages.length + " /Kids [" +
      pages.map((_, i) => (4 + 2 * i) + " 0 R").join(" ") + "] >>"],
  ];
  const paint = "q 595 0 0 842 0 0 cm /Industrial Do Q\n";
  objects.push(["<< /Length " + paint.length + " >>\nstream\n", paint, "endstream"]);
  for (const page of pages) {
    const image = objects.length + 2;
    objects.push(["<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 3 0 R " +
      "/Resources << /XObject << /Industrial " + image + " 0 R >> >> >>"]);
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
