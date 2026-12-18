/* Standalone read-only AST adapter. Uses existing Acorn and PostCSS, no runtime evaluation. */
const fs = require('fs'), path = require('path');
const input = JSON.parse(fs.readFileSync(0,'utf8'));
function load(name) {
  const probes=[name==='acorn'?path.join(__dirname,'vendor','acorn.js'):path.join(__dirname,'vendor','node_modules',name),name];
  for(const p of input.module_roots||[]) probes.push(path.join(p,name), path.join(p,'ts-node','node_modules',name));
  for(const p of probes) try { return require(p); } catch (_) {}
  throw Error('Missing parser: '+name+' (supply --node-modules)');
}
let acorn,postcss;
try {acorn=load('acorn');postcss=load('postcss');} catch(e){console.error(e.message);process.exit(2);}
const rows=[], errors=[];
function walk(node,fn){if(!node||typeof node!=='object')return;if(Array.isArray(node)){for(const n of node)walk(n,fn);return;}if(typeof node.type==='string')fn(node);for(const [k,v] of Object.entries(node))if(!['loc','start','end','range'].includes(k))walk(v,fn);}
function name(n){if(!n)return '';if(n.type==='Identifier')return n.name;if(n.type==='Literal')return String(n.value);if(n.type==='MemberExpression')return name(n.object)+'.'+name(n.property);return n.type;}
// Resolve only static default object literals, default re-exports and locale spreads.
// Dynamic expressions remain open findings. Never execute application modules.
const catalogModules = new Map();
function collectModule(file, ast) {
  const imports = new Map();
  const resolve = specifier => path.posix.normalize(path.posix.join(path.posix.dirname(file), specifier));
  const record = { imports };
  for (const stmt of ast.body) {
    if (stmt.type === 'ImportDeclaration') {
      for (const binding of stmt.specifiers) {
        if (binding.type === 'ImportDefaultSpecifier') imports.set(binding.local.name, resolve(stmt.source.value));
      }
    }
    if (stmt.type === 'ExportDefaultDeclaration' && stmt.declaration.type === 'ObjectExpression') record.object = stmt.declaration;
    if (stmt.type === 'ExportNamedDeclaration' && stmt.source && stmt.specifiers.some(
      s => name(s.exported) === 'default' && name(s.local) === 'default'
    )) record.forward = resolve(stmt.source.value);
  }
  if (record.object || record.forward) catalogModules.set(file, record);
}

function staticMessages(file, stack = new Set()) {
  const record = catalogModules.get(file);
  if (!record || stack.has(file)) return null;
  const next = new Set(stack).add(file);
  if (record.forward) return staticMessages(record.forward, next);
  const sources = new Set([file]);
  const overrides = [];
  function readImportedMember(node) {
    const keys = [];
    let root = node;
    while (root.type === 'MemberExpression') {
      const key = root.property;
      if (root.computed ? key.type !== 'Literal' || typeof key.value !== 'string' : key.type !== 'Identifier') return null;
      keys.unshift(name(key));
      root = root.object;
    }
    if (root.type !== 'Identifier') return null;
    const source = staticMessages(record.imports.get(root.name), next);
    if (!source) return null;
    for (const part of source.sources) sources.add(part);
    return keys.reduce((value, key) =>
      value && typeof value === 'object' && Object.hasOwn(value, key) ? value[key] : null, source.data);
  }

  function read(node) {
    if (node.type === 'MemberExpression') return readImportedMember(node);
    if (node.type === 'Literal' && typeof node.value === 'string') return node.value;
    if (node.type === 'ObjectExpression') {
      const out = Object.create(null);
      for (const prop of node.properties) {
        let values;
        if (prop.type === 'SpreadElement') {
          values = readImportedMember(prop.argument);
          if (!values || typeof values !== 'object') return null;
        } else {
          if (prop.computed || prop.kind !== 'init' || prop.method) return null;
          const value = read(prop.value);
          if (value === null) return null;
          values = { [name(prop.key)]: value };
        }
        for (const [key, value] of Object.entries(values)) {
          if (Object.hasOwn(out, key)) overrides.push({ key, line: prop.loc.start.line });
          out[key] = value;
        }
      }
      return out;
    }
    return null;
  }
  const data = read(record.object);
  return data && { data, sources, overrides };
}

function composeCatalogs() {
  const locales = ['en','fa','de','es','nl','zh'];
  const indexed = new Map(rows.map(row => [row.file, row]));
  for (const [file, record] of catalogModules) {
    if (!record.object || !record.object.properties.some(p => p.type === 'SpreadElement' ||
      p.value?.properties?.some(child => child.type === 'SpreadElement'))) continue;
    const resolved = staticMessages(file);
    if (!resolved || resolved.sources.size < 2) continue;
    const {data, sources, overrides} = resolved;
    if (!locales.every(key => data[key] && typeof data[key] === 'object' &&
      Object.values(data[key]).every(v => typeof v === 'string'))) continue;
    const line = record.object.loc.start.line;
    const row = indexed.get(file);
    const existing = row.catalogs.find(c => c.line === line);
    const composed = {line, languages: data, partial:false, sources:[...sources], overrides};
    if (existing) Object.assign(existing, composed);
    else row.catalogs.push(composed);
    for (const source of sources) {
      if (source === file) continue;
      const sourceLine = catalogModules.get(source)?.object?.loc.start.line;
      const fragment = indexed.get(source)?.catalogs.find(c => c.line === sourceLine);
      if (!fragment || fragment.partial) continue;
      if (Object.entries(fragment.languages).every(([locale, table]) =>
        Object.entries(table).every(([key, value]) => data[locale]?.[key] === value))) {
        (fragment.composedInto ||= []).push(file);
      }
    }
  }
}

for(const file of input.files){
  try {
    const source=fs.readFileSync(path.join(input.root,file),'utf8');
    const res={file,imports:[],symbols:[],sites:[],css:[],dynamic:[],catalogs:[]};
    if(file.endsWith('.css')){
      const ast=postcss.parse(source,{from:file});
      ast.walkAtRules('import', rule => {
        const match = /^(?:url\(\s*)?["']([^"']+)["']/.exec(rule.params);
        if (match) res.imports.push({value:match[1],kind:'css-import',symbols:[],line:rule.source.start.line});
        else res.dynamic.push({line:rule.source.start.line,kind:'css-import'});
      });
      ast.walkDecls(d=>{let parents=[];for(let p=d.parent;p&&p.type!=='root';p=p.parent)parents.unshift(p.type==='rule'?p.selector:('@'+p.name+' '+p.params).trim());res.css.push({line:d.source.start.line,property:d.prop,value:d.value,important:!!d.important,scope:parents});});
    }else{
      let ast;try{ast=acorn.parse(source,{ecmaVersion:'latest',sourceType:'module',locations:true,allowHashBang:true});}catch(e){if(!file.endsWith('.cjs'))throw e;ast=acorn.parse(source,{ecmaVersion:'latest',sourceType:'script',locations:true,allowHashBang:true});}
      if (file.startsWith('frontend/i18n/') || file.startsWith('frontend/app/')) collectModule(file, ast);
      function ref(n,kind,symbols=[]){if(n?.type==='Literal'&&typeof n.value==='string'){res.imports.push({value:n.value,kind,symbols,line:n.loc.start.line,start:Buffer.byteLength(source.slice(0,n.start)),end:Buffer.byteLength(source.slice(0,n.end))});}else res.dynamic.push({line:n?.loc?.start?.line||0,kind});}
      walk(ast,n=>{
        if(['ImportDeclaration','ExportNamedDeclaration','ExportAllDeclaration'].includes(n.type)&&n.source)ref(n.source,n.type,(n.specifiers||[]).map(s=>s.type==='ImportDefaultSpecifier'?'default':name(s.imported||s.local)||'*'));
        if(n.type==='ImportExpression')ref(n.source,'dynamic-import');
        if(n.type==='CallExpression'&&name(n.callee)==='require')ref(n.arguments[0],'require');
        if(n.type==='NewExpression'&&name(n.callee)==='URL'&&source.slice(n.start,n.end).includes('import.meta.url'))ref(n.arguments[0],'relative-url');
        if(n.type==='MetaProperty'&&name(n.meta)==='import'&&name(n.property)==='meta')res.sites.push({kind:'import-meta',line:n.loc.start.line,symbol:'import.meta',value:''});
        if(n.type==='ObjectExpression' && /(?:i18n\/|\/(?:climate|soil|water|tissue)\/)/.test(file)){
          const props=n.properties.filter(p=>p.type==='Property'&&!p.computed);const locales=props.filter(p=>['fa','en','de','es','nl','zh'].includes(name(p.key))&&p.value.type==='ObjectExpression');
          if(locales.length>=2){const languages={};let partial=false;for(const p of locales){const entries={};for(const item of p.value.properties){if(item.type==='Property'&&!item.computed&&item.value.type==='Literal'&&typeof item.value.value==='string'){const k=name(item.key);entries[k]=item.value.value;}else partial=true;}languages[name(p.key)]=entries;}res.catalogs.push({line:n.loc.start.line,languages,partial});}
        }
        if(['FunctionDeclaration','ClassDeclaration'].includes(n.type)&&n.id)res.symbols.push({kind:n.type,name:n.id.name,line:n.loc.start.line});
        if(n.type==='VariableDeclarator'&&n.id?.type==='Identifier'&&['ArrowFunctionExpression','FunctionExpression'].includes(n.init?.type))res.symbols.push({kind:n.init.type,name:n.id.name,line:n.loc.start.line});
        if(n.type==='CallExpression' && /^(solver|calculator)\.(set[A-Z]|runSolve$|applyRecipe$|applySolverResult$|calculateAndRender$|invalidateRecommendation$)/.test(name(n.callee))){
          res.sites.push({kind:'nutrition-controller-call',line:n.loc.start.line,symbol:name(n.callee),value:''});
        }
        if(n.type==='CallExpression'){
          const callee=name(n.callee), a=n.arguments[0], value=a?.type==='Literal'?String(a.value):'';
          if (callee.endsWith('.style.setProperty') && value.startsWith('--') && n.arguments.length >= 2) {
            res.sites.push({kind:'runtime-token',line:n.loc.start.line,symbol:callee,value});
          }
          let kind='';if(/(^|\.)(t|translate|tKey|tr)$/.test(callee))kind='translation';else if(/(^|\.)(addEventListener|removeEventListener|dispatchEvent)$/.test(callee))kind='controller';else if(/storage|getItem|setItem|recordArchive|removeItem/i.test(callee))kind='storage';else if(/print|report|pdf/i.test(callee))kind='report';
          if(kind)res.sites.push({kind,line:n.loc.start.line,symbol:callee,value});
        }
        if(n.type==='NewExpression' && /(?:^|\.)(?:CustomEvent|BroadcastChannel)$/.test(name(n.callee))) {
          const value=n.arguments[0]?.type==='Literal'?String(n.arguments[0].value):'';
          res.sites.push({kind:'cross-context-channel',line:n.loc.start.line,symbol:name(n.callee),value});
        }
        if(n.type==='CallExpression' && /(?:^|\.)(?:getItem|setItem|removeItem|openDB)$/.test(name(n.callee))) {
          const value=n.arguments[0]?.type==='Literal'?String(n.arguments[0].value):'';
          res.sites.push({kind:'storage-key',line:n.loc.start.line,symbol:name(n.callee),value});
        }
        if(n.type==='AssignmentExpression'&&n.left.type==='MemberExpression'){
          const global=name(n.left);if(/^(?:window|globalThis)\.[A-Za-z_$][\w$]*$/.test(global))res.sites.push({kind:'global-write',line:n.loc.start.line,symbol:global,value:global});const s=name(n.left);if(/\.(font|fillStyle|strokeStyle|color|fontFamily|fontSize)$/.test(s))res.sites.push({kind:/font/i.test(s)?'typography':'palette',line:n.loc.start.line,symbol:s,value:source.slice(n.right.start,n.right.end).slice(0,200)});}
      });
    }
    rows.push(res);
  } catch(e){errors.push({file,error:String(e.message||e)});}
}
composeCatalogs();
process.stdout.write(JSON.stringify({rows,errors}));

