import { industrialReportActions } from "./industrial_report_actions.js";
import { downloadBlob } from "../download.js";
import { formatLocalizedNumber } from "../formatting.js";
// Industrial-owned manual replay. No equipment or actuator transport.
let fallbackSessionCounter = 0;
function invalidTraceRows(result, settings, candidate) {
  // Independently verify the safety stop boundary against submitted observations.
  const expected = [];
  for (const [i, step] of candidate.entries()) {
    const gap = i ? step.elapsed_s - candidate[i - 1].elapsed_s : null;
    const reason = !step.communication_ok ? "communication_lost"
      : gap !== null && !(gap > 0 && gap <= settings.max_gap_s) ? "invalid_sample_interval" : null;
    expected.push({ ...step, stop_reason: reason, accepted: reason === null });
    if (reason) break;
  }
  if (result.source !== "bounded_software_simulation" || result.target_ph !== settings.target_ph
    || result.calibration_verified !== false || result.stop_latched !== !expected.at(-1)?.accepted
    || !Array.isArray(result.rows) || result.rows.length !== expected.length
    || result.processed_count !== expected.length || result.unprocessed_count !== candidate.length - expected.length) return true;
  return !result.rows.every((row, i) => {
    const observation = expected[i];
    return row && row.elapsed_s === observation.elapsed_s && row.ph === observation.ph
      && row.communication_ok === observation.communication_ok && row.accepted === observation.accepted
      && row.stop_reason === observation.stop_reason && Number.isFinite(row.ph_error)
      && Math.abs(row.ph_error - (observation.ph - settings.target_ph)) < 1e-10;
  });
}

export function createManualAcidSimulation({api, t, getLocale = () => "en"}) {
  const panel = document.createElement('section');
  const label = key => t('industrial.sim.' + key);
  const add = (tag, text, parent = panel) => { const el = document.createElement(tag); el.textContent = text; parent.append(el); return el; };
  const localized = (tag, key, parent = panel) => { const el = add(tag, label(key), parent); el.dataset.i18n = 'industrial.sim.' + key; return el; };
  localized('h3', 'title'); localized('p', 'notice');
  const field = key => { const l = add('label', ''); localized('span', key, l); const input = add('input', '', l); input.type = 'number'; input.step = 'any'; return input; };
  const target = field('target'), gap = field('gap'), elapsed = field('elapsed'), ph = field('ph');
  const comm = add('input', '', (() => { const l = add('label', ''); localized('span', 'communication', l); return l; })()); comm.type = 'checkbox'; comm.checked = true;
  const start = localized('button', 'start'), next = localized('button', 'next'), stop = localized('button', 'stop');
  for (const button of [start,next,stop]) { button.type = 'button'; button.classList.add('btn','btn--outline'); }
  const fmt = value => formatLocalizedNumber(value, getLocale(), {maximumFractionDigits: 4});
  const status = add('p', ''); status.setAttribute('role','status');
  panel.classList.add('industrial-replay');
  const report = add('p', ''); report.setAttribute('role','status');
  const chart = document.createElementNS('http://www.w3.org/2000/svg','svg');
  chart.setAttribute('viewBox','0 0 320 150'); chart.setAttribute('role','img'); chart.setAttribute('aria-label',label('ph')); chart.setAttribute('data-i18n-aria-label','industrial.sim.ph'); panel.append(chart);
  const table = add('table', '', add('div',''));
  const exportButton = localized('button','export'); exportButton.type='button'; exportButton.classList.add('btn','btn--outline');
  let trace = null;
  const actions=industrialReportActions({t,getLocale,readText:()=>trace ? [label('notice'),trace.session_id,label('target')+': '+fmt(trace.target_ph),label(latched?'stopped':'ready'),['elapsed','ph','error','communication','result'].map(label).join(' | '),...trace.rows.map(r=>[fmt(r.elapsed_s),fmt(r.ph),fmt(r.ph_error),label(r.communication_ok?'yes':'no'),label(r.accepted?'accepted':r.stop_reason||'stopped')].join(' | '))].join('\n'):null,title:()=>label('title'),filename:'industrial-acid-simulation'}); panel.append(actions.panel);
  exportButton.onclick = () => { if (!trace) return; const fields=['elapsed_s','ph','ph_error','communication_ok','accepted','stop_reason']; const csv=[fields.join(','),...trace.rows.map(r=>fields.map(k=>String(r[k] ?? '')).join(','))].join('\r\n'); downloadBlob(new Blob([csv],{type:'text/csv;charset=utf-8'}),`acid-simulation-${id}.csv`,{attach:true}); }; table.parentElement.classList.add('industrial-replay-table');
  const draw = rows => { chart.replaceChildren(); if (!rows.length) return; const end = Math.max(1,...rows.map(r=>r.elapsed_s)); const line = document.createElementNS(chart.namespaceURI,'polyline'); line.setAttribute('points',rows.map(r=>`${10+300*r.elapsed_s/end},${140-130*r.ph/14}`).join(' ')); line.setAttribute('fill','none'); line.setAttribute('stroke','currentColor'); line.setAttribute('stroke-width','2'); const goal=document.createElementNS(chart.namespaceURI,'line');
    const y=140-130*trace.target_ph/14;
    for(const [name,value] of Object.entries({x1:10,x2:310,y1:y,y2:y,stroke:'currentColor','stroke-dasharray':'5 4'}))goal.setAttribute(name,String(value));
    chart.append(goal,line);
    for(const row of rows){
      const point=document.createElementNS(chart.namespaceURI,'circle');
      point.setAttribute('cx',String(10+300*row.elapsed_s/end));point.setAttribute('cy',String(140-130*row.ph/14));
      point.setAttribute('r',row.accepted?'2':'4');point.setAttribute('fill','currentColor');chart.append(point);
    } };
  let id, settings, steps = [], generation = 0, busy = false, latched = true;
  const controls = () => { next.disabled = busy || latched; stop.disabled = latched; start.disabled = busy || !latched; exportButton.disabled = !trace; actions.refresh(); target.disabled = gap.disabled = !latched; };
  const close = () => { generation++; busy = false; latched = true; controls(); status.textContent = label('stopped'); if (trace) report.textContent = `${label('target')}: ${fmt(trace.target_ph)} · ${label('stopped')}`; };
  const number = input => input.value.trim() === '' ? NaN : Number(input.value);
  start.onclick = () => {
    const p = number(target), g = number(gap);
    if (!Number.isFinite(p) || p < 0 || p > 14 || !Number.isFinite(g) || g <= 0 || g > 3600) { status.textContent = label('invalid'); return; }
    generation++; id = globalThis.crypto?.randomUUID?.() ?? `sim-${Date.now()}-${++fallbackSessionCounter}`; settings = {target_ph:p,max_gap_s:g}; steps = []; trace = null; latched = false; report.textContent = ''; table.replaceChildren(); chart.replaceChildren(); status.textContent = label('ready'); controls();
  };
  stop.onclick = close;
  // Editing an in-flight observation invalidates its response, not the prior accepted trace.
  const invalidatePending = () => {
    if (!busy) return;
    generation++;
    busy = false;
    status.textContent = label('ready');
    controls();
  };
  for (const field of [elapsed, ph, comm]) {
    field.addEventListener('input', invalidatePending);
    field.addEventListener('change', invalidatePending);
  }
  next.onclick = async () => {
    if (busy || latched) return;
    const e = number(elapsed), p = number(ph);
    if (!Number.isFinite(e) || e < 0 || !Number.isFinite(p) || p < 0 || p > 14 || steps.length >= 500) { status.textContent = label('invalid'); return; }
    const token = generation, candidate = [...steps,{elapsed_s:e,ph:p,communication_ok:comm.checked}]; busy = true; controls();
    try {
      const result = (await api.replayAcidSimulation({session_id:id,...settings,steps:candidate,hardware_command:false}))?.session_trace;
      if (token !== generation) return;
      if (result?.session_id !== id || result.hardware_command !== false || result.execution_authorized !== false) throw Error('Invalid simulation response');
      if (invalidTraceRows(result, settings, candidate)) throw Error("Invalid trace rows");
      steps = candidate; trace = result; latched = result.stop_latched; report.textContent = `${label('target')}: ${fmt(result.target_ph)} · ${label(latched ? 'stopped' : 'ready')}`; draw(result.rows); table.replaceChildren();
      const header = add('tr','',add('thead','',table)); for (const k of ['elapsed','ph','error','communication','result']) localized('th',k,header).scope='col';
      const body = add('tbody','',table);
      for (const row of result.rows) { const tr = add('tr','',body); for (const v of [row.elapsed_s,row.ph,row.ph_error]) add('td',fmt(v),tr); localized('td',row.communication_ok?'yes':'no',tr); localized('td',row.accepted?'accepted':row.stop_reason || 'stopped',tr); }
      status.textContent = label(latched ? 'stopped' : 'ready');
    } catch { if (token === generation) { close(); status.textContent = label('failed'); } }
    finally { if (token === generation) { busy = false; controls(); } }
  };
  controls(); return {panel,close};
}
