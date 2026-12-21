// npm ci --prefix scripts/owners --ignore-scripts && node scripts/owners/stage.cjs <new staging directory>
const fs=require("node:fs/promises");
const path=require("node:path");
const {bundle}=require("../bundle_owners.cjs");
async function stage(destination){
  if(!destination) throw Error("Specify a new staging directory");
  const source=await fs.realpath(path.resolve(__dirname,"../../frontend"));
  const target=path.resolve(destination);
  const parent=await fs.realpath(path.dirname(target));
  if(parent===source||parent.startsWith(source+path.sep)) throw Error("Outside frontend only");
  await fs.mkdir(target);
  try{
    await fs.cp(source,target,{recursive:true});
    await bundle(target);
  }catch(error){
    await fs.rm(target,{recursive:true,force:true});
    throw error;
  }
}
stage(process.argv[2]).catch(error=>{console.error(error);process.exitCode=1;});
