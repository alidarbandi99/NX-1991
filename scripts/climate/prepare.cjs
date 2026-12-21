// Stage in the disposable Android checkout before generating the offline asset manifest.
const path=require("node:path");
const fs=require("node:fs");
const root=path.resolve(__dirname,"../../frontend/app/climate");
if(!fs.existsSync(path.join(root,"workspace.html")))process.exit(0);
const build=require("node:module").createRequire(path.resolve(__dirname,"../owners/package.json"))("esbuild");
const dir=path.join(root,"vendor","inference");
fs.mkdirSync(dir,{recursive:true});
build.buildSync({entryPoints:[path.join(__dirname,"infer.js")],outfile:path.join(dir,"infer.js"),
  format:"esm",platform:"browser",bundle:true,minify:true,legalComments:"inline",
  define:{"document.baseURI":"self.location.href"}});
const runtime=path.join(__dirname,"node_modules/@wllama/wllama");
fs.copyFileSync(path.join(runtime,"esm/single-thread/wllama.wasm"),path.join(dir,"wllama.wasm"));
for(const [src,file] of [[path.join(runtime,"LICENCE"),"wllama"],[path.join(__dirname,"node_modules/@noble/hashes/LICENSE"),"noble"],[path.join(__dirname,"llama-LICENSE"),"llama"]]){
  fs.copyFileSync(src,path.join(dir,file+"-LICENSE.txt"));
}
// Only the mobile build checkout has the pinned offline packager restored.
// Extend its fixed allowlist before it computes integrity hashes and the SW cache.
const packager=path.join(__dirname,"../build_offline_web.py");
if(fs.existsSync(packager)){
  const code=fs.readFileSync(packager,"utf8");
  const entry="connect-src 'self' ";
  if(!code.includes(entry))throw Error("Check offline packager CSP");
  const origins=["https://oai.aihorde.net","https://huggingface.co","https://cas-bridge.xethub.hf.co","https://cdn-lfs.huggingface.co","https://cdn-lfs-us-1.hf.co","https://cdn-lfs.hf.co","https://cdn-lfs-eu-1.hf.co"];
  const missing=origins.filter(origin=>!code.includes(origin+" "));
  if(missing.length)fs.writeFileSync(packager,code.replace(entry,entry+missing.join(" ")+" "));
}
