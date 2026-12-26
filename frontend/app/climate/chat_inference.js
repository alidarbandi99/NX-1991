// The packaged Python worker has no network sockets. Keep all scientific
// computation inside that worker and hand only the language step to the host.
export async function deviceReady(){
  try{
    return typeof globalThis.LanguageModel?.create==="function" &&
      await globalThis.LanguageModel.availability({expectedOutputs:[{type:"text",languages:["fa"]}]})==="available";
  }catch{return false;}
}

async function generate(request,signal,token){
  const input=JSON.stringify(request.data);
  let text;
  if(token){
    const res=await fetch("https://api.groq.com/openai/v1/chat/completions",{
      method:"POST",redirect:"error",credentials:"omit",referrerPolicy:"no-referrer",signal,
      headers:{"Content-Type":"application/json","Authorization":"Bearer "+token},
      body:JSON.stringify({model:"openai/gpt-oss-120b",temperature:0.15,reasoning_effort:"low",
        max_completion_tokens:3000,response_format:{type:"json_object"},
        messages:[{role:"system",content:request.instructions},{role:"user",content:input}]})
    });
    if(!res.ok)throw Error();
    const item=(await res.json()).choices?.[0];
    if(item?.finish_reason!=="stop")throw Error();
    text=item.message.content;
  }else{
    const model=await globalThis.LanguageModel.create({signal,expectedOutputs:[{type:"text",languages:["fa"]}],
      initialPrompts:[{role:"system",content:request.instructions}]});
    try{text=await model.prompt(input,{signal});}finally{model.destroy();}
  }
  if(typeof text!=="string"||text.length>32000)throw Error();
  const result=JSON.parse(text);
  if(!result||Array.isArray(result)||typeof result!=="object")throw Error();
  return result;
}

export async function askClimate(api,payload,signal,token){
  const results=[];
  for(let i=0;i<3;i++){
    const answer=await api.postJson("/climate/expert-question",{...payload,inference_results:results},"Climate",{signal});
    if(!answer?.inference_request)return answer;
    if(payload.conversation_provider!=="device"||i===2||signal.aborted)throw Error();
    try{results.push(await generate(answer.inference_request,signal,token));}
    catch(error){if(signal.aborted)throw error;results.push({});}
  }
  throw Error();
}
