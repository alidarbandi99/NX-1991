// All exports release their object URL, including when the host rejects a click.
export function downloadBlob(blob, filename, { attach = false } = {}) {
  const url = window.URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  try {
    anchor.href = url;
    anchor.download = filename;
    if (attach) document.body.append(anchor);
    anchor.click();
  } finally {
    if (attach) anchor.remove();
    window.setTimeout(() => window.URL.revokeObjectURL(url), 1000);
  }
}

export function downloadJson(data, filename, options) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  downloadBlob(blob, filename, options);
}

export function downloadText(text, filename) {
  if (typeof text !== "string" || !text.trim()) return;
  downloadBlob(new Blob([text], { type: "text/plain;charset=utf-8" }), filename);
}

// Data-neutral assembly of UTF-8 fragments and binary chunks, preserving byte offsets.
export function byteSequence() {
  const chunks = [];
  const encoder = new TextEncoder();
  let length = 0;
  return {
    append(...parts) {
      const start = length;
      for (const part of parts) {
        const bytes = typeof part === "string" ? encoder.encode(part) : part;
        chunks.push(bytes);
        length += bytes.byteLength;
      }
      return start;
    },
    appendRecords(records, prefix, suffix) {
      return records.map((parts, index) => this.append(String(index + 1), prefix, ...parts, suffix));
    },
    blob(type) { return new Blob(chunks, { type }); },
  };
}

// File handling only. The caller validates and applies its own versioned document.
export function bindJsonTransfer(anchor,{i18n,filename,importKey,exportKey,read,receive,version,failed}) {
  const button=(key)=>{
    const node=document.createElement("button");
    node.type="button";
    node.className=anchor.className;
    node.dataset.i18n=key;
    node.textContent=i18n.t(key);
    return node;
  };
  const upload=button(importKey),save=button(exportKey);
  const input=document.createElement("input");
  input.type="file";
  input.accept=".json,application/json";
  input.hidden=true;
  anchor.after(upload,save,input);
  let generation=0;
  upload.onclick=()=>input.click();
  save.onclick=()=>{
    try {
      const doc=read();
      if(!doc)throw Error("missing");
      downloadJson(doc,filename,{attach:true});
    }catch{failed();}
  };
  input.onchange=async()=>{
    const file=input.files[0];
    if(!file)return;
    const token=++generation,revision=version();
    const current=()=>token===generation&&revision===version()&&anchor.isConnected;
    try{
      if(file.size>1048576)throw Error("size");
      const doc=JSON.parse(await file.text());
      if(current())await receive(doc,current);
    }catch{if(current())failed();}
    finally{if(token===generation)input.value="";}
  };
  return save;
}
