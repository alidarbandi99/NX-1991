import { formatLocalizedNumber } from "../formatting.js";
import { createCanvasContext, captureJpeg, paperPalette } from "../graphics.js";
import { loadReportTypography, wrapParagraph } from "../typography.js";
import { localeDirection, getLocale } from "../../i18n/runtime.js";
import { byteSequence } from "../download.js";

const width = 1240, height = 1754;

export function soilReportPdf(root, locale) {
  return makeSoilDocumentPdf(root, localeDirection(locale) === "rtl", locale);
}

export function makeSoilDocumentPdf(root,rtl,locale=getLocale()) {
  const blocks=Array.from(root.children,node=>{
    const table=node.querySelector("table");
    if(table)return {rows:Array.from(table.rows,row=>({cells:Array.from(row.cells,cell=>cell.textContent),tone:row.dataset.tone||"header"}))};
    if(node.classList.contains("lab-doc-meta"))return {fields:Array.from(node.children,child=>child.textContent)};
    return {text:node.textContent,heading:node.matches("h2,h3")};
  });
  return makeTablePagesPdf(blocks,rtl,locale);
}

async function makeTablePagesPdf(blocks,rtl,locale) {
  const colors = paperPalette();
  const typography = await loadReportTypography(rtl);
  const palette = {
    header: [colors.heading, colors.background],
    high: [colors["high-bg"], colors.high],
    low: [colors["low-bg"], colors.low],
    ok: [colors["ok-bg"], colors.heading],
    neutral: [colors["neutral-bg"], colors.neutral],
  };
  const margin=64,usable=width-2*margin,pages=[];
  // The six-column report layout keeps its established print proportions.
  // Other table shapes share the same renderer without inheriting those widths.
  function columnWidths(count) {
    const fractions = count === 6 ? [.25,.17,.13,.16,.13,.16] : Array(count).fill(1/count);
    return fractions.map(fraction => fraction * usable);
  }
  let ctx,y;
  function start(){
    ctx = createCanvasContext(width, height, colors.background);
    ctx.direction=rtl?"rtl":"ltr";ctx.textAlign=rtl?"right":"left";y=margin;
  }
  async function finish(){
    ctx.fillStyle=colors.heading;ctx.font=typography.tablePageNumber;ctx.textAlign="center";ctx.fillText(formatLocalizedNumber(pages.length+1, locale, {useGrouping:false}),width/2,height-30);
    pages.push(await captureJpeg(ctx, 0.94));
  }
  async function reserve(size){if(y+size>height-margin){await finish();start();}}
  function wrap(text, max) {
    return String(text).split("\n").flatMap(paragraph => {
      const lines = wrapParagraph(ctx, paragraph, max);
      return lines.length ? lines : [""];
    });
  }
  function drawCells(row,lines,rowHeight,widths){
    let x=rtl?width-margin:margin;
    for(let i=0;i<lines.length;i++){
      const w=widths[i],left=rtl?x-w:x;
      const [bg,ink]=palette[row.tone]||palette.neutral;
      const colored=row.tone==="header"||i===1||i===widths.length-1;
      ctx.fillStyle=colored?bg:colors.background;ctx.fillRect(left,y,w,rowHeight);
      ctx.strokeStyle=colors.rule;ctx.strokeRect(left,y,w,rowHeight);
      ctx.fillStyle=colored?ink:colors.ink;
      lines[i].forEach((line,j)=>ctx.fillText(line,rtl?left+w-9:left+9,y+typography.tableLineHeight+j*typography.tableLineHeight));
      x+=rtl?-w:w;
    }
    y+=rowHeight;
  }
  async function drawTable(rows){
    if (!rows.length) return;
    const count = Math.max(...rows.map(row => row.cells.length));
    if (!count) return;
    const widths = columnWidths(count);
    const header=rows[0];
    const layout=row=>row.cells.map((cell,i)=>wrap(cell,widths[i]-18));
    for(const row of rows){
      ctx.font=typography.table;
      const lines=layout(row),rowHeight=Math.max(...lines.map(a=>a.length))*typography.tableLineHeight+14;
      if(y+rowHeight>height-margin){
        await finish();start();ctx.font=typography.table;
        if(row!==header){const hl=layout(header);drawCells(header,hl,Math.max(...hl.map(a=>a.length))*typography.tableLineHeight+14,widths);}
      }
      drawCells(row,lines,rowHeight,widths);
    }
    y+=24;
  }
  async function drawMetadata(fields) {
    const gap=32, column=(usable-gap)/2;
    for(let i=0;i<fields.length;i+=2){
      ctx.font=typography.tableBody;
      const lines=fields.slice(i,i+2).map(text=>wrap(text,column));
      const rowHeight=Math.max(...lines.map(a=>a.length))*typography.tableBodyLineHeight+8;
      await reserve(rowHeight);ctx.font=typography.tableBody;ctx.fillStyle=colors.ink;
      lines.forEach((items,j)=>items.forEach((line,k)=>ctx.fillText(line,rtl?width-margin-j*(column+gap):margin+j*(column+gap), y+typography.tableLineHeight+k*typography.tableBodyLineHeight)));
      y+=rowHeight;
    }
    y+=12;
  }
  start();
  for(const block of blocks){
    if(block.fields){await drawMetadata(block.fields);continue;}
    if(block.rows){await drawTable(block.rows);continue;}
    const font=block.heading?typography.tableHeading:typography.tableBody;
    ctx.font=font;
    const lines=wrap(block.text,usable);
    // Do not strand a heading at the bottom of a page.
    if(block.heading)await reserve((lines.length+2)*typography.tableBodyLineHeight+24);
    for(const line of lines){await reserve(typography.tableBodyLineHeight);ctx.font=font;ctx.fillStyle=block.heading?colors.heading:colors.ink;ctx.fillText(line,rtl?width-margin:margin,y+typography.tableLineHeight);y+=typography.tableBodyLineHeight;}
    y+=12;
  }
  await finish();
  const output = byteSequence();
  output.append("%PDF-1.4\n");
  const objects = [
    ["<< /Type /Catalog /Pages 2 0 R >>"],
    ["<< /Type /Pages /Count " + pages.length + " /Kids [" +
      pages.map((_, i) => (4 + 2 * i) + " 0 R").join(" ") + "] >>"],
  ];
  const paint = "q 595 0 0 842 0 0 cm /Soil Do Q\n";
  objects.push(["<< /Length " + paint.length + " >>\nstream\n", paint, "endstream"]);
  for (const page of pages) {
    const image = objects.length + 2;
    objects.push(["<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 3 0 R " +
      "/Resources << /XObject << /Soil " + image + " 0 R >> >> >>"]);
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

