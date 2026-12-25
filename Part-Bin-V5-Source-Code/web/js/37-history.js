/* =====================================================================
   Parts Bin, exact Undo / Redo (5.0.1)
   ---------------------------------------------------------------------
   One engine for both:
   • the Undo / Redo buttons at the top (next to the checklist button):
     every change in the app, a click, the assistant, Claude, is one step.
     Kept in memory for this session only (up to PBH_MAX steps).
   • "Changes by Claude": each Claude change keeps its own exact before/after
     (e.ch, saved in the log) so it can be undone and redone on its own.

   A change is recorded as the COMPLETE before and after copy (JSON text) of
   every object it touched, parts, orders, projects, compartments, tasks,
   events, plus what it added to / removed from the locations, materials and
   compartment-kind lists. Every field is kept, whatever it is.
   Undo/redo first checks that each touched object is still exactly what the
   change left behind; if anything differs it says what and changes nothing.

   Photos (any "data:" text, e.g. item.img, order line img, project photos)
   are swapped for "@@pbimg:<key>@@" in the saved copies and kept once each in
   a photo store: memory for this session + IndexedDB "pb_undo_photos"
   (NOT localStorage, so the log can't fill the ~10 MB storage the data lives in).
   ===================================================================== */
const PBH_COLLS={items:()=>state.items,orders:()=>state.orders,projects:()=>state.projects,compartments:()=>state.compartments,
  tasks:()=>typeof tasksArr==="function"?tasksArr():[],events:()=>typeof calEvents==="function"?calEvents():[],
  taskSeries:()=>typeof seriesArr==="function"?seriesArr():[]};
const PBH_LISTS={locations:()=>state.locations,materials:()=>state.materials,compKinds:()=>typeof customKinds==="function"?customKinds():[]};
const PBH_MAX=60;

/* ---------- photo store ---------- */
const pbhMem=new Map(),pbhPend=new Map();let pbhDbP=null;
function pbhHash(s){let a=0x811c9dc5,b=5381;for(let i=0;i<s.length;i++){const c=s.charCodeAt(i);a=Math.imul(a^c,16777619);b=(Math.imul(b,33)+c)|0;}return (a>>>0).toString(36)+"-"+(b>>>0).toString(36)+"-"+s.length.toString(36);}
/* JSON text -> the same text with photos swapped for keys (collect = remember the photos for later). */
function pbhExt(json,collect){return json.replace(/"(data:[^"]{100,})"/g,(m,d)=>{const k=pbhHash(d);if(collect&&!pbhMem.has(k)){pbhMem.set(k,d);pbhPend.set(k,d);}return '"@@pbimg:'+k+'@@"';});}
const pbhKeys=s=>{const out=[];String(s||"").replace(/"@@pbimg:([0-9a-z-]+)@@"/g,(m,k)=>{out.push(k);return m;});return out;};
const pbhInt=(s,ph)=>s.replace(/"@@pbimg:([0-9a-z-]+)@@"/g,(m,k)=>JSON.stringify(ph[k]));
function pbhDb(){if(!pbhDbP)pbhDbP=new Promise((res,rej)=>{if(!window.indexedDB)return rej(new Error("no IndexedDB"));const r=indexedDB.open("pb_undo_photos",1);r.onupgradeneeded=()=>r.result.createObjectStore("p");r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);});return pbhDbP;}
async function pbhFlush(){
  if(!pbhPend.size)return;const m=new Map(pbhPend);pbhPend.clear();
  try{const db=await pbhDb();await new Promise((res,rej)=>{const t=db.transaction("p","readwrite"),st=t.objectStore("p");m.forEach((v,k)=>st.put(v,k));t.oncomplete=res;t.onerror=()=>rej(t.error);t.onabort=()=>rej(t.error);});}
  catch(e){console.warn("undo photo store:",e);m.forEach((v,k)=>pbhPend.set(k,v));}
}
async function pbhGet(keys){
  const out={},miss=[];keys.forEach(k=>{if(pbhMem.has(k))out[k]=pbhMem.get(k);else if(!miss.includes(k))miss.push(k);});
  if(miss.length){try{const db=await pbhDb();await Promise.all(miss.map(k=>new Promise(res=>{const r=db.transaction("p").objectStore("p").get(k);r.onsuccess=()=>{if(typeof r.result==="string"){out[k]=r.result;pbhMem.set(k,r.result);}res();};r.onerror=()=>res();})));}catch(_){}}
  return out;
}
/* Drop stored photos no saved Claude change refers to any more (the session history lives in memory). */
async function pbhGc(){
  try{const keep=new Set();(state.settings.claudeLog||[]).forEach(e=>{if(e&&e.ch)pbhKeys(JSON.stringify(e.ch)).forEach(k=>keep.add(k));});
    const db=await pbhDb();await new Promise(res=>{const t=db.transaction("p","readwrite"),r=t.objectStore("p").openKeyCursor();r.onsuccess=()=>{const c=r.result;if(!c)return;if(!keep.has(c.key))t.objectStore("p").delete(c.key);c.continue();};t.oncomplete=res;t.onerror=res;});}catch(_){}
}

/* ---------- capture + diff ---------- */
function pbhCapture(){
  const c={},l={};
  for(const k in PBH_COLLS){const m=new Map();(PBH_COLLS[k]()||[]).forEach((o,i)=>{if(o&&o.id!=null)m.set(String(o.id),{s:JSON.stringify(o),i});});c[k]=m;}
  for(const k in PBH_LISTS)l[k]=JSON.stringify(PBH_LISTS[k]()||[]);
  return {c,l};
}
/* -> {c:{coll:{id:{b,a,bi,ai}}}, l:{list:{b,a}}} or null when nothing changed. b/a = JSON with photo keys, null = absent. */
function pbhDiff(B,A){
  const ch={c:{},l:{}};let n=0;
  for(const k in PBH_COLLS){const mb=B.c[k],ma=A.c[k];new Set([...mb.keys(),...ma.keys()]).forEach(id=>{const x=mb.get(id),y=ma.get(id);if(x&&y&&x.s===y.s)return;
    (ch.c[k]=ch.c[k]||{})[id]={b:x?pbhExt(x.s,true):null,a:y?pbhExt(y.s,true):null,bi:x?x.i:-1,ai:y?y.i:-1};n++;});}
  for(const k in PBH_LISTS)if(B.l[k]!==A.l[k]){ch.l[k]={b:B.l[k],a:A.l[k]};n++;}
  return n?ch:null;
}
const pbhSize=ch=>ch?JSON.stringify(ch).length:0;
function pbhName(k,o){if(!o)return k;if(k==="items")return (o.partId?o.partId+" ":"")+(o.name||"part");if(k==="tasks"||k==="taskSeries")return (k==="tasks"?"task":"weekly task")+" \""+(o.text||"")+"\"";if(k==="events")return "event \""+(o.title||"")+"\"";return ({orders:"order",projects:"project",compartments:"compartment"}[k]||k)+" \""+(o.name||"")+"\"";}
function pbhPlaceDupes(){const seen=new Map();let d=0;(state.compartments||[]).forEach(c=>(c.cells||[]).forEach(cell=>{if(cell&&typeof cellParts==="function")cellParts(cell).forEach(p=>{const n=(seen.get(p.itemId)||0)+1;seen.set(p.itemId,n);if(n>1)d++;});}));return d;}

/* Put the "to" side of a change back ("b" = undo, "a" = redo). Returns {ok} or {ok:false,msg}. Changes nothing unless ok. */
async function pbhSwap(ch,to){
  const from=to==="b"?"a":"b";
  const keys=[];for(const k in ch.c)for(const id in ch.c[k])keys.push(...pbhKeys(ch.c[k][id][to]));
  const ph=keys.length?await pbhGet(keys):{};const miss=keys.filter(k=>!(k in ph));
  if(miss.length)return {ok:false,msg:"The saved copy of "+miss.length+" photo"+(miss.length===1?"":"s")+" for this change is missing (for example after restoring a backup), so it can't be put back exactly. Nothing was changed."};
  /* the check runs after the photo lookup, so nothing can change in between */
  const clash=[];
  for(const k in ch.c){const arr=PBH_COLLS[k]();for(const id in ch.c[k]){const r=ch.c[k][id],o=arr.find(x=>x&&String(x.id)===id);const cur=o?pbhExt(JSON.stringify(o),false):null;
    if(cur!==r[from])clash.push(pbhName(k,o||JSON.parse(r[from]||r[to]||"null"))+(o?(r[from]?" was changed since":" exists again"):" is gone"));}}
  if(clash.length)return {ok:false,msg:"Can't "+(to==="b"?"undo":"redo")+" this exactly because "+clash.slice(0,4).join(", ")+(clash.length>4?" and "+(clash.length-4)+" more":"")+". Undo or redo the later changes to "+(clash.length===1?"it":"them")+" first. Nothing was changed."};
  const saved={},dup0=pbhPlaceDupes();
  for(const k in ch.c)saved[k]=PBH_COLLS[k]().slice();
  const savedL={};for(const k in ch.l)savedL[k]=PBH_LISTS[k]().slice();
  for(const k in ch.c){const arr=PBH_COLLS[k]();
    /* removals first, then puts in index order, so positions come back the same */
    Object.keys(ch.c[k]).forEach(id=>{if(ch.c[k][id][to]===null){const i=arr.findIndex(x=>x&&String(x.id)===id);if(i>=0)arr.splice(i,1);}});
    Object.keys(ch.c[k]).map(id=>[id,ch.c[k][id]]).filter(([,r])=>r[to]!==null).sort((x,y)=>x[1][to+"i"]-y[1][to+"i"]).forEach(([id,r])=>{
      const obj=JSON.parse(pbhInt(r[to],ph)),i=arr.findIndex(x=>x&&String(x.id)===id);
      if(i>=0)arr[i]=obj;else arr.splice(Math.max(0,Math.min(r[to+"i"],arr.length)),0,obj);});}
  for(const k in ch.l){const arr=PBH_LISTS[k](),want=JSON.parse(ch.l[k][to]),had=JSON.parse(ch.l[k][from]);
    const rm=had.filter(v=>!want.includes(v)),add=want.filter(v=>!had.includes(v));
    for(let i=arr.length-1;i>=0;i--)if(rm.includes(arr[i]))arr.splice(i,1);add.forEach(v=>{if(!arr.includes(v))arr.push(v);});}
  if(pbhPlaceDupes()>dup0){for(const k in saved){const arr=PBH_COLLS[k]();arr.length=0;arr.push(...saved[k]);}for(const k in savedL){const arr=PBH_LISTS[k]();arr.length=0;arr.push(...savedL[k]);}
    return {ok:false,msg:"Can't "+(to==="b"?"undo":"redo")+" this: a part would end up in two places at once (it has been moved since). Nothing was changed."};}
  return {ok:true};
}

/* ---------- the session history (top Undo / Redo buttons) ---------- */
/* persist() calls pbHistNote(); changes made within 0.6 s of each other are one step. */
let pbhBase=null,pbhT=null,pbhBusy=false,pbhLabel="";const pbhUndo=[],pbhRedo=[];
function pbHistNote(){if(pbhBusy||window.__pbHalt)return;clearTimeout(pbhT);pbhT=setTimeout(pbhCommit,600);}
function pbhCommit(){
  clearTimeout(pbhT);pbhT=null;if(!pbhBase){pbhBase=pbhCapture();return;}
  const now=pbhCapture(),ch=pbhDiff(pbhBase,now);pbhBase=now;if(!ch)return;
  const L=state.settings.claudeLog||[];pbhUndo.push({ch,ts:Date.now(),claude:(pbhLabel?pbhLabel.split("|"):[]).map(id=>{const e=L.find(x=>x.id===id);return e?{id,st:e.status}:null;}).filter(Boolean)});pbhLabel="";pbhRedo.length=0;
  let size=0;for(let i=pbhUndo.length-1;i>=0;i--){size+=pbhSize(pbhUndo[i].ch);if(i<pbhUndo.length-PBH_MAX||size>40e6){pbhUndo.splice(0,i+1);break;}}
  pbhButtons();
}
/* A save the app makes for itself (marks, not the user's work): never an Undo step. */
function pbHistQuiet(save){if(pbhT)pbhCommit();pbhBusy=true;try{save();}finally{pbhBusy=false;}pbhBase=pbhCapture();}
/* Claude changes applied in this step (so undoing the step also marks them undone in Changes by Claude). */
function pbHistClaude(logIds){if(logIds&&logIds.length)pbhLabel=(pbhLabel?pbhLabel+"|":"")+logIds.join("|");}
function pbhDescribe(ch){const bits=[];for(const k in ch.c)for(const id in ch.c[k]){const r=ch.c[k][id];let o=null;try{o=JSON.parse(r.a||r.b);}catch(_){}bits.push(pbhName(k,o));}
  for(const k in ch.l)bits.push(k==="compKinds"?"compartment kinds":k);return bits.slice(0,3).join(", ")+(bits.length>3?" +"+(bits.length-3)+" more":"");}
async function pbHistGo(dir){
  if(pbhBusy)return;if(pbhT)pbhCommit();
  const st=dir==="undo"?pbhUndo:pbhRedo,other=dir==="undo"?pbhRedo:pbhUndo;const s=st[st.length-1];if(!s)return;
  pbhBusy=true;let r;try{r=await pbhSwap(s.ch,dir==="undo"?"b":"a");}finally{pbhBusy=false;}
  if(!r.ok){pbhBase=pbhCapture();if(typeof pbAsk==="function")pbAsk(r.msg,{title:dir==="undo"?"Can't undo":"Can't redo",ok:"OK",cancel:"Close"});else toast(r.msg);return;}
  st.pop();other.push(s);
  /* keep Changes by Claude in step: its entries go back to the status they had before / after this step */
  (s.claude||[]).forEach(c=>{const e=(state.settings.claudeLog||[]).find(x=>x.id===c.id);if(!e)return;const st=dir==="redo"?c.st:(c.st==="applied"?"undone":"applied");if(e.status!==st){e.status=st;if(st==="undone")e.undoneAt=Date.now();else e.redoneAt=Date.now();}});
  pbhBusy=true;try{persist();}finally{pbhBusy=false;}pbhBase=pbhCapture();
  pbhRefresh();toast((dir==="undo"?"Undone: ":"Redone: ")+pbhDescribe(s.ch));
}
function pbhRefresh(){try{render();}catch(_){}try{if(typeof tasksRefresh==="function")tasksRefresh();}catch(_){}try{if(typeof clRenderLog==="function")clRenderLog();}catch(_){}pbhButtons();}
function pbhButtons(){
  const u=$("#undoBtn"),r=$("#redoBtn");if(!u||!r)return;
  const lu=pbhUndo[pbhUndo.length-1],lr=pbhRedo[pbhRedo.length-1];
  u.disabled=!lu;r.disabled=!lr;
  u.title=lu?"Undo: "+pbhDescribe(lu.ch)+" (Ctrl+Z)":"Nothing to undo";r.title=lr?"Redo: "+pbhDescribe(lr.ch)+" (Ctrl+Y)":"Nothing to redo";
}
(function(){
  const u=$("#undoBtn"),r=$("#redoBtn");if(!u||!r)return;
  /* Hook arrows from Lucide ("undo-2" / "redo-2"), ISC licence, see assets/LICENSE-lucide.txt.
     currentColor: white on dark styles, dark on light ones. */
  const luc=d=>'<svg class="hist-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+d+'</svg>';
  u.innerHTML=luc('<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5a5.5 5.5 0 0 1-5.5 5.5H11"/>');
  r.innerHTML=luc('<path d="m15 14 5-5-5-5"/><path d="M20 9H9.5A5.5 5.5 0 0 0 4 14.5A5.5 5.5 0 0 0 9.5 20H13"/>');
  u.onclick=()=>pbHistGo("undo");r.onclick=()=>pbHistGo("redo");
  /* Ctrl+Z / Ctrl+Y (Ctrl+Shift+Z), but never while typing in a box, where they undo the typing as usual. */
  document.addEventListener("keydown",e=>{if(!(e.ctrlKey||e.metaKey)||e.altKey)return;const t=e.target,typing=t&&(t.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));if(typing)return;
    const k=e.key.toLowerCase();if(k==="z"&&!e.shiftKey){e.preventDefault();pbHistGo("undo");}else if(k==="y"||(k==="z"&&e.shiftKey)){e.preventDefault();pbHistGo("redo");}});
  pbhButtons();
})();
setTimeout(()=>{if(!pbhBase&&!window.__pbHalt)pbhBase=pbhCapture();},0);
setTimeout(pbhGc,8000);
