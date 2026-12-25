/* =====================================================================
   Parts Bin — "where is it?" (14 Oct 2026)
   ---------------------------------------------------------------------
   Finding a part now shows the drawer it is in:
     - Scan to find: the result shows a small map of that cabinet with the
       drawer lit up, plus "Show in drawer".
     - The list: click a part's location to go to its drawer.
     - Search: when the search narrows to one part that lives in a drawer,
       a bar above the list says where it is, with the same small map.
   "Show in drawer" opens Compartments, scrolls to the cabinet and highlights
   the drawer (and its section). Nothing here changes any data.
   ===================================================================== */
function pbMiniMap(compId,idx){
  const c=(state.compartments||[]).find(x=>x.id===compId);if(!c||compMode(c)!=="advanced"||!(c.rows>0&&c.cols>0))return "";
  let cells="";for(let i=0;i<c.rows*c.cols;i++){const full=cellParts((c.cells||[])[i]).length>0;cells+=`<i class="mm-cell${full?" full":""}${i===idx?" here":""}"></i>`;}
  return `<div class="minimap"><div class="mm-name">${esc(c.name)}</div><div class="mm-grid" style="grid-template-columns:repeat(${c.cols},18px)">${cells}</div></div>`;
}
function pbShowInDrawer(itemId){
  const p=typeof findPlacement==="function"&&findPlacement(itemId);
  if(!p){toast("This part isn't in a compartment yet");return;}
  const tab=document.querySelector('.navtab[data-tab="compartments"]');
  if(tab)tab.click();else{state.tab="compartments";render();}
  setTimeout(()=>{
    const card=document.querySelector(`[data-comp="${p.compId}"]`);if(!card)return;
    const cell=p.idx>=0?card.querySelector(`[data-cell="${p.idx}"]`):null,el=cell||card;
    document.querySelectorAll(".pb-found").forEach(x=>x.classList.remove("pb-found"));
    el.classList.add("pb-found");el.scrollIntoView({behavior:"smooth",block:"center"});
    const it=state.items.find(i=>i.id===itemId);if(it)toast(it.name+": "+compartmentOf(itemId));
    setTimeout(()=>el.classList.remove("pb-found"),6000);
  },60);
}
/* Scan to find: add the map and the button to the result sheet. */
(function(){
  if(typeof showScanResult!=="function")return;
  const orig=showScanResult;
  showScanResult=function(it,code){
    orig.apply(this,arguments);
    /* no photo: show the matching drawing instead of a grey icon */
    const ph=document.querySelector("#scanResultBody .ph.sr-img");const src=!pbImgSrc(it.img)&&typeof phAutoSrc==="function"&&phAutoSrc(it);
    if(ph&&src)ph.outerHTML=`<img class="sr-img" src="${src}" alt="" style="object-fit:contain;background:#eef1f4">`;
    const p=findPlacement(it.id);if(!p)return;
    const loc=$("#srLoc");if(loc&&p.idx>=0)loc.insertAdjacentHTML("afterend",pbMiniMap(p.compId,p.idx));
    const acts=document.querySelector("#scanResultBody .sr-actions");
    if(acts){const b=document.createElement("button");b.className="btn-ghost";b.innerHTML=ic("grid")+" Show in drawer";b.onclick=()=>{closeScanResult();pbShowInDrawer(it.id);};acts.prepend(b);}
  };
})();
/* The list: click a location to go to the drawer. */
document.addEventListener("click",e=>{
  const loc=e.target.closest&&e.target.closest("#grid .cr-loc");if(!loc)return;
  const row=loc.closest("[data-card]");if(!row||!findPlacement(row.dataset.card))return;
  e.stopPropagation();e.preventDefault();pbShowInDrawer(row.dataset.card);
},true);
/* Search: one result in a drawer -> a "where it is" bar above the list. */
(function(){
  if(typeof render!=="function")return;
  const orig=render;
  render=function(){
    const r=orig.apply(this,arguments);
    /* plain classes instead of CSS :has(), which re-checks the whole page on every change */
    try{document.body.classList.toggle("on-dash",state.tab==="dash");$("#grid").classList.toggle("compgrid",state.tab==="compartments");}catch(_){}
    try{
      let bar=$("#findBar");if(!bar){bar=document.createElement("div");bar.id="findBar";bar.className="findbar";const g=$("#grid");g.parentNode.insertBefore(bar,g);}
      const q=($("#search")&&$("#search").value.trim())||"",list=state.viewList||[];
      const show=q&&!["dash","projects","orders","archive","compartments"].includes(state.tab)&&list.length===1&&findPlacement(list[0].id);
      if(!show){bar.style.display="none";bar.innerHTML="";return r;}
      const it=list[0],p=findPlacement(it.id);
      bar.innerHTML=`<div class="fb-text"><b>${esc(it.name)}</b> is in <b>${esc(compartmentOf(it.id))}</b></div>${p.idx>=0?pbMiniMap(p.compId,p.idx):""}<button class="btn-primary" type="button" id="findBarGo">${ic("grid")}<span>Show in drawer</span></button>`;
      bar.style.display="flex";$("#findBarGo").onclick=()=>pbShowInDrawer(it.id);
    }catch(_){}
    return r;
  };
})();
