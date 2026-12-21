const fs=require('fs'), path=require('path'), {chromium}=require('playwright');
const out='report-audit-output'; fs.mkdirSync(out,{recursive:true});
const save=(name,data)=>fs.writeFileSync(path.join(out,name),JSON.stringify(data,null,2));
const root='reports/reference-data/laboratory';
const water=JSON.parse(fs.readFileSync(root+'/irrigation-water/measurements.json')).records;
const soil=JSON.parse(fs.readFileSync(root+'/soil/measurements.json')).records;
const cases=[['20885','pepper',51],['21666','pepper',51],['20857','eggplant',45],['20909','eggplant',45],['20926','strawberry',60],['20933','strawberry',60],['20934','tomato',54],['21667','tomato',54]];
const materials=["Yara Tera CALCINIT","Kaliumnitrat Multi-K RECI 13,5 - 0 - 46,5","Haifa Monokaliumphosphat MKP","Haifa MAG Magnesiumnitrat 11-0-0+16MgO","K+S EPSO Top Bittersalz 16-39","Haifa SOP Bio Kaliumsulfat wasserlöslich 0-0-52","Biolchim Eisenchelat Fe EDTA 13%","MnSO₄·H₂O","ZnSO₄·7H₂O","CuSO₄·5H₂O","H₃BO₃","Yara Tera KRISTA MAP","NH₄NO₃"];
const errors=[], completed=[];
async function attempt(name,fn){try{await fn();completed.push(name);console.log('PASS',name)}catch(e){errors.push({name,error:String(e.stack||e)});console.error('FAIL',name,e.message)}finally{save('audit-status.json',{completed,errors});}}
(async()=>{
 const lock=JSON.parse(fs.readFileSync('packaged/horticalc/user/horticalc.lock.json')); const base='http://127.0.0.1:'+lock.port;
 const b=await chromium.launch({executablePath:process.env.CHROME_BIN||undefined,headless:true,args:['--no-sandbox']});
 const p=await b.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,acceptDownloads:true});
 p.setDefaultTimeout(18000);
 p.on('pageerror',e=>console.log('PAGE ERROR',e.message));
 async function boot(){await p.goto(base+'/?session='+lock.activation_token);await p.locator('#apiStatus[data-state="ready"]').waitFor({state:'attached',timeout:45000});await p.evaluate(async()=>{const r=await import('/i18n/runtime.js');await r.setLocale('fa',{persist:true});});}
 async function route(name){await boot();await p.locator('#mobileAppNavigation [data-dashboard-route="modules"]').click();await p.locator('#mobileModules [data-dashboard-route="'+name+'"]').click();}
 async function click(sel){await p.locator(sel).first().evaluate(el=>el.click());}
 async function val(sel,value){await p.locator(sel).first().evaluate((el,v)=>{el.value=String(v);if(el.value!==String(v))throw Error('Rejected '+v+' for '+el.id);el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));},value);}
 async function exportPdf(name,sel){await p.waitForFunction(s=>{let el=document.querySelector(s);return el&&!el.disabled;},sel,{timeout:45000});const dl=p.waitForEvent('download',{timeout:90000});await click(sel);await (await dl).saveAs(path.join(out,name+'.pdf'));}
 async function capture(name,endpoint,fire){const res=p.waitForResponse(r=>r.url().endsWith(endpoint)&&r.request().method()==='POST',{timeout:90000});await fire();const r=await res;const data=await r.json();save(name+'.response.json',{status:r.status(),request:r.request().postDataJSON(),response:data});if(!r.ok())throw Error('HTTP '+r.status());return data;}
 await boot();
 for(const [id,crop,page] of cases)await attempt('nutrition-'+id+'-'+crop,async()=>{
  const name='nutrition-'+id+'-'+crop, record=water.find(x=>x.id===id&&x.unit==='mg/L'), formula=JSON.parse(fs.readFileSync('packaged/horticalc/data/nutrient_solutions/AGR001_Yara2026_p'+page+'_Base.yml'));
  const mg={...record.reported};mg.NO3=mg['N-NO3']*62.0049/14.0067;mg.NH4=mg['N-NH3'];delete mg['N-NO3'];delete mg['N-NH3'];
  const packet=await p.evaluate(async({mg,id,formula,materials})=>{
   const api=await import('/app/nutrition/api_v1.js'), r=await import('/i18n/runtime.js'), bank=await import('/i18n/nutrition/i18n_register.js');await bank.prepareCatalog();await r.setLocale('fa',{persist:true});
   const catalogue=await api.fetchFertilizers('catalog');
   const missing=materials.filter(n=>!catalogue.some(f=>f.name===n));if(missing.length)throw Error('Missing materials '+missing.join('; '));
   const request={targets:formula.targets_mg_per_l,liters:1000,water_profile:{mg_per_l:mg,sample_name:id,osmosis_percent:0},fertilizers_allowed:materials,fixed_grams:{},urea_as_nh4:false,solver_config:{},stock_settings:{schema_version:2,mode:'direct',tanks:{},chemistry_screen_enabled:true},balance_farmer_draft:true,auto_stock_acid:true,evaluate_remedies:false};
   const result=await api.solve(request,'solve');
   const formatter=await import('/app/nutrition/solver_printable.js');
   const report=await formatter.buildCurrentSolverPrintableText({result,request,api,t:r.t,units:{},allowManualReport:formatter.manualReportAllowed(result),farmerReport:true,structured:true,isCurrent:()=>true,fertilizerCatalogue:catalogue,locale:'fa'});
   const actions=await import('/app/nutrition/nutrition_report_actions.js');document.getElementById('auditReportActions')?.remove();const commands=document.createElement('div');commands.id='auditReportActions';document.body.append(commands);
   actions.addNutritionReportActions({commands,text:report.text,model:report.document,i18n:{t:r.t,getLocale:r.getLocale},notifications:{reportError:e=>console.error(e),copyText:()=>{}},current:()=>true,copyLabel:'Copy'});
   return {request,result,report};
  },{mg,id,formula,materials});
  save(name+'.json',{source:record,formula,...packet});
  await exportPdf(name,'#auditReportActions [data-nutrition-report="pdf"]');
 });
 const waterCases=water.filter(x=>x.unit==='mg/L'||['7293','7292','7291'].includes(x.id));
 for(const record of waterCases)await attempt('water-'+record.id,async()=>{
  const name='water-'+record.id;await route('water-lab');await p.locator('#waterLabNew').waitFor({state:'attached'});await click('#waterLabNew');
  await p.locator('#waterLabMeasure-ECw').waitFor({state:'attached'});await click('[data-water-measurement-group="all"]');
  await p.locator('#waterLabMeasurements').evaluate(root=>{for(const e of root.querySelectorAll('input,select')){e.value=e.tagName==='SELECT'?e.options[0].value:'';e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));}});
  await val('#waterLabName',record.id);await val('#waterLabSource',record.lab);await val('#waterLabUse',record.unit==='mg/L'?'hydroponic':'surface');
  await val('#waterLabMeasure-ECw',record.ec_dS_m);await val('#waterLabMeasure-pH',record.ph);
  for(const [k,v] of Object.entries(record.reported)){const key=({'N-NO3':'NO3_N','N-NH3':'NH4_N'})[k]||k;await val('#waterLabMeasure-'+key,v);if(await p.locator('#waterLabUnit-'+key).count())await val('#waterLabUnit-'+key,record.unit);}
  await capture(name,'/water-test/diagnose',()=>click('#waterLabInterpret'));
  const actual=JSON.parse(fs.readFileSync(path.join(out,name+'.response.json'))).request;
  const expected={ECw:record.ec_dS_m,pH:record.ph,...Object.fromEntries(Object.entries(record.reported).map(([k,v])=>[({'N-NO3':'NO3_N','N-NH3':'NH4_N'})[k]||k,v]))};
  if(Object.keys(actual.measurements).length!==Object.keys(expected).length||Object.entries(expected).some(([k,v])=>actual.measurements[k]!==v)||Object.values(actual.units).some(u=>u!==record.unit))throw Error('Source equivalence failed: '+JSON.stringify(actual));await p.waitForFunction(()=>!document.querySelector('#waterLabReportPdf').disabled);
  await click('#waterLabAnalysisReport');await exportPdf(name,'#waterLabReportPdf');
 });
 const defs={EC:['ec_dS_m','saturated_paste_extract_25c'],pH:['ph','saturated_paste_extract'],OC:['organic_carbon_percent','walkley_black'],N_total:['total_n_percent','kjeldahl'],P:['olsen_p_mg_kg','olsen'],K:['available_k_mg_kg','lab_reported_flame_photometry'],Zn:['available_zn_mg_kg','lab_reported_atomic_absorption'],Fe:['available_fe_mg_kg','lab_reported_atomic_absorption'],Cu:['available_cu_mg_kg','lab_reported_atomic_absorption'],Mn:['available_mn_mg_kg','lab_reported_atomic_absorption'],TNV:['tnv_percent','back_titration'],sand:['sand_percent','hydrometer'],silt:['silt_percent','hydrometer'],clay:['clay_percent','hydrometer']};
 for(const record of soil)await attempt('soil-'+record.id,async()=>{
  const name='soil-'+record.id;await route('soil');await p.locator('#soilMeasurements input').first().waitFor({state:'attached'});await val('#soilSampleName',record.id);await val('#soilLabNumber',record.id);await val('#soilDepthStart',record.depth_cm[0]);await val('#soilDepthEnd',record.depth_cm[1]);
  for(const [key,[field,method]] of Object.entries(defs)){const selector='#soilMeasurements input[aria-label="'+key+'"]';await val(selector,record.reported[field]);await p.locator(selector).evaluate((el,m)=>{const s=el.closest('tr').querySelector('select');if(!Array.from(s.options).some(o=>o.value===m))throw Error('unavailable method '+m+' '+JSON.stringify(Array.from(s.options,o=>o.value)));s.value=m;s.dispatchEvent(new Event('change',{bubbles:true}));},method);}
  await capture(name,'/soil-test/diagnose',()=>click('#soilCalculate'));await exportPdf(name,'#soilReportPdf');
 });
 await attempt('industrial-control-inventory',async()=>{
  await p.route('**/stock-solutions/**',async route=>{if(/probe|monitor|gateway|receipt|modbus/i.test(route.request().url()))return route.abort();await route.continue();});
  await boot();await p.locator('[data-dashboard-route="industrial"]:visible').first().click();await p.locator('#industrialWorkspace').waitFor({state:'visible'});
  await p.waitForTimeout(1200);
  const inventory=await p.locator('#industrialWorkspace').evaluate(root=>{for(const d of root.querySelectorAll('details'))d.open=true;return {settingsCards:root.dataset.settingsPrimaryCards,settingsDestinations:root.dataset.settingsDestinations,controls:[...root.querySelectorAll('button,input,select,textarea,summary')].map(e=>({tag:e.tagName,id:e.id,text:e.textContent.trim().slice(0,180),label:e.getAttribute('aria-label')||e.closest('label')?.textContent.trim().slice(0,180),type:e.type,disabled:e.disabled,hidden:!e.getClientRects().length,options:e.tagName==='SELECT'?[...e.options].map(o=>[o.value,o.text]):undefined}))};});save('industrial-controls.json',inventory);
  await p.screenshot({path:out+'/industrial.png',fullPage:true});
  const tests={};
  tests.newProfile=await p.evaluate(()=>{const root=document.querySelector('#stockEquipmentProfilesPanel');const b=document.querySelector('#stockEquipmentNew');b.click();return {json:document.querySelector('#stockEquipmentProfileJson').value,fieldsHidden:document.querySelector('#stockEquipmentFields').hidden,pending:root.dataset.profilePending,saveDisabled:document.querySelector('#stockEquipmentProfileSave').disabled,probeDisabled:document.querySelector('#stockWiredProbe').disabled};});
  tests.revert=await p.evaluate(()=>{document.querySelector('#stockEquipmentRevert').click();return {json:document.querySelector('#stockEquipmentProfileJson').value,pending:document.querySelector('#stockEquipmentProfilesPanel').dataset.profilePending};});
  save('industrial-safe-tests.json',tests);
 });
 await b.close();if(errors.length)process.exitCode=1;
})().catch(e=>{console.error(e);process.exit(1)});
