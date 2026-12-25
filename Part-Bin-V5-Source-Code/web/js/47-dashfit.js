/* =====================================================================
   Parts Bin — Dashboard sections fit their content (16 Oct 2026)
   ---------------------------------------------------------------------
   Sections used to stretch to the tallest one in their row, so a Drawer
   map with one small cabinet was a big empty box. Now each section is as
   tall as what is in it, and the next section moves up into the space
   below (rows of 4 px; each section spans as many as its height needs).
   A ResizeObserver keeps it right when a section grows (Show all, photos
   loading, the window resizing). Order, drag and arrow keys are unchanged:
   they still work on settings.dashOrder.
   ===================================================================== */
const PBDF_ROW=4;
const pbdfRO=typeof ResizeObserver==="function"?new ResizeObserver(es=>{
  for(const e of es){const el=e.target,grid=el.parentElement;if(!grid||!grid.classList.contains("pbfit"))continue;pbdfSpan(grid,el);}
}):null;
function pbdfGap(grid){const g=parseFloat(getComputedStyle(grid).columnGap);return isFinite(g)?g:16;}
function pbdfSpan(grid,el){const z=parseFloat(getComputedStyle(grid).zoom)||1,h=el.getBoundingClientRect().height/z;   /* Settings > Dashboard size scales the grid with CSS zoom: measure in its own units */if(!h)return;el.style.gridRowEnd="span "+Math.max(1,Math.ceil((h+pbdfGap(grid))/PBDF_ROW));}
function pbdfApply(){
  const grid=$("#grid");if(!grid)return;
  if(state.tab!=="dash"||!grid.classList.contains("dash")||grid.classList.contains("dash2")){grid.classList.remove("pbfit");return;}
  grid.classList.add("pbfit");if(pbdfRO)pbdfRO.disconnect();
  grid.querySelectorAll(":scope>.dash-sec,:scope>.dash-reset").forEach(el=>{pbdfSpan(grid,el);if(pbdfRO)pbdfRO.observe(el);});
}
(function(){
  if(typeof render!=="function")return;
  const orig=render;
  render=function(){const r=orig.apply(this,arguments);try{pbdfApply();}catch(_){}return r;};
})();
window.addEventListener("resize",()=>{try{if(state.tab==="dash")pbdfApply();}catch(_){}});
