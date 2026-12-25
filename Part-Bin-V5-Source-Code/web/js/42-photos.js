/* =====================================================================
   Parts Bin, photos live in IndexedDB, not localStorage (5.0.1, 30 Sep 2026)
   ---------------------------------------------------------------------
   localStorage is capped at ~10 MB (5,242,880 characters, measured) and
   photos were ~58% of it. IndexedDB "pb_photos" (store "p") has no such cap:
   it may use a large share of the disk (Settings shows the real number), and
   navigator.storage.persist() asks WebView2 never to clear it to free space.

   In memory NOTHING changes: state.items[..].img, order line photos, project
   photos, placeholder drawings… are still the full "data:…" text, so every
   other module works as before. Only the saved text differs:
   - pbPhotoJSON(v) (used by pbWriteData in 01-core) writes a "data:" string of
     100+ characters as "@@pbphoto:<key>@@", but ONLY once that exact photo is
     in IndexedDB, written with strict durability and read back identical.
     Until then it is written inline, as before, and queued; when the queue is
     stored, the data is written again with the reference.
   - At start (__pbPhotosP) every reference in state is swapped back for its
     photo. A reference whose photo is missing stays as it is (never dropped);
     pbImgSrc shows no picture for it and "Bring back missing photos" can fill it.
   - Old data with photos inline loads exactly as before and is moved the
     first time it is saved. No data-version change: an older Parts Bin would
     show no photos but keeps the references, and the photos stay here.
   pbPhotoGc() removes photos nothing uses any more, once at start; Reset data removes the store (pbPhotoClear).
   The TV window reads the same store (js/tv.js). Keys use the same hash as the
   undo photo store (js/37-history.js): two 32-bit hashes + length.
   ===================================================================== */
const PBP_MIN=100;
const pbpMem=new Map(),pbpKeyC=new Map(),pbpSaved=new Set(),pbpPend=new Map();
let pbpReady=false,pbpDbP=null,pbpFlushT=null,pbpMissing=[],pbpPersisted=null;
const pbpIsPhoto=x=>typeof x==="string"&&x.length>=PBP_MIN&&x.startsWith("data:");
const pbpIsRef=x=>typeof x==="string"&&/^@@pbphoto:[0-9a-z-]+@@$/.test(x);
function pbpHash(s){let a=0x811c9dc5,b=5381;for(let i=0;i<s.length;i++){const c=s.charCodeAt(i);a=Math.imul(a^c,16777619);b=(Math.imul(b,33)+c)|0;}return (a>>>0).toString(36)+"-"+(b>>>0).toString(36)+"-"+s.length.toString(36);}
function pbpKeyOf(d){let k=pbpKeyC.get(d);if(!k){k=pbpHash(d);pbpKeyC.set(d,k);}return k;}
function pbpDb(){if(!pbpDbP)pbpDbP=new Promise((res,rej)=>{if(!window.indexedDB)return rej(new Error("no IndexedDB"));const r=indexedDB.open("pb_photos",1);r.onupgradeneeded=()=>r.result.createObjectStore("p");r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);r.onblocked=()=>rej(new Error("photo store blocked"));});return pbpDbP;}
const pbpReq=r=>new Promise((res,rej)=>{r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);});
/* Every string in o (any depth) through fn; fn returns a replacement or undefined. */
function pbpEach(o,fn,d){if(!o||typeof o!=="object"||(d|0)>40)return;for(const k of Object.keys(o)){const v=o[k];if(typeof v==="string"){const r=fn(v);if(r!==undefined)o[k]=r;}else if(v&&typeof v==="object")pbpEach(v,fn,(d|0)+1);}}
const PBP_STATE=()=>[state.items,state.projects,state.orders,state.compartments,state.materials,state.locations,state.settings];

function pbPhotoJSON(v){
  if(!pbpReady)return JSON.stringify(v);
  return JSON.stringify(v,function(k,x){
    if(!pbpIsPhoto(x))return x;
    const key=pbpKeyOf(x);if(pbpSaved.has(key))return "@@pbphoto:"+key+"@@";
    pbpMem.set(key,x);pbpPend.set(key,x);if(!pbpFlushT)pbpFlushT=setTimeout(pbpFlush,50);
    return x;
  });
}
/* Store photos, check them, then mark them saved. Resolves true when all are in. */
async function pbpStore(m){
  if(!m.size)return true;
  const db=await pbpDb();
  await new Promise((res,rej)=>{const t=db.transaction("p","readwrite",{durability:"strict"}),st=t.objectStore("p");m.forEach((v,k)=>st.put(v,k));t.oncomplete=res;t.onerror=t.onabort=()=>rej(t.error);});
  const st=db.transaction("p").objectStore("p");let ok=true;
  for(const [k,v] of m){const got=await pbpReq(st.get(k));if(got===v)pbpSaved.add(k);else ok=false;}
  return ok;
}
async function pbpFlush(){
  pbpFlushT=null;if(!pbpPend.size)return;const m=new Map(pbpPend);pbpPend.clear();
  try{await pbpStore(m);}catch(e){console.error("Parts Bin: photo store",e);return;}   /* stays inline; queued again on the next save */
  if(window.__pbHalt)return;
  try{pbWriteData();}catch(e){console.warn("Parts Bin: rewriting with photo references",e);}   /* same data, photos as references */
}
/* A copy of v with every reference swapped for its photo (for backup files). */
function pbPhotoResolve(v){const c=JSON.parse(JSON.stringify(v));if(c&&typeof c==="object")pbpEach(c,x=>pbpIsRef(x)&&pbpMem.has(x.slice(10,-2))?pbpMem.get(x.slice(10,-2)):undefined);return c;}
/* JSON of v with its photos stored first (for writing a recovery copy back). */
async function pbPhotoPack(v){const m=new Map();pbpEach({v},x=>{if(pbpIsPhoto(x)){const k=pbpKeyOf(x);if(!pbpSaved.has(k))m.set(k,x);pbpMem.set(k,x);}});try{await pbpStore(m);}catch(_){}return pbpReady?pbPhotoJSON(v):JSON.stringify(v);}
/* Remove stored photos nothing in the data uses any more (a deleted part, a replaced photo). Runs once at start,
   after the data has been written with references. Anything in memory, queued, or still referenced (even a missing
   one) is kept. Undo keeps its own photo copies (pb_undo_photos), so Undo can still bring a removed photo back. */
async function pbPhotoGc(){
  if(!pbpReady||window.__pbHalt||pbpPend.size)return;
  const use=new Set();PBP_STATE().forEach(o=>pbpEach(o,x=>{if(pbpIsPhoto(x))use.add(pbpKeyOf(x));else if(pbpIsRef(x))use.add(x.slice(10,-2));}));
  const drop=[...pbpSaved].filter(k=>!use.has(k));if(!drop.length)return;
  try{const db=await pbpDb();await new Promise((res,rej)=>{const t=db.transaction("p","readwrite"),st=t.objectStore("p");drop.forEach(k=>st.delete(k));t.oncomplete=res;t.onerror=t.onabort=()=>rej(t.error);});
    drop.forEach(k=>{pbpSaved.delete(k);pbpMem.delete(k);});console.log("Parts Bin: removed "+drop.length+" unused photo(s) from the photo store");}catch(e){console.warn("Parts Bin: photo clean-up",e);}
}
function pbPhotoClear(){pbpReady=false;pbpSaved.clear();pbpMem.clear();pbpPend.clear();try{return pbpDb().then(db=>{db.close();pbpDbP=null;return new Promise(res=>{const r=indexedDB.deleteDatabase("pb_photos");r.onsuccess=r.onerror=r.onblocked=()=>res();});}).catch(()=>{});}catch(_){return Promise.resolve();}}
async function pbPhotoInfo(){let n=0,chars=0;pbpMem.forEach(v=>{n++;chars+=v.length;});let est=null;try{est=await navigator.storage.estimate();}catch(_){}return {n,chars,missing:pbpMissing.length,quota:est&&est.quota,usage:est&&est.usage,persisted:pbpPersisted};}

window.__pbPhotosP=(async function(){
  setTimeout(()=>{window.__pbPhotosDone=true;},10000);   /* never hold Claude back for long */
  if(window.__pbHalt)return;
  try{
    const db=await pbpDb();
    (await pbpReq(db.transaction("p").objectStore("p").getAllKeys())).forEach(k=>pbpSaved.add(k));
    const want=new Set();PBP_STATE().forEach(o=>pbpEach(o,x=>{if(pbpIsRef(x))want.add(x.slice(10,-2));}));
    if(want.size){const st=db.transaction("p").objectStore("p");for(const k of want){const v=await pbpReq(st.get(k));if(typeof v==="string")pbpMem.set(k,v);}}
    PBP_STATE().forEach(o=>pbpEach(o,x=>{if(!pbpIsRef(x))return;const k=x.slice(10,-2);if(pbpMem.has(k)){pbpKeyC.set(pbpMem.get(k),k);return pbpMem.get(k);}pbpMissing.push(k);}));
    pbpReady=true;
    if(pbpMissing.length){console.warn("Parts Bin: "+pbpMissing.length+" photo(s) not in the photo store",pbpMissing);try{(window.__pbErrors=window.__pbErrors||[]).push("photos: "+pbpMissing.length+" missing from the photo store");}catch(_){}}
    try{if(pbhBase)pbhBase=pbhCapture();}catch(_){}   /* the top Undo must not see "photos loaded" as a change */
    try{render();}catch(_){}
    try{if(navigator.storage&&navigator.storage.persist)pbpPersisted=await navigator.storage.persist();}catch(_){}
    /* Photos still saved inline (older data, or a save before this ran) move now. */
    try{pbWriteData();}catch(e){console.warn("Parts Bin: moving photos",e);}
    setTimeout(pbPhotoGc,3000);
  }catch(e){console.error("Parts Bin: photo store unavailable, photos stay in the data as before",e);}
  finally{window.__pbPhotosDone=true;}
})();
