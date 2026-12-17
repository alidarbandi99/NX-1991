import { svgNode as el } from "../graphics.js";
import { bindScientificViewport } from "../gestures.js";
// Real measured ion data only; the engine supplies equivalent concentrations.
function graph(label) {
  const svg = el("svg", {viewBox:"0 0 360 245", class:"water-lab-graph", role:"img", "aria-label":label, direction:"ltr", tabindex:"0"});
  bindScientificViewport(svg, "0 0 360 245");
  return svg;
}
function label(svg,x,y,text,anchor="middle") {
  el("text",{x,y,"text-anchor":anchor,"font-size":"var(--ag-type-size-10px)",fill:"currentColor"},svg,text);
}
function line(svg,x1,y1,x2,y2,stroke="var(--ag-muted)") {
  el("line",{x1,y1,x2,y2,stroke,"stroke-width":1},svg);
}
export function stiffChart(groups, format, emptyAxes=false) {
  if (!groups && !emptyAxes) return null;
  const svg=graph("Stiff · meq/L");
  const left=groups?.cations || [0,0,0], right=groups?[groups.anions[0],groups.anions[2],groups.anions[1]]:[0,0,0];
  const max=Math.max(10,...left,...right);
  if (!(max>0)) return null;
  const scale=110/max, ys=[45,112,179];
  for (let i=-2;i<=2;i++) { const x=180+i*55; line(svg,x,25,x,190); label(svg,x,207,format(Math.abs(i)*max/2)); }
  for (let i=0;i<3;i++) {
    line(svg,70,ys[i],290,ys[i]);
    label(svg,5,ys[i]+3,["Ca","Mg","Na+K"][i],"start");
    label(svg,355,ys[i]+3,["HCO₃+CO₃","Cl","SO₄"][i],"end");
  }
  const points=[...left.map((v,i)=>[180-v*scale,ys[i]]),...right.map((v,i)=>[180+v*scale,ys[i]]).reverse()];
  if(groups){el("polygon",{points:points.map(p=>p.join(",")).join(" "),fill:"var(--ag-cyan)","fill-opacity":0.28,stroke:"var(--ag-cyan)","stroke-width":2},svg);for(const [cx,cy] of points)el("circle",{cx,cy,r:3.5,fill:"var(--ag-cyan)",stroke:"var(--ag-text)","stroke-width":1},svg);}
  label(svg,180,232,"meq/L"); return svg;
}
export function piperChart(groups) {
  if (!groups) return null;
  const svg=graph("Piper · equivalent percent");
  const c=[[10,210],[150,210],[80,89]], a=[[210,210],[350,210],[280,89]];
  function polygon(vertices) { el("polygon",{points:vertices.map(p=>p.join(",")).join(" "),fill:"none",stroke:"var(--ag-muted)"},svg); }
  function dot(p) { el("circle",{cx:p[0],cy:p[1],r:4.5,fill:"var(--ag-cyan)"},svg); }
  function point(vertices,pct) { return [0,1].map(axis=>vertices.reduce((sum,v,i)=>sum+v[axis]*pct[i]/100,0)); }
  polygon(c);polygon(a);
  for(const tri of [c,a]) for(let i=0;i<3;i++) for(const f of [.25,.5,.75]) {
    const p=tri[i], q=tri[(i+1)%3], r=tri[(i+2)%3];
    line(svg,p[0]+(q[0]-p[0])*f,p[1]+(q[1]-p[1])*f,p[0]+(r[0]-p[0])*f,p[1]+(r[1]-p[1])*f);
  }
  const cp=groups.cation_percent, ap=groups.anion_percent;
  dot(point(c,[cp[0],cp[2],cp[1]]));dot(point(a,[ap[0],ap[2],ap[1]]));
  // The diamond axes are Na+K and SO4+Cl fractions, independent of Mg/Ca split.
  const d=[[180,12],[250,89],[180,166],[110,89]];polygon(d);
  const x=cp[2]/100,y=(ap[1]+ap[2])/100;
  dot([110+70*(x+y),89+77*(x-y)]);
  label(svg,10,224,"Ca","start");label(svg,150,224,"Na+K","end");label(svg,80,82,"Mg");
  label(svg,210,224,"HCO₃+CO₃","start");label(svg,350,224,"Cl","end");label(svg,280,82,"SO₄");return svg;
}
export function usslChart(ussl) {
  if(ussl?.status!=="exact") return null;
  const svg=graph("USSL · EC / SAR");
  const px=e=>40+290*Math.log10(e/100)/Math.log10(50), py=s=>205-185*s/30;
  for(const e of [100,250,750,2250,5000]) {line(svg,px(e),20,px(e),205);label(svg,px(e),220,e/1000);}
  for(const s of [0,10,20,30]) {line(svg,40,py(s),330,py(s));label(svg,34,py(s)+3,s,"end");}
  for(const [a,b] of [[18.87,4.44],[31.31,6.66],[43.75,8.87]]) {
    const points=Array.from({length:31},(_,i)=>{const e=100*50**(i/30);return [px(e),py(a-b*Math.log10(e))].join(",");});
    el("polyline",{points:points.join(" "),fill:"none",stroke:"var(--ag-green)","stroke-width":1.5},svg);
  }
  el("circle",{cx:px(ussl.EC*1000),cy:py(ussl.SAR),r:5,fill:"var(--ag-cyan)"},svg);
  label(svg,180,239,"EC (dS/m)");label(svg,16,14,"SAR");return svg;
}

/** Summarize all finite readings without argument-list limits. */
function finiteStatistics(values) {
  let count = 0, sum = 0, min = Infinity, max = -Infinity;
  for (const value of values) {
    if (!Number.isFinite(value)) continue;
    count += 1;
    sum += value;
    min = Math.min(min, value);
    max = Math.max(max, value);
  }
  return count ? { count, mean: sum / count, min, max } : { count: 0, mean: null, min: null, max: null };
}

const historyColors = ["var(--ag-cyan)", "var(--ag-green)", "var(--ag-violet)", "var(--ag-amber)", "var(--ag-danger)", "var(--ag-blue)", "var(--ag-chart-history-seven)", "var(--ag-chart-history-eight)"];
export function waterHistoryChart(series, unit, format) {
  const plotted = series.flatMap(item => item.points.filter(point => point.value !== null));
  if (!plotted.length) return null;
  const dates = [...new Set(plotted.map(point => point.date))].sort();
  const timestamps = new Map(dates.map(date => [date, Date.parse(date)]));
  const first = timestamps.get(dates[0]), last = timestamps.get(dates[dates.length - 1]);
  const { min, max: high } = finiteStatistics(plotted.map(point => point.value));
  const low = Math.min(0, min);
  const span = Math.max(high - low, 1e-6);
  const x = date => first === last ? 195 : 50 + 290 * (timestamps.get(date) - first) / (last - first);
  const y = value => 195 - 160 * (value - low) / span;
  const svg = graph("Measured water history · " + unit);
  svg.dataset.waterHistoryChart = unit;
  for (let i=0;i<=4;i++) {
    const value=low+span*i/4;
    line(svg,50,y(value),340,y(value));
    label(svg,44,y(value)+3,format(value),"end");
  }
  const ticks=dates.length<4?dates:[dates[0],dates[Math.floor((dates.length-1)/2)],dates[dates.length-1]];
  for(const date of ticks)label(svg,x(date),212,date,date===dates[0]&&first!==last?"start":date===dates[dates.length-1]&&first!==last?"end":"middle");
  label(svg,195,235,unit);
  for (const [index,item] of series.entries()) {
    const color=historyColors[index%historyColors.length];
    const counts=new Map();
    for(const point of item.points) counts.set(point.date,(counts.get(point.date)||0)+1);
    let segment=[];
    const flush=()=>{if(segment.length>1)el("polyline",{points:segment.join(" "),stroke:color,fill:"none","stroke-width":2,"data-series":item.key},svg);segment=[];};
    for(const point of item.points){
      if(point.value===null){flush();continue;}
      const duplicate=counts.get(point.date)>1;
      if(duplicate)flush();
      const cx=x(point.date),cy=y(point.value);
      const mark=el("circle",{cx,cy,r:3.5,fill:color,"data-element":item.key},svg);
      el("title",{},mark,item.key+" · "+point.date+" · "+format(point.value)+" "+unit);
      if(!duplicate)segment.push([cx,cy].join(","));
    }
    flush();
  }
  return svg;
}
