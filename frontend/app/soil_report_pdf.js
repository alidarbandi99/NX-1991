// Offline color table PDF: shared JPEG-to-PDF container, browser-shaped Unicode.
import { jpegPagesPdf } from "./water_lab_pdf.js";
import { loadReportFontFamily } from "./typography.js";
const palette={header:["#176348","#ffffff"],high:["#fee8e7","#a21b22"],low:["#fff1d9","#92500b"],ok:["#e6f4ea","#176348"],neutral:["#f6f7f8","#35443b"]};
export async function makeSoilTablePdf(blocks,rtl) {
  const family = await loadReportFontFamily(rtl);
  const width=1240,height=1754,margin=64,usable=width-2*margin,pages=[];
  const widths=[.25,.17,.13,.16,.13,.16].map(x=>x*usable);
  let canvas,ctx,y;
  function start(){
    canvas=document.createElement("canvas");canvas.width=width;canvas.height=height;
    ctx=canvas.getContext("2d");ctx.fillStyle="#fff";ctx.fillRect(0,0,width,height);
    ctx.direction=rtl?"rtl":"ltr";ctx.textAlign=rtl?"right":"left";y=margin;
  }
  async function finish(){
    ctx.fillStyle="#176348";ctx.font="22px "+family;ctx.textAlign="center";ctx.fillText(String(pages.length+1),width/2,height-30);
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/jpeg",.94));
    if(!blob)throw new Error("PDF page rendering failed");
    pages.push({width,height,jpeg:new Uint8Array(await blob.arrayBuffer())});
  }
  async function reserve(size){if(y+size>height-margin){await finish();start();}}
  function wrap(text,max){
    const lines=[];
    for(const paragraph of String(text).split("\n")){
      let line="";
      for(const word of paragraph.split(/\s+/)){
        const next=line?line+" "+word:word;
        if(ctx.measureText(next).width<=max){line=next;continue;}
        if(line){lines.push(line);line="";}
        for(const char of word){if(ctx.measureText(line+char).width>max){lines.push(line);line="";}line+=char;}
      }
      lines.push(line);
    }
    return lines;
  }
  function drawCells(row,lines,rowHeight){
    let x=rtl?width-margin:margin;
    for(let i=0;i<lines.length;i++){
      const w=widths[i],left=rtl?x-w:x;
      const [bg,ink]=palette[row.tone]||palette.neutral;
      const colored=row.tone==="header"||i===1||i===5;
      ctx.fillStyle=colored?bg:"#fff";ctx.fillRect(left,y,w,rowHeight);
      ctx.strokeStyle="#cbd8d0";ctx.strokeRect(left,y,w,rowHeight);
      ctx.fillStyle=colored?ink:"#23392e";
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
    for(const line of lines){await reserve(38);ctx.font=font;ctx.fillStyle=block.heading?"#176348":"#23392e";ctx.fillText(line,rtl?width-margin:margin,y+29);y+=38;}
    y+=12;
  }
  await finish();return jpegPagesPdf(pages);
}
