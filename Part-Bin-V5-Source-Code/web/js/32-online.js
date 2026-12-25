/* =====================================================================
   Parts Bin, Online mode & Claude switches (V5)
   ---------------------------------------------------------------------
   One place for everything that can reach beyond this PC, shown as the V5
   setup screen (onboarding step "updates") and in Settings → Online & Claude.

     Online mode                 settings.onlineMode      OFF by default.
       Turning it on needs the Online mode policy agreed first
       (settings.onlinePolicy = {version, at}).
       Off = fully offline: Auto-fill, "Get today's rates" and saving
       photos from links are unavailable, and Claude is disconnected.
     Allow checking for updates  settings.updCheck        works either way
     Allow Claude connection     settings.claudeLink      needs Online mode
     Allow Claude to edit        settings.claudeEdit      needs the connection

   The Claude switches sit under Online mode because whatever Claude reads is
   sent to the user's Claude account, i.e. it leaves the PC through Claude.
   ===================================================================== */
const PB_ONLINE_POLICY_VERSION=1;
function pbOnlineOn(){return state.settings.onlineMode===true;}
function pbPolicyAgreed(){const p=state.settings.onlinePolicy;return !!(p&&Number(p.version)>=PB_ONLINE_POLICY_VERSION);}

const OL_ROWS=[
  {k:"updCheck",label:"Keep Parts Bin up to date (recommended)",hint:"When Parts Bin opens it asks GitHub for the newest version number, so you hear about fixes and new features. Nothing about you or your parts is sent. Works even with Online mode off.",major:true},
  {k:"onlineMode",label:"Online mode",hint:"Lets Parts Bin use the internet when you ask it to: Auto-fill from a product link, today's currency rates, and saving photos from links. Off keeps Parts Bin fully offline.",master:true},
  {k:"claudeLink",label:"Allow Claude connection",hint:"The Parts Bin connector in the Claude app can read your parts, compartments, projects, orders, tasks and calendar. Never your API key, chats, AI memory, PIN, photos, settings or tracking numbers. Claude is only for people 18 or older (older where the law says so), under Anthropic's terms.",needs:"onlineMode"},
  {k:"claudeEdit",label:"Allow Claude to edit",hint:"Claude can add parts, change quantities, move parts, create and edit orders and projects (mark orders arrived, tick project steps) and plan tasks. Every change is listed under Changes by Claude with Undo, and deleting anything always waits for your OK.",needs:"claudeLink"}
];
function olEnabled(r){
  if(r.k==="claudeEdit")return pbOnlineOn()&&!!state.settings.claudeLink;
  if(r.needs==="onlineMode")return pbOnlineOn();
  return true;
}
function olValue(r){const v=state.settings[r.k];if(r.k==="claudeLink")return !!v&&pbOnlineOn();if(r.k==="claudeEdit")return !!v&&pbOnlineOn()&&!!state.settings.claudeLink;return v===true;}
/* Draw the four switches into any container (setup screen and Settings share this).
   Built once; after that only the state changes in place, so each switch keeps
   its slide animation instead of being redrawn mid-slide. */
function renderOnlineBlock(el){
  if(!el)return;
  if(el.querySelector("[data-ol]")){olUpdateBlock(el);return;}
  el.innerHTML=OL_ROWS.map(r=>{
    const en=olEnabled(r),val=olValue(r);
    return `<label class="olrow${r.master?" master":""}${r.major?" major":""}${en?"":" off"}"><span class="oltxt"><b>${esc(r.label)}</b><span>${esc(r.hint)}</span></span><input type="checkbox" data-ol="${r.k}"${val?" checked":""}${en?"":" disabled"}></label>`;
  }).join("")+`<div class="hint olfoot">${pbPolicyAgreed()?`You agreed to the <a href="#" data-olpolicy="1">Online mode policy</a>${state.settings.onlinePolicy&&state.settings.onlinePolicy.at?" on "+esc(new Date(state.settings.onlinePolicy.at).toLocaleDateString()):""}.`:`Turning on Online mode asks you to read and agree to the <a href="#" data-olpolicy="1">Online mode policy</a>.`}</div>`;
  el.querySelectorAll("[data-ol]").forEach(i=>i.onchange=()=>olSet(i.dataset.ol,i.checked,i));
  el.querySelectorAll("[data-olpolicy]").forEach(a=>a.onclick=e=>{e.preventDefault();olOpenPolicy(null);});
}
function olUpdateBlock(el){
  OL_ROWS.forEach(r=>{
    const i=el.querySelector('[data-ol="'+r.k+'"]');if(!i)return;
    const en=olEnabled(r),val=olValue(r);
    if(i.checked!==val)i.checked=val;
    i.disabled=!en;i.closest(".olrow").classList.toggle("off",!en);
  });
  const f=el.querySelector(".olfoot");
  if(f){f.innerHTML=pbPolicyAgreed()?'You agreed to the <a href="#" data-olpolicy="1">Online mode policy</a>'+(state.settings.onlinePolicy&&state.settings.onlinePolicy.at?" on "+esc(new Date(state.settings.onlinePolicy.at).toLocaleDateString()):"")+".":'Turning on Online mode asks you to read and agree to the <a href="#" data-olpolicy="1">Online mode policy</a>.';
    f.querySelectorAll("[data-olpolicy]").forEach(a=>a.onclick=e=>{e.preventDefault();olOpenPolicy(null);});}
}
function olRefresh(){renderOnlineBlock($("#setOnline"));renderOnlineBlock($("#obOnline"));if(typeof applyAutofill==="function")applyAutofill();if(typeof renderPrivacy==="function")renderPrivacy();if(typeof clBadge==="function")clBadge();}
function olSet(k,on,input){
  if(k==="onlineMode"&&on&&!pbPolicyAgreed()){input.checked=false;olOpenPolicy(()=>olSet("onlineMode",true));return;}
  state.settings[k]=!!on;
  if(k==="updCheck")delete state.settings.updAskPending;
  persist();
  /* Claude follows the switches: connection on → export + listening; anything off → folder deleted. */
  if(k==="onlineMode"||k==="claudeLink"){if(typeof clOn==="function"&&clOn())clStart();else if(typeof clStop==="function")clStop();}
  if(k==="onlineMode")toast(on?"Online mode on":"Online mode off, Parts Bin is fully offline"+(state.settings.claudeLink?" and Claude is disconnected":""));
  if(k==="claudeLink"&&on)toast("Claude can now connect, install the Parts Bin connector in the Claude app");
  if(k==="claudeEdit")toast(on?"Claude can now ask to make changes (listed under Changes by Claude)":"Claude can look, but not change anything");
  olRefresh();
  if(k==="onlineMode"&&on)setTimeout(()=>{if(typeof pbLinkedAsk==="function"){state.settings.linkedPhotosAsked=false;pbLinkedAsk();}},600);
}

/* ---------- the policy ---------- */
let olPolicyThen=null;
function olOpenPolicy(then){
  olPolicyThen=then||null;
  const agreed=pbPolicyAgreed();
  $("#olAgreeRow").style.display=agreed?"none":"";
  $("#olAgree").checked=false;$("#olAgreeGo").disabled=true;
  $("#olAgreeGo").style.display=agreed?"none":"";
  $("#olPolicyClose").textContent=agreed?"Close":"Cancel";
  $("#olPolicyOverlay").classList.add("show");
}
$("#olAgree").onchange=()=>{$("#olAgreeGo").disabled=!$("#olAgree").checked;};
$("#olAgreeGo").onclick=()=>{
  state.settings.onlinePolicy={version:PB_ONLINE_POLICY_VERSION,at:new Date().toISOString()};persist();
  $("#olPolicyOverlay").classList.remove("show");
  const t=olPolicyThen;olPolicyThen=null;if(t)t();else olRefresh();
};
/* 5.0.1: the policy can always be read again from Settings → Online & Claude. */
if($("#olPolicyBtn"))$("#olPolicyBtn").onclick=()=>olOpenPolicy(null);
$("#olPolicyClose").onclick=()=>{olPolicyThen=null;$("#olPolicyOverlay").classList.remove("show");olRefresh();};

/* ---------- wiring ---------- */
$("#settingsBtn").addEventListener("click",()=>renderOnlineBlock($("#setOnline")));
/* The setup screen's Continue: anything never chosen is saved as off. */
$("#obSetupDone").onclick=()=>{
  ["onlineMode","updCheck","claudeLink","claudeEdit"].forEach(k=>{if(state.settings[k]===undefined)state.settings[k]=false;});
  state.settings.onlineSetupDone=true;delete state.settings.updAskPending;persist();
  if(typeof onboardFinish==="function")onboardFinish();
};
