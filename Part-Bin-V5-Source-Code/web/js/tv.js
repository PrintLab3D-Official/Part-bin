/* =====================================================================
   Parts Bin TV (V5), the second window for a TV or big monitor.
   Reads the same saved data as the app (same local storage), redraws when
   the app saves (storage event, plus a 20 s safety check), and pages through
   every part. Big text only. Never static, to protect TVs from burn-in:
   pages change every few seconds with a fade, and the whole screen breathes
   very slowly around its centre, so it is never lopsided (4 Dec 2026: the
   sideways drift and the header/footer swapping sides are gone). A refresh
   only touches what changed, and a page is shown only once its photos are
   decoded, so nothing pops in. Part photos (stored in the app, never loaded
   from the web) sit beside the name; Settings can switch them off. No
   network. Esc (or double-click) closes it.
   ===================================================================== */
(function(){
  "use strict";
  const $=s=>document.querySelector(s);
  const esc=s=>String(s==null?"":s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
  const load=(k,d)=>{try{const v=JSON.parse(localStorage.getItem(k)||"null");return v==null?d:v;}catch(e){return d;}};
  let data=null,page=0,pages=[],timer=null;
  /* 5.0.1: the app keeps photos in IndexedDB "pb_photos" and saves "@@pbphoto:<key>@@" in their place
     (js/42-photos.js). Look them up once each; redraw when new ones have loaded. */
  const tvPh=new Map(),tvAsk=new Set();let tvPhT=null,tvPhBusy=0,tvPhWait=[];
  function tvPhoto(k){if(tvPh.has(k))return tvPh.get(k);tvAsk.add(k);if(!tvPhT)tvPhT=setTimeout(tvPhLoad,0);return "";}
  function tvPhLoad(){tvPhT=null;const ks=[...tvAsk];tvAsk.clear();if(!ks.length||!window.indexedDB)return;tvPhBusy++;
    const done=()=>{if(--tvPhBusy>0)return;const w=tvPhWait;tvPhWait=[];w.forEach(f=>f());refresh();};
    const r=indexedDB.open("pb_photos",1);r.onupgradeneeded=()=>r.result.createObjectStore("p");r.onerror=()=>{ks.forEach(k=>tvPh.set(k,""));done();};
    r.onsuccess=()=>{const db=r.result,t=db.transaction("p"),st=t.objectStore("p");ks.forEach(k=>{const g=st.get(k);g.onsuccess=()=>tvPh.set(k,typeof g.result==="string"?g.result:"");});t.oncomplete=()=>{db.close();done();};t.onerror=t.onabort=()=>{db.close();done();};};}
  /* Resolves once the photos asked for so far have been read (or after 4 s). */
  function photosReady(){return new Promise(res=>{if(!tvAsk.size&&!tvPhBusy)return res();tvPhWait.push(res);setTimeout(res,4000);});}
  function read(){
    const items=load("pb_items",[]),comps=load("pb_compartments",[]),settings=load("pb_settings",{});
    const tv=Object.assign({show:"all",secs:15,photos:"on"},settings.tv||{});
    document.documentElement.dataset.look=["light","black"].includes(tv.look)?tv.look:"dark";   /* 5.0.1: TV-only look */
    const photo=i=>{let s=String(i.img||"");const r=/^@@pbphoto:([0-9a-z-]+)@@$/.exec(s);if(r)s=tvPhoto(r[1]);return tv.photos!=="off"&&/^(data:image\/|blob:)/i.test(s)?s:"";};
    const custom={};(settings.customTabs||[]).forEach(t=>{if(t&&t.key)custom[t.key]=t.one||t.label;});
    const typeName=t=>({components:"component",filament:"filament",pcbs:"PCB",screws:"screw"})[t]||custom[t]||t||"part";
    /* V5.1: a cell can hold several parts (cell.parts, one per section); older data only has cell.itemId. */
    const partsOf=cell=>!cell?[]:Array.isArray(cell.parts)?cell.parts:(cell.itemId?[{itemId:cell.itemId,section:1}]:[]);
    const cellOf={};comps.forEach(c=>{const n=Math.min(6,parseInt(c.sections,10)||1);(c.cells||[]).forEach((cell,i)=>partsOf(cell).forEach(p=>{if(p&&p.itemId)cellOf[p.itemId]=c.name+" · "+(cell.label||("#"+(i+1)))+(n>1?" · section "+(p.section||1):"");}));});
    const compName={};comps.forEach(c=>compName[c.id]=c.name);
    const where=i=>cellOf[i.id]||(i.comp&&compName[i.comp])||i.loc||"";
    const stock=i=>Number(i.qty)===0?"out":(Number(i.low)>0&&Number(i.qty)<=Number(i.low)?"low":"in");
    let list=items.map(i=>({id:i.id,partId:i.partId||"",name:i.name||"",qty:Number(i.qty)||0,low:Number(i.low)||0,st:stock(i),where:where(i),type:typeName(i.type),comp:i.comp,img:photo(i),raw:i}));
    let what="All parts";
    if(tv.show==="low"){list=list.filter(p=>p.st!=="in");what="Low and out of stock";}
    else if(String(tv.show).startsWith("comp:")){const id=tv.show.slice(5);const c=comps.find(x=>x.id===id);const inIt=new Set();(c&&c.cells||[]).forEach(x=>partsOf(x).forEach(p=>p&&p.itemId&&inIt.add(p.itemId)));list=list.filter(p=>p.comp===id||inIt.has(p.id));what=c?c.name:"Compartment";}
    else if(String(tv.show).startsWith("type:")){const t=tv.show.slice(5);list=list.filter(p=>p.raw.type===t);what=typeName(t);}
    const order={out:0,low:1,in:2};
    list.sort((a,b)=>tv.show==="low"?(order[a.st]-order[b.st]||a.name.localeCompare(b.name)):(a.type.localeCompare(b.type)||a.name.localeCompare(b.name)));
    return {photos:tv.photos!=="off"&&list.some(p=>/^(@@pbphoto:|data:image\/|blob:)/.test(String(p.raw.img||""))),list,what,secs:Math.max(5,Math.min(120,Number(tv.secs)||15)),totals:{parts:items.length,low:items.filter(i=>stock(i)==="low").length,out:items.filter(i=>stock(i)==="out").length,units:items.reduce((s,i)=>s+(Number(i.qty)||0),0)}};
  }
  /* As many big tiles as fit the screen. */
  function layout(){
    const w=window.innerWidth,h=window.innerHeight;
    const cols=Math.max(2,Math.floor(w/430)),rows=Math.max(2,Math.floor((h*0.78)/(h/(data&&data.photos?4.2:5.2))));   /* photos on: taller tiles so the pictures are big */
    $("#grid").style.setProperty("--cols",cols);$("#grid").style.setProperty("--rows",rows);
    return cols*rows;
  }
  function build(){
    data=read();const per=layout();pages=[];
    for(let i=0;i<data.list.length;i+=per)pages.push(data.list.slice(i,i+per));
    if(!pages.length)pages=[[]];
    if(page>=pages.length)page=0;
  }
  /* One tile. The photo box is there on every tile when photos are on, so all tiles match. */
  function tileHtml(x){
    const pic=!data.photos?"":x.img?'<div class="pic"><img src="'+esc(x.img)+'" alt=""></div>':'<div class="pic none"><span>No photo</span></div>';
    return '<div class="tile '+x.st+'" data-id="'+esc(x.id)+'"><div class="top"><span>'+esc(x.partId)+'</span><span class="ty">'+esc(x.type)+'</span></div><div class="mid"><div class="nm">'+esc(x.name)+'</div>'+pic+'</div><div class="bot"><span class="qty">'+x.qty+'</span><span class="side"><span class="st">'+(x.st==="out"?"Out of stock":x.st==="low"?"Low · alert at "+x.low:"In stock")+'</span><span class="loc">'+(x.where?esc(x.where):"&nbsp;")+'</span></span></div></div>';
  }
  function node(html){const t=document.createElement("template");t.innerHTML=html;const n=t.content.firstChild;n.pbHtml=html;return n;}
  /* Only tiles that really changed are replaced, and a photo that is the same keeps its element. */
  function draw(){
    const g=$("#grid"),p=pages[page]||[];
    if(!p.length){if(!g.querySelector(".empty"))g.innerHTML='<div class="empty">Nothing to show here yet.</div>';}
    else{
      const old=new Map([...g.querySelectorAll(".tile")].map(n=>[n.dataset.id,n]));
      const next=p.map(x=>{const html=tileHtml(x),o=old.get(String(x.id));if(o&&o.pbHtml===html)return o;const n=node(html);
        const a=o&&o.querySelector(".pic img"),b=n.querySelector(".pic img");if(a&&b&&a.getAttribute("src")===b.getAttribute("src"))b.replaceWith(a);return n;});
      next.forEach((n,i)=>{if(g.children[i]!==n)g.insertBefore(n,g.children[i]||null);});
      while(g.children.length>next.length)g.lastElementChild.remove();
    }
    fitNames();
    const what=data.what+(pages.length>1?"  ·  page "+(page+1)+" of "+pages.length:"");
    if($("#what").textContent!==what)$("#what").textContent=what;
    const t=data.totals,foot='<span><b>'+t.parts+'</b> parts</span><span><b>'+t.units+'</b> units</span><span><b>'+t.low+'</b> low</span><span><b>'+t.out+'</b> out</span><span class="dots">'+(pages.length>1?pages.map((_,i)=>'<i class="'+(i===page?"on":"")+'"></i>').join(""):"")+'</span>';
    if($("#foot").pbHtml!==foot){$("#foot").innerHTML=foot;$("#foot").pbHtml=foot;}
  }
  function refresh(){if(turning)return;build();draw();}
  /* Shrink a long name until all of it fits (never below a readable size). */
  function fitNames(){
    const min=Math.max(14,window.innerWidth*0.0095);
    document.querySelectorAll("#grid .nm").forEach(el=>{
      el.style.fontSize="";el.style.display="";el.style.webkitLineClamp="";
      let fs=parseFloat(getComputedStyle(el).fontSize);
      while(el.scrollHeight>el.clientHeight+1&&fs>min){fs-=1;el.style.fontSize=fs+"px";}
      /* Still too long at the smallest size: end on a clean "…" instead of a half-cut line. */
      if(el.scrollHeight>el.clientHeight+1){const lines=Math.max(1,Math.floor(el.clientHeight/(fs*1.18)));el.style.display="-webkit-box";el.style.webkitBoxOrient="vertical";el.style.webkitLineClamp=String(lines);}
    });
    const all=[...document.querySelectorAll("#grid .nm")];if(all.length<2)return;
    const small=Math.min(...all.map(el=>parseFloat(getComputedStyle(el).fontSize)));
    all.forEach(el=>{el.style.fontSize=small+"px";if(el.style.display==="-webkit-box")el.style.webkitLineClamp=String(Math.max(1,Math.floor(el.clientHeight/(small*1.18))));});
  }
  /* The greeting: time of day and your name, taking turns with livelier lines. */
  function greeting(){
    const s=load("pb_settings",{}),h=new Date().getHours(),nm=s.name?", "+s.name:"";
    const tod=h<5?"Burning the midnight oil":h<12?"Good morning":h<18?"Good afternoon":"Good evening";
    const lines=[tod+nm,"Here's what's on the shelves","Stocked and ready to build","Parts on deck","Your workshop, live","Everything in its drawer"];
    return lines[Math.floor(pageTurns/2)%lines.length];
  }
  let pageTurns=0;
  function hello(){const el=$("#hello"),t=greeting();if(el.textContent===t)return;if(!el.textContent){el.textContent=t;return;}el.classList.add("fade");setTimeout(()=>{el.textContent=t;el.classList.remove("fade");},900);}
  let turning=false;
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  const decoded=()=>Promise.race([Promise.all([...document.querySelectorAll("#grid img")].map(i=>i.decode?i.decode().catch(()=>{}):null)),wait(1500)]);
  async function next(){
    pageTurns++;hello();
    if(pages.length<2){refresh();return;}                 /* one page: nothing to turn, so nothing fades */
    const g=$("#grid");turning=true;g.classList.add("fade");
    await wait(700);
    page=(page+1)%pages.length;build();draw();
    await photosReady();build();draw();await decoded();fitNames();
    g.classList.remove("fade");turning=false;
  }
  function restart(){clearInterval(timer);build();draw();timer=setInterval(next,data.secs*1000);}
  async function start(){
    const g=$("#grid");g.classList.add("fade");
    build();await photosReady();build();draw();await decoded();fitNames();
    g.classList.remove("fade");timer=setInterval(next,data.secs*1000);
  }
  function clock(){const d=new Date();$("#clock").textContent=d.toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"});}
  /* Live: the app saving (storage event) or a safety re-read every 20 s. */
  let soon=null;
  window.addEventListener("storage",e=>{if(e.key&&!/^pb_(items|compartments|settings)$/.test(e.key))return;clearTimeout(soon);soon=setTimeout(()=>{if(turning)return;const was=data&&data.secs;build();draw();if(data.secs!==was)restart();},300);});
  setInterval(refresh,20000);
  window.addEventListener("resize",refresh);
  window.addEventListener("contextmenu",e=>e.preventDefault());
  if(document.fonts&&document.fonts.ready)document.fonts.ready.then(fitNames);
  function closeMe(){try{const w=window.__TAURI__&&window.__TAURI__.window&&window.__TAURI__.window.getCurrentWindow&&window.__TAURI__.window.getCurrentWindow();if(w){w.close();return;}}catch(e){}window.close();}
  async function toggleFull(){try{const w=window.__TAURI__.window.getCurrentWindow();await w.setFullscreen(!(await w.isFullscreen()));}catch(e){try{document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen();}catch(_){}}}
  /* N: hop to the next screen (left to right, wrapping round), staying full screen. */
  async function nextScreen(){
    try{
      const W=window.__TAURI__.window,w=W.getCurrentWindow();
      const mons=(await W.availableMonitors()).sort((a,b)=>a.position.x-b.position.x||a.position.y-b.position.y);
      if(mons.length<2)return;
      const cur=await W.currentMonitor();let i=mons.findIndex(m=>cur&&m.name===cur.name);const nx=mons[(i+1)%mons.length];
      const full=await w.isFullscreen();if(full)await w.setFullscreen(false);
      await w.setPosition(new window.__TAURI__.dpi.PhysicalPosition(nx.position.x+60,nx.position.y+60));
      if(full)setTimeout(()=>w.setFullscreen(true),150);
    }catch(e){}
  }
  /* Opened for a particular screen (?screen=<name>): move there, then full screen. */
  async function goToScreen(name){
    try{
      const W=window.__TAURI__.window,w=W.getCurrentWindow();
      const m=(await W.availableMonitors()).find(x=>x.name===name);
      if(m)await w.setPosition(new window.__TAURI__.dpi.PhysicalPosition(m.position.x+60,m.position.y+60));
      setTimeout(()=>w.setFullscreen(true),150);
    }catch(e){}
  }
  try{const sc=new URLSearchParams(location.search).get("screen");if(sc&&window.__TAURI__)goToScreen(sc);}catch(e){}
  window.addEventListener("keydown",e=>{if(e.key==="n"||e.key==="N"){nextScreen();return;}if(e.key==="Escape")closeMe();else if(e.key==="f"||e.key==="F"||e.key==="F11"){e.preventDefault();toggleFull();}});
  window.addEventListener("dblclick",closeMe);
  clock();setInterval(clock,15000);hello();
  start();
})();
