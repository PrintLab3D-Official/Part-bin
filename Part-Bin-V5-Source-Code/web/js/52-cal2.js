/* Parts Bin, calendar redesign (Nov 2026). Replaces renderCalendar / renderDayEvents from 26-tasks.js
   (this file loads later, so these definitions win). Month grid, Monday first, one-line clipped chips
   (events in their colour, tasks as a tick-box chip), "+N more", day list below (or beside it when expanded).
   Reads and writes the same data as before: state.settings.calEvents and state.settings.tasks. */
(function(){
  const MAXCHIPS=8;
  function chipsFor(k){
    const evs=calEventsOn(k),tks=calTasksOn(k),out=[];
    evs.forEach(e=>{
      const hex=calColorHex(e)||CAL_COLORS.blue;
      out.push(`<span class="cal-chip ev" style="--evc:${hex}" title="${esc((e.time?calTime12(e.time)+" ":"")+e.title)}"><i class="cc-t">${e.time?esc(calTime12(e.time).replace(" ","")):""}</i><b>${esc(e.title)}</b></span>`);
    });
    tks.forEach(t=>{
      const st=taskStatus(t);out.push(`<span class="cal-chip tk${t.done?" dn":""}${st==="missed"?" mi":""}${st==="stopped"?" st":""}" title="${esc(t.text)}${t.done?" (done)":st==="missed"?" (not done)":st==="stopped"?" (never rescheduled)":""}"><u></u><b>${esc(t.text)}</b>${window.pbStepsCount&&pbStepsCount(t)?`<s>${pbStepsCount(t)}</s>`:""}</span>`);
    });
    return out;
  }
  function dotsFor(k){
    const a=calEventsOn(k).map(e=>`<i style="background:${calColorHex(e)||CAL_COLORS.blue}"></i>`).concat(calTasksOn(k).map(t=>`<i class="tk${t.done?" dn":t.missed?" mi":t.stopped?" st":""}"></i>`));
    calTracesOn(k).forEach(()=>a.push('<i class="tk mi"></i>'));
    return a.slice(0,3).join("");
  }
  window.renderCalendar=function renderCalendar(){
    const g=$("#calGrid");if(!g)return;
    tasksIndexBegin();
    try{drawCalendar(g);}finally{tasksIndexEnd();}
    try{renderReview();}catch(e){console.warn("review",e);}
  };
  function drawCalendar(g){
    const y=calCursor.getFullYear(),m=calCursor.getMonth();
    $("#calTitle").innerHTML='<b>'+CAL_MONTHS[m]+'</b> '+y;
    const first=new Date(y,m,1),lead=(first.getDay()+6)%7,dim=new Date(y,m+1,0).getDate();
    const weeks=Math.ceil((lead+dim)/7),start=new Date(y,m,1-lead),today=calToday();
    g.style.gridTemplateRows="repeat("+weeks+",minmax(0,1fr))";
    let h="";
    for(let i=0;i<weeks*7;i++){
      const d=new Date(start.getFullYear(),start.getMonth(),start.getDate()+i),k=calKey(d),other=d.getMonth()!==m;
      const ch=chipsFor(k),shown=ch.slice(0,MAXCHIPS);
      h+=`<button type="button" class="cal-day${other?" other":""}${k===today?" today":""}${k===calSelected?" sel":""}" data-day="${k}" title="${esc(calLongDate(k))}${ch.length?" · "+ch.length+" item"+(ch.length===1?"":"s"):""}"><span class="cal-n">${d.getDate()}</span><span class="cal-chips">${shown.join("")}</span><span class="cal-dots">${dotsFor(k)}</span><span class="cal-more" hidden></span><span class="cal-total" hidden>${ch.length}</span></button>`;
    }
    g.innerHTML=h;
    g.querySelectorAll(".cal-day").forEach(b=>b.onclick=()=>{calSelected=b.dataset.day;const d=calParse(calSelected);if(d&&d.getMonth()!==m)calCursor=new Date(d.getFullYear(),d.getMonth(),1);renderCalendar();});
    renderDayEvents();
    calProgress();
    calFit();requestAnimationFrame(calFit);
  }
  /* Show only the chips that fit in each cell, the rest become "+N more". */
  function calFit(){
    const g=$("#calGrid");if(!g||!g.offsetParent||!g.closest(".big"))return;
    g.querySelectorAll(".cal-day").forEach(c=>{
      const box=c.querySelector(".cal-chips"),more=c.querySelector(".cal-more"),total=+c.querySelector(".cal-total").textContent;
      const kids=[...box.children];kids.forEach(x=>x.hidden=false);more.hidden=true;
      if(!kids.length)return;
      const room=c.clientHeight-box.offsetTop-3,ch=kids[0].offsetHeight+2;
      let fit=Math.max(0,Math.floor(room/ch));
      if(total<=fit)return;
      fit=Math.max(0,Math.floor((room-14)/ch));
      kids.forEach((x,i)=>{x.hidden=i>=fit;});
      more.textContent="+"+(total-fit)+" more";more.hidden=false;
    });
  }
  if(typeof ResizeObserver==="function"){const g=document.getElementById("calGrid");if(g)new ResizeObserver(()=>{try{calFit();}catch(_){}}).observe(g);}
  window.addEventListener("resize",()=>{try{calFit();}catch(_){}});

  window.renderDayEvents=function renderDayEvents(){
    const el=$("#calDay");if(!el)return;
    const evs=calEventsOn(calSelected),tks=calTasksOn(calSelected),traces=calTracesOn(calSelected);
    $("#calDayTitle").textContent=(calSelected===calToday()?"Today · ":"")+calLongDate(calSelected);
    let h="";
    if(evs.length)h+=`<div class="cal-sec">Events</div>`+evs.map(e=>`<div class="cal-ev" data-ev="${e.id}"${calColorHex(e)?` style="--evc:${calColorHex(e)}"`:""}><span class="cal-ev-time">${e.time?esc(calTime12(e.time)):"All day"}</span><span class="cal-ev-body"><span class="cal-ev-t" title="${esc(e.title)}">${esc(e.title)}</span>${calRepeatOf(e)?`<span class="cal-ev-n">Repeats ${calRepeatLabel(e.repeat)}</span>`:""}${e.note?`<span class="cal-ev-n" title="${esc(e.note)}">${esc(e.note)}</span>`:""}</span><button class="task-del" data-evedit="${e.id}" title="Edit event">${ic("edit")}</button><button class="task-del" data-evdel="${e.id}" title="${calRepeatOf(e)?"Delete the whole series (every day it repeats)":"Delete event"}">${ic("x")}</button></div>`).join("");
    if(tks.length||traces.length)h+=`<div class="cal-sec">Tasks</div>`+tks.map(t=>{const st=taskStatus(t),today=calToday(),locked=taskLocked(t),canMiss=!t.done&&(locked||!t.date||t.date<=today),undo=st==="stopped"?"Undo: never":"Undo: not done";
      const note=st==="missed"?`<span class="cal-ev-n miss">Not done${t.moved&&t.moved.length?" (moved before)":""}</span>`:st==="stopped"?`<span class="cal-ev-n">Never rescheduled. Kept saved here.</span>`:(t.moved&&t.moved.length&&!t.done?`<span class="cal-ev-n">Moved from ${esc(taskShortDay(t.moved[t.moved.length-1]))}</span>`:"");
      return `<div class="cal-task${t.done?" done":""}${st==="missed"?" missed":""}${st==="stopped"?" stopped":""}"><button class="task-check" data-ctg="${t.id}" title="${locked?TASK_LOCKED_MSG:t.done?"Mark as not done":"Mark as done"}" aria-pressed="${t.done?"true":"false"}"${locked?' aria-disabled="true"':""}>${t.done?ic("check"):""}</button><span class="cal-ev-body"><span class="cal-ev-t task-edit" data-tedit="${t.id}" title="${esc(t.text)} (click to edit)">${esc(t.text)}</span>${note}${t.repeat==="weekly"?`<span class="cal-ev-n">Repeats every week</span>`:""}</span>${t.done?"":`<button class="task-del task-act" data-tres="${t.id}" title="Move to another day" aria-label="Move to another day">${ic("cal")}${st==="missed"||st==="stopped"?"<span>Reschedule</span>":""}</button>`}${canMiss?`<button class="task-del task-act task-x${locked?" on":""}" data-tmiss="${t.id}" title="${locked?undo:"Not done"}" aria-label="${locked?undo:"Not done"}" aria-pressed="${locked}">${ic("x")}</button>`:""}</div>`;}).join("")+
      traces.map(t=>`<div class="cal-task missed trace"><span class="task-check" aria-hidden="true"></span><span class="cal-ev-body"><span class="cal-ev-t" title="${esc(t.text)}">${esc(t.text)}</span><span class="cal-ev-n miss">Not done, moved to ${esc(taskShortDay(t.date))}</span></span></div>`).join("");
    el.innerHTML=h||`<div class="cal-empty">Nothing on this day. Add a task or an event below.</div>`;
    el.querySelectorAll("[data-evedit]").forEach(b=>b.onclick=()=>calStartEditEvent(b.dataset.evedit));
    el.querySelectorAll("[data-evdel]").forEach(b=>b.onclick=async()=>{
      const ser=evs.find(e=>e.id===b.dataset.evdel&&calRepeatOf(e));
      if(ser&&!(await pbAskDelete("\""+ser.title+"\" repeats "+calRepeatLabel(ser.repeat)+" (since "+calLongDate(ser.seriesDate||ser.date)+"). Deleting it removes it from every day, not just this one.",{title:"Delete the whole series?",ok:"Delete series"})))return;
      calDeleteEvent(b.dataset.evdel);if(ser)toast("Deleted the whole repeating series");});
    el.querySelectorAll("[data-tres]").forEach(b=>b.onclick=e=>{e.stopPropagation();taskOpenMove(b.dataset.tres);});
    el.querySelectorAll("[data-tmiss]").forEach(b=>b.onclick=e=>{e.stopPropagation();taskMiss(b.dataset.tmiss);});
    el.querySelectorAll("[data-ctg]").forEach(b=>b.onclick=()=>{toggleTask(b.dataset.ctg);renderCalendar();});
    el.querySelectorAll("[data-tedit]").forEach(sp=>sp.onclick=()=>taskInlineEdit(sp,sp.dataset.tedit));
  };
  /* Today's progress bar, using the same rule as the old Tasks list (tasksDueToday / taskDay). */
  function calProgress(){
    const w=$("#calProg");if(!w)return;
    const t=tasksDueToday(),done=t.filter(x=>x.done).length,pct=t.length?Math.round(done/t.length*100):0;
    w.classList.toggle("none",!t.length);
    $("#calProgTxt").textContent=t.length?(done===t.length?"All "+t.length+" done today":done+" of "+t.length+" done today"):"No tasks today";
    $("#calProgPct").textContent=t.length?pct+"%":"";
    $("#calProgBar").style.width=pct+"%";
  }
  window.calFitChips=calFit;
})();
