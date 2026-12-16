const fs=require('fs'),path=require('path'),postcss=require('postcss');
const q=JSON.parse(fs.readFileSync(0,'utf8'));const result=[];
const roots=new Map(), counts=new Map();
const files=q.files.map(p=>({p,source:fs.readFileSync(path.join(q.root,p),'utf8')}));
for(const f of files){f.ast=postcss.parse(f.source,{from:f.p});f.ast.walkDecls(d=>{if(d.prop.startsWith('--')){counts.set(d.prop,(counts.get(d.prop)||0)+1);if(f.p===q.palette && d.parent.type==='rule' && d.parent.selector===':root' && d.parent.parent.type==='root')roots.set(d.prop,d.value);}});}
const groups={'font-size':'--ag-type-size-','font-weight':'--ag-type-weight-','line-height':'--ag-type-leading-','letter-spacing':'--ag-type-tracking-'};
for(const f of files){if(!q.eligible.includes(f.p))continue;let edits=[];f.ast.walkDecls(d=>{const prefix=groups[d.prop];if(!prefix||d.value.includes('var(')||d.raws.value||d.important)return;const candidates=[...roots].filter(([k,v])=>k.startsWith(prefix)&&v===d.value&&counts.get(k)===1&&!q.dynamicTokens.includes(k));if(candidates.length!==1)return;const [k]=candidates[0];const old=d.value;d.value=`var(${k}, ${old})`;edits.push({line:d.source.start.line,property:d.prop,old,new:d.value,token:k});});if(edits.length)result.push({path:f.p,content:f.ast.toString(),edits});}
process.stdout.write(JSON.stringify(result));
