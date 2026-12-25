/* =====================================================================
   Parts Bin, First-run onboarding
   ---------------------------------------------------------------------
   Very first open only (no inventory AND no onboarded flag):
     1. "New here" or "Coming from V3"
        • V3  → big Import button (the normal backup restore), then continue
        • New → pick what you make; the sidebar shows only matching tabs
                (a starting point, Settings → Sidebar tabs changes it later)
     2. then the usual What's New tour, then the welcome popup (unchanged).
   Anyone who already has data never sees this: the flag is set silently.
   ===================================================================== */
const ONBOARD_KINDS=[
  {key:"components",label:"Electronics",  sub:"Resistors, ICs, modules, sensors",icon:"components",child:"pcbs"},
  {key:"filament",  label:"3D printing",  sub:"Filament spools, colours, materials",icon:"filament"},
  {key:"screws",    label:"Hardware",     sub:"Screws, nuts, standoffs, fasteners",icon:"screw"},
  {key:"woodworking",label:"Woodworking", sub:"Timber, sheet goods, hinges, blades, glue and screws",icon:"box",custom:1,shows:["screws"],
    tabs:[["Timber","box"],["Sheet goods","shelf"],["Hinges and handles","pin"],["Saw blades and router bits","edit"],["Glue and finishes","drawer"]]},
  {key:"metalworking",label:"Metalworking",sub:"Bar, tube, sheet, welding supplies, cutters and fasteners",icon:"shelf",custom:1,shows:["screws"],
    tabs:[["Bar and tube","shelf"],["Sheet and plate","box"],["Welding supplies","pin"],["Cutting discs","edit"]]},
  {key:"tools",     label:"Tools",        sub:"Hand tools, power tool spares, bits and blades, measuring",icon:"edit",custom:1,
    tabs:[["Hand tools","edit"],["Power tool spares","pin"],["Bits and blades","drawer"],["Measuring","tag"]]},
  {key:"crafts",    label:"Sewing and crafts",sub:"Fabric, thread, beads and trims, paper, resin",icon:"sparkle",custom:1,
    tabs:[["Fabric","box"],["Thread and yarn","tag"],["Beads and trims","sparkle"],["Paper and card","drawer"],["Resin and moulds","shelf"]]},
  {key:"automotive",label:"Automotive",   sub:"Fuses and relays, connectors, filters and fluids, spares, bolts",icon:"pin",custom:1,shows:["screws"],
    tabs:[["Fuses and relays","components"],["Connectors and wiring","pin"],["Filters and fluids","drawer"],["Spare parts","box"]]},
  {key:"paint",     label:"Paint and finishing",sub:"Paint, primer and varnish, sandpaper, brushes",icon:"drawer",custom:1,
    tabs:[["Paint","drawer"],["Primer and varnish","box"],["Sandpaper and abrasives","shelf"],["Brushes and rollers","edit"]]}
];
/* PCBs sit under Electronics (some people build electronics but never make boards). Built-in tabs are hidden when not picked;
   the extra kinds above are real tabs created only when picked (Settings, Sidebar tabs adds or hides any later). */
const ONBOARD_BUILTIN=["components","filament","pcbs","screws"];
const ONBOARD_SUB={pcbs:{label:"PCBs",sub:"Boards you have made or ordered",parent:"components"}};
const ONBOARD_DEFAULT=["components","pcbs","filament","screws"];
let onboardPick=new Set(ONBOARD_DEFAULT),onboardOff=new Set(),onboardImportTimer=null;

function pbNeedsOnboarding(){
  try{
    if(state.settings.onboarded)return false;
    if(pbHasData()){state.settings.onboarded=true;persist();return false;}   // existing user: never ask
    return true;
  }catch(e){return false;}
}
let obFilm=null;
function onboardShow(step){
  /* 19 Dec fix: the update check stays OFF until the user switches it on (it used to turn itself on just by showing this screen) */
  if(step==="updates"&&typeof renderOnlineBlock==="function")renderOnlineBlock($("#obOnline"));
  /* V5 setup: wide panel with the intro film on the side */
  const m=document.querySelector("#onboardOverlay .ob-modal");if(m)m.classList.toggle("ob-wide",step==="updates");
  if(obFilm){obFilm.stop();obFilm=null;}
  if(step==="updates")obSetupIntro();
  document.querySelectorAll("#onboardOverlay .ob-step").forEach(s=>s.style.display=s.dataset.step===step?"":"none");
  if(step==="new")onboardRenderKinds();
  $("#onboardOverlay").classList.add("show");
}
function onboardRenderKinds(){
  const g=$("#obKinds"),on=k=>onboardPick.has(k);
  g.innerHTML=ONBOARD_KINDS.map(k=>{
    const sub=k.child?ONBOARD_SUB[k.child]:null,subOn=sub&&on(k.child),parentOn=on(k.key);
    return `<div class="ob-cell${k.tabs&&parentOn?" open":""}"><button type="button" class="ob-kind${on(k.key)?" on":""}" data-k="${k.key}" aria-pressed="${on(k.key)}"><span class="ob-kind-ic">${ic(k.icon)}</span><span class="ob-kind-t">${esc(k.label)}</span><span class="ob-kind-s">${esc(k.sub)}</span><span class="ob-kind-ck">${ic("check")}</span></button>`
      +(k.tabs&&parentOn?`<div class="ob-tabs">${k.tabs.map(t=>`<button type="button" class="ob-tab${onboardOff.has(t[0])?"":" on"}" data-ot="${esc(t[0])}" aria-pressed="${!onboardOff.has(t[0])}"><span class="ob-subbox">${onboardOff.has(t[0])?"":ic("check")}</span>${esc(t[0])}</button>`).join("")}</div>`:"")
      +(sub?`<button type="button" class="ob-subkind${subOn?" on":""}${parentOn?"":" off"}" data-k="${k.child}" aria-pressed="${!!subOn}" ${parentOn?"":'aria-disabled="true" tabindex="-1"'}><span class="ob-subbox">${subOn?ic("check"):""}</span><span><b>${esc(sub.label)}</b> · ${esc(sub.sub)}</span></button>`:"")+`</div>`;
  }).join("");
  g.querySelectorAll("[data-ot]").forEach(b=>b.onclick=()=>{const t=b.dataset.ot;if(onboardOff.has(t))onboardOff.delete(t);else onboardOff.add(t);onboardRenderKinds();});
  g.querySelectorAll("[data-k]").forEach(b=>b.onclick=()=>{
    const k=b.dataset.k,sub=ONBOARD_SUB[k];
    if(sub&&!onboardPick.has(sub.parent))return;          /* PCBs only after Electronics */
    if(onboardPick.has(k)){onboardPick.delete(k);const kid=(ONBOARD_KINDS.find(x=>x.key===k)||{}).child;if(kid)onboardPick.delete(kid);}
    else onboardPick.add(k);
    onboardRenderKinds();
  });
  $("#obNewGo").textContent=onboardPick.size?"Set up my sidebar":"Keep every tab";
}
function onboardApplyKinds(){
  /* Nothing picked = keep everything. Otherwise: hide the built-in tabs they don't use, and add a tab for each extra kind they picked. */
  if(!onboardPick.size)return;
  const h=hiddenTabs(),keep=new Set([...onboardPick].filter(k=>ONBOARD_BUILTIN.includes(k)));
  ONBOARD_KINDS.forEach(k=>{if(onboardPick.has(k.key))(k.shows||[]).forEach(x=>keep.add(x));});   /* e.g. Woodworking also keeps Screws */
  ONBOARD_BUILTIN.forEach(k=>{const i=h.indexOf(k);if(!keep.has(k)){if(i<0)h.push(k);}else if(i>=0)h.splice(i,1);});
  /* each picked kind starts with several tabs of its own (a starting point: Settings, Sidebar tabs renames, hides or adds more) */
  ONBOARD_KINDS.filter(k=>k.custom&&onboardPick.has(k.key)).forEach(k=>{
    (k.tabs||[[k.label,k.icon]]).filter(t=>!onboardOff.has(t[0])).forEach(([label,icon])=>{
      const key=tabSlug(label);
      if(!key||TAB_RESERVED.includes(key)||customTabs().some(t=>t.key===key))return;
      customTabs().push({key,label,one:tabSingular(label).toLowerCase(),unit:"Items",pre:tabPrefix(label),icon:icon||"tag"});
      tabMergeTypes();   /* so the next tab's ID letter is not the same */
    });
  });
  persist();try{applyCustomTabs();applyHiddenTabs();render();}catch(e){}
}
function onboardFinish(){
  clearInterval(onboardImportTimer);onboardImportTimer=null;
  $("#onboardOverlay").classList.remove("show");
  try{state.settings.onboarded=true;persist();}catch(e){}
  setTimeout(function(){try{pbFlushNotifications();}catch(e){}},400);   /* alerts held back while setup was open */
  /* Now the normal first-open sequence: What's New tour, then the welcome popup. */
  try{wnMaybeAutoOpen();}catch(e){}
}

/* ---------- wiring ---------- */
(function(){
  const ov=$("#onboardOverlay");if(!ov)return;
  $("#obNew").onclick=()=>onboardShow("new");
  $("#obV3").onclick=()=>onboardShow("v3");
  $("#obBackNew").onclick=()=>onboardShow("pick");
  $("#obBackV3").onclick=()=>onboardShow("pick");
  $("#obNewGo").onclick=()=>{onboardApplyKinds();onboardNextOrFinish();};

  $("#obImport").onclick=()=>{
    try{restoreInput.click();}catch(e){}
    $("#obImportHint").textContent="Pick your Parts Bin backup file (.json). As soon as it loads you'll carry straight on.";
    $("#obV3Done").style.display="";
    clearInterval(onboardImportTimer);
    let n=0;onboardImportTimer=setInterval(()=>{if(pbHasData()){clearInterval(onboardImportTimer);onboardNextOrFinish();}else if(++n>240)clearInterval(onboardImportTimer);},500);
  };
  $("#obV3Done").onclick=onboardNextOrFinish;
  $("#obV3Later").onclick=onboardNextOrFinish;
  $("#obImportIc").innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M7 10l5 5 5-5"/><path d="M12 15V3"/></svg>';
})();
/* V5: every user answers "check for updates?" once, new users as the last onboarding
   step, V4 users the first time they open V5 (see wnMaybeAutoOpen). */
/* V5 setup screen (Online mode, updates, Claude) is shown once to everyone. */
function pbNeedsUpdateQuestion(){try{return state.settings.onlineSetupDone!==true;}catch(e){return false;}}
/* The setup screen shows a small flat drawing beside the switches: a cabinet,
   one drawer slides out and a part lifts out of it (js/36-v5film.js, about 2 s,
   then it rests). The AI-made intro video was removed in the Oct 2026 redesign.
   Continue still unlocks after 10 seconds, with a countdown. */
let obLockTimer=null;
function obSetupIntro(){
  const btn=$("#obSetupDone");
  if(obFilm){obFilm.stop();obFilm=null;}
  const art=$("#v5Intro");
  if(art&&typeof pbFilmIntro==="function"){obFilm=pbFilmIntro(art);if(obFilm&&obFilm.el){obFilm.el.classList.remove("go");void obFilm.el.offsetWidth;obFilm.el.classList.add("go");}}
  /* lock Continue for 10 s of watching */
  clearInterval(obLockTimer);if(!btn)return;
  const label=btn.dataset.label||(btn.dataset.label=btn.textContent);
  let left=10;btn.disabled=true;btn.classList.add("ob-locked");btn.textContent=label+" ("+left+")";
  obLockTimer=setInterval(()=>{left--;if(left>0){btn.textContent=label+" ("+left+")";return;}
    clearInterval(obLockTimer);btn.disabled=false;btn.classList.remove("ob-locked");btn.textContent=label;},1000);
}
function onboardNextOrFinish(){clearInterval(onboardImportTimer);onboardImportTimer=null;if(pbNeedsUpdateQuestion())onboardShow("updates");else onboardFinish();}
function onboardSetUpdates(on){try{state.settings.updCheck=!!on;delete state.settings.updAskPending;persist();}catch(e){}onboardFinish();}
function openUpdateQuestion(){onboardShow("updates");}
/* Settings: see the V5 setup screen (video + switches) again. Your choices are kept. */
(function(){const bt=$("#setSetupAgain");if(bt)bt.onclick=()=>{const so=$("#settingsOverlay");if(so)so.classList.remove("show");$("#onboardOverlay").classList.add("show");openUpdateQuestion();};})();
function openOnboarding(){onboardPick=new Set(ONBOARD_DEFAULT);onboardOff=new Set();onboardShow("pick");}
