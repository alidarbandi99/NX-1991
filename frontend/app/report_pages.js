const encoder = new globalThis.TextEncoder();
const bytes = s => encoder.encode(s);
export function jpegPagesPdf(pages) {
  const chunks=[], offsets=[0]; let length=0;
  function append(value) { const data=typeof value==="string"?bytes(value):value;chunks.push(data);length+=data.length; }
  function object(id, parts) { offsets[id]=length;append(id+" 0 obj\n");for(const p of parts) append(p);append("\nendobj\n"); }
  append("%PDF-1.4\n");
  object(1,["<< /Type /Catalog /Pages 2 0 R >>"]);
  object(2,[`<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_,i)=>`${3+i*3} 0 R`).join(" ")}] >>`]);
  pages.forEach(({width,height,jpeg},i)=>{
    const id=3+i*3, code="q 595 0 0 842 0 0 cm /Im0 Do Q\n";
    object(id,[`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Im0 ${id+1} 0 R >> >> /Contents ${id+2} 0 R >>`]);
    object(id+1,[`<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`,jpeg,"\nendstream"]);
    object(id+2,[`<< /Length ${bytes(code).length} >>\nstream\n${code}endstream`]);
  });
  const xref=length;append(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
  for(let i=1;i<offsets.length;i++) append(String(offsets[i]).padStart(10,"0")+" 00000 n \n");
  append(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(chunks,{type:"application/pdf"});
}

export const pageWidth = 1240;
export const pageHeight = 1754;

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

export function createReportPage(paper) {
  const canvas = document.createElement("canvas");
  canvas.width = pageWidth;
  canvas.height = pageHeight;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, pageWidth, pageHeight);
  return ctx;
}

export async function capturePage(ctx, quality) {
  const { canvas } = ctx;
  const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/jpeg", quality));
  if (!blob) throw new Error("PDF page rendering failed");
  return { width: canvas.width, height: canvas.height, jpeg: new Uint8Array(await blob.arrayBuffer()) };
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
