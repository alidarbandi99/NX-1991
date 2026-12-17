// Offline PDF export with Unicode shaping by the browser canvas. The text report
// remains available separately for searchable/copyable content.
import { loadReportTypography } from "../typography.js";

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
const width = pageWidth, height = pageHeight;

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

export async function makeTextPagesPdf(text,rtl,content) {
  const colors = paperPalette();
  const typography = await loadReportTypography(rtl);
  const margin=84,lineHeight=typography.lineHeight,pages=[];
  let ctx,y;
  function start() {
    ctx = createReportPage(colors.background);
    ctx.fillStyle=colors.accent;ctx.fillRect(margin,54,width-2*margin,5);
    ctx.fillStyle=colors.text;ctx.font=typography.body;ctx.direction=rtl?"rtl":"ltr";ctx.textAlign=rtl?"right":"left";y=112;
  }
  async function finish() {
    ctx.fillStyle=colors.accent;ctx.font=typography.pageNumber;ctx.textAlign="center";ctx.fillText(String(pages.length+1),width/2,height-50);
    pages.push(await capturePage(ctx, 0.93));
  }
  async function write(line) {
    if(y>height-margin-lineHeight) {await finish();start();}
    ctx.fillText(line,rtl?width-margin:margin,y);y+=lineHeight;
  }
  start();
  function band(title) {
    ctx.fillStyle=colors.accent;ctx.fillRect(margin,y-32,width-2*margin,52);
    ctx.fillStyle=colors.background;ctx.fillText(title,rtl?width-margin-16:margin+16,y+3,width-2*margin-32);
    ctx.fillStyle=colors.text;y+=60;
  }
  const blocks=content ?? text.split("\n");
  for(const para of blocks) {
    if(para.heading!=null) {
      if(y>height-margin-240){await finish();start();}
      y+=12;band(para.heading);continue;
    }
    if(para.cells) {
      const [leftCell,rightCell]=para.cells;
      const labels=leftCell.split("\n");
      if(y+labels.length*lineHeight+10>height-margin){await finish();start();band(para.scope);}
      ctx.fillStyle=para.header?colors.band:colors.row;
      ctx.fillRect(margin,y-28,width-2*margin,labels.length*lineHeight+6);
      ctx.fillStyle=colors.text;
      ctx.textAlign=rtl?"left":"right";
      ctx.fillText(rightCell,rtl?margin+14:width-margin-14,y,310);
      ctx.textAlign=rtl?"right":"left";
      for(const label of labels){
        ctx.direction=rtl&&/[\u0600-\u06ff]/u.test(label)?"rtl":"ltr";
        ctx.fillText(label,rtl?width-margin-14:margin+14,y,width-2*margin-360);
        y+=lineHeight;
      }
      ctx.direction=rtl?"rtl":"ltr";
      y+=10;continue;
    }
    if(!para.trim()) {y+=lineHeight/2;continue;}
    for (const line of wrapParagraph(ctx, para, width - 2 * margin)) await write(line);
  }
  await finish();return jpegPagesPdf(pages);
}
