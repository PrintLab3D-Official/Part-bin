/* =====================================================================
   Parts Bin, in-app questions + typing suggestions (V5)
   ---------------------------------------------------------------------
   pbAsk(message,{ok,cancel,danger,title})  -> Promise<boolean>
   pbInput(message,value,{ok,title})        -> Promise<string|null>
   Look like the rest of the app (no "tauri.localhost says" box).
   Only deletes/replacements still ask, and Settings → General →
   "Ask before deleting" (settings.askDelete, on by default) turns even
   those off: pbAskDelete() then answers yes straight away.

   settings.formSuggest === false turns off the browser's "Saved info"
   suggestions (things typed before) on every text box, including ones
   created later.
   ===================================================================== */
(function(){
  const ov=document.createElement("div");ov.className="overlay askov";ov.id="askOverlay";
  window.askBuild=()=>{let o=$("#askOverlay");if(!o){o=document.createElement("div");o.className="overlay askov";o.id="askOverlay";document.body.appendChild(o);}o.innerHTML='<div class="modal ask-modal" role="dialog" aria-modal="true"><div class="mbody"><h2 class="ask-title" id="askTitle"></h2><div class="ask-msg" id="askMsg"></div><input type="text" class="ask-in" id="askIn" autocomplete="off"><div class="ob-foot"><button class="btn-ghost" id="askNo" type="button">Cancel</button><button class="btn-primary" id="askYes" type="button">OK</button></div></div></div>';};
  ov.innerHTML='<div class="modal ask-modal" role="dialog" aria-modal="true"><div class="mbody"><h2 class="ask-title" id="askTitle"></h2><div class="ask-msg" id="askMsg"></div><input type="text" class="ask-in" id="askIn" autocomplete="off"><div class="ob-foot"><button class="btn-ghost" id="askNo" type="button">Cancel</button><button class="btn-primary" id="askYes" type="button">OK</button></div></div></div>';
  document.body.appendChild(ov);
})();
let askDone=null;
function askOpen(msg,o,withInput,value){
  return new Promise(res=>{
    if(!$("#askOverlay")||!$("#askTitle")||!$("#askYes")||!$("#askMsg")||!$("#askIn")||!$("#askNo")){try{askBuild();}catch(_){}}
    if(askDone)askDone(withInput?null:false);
    askDone=v=>{askDone=null;$("#askOverlay").classList.remove("show");document.removeEventListener("keydown",key,true);res(v);};
    $("#askTitle").textContent=o.title||"";$("#askTitle").style.display=o.title?"":"none";
    $("#askMsg").textContent=msg;
    const inp=$("#askIn");inp.style.display=withInput?"":"none";inp.value=value==null?"":String(value);
    $("#askYes").textContent=o.ok||"OK";$("#askNo").textContent=o.cancel||"Cancel";
    $("#askYes").classList.toggle("danger",!!o.danger);
    $("#askYes").onclick=()=>askDone&&askDone(withInput?inp.value:true);
    $("#askNo").onclick=()=>askDone&&askDone(withInput?null:false);
    $("#askOverlay").onclick=e=>{if(e.target===$("#askOverlay")&&askDone)askDone(withInput?null:false);};
    function key(e){if(e.key==="Escape"){e.stopPropagation();askDone&&askDone(withInput?null:false);}else if(e.key==="Enter"&&(withInput||document.activeElement!==$("#askNo"))){e.preventDefault();askDone&&askDone(withInput?inp.value:true);}}
    document.addEventListener("keydown",key,true);
    $("#askOverlay").classList.add("show");
    setTimeout(()=>{if(withInput){inp.focus();inp.select();}else $(o.danger?"#askNo":"#askYes").focus();},30);
  });
}
function pbAsk(msg,o){return askOpen(msg,o||{},false);}
function pbInput(msg,value,o){return askOpen(msg,o||{},true,value);}
/* Deletes and replacements: asks only while "Ask before deleting" is on. */
function pbAskDelete(msg,o){if(state.settings.askDelete===false)return Promise.resolve(true);return pbAsk(msg,Object.assign({ok:"Delete",danger:true},o||{}));}

/* ---------- typing suggestions ("Saved info") ---------- */
function pbSuggestOff(el){if(el&&/^(INPUT|TEXTAREA|FORM)$/.test(el.tagName)&&!/^(checkbox|radio|file|color|range|button|submit)$/.test(el.type||""))el.setAttribute("autocomplete","off");}
let pbSuggestObs=null;
function applyFormSuggest(){
  const off=state.settings.formSuggest===false;
  if(pbSuggestObs){pbSuggestObs.disconnect();pbSuggestObs=null;}
  if(!off)return;
  document.querySelectorAll("input,textarea,form").forEach(pbSuggestOff);
  pbSuggestObs=new MutationObserver(ms=>ms.forEach(m=>m.addedNodes.forEach(n=>{if(n.nodeType!==1)return;pbSuggestOff(n);n.querySelectorAll&&n.querySelectorAll("input,textarea,form").forEach(pbSuggestOff);})));
  pbSuggestObs.observe(document.body,{childList:true,subtree:true});
}
$("#setAskDelete").onchange=()=>{state.settings.askDelete=$("#setAskDelete").checked;persist();};
$("#setFormSuggest").onchange=()=>{state.settings.formSuggest=$("#setFormSuggest").checked;persist();applyFormSuggest();toast(state.settings.formSuggest?"Typing suggestions back on":"No more saved suggestions while typing");};
$("#settingsBtn").addEventListener("click",()=>{$("#setAskDelete").checked=state.settings.askDelete!==false;$("#setFormSuggest").checked=state.settings.formSuggest!==false;});
applyFormSuggest();
