/* Build-time only: bundle each installed owner independently, keeping public
 * services and owner dictionaries external. Never write into source frontend. */
"use strict";
const fs = require("node:fs/promises");
const path = require("node:path");
const esbuild = require("node:module").createRequire(path.join(__dirname,"owners","package.json"))("esbuild");
async function bundle(root) {
  const app = path.join(root, "app");
  const entries = await fs.readdir(app, {withFileTypes:true});
  for (const entry of entries.filter(value => value.isDirectory())) {
    const dir = path.join(app, entry.name);
    const files = await fs.readdir(dir, {withFileTypes:true});
    const names = files.filter(value => value.isFile() && value.name.endsWith(".js")).map(value => value.name);
    if (!names.length || !files.some(value=>value.name==="workspace.html")) continue;
    const owner = await esbuild.build({
      absWorkingDir: dir, entryPoints: names, outdir: dir, bundle: true,
      allowOverwrite:true, format:"esm", platform:"browser", splitting:true, minify:true,
      chunkNames:"owner-chunk-[hash]", sourcemap:false, legalComments:"inline",
      write:false, metafile:true, logLevel:"silent",
      plugins:[{name:"owner-boundary",setup(build){
        build.onResolve({filter:/^\./}, args => {
          const resolved = path.resolve(args.resolveDir,args.path);
          if (!resolved.startsWith(dir+path.sep)) {
            const relative = path.relative(app,resolved);
            if (relative.split(path.sep).length > 1 && !relative.startsWith(".."+path.sep))
              throw Error("Cross-owner dependency: " + args.importer + " -> " + args.path);
            return {path:args.path,external:true};
          }
          if (resolved.startsWith(path.join(dir,"vendor")+path.sep)) return {path:args.path,external:true};
        });
      }}],
    });
    for (const input of Object.keys(owner.metafile.inputs)) {
      if (!path.resolve(dir,input).startsWith(dir+path.sep)) throw Error("Mixed owner chunk: "+input);
    }
    for (const output of owner.outputFiles) {
      if (path.dirname(output.path)!==dir) throw Error("Invalid output path");
      await fs.writeFile(output.path,output.contents);
    }
    console.log("OWNER_BUNDLE",entry.name,names.length,owner.outputFiles.length);
  }
}
if (require.main===module) {
  const root=process.argv[2] && path.resolve(process.argv[2]);
  if (!root || path.basename(root)==="frontend") throw Error("Use a disposable build output, not the source frontend");
  bundle(root).catch(error=>{console.error(error);process.exitCode=1;});
}
module.exports={bundle};
