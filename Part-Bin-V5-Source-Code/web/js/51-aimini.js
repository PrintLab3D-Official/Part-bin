/* Assistant panel: side panel / full screen, chat list, smooth typing, calm status words.
   Loaded after 20-ai.js (which is hash-pinned), so it only wraps or replaces globals. */
(function(){
  const $1=id=>document.getElementById(id);
  const panel=$1("aiPanel");
  if(!panel)return;

  /* ---- open/close for the corner button ---- */
  window.pbAiToggle=function(){ if(aiPanelOpen())aiClosePanel(); else aiOpenPanel(); };

  /* ---- hide the old settings row ---- */
  try{ const seg=$1("aiPosSeg"); const row=seg&&seg.parentElement; if(row)row.classList.add("pb-ai-hidden"); }catch(e){}

  /* ---- head: Chats, New, expand (full screen), close ---- */
  const full=()=>panel.classList.contains("pb-full");
  function setFull(on){
    panel.classList.toggle("pb-full",!!on);
    if(on)panel.classList.remove("showlist");
    syncExpand(); syncBody();
  }
  let expandBtn=null;
  function syncExpand(){ if(!expandBtn)return; const on=full(); expandBtn.innerHTML=ic(on?"collapse":"expand"); expandBtn.title=on?"Back to side panel":"Full screen"; expandBtn.setAttribute("aria-label",expandBtn.title); }
  try{
    const head=panel.querySelector(".ai-panel-head"),x=$1("aiPanelClose"),title=$1("aiChatTitle");
    if(head&&x&&!$1("pbAiNew")){
      const chats=document.createElement("button");chats.type="button";chats.id="pbAiChats";chats.className="pb-ai-new";chats.title="Previous chats";
      chats.innerHTML=ic("menu")+"<span>Chats</span>";
      if(!chats.querySelector("svg"))chats.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 6h18M3 12h18M3 18h18"/></svg><span>Chats</span>';
      chats.onclick=()=>{ panel.classList.toggle("showlist"); if(panel.classList.contains("showlist"))try{aiRenderChatList();}catch(e){} };
      head.insertBefore(chats,title);
      const b=document.createElement("button");b.type="button";b.id="pbAiNew";b.className="pb-ai-new";b.textContent="New";b.title="New chat";
      b.onclick=()=>{ if(typeof aiNewChat==="function"){aiNewChat();panel.classList.remove("showlist");} };
      head.insertBefore(b,x);
      expandBtn=document.createElement("button");expandBtn.type="button";expandBtn.id="pbAiWide";expandBtn.className="pb-ai-icon";
      expandBtn.onclick=()=>setFull(!full());
      head.insertBefore(expandBtn,x);
      syncExpand();
    }
  }catch(e){}
  /* picking a chat or starting one from the list closes the slide-over */
  try{ const list=$1("aiChatList"); if(list)list.addEventListener("click",()=>setTimeout(()=>panel.classList.remove("showlist"),0)); }catch(e){}
  try{ const nb=$1("aiNewChat"); if(nb)nb.addEventListener("click",()=>panel.classList.remove("showlist")); }catch(e){}

  /* Esc: chat list first, then close (capture so it runs before the old handler). Closing from full
     screen closes the whole assistant, it never drops back to the side panel (4 Dec). */
  document.addEventListener("keydown",e=>{
    if(e.key!=="Escape"||!panel.classList.contains("show"))return;
    if(panel.classList.contains("showlist")){ panel.classList.remove("showlist"); e.stopImmediatePropagation(); return; }
  },true);

  /* closing always returns to the side panel next time */
  const origClose=window.aiClosePanel;
  window.aiClosePanel=function(){ panel.classList.remove("showlist"); const r=origClose.apply(this,arguments); return r; };

  /* ---- corner button: the AI logo (the app's own sparkle), spins when the mouse is over it ---- */
  try{ const f=$1("aiFab"); if(f){
    f.innerHTML=ic("sparkle");
    f.title="Assistant"; f.setAttribute("aria-label","Assistant"); } }catch(e){}

  /* ---- never leave the panel stuck on the right edge ----
     If the closing animation never reports it is finished (hidden window, slow frame), tidy up by timer. */
  (function(){
    let t=null;
    const watch=()=>{
      if(panel.classList.contains("closing")){ if(!t)t=setTimeout(()=>{t=null;if(panel.classList.contains("closing"))panel.classList.remove("show","showlist","closing");syncBody();},420); }
      else if(t){ clearTimeout(t); t=null; }
      if(!panel.classList.contains("show")){ panel.style.transform=""; panel.style.display=""; if(full()){panel.classList.remove("pb-full");syncExpand();} }
    };
    try{ new MutationObserver(watch).observe(panel,{attributes:true,attributeFilter:["class"]}); }catch(e){}
    window.addEventListener("resize",()=>{ if(!panel.classList.contains("show")&&!panel.classList.contains("closing"))syncBody(); });
  })();

  /* body classes: ai-open (shown), ai-full (full screen) */
  function syncBody(){
    document.body.classList.toggle("ai-open",panel.classList.contains("show")&&!panel.classList.contains("closing"));
    document.body.classList.toggle("ai-full",panel.classList.contains("show")&&full());
  }
  try{ new MutationObserver(syncBody).observe(panel,{attributes:true,attributeFilter:["class"]}); syncBody(); }catch(e){}

  /* ---- reply text: "## Title" lines become bold titles, emoji pictures are dropped (the model adds them on its own) ---- */
  (function(){
    const clean=t=>String(t==null?"":t).replace(/^[ \t]*#{1,6}[ \t]+(.+?)[ \t]*$/gm,"**$1**").replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu,"").replace(/[ \t]+$/gm,"");
    const WARN='<div class="pb-warn"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3.5l9.5 16.5h-19z"/><path d="M12 10v4.5M12 17.2h.01"/></svg><span>Lots of people are using the AI right now. Please try again in a minute.</span></div>';
    const m1=window.aiMd,m2=window.aiMdLive;
    if(typeof m1==="function")window.aiMd=function(t){return /\[busy\]/.test(String(t))?WARN:m1.call(this,clean(t));};
    if(typeof m2==="function")window.aiMdLive=function(t){return /\[busy\]/.test(String(t))?WARN:m2.call(this,clean(t));};
  })();

  /* ---- labels: no emoji, general wording ---- */
  try{
    AI_PRESETS.forEach(p=>{p.label=String(p.label).replace(/^[^A-Za-z0-9?]+/,"").trim();});
    AI_THINK.thinking.label="Thinking"; AI_THINK.action.label="Working on it"; AI_THINK.connect.label="Thinking";
  }catch(e){}

  /* ---- status words: silent for 1 s, then a new word every 2.5 s ---- */
  const WORDS=["Thinking","Cooking up","Baking it","Stirring it up","Working it out"];
  /* a small flat drawing per word, drawn in the blue accent; the CSS moves it (aimini.css) */
  const SV='<svg class="pb-art %K" viewBox="0 0 32 32" width="32" height="32" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">';
  const ART={
    "Thinking":SV.replace("%K","bulb")+'<path class="bb" d="M12 22v-2.5c-2.2-1.5-3.5-3.7-3.5-6.2a7.5 7.5 0 0 1 15 0c0 2.5-1.3 4.7-3.5 6.2V22z"/><path d="M12.5 25.5h7M14 28.5h4"/><path d="M14 19l2-3 2 3"/><path class="rays" d="M16 4.5v-2.5M6 9L4.2 7.4M26 9l1.8-1.6"/></svg>',
    "Cooking up":SV.replace("%K","pan")+'<path d="M4 18h18v1.5a5.5 5.5 0 0 1-5.5 5.5h-7A5.5 5.5 0 0 1 4 19.5z"/><path d="M22 19.5h6.5"/><circle class="food" cx="12" cy="14.5" r="3"/><path class="st1" d="M8 10c-1.2-1.6 1.2-2.6 0-4.6"/><path class="st2" d="M16 10c-1.2-1.6 1.2-2.6 0-4.6"/></svg>',
    "Baking it":SV.replace("%K","oven")+'<rect x="4" y="5" width="24" height="22" rx="2.5"/><path d="M4 11h24"/><path d="M8.5 8h.01M12.5 8h.01"/><rect x="8" y="14.5" width="16" height="9" rx="1.5"/><path class="loaf" d="M11 23v-3.2a5 3.4 0 0 1 10 0V23z"/><g class="door"><rect class="dd" x="8" y="14.5" width="16" height="9" rx="1.5"/><path d="M12 17.5h8"/></g></svg>',
    "Stirring it up":SV.replace("%K","pot")+'<path d="M6 14h20v7a5 5 0 0 1-5 5H11a5 5 0 0 1-5-5z"/><path d="M4 14h24"/><path class="swirl" d="M10 19.5c2-1.8 4-1.8 6 0s4 1.8 6 0"/><path class="spoon" d="M16 3v17"/><circle class="b1" cx="11" cy="18.5" r="1.3"/><circle class="b2" cx="21" cy="19" r="1.1"/></svg>',
    "Working it out":SV.replace("%K","pencil")+'<path class="pen" d="M6 21l11-11 4 4-11 11-5 1z"/><path class="ln" d="M5 28.5h22"/></svg>'
  };
  try{ AI_THINK_WORDS.length=0; WORDS.forEach(w=>AI_THINK_WORDS.push(w)); }catch(e){}
  let tk=null,cur="",curStep=-1,curMsg=null;
  const since=new WeakMap();                      // pending message -> when it started waiting (survives close/reopen)
  function pendingMsg(){ try{ return aiCurrentChat().messages.find(m=>m.pending)||null; }catch(e){ return null; } }
  function pick(){ let w;do{w=WORDS[Math.floor(Math.random()*WORDS.length)];}while(w===cur&&WORDS.length>1); return w; }
  function tick(){
    const m=pendingMsg();
    const bub=document.querySelector(".ai-msg.bot.pending");
    if(!m||!bub){ stopMine(); return; }
    const el=Date.now()-(since.get(m)||Date.now()); if(el<1000)return;
    const step=Math.floor((el-1000)/2500);
    const lab=bub.querySelector(".ai-think-label");
    const fresh=step!==curStep;
    if(fresh){ curStep=step; cur=pick(); }
    if(lab&&(fresh||!bub.classList.contains("pb-show")||lab.textContent!==cur)){
      lab.textContent=cur; lab.classList.remove("swap"); if(fresh){void lab.offsetWidth; lab.classList.add("swap");}
      const lg=bub.querySelector(".ai-think-logo"); if(lg&&ART[cur])lg.innerHTML=ART[cur];
    }
    bub.classList.add("pb-show");
  }
  function stopMine(){ if(tk){clearInterval(tk);tk=null;} }
  const origStop=window.aiStopThink;
  window.aiStopThink=function(){ stopMine(); return origStop.apply(this,arguments); };
  window.aiStartThink=function(){
    origStop.call(window); stopMine();
    const m=pendingMsg(); if(m&&!since.has(m))since.set(m,Date.now());
    if(m!==curMsg){curMsg=m;curStep=-1;} tk=setInterval(tick,200); if(m&&curStep>=0){const b=document.querySelector(".ai-msg.bot.pending");if(b)b.classList.add("pb-resume");tick();}
  };
  window.aiSetThinkWord=function(){ const l=document.querySelector(".ai-msg.bot.pending .ai-think-label"); if(!l)return; cur=pick(); l.textContent=cur; const lg=document.querySelector(".ai-msg.bot.pending .ai-think-logo"); if(lg&&ART[cur])lg.innerHTML=ART[cur]; };

  /* ---- Stop works even while the provider is still thinking ----
     Each provider's send() is raced against the Stop button; the request itself is left alone. */
  const stopWaiters=new Set();
  const origGen=window.aiStopGen;
  window.aiStopGen=function(){ const r=origGen.apply(this,arguments); stopWaiters.forEach(f=>f()); stopWaiters.clear(); return r; };
  window.pbAiWrapProviders=function(){
    Object.keys(AI_PROVIDERS).forEach(k=>{
      const p=AI_PROVIDERS[k],orig=p&&p.send; if(typeof orig!=="function"||orig.__pb)return;
      p.send=function(){
        const real=orig.apply(this,arguments);
        return new Promise((resolve,reject)=>{
          const f=()=>resolve("");
          stopWaiters.add(f);
          Promise.resolve(real).then(v=>{stopWaiters.delete(f);resolve(v);},er=>{stopWaiters.delete(f);const m=String((er&&er.message)||er||"");reject(/overload|too many|rate.?limit|capacity|\b(429|503|529)\b/i.test(m)?new Error("[busy] Lots of people are using the AI right now. Please try again in a minute."):er);});
        });
      };
      p.send.__pb=true;
    });
  };
  try{ pbAiWrapProviders(); }catch(e){}

  /* ---- smooth typing ---- */
  const reduce=()=>{ try{return matchMedia("(prefers-reduced-motion: reduce)").matches;}catch(e){return false;} };
  const textNodes=root=>{ const a=[],w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);let n;while((n=w.nextNode()))if(n.nodeValue.length)a.push(n);return a; };
  /* the last 9 characters get three opacity steps, so new text appears softly */
  function fadeTail(root){
    for(const k of [9,6,3]){
      const ns=textNodes(root);let rem=k;
      for(let i=ns.length-1;i>=0;i--){
        const L=ns[i].nodeValue.length;
        if(rem<L){ ns[i].splitText(L-rem); break; }
        rem-=L; if(rem===0)break;
      }
    }
    const ns=textNodes(root);let pos=0;
    for(let i=ns.length-1;i>=0&&pos<9;i--){
      const L=ns[i].nodeValue.length; pos+=L;
      const op=pos<=3?.3:pos<=6?.55:.8;
      const s=document.createElement("span");s.className="pb-fade";s.style.opacity=op;
      ns[i].parentNode.insertBefore(s,ns[i]);s.appendChild(ns[i]);
    }
  }
  const pause=c=>c==="\n"?140:/[.!?]/.test(c)?100:/[,;:]/.test(c)?55:0;
  const lastText=()=>{ const log=$1("aiChatLog"); const b=log&&log.querySelector(".ai-msg.bot:last-child"); return b&&b.querySelector(".ai-msg-text"); };
  window.aiTypeOut=function(full){
    const log=$1("aiChatLog");
    const first=lastText();
    if(!first)return;
    full=String(full||"");
    const finish=(raw,stopped)=>{
      const el=lastText();
      if(el){ const b=el.closest(".ai-msg"); if(b)b.classList.remove("typing","thinking-pause"); el.innerHTML=stopped?aiMdLive(raw+" …"):aiMd(full); }
      if(log)log.scrollTop=log.scrollHeight;
      return raw;
    };
    if(reduce()||!full.length)return Promise.resolve(finish(full,false));
    first.textContent="";
    try{ const bb=first.closest(".ai-msg"); if(bb)bb.classList.add("typing"); }catch(e){}
    const cps=Math.max(45,full.length/4);         // long replies speed up to finish in about 5 s
    const pscale=Math.min(1,45/cps);              // pauses shrink as the rate rises
    return new Promise(resolve=>{
      let pos=0,last=performance.now(),hold=0,shown=0,drawn=null,done=false;
      function frame(){
        if(done)return;
        const now=performance.now();
        if(aiStop){ done=true; resolve(finish(full.slice(0,shown),true)); return; }
        let dt=Math.min(250,now-last);last=now;
        if(hold>0){ const h=Math.min(hold,dt); hold-=h; dt-=h; }
        if(dt>0)pos=Math.min(full.length,pos+cps*dt/1000);
        let n=Math.floor(pos);
        for(let i=shown;i<n&&i<full.length-1;i++){   // short breath after punctuation
          const p=pause(full[i])*pscale;
          if(p>=25&&(full[i+1]===" "||full[i+1]==="\n"||full[i]==="\n")){ n=i+1; pos=n; hold=p; break; }
        }
        /* the bubble may have been re-drawn (panel closed and reopened): write into whichever one is current */
        const el=lastText();
        if(el&&(n!==shown||el!==drawn)){
          shown=n; drawn=el; const bb2=el.closest(".ai-msg"); if(bb2&&shown<full.length)bb2.classList.add("typing");
          el.innerHTML=aiMdLive(full.slice(0,shown));
          if(shown<full.length)fadeTail(el);
          if(log&&panel.classList.contains("show"))log.scrollTop=log.scrollHeight;
        } else if(!el){ shown=n; }
        if(shown>=full.length){ done=true; resolve(finish(full,false)); return; }
        schedule();
      }
      /* rAF for smoothness, a timer as backup in case the window is hidden and rAF is paused */
      function schedule(){ let fired=false; const go=()=>{ if(fired)return; fired=true; frame(); }; requestAnimationFrame(go); setTimeout(go,120); }
      schedule();
    });
  };
})();
