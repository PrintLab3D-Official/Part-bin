/* =====================================================================
   Parts Bin — "Find component" on every part + a detailed PCB icon
   (16 Oct 2026)
   ---------------------------------------------------------------------
   Every list row and card gets a small crosshair button, "Find component".
   It does what Find component does after a scan: a part in a drawer opens
   Compartments with that drawer lit until Done or Esc (45-findpin.js); a
   part with a plain location (a shelf) keeps its row lit with a bar saying
   where it is. Nothing here changes any data.
   Icons: "locate-fixed" from Lucide (ISC, web/assets/LICENSE-lucide.txt);
   the PCB drawing is Parts Bin's own.
   ===================================================================== */
SVG.locate='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="2" x2="5" y1="12" y2="12"/><line x1="19" x2="22" y1="12" y2="12"/><line x1="12" x2="12" y1="2" y2="5"/><line x1="12" x2="12" y1="19" y2="22"/><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="3"/></svg>';
/* PCB: board with two mounting holes, a chip with legs, traces ending in vias */
SVG.pcbs='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="3" width="20" height="18" rx="2"/><circle cx="5" cy="6" r="1"/><circle cx="19" cy="18" r="1"/><rect x="9" y="8.5" width="6" height="7" rx=".6"/><path d="M9 10.5H7.5M9 13.5H7.5M15 10.5h1.5M15 13.5h1.5"/><path d="M16.5 10.5h1.5V6.5h1"/><path d="M7.5 13.5H6v4H4.5"/><path d="M12 15.5v3h4"/><circle cx="12" cy="6" r=".9" fill="currentColor"/><path d="M12 8.5V7"/></svg>';
function pbFindBtn(id){return `<button class="iconbtn pb-findbtn" data-find="${id}" title="Find component" aria-label="Find component">${ic("locate")}</button>`;}
(function(){
  if(typeof compactRow==="function"){const o=compactRow;compactRow=function(it){const h=o.apply(this,arguments);return h.replace(`<button class="iconbtn" data-label="${it.id}"`,pbFindBtn(it.id)+`<button class="iconbtn" data-label="${it.id}"`);};}
  if(typeof card==="function"){const o=card;card=function(it){const h=o.apply(this,arguments);const k=`<button class="iconbtn" data-label="${it.id}"`;return h.includes(k)?h.replace(k,pbFindBtn(it.id)+k):h;};}
})();
function pbFindPart(id){
  const it=state.items.find(i=>i.id===id);if(!it)return;
  if(typeof findPlacement==="function"&&findPlacement(id)){pbShowInDrawer(id);return;}
  const loc=locOf(it);
  if(!loc){toast(it.name+" has no location yet. Edit it to add one.");return;}
  pbPinSet({tab:state.tab,itemId:id,text:`<b>${esc(it.name)}</b> is in <b>${esc(loc)}</b>`});
}
document.addEventListener("click",e=>{
  const b=e.target.closest&&e.target.closest("[data-find]");if(!b)return;
  e.stopPropagation();e.preventDefault();pbFindPart(b.dataset.find);
},true);
