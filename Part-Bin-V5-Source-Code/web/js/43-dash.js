/* =====================================================================
   Parts Bin, Dashboard tab (Oct 2026 redesign)
   ---------------------------------------------------------------------
   One page that shows only what the data supports, no invented numbers:
     status line + stock donut (in stock / low / out), run-out forecast
     (only after 14 days of recorded use), needs attention, projects
     (checklist progress), incoming orders, drawer map, today, recent changes.
   Renders into the shared #grid with class "dash" (cleared by render()).

   Also keeps two small, additive logs in localStorage (new keys, nothing
   existing changes):
     pb_changes  last 50 changes as one-line summaries {ts, who, text}
     pb_usage    units used per part per day {itemId:{"YYYY-MM-DD":n}}, 120 days,
                 plus {_since:"YYYY-MM-DD"} = the day recording started.
   Both are written from the top Undo history (js/37-history.js), which
   already captures the exact before/after of every change.
   ===================================================================== */
const PBD_DAY=86400000;
function pbdLoad(k,d){try{const v=JSON.parse(localStorage.getItem(k)||"null");return v==null?d:v;}catch(_){return d;}}
function pbdSave(k,v){try{localStorage.setItem(k,JSON.stringify(v));}catch(_){}}
function pbdDayKey(t){return calKey(new Date(t));}

/* ---------- change log + usage, fed by the undo history ---------- */
function pbdSummaries(ch){
  const out=[],used={};
  const P=s=>{try{return s?JSON.parse(s):null;}catch(_){return null;}};
  const nm=o=>o?((o.partId?o.partId+" ":"")+(o.name||"")).trim():"";
  /* bookkeeping the app does by itself (a reminder marked as shown) is not a change you made */
  const AUTO=["notified"];
  const same=(x,y)=>{if(!x||!y)return false;const c1=Object.assign({},x),c2=Object.assign({},y);AUTO.forEach(f=>{delete c1[f];delete c2[f];});return JSON.stringify(c1)===JSON.stringify(c2);};
  for(const k in ch.c)for(const id in ch.c[k]){
    const r=ch.c[k][id],b=P(r.b),a=P(r.a);
    if(same(b,a))continue;
    if(k==="items"){
      if(!b&&a)out.push("New part "+nm(a));
      else if(b&&!a)out.push("Deleted "+nm(b));
      else if(b&&a){
        if(Number(b.qty)!==Number(a.qty)){out.push(nm(a)+": "+b.qty+" → "+a.qty);const d=Number(b.qty)-Number(a.qty);if(d>0)used[id]=(used[id]||0)+d;}
        else out.push(nm(a)+" edited");
      }
    }else if(k==="orders"){
      const o=a||b;
      if(!b)out.push("New order \""+(o.name||"")+"\"");else if(!a)out.push("Deleted order \""+(o.name||"")+"\"");
      else if(b.status!==a.status&&a.status==="arrived")out.push("Order \""+(a.name||"")+"\" arrived");
      else out.push("Order \""+(a.name||"")+"\" edited");
    }else if(k==="projects"){
      const o=a||b;
      if(!b)out.push("New project \""+(o.name||"")+"\"");else if(!a)out.push("Deleted project \""+(o.name||"")+"\"");
      else{const cb=b.checklist||[],ca=a.checklist||[];const t=ca.find((s,i)=>s&&s.done&&cb[i]&&!cb[i].done&&cb[i].text===s.text);
        out.push(t?"Ticked \""+t.text+"\" in "+(a.name||"project"):"Project \""+(a.name||"")+"\" edited");}
    }else if(k==="tasks"){
      const o=a||b;if(!b)out.push("New task \""+(o.text||"")+"\"");else if(!a)out.push("Deleted task \""+(o.text||"")+"\"");
      else out.push((a.done&&!b.done?"Ticked task \"":"Task \"")+(a.text||"")+"\""+(a.done&&!b.done?"":" edited"));
    }else if(k==="events"){const o=a||b;out.push((!b?"New event \"":!a?"Deleted event \"":"Event \"")+(o.title||"")+"\""+(b&&a?" edited":""));}
    else if(k==="compartments"){const o=a||b;out.push((!b?"New storage \"":!a?"Deleted storage \"":"Storage \"")+(o.name||"")+"\""+(b&&a?" edited":""));}
  }
  for(const k in ch.l)out.push(({materials:"Materials",locations:"Locations",compKinds:"Compartment kinds"}[k]||k)+" changed");
  return {out,used};
}
function pbdRecord(entry){
  try{
    const {out,used}=pbdSummaries(entry.ch);if(!out.length)return;
    const who=entry.claude&&entry.claude.length?"Claude":"You";
    const log=pbdLoad("pb_changes",[]);
    const text=out.slice(0,2).join(", ")+(out.length>2?" and "+(out.length-2)+" more":"");
    log.unshift({ts:entry.ts||Date.now(),who,text});log.length=Math.min(log.length,50);pbdSave("pb_changes",log);
    const u=pbdLoad("pb_usage",{});const day=pbdDayKey(entry.ts||Date.now());if(!u._since)u._since=day;
    for(const id in used){const m=u[id]=u[id]||{};m[day]=(m[day]||0)+used[id];}
    const cut=pbdDayKey(Date.now()-120*PBD_DAY);for(const id in u){if(id==="_since")continue;for(const d in u[id])if(d<cut)delete u[id][d];if(!Object.keys(u[id]).length)delete u[id];}
    pbdSave("pb_usage",u);
  }catch(_){}
}
/* Wrap the history commit: whatever new step it pushes is summarised. The undo code itself is untouched. */
(function(){
  if(typeof pbhCommit!=="function"||typeof pbhUndo==="undefined")return;
  const orig=pbhCommit;
  pbhCommit=function(){const last=pbhUndo[pbhUndo.length-1];orig.apply(this,arguments);const now=pbhUndo[pbhUndo.length-1];if(now&&now!==last)pbdRecord(now);};
  /* start the usage clock on first run so the 14-day wait is real */
  const u=pbdLoad("pb_usage",{});if(!u._since){u._since=pbdDayKey(Date.now());pbdSave("pb_usage",u);}
})();

/* ---------- forecast: only from recorded use, never guessed ---------- */
function pbdForecast(){
  const u=pbdLoad("pb_usage",{}),since=u._since;if(!since)return {ready:false,days:0};
  const days=Math.floor((Date.now()-new Date(since+"T00:00:00").getTime())/PBD_DAY);
  if(days<14)return {ready:false,days,since};
  const span=Math.min(days,28),cut=pbdDayKey(Date.now()-span*PBD_DAY),res=[];
  state.items.forEach(it=>{const m=u[it.id];if(!m||!(Number(it.qty)>0))return;let n=0;for(const d in m)if(d>=cut)n+=m[d];if(n<=0)return;
    const rate=n/span,left=Math.floor(Number(it.qty)/rate);if(left<=30)res.push({it,left});});
  res.sort((a,b)=>a.left-b.left);return {ready:true,days,since,list:res};
}

/* ---------- small helpers ---------- */
/* Each section shows a fixed number of rows so the page stays even however big the
   inventory is; "Show all" opens the rest in place (this session only). */
const pbdOpen=new Set();
const PBD_LIMIT={attn:8,orders:5,projects:5,today:5,coming:5};
function pbdLimit(k){const v=Number((state.settings.dashRows||{})[k]);return v>0?v:PBD_LIMIT[k];}
function pbdCut(key,list){return pbdOpen.has(key)?list:list.slice(0,pbdLimit(key));}
function pbdMore(key,total){if(total<=pbdLimit(key))return "";return `<button type="button" class="dash-more-btn" data-dash-more="${key}">${pbdOpen.has(key)?"Show fewer":"Show all "+total}</button>`;}
const pbdIsOut=it=>Number(it.qty)===0;
/* Which parts are on an order still on the way. Worked out once per draw (it was once per part,
   which got slow with a big inventory). */
let pbdOrdSet=null;
function pbdOnOrderBuild(){const s=new Set();(state.orders||[]).filter(o=>!o.archived&&o.status!=="arrived").forEach(o=>orderLines(o).forEach(l=>{try{const it=orderLineExisting(l);if(it)s.add(it.id);}catch(_){}}));pbdOrdSet=s;}
function pbdOnOrder(it){if(!pbdOrdSet)pbdOnOrderBuild();return pbdOrdSet.has(it.id);}
function pbdState(parts){if(!parts.length)return "empty";if(parts.some(pbdIsOut))return "out";if(parts.some(isLow))return "low";return "ok";}
function pbdWhen(ts){const d=new Date(ts),t=new Date();if(pbdDayKey(ts)===pbdDayKey(t.getTime()))return d.toTimeString().slice(0,5);
  if(pbdDayKey(ts)===pbdDayKey(t.getTime()-PBD_DAY))return "Yesterday";return d.toLocaleDateString(undefined,{day:"numeric",month:"short"});}

/* The ring is drawn as real arcs, one per colour (4 Dec 2026). The old dashed circles
   left a broken join at the top, where red ran into green. */
const PBD_R=34;
function pbdArc(a,b){
  if(b-a<=0.0005)return "";
  if(b-a>=0.9995)return "M44 "+(44-PBD_R)+"A"+PBD_R+" "+PBD_R+" 0 1 1 44 "+(44+PBD_R)+"A"+PBD_R+" "+PBD_R+" 0 1 1 44 "+(44-PBD_R);
  const pt=f=>{const r=f*2*Math.PI-Math.PI/2;return (44+PBD_R*Math.cos(r)).toFixed(3)+" "+(44+PBD_R*Math.sin(r)).toFixed(3);};
  return "M"+pt(a)+"A"+PBD_R+" "+PBD_R+" 0 "+(b-a>0.5?1:0)+" 1 "+pt(b);
}
function pbdDonut(ok,low,out){
  const tot=ok+low+out;if(!tot)return "";
  /* a colour with only a few parts still gets a slice big enough to see */
  const MIN=0.02,raw=[ok,low,out].map(n=>n?Math.max(MIN,n/tot):0),sum=raw[0]+raw[1]+raw[2];
  let at=0;
  const seg=(i,col)=>{if(!raw[i])return "";const a=at,b=at+raw[i]/sum;at=b;return `<path data-a="${a}" data-b="${b}" d="${pbdArc(a,b)}" fill="none" stroke="${col}" stroke-width="12"/>`;};
  const pct=ok===tot?100:ok===0?0:Math.min(99,Math.max(1,Math.round(ok/tot*100)));
  return `<svg class="dash-donut" viewBox="0 0 88 88" width="104" height="104" role="img" aria-label="${ok} in stock, ${low} low, ${out} out">`+
    `<circle r="${PBD_R}" cx="44" cy="44" fill="none" stroke="var(--bg3)" stroke-width="12"/>`+seg(0,"var(--green)")+seg(1,"var(--yellow)")+seg(2,"var(--redf)")+
    `<text class="pbd-pct" data-pct="${pct}" x="44" y="44" text-anchor="middle" font-family="IBM Plex Sans,sans-serif" font-size="17" font-weight="600" fill="var(--txt)">${pct}%</text>`+
    `<text x="44" y="57" text-anchor="middle" font-family="IBM Plex Sans,sans-serif" font-size="8" fill="var(--mut)">in stock</text></svg>`;
}
/* Each time the Dashboard is opened the ring fills clockwise and the number counts up.
   Redraws while you stay on the page do not replay it. */
const PBD_SPIN=900;
let pbdSpinAt=0,pbdSpinning=false;
function pbdDonutFrame(){
  const t=Math.min(1,(performance.now()-pbdSpinAt)/PBD_SPIN),e=1-Math.pow(1-t,3);
  document.querySelectorAll(".dash-donut").forEach(s=>{
    s.querySelectorAll("path[data-a]").forEach(p=>{const a=+p.dataset.a,b=+p.dataset.b;p.setAttribute("d",pbdArc(a,Math.max(a,Math.min(b,e))));});
    const n=s.querySelector(".pbd-pct");if(n)n.textContent=Math.round(+n.dataset.pct*e)+"%";
  });
  if(t>=1){pbdSpinning=false;return;}
  let went=false;const go=()=>{if(went)return;went=true;pbdDonutFrame();};
  requestAnimationFrame(go);setTimeout(go,60);
}
function pbdDonutPlay(){
  try{if(matchMedia("(prefers-reduced-motion: reduce)").matches)return;}catch(_){}
  pbdSpinAt=performance.now();
  if(!pbdSpinning){pbdSpinning=true;pbdDonutFrame();}
}
(function(){
  let was="";
  const look=()=>{const on=state.tab==="dash";if(on&&was!=="dash")pbdDonutPlay();else if(on&&pbdSpinning)pbdDonutFrame();was=state.tab;};
  /* every module has wrapped render() by the time this runs */
  setTimeout(()=>{const o=window.render;if(typeof o!=="function")return;window.render=function(){const r=o.apply(this,arguments);try{look();}catch(_){}return r;};look();},0);
})();

/* ---------- render (Nov 2026: one screen, nothing scrolls, each block shows as many 36px rows as fit) ---------- */
const pbd2L={};
function pbd2Label(d){const t=calToday();if(d===t)return "Today";const n=new Date();const tm=calKey(new Date(n.getFullYear(),n.getMonth(),n.getDate()+1));if(d===tm)return "Tomorrow";try{return new Date(d+"T00:00:00").toLocaleDateString(undefined,{weekday:"short",day:"numeric"});}catch(_){return d;}}
/* Upcoming = events and open tasks from today on (undated and overdue tasks count as today). Tasks stay data: they show here and in the calendar. */
function pbd2Upcoming(){
  const today=calToday(),now=new Date(),nowT=calPad(now.getHours())+":"+calPad(now.getMinutes()),end=calKey(new Date(now.getFullYear(),now.getMonth(),now.getDate()+60)),out=[];
  try{calEventsBetween(today,end,150).forEach(e=>{if(e.date===today&&e.time&&e.time<nowT)return;out.push({date:e.date,time:e.time||"",title:e.title||"Event",kind:"Event"});});}catch(_){}
  try{
    tasksArr().forEach(t=>{if(t.done||t.stopped||t.missed||taskDormant(t)||(t.date&&t.date<today))return;out.push({date:t.date||today,time:"",title:t.text||"Task",kind:"Task",steps:window.pbStepsCount?pbStepsCount(t):""});});
    /* weekly tasks are rules: show the next three weeks of them (never more than 150 rows) */
    const saved=new Set(tasksArr().filter(t=>t.seriesId).map(t=>t.seriesId+"|"+t.occ));
    seriesArr().forEach(s=>{for(let i=0;i<21&&out.length<400;i++){const k=calAddDays(today,i);if(seriesOccursOn(s,k)&&seriesCurOf(s)===k&&!saved.has(s.id+"|"+k))out.push({date:k,time:"",title:s.text||"Task",kind:"Task",steps:""});}});
  }catch(_){}
  return out.sort((a,b)=>(a.date+(a.time||"99")).localeCompare(b.date+(b.time||"99")));
}
function pbd2Short(s){if(!s)return "Not placed";const m=/^(.*?) · (#[^·]+?)(?: · section (\d+))?$/.exec(s);if(!m)return s;let n=m[1].replace(/^(Drawer|Cabinet|Unit)\s+/i,"");if(n.length>5)n=n.split(/\s+/).map(w=>w[0]).join("").toUpperCase();return n+" · "+m[2]+(m[3]?"."+m[3]:"");}
const pbd2Row={
  attn:it=>{const o=pbdIsOut(it),w=locOf(it)||it.loc||"";return `<tr class="d2row" data-dash-item="${esc(it.id)}" title="${esc(it.name)}"><td class="mono c-id">${esc(it.partId||"")}</td><td class="c-name"><span class="clip2">${esc(it.name)}</span>${pbdOnOrder(it)?` <span class="dash-tag">on order</span>`:""}</td><td class="num mono">${Number(it.qty)} / ${Number(it.low)||0}</td><td><span class="dash-st ${o?"out":"low"}">${ic("warn")}${o?"Out":"Low"}</span></td><td class="mut c-where" title="${esc(w)}">${esc(w)}</td><td class="r c-re">${it.link?`<a href="${esc(it.link)}" target="_blank" rel="noopener" class="dash-link dash-buy">Reorder</a>`:""}</td></tr>`;},
  today:u=>`<li class="d2row" data-dash-up="1"><span class="dash-time mono">${esc(pbd2Label(u.date))}</span><span class="dash-evic">${u.kind==="Event"?ic("cal"):ic("check")}</span><span class="d2t" title="${esc(u.title)}">${u.time?esc(calTime12(u.time))+" · ":""}${esc(u.title)}</span>${u.steps?`<span class="d2-steps" title="Checklist steps done">${u.steps}</span>`:""}<span class="dash-tag">${u.kind}</span></li>`,
  orders:x=>{const o=x.o,n=orderLines(o).length;return `<tr class="d2row" data-dash-order="${esc(o.id)}"><td class="c-name" title="${esc(o.name||"Order")}">${esc(o.name||"Order")}<div class="mut dash-small">${n} line${n===1?"":"s"}, ${orderUnits(o)} units</div></td><td>${x.late!=null&&x.late>0?`<span class="dash-st out">${ic("warn")}${x.late} day${x.late===1?"":"s"} overdue</span>`:`<span class="mut">${o.exp?esc(dueText(o.exp)):"no date"}</span>`}</td></tr>`;},
  projects:p=>{const c=p.checklist||[],d=c.filter(x=>x.done).length,nx=c.find(x=>!x.done),nt=nx?"Next: "+nx.text:(c.length?"All steps done":"No steps yet");return `<div class="dash-prow d2row" data-dash-proj="${esc(p.id)}" title="${esc(p.name||"Project")}"><b class="d2t">${esc(p.name||"Project")}</b><span class="mono mut">${d} / ${c.length}</span><span class="dash-bar"><i style="width:${c.length?Math.round(d/c.length*100):0}%"></i></span><span class="mut d2t" title="${esc(nt)}">${esc(nt)}</span></div>`;}
};
/* Run-out forecast for EVERY part that has recorded use (all types), soonest first. Needs 14 days of recorded use; says so when it does not have it yet. */
let pbd2Checked=0;
function pbd2Forecast(){
  const u=pbdLoad("pb_usage",{}),since=u._since;let body;
  const days=since?Math.floor((Date.now()-new Date(since+"T00:00:00").getTime())/PBD_DAY):0;
  if(!since||days<14){const left=Math.max(1,14-days);body=`<span class="mut">Needs ${left} more day${left===1?"":"s"} of use to estimate</span>`;}
  else{const span=Math.min(days,28),cut=pbdDayKey(Date.now()-span*PBD_DAY),res=[];
    (state.items||[]).forEach(it=>{const m=u[it.id];if(!m||!(Number(it.qty)>0))return;let n=0;for(const d in m)if(d>=cut)n+=m[d];if(n<=0)return;res.push({it,left:Math.max(1,Math.floor(Number(it.qty)/(n/span)))});});
    res.sort((a,b)=>a.left-b.left);
    body=res.length?`<span class="clip">${res.slice(0,3).map(r=>`<span title="${esc(r.it.name)}, about ${r.left} day${r.left===1?"":"s"} left">${esc(r.it.name)} <b>~${r.left} d</b></span>`).join(" · ")}</span>`:`<span class="mut">Nothing is being used up fast enough to run out</span>`;}
  const ck=pbd2Checked?(Date.now()-pbd2Checked<60000?"Checked just now":"Checked "+new Date(pbd2Checked).toTimeString().slice(0,5)):"";
  return `<div class="d2-run"><span class="mut lbl">Runs out first</span>${body}<button type="button" class="bh-a" data-d2recheck="1" title="Work it out again from the recorded use">Recheck</button>${ck?`<span class="mut ck">${ck}</span>`:""}</div>`;
}
function pbd2Changes(){
  const mine=pbdLoad("pb_changes",[]),oldest=mine.length?mine[mine.length-1].ts:Infinity;
  const cl=(state.settings.claudeLog||[]).filter(e=>e&&e.ts<oldest&&e.status==="applied"&&e.summary).map(e=>({ts:e.ts,who:"Claude",text:e.summary}));
  return mine.concat(cl).sort((a,b)=>b.ts-a.ts).slice(0,20);
}
function pbd2ChangesHtml(){const ch=pbd2Changes();return ch.length?`<ul class="dash-list">`+ch.map(c=>`<li><span class="dash-time mono">${esc(pbdWhen(c.ts))}</span><span class="dash-who">${esc(c.who)}</span><span title="${esc(c.text)}">${esc(c.text)}</span></li>`).join("")+`</ul>`:`<p class="mut">Changes you make from now on show up here.</p>`;}
function pbd2OpenChanges(){
  let o=$("#dashChgOv");
  if(!o){o=document.createElement("div");o.id="dashChgOv";o.className="overlay";o.innerHTML=`<div class="d2-chg" role="dialog" aria-label="Recent changes"><div class="bh"><h2>Recent changes</h2><span class="n">yours and Claude's</span><button type="button" class="bh-a" data-d2close="1">Close</button></div><div class="d2-chgbody"></div></div>`;document.body.appendChild(o);
    o.onclick=e=>{if(e.target===o||e.target.closest("[data-d2close]"))o.classList.remove("show");};
    document.addEventListener("keydown",e=>{if(e.key==="Escape"&&o.classList.contains("show"))o.classList.remove("show");});}
  o.querySelector(".d2-chgbody").innerHTML=pbd2ChangesHtml();o.classList.add("show");
}
function pbd2Go(k){
  const tab=t=>{state.tab=t;document.querySelectorAll(".navtab[data-tab]").forEach(x=>x.classList.toggle("active",x.dataset.tab===t));};
  if(k==="attn"){try{listFilter.stock="low";syncFilterUI();window.pbTmpLow=true;}catch(_){}tab("all");render();}
  else if(k==="projects"){tab("projects");render();}
  else if(k==="orders"){tab("orders");render();}
  else if(k==="comp"){tab("compartments");render();}
  else if(k==="today"){if(window.pbOpenCalendar)pbOpenCalendar();else openTasks("cal");}
}
function renderDash(){
  pbdOrdSet=null;
  $("#toolbar").style.display="none";
  const st=$("#stats");st.innerHTML="";st.style.display="none";
  const grid=$("#grid");grid.classList.add("dash");grid.classList.remove("dash2","narrow");grid.style.gridTemplateAreas="";grid.style.gridTemplateRows="";grid.style.gridTemplateColumns="";
  const items=state.items||[];
  const outL=items.filter(pbdIsOut),lowL=items.filter(i=>!pbdIsOut(i)&&isLow(i)),okN=items.length-outL.length-lowL.length;
  const pend=(state.orders||[]).filter(o=>!o.archived&&o.status!=="arrived");
  const units=items.reduce((s,i)=>s+Number(i.qty||0),0),value=items.reduce((s,i)=>s+Number(i.price||0)*Number(i.qty||0),0);
  const hide=!!state.settings.hideValue;
  if(!items.length){
    grid.innerHTML=`<section class="dash-sec dash-wide"><p class="dash-lede">No parts yet. Add your first part, or bring in a parts list, and this page fills in by itself.</p>
      <div class="dash-start"><button class="btn-primary" type="button" data-dash="add">${ic("add")}<span>Add a part</span></button><button class="btn-ghost" type="button" data-dash="bom">${ic("box")}<span>Import a parts list</span></button><button class="btn-ghost" type="button" data-dash="comp">${ic("grid")}<span>Draw your drawers</span></button></div></section>`;
    pbdWire(grid);if(typeof pbd2Fit==="function")pbd2Fit();return;
  }
  grid.classList.remove("dash");grid.classList.add("dash2");
  const hidden=pbdHidden(),show=k=>!hidden.includes(k);
  const need=outL.concat(lowL).sort((a,b)=>(pbdIsOut(b)-pbdIsOut(a))||String(a.partId||"").localeCompare(String(b.partId||"")));
  pbd2L.attn=need;pbd2L.today=pbd2Upcoming();
  const today=new Date();today.setHours(0,0,0,0);
  pbd2L.orders=pend.map(o=>{const exp=o.exp?new Date(o.exp+"T00:00:00"):null;return {o,late:exp?Math.round((today-exp)/PBD_DAY):null};}).sort((a,b)=>(b.late==null?-1e9:b.late)-(a.late==null?-1e9:a.late));
  pbd2L.projects=(state.projects||[]).filter(p=>!p.archived);
  /* status box: the donut, what is true today, the run-out forecast */
  const needN=outL.length+lowL.length,onOrd=need.filter(pbdOnOrder).length;
  let lede;
  if(!needN)lede=`Everything is stocked. None of your <b>${items.length} parts</b> are out or low.`;
  else lede=(outL.length?`<b>${outL.length} part${outL.length===1?" is":"s are"} out of stock</b>`:"Nothing is out of stock")+(lowL.length?` and <b>${lowL.length} ${lowL.length===1?"is":"are"} low</b>.`:".")+(pend.length?` ${pend.length} order${pend.length===1?" is":"s are"} on the way${onOrd?`, covering ${onOrd} of them`:""}.`:" Nothing is on order.");
  const head=`<section class="dash-sec dash-status d2b" data-sec="stock" style="grid-area:stock">${pbdDonut(okN,lowL.length,outL.length)}
    <div class="dash-legend"><span><i class="dl ok"></i>${okN} in stock</span><span><i class="dl low"></i>${lowL.length} low</span><span><i class="dl out"></i>${outL.length} out</span></div>
    <div class="dash-ledewrap"><p class="dash-lede">${lede}</p>${pbd2Forecast()}<p class="dash-meta">${items.length} part${items.length===1?"":"s"}${hide?"":`, ${units.toLocaleString()} units. Stock value <span class="mono">${esc(money(value))}</span>`}</p></div>${pbEyeBtn(hide)}</section>`;
  const box=(k,title,sub,inner)=>`<section class="dash-sec d2b" data-sec="${k}" style="grid-area:${k}"><h2>${title} <small>${sub}</small><button type="button" class="dash-link d2all" data-d2go="${k}"></button></h2>${inner}</section>`;
  const attn=box("attn","Needs attention","out first",`<div class="d2c" data-list="attn"><table class="dash-t"><thead><tr><th class="c-id">Part ID</th><th>Name</th><th class="num">Stock / min</th><th>Status</th><th class="c-where">Where</th><th class="c-re"></th></tr></thead><tbody></tbody></table></div>`);
  const up=box("today","Upcoming","events and tasks",`<ul class="dash-list d2c" data-list="today"></ul>`);
  const ord=box("orders","Incoming orders","overdue first",`<div class="d2c" data-list="orders"><table class="dash-t"><tbody></tbody></table></div>`);
  const proj=box("projects","Projects","next step",`<div class="d2c" data-list="projects"></div>`);
  const map=`<section class="dash-sec d2b mapblk" data-sec="map" style="grid-area:map"><h2>Drawer map <small>point at a drawer to see what is in it, click to open it</small><button type="button" class="dash-link d2all" data-d2go="comp">Compartments</button></h2><div class="map"></div></section>`;
  grid.innerHTML=head+(show("attn")?attn:"")+(show("today")?up:"")+(show("orders")?ord:"")+(show("projects")?proj:"")+(show("map")?map:"");
  pbdWire(grid);
  if(typeof pbd2Fit==="function")pbd2Fit();
}
/* "If something is too big, move it down" (14 Oct): a section whose content is wider than its
   column gets the full width on its own row instead of spilling into its neighbour. */
function pbdFit(grid){
  requestAnimationFrame(()=>{let changed=false;
    grid.querySelectorAll(".dash-sec").forEach(sec=>{if(sec.classList.contains("dash-full"))return;
      const inner=[...sec.querySelectorAll("table,.dash-cabs,.dash-prow,.dash-list")].some(el=>el.scrollWidth>sec.clientWidth+2);
      if(sec.scrollWidth>sec.clientWidth+2||inner){sec.classList.add("dash-full");changed=true;}});
    if(changed)grid.classList.add("dash-refit");});
}
const PBD_KEYS=["status","attn","orders","today","coming","projects","changes","map"];
const PBD_NAMES={attn:"Needs attention",orders:"Incoming orders",today:"Upcoming",coming:"Coming up",projects:"Projects",changes:"Changes link",map:"Drawer map"};
/* Sections the user has hidden (state.settings.dashHidden), e.g. before recording the screen. Hidden only on screen, nothing is deleted. */
function pbdHidden(){return Array.isArray(state.settings.dashHidden)?state.settings.dashHidden.filter(k=>PBD_KEYS.includes(k)&&k!=="status"):[];}
function pbdOrder(){const o=Array.isArray(state.settings.dashOrder)?state.settings.dashOrder.filter(k=>PBD_KEYS.includes(k)):[];PBD_KEYS.forEach(k=>{if(!o.includes(k))o.push(k);});return o;}
function pbdSetOrder(o){state.settings.dashOrder=o;persist();render();}
/* Move sections by pressing the grip (or the heading), moving, and letting go over another section.
   Pointer events, not HTML5 drag-and-drop: that one is unreliable in WebView2 and never starts
   from a button. A blue line shows where it will land. Arrow keys on a focused grip move it too. */
function pbdDrag(grid){
  grid.querySelectorAll(".dash-sec[data-sec]").forEach(sec=>{
    const key=sec.dataset.sec,g=sec.querySelector(".dash-grip"),h=sec.querySelector("h2");
    const start=e=>{
      if(e.button!==0||e.target.closest("a,button,input"))return;
      const x0=e.clientX,y0=e.clientY;let on=false,target=null,after=false;
      const mark=()=>{grid.querySelectorAll(".drop-before,.drop-after").forEach(x=>x.classList.remove("drop-before","drop-after"));if(target)target.classList.add(after?"drop-after":"drop-before");};
      const move=ev=>{
        if(!on){if(Math.abs(ev.clientX-x0)+Math.abs(ev.clientY-y0)<6)return;on=true;sec.classList.add("dragging");document.body.classList.add("dash-moving");}
        const el=document.elementFromPoint(ev.clientX,ev.clientY),t=el&&el.closest(".dash-sec[data-sec]");
        if(t&&t!==sec){const r=t.getBoundingClientRect();target=t;after=(ev.clientY-r.top)>r.height/2;}else target=null;
        mark();ev.preventDefault();
      };
      const up=()=>{
        document.removeEventListener("pointermove",move);document.removeEventListener("pointerup",up);
        sec.classList.remove("dragging");document.body.classList.remove("dash-moving");
        if(on&&target){const o=pbdOrder().filter(k=>k!==key);const i=o.indexOf(target.dataset.sec);o.splice(after?i+1:i,0,key);target=null;mark();pbdSetOrder(o);}
        else{target=null;mark();}
      };
      document.addEventListener("pointermove",move);document.addEventListener("pointerup",up);
    };
    if(g)g.addEventListener("pointerdown",start);
    if(h){h.classList.add("dash-draghead");h.addEventListener("pointerdown",start);}
    if(g)g.onkeydown=e=>{if(e.key!=="ArrowUp"&&e.key!=="ArrowDown")return;e.preventDefault();const o=pbdOrder(),hid=pbdHidden(),vis=o.filter(x=>!hid.includes(x)),vi=vis.indexOf(key),nb=vis[vi+(e.key==="ArrowUp"?-1:1)];
      if(!nb)return;o.splice(o.indexOf(key),1);const ni=o.indexOf(nb);o.splice(e.key==="ArrowUp"?ni:ni+1,0,key);pbdSetOrder(o);setTimeout(()=>{const n=document.querySelector('.dash-sec[data-sec="'+key+'"] .dash-grip');if(n)n.focus();},30);};
  });
}
function pbdWire(grid){
  grid.onclick=e=>{const g=s=>e.target.closest(s);let b;
    if(g("a"))return;
    if(g("[data-d2recheck]")){pbd2Checked=Date.now();render();}
    else if(b=g("[data-d2go]"))pbd2Go(b.dataset.d2go);
    else if(b=g("[data-dash-cell]")){const [cid,i]=b.dataset.dashCell.split("|");openCell(cid,+i);}
    else if(g("[data-dash-up]"))pbd2Go("today");
    else if(b=g("[data-dash-item]"))openModal(b.dataset.dashItem);
    else if(b=g("[data-dash-proj]"))openProject(b.dataset.dashProj);
    else if(b=g("[data-dash-order]"))openOrder(b.dataset.dashOrder);
    else if(b=g("[data-dash-show]")){state.settings.dashHidden=pbdHidden().filter(k=>k!==b.dataset.dashShow);persist();render();}
    else if(b=g("[data-dash]")){const a=b.dataset.dash;if(a==="add")openModal(null);else if(a==="tasks")openTasks();else if(a==="bom")openBom();else if(a==="comp")pbd2Go("comp");}
  };
}
/* hover box for a drawer: what is in each section */
/* "Drawer 6x3" already says its size, so the map title does not repeat it. */
function pbdHasSize(c){return new RegExp("(^|\\D)"+c.rows+"\\s*[x×]\\s*"+c.cols+"(\\D|$)","i").test(String(c.name||""));}
function pbdTip(btn,cid,idx){
  let t=$("#dashTip");if(!t){t=document.createElement("div");t.id="dashTip";t.className="dash-tip";document.body.appendChild(t);}
  if(!btn){t.style.display="none";return;}
  const c=state.compartments.find(x=>x.id===cid);if(!c)return;
  const ps=cellParts((c.cells||[])[idx]);
  t.innerHTML=`<b>${esc(compartmentOf(ps[0]&&ps[0].itemId)||c.name+" · #"+(idx+1))}</b>`+(ps.length?ps.map(p=>{const it=state.items.find(x=>x.id===p.itemId);if(!it)return "";
    return `<div class="r"><span>${(c.sections||1)>1?"Section "+(p.section||1)+": ":""}${esc(it.name)}</span><span class="mono">${Number(it.qty)}</span></div>`;}).join(""):`<div class="mut">Empty</div>`)+`<div class="mut dash-small">Click to open the drawer</div>`;
  t.style.display="block";const r=btn.getBoundingClientRect(),w=t.offsetWidth,h=t.offsetHeight;
  let x=r.right+10,y=r.top-6;if(x+w>innerWidth-8)x=r.left-w-10;if(y+h>innerHeight-8)y=innerHeight-h-8;t.style.left=Math.max(8,x)+"px";t.style.top=Math.max(8,y)+"px";
}
/* If the app started on the Dashboard before this file loaded, draw it now. */
if(state.tab==="dash")try{render();}catch(_){}

/* ---------- Settings > Dashboard: show/hide, width, rows and size of each section (17 Oct 2026) ----------
   Stored in settings.dashHidden (list), dashWidth {key:"half"|"full"}, dashSize {key:"small"|"large"}, dashRows {key:n}, dashScale "small"|"large".
   Changes apply at once, like Density. Nothing here deletes data; it only changes what the Dashboard shows. */
function pbdSizeAttr(k){const v=(state.settings.dashSize||{})[k];return v==="small"||v==="large"?` data-ssize="${v}"`:"";}
function pbdWidthClass(k){const w=(state.settings.dashWidth||{})[k];return w==="full"?"dash-full ":w==="half"?"dash-half ":"";}
const PBD_LISTKEYS=["attn","orders","projects","today","coming"];   /* sections with a "Rows shown" choice */
const PBD_DESC={attn:"Parts that are low or out",orders:"Orders still on the way",today:"Events and tasks from today on",coming:"Events in the next two weeks",projects:"Checklist progress",changes:"Yours and Claude's latest changes",map:"Your drawers, drawn to size"};
function renderDashSettings(){
  const el=$("#dashSetBody");if(!el)return;
  const hid=pbdHidden(),st=state.settings;
  const rows=["attn","today","orders","projects","map"].map(k=>{const on=!hid.includes(k);
    return `<div class="dset-row${on?"":" off"}"><div class="dset-name"><b>${esc(PBD_NAMES[k])}</b><span>${esc(PBD_DESC[k]||"")}</span></div><label class="ckrow dset-show" title="${on?"Shown on the Dashboard (switch off to hide)":"Hidden (switch on to show)"}"><input type="checkbox" data-dset-show="${k}"${on?" checked":""} aria-label="Show ${esc(PBD_NAMES[k])}"></label></div>`;}).join("");
  el.innerHTML=`<div class="dset-row dset-head" aria-hidden="true"><span>Block</span><span>Show</span></div>`+rows+
    `<div class="dset-foot"><button type="button" class="btn-ghost" id="dsetReset">Reset the Dashboard</button><span class="hint" style="margin:0">Shows every block again. The Dashboard always fits one screen.</span></div>`;
  const redraw=()=>{persist();renderDashSettings();if(state.tab==="dash")render();};
  el.querySelectorAll("[data-dset-show]").forEach(c=>c.onchange=()=>{const k=c.dataset.dsetShow,h=pbdHidden().filter(x=>x!==k);if(!c.checked)h.push(k);st.dashHidden=h;redraw();});
  $("#dsetReset").onclick=()=>{st.dashHidden=[];redraw();toast("Dashboard reset");};
}
(function(){const o=setShowPane;setShowPane=function(k){o.apply(this,arguments);if(k==="dashboard")renderDashSettings();};})();
