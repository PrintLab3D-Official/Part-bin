/* =====================================================================
   Parts Bin — the found part stays lit (16 Oct 2026)
   ---------------------------------------------------------------------
   "Find component" (scan result, search bar, list location) and "Show in
   list" used to flash the part for a few seconds. Now the highlight stays
   until you press Done on the bar at the bottom, or Esc. It is not cleared
   by scrolling, pointing or by the list being redrawn (a stock change, a
   search): it is put back after every render on the same tab. Going to
   another tab ends it. Nothing here changes any data.
   ===================================================================== */
let pbPin=null; /* {tab, itemId, compId, idx, text} */
function pbPinEl(){
  if(!pbPin||state.tab!==pbPin.tab)return null;
  if(pbPin.compId){const card=document.querySelector(`#grid [data-comp="${pbPin.compId}"]`);if(!card)return null;
    return (pbPin.idx>=0&&card.querySelector(`[data-cell="${pbPin.idx}"]`))||card;}
  if(typeof pbFlushRows==="function")pbFlushRows();
  return document.querySelector(`#grid [data-card="${pbPin.itemId}"]`);
}
function pbPinPaint(scroll){
  document.querySelectorAll(".pb-pinned").forEach(x=>x.classList.remove("pb-pinned"));
  let bar=$("#pbPinBar");
  if(!pbPin){if(bar)bar.remove();return;}
  if(state.tab!==pbPin.tab){pbPinClear();return;}
  const el=pbPinEl();if(el){el.classList.add("pb-pinned");if(scroll)el.scrollIntoView({behavior:"smooth",block:"center"});}
  if(!bar){bar=document.createElement("div");bar.id="pbPinBar";bar.className="pb-pinbar";bar.setAttribute("role","status");document.body.appendChild(bar);}
  bar.innerHTML=`${ic(pbPin.compId?"grid":"search")}<span class="pp-text">${pbPin.text}</span><button type="button" class="btn-primary pp-done" title="Remove the highlight (Esc)">${ic("x")}<span>Done</span></button>`;
  bar.querySelector(".pp-done").onclick=pbPinClear;
}
function pbPinClear(){pbPin=null;pbPinPaint(false);}
function pbPinSet(p){pbPin=p;pbPinPaint(false);setTimeout(()=>pbPinPaint(true),60);}
/* Find component: the drawer view with the part lit until Done. */
pbShowInDrawer=function(itemId){
  const p=typeof findPlacement==="function"&&findPlacement(itemId);
  if(!p){toast("This part isn't in a compartment yet");return;}
  const tab=document.querySelector('.navtab[data-tab="compartments"]');
  if(tab)tab.click();else{state.tab="compartments";render();}
  const it=state.items.find(i=>i.id===itemId);
  pbPinSet({tab:"compartments",itemId,compId:p.compId,idx:p.idx,text:`<b>${esc(it?it.name:"Part")}</b> is in <b>${esc(compartmentOf(itemId))}</b>`});
};
/* Show in list: the All list, the part's row lit and scrolled to. */
function pbShowInList(itemId){
  const it=state.items.find(i=>i.id===itemId);if(!it)return;
  if(typeof pbFlushRows==="function")pbFlushRows();
  if(!document.querySelector(`#grid [data-card="${itemId}"]`)){
    state.tab="all";document.querySelectorAll(".navtab[data-tab]").forEach(x=>x.classList.toggle("active",x.dataset.tab==="all"));
    $("#search").value="";if($("#lowSel"))$("#lowSel").value="all";render();
  }
  pbPinSet({tab:state.tab,itemId,text:`<b>${esc(it.name)}</b>${it.partId?` <span class="mono">${esc(it.partId)}</span>`:""}`});
}
/* Scan result sheet: "Find component" + "Show in list" use the lasting highlight. */
(function(){
  if(typeof showScanResult!=="function")return;
  const orig=showScanResult;
  showScanResult=function(it){
    orig.apply(this,arguments);
    const v=$("#srView");if(v)v.onclick=()=>{closeScanResult();pbShowInList(it.id);};
    document.querySelectorAll("#scanResultBody .sr-actions button").forEach(b=>{if(/Show in drawer/.test(b.textContent))b.innerHTML=ic("grid")+" Find component";});
  };
})();
/* Redraws put the highlight back; leaving the tab ends it. */
(function(){
  if(typeof render!=="function")return;
  const orig=render;
  render=function(){const r=orig.apply(this,arguments);if(pbPin)try{pbPinPaint(false);}catch(_){}return r;};
})();
document.addEventListener("keydown",e=>{
  if(e.key!=="Escape"||!pbPin)return;
  if(document.querySelector(".overlay.show,.modal.show"))return; /* Esc closes the open pop-up first */
  pbPinClear();
});
