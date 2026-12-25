/* =====================================================================
   Parts Bin, pop-ups that don't close by accident (5.0.1)
   ---------------------------------------------------------------------
   clicking beside an editor (or letting go of the mouse outside it
   while selecting text in a link box) closed it and threw the typing away,
   and it looked like it had saved. In these pop-ups a click on the dark
   background now does nothing except a small nudge; they close only with
   their own X / Cancel / Save. Runs in the capture phase, so the older
   "click outside to close" handlers never see those clicks.
   Also: a small calculator button in the item and order editors (the
   calculator window floats above pop-ups).
   ===================================================================== */
const PB_NO_CLICKOUT=new Set(["overlay","orderOverlay","compOverlay","projOverlay","cellOverlay","placeOverlay","syncOverlay","labelOverlay","sheetOverlay","bomOverlay","phOverlay"]);
document.addEventListener("click",e=>{
  const t=e.target;if(!t||!t.classList||!t.classList.contains("overlay")||!PB_NO_CLICKOUT.has(t.id))return;
  e.stopImmediatePropagation();e.preventDefault();
  const m=t.querySelector(".modal");if(m){m.classList.remove("pb-nudge");void m.offsetWidth;m.classList.add("pb-nudge");}
},true);
(function(){
  const src=$("#calcBtn"),svg=src?src.querySelector("svg"):null;if(!svg||typeof calcOpen!=="function")return;
  ["mClose","orderClose"].forEach(id=>{
    const x=$("#"+id);if(!x)return;
    const b=document.createElement("button");b.type="button";b.className="x pb-mcalc";b.title="Calculator";b.setAttribute("aria-label","Calculator");
    b.appendChild(svg.cloneNode(true));b.onclick=e=>{e.stopPropagation();calcOpen();};
    x.parentNode.insertBefore(b,x);
  });
})();
/* Bug fix: many pop-up close buttons (.mhead .x) were empty, so the X was invisible. Give every empty one the X icon. */
document.querySelectorAll(".mhead .x").forEach(b=>{if(!b.innerHTML.trim()){b.innerHTML=ic("x");if(!b.title)b.title="Close";}});
