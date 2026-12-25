/* =====================================================================
   Parts Bin, 18+ confirmation for online AI services (10 Dec 2026).
   Nothing is sent to an online AI until the box in Settings, AI assistant
   is ticked. Ollama runs on this computer, so it is not asked for.
   The tick is saved as settings.ai.age18.
   ===================================================================== */
(function(){
  "use strict";
  const MSG='Tick "I confirm that I am 18 or older" in Settings, AI assistant, first.';
  const needed=()=>aiSettings().provider!=="ollama";
  const ok=()=>!needed()||aiSettings().age18===true;
  window.pbAiAgeOk=ok;
  /* Every request goes through a provider's send(), so this is the one gate. */
  Object.keys(AI_PROVIDERS).forEach(k=>{
    const p=AI_PROVIDERS[k],send=p&&p.send;
    if(typeof send!=="function"||k==="ollama")return;
    p.send=function(messages,ai){
      if(!(ai||aiSettings()).age18)return Promise.reject(new Error(MSG));
      return send.apply(this,arguments);
    };
    p.send.__pb=send.__pb;
  });
  function paint(){
    const box=$("#aiAge18"),row=$("#aiAgeRow"),test=$("#aiTestBtn"),go=$("#aiChatSend");
    if(!box)return;
    box.checked=aiSettings().age18===true;
    row.style.display=needed()?"":"none";
    [test,go].forEach(b=>{if(!b)return;const off=!ok();b.classList.toggle("age-off",off);b.setAttribute("aria-disabled",off?"true":"false");if(off)b.title=MSG;else if(b.title===MSG)b.title="";});
  }
  window.pbAiAgePaint=paint;
  $("#aiAge18").addEventListener("change",e=>{aiSettings().age18=e.target.checked;persist();paint();});
  /* A blocked button does nothing but say why. */
  document.addEventListener("click",e=>{
    const b=e.target.closest&&e.target.closest("#aiTestBtn,#aiChatSend");
    if(!b||ok())return;
    e.preventDefault();e.stopImmediatePropagation();
    if(typeof toast==="function")toast(MSG);
  },true);
  /* Enter in the chat box is the same as the send button ("/" commands run on this computer). */
  document.addEventListener("keydown",e=>{
    if(e.key!=="Enter"||!e.target||e.target.id!=="aiChatInput"||ok()||e.target.value.trim().startsWith("/"))return;
    e.preventDefault();e.stopImmediatePropagation();
    if(typeof toast==="function")toast(MSG);
  },true);
  document.addEventListener("change",e=>{if(e.target&&e.target.id==="aiProvider")setTimeout(paint,0);});
  document.addEventListener("click",()=>setTimeout(paint,30));
  paint();
})();
