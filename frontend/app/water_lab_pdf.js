// Offline PDF export with Unicode shaping by the browser canvas. The text report
// remains available separately for searchable/copyable content.
import { loadReportTypography } from "./typography.js";

import { jpegPagesPdf, paperPalette, createReportPage, capturePage, wrapParagraph,
  pageWidth as width, pageHeight as height } from "./report_pages.js";
export { jpegPagesPdf };

// Use the report's own cells. Splitting the clipboard version on pipes loses
// multiline commercial labels and may detach a dose from its material.
async function nutritionBlocks(model) {
  const {reportSectionText}=await import("./farmer_report_format.js");
  const [prep,...rest]=model.sections;
  const blocks=[{heading:model.title},model.statusTitle,...model.notices,model.context,
    ...reportSectionText({...prep,children:[]})];
  for(const scope of prep.children) {
    blocks.push({heading:scope.title},...(scope.leadLines||[]));
    if(scope.rows?.length)blocks.push({cells:scope.headers,header:true,scope:scope.title},
      ...scope.rows.map(cells=>({cells,scope:scope.title})));
    blocks.push(...(scope.lines||[]));
    for(const child of scope.children||[])blocks.push(...reportSectionText(child));
  }
  for(const section of rest)blocks.push({heading:section.title},...reportSectionText(section).slice(1));
  return blocks.filter(x=>x!=null);
}
export async function makeWaterReportPdf(text,rtl,model) {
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
  const blocks=model?await nutritionBlocks(model):text.split("\n");
  for(const para of blocks) {
    if(para.heading!=null) {
      if(y>height-margin-240){await finish();start();}
      y+=12;band(para.heading);continue;
    }
    if(para.cells) {
      const [name,amount]=para.cells;
      const labels=name.split("\n");
      if(y+labels.length*lineHeight+10>height-margin){await finish();start();band(para.scope);}
      ctx.fillStyle=para.header?colors.band:colors.row;
      ctx.fillRect(margin,y-28,width-2*margin,labels.length*lineHeight+6);
      ctx.fillStyle=colors.text;
      ctx.textAlign=rtl?"left":"right";
      ctx.fillText(amount,rtl?margin+14:width-margin-14,y,310);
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
