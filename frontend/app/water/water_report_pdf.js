import { formatLocalizedNumber } from "../formatting.js";
import { createCanvasContext, captureJpeg, paperPalette } from "../graphics.js";
import { loadReportTypography, wrapParagraph } from "../typography.js";
import { localeDirection } from "../../i18n/runtime.js";
import { byteSequence } from "../download.js";

const width = 1240, height = 1754;

// Snapshot measurement columns before asynchronous font loading or a change of sample.
export async function waterReportPdf(root, locale) {
  const snapshot = root.cloneNode(true);
  const rtl = localeDirection(locale) === "rtl";
  const palette = paperPalette(), type = await loadReportTypography(rtl);
  const margin = 64, span = width - 2 * margin;
  const pages = [];
  const tones = {
    header: [palette.heading, palette.background],
    low: [palette["low-bg"], palette.low], high: [palette["high-bg"], palette.high],
    ok: [palette["ok-bg"], palette.heading], neutral: [palette["neutral-bg"], palette.neutral],
  };
  let ctx, y;
  async function nextPage(last = false) {
    if (ctx) {
      ctx.fillStyle = palette.heading;
      ctx.font = type.tablePageNumber;
      ctx.textAlign = "center";
      ctx.fillText(formatLocalizedNumber(pages.length + 1, locale, {useGrouping:false}), width / 2, height - 30);
      pages.push(await captureJpeg(ctx, 0.94));
    }
    if (!last) {
      ctx = createCanvasContext(width, height, palette.background);
      ctx.direction = rtl ? "rtl" : "ltr";
      ctx.textAlign = rtl ? "right" : "left";
      y = margin;
    }
  }
  const lines = (text, available) => text.split("\n").flatMap(para => {
    const wrapped = wrapParagraph(ctx, para, available);
    return wrapped.length ? wrapped : [""];
  });
  async function measurements(table) {
    const widths = [.25, .17, .13, .16, .13, .16].map(f => f * span);
    ctx.font = type.table;
    const rows = Array.from(table.rows, row => {
      const cells = Array.from(row.cells, (cell, i) => lines(cell.textContent, widths[i] - 18));
      const size = Math.max(...cells.map(cell => cell.length)) * type.tableLineHeight + 14;
      return { cells, size, tone: row.dataset.tone || "header" };
    });
    function paintRow({ cells, size, tone }) {
      const [bg, ink] = tones[tone] || tones.neutral;
      let edge = rtl ? width - margin : margin;
      cells.forEach((cell, i) => {
        const w = widths[i], left = rtl ? edge - w : edge;
        const tinted = tone === "header" || i === 1 || i === 5;
        ctx.fillStyle = tinted ? bg : palette.background;
        ctx.fillRect(left, y, w, size);
        ctx.strokeStyle = palette.rule;
        ctx.strokeRect(left, y, w, size);
        ctx.fillStyle = tinted ? ink : palette.ink;
        cell.forEach((line, j) => ctx.fillText(line, rtl ? left + w - 9 : left + 9, y + (j + 1) * type.tableLineHeight));
        edge += rtl ? -w : w;
      });
      y += size;
    }
    for (const row of rows) {
      if (y + row.size > height - margin) {
        await nextPage();
        ctx.font = type.table;
        if (row !== rows[0]) paintRow(rows[0]);
      }
      paintRow(row);
    }
    y += 24;
  }
  await nextPage();
  for (const block of snapshot.children) {
    if (block.dataset.reportBreak === "before" && y > margin) await nextPage();
    const table = block.querySelector("table");
    if (table) { await measurements(table); continue; }
    const heading = block.matches("h2,h3");
    const font = heading ? type.tableHeading : type.tableBody;
    const text = block.classList.contains("lab-doc-meta")
      ? Array.from(block.children, field => field.textContent).join("\n") : block.textContent;
    if (heading && y + 85 > height - margin) await nextPage();
    ctx.font = font;
    for (const line of lines(text, span)) {
      if (y + type.tableBodyLineHeight > height - margin) await nextPage();
      ctx.font = font;
      ctx.fillStyle = heading ? palette.heading : palette.ink;
      ctx.fillText(line, rtl ? width - margin : margin, y + type.tableLineHeight);
      y += type.tableBodyLineHeight;
    }
    y += 12;
  }
  await nextPage(true);

  const output = byteSequence();
  output.append("%PDF-1.4\n");
  const objects = [
    ["<< /Type /Catalog /Pages 2 0 R >>"],
    ["<< /Type /Pages /Count " + pages.length + " /Kids [" +
      pages.map((_, i) => (4 + 2 * i) + " 0 R").join(" ") + "] >>"],
  ];
  const paint = "q 595 0 0 842 0 0 cm /Water Do Q\n";
  objects.push(["<< /Length " + paint.length + " >>\nstream\n", paint, "endstream"]);
  for (const page of pages) {
    const image = objects.length + 2;
    objects.push(["<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 3 0 R " +
      "/Resources << /XObject << /Water " + image + " 0 R >> >> >>"]);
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
