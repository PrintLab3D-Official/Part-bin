/* =====================================================================
   Parts Bin, V5 privacy settings (Settings → Data & privacy)
   The app itself only goes online for the update check, and only if the user
   turned it on. Anything else that touches the network is a click the user
   makes: Auto-fill (off by default, this switch), "Get today's rates" in the
   calculator, and saving a copy of a pasted photo link.
   ===================================================================== */
function applyAutofill(){document.body.setAttribute("data-autofill",(state.settings.autofillNet&&(typeof pbOnlineOn!=="function"||pbOnlineOn()))?"on":"off");}
function renderPrivacy(){
  const online=typeof pbOnlineOn!=="function"||pbOnlineOn();
  const a=$("#setAutofill");if(a){a.checked=!!state.settings.autofillNet;a.disabled=!online;a.closest("label").classList.toggle("off",!online);}
  const oh=$("#privOnlineHint");if(oh)oh.style.display=online?"none":"";
  const n=(typeof pbLinkedPhotoCount==="function")?pbLinkedPhotoCount():0;
  const h=$("#linkedPhotosHint");if(h)h.textContent=n?(n+" photo"+(n===1?" is":"s are")+" stored as a web link and not shown. Saving copies downloads each one once."):"All photos are saved inside Parts Bin.";
  const b=$("#setCopyPhotos");if(b)b.disabled=!n||!online;
}
$("#setAutofill").onchange=()=>{state.settings.autofillNet=$("#setAutofill").checked;persist();applyAutofill();};
$("#setCopyPhotos").onclick=async()=>{await pbCopyAllLinkedPhotos($("#setCopyPhotos"));renderPrivacy();};
$("#settingsBtn").addEventListener("click",renderPrivacy);
applyAutofill();

/* V5 stopped loading photos straight from shop websites. Anyone whose parts still
   point at web links is asked ONCE (after any other first-run screen) whether to
   download them now; each photo is fetched one time and then kept inside the app.
   "Not now" leaves it to Settings → Data & privacy. */
function pbLinkedAsk(){
  try{
    if(window.__pbHalt||state.settings.linkedPhotosAsked||!IS_TAURI||(typeof pbOnlineOn==="function"&&!pbOnlineOn()))return;
    const n=pbLinkedPhotoCount();if(!n)return;
    if(document.querySelector(".overlay.show")||(typeof appLocked==="function"&&appLocked())){setTimeout(pbLinkedAsk,2500);return;}
    $("#linkedText").textContent=n+" of your photos are saved as links to shop websites. To keep Parts Bin private, V5 no longer loads pictures from websites every time you open it, so those parts show a blank photo for now. Download them once and Parts Bin keeps its own copy, it only contacts those shop websites this one time.";
    $("#linkedMsg").textContent="";$("#linkedProg").style.display="none";$("#linkedGo").disabled=false;$("#linkedLater").disabled=false;
    $("#linkedOverlay").classList.add("show");
  }catch(e){}
}
function pbLinkedClose(){state.settings.linkedPhotosAsked=true;persist();$("#linkedOverlay").classList.remove("show");}
$("#linkedLater").onclick=()=>{pbLinkedClose();toast("You can do it later in Settings → Data & privacy");};
$("#linkedGo").onclick=async()=>{
  $("#linkedGo").disabled=true;$("#linkedLater").disabled=true;$("#linkedProg").style.display="";
  const r=await pbCopyAllLinkedPhotos(null,{noConfirm:true,progress:(d,t)=>{$("#linkedBar").style.width=Math.round(d/t*100)+"%";$("#linkedMsg").textContent="Downloading "+d+" of "+t+"…";}});
  $("#linkedMsg").textContent=r?("Saved "+r.ok+(r.bad?(". "+r.bad+" couldn't be reached, you can try again in Settings → Data & privacy, or add those photos from a file."):". All done.")):"";
  $("#linkedLater").disabled=false;$("#linkedLater").textContent="Close";$("#linkedLater").onclick=pbLinkedClose;
  if(r&&!r.bad)setTimeout(pbLinkedClose,1500);
};
setTimeout(pbLinkedAsk,4500);
