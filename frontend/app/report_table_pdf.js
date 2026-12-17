// Offline color table PDF: shared JPEG-to-PDF container, browser-shaped Unicode.
import { jpegPagesPdf,
  pageWidth as width, pageHeight as height } from "./report_pages.js";
import { createCanvasContext, captureJpeg, paperPalette } from "./graphics.js";
import { loadReportTypography, wrapParagraph } from "./typography.js";
export async function makeTablePagesPdf(blocks,rtl) {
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
    ctx.fillStyle=colors.heading;ctx.font=typography.tablePageNumber;ctx.textAlign="center";ctx.fillText(String(pages.length+1),width/2,height-30);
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
  start();
  for(const block of blocks){
    if(block.pageBreak && y>margin){await finish();start();}
    if(block.rows){await drawTable(block.rows);continue;}
    const font=block.heading?typography.tableHeading:typography.tableBody;
    ctx.font=font;
    const lines=wrap(block.text,usable);
    if(block.heading)await reserve(85);
    for(const line of lines){await reserve(typography.tableBodyLineHeight);ctx.font=font;ctx.fillStyle=block.heading?colors.heading:colors.ink;ctx.fillText(line,rtl?width-margin:margin,y+typography.tableLineHeight);y+=typography.tableBodyLineHeight;}
    y+=12;
  }
  await finish();return jpegPagesPdf(pages);
}
