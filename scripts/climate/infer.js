// Single-use dedicated worker. The parent owns timeout, cancellation and lifecycle.
import { Wllama } from "./node_modules/@wllama/wllama/esm/index.js";
import { sha256 } from "@noble/hashes/sha256";
import { bytesToHex } from "@noble/hashes/utils";

self.onmessage=async ({data:{file,prompt,choices}})=>{
  let engine;
  try{
    const hash=sha256.create();
    for(let offset=0;offset<file.size;offset+=4194304){
      hash.update(new Uint8Array(await file.slice(offset,offset+4194304).arrayBuffer()));
      self.postMessage({progress:Math.min(1,(offset+4194304)/file.size)});
    }
    const digest=bytesToHex(hash.digest());
    const model={
      ac2d97712095a558e31573f62f466a3f9d93990898b0ec79d7c974c1780d524a:"0.6B",
      b139949c5bd74937ad8ed8c8cf3d9ffb1e99c866c823204dc42c0d91fa181897:"1.7B"
    }[digest];
    if(!model){self.postMessage({error:"wrongFile"});return;}
    engine=new Wllama({"single-thread/wllama.wasm":new URL("./wllama.wasm",self.location.href).href});
    await engine.loadModel([file],{n_ctx:1024,n_batch:64,n_threads:1});
    if((await engine.tokenize(prompt,true)).length>1000)throw Error();
    const grammar="root ::= "+choices.map(x=>JSON.stringify(x)).join(" | ")+"\n";
    const answer=await engine.createCompletion(prompt,{nPredict:1,sampling:{temp:0,grammar}});
    const choice=answer.trim();
    if(!choices.includes(choice))throw Error();
    self.postMessage({choice,model});
  }catch{self.postMessage({error:"fallback"});}
  finally{await engine?.exit().catch(()=>{});}
};
