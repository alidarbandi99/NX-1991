// Offline color table PDF: shared JPEG-to-PDF container, browser-shaped Unicode.
import { jpegPagesPdf, paperPalette, createReportPage, capturePage, wrapParagraph,
  pageWidth as width, pageHeight as height } from "./report_pages.js";
import { loadReportFontFamily } from "./typography.js";
export async function makeSoilTablePdf(blocks,rtl) {
  const colors = paperPalette();
  const family = await loadReportFontFamily(rtl);
  const palette = {
    header: [colors.heading, colors.background],
    high: [colors["high-bg"], colors.high],
    low: [colors["low-bg"], colors.low],
    ok: [colors["ok-bg"], colors.heading],
    neutral: [colors["neutral-bg"], colors.neutral],
  };
  const margin=64,usable=width-2*margin,pages=[];
  const widths=[.25,.17,.13,.16,.13,.16].map(x=>x*usable);
  let ctx,y;
  function start(){
    ctx = createReportPage(colors.background);
    ctx.direction=rtl?"rtl":"ltr";ctx.textAlign=rtl?"right":"left";y=margin;
  }
  async function finish(){
    ctx.fillStyle=colors.heading;ctx.font="22px "+family;ctx.textAlign="center";ctx.fillText(String(pages.length+1),width/2,height-30);
    pages.push(await capturePage(ctx, 0.94));
  }
  async function reserve(size){if(y+size>height-margin){await finish();start();}}
  function wrap(text, max) {
    return String(text).split("\n").flatMap(paragraph => {
      const lines = wrapParagraph(ctx, paragraph, max);
      return lines.length ? lines : [""];
    });
  }
  function drawCells(row,lines,rowHeight){
    let x=rtl?width-margin:margin;
    for(let i=0;i<lines.length;i++){
      const w=widths[i],left=rtl?x-w:x;
      const [bg,ink]=palette[row.tone]||palette.neutral;
      const colored=row.tone==="header"||i===1||i===5;
      ctx.fillStyle=colored?bg:colors.background;ctx.fillRect(left,y,w,rowHeight);
      ctx.strokeStyle=colors.rule;ctx.strokeRect(left,y,w,rowHeight);
      ctx.fillStyle=colored?ink:colors.ink;
      lines[i].forEach((line,j)=>ctx.fillText(line,rtl?left+w-9:left+9,y+29+j*29));
      x+=rtl?-w:w;
    }
    y+=rowHeight;
  }
  async function drawTable(rows){
    const header=rows[0];
    const layout=row=>row.cells.map((cell,i)=>wrap(cell,widths[i]-18));
    for(const row of rows){
      ctx.font="21px "+family;
      const lines=layout(row),rowHeight=Math.max(...lines.map(a=>a.length))*29+14;
      if(y+rowHeight>height-margin){
        await finish();start();ctx.font="21px "+family;
        if(row!==header){const hl=layout(header);drawCells(header,hl,Math.max(...hl.map(a=>a.length))*29+14);}
      }
      drawCells(row,lines,rowHeight);
    }
    y+=24;
  }
  start();
  for(const block of blocks){
    if(block.rows){await drawTable(block.rows);continue;}
    const font=(block.heading?"bold 32px ":"25px ")+family;
    ctx.font=font;
    const lines=wrap(block.text,usable);
    if(block.heading)await reserve(85);
    for(const line of lines){await reserve(38);ctx.font=font;ctx.fillStyle=block.heading?colors.heading:colors.ink;ctx.fillText(line,rtl?width-margin:margin,y+29);y+=38;}
    y+=12;
  }
  await finish();return jpegPagesPdf(pages);
}
