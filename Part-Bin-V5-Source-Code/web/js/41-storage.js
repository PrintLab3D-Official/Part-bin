/* =====================================================================
   Parts Bin, app storage: real numbers when a save fails + recovery copy
   in IndexedDB (5.0.1, 30 Sep 2026)
   ---------------------------------------------------------------------
   localStorage has a FIXED limit per app, not related to free disk space.
   Measured in Edge WebView2 on 30 Sep 2026: 5,242,880 characters (key +
   value), every character costs 2 bytes, so ~10 MB. On that day the data
   used 5,222,489 (99.6%): photos ~3.06 M characters, and the recovery copy
   (pb_recovery, the same data again with photos) another 1.9 M. A full copy
   of today's data (~3.3 M) can no longer fit twice, so pb_recovery had
   silently stopped updating on 28 Sep.

   What this file does:
   - pbSaveFailed(e): called by persist() in 01-core when a save throws.
     Says WHY (full app storage, or the real error) with used / limit and the
     biggest parts, instead of "device storage may be full".
   - pbStoreText(): the same numbers for Settings → Data & privacy.
   - The recovery copy now lives in IndexedDB "pb_recovery" (store "s",
     key "latest"), with photos, outside the ~10 MB localStorage limit.
     A copy with parts is never replaced by one with none. If pb_items comes
     back empty at start, "latest" is written back and the page reloads, the same rule 01-core uses for the old localStorage copy.
   - The old localStorage pb_recovery is moved, never dropped: it is saved
     exactly as it was under IndexedDB "old-<its ts>" (read back and
     compared) and, in the desktop app, as a file in Documents\Parts Bin
     backups; only then is it removed from localStorage.
   Reset data (15-uninstall) deletes the IndexedDB copy too (pbRecClear).
   ===================================================================== */
const PB_LS_QUOTA=5242880;
const PB_KEY_NAMES={pb_items:"Parts",pb_projects:"Projects",pb_orders:"Orders",pb_settings:"Settings (Changes by Claude, AI chats…)",pb_recovery:"Old recovery copy",pb_compartments:"Compartments",pb_rates:"Currency rates"};
const pbMB=n=>(n*2/1048576).toFixed(1)+" MB";
function pbStoreUse(){let used=0;const keys=[];try{for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i),n=k.length+(localStorage.getItem(k)||"").length;used+=n;keys.push({k,n});}}catch(_){}keys.sort((a,b)=>b.n-a.n);return {used,quota:PB_LS_QUOTA,keys};}
function pbStoreText(){const u=pbStoreUse();return pbMB(u.used)+" of "+pbMB(u.quota)+" used ("+Math.round(u.used/u.quota*100)+"%). Biggest: "+u.keys.slice(0,3).map(x=>(PB_KEY_NAMES[x.k]||x.k)+" "+pbMB(x.n)).join(", ")+".";}
const pbGB=n=>n>=1e9?(n/1e9).toFixed(n>=1e11?0:1)+" GB":(n/1e6).toFixed(0)+" MB";
/* Settings line, with the photo store (js/42-photos.js) when it is there. */
async function pbStoreHint(h){
  const rec=()=>pbRecErr?" Recovery copy: NOT saved ("+(pbRecErr.message||pbRecErr)+").":pbRecLast?" Recovery copy saved "+new Date(pbRecLast).toLocaleTimeString()+".":"";
  h.textContent="Text data: "+pbStoreText()+rec();
  if(typeof pbPhotoInfo!=="function")return;
  try{await window.__pbPhotosP;const p=await pbPhotoInfo();
    h.textContent="Text data: "+pbStoreText()+" Photos: "+p.n+" ("+pbMB(p.chars)+"), kept separately"+(p.quota?", room for about "+pbGB(Math.max(0,p.quota-(p.usage||0)))+" more on this PC":"")+"."+(p.missing?" "+p.missing+" photo"+(p.missing===1?" is":"s are")+" missing, use Bring back missing photos below.":"")+(p.persisted===true?" Protected from automatic clean-up.":"")+rec();
  }catch(_){}
}

/* Warn once per session at 80% of the text storage, before anything fails (checked at most every 30 s). */
let pbStoreCheckAt=0,pbStoreWarned=false;
function pbStoreCheck(){const now=Date.now();if(pbStoreWarned||now-pbStoreCheckAt<30000)return;pbStoreCheckAt=now;const u=pbStoreUse();
  if(u.used/u.quota<0.8)return;pbStoreWarned=true;
  if(typeof pbAsk==="function")pbAsk("Parts Bin's text storage is getting full: "+pbStoreText()+"\n\nNothing is lost and saving still works. Settings → Data & privacy → App storage shows what is using the space.",{title:"Storage getting full",ok:"OK",cancel:"Close"});}
let pbRecLast=null,pbRecErr=null;
let pbSaveFailN=0;
function pbSaveFailed(e){
  const full=!!e&&(e.name==="QuotaExceededError"||e.code===22);
  const key=((e&&e.message||"").match(/value of '(\w+)'/)||[])[1];
  const why=full?"Parts Bin's text storage is full"+(key?" (saving "+(PB_KEY_NAMES[key]||key)+")":"")+", "+pbStoreText()+" This is the fixed ~10 MB limit for text data, not your PC's disk.":(e&&e.name||"Error")+": "+(e&&e.message||String(e));
  try{console.error("Parts Bin: save failed",e);(window.__pbErrors=window.__pbErrors||[]).push("save: "+why);}catch(_){}
  pbSaveFailN++;
  if(pbSaveFailN===1&&typeof pbAsk==="function")pbAsk("Could not save your last change.\n\n"+why+"\n\nIt is still on screen. Before closing Parts Bin, make a backup (Settings → Backup) so nothing is lost.",{title:"Could not save",ok:"OK",cancel:"Close"});
  else toast("Could not save, "+(full?"Parts Bin's storage is full ("+pbMB(pbStoreUse().used)+" of 10 MB)":why));
}

/* ---- recovery copy in IndexedDB ---- */
let pbRecDbP=null;
function pbRecDb(){if(!pbRecDbP)pbRecDbP=new Promise((res,rej)=>{if(!window.indexedDB)return rej(new Error("no IndexedDB"));const r=indexedDB.open("pb_recovery",1);r.onupgradeneeded=()=>r.result.createObjectStore("s");r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);});return pbRecDbP;}
function pbRecTx(mode,fn){return pbRecDb().then(db=>new Promise((res,rej)=>{const t=db.transaction("s",mode),st=t.objectStore("s");let out;const r=fn(st);if(r)r.onsuccess=()=>{out=r.result;};t.oncomplete=()=>res(out);t.onerror=t.onabort=()=>rej(t.error);}));}
const pbRecGet=k=>pbRecTx("readonly",st=>st.get(k));
const pbRecPut=(k,v)=>pbRecTx("readwrite",st=>st.put(v,k));
function pbRecSnap(){return {ts:Date.now(),schema:(typeof PB_SCHEMA!=="undefined"?PB_SCHEMA:1),items:state.items,projects:state.projects,orders:state.orders,compartments:state.compartments,materials:state.materials,locations:state.locations,settings:state.settings};}
let pbRecReady=false;   /* no "latest" write until the start-up check below has run */
function pbRecoverySave(){if(window.__pbHalt||!pbRecReady||!Array.isArray(state.items)||!state.items.length)return Promise.resolve(false);return pbRecPut("latest",pbRecSnap()).then(()=>{pbRecLast=Date.now();pbRecErr=null;return true;},e=>{pbRecErr=e;console.error("Parts Bin: recovery copy not saved",e);try{(window.__pbErrors=window.__pbErrors||[]).push("recovery copy: "+(e&&e.message||e));}catch(_){}return false;});}
function pbRecClear(){pbRecReady=false;try{return pbRecDb().then(db=>{db.close();pbRecDbP=null;return new Promise(res=>{const r=indexedDB.deleteDatabase("pb_recovery");r.onsuccess=r.onerror=r.onblocked=()=>res();});});}catch(_){return Promise.resolve();}}

async function pbRecStart(){
  if(window.__pbHalt||!window.indexedDB)return;
  try{await window.__pbPhotosP;}catch(_){}   /* the copy must hold photos, not references (js/42-photos.js) */
  try{
    const raw=localStorage.getItem("pb_items");
    if(raw==null||raw==="[]"||raw==="null"||raw===""){
      const s=await pbRecGet("latest");
      if(s&&Array.isArray(s.items)&&s.items.length){
        const map={items:"pb_items",projects:"pb_projects",orders:"pb_orders",compartments:"pb_compartments",materials:"pb_materials",locations:"pb_locations",settings:"pb_settings"};
        for(const k of Object.keys(map)){if(s[k]!==undefined&&s[k]!==null)localStorage.setItem(map[k],typeof pbPhotoPack==="function"?await pbPhotoPack(s[k]):JSON.stringify(s[k]));}   /* photos go to the photo store first */
        if(s.schema)localStorage.setItem("pb_schema",String(s.schema));   /* 00-schema brings it up to date on the reload */
        localStorage.setItem("pb_recovery_restored",new Date().toISOString());
        location.reload();return;
      }
    }
    pbRecReady=true;
    if(!(await pbRecoverySave()))return;
    /* Move the old localStorage copy out (never dropped). */
    const old=localStorage.getItem("pb_recovery");if(old==null)return;
    let ts=0;try{ts=Number(JSON.parse(old).ts)||0;}catch(_){}
    const key="old-"+(ts||Date.now());
    await pbRecPut(key,old);
    if((await pbRecGet(key))!==old)return;
    const inv=window.__TAURI__&&window.__TAURI__.core&&window.__TAURI__.core.invoke;
    if(inv)await inv("write_backup",{json:old,label:"old-recovery-copy",stamp:(typeof pbStampLocal==="function"?pbStampLocal():undefined)});
    localStorage.removeItem("pb_recovery");
    if(inv)await pbRecTx("readwrite",st=>st.delete(key));   /* the backup file is the copy that is kept; no need for a second one in here */
    console.log("Parts Bin: old recovery copy moved to IndexedDB "+key+(inv?" and Documents\\Parts Bin backups":""));
  }catch(e){console.error("Parts Bin: recovery copy start",e);}
}
document.addEventListener("DOMContentLoaded",pbRecStart);

/* Settings → Data & privacy: how full the app storage is. */
(function(){const h=$("#storeUseHint");if(!h||typeof openSettings!=="function")return;const os=openSettings;openSettings=function(){const r=os.apply(this,arguments);try{pbStoreHint(h);}catch(_){}return r;};})();
