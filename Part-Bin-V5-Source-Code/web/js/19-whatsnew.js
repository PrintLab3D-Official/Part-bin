/* =====================================================================
   Parts Bin, What's New (V5 tour)
   ---------------------------------------------------------------------
   Opens instantly, once per version, and is re-openable from Settings.
   Each slide has its own animated art; the final slide asks you to drag
   a slider to finish. Notifications hold until it ends.

   TO ADD A SLIDE: append to WHATSNEW.slides and bump WHATSNEW.version.
   ===================================================================== */
const WHATSNEW={
  version:"5.0-tour-short-dec26",
  /* Kept short on purpose (4 Dec 2026): six screens at most. Only show things the app really does. */
  slides:[
    { key:"v5", film:"intro", title:"Parts Bin V5",
      body:"Private by design, smarter with your parts, and ready for your Claude. Here is a quick look at what's new." },
    { key:"v5dash", film:"dash", title:"Your new Dashboard",
      body:"Stock at a glance, what needs attention, upcoming tasks, orders, projects and a drawer map." },
    { key:"v5find", film:"find", title:"Find the exact drawer",
      body:"Press the crosshair on a part. Its drawer stays lit, down to the section, until you press Done." },
    { key:"v5steps", film:"steps", title:"Checklists inside a task",
      body:"One task with as many steps as you like. Ticking the last step ticks the task." },
    { key:"v5menu", film:"menu", title:"Right-click and go",
      body:"Right-click a part to edit it, change the quantity, move it, find it, print a label or delete it." },
    { key:"v5more", title:"And there is more",
      list:["Calendar: repeating events and task checklists",
        "Not-done tasks you can move to another day",
        "Labels: pick how many of each part",
        "Orders: check in what really arrived",
        "Projects: steps, parts and what is short",
        "Search where 4k7, 4.7k and 4700 match",
        "Undo and Redo for your changes",
        "AI assistant as a side panel or full screen",
        "Pick your tabs when you first start",
        "Optional Claude connection (18+, Anthropic's terms)",
        "Update checks on by default, switch off any time",
        "Updating saves a full backup first"],
      note:"Drag the slider to finish.", gate:"slider" }
  ]
};
/* The "back up your data" nudge has its own key, so a refreshed tour does not ask again. */
const WN_BACKUP_KEY="5.0";

/* Palettes kept for the legacy style-cycle preview (unused by the V4 slides,
   but harmless to leave, a future slide can set gate:"styles" to reuse it). */
const WN_PALETTES=[
  {k:"main", n:"Main",       bg:"#0d1117", bg2:"#161b22", line:"#2a3140", txt:"#e6edf3", ac:"#3b82f6"},
  {k:"claude", n:"Warm Paper", bg:"#f4efe6", bg2:"#fffdf9", line:"#e6ddcb", txt:"#2b2620", ac:"#c96442"},
  {k:"shopify", n:"Commerce",   bg:"#f1f2f4", bg2:"#ffffff", line:"#dfe3e8", txt:"#202223", ac:"#008060"},
  {k:"terminal", n:"Terminal",   bg:"#050805", bg2:"#0b110b", line:"#1e2b1e", txt:"#b9f5b9", ac:"#39ff14"},
  {k:"blueprint", n:"Blueprint",  bg:"#0a2144", bg2:"#0e2c58", line:"#2f66a8", txt:"#e6f0fb", ac:"#4cc9f0"},
  {k:"aurora", n:"Aurora",     bg:"linear-gradient(125deg,#6d28d9,#9d174d,#1e3a8a)", bg2:"rgba(255,255,255,.14)", line:"rgba(255,255,255,.3)", txt:"#f6f2ff", ac:"#f472b6"},
  {k:"neo", n:"Neo Brutal", bg:"#ffdd00", bg2:"#ffffff", line:"#111111", txt:"#111111", ac:"#ff5c00"}
];

let wnIdx=0, wnTimer=null, wnGateOpen=true, wnPrevStyle=null;

/* A small mock of the app, recoloured to preview each style. */
function wnMockHTML(){
  return '<div class="wn-mock" id="wnMock">'+
           '<div class="wm-side"><div class="wm-logo"></div>'+
             '<div class="wm-nav on"></div><div class="wm-nav"></div><div class="wm-nav"></div><div class="wm-nav"></div>'+
           '</div>'+
           '<div class="wm-main"><div class="wm-h"></div>'+
             '<div class="wm-stats"><i></i><i></i><i></i></div>'+
             '<div class="wm-cards"><i></i><i></i><i></i></div>'+
           '</div>'+
         '</div><div class="wn-mocklabel" id="wnMockLabel"></div>';
}
function wnPaintMock(p){
  const m=document.getElementById("wnMock"); if(!m) return;
  m.style.background=p.bg;
  m.style.setProperty("--wm-bg2",p.bg2);
  m.style.setProperty("--wm-line",p.line);
  m.style.setProperty("--wm-txt",p.txt);
  m.style.setProperty("--wm-ac",p.ac);
  const l=document.getElementById("wnMockLabel");
  if(l){ l.textContent=p.n; l.classList.remove("pop"); void l.offsetWidth; l.classList.add("pop"); }
}
/* Restore the user's real style after the preview. Only the DOM attribute
   is touched - state.settings.style is never written, so nothing persists. */
function wnRestoreStyle(){
  if(wnPrevStyle===null) return;
  document.body.setAttribute("data-style",wnPrevStyle);
  wnPrevStyle=null;
}
function wnApplyPreview(p){
  document.body.setAttribute("data-style",p.k);
  wnPaintMock(p);
}
function wnStartCycle(){
  let i=0;
  wnPrevStyle=(state.settings&&state.settings.style)||"main";
  wnGateOpen=false; wnSyncNext();
  wnApplyPreview(WN_PALETTES[0]);
  clearInterval(wnTimer);
  wnTimer=setInterval(function(){
    i++;
    if(i>=WN_PALETTES.length){
      clearInterval(wnTimer); wnTimer=null;
      wnRestoreStyle();                 /* back to normal */
      wnGateOpen=true; wnSyncNext();
      return;
    }
    wnApplyPreview(WN_PALETTES[i]);
  },780);
}

/* ---------- per-slide animated art (all CSS-driven, see base.css) ---------- */
function wnArt(s){
  if(false&&s.film&&typeof pbfTourArt==="function") return '<div class="wn-tf" aria-hidden="true">'+pbfTourArt(s.film)+'</div>';   /* flat SVG animation per slide (js/36-v5film.js) */
  if(s.film==="intro") return '<div class="upd-film wn-launch" aria-hidden="true"></div>';   /* same launch film as the update pop-up */
  if(s.film) return '<canvas class="wn-canvas" data-film="'+s.film+'"></canvas>';
  if(s.key==="hero") return '<div class="v4-window">'+
      '<div class="v4-titlebar"><span class="v4-dot r"></span><span class="v4-dot y"></span><span class="v4-dot g"></span>'+
        '<span class="v4-tt">Parts Bin</span></div>'+
      '<div class="v4-winbody">'+
        '<div class="v4-side"><i class="on"></i><i></i><i></i><i></i></div>'+
        '<div class="v4-content"><span class="v4-bar"></span>'+
          '<div class="v4-cards"><b></b><b></b><b></b></div></div>'+
      '</div></div>';
  if(s.key==="ai") return '<div class="v4-aiorb"><span class="v4-ring"></span><span class="v4-ring r2"></span>'+
      '<span class="v4-orb">'+ic("sparkle")+'</span></div>';
  if(s.key==="update") return '<div class="v4-upd">'+
      '<div class="v4-vrow"><span class="v4-badge old">v3</span>'+
        '<span class="v4-uparrow">'+ic("chev")+'</span>'+
        '<span class="v4-badge new">v4</span></div>'+
      '<div class="v4-progress"><i></i></div>'+
      '<div class="v4-updlabel">Downloading update…</div></div>';
  if(s.key==="polish") return '<div class="v4-polish">'+
      '<div class="v4-pchip"><span class="v4-pdot"></span>Import BOMs, .xlsx &amp; .csv</div>'+
      '<div class="v4-pchip"><span class="v4-pdot"></span>Calculator + live currency</div>'+
      '<div class="v4-pchip"><span class="v4-pdot"></span>Daily tasks planner</div></div>';
  if(s.key==="yours") return '<div class="v4-polish">'+
      '<div class="v4-pchip"><span class="v4-pdot"></span>Custom &amp; hideable tabs</div>'+
      '<div class="v4-pchip"><span class="v4-pdot"></span>Nine style presets</div>'+
      '<div class="v4-pchip"><span class="v4-pdot"></span>Compact list + quick reorder</div></div>';
  if(s.key==="safety") return '<div class="wn-safe"><div class="wn-shield">'+ic("check")+'</div>'+
      '<div class="wn-sbars"><i></i><i></i><i></i></div></div>';
  return "";
}

function wnSyncNext(){
  const btn=$("#wnNext"); if(!btn) return;
  const last=wnIdx===WHATSNEW.slides.length-1;
  btn.disabled=!wnGateOpen;
  btn.style.display=(last&&WHATSNEW.slides[wnIdx].gate==="slider")?"none":"inline-flex";
  const skip=$("#wnSkip"); if(skip) skip.style.display=last?"none":"inline-flex";
  const hint=$("#wnHint");
  if(hint) hint.textContent = wnGateOpen ? "" : "Previewing every style…";
}

function wnRender(){
  const s=WHATSNEW.slides[wnIdx], last=wnIdx===WHATSNEW.slides.length-1;
  clearInterval(wnTimer); wnTimer=null;
  wnRestoreStyle();
  const body=$("#wnBody");
  body.scrollTop=0;
  body.innerHTML='<div class="wn-slide'+(s.film?'':' wn-nofilm')+'">'+(s.film?'<div class="wn-stage"><div class="wn-art">'+wnArt(s)+'</div></div>':'')+
    '<h3 class="wn-title">'+esc(s.title)+'</h3>'+
    (s.list?'<ul class="wn-list">'+s.list.map(function(x){return '<li>'+esc(x)+'</li>';}).join("")+'</ul>':'<p class="wn-text">'+esc(s.body)+'</p>')+
    (s.warn?'<p class="wn-warn">'+esc(s.warn)+'</p>':'')+
    (s.note?'<p class="wn-note-sm">'+esc(s.note)+'</p>':'')+
    (s.gate==="slider"?'<div class="wn-slider"><input type="range" id="wnSlider" min="0" max="100" value="0" aria-label="Slide to finish"><span class="wn-slabel" id="wnSlabel">Slide to finish →</span></div>':'')+
    '</div>';
  const el=body.querySelector(".wn-slide");
  if(el){ void el.offsetWidth; el.classList.add("in"); }
  /* V5: slides with a live film (js/36-v5film.js) */
  const lf=body.querySelector(".wn-launch");
  if(lf&&typeof pbLaunchFilm==="function")pbLaunchFilm(lf,"V5");
  const cv=body.querySelector("canvas[data-film]");
  if(cv){ const k=cv.dataset.film; requestAnimationFrame(function(){ setTimeout(function(){ if(k==="intro"&&typeof pbFilmIntro==="function")pbFilmIntro(cv); else if(typeof pbFilmArt==="function")pbFilmArt(cv,k); },90); }); }

  $("#wnDots").innerHTML=WHATSNEW.slides.map(function(_,i){
    return '<i class="'+(i===wnIdx?"on":(i<wnIdx?"done":""))+'"></i>'; }).join("");
  $("#wnBack").style.visibility = wnIdx===0 ? "hidden" : "visible";
  $("#wnStep").textContent=(wnIdx+1)+" of "+WHATSNEW.slides.length;

  wnGateOpen = s.gate!=="styles";
  wnSyncNext();
  if(s.gate==="styles") wnStartCycle();

  const sl=$("#wnSlider");
  if(sl){
    sl.oninput=function(){
      const v=+sl.value;
      const lab=$("#wnSlabel");
      if(lab) lab.style.opacity=String(Math.max(0,1-v/60));
      if(v>=98){ sl.disabled=true; closeWhatsNew(); }
    };
    sl.onchange=function(){ if(+sl.value<98) sl.value=0; };
    sl.onpointerup=function(){ if(+sl.value<98){ sl.value=0; const lab=$("#wnSlabel"); if(lab) lab.style.opacity="1"; } };
  }
}

function openWhatsNew(){ wnIdx=0; $("#wnOverlay").classList.add("show"); wnRender(); }
function closeWhatsNew(){
  clearInterval(wnTimer); wnTimer=null;
  wnRestoreStyle();
  $("#wnOverlay").classList.remove("show");
  try{ state.settings.seenVersion=WHATSNEW.version; persist(); }catch(e){}
  /* Brand-new install (no inventory yet): show the welcome/onboarding screen
     instead of the "back up your data" nudge, there's nothing to back up. */
  var firstTime = (typeof pbHasData==="function") && !pbHasData();
  if(firstTime && typeof openWelcome==="function"){ openWelcome(); }
  else { wnMaybeBackupPrompt(); }
  /* alerts were held back during the tour - let them through now */
  try{ pbFlushNotifications(); }catch(e){}
}
/* 19 Dec: the old slide fades out first, then the new one fades in (it used to be cut away instantly). */
let wnBusy=false;
function wnGo(fn){
  const cur=document.querySelector("#wnBody .wn-slide");
  if(!cur||wnBusy||(typeof filmReduce==="function"&&filmReduce())){fn();return;}
  wnBusy=true;cur.classList.add("out");
  setTimeout(function(){wnBusy=false;fn();},170);
}
function wnNext(){
  if(!wnGateOpen) return;
  try{ pbSound("nav"); }catch(e){}
  if(wnIdx>=WHATSNEW.slides.length-1){ closeWhatsNew(); return; }
  wnGo(function(){ wnIdx++; wnRender(); });
}
function wnBack(){ if(wnIdx>0){ try{ pbSound("nav"); }catch(e){} wnGo(function(){ wnIdx--; wnRender(); }); } }

/* The window changed size: make the film redraw at the new shape (it only watches the width by itself). */
let wnSizeT=null;
window.addEventListener("resize",function(){
  clearTimeout(wnSizeT);
  wnSizeT=setTimeout(function(){
    if(!$("#wnOverlay").classList.contains("show")) return;
    const cv=document.querySelector("#wnBody canvas[data-film]"); if(!cv) return;
    if(typeof filmReduce==="function"&&filmReduce()) wnRender(); else cv.width=1;
  },120);
});

$("#wnNext").onclick=wnNext;
$("#wnBack").onclick=wnBack;
$("#wnClose").onclick=closeWhatsNew;
if($("#wnSkip")) $("#wnSkip").onclick=closeWhatsNew;
const _wb=$("#setWhatsNew"); if(_wb) _wb.onclick=openWhatsNew;

/* Show the tour once per version. If the PIN lock is up we can't show it
   yet, so this is called again the moment the app is unlocked - otherwise
   anyone using the app lock would never see the update notes at all. */
let wnAutoDone=false;
function wnMaybeAutoOpen(){
  try{
    if(wnAutoDone) return;
    if(appLocked()) return;              /* try again after unlock */
    /* Brand-new install: onboarding (new here / from V3) comes first and
       calls back here when it finishes. */
    if(typeof pbNeedsOnboarding==="function"&&pbNeedsOnboarding()){
      if(!$("#onboardOverlay").classList.contains("show"))openOnboarding();
      return;
    }
    /* V5: someone coming from V4 answers the update question once, before the tour. */
    if(typeof pbNeedsUpdateQuestion==="function"&&pbNeedsUpdateQuestion()){
      if(!$("#onboardOverlay").classList.contains("show"))openUpdateQuestion();
      return;
    }
    if(state.settings.seenVersion===WHATSNEW.version) return;
    wnAutoDone=true;
    openWhatsNew();
  }catch(e){}
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",wnMaybeAutoOpen);else wnMaybeAutoOpen();   /* after every module has loaded */

/* ---------- post-update nudge: back up your old data ---------- */
function wnMaybeBackupPrompt(){
  try{
    if(state.settings.backupPrompted===WN_BACKUP_KEY) return;
    const p=document.querySelector("#wnBackupOverlay .wnbk-text");
    if(p) p.textContent="Grab a copy of your inventory. It saves a single file you can restore from any time, handy for moving to another PC or keeping a safe copy.";
    setTimeout(function(){ $("#wnBackupOverlay").classList.add("show"); },420);
  }catch(e){}
}
function wnCloseBackup(){
  $("#wnBackupOverlay").classList.remove("show");
  try{ state.settings.backupPrompted=WN_BACKUP_KEY; persist(); }catch(e){}
}
const _bkNow=$("#wnBackupNow");
if(_bkNow) _bkNow.onclick=function(){
  try{ doBackup(); }catch(e){}
  wnCloseBackup();
};
const _bkLater=$("#wnBackupLater"); if(_bkLater) _bkLater.onclick=wnCloseBackup;
