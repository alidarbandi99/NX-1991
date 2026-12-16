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
for(const file of input.files){
  try {
    const source=fs.readFileSync(path.join(input.root,file),'utf8');
    const res={file,imports:[],symbols:[],sites:[],css:[],dynamic:[],catalogs:[]};
    if(file.endsWith('.css')){
      const ast=postcss.parse(source,{from:file});
      ast.walkDecls(d=>{let parents=[];for(let p=d.parent;p&&p.type!=='root';p=p.parent)parents.unshift(p.type==='rule'?p.selector:'@'+p.name+' '+p.params);res.css.push({line:d.source.start.line,property:d.prop,value:d.value,important:!!d.important,scope:parents});});
    }else{
      let ast;try{ast=acorn.parse(source,{ecmaVersion:'latest',sourceType:'module',locations:true,allowHashBang:true});}catch(e){if(!file.endsWith('.cjs'))throw e;ast=acorn.parse(source,{ecmaVersion:'latest',sourceType:'script',locations:true,allowHashBang:true});}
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
        if(n.type==='CallExpression'){
          const callee=name(n.callee), a=n.arguments[0], value=a?.type==='Literal'?String(a.value):'';
          let kind='';if(/(^|\.)(t|translate|tKey|tr)$/.test(callee))kind='translation';else if(/(^|\.)(addEventListener|removeEventListener|dispatchEvent)$/.test(callee))kind='controller';else if(/storage|getItem|setItem|recordArchive|removeItem/i.test(callee))kind='storage';else if(/print|report|pdf/i.test(callee))kind='report';
          if(kind)res.sites.push({kind,line:n.loc.start.line,symbol:callee,value});
        }
        if(n.type==='AssignmentExpression'&&n.left.type==='MemberExpression'){const s=name(n.left);if(/\.(font|fillStyle|strokeStyle|color|fontFamily|fontSize)$/.test(s))res.sites.push({kind:/font/i.test(s)?'typography':'palette',line:n.loc.start.line,symbol:s,value:source.slice(n.right.start,n.right.end).slice(0,200)});}
      });
    }
    rows.push(res);
  } catch(e){errors.push({file,error:String(e.message||e)});}
}
process.stdout.write(JSON.stringify({rows,errors}));
