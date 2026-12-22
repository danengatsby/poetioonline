/* Private browser drafts. Only the normal publish request sends writing to the server. */
(function(){
"use strict";
const prefix=user=>"poetio:write:v1:"+user.id+":"+user.joined+":";
const volatile=new Map();
function read(store,key){
  try { return window[store].getItem(key); } catch { return null; }
}
function put(store,key,value){
  try { window[store].setItem(key,value); return true; } catch { return false; }
}
function erase(store,key){
  try { window[store].removeItem(key); } catch { /* storage disabled */ }
}
function context(params){
  if(params.get("edit")) return "edit:"+params.get("edit");
  const opts=new URLSearchParams();
  for(const name of ["challenge","contest","form","from","prompt"]){
    if(params.get(name)) opts.set(name,params.get(name));
  }
  return "new:"+opts;
}
P.writeDrafts={
  clear(user=P.ME, tabOnly=false){
    if(!user) return;
    const start=prefix(user);
    if(P.ME && prefix(P.ME)===start) erase("sessionStorage","poetio_draft");
    for(const key of volatile.keys()) if(key.startsWith(start)) volatile.delete(key);
    for(const store of tabOnly ? ["sessionStorage"] : ["localStorage","sessionStorage"]){
      try {
        for(const key of Object.keys(window[store])) if(key.startsWith(start)) erase(store,key);
      } catch { /* storage disabled */ }
    }
  },
  open(params){
    const key=prefix(P.ME)+context(params);
    let baseline=read("localStorage",key);
    // Keep an independent tab copy if another editor has written a newer version.
    let tabCopy=read("sessionStorage",key);
    let memory=volatile.get(key);
    const raw=memory||tabCopy||baseline;
    let saved=null;
    try {
      const draft=JSON.parse(raw);
      if(draft?.fields && Array.isArray(draft.checked) && Number.isFinite(draft.time)) saved=draft;
    } catch { /* a damaged entry must not prevent editing */ }
    return {
      saved,
      get mode(){ return volatile.has(key)?"memory":tabCopy?"tab":"browser"; },
      write(draft){
        const text=JSON.stringify(draft);
        // Persist on input, so even a reload before the next timer tick is safe.
        const current=!tabCopy && read("localStorage",key)===baseline;
        if(current && put("localStorage",key,text)){
          baseline=text;
        }else if(put("sessionStorage",key,text)){
          // A quota failure must not leave the old text to reappear after publishing.
          if(current && baseline && read("localStorage",key)===baseline) erase("localStorage",key);
          tabCopy=text;
        }else{
          memory=text;
          volatile.set(key,memory);
          return;
        }
        memory=undefined;
        volatile.delete(key);
      },
      remove(){
        // A delayed confirmation must not erase a newer edit in a reopened form.
        if(!tabCopy && read("localStorage",key)===baseline) erase("localStorage",key);
        if(tabCopy && read("sessionStorage",key)===tabCopy) erase("sessionStorage",key);
        if(memory && volatile.get(key)===memory) volatile.delete(key);
      }
    };
  }
};
})();
