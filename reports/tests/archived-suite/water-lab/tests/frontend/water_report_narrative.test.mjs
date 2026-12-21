import test from 'node:test';
import assert from 'node:assert/strict';
import { renderWaterDocument } from '../../frontend/app/water/water_report_document.js';
import { translate } from '../../frontend/i18n/runtime.js';
class Element {
 constructor(tag){this.tagName=tag;this.children=[];this.dataset={};this.classList={add(){}};this._text='';}
 append(...items){this.children.push(...items);}
 replaceChildren(...items){this.children=items;}
 createTHead(){const x=new Element('thead');this.append(x);return x;}
 createTBody(){const x=new Element('tbody');this.append(x);return x;}
 insertRow(){const x=new Element('tr');this.append(x);return x;}
 insertCell(){const x=new Element('td');this.append(x);return x;}
 set textContent(v){this._text=v??'';this.children=[];}
 get textContent(){return String(this._text)+this.children.map(x=>x.textContent).join(' ');}
}
function render(report, locale='fa'){
 globalThis.document={createElement:tag=>new Element(tag)};
 const t=(key,p,o)=>translate(locale,key,p,o);
 const root=new Element('article');
 renderWaterDocument(root,report,{id:'synthetic',use:'surface'}, {i18n:{getLocale:()=>locale,t},t:key=>t('waterLab.'+key),tr:key=>key,display:String,fieldLabel:key=>key,statusLabel:key=>t('waterLab.status.'+key),referenceRanges:()=> 'reference range',reportDate:new Date('2026-01-01'),guidance:[]});
 return root;
}
const row={key:'pH',value:8.1,unit:'pH',status:'alkaline',bands:[{max:6.5,status:'acidic',inclusive:false},{max:7.5,status:'usual',inclusive:true},{max:null,status:'alkaline',inclusive:false}]};
const report={measurements:[row,{key:'B',value:0.1,unit:'mg/L'}],results:[],reported_measurements:{},analytics:{ions_meq_L:{}},conflicts:[],laboratory_report:{reference:'royan_water_report_examples',rows:[row],balance:null,narrative_fa:{sections:[{key:'pH',text:'تفسیر دقیق واکنش آب از موتور علمی'}],summary:'جمع‌بندی پویا از موتور علمی'}}};
test('Persian document renders authoritative narrative and still describes additional measured ions',()=>{
 const root=render(report); assert.match(root.textContent,/تفسیر دقیق واکنش آب از موتور علمی/);assert.match(root.textContent,/جمع‌بندی پویا از موتور علمی/);assert.match(root.textContent,/0.1 mg\/L/);
});
test('Other five locales follow localized fallback, not Persian output',()=>{
 for(const locale of ['en','de','es','nl','zh']){ const root=render(report,locale);assert.doesNotMatch(root.textContent,/تفسیر دقیق واکنش آب/);assert.match(root.textContent,/reference range/);assert.match(root.textContent,/8.1 pH/);}
});
