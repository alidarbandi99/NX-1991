
import { downloadBlob } from '../download.js';
import { localeDirection } from '../../i18n/runtime.js';
import { mountTransient } from '../dom.js';

// Private report actions. Only already-rendered report evidence is exported.
export function industrialReportActions({t,getLocale,readText,title,filename}) {
  const panel=document.createElement('div');
  const status=document.createElement('p'); status.setAttribute('role','status');
  const button=key=>{const b=document.createElement('button');b.type='button';b.className='btn btn--outline';b.dataset.i18n=key;b.textContent=t(key);panel.append(b);return b;};
  const pdf=button('industrial.report.pdf'), print=button('industrial.report.print');
  let busy=false;
  const refresh=()=>{pdf.disabled=print.disabled=busy||!readText();};
  const snapshot=()=>{const text=readText();return text ? ['AGRINEST NutriLab',title(),text].join('\n\n'):null;};
  pdf.onclick=async()=>{const text=snapshot();if(!text||busy)return;busy=true;refresh();status.textContent='';try{const {industrialReportPdf}=await import("./industrial_report_pdf.js");if(text!==snapshot())return;const blob=await industrialReportPdf(text,getLocale());if(text!==snapshot())return;downloadBlob(blob,filename+'.pdf',{attach:true});}catch{status.textContent=t('industrial.report.failed');}finally{busy=false;refresh();}};
  print.onclick=()=>{const text=snapshot();if(!text||busy)return;const sheet=document.createElement('pre');sheet.id='industrialPrintableSheet';sheet.dir=localeDirection(getLocale());sheet.textContent=text;const cleanup=mountTransient(sheet,window,'afterprint');try{window.print();}catch{cleanup();status.textContent=t('industrial.report.failed');}};
  panel.append(status);refresh();return {panel,refresh};
}
