import { getLocale } from "../../i18n/runtime.js";
import { formatLocalizedNumber } from "../formatting.js";
import { alignmentScale } from "./nutrition_report_format.js";
// Offline PDF export with Unicode shaping by the browser canvas. The text report
// remains available separately for searchable/copyable content.
import { createCanvasContext, captureJpeg, paperPalette } from "../graphics.js";
import { loadReportTypography, wrapParagraph } from "../typography.js";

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

export async function makeTextPagesPdf(text,rtl,content,locale=getLocale()) {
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
  function band(title) {
    ctx.fillStyle=colors.accent;ctx.fillRect(margin,y-32,width-2*margin,52);
    ctx.fillStyle=colors.background;ctx.fillText(title,rtl?width-margin-16:margin+16,y+3,width-2*margin-32);
    ctx.fillStyle=colors.text;y+=60;
  }
  let tableHeader;
  function renderCells(row) {
    const cw=(width-2*margin)/row.cells.length;
    const columns=row.cells.map(cell=>wrapParagraph(ctx,String(cell),cw-14));
    const heightLines=Math.max(1,...columns.map(lines=>lines.length));
    return {heightLines,draw(){
      ctx.fillStyle=row.header?colors.band:colors.row;
      ctx.fillRect(margin,y-28,width-2*margin,heightLines*lineHeight);
      ctx.fillStyle=colors.text;
      ctx.textAlign="center";
      columns.forEach((lines,i)=>{
        const x=margin+cw*((rtl?columns.length-1-i:i)+.5);
        lines.forEach((line,j)=>ctx.fillText(line,x,y+j*lineHeight,cw-8));
      });
      ctx.textAlign=rtl?"right":"left";
      y+=heightLines*lineHeight;
    }};
  }
  const blocks=content ?? text.split("\n");
  for(const para of blocks) {
    if(para.heading!=null) {
      if(y>height-margin-120){await finish();start();}
      tableHeader=null;
      y+=12;band(para.heading);continue;
    }
    if(para.meta) {
      async function renderMeta(){
      const col=(width-2*margin-20)/2;
      for(let i=0;i<para.meta.length;i+=2){
        const pair=para.meta.slice(i,i+2).map(([label,value])=>wrapParagraph(ctx,label+": "+value,col-12));
        const count=Math.max(...pair.map(lines=>lines.length));
        if(y+count*lineHeight>height-margin){await finish();start();}
        pair.forEach((lines,j)=>lines.forEach((line,k)=>ctx.fillText(line,rtl?width-margin-j*(col+20):margin+j*(col+20),y+k*lineHeight,col-12)));
        y+=count*lineHeight;
      }
      }
      await renderMeta();
      continue;
    }
    if(para.ratios) {
      async function renderRatios(){
      const scale = alignmentScale(para.ratios);
      const left=margin+170, span=width-2*margin-340;
      for(const r of para.ratios){
        if(y+lineHeight>height-margin){await finish();start();}
        ctx.fillStyle=colors.text;ctx.textAlign="center";
        ctx.fillText(r.label,rtl?width-margin-80:margin+80,y,150);
        ctx.fillText(r.display,rtl?margin+80:width-margin-80,y,150);
        ctx.fillStyle=colors.row;ctx.fillRect(left,y-22,span,18);
        if (r.percent !== null) {
          const bar = span * scale.fraction(r);
          ctx.fillStyle = scale.deviation(r) ? colors.high : colors.accent;
          ctx.fillRect(rtl ? left + span - bar : left, y-22, bar, 18);
        }
        const marker = left + span * (rtl ? 1 - scale.target : scale.target);
        ctx.strokeStyle=colors.text;ctx.setLineDash([4,4]);ctx.beginPath();ctx.moveTo(marker,y-26);ctx.lineTo(marker,y);ctx.stroke();ctx.setLineDash([]);
        ctx.textAlign=rtl?"right":"left";y+=lineHeight;
      }
      }
      await renderRatios();
      continue;
    }
    if(para.cells) {
      if(para.cells.length>2){
        const row=renderCells(para);
        if(y+(row.heightLines+Number(Boolean(para.header)))*lineHeight>height-margin){
          await finish();start();
          if(para.scope)band(para.scope);
          if(!para.header&&tableHeader?.scope===para.scope&&tableHeader)renderCells(tableHeader).draw();
        }
        if(para.header)tableHeader=para;
        row.draw();continue;
      }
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

