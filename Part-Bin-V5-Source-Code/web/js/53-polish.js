/* =====================================================================
   Parts Bin, polish round (4 Dec 2026): Compact leaves Compartments alone,
   our own right-click menu, drag-to-copy that doesn't open things, and
   tidier assistant replies. Nothing here changes saved data by itself.
   ===================================================================== */

/* ---------- Compact density does not apply on the Compartments page ----------
   Every Compact rule (outside the sidebar) gets ":not(.on-comp)", and every
   "not Compact" rule also matches .on-comp, so that page always looks the same. */
(function(){
  const C='body[data-density="compact"]',N='body:not([data-density="compact"])';
  const fix=rules=>{for(const r of rules){
    if(r.cssRules&&r.cssRules.length&&!r.selectorText){fix(r.cssRules);continue;}
    const s=r.selectorText;if(!s||s.indexOf("data-density")<0)continue;
    const out=s.split(",").map(p=>{if(/sidebar|navtab|navgroup|navgrp/.test(p))return p;
      if(p.indexOf(N)>=0)return p.split(N).join('body:is(:not([data-density="compact"]),.on-comp)');
      return p.split(C).join(C+":not(.on-comp)");}).join(",");
    try{r.selectorText=out;}catch(_){}
  }};
  for(const sh of document.styleSheets){try{fix(sh.cssRules);}catch(_){}}
  const mark=()=>document.body.classList.toggle("on-comp",state.tab==="compartments");
  const orig=render;render=function(){mark();return orig.apply(this,arguments);};
  mark();
})();

/* ---------- selecting text on a row or card must not also open it ---------- */
(function(){
  let down=null;
  document.addEventListener("mousedown",e=>{down=[e.clientX,e.clientY];},true);
  document.addEventListener("click",e=>{
    if(!down||Math.hypot(e.clientX-down[0],e.clientY-down[1])<5)return;
    const sel=String(window.getSelection()||"").trim();if(!sel)return;
    if(e.target.closest&&e.target.closest("button,a,input,textarea,select"))return;
    e.stopPropagation();e.preventDefault();
  },true);
})();

/* ---------- right-click menu ----------
   The browser's own menu (Back, Refresh, Save as, Print) never shows. Text boxes
   keep the system's cut / copy / paste menu; everything else gets ours, or none. */
let pbMenuEl=null;
function pbMenuClose(){if(pbMenuEl){pbMenuEl.remove();pbMenuEl=null;}}
function pbMenuCopy(v,what){try{navigator.clipboard.writeText(v).then(()=>toast("Copied "+(what||v)),()=>toast("Couldn't copy"));}catch(_){toast("Couldn't copy");}}
function pbMenuShow(x,y,title,rows){
  pbMenuClose();
  const m=document.createElement("div");m.className="pb-menu";m.setAttribute("role","menu");
  if(title){const h=document.createElement("div");h.className="pb-menu-h";h.textContent=title;m.appendChild(h);}
  rows.forEach(r=>{
    if(!r)return;
    if(r==="-"){m.appendChild(document.createElement("hr"));return;}
    if(r.qty){
      const it=r.qty,w=document.createElement("div");w.className="pb-menu-qty";
      w.innerHTML='<span>Quantity</span><button type="button" data-q="-1" aria-label="Remove one">−</button><input type="number" min="0" step="1" aria-label="Quantity"><button type="button" data-q="1" aria-label="Add one">+</button>';
      const inp=w.querySelector("input");inp.value=it.qty;
      const set=v=>{v=Math.max(0,Number(v));if(!isFinite(v)||v===Number(it.qty))return;it.qty=v;persist();render();inp.value=it.qty;};
      w.querySelectorAll("[data-q]").forEach(b=>b.onclick=()=>set(Number(it.qty)+Number(b.dataset.q)));
      inp.onchange=()=>set(inp.value===""?it.qty:inp.value);
      inp.onkeydown=e=>{if(e.key==="Enter"){e.preventDefault();set(inp.value===""?it.qty:inp.value);pbMenuClose();}};
      m.appendChild(w);return;
    }
    const b=document.createElement("button");b.type="button";b.setAttribute("role","menuitem");if(r.danger)b.className="danger";
    b.innerHTML=(r.icon?ic(r.icon):"")||"<i></i>";const s=document.createElement("span");s.textContent=r.label;b.appendChild(s);
    b.onclick=()=>{pbMenuClose();r.run();};m.appendChild(b);
  });
  document.body.appendChild(m);pbMenuEl=m;
  const w=m.offsetWidth,h=m.offsetHeight;
  m.style.left=Math.max(8,Math.min(x,innerWidth-w-8))+"px";
  m.style.top=Math.max(8,y+h>innerHeight-8?y-h:y)+"px";
  const f=m.querySelector("button[role=menuitem]");if(f)f.focus({preventScroll:true});
}
function pbItemRows(it){
  const oid=it.lcsc||"";
  return [
    {label:"Edit",icon:"edit",run:()=>openModal(it.id)},
    {qty:it},
    {label:"Move to…",icon:"grid",run:()=>openPlaceMove(it.id)},
    typeof pbFindPart==="function"&&{label:"Find component",icon:"locate",run:()=>pbFindPart(it.id)},
    {label:"Print label",icon:"tag",run:()=>openLabel(it.id)},
    it.link&&{label:"Open buy link",icon:"cart",run:()=>{const a=document.createElement("a");a.href=it.link;a.target="_blank";a.rel="noopener";document.body.appendChild(a);a.click();a.remove();}},
    "-",
    it.partId&&{label:"Copy Part ID",icon:"copy",run:()=>pbMenuCopy(it.partId)},
    oid&&{label:"Copy Original ID",icon:"copy",run:()=>pbMenuCopy(oid)},
    {label:"Copy name",icon:"copy",run:()=>pbMenuCopy(it.name,"the name")},
    "-",
    {label:"Delete…",icon:"trash",danger:true,run:async()=>{if(!(await pbAskDelete("Delete \""+it.name+"\"?")))return;unplaceItem(it.id);state.items=state.items.filter(i=>i.id!==it.id);persist();render();toast("Deleted");}}
  ];
}
function pbMenuFor(t){
  const item=id=>(state.items||[]).find(i=>String(i.id)===String(id));
  const selected=String(window.getSelection()||"").trim();
  let rows=null,title="";
  const row=t.closest("[data-card],[data-openitem],[data-dash-item]");
  const it=row&&item(row.dataset.card||row.dataset.openitem||row.dataset.dashItem);
  const dc=t.closest("[data-dash-cell]"),up=t.closest("[data-dash-up]"),ar=t.closest(".ocard,.pcard,.card");
  const cell=t.closest(".ccard [data-cell]"),cc=t.closest(".ccard[data-comp]"),pc=t.closest("[data-proj],[data-dash-proj]"),dord=t.closest("[data-dash-order]"),oc=t.closest(".ocard"),tk=t.closest(".cal-task");
  if(it){rows=pbItemRows(it);title=it.name;}
  else if(dc){const p=dc.dataset.dashCell.split("|"),c=state.compartments.find(x=>x.id===p[0]),i=+p[1];
    if(c){const parts=cellParts(c.cells[i]).map(q=>item(q.itemId)).filter(Boolean),o={label:"Open this "+compKind(c).one,icon:"grid",run:()=>openCell(c.id,i)};title=c.name+" · "+compCellName(c,i);rows=[o].concat(parts.map(q=>({label:"Edit "+q.name,icon:"edit",run:()=>openModal(q.id)})));}}
  else if(dord){const o=(state.orders||[]).find(x=>x.id===dord.dataset.dashOrder);if(o){title=o.name||"Order";rows=[{label:"Edit order",icon:"edit",run:()=>openOrder(o.id)},{label:"Copy name",icon:"copy",run:()=>pbMenuCopy(o.name||"Order","the name")}];}}
  else if(up){title="Upcoming";rows=[{label:"Open the calendar",icon:"cal",run:()=>openTasks()}];}
  else if(ar&&ar.querySelector("[data-unarc]")){const u=ar.querySelector("[data-unarc]"),d=ar.querySelector("[data-arcdel]");title="Archived";rows=[{label:"Restore",icon:"archive",run:()=>u.click()},d&&{label:"Delete…",icon:"trash",danger:true,run:()=>d.click()}];}
  else if(cell&&cc){
    const c=state.compartments.find(x=>x.id===cc.dataset.comp),i=+cell.dataset.cell;
    const parts=c?cellParts(c.cells[i]).map(p=>item(p.itemId)).filter(Boolean):[];
    const open={label:"Open this "+compKind(c).one,icon:"grid",run:()=>openCell(c.id,i)};
    if(parts.length===1){rows=[open,"-"].concat(pbItemRows(parts[0]));title=parts[0].name;}
    else{rows=[open].concat(parts.map(p=>({label:"Edit "+p.name,icon:"edit",run:()=>openModal(p.id)})));title=c.name+" · "+compCellName(c,i);}
  }
  else if(cc){const c=state.compartments.find(x=>x.id===cc.dataset.comp);if(c){title=c.name;rows=[{label:"Edit",icon:"edit",run:()=>openComp(c.id)},compItems(c).length&&{label:"List everything in it",icon:"grid",run:()=>openCompList(c.id)},{label:"Copy name",icon:"copy",run:()=>pbMenuCopy(c.name,"the name")}];}}
  else if(tk){const b=tk.querySelector("[data-ctg]"),x=b&&taskPeek(b.dataset.ctg);if(x){title=x.text;rows=[
      !taskLocked(x)&&{label:x.done?"Mark as not done":"Mark as done",icon:"check",run:()=>{toggleTask(x.id);renderCalendar();}},
      !x.done&&!x.stopped&&{label:"Move to another day",icon:"cal",run:()=>taskOpenMove(x.id)},
      !x.done&&(taskLocked(x)||!x.date||x.date<=calToday())&&{label:x.stopped?"Undo never":x.missed?"Undo not done":"Mark as not done (X)",icon:"x",run:()=>taskMiss(x.id)},
      {label:"Edit text",icon:"edit",run:()=>{const s=document.querySelector('.cal-task [data-tedit="'+x.id+'"]');if(s)taskInlineEdit(s,x.id);}},
      typeof pbStepsOpen==="function"&&{label:"Add checklist steps",icon:"tasks",run:()=>pbStepsOpen(x.id)},
      {label:"Copy text",icon:"copy",run:()=>pbMenuCopy(x.text,"the task")},"-",
      {label:x.seriesId?"Skip this week":"Delete",icon:"trash",danger:true,run:()=>{taskRemove(x.id);renderCalendar();}}];}}
  else if(pc){const p=(state.projects||[]).find(x=>x.id===(pc.dataset.proj||pc.dataset.dashProj));if(p){title=p.name;rows=[{label:"Edit project",icon:"edit",run:()=>openProject(p.id)},{label:"Copy name",icon:"copy",run:()=>pbMenuCopy(p.name,"the name")}];}}
  else if(oc){const b=oc.querySelector("[data-oarc]"),o=b&&(state.orders||[]).find(x=>x.id===b.dataset.oarc);if(o){title=o.name;rows=[{label:"Edit order",icon:"edit",run:()=>openOrder(o.id)},{label:b.title&&/restore|unarchive/i.test(b.title)?"Restore":"Archive",icon:"archive",run:()=>{const now=document.querySelector('[data-oarc="'+o.id+'"]');if(now)now.click();}},{label:"Copy name",icon:"copy",run:()=>pbMenuCopy(o.name,"the name")}];}}
  if(selected){const c={label:"Copy selected text",icon:"copy",run:()=>pbMenuCopy(selected,"the selection")};rows=rows?[c,"-"].concat(rows):[c];}
  return rows?{rows,title}:null;
}
document.addEventListener("contextmenu",e=>{
  const t=e.target.nodeType===1?e.target:e.target.parentElement;if(!t)return;
  if(t.closest('input:not([type=checkbox]):not([type=radio]):not([type=range]),textarea,[contenteditable="true"]'))return;
  e.preventDefault();
  if(t.closest(".pb-menu"))return;
  pbMenuClose();
  if(document.getElementById("lockScreen")&&document.getElementById("lockScreen").offsetParent)return;
  let found=null;try{found=pbMenuFor(t);}catch(err){console.warn("menu",err);}
  if(!found)return;
  let x=e.clientX,y=e.clientY;
  if(!x&&!y){const r=t.getBoundingClientRect();x=r.left+12;y=r.top+12;}
  pbMenuShow(x,y,found.title,found.rows);
});
document.addEventListener("mousedown",e=>{if(pbMenuEl&&!pbMenuEl.contains(e.target))pbMenuClose();},true);
window.addEventListener("keydown",e=>{
  if(!pbMenuEl)return;
  if(e.key==="Escape"){e.preventDefault();e.stopImmediatePropagation();pbMenuClose();return;}
  if(e.key==="ArrowDown"||e.key==="ArrowUp"){e.preventDefault();const b=[...pbMenuEl.querySelectorAll("button[role=menuitem]")],i=b.indexOf(document.activeElement);b[(i+(e.key==="ArrowDown"?1:b.length-1))%b.length].focus();}
},true);
window.addEventListener("blur",pbMenuClose);window.addEventListener("resize",pbMenuClose);
document.addEventListener("wheel",e=>{if(pbMenuEl&&!pbMenuEl.contains(e.target))pbMenuClose();},{passive:true});

/* ---------- "/" jumps to the search box ---------- */
document.addEventListener("keydown",e=>{
  if(e.key!=="/"||e.ctrlKey||e.metaKey||e.altKey||(e.target.matches&&e.target.matches("input,textarea,select,[contenteditable]")))return;
  const s=$("#search");if(!s||!s.offsetParent||document.querySelector(".overlay.show,#tasksPanel.show,#aiPanel.show"))return;
  e.preventDefault();s.focus();s.select();
});

/* ---------- assistant replies: headings and lists laid out properly ---------- */
(function(){
  if(typeof window.aiMd!=="function")return;
  const md=window.aiMd;
  window.aiMd=function(t){
    const h=md.apply(this,arguments);
    if(h.indexOf('class="ai-li"')>=0||h.indexOf("pb-warn")>=0)return h;
    return h.replace(/\n{3,}/g,"\n\n")
      .replace(/^[ \t]*(•|\d{1,2}[.)])[ \t]+(.*)$/gm,(m,k,rest)=>'<span class="ai-li"><i>'+(k==="•"?"•":k.replace(")","."))+'</i><span>'+rest+'</span></span>')
      .replace(/(<\/span><\/span>|<span class="ai-h ai-h\d">[^\n]*<\/span>)\n/g,"$1");
  };
})();

/* ---------- lists inside cards: keep the place after a redraw, and mark when there is more below ---------- */
(function(){
  const pos=new Map();
  const more=e=>e.classList.toggle("more",e.scrollHeight-e.scrollTop-e.clientHeight>2);
  const all=()=>document.querySelectorAll("#grid [data-keep]");
  const orig=render;
  render=function(){
    all().forEach(e=>pos.set(e.dataset.keep,e.scrollTop));
    const r=orig.apply(this,arguments);
    all().forEach(e=>{e.scrollTop=pos.get(e.dataset.keep)||0;more(e);});
    return r;
  };
  document.addEventListener("scroll",e=>{if(e.target.matches&&e.target.matches("[data-keep]"))more(e.target);},true);
  window.addEventListener("resize",()=>all().forEach(more));
})();

/* draw once more so a start page that is already showing picks all of this up */
try{render();}catch(_){}
