/* =====================================================================
   Parts Bin, TV mode (V5), app side
   ---------------------------------------------------------------------
   Settings → Appearance → TV mode. "Open on TV" opens a second window
   (label "tv", page tv.html). If another screen is connected (a TV on HDMI),
   the window goes there, full screen; otherwise it opens as a normal window
   the user can drag across (F or F11 toggles full screen, Esc closes).
   settings.tv = {show:"all"|"low"|"type:<key>"|"comp:<id>", secs, photos:"on"|"off"}
   The TV window has its own tiny permission set (capabilities/tv.json).
   ===================================================================== */
function tvSettings(){if(!state.settings.tv||typeof state.settings.tv!=="object")state.settings.tv={show:"all",secs:15};return state.settings.tv;}
function renderTvSettings(){
  const s=$("#tvShow");if(!s)return;const t=tvSettings();
  s.innerHTML='<option value="all">All parts</option><option value="low">Low and out of stock</option>'+
    '<optgroup label="One type">'+itemTypeKeys().map(k=>`<option value="type:${esc(k)}">${esc(TYPES[k].label)}</option>`).join("")+'</optgroup>'+
    (state.compartments.length?'<optgroup label="One compartment">'+state.compartments.map(c=>`<option value="comp:${esc(c.id)}">${esc(c.name)}</option>`).join("")+'</optgroup>':"");
  s.value=t.show;if(s.value!==t.show){t.show="all";s.value="all";}
  $("#tvSecs").value=String(t.secs||15);
  const ph=$("#tvPhotos");if(ph)ph.value=t.photos==="off"?"off":"on";
  const lk=$("#tvLook");if(lk)lk.value=["light","black"].includes(t.look)?t.look:"dark";
  tvFillScreens();
}
/* Every connected screen, numbered left to right, with its size; the one Parts Bin is on is marked. */
async function tvMonitors(){
  const W=window.__TAURI__&&window.__TAURI__.window;if(!W)return [];
  const mons=await W.availableMonitors(),cur=await W.currentMonitor(),pri=await W.primaryMonitor().catch(()=>null);
  return mons.slice().sort((a,b)=>a.position.x-b.position.x||a.position.y-b.position.y).map((m,i)=>({m,n:i+1,
    here:!!cur&&m.name===cur.name,main:!!pri&&m.name===pri.name,label:"Screen "+(i+1)+", "+m.size.width+"×"+m.size.height}));
}
async function tvFillScreens(){
  const s=$("#tvScreen");if(!s)return;const t=tvSettings();
  let list=[];try{list=await tvMonitors();}catch(e){}
  s.innerHTML='<option value="">Another screen (automatic)</option>'+list.map(x=>`<option value="${esc(x.m.name)}">${esc(x.label)}${x.main?" (main)":""}${x.here?" · Parts Bin is here":""}</option>`).join("");
  s.value=t.screen||"";if(s.value!==(t.screen||""))s.value="";
  s.parentElement.style.display=list.length>1?"":"none";
}
async function openTv(){
  const T=window.__TAURI__;
  if(!T||!T.webviewWindow){window.open("tv.html","partsbin-tv");return;}
  try{
    const existing=await T.webviewWindow.WebviewWindow.getByLabel("tv");
    if(existing){await existing.setFocus();toast("The TV window is already open");return;}
    let opts={url:"tv.html",title:"Parts Bin TV",width:1280,height:720,center:true,focus:true};
    let onTv=false;
    try{
      const mons=await T.window.availableMonitors(),cur=await T.window.currentMonitor();
      const chosen=tvSettings().screen&&mons.find(m=>m.name===tvSettings().screen);
      const other=chosen||mons.find(m=>!cur||m.name!==cur.name||m.position.x!==cur.position.x||m.position.y!==cur.position.y);
      /* The TV window moves itself onto that screen in exact pixels and goes full
         screen (js/tv.js), which is reliable even when the screens use different scaling. */
      if(other){const sf=other.scaleFactor||1;opts=Object.assign(opts,{url:"tv.html?screen="+encodeURIComponent(other.name),center:false,x:Math.round(other.position.x/sf)+40,y:Math.round(other.position.y/sf)+40});onTv=true;}
    }catch(e){}
    const w=new T.webviewWindow.WebviewWindow("tv",opts);
    w.once("tauri://error",e=>toast("Couldn't open the TV window: "+(e&&e.payload||e)));
    toast(onTv?"Parts Bin TV is on "+(tvSettings().screen?"the screen you chose":"your other screen")+", N moves it, Esc closes it":"Parts Bin TV opened, drag it to your TV, then press F for full screen");
  }catch(e){toast("Couldn't open the TV window: "+(e&&e.message||e));}
}
$("#tvShow").onchange=()=>{tvSettings().show=$("#tvShow").value;persist();};
$("#tvScreen").onchange=()=>{tvSettings().screen=$("#tvScreen").value;persist();};
$("#tvSecs").onchange=()=>{tvSettings().secs=Number($("#tvSecs").value)||15;persist();};
$("#tvOpen").onclick=openTv;
(function(){const ph=$("#tvPhotos");if(ph)ph.onchange=()=>{tvSettings().photos=ph.value;persist();};})();
(function(){const lk=$("#tvLook");if(lk)lk.onchange=()=>{tvSettings().look=lk.value;persist();};})();
$("#settingsBtn").addEventListener("click",renderTvSettings);
