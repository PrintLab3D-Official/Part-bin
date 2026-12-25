/* =====================================================================
   Parts Bin, Updates (V5)
   ---------------------------------------------------------------------
   The ONLY thing the app does online on its own, and only when the user
   turned it on ("Check for updates when Parts Bin starts", asked once at
   first run / after upgrading from V4, Settings → Updates):
     • one request at startup for latest.json on the Part-bin GitHub releases
       (the version number + short notes). No timers, no second check.
     • offline / any error → silent, the app carries on.
   A newer version → popup: Update now / Later / Skip this version.
   Update now → full backup to Documents/Parts Bin backups FIRST, then the
   Tauri updater downloads the installer, verifies its signature against the
   public key built into the app, installs over this version and restarts.
   Linux .deb/.rpm can't self-update: the popup opens the release page.
   ===================================================================== */
const PB_RELEASES_URL="https://github.com/PrintLab3D-Official/Part-bin/releases";
let pbUpdPending=null,pbUpdBusy=false;

function pbOpenReleases(){
  const op=window.__TAURI__&&window.__TAURI__.opener;
  try{ if(op&&op.openUrl)op.openUrl(PB_RELEASES_URL); else window.open(PB_RELEASES_URL,"_blank"); }catch(e){}
}
function pbUpdStatus(t){const s=$("#updateStatus");if(s)s.textContent=t||"";}
async function pbUpdKind(){
  try{const inv=window.__TAURI__&&window.__TAURI__.core&&window.__TAURI__.core.invoke;return inv?await inv("update_kind"):"manual";}catch(e){return "auto";}
}
/* manual=true: the "Check now" button (says what happened). false: the one startup check (silent). */
async function pbUpdCheck(manual){
  if(!(window.__TAURI__&&window.__TAURI__.updater)){ if(manual){pbOpenReleases();pbUpdStatus("Opened the Releases page.");} return; } /* pb-net:update */
  if(manual)pbUpdStatus("Checking…");
  let u=null;
  try{ u=await window.__TAURI__.updater.check(); }catch(e){ if(manual)pbUpdStatus(/valid release JSON/i.test(String(e&&e.message||e))?"No update has been published on GitHub, so you have the newest version there is.":"Couldn't reach GitHub to check. You're offline, or GitHub is busy, try again later."); return; } /* pb-net:update */
  if(!u){ if(manual)pbUpdStatus("You're on the latest version."); return; }
  if(!manual&&state.settings.updSkip===u.version)return;
  if(manual){pbUpdStatus("Version "+u.version+" is available.");pbUpdShow(u);return;}
  pbUpdWhenFree(u);
}
/* The startup pop-up never lands on top of something you are doing: setup, the tour, an open
   window or panel, or a box you are typing in. It waits until the screen has been free for 3 s. */
function pbUpdScreenBusy(){
  const a=document.activeElement;
  if(a&&(a.tagName==="TEXTAREA"||a.tagName==="SELECT"||(a.tagName==="INPUT"&&a.value)))return true;
  const open=".overlay.show,.ob-overlay.show,#wnOverlay.show,.lockscreen,.nt-ov,.pbconf,.rs-ov,.tasks-scrim.show,.ai-panel.show";
  return [...document.querySelectorAll(open)].some(e=>e.id!=="updOverlay"&&e.getClientRects().length>0&&getComputedStyle(e).visibility!=="hidden");
}
function pbUpdWhenFree(u){
  let free=0;
  const t=setInterval(()=>{if(pbUpdScreenBusy()){free=0;return;}if(++free<3)return;clearInterval(t);pbUpdShow(u);},1000);
}
function pbUpdShow(u){
  pbUpdPending=u;
  $("#updVersion").textContent="Parts Bin V"+String(u.version).replace(/\.0$/,"")+" is here";
  $("#updBigVer").textContent="V"+String(u.version).split(".")[0];   /* the film shows "V5" with "Parts Bin" under it */
  pbUpdFilm();
  $("#updCurrent").textContent=u.currentVersion?("You have "+u.currentVersion+"."):"";
  $("#updNotes").textContent=String(u.body||"Bug fixes and improvements.").trim().slice(0,1500);
  $("#updProgress").style.display="none";$("#updBar").style.width="0";
  $("#updMsg").textContent="Before anything changes, Parts Bin saves a full backup of your data to Documents\\Parts Bin backups.";
  pbUpdKind().then(k=>{$("#updNow").textContent=k==="manual"?"Open download page":"Update now";$("#updNow").dataset.kind=k;});
  ["#updNow","#updLater","#updSkip"].forEach(s=>$(s).disabled=false);
  $("#updOverlay").classList.add("show");
}
/* The side panel of the update pop-up (redesign, Oct 2026): a flat, still drawing of the
   three steps Update now takes. No film, no glow. The same function draws the cabinet
   picture on slide 1 of the V5 tour (called with a text). */
function pbUpdFilm(){pbLaunchFilm($("#updFilm"));}
function pbLaunchFilm(film,text){
  if(!film)return;
  if(text){film.classList.add("pbf","pbf-intro");film.innerHTML=(typeof pbfLogo==="function")?pbfLogo(true):"";return;}   /* tour slide 1: the animated "Parts Bin V5" picture */
  /* The update pop-up film, back by request (14 Oct) but flat: the version letters rise in one
     after another under the app icon while a ring of part drawings turns slowly around them.
     No aurora, stars, glow or flash. Reduced motion = the finished picture, still. */
  film.classList.remove("pbf","pbf-art");film.classList.add("uf2");
  const ver=(typeof pbUpdPending!=="undefined"&&pbUpdPending&&pbUpdPending.version)?"V"+String(pbUpdPending.version).replace(/\.0$/,""):"V5";
  const pick=(typeof PH_LIB!=="undefined")?PH_LIB.filter(p=>p.k!=="pcb"&&p.k!=="module").slice(0,10):[],n=pick.length;
  film.innerHTML='<div class="uf2-orbit"><div class="uf2-ring">'+pick.map((p,i)=>'<span style="--a:'+(360/n*i).toFixed(1)+'deg"><b>'+phSvg(p)+'</b></span>').join("")+'</div></div>'+
    '<div class="uf2-center"><img src="assets/logo.png" alt="" width="64" height="64"><div class="uf2-ver">'+[...ver].map((c,i)=>'<span style="animation-delay:'+(0.35+i*0.09).toFixed(2)+'s">'+c.replace(/[<&]/g,"")+'</span>').join("")+'</div><div class="uf2-sub">Parts Bin</div></div>';
  film.classList.remove("go");void film.offsetWidth;film.classList.add("go");
}
function pbUpdClose(){if(pbUpdBusy)return;$("#updOverlay").classList.remove("show");}
async function pbUpdInstall(){
  const u=pbUpdPending;if(!u||pbUpdBusy)return;
  if(u.preview){$("#updMsg").textContent="This is only a preview, nothing is downloaded. A real update saves a backup first, then installs and reopens Parts Bin.";return;}
  if($("#updNow").dataset.kind==="manual"){pbOpenReleases();pbUpdClose();return;}
  pbUpdBusy=true;["#updNow","#updLater","#updSkip"].forEach(s=>$(s).disabled=true);
  const msg=$("#updMsg");
  /* 1. Backup first. No backup, no update. */
  msg.textContent="Saving a backup of all your data…";
  let path="";
  try{ if(typeof pbWriteRecovery==="function")pbWriteRecovery(); path=await pbBackupToFolder("before-"+u.version); }
  catch(e){ pbUpdBusy=false;["#updNow","#updLater","#updSkip"].forEach(s=>$(s).disabled=false); msg.textContent="Couldn't save the backup, so the update was stopped and nothing changed. ("+(e&&e.message||e)+")"; return; }
  msg.textContent="Backup saved: "+path+", downloading the update…";
  /* 2. Download, verify the signature, install over this version. */
  let total=0,got=0;$("#updProgress").style.display="";
  try{
    await u.downloadAndInstall(ev=>{ /* pb-net:update */
      if(ev.event==="Started"){total=ev.data&&ev.data.contentLength||0;}
      else if(ev.event==="Progress"){got+=ev.data&&ev.data.chunkLength||0;if(total)$("#updBar").style.width=Math.min(100,Math.round(got/total*100))+"%";}
      else if(ev.event==="Finished"){$("#updBar").style.width="100%";msg.textContent="Signature checked. Installing, Parts Bin will close and reopen. Backup: "+path;}
    });
  }catch(e){
    pbUpdBusy=false;["#updLater","#updSkip"].forEach(s=>$(s).disabled=false);
    msg.textContent="The update didn't install, and nothing was changed: "+(e&&e.message||e)+". Your backup is at "+path;
    return;
  }
  /* 3. Restart into the new version (on Windows the installer has usually closed us already). */
  try{ await window.__TAURI__.process.relaunch(); }catch(e){ msg.textContent="Installed. Close and reopen Parts Bin to finish. Backup: "+path; }
}

/* ---------- wiring ---------- */
$("#updNow").onclick=pbUpdInstall;
$("#updLater").onclick=pbUpdClose;
$("#updSkip").onclick=()=>{if(pbUpdPending){state.settings.updSkip=pbUpdPending.version;persist();}pbUpdClose();};
/* Settings → Updates: show the real pop-up with example text (no network, Update now does nothing). */
$("#setPreviewUpdate").onclick=()=>{pbUpdShow({preview:true,version:"5.1.0",currentVersion:"5.0.0",body:["• Example: faster search on big inventories","• Example: BOM import reads more supplier columns","• Example: new label sizes","(This is a preview of how an update is announced.)"].join("\n")});$("#updNow").dataset.kind="preview";};
(function(){const _u=$("#setCheckUpdate");if(_u)_u.onclick=()=>pbUpdCheck(true);})();

/* The one automatic check: only when switched on, only in the desktop app, only once. On a first
   launch the switch is set during setup, so it is looked at again until the screen is free; nothing
   is sent before setup is closed. */
if(IS_TAURI){
  let pbUpdReady=0;
  const pbUpdAuto=setInterval(()=>{
    if(window.__pbHalt||state.settings.updCheck!==true||pbUpdScreenBusy())return;
    if(++pbUpdReady<2)return;
    clearInterval(pbUpdAuto);pbUpdCheck(false); /* pb-net:update */
  },2000);
}

/* Version shown in Settings → Updates. One source of truth: the shell reads it
   from tauri.conf.json at build time (Tauri's app.getVersion), so it can never
   drift from the installer. Outside the desktop app there is no version to show. */
(function(){
  const el=$("#appVersion");if(!el)return;
  const api=window.__TAURI__&&window.__TAURI__.app;
  /* The sidebar shows the version under the name on every screen (redesign). */
  const bv=$("#brandVer");
  if(api&&api.getVersion){api.getVersion().then(v=>{el.textContent="Parts Bin V"+v;if(bv)bv.textContent="Version "+v;}).catch(()=>{el.textContent="Parts Bin (version unavailable)";});}
  else{el.textContent="Parts Bin (browser build, no version number)";}
})();
