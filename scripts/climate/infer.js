// Dedicated worker for one verified model. The parent owns timeout, cancellation and lifecycle.
import { Wllama } from "./node_modules/@wllama/wllama/esm/index.js";
import { sha256 } from "@noble/hashes/sha256";
import { bytesToHex } from "@noble/hashes/utils";

let engine,model,verifiedFile;
self.onmessage=async ({data:{file,prompt,shorter=[],choices,chat,verifyOnly,install}})=>{
  try{
    if(file){
    if(![396705472,1107409472].includes(file.size)){self.postMessage({error:"incompleteModel"});return;}
    const hash=sha256.create();
    for(let offset=0;offset<file.size;offset+=4194304){
      hash.update(new Uint8Array(await file.slice(offset,offset+4194304).arrayBuffer()));
      self.postMessage({progress:Math.min(1,(offset+4194304)/file.size)});
    }
    const digest=bytesToHex(hash.digest());
    model={
      ac2d97712095a558e31573f62f466a3f9d93990898b0ec79d7c974c1780d524a:"0.6B",
      b139949c5bd74937ad8ed8c8cf3d9ffb1e99c866c823204dc42c0d91fa181897:"1.7B"
    }[digest];
    if(!model){self.postMessage({error:"wrongFile"});return;}
    verifiedFile=file;
    }
    if(!verifiedFile)throw Error("missing model");
    if(verifyOnly&&!install){self.postMessage({model,verified:true});return;}
    if(!engine){
    engine=new Wllama({"single-thread/wllama.wasm":new URL("./wllama.wasm",self.location.href).href});
    try{await engine.loadModel([verifiedFile],{n_ctx:2048,n_batch:64,n_threads:1});}
    catch{self.postMessage({error:"runtime"});return;}
    }
    if(install){self.postMessage({model,verified:true,loaded:true});return;}
    let length=(await engine.tokenize(prompt,true)).length;
    if(chat){
      for(const candidate of shorter){
        if(length<=1780)break;
        prompt=candidate;
        length=(await engine.tokenize(prompt,true)).length;
      }
      if(length>1780){self.postMessage({error:"tooLong"});return;}
      const answer=await engine.createCompletion(prompt,{nPredict:256,useCache:true,sampling:{temp:0.15,top_p:0.9},
        onNewToken:(_token,_bytes,partial)=>{
          if(!partial.includes("<"))self.postMessage({partial});
        }});
      const text=answer.split("<|im_end|>")[0].replace(/<think>[\s\S]*?<\/think>/g,"").trim();
      if(!text||text.includes("<think>"))throw Error("empty");
      self.postMessage({answer:text,model});
      return;
    }
    if(length>1000)throw Error();
    const grammar="root ::= "+choices.map(x=>JSON.stringify(x)).join(" | ")+"\n";
    const answer=await engine.createCompletion(prompt,{nPredict:1,sampling:{temp:0,grammar}});
    const choice=answer.trim();
    if(!choices.includes(choice))throw Error();
    self.postMessage({choice,model});
  }catch{self.postMessage({error:"fallback"});}

};

