/* =====================================================================
   Parts Bin, checklists inside a task (4 Dec 2026).
   One task ("Phone case") holds its steps. Data is additive:
     task.steps = [{id,text,done}]      (no field = a plain task, as before)
   Ticking the last step ticks the task; un-ticking a step of a done task
   reopens it. Shown in the calendar's day list, its month chips and the
   Dashboard's Upcoming box.
   ===================================================================== */
(function(){
  const open=new Set(),draft=new Map();
  /* redrawing while the mouse button is down would swallow the click being made */
  let down=false,later=false;
  document.addEventListener("pointerdown",()=>{down=true;},true);
  ["pointerup","pointercancel"].forEach(n=>document.addEventListener(n,()=>{down=false;if(later){later=false;setTimeout(()=>redraw(),0);}},true));
  /* find() saves a weekly week (only for a real change); drawing and looking use taskPeek, which saves nothing */
  const find=id=>{const t=taskFind(id);if(t&&t.id!==id){if(open.delete(id))open.add(t.id);if(draft.has(id)){draft.set(t.id,draft.get(id));draft.delete(id);}}return t;};
  window.pbSteps=t=>Array.isArray(t&&t.steps)?t.steps:[];
  window.pbStepsCount=t=>{const s=pbSteps(t);return s.length?s.filter(x=>x.done).length+"/"+s.length:"";};
  const redraw=()=>{try{tasksRefresh();}catch(_){}try{if(state.tab==="dash")render();}catch(_){}};

  function setStep(tid,sid,done){
    if(taskLocked(taskPeek(tid))){toast(TASK_LOCKED_MSG);return;}
    const t=find(tid),s=t&&pbSteps(t).find(x=>x.id===sid);if(!s)return;
    s.done=done;
    const all=t.steps.every(x=>x.done);
    if((all&&!t.done)||(!done&&t.done)){toggleTask(tid);if(all)toast("All steps done, task ticked");}
    else persist();
    redraw();
  }
  function addSteps(tid,texts){
    const t=find(tid);if(!t)return;
    const add=texts.map(x=>String(x).trim()).filter(Boolean).map(x=>({id:uid(),text:x.slice(0,300),done:false}));
    if(!add.length)return;
    t.steps=pbSteps(t).concat(add);seriesSyncText(t);
    if(t.done)toggleTask(t.id);else persist();
    redraw();return t.id;
  }
  function removeStep(tid,sid){
    const t=find(tid);if(!t)return;
    t.steps=pbSteps(t).filter(x=>x.id!==sid);
    if(!t.steps.length)delete t.steps;
    seriesSyncText(t);
    /* the steps left are all ticked: the task is finished (it used to stay open and read "4/4, not done") */
    if(t.steps&&t.steps.every(x=>x.done)&&!t.done&&!taskLocked(t)){toggleTask(t.id);toast("All steps done, task ticked");return;}
    persist();redraw();
  }
  function focusAdd(tid){const i=document.querySelector('#calDay [data-stepadd="'+tid+'"]');if(i)i.focus();}
  window.pbStepsOpen=function(tid){open.add(tid);renderDayEvents();focusAdd(tid);};

  function editStep(span,tid,sid){
    const p=taskPeek(tid),s=p&&pbSteps(p).find(x=>x.id===sid);if(!s||span.querySelector("input"))return;
    const inp=document.createElement("input");inp.type="text";inp.className="task-editin";inp.value=s.text;inp.maxLength=300;
    span.textContent="";span.appendChild(inp);inp.focus();inp.select();
    let over=false;
    const end=save=>{if(over)return;over=true;const v=inp.value.trim();if(save&&v&&v!==s.text){const r=pbSteps(find(tid)).find(x=>x.id===sid);if(r){r.text=v;seriesSyncText(find(tid));persist();}}if(down)later=true;else redraw();};
    inp.onkeydown=e=>{e.stopPropagation();if(e.key==="Enter"){e.preventDefault();end(true);}else if(e.key==="Escape"){e.preventDefault();end(false);}};
    inp.onblur=()=>end(true);
  }

  /* ---- the day list under the month ---- */
  function decorate(){
    const el=$("#calDay");if(!el)return;
    el.querySelectorAll(".cal-task").forEach(row=>{
      const b=row.querySelector("[data-ctg]");if(!b)return;
      const t=taskPeek(b.dataset.ctg);if(!t)return;
      const s=pbSteps(t),n=s.filter(x=>x.done).length,isOpen=open.has(t.id);
      if(!s.length){
        const del=row.querySelector("[data-tres],[data-tmiss],[data-tkdel]"),add=document.createElement("button");
        add.type="button";add.className="tk-addicon";add.title="Add a checklist";add.setAttribute("aria-label","Add a checklist");add.innerHTML=ic("tasks");
        add.onclick=()=>{if(open.has(t.id))open.delete(t.id);else open.add(t.id);renderDayEvents();if(open.has(t.id))focusAdd(t.id);};
        if(del)del.parentNode.insertBefore(add,del);else row.appendChild(add);
        if(!isOpen)return;
      }
      const box=document.createElement("div");box.className="tk-steps"+(isOpen?" open":"")+(s.length?"":" none");
      box.innerHTML=(s.length?`<button type="button" class="tk-sum" aria-expanded="${isOpen}"><span class="tk-bar"><i style="width:${Math.round(n/s.length*100)}%"></i></span><b>${n}/${s.length}</b><span>steps</span><u></u></button>`:"")+
        (isOpen?`<ul>`+s.map(x=>`<li class="${x.done?"done":""}"><button type="button" class="task-check" data-stg="${x.id}" aria-pressed="${x.done}" title="${x.done?"Mark as not done":"Mark as done"}">${x.done?ic("check"):""}</button><span class="step-t" data-sed="${x.id}" title="Click to edit">${esc(x.text)}</span><button type="button" class="step-x" data-sdel="${x.id}" title="Remove this step" aria-label="Remove this step">${ic("x")}</button></li>`).join("")+
          `</ul><input type="text" class="step-add" data-stepadd="${t.id}" maxlength="300" placeholder="Add a step, then press Enter">`:"");
      row.appendChild(box);row.classList.add("has-steps");
      const sum=box.querySelector(".tk-sum");if(sum)sum.onclick=()=>{if(open.has(t.id))open.delete(t.id);else open.add(t.id);renderDayEvents();};
      box.querySelectorAll("[data-stg]").forEach(c=>c.onclick=()=>{const x=pbSteps(taskPeek(t.id)).find(y=>y.id===c.dataset.stg);setStep(t.id,c.dataset.stg,!(x&&x.done));});
      box.querySelectorAll("[data-sed]").forEach(c=>c.onclick=()=>editStep(c,t.id,c.dataset.sed));
      box.querySelectorAll("[data-sdel]").forEach(c=>c.onclick=()=>removeStep(t.id,c.dataset.sdel));
      const add=box.querySelector(".step-add");
      if(add){
        add.value=draft.get(t.id)||"";add.oninput=()=>draft.set(t.id,add.value);
        add.onkeydown=e=>{e.stopPropagation();if(e.key==="Enter"){e.preventDefault();const v=add.value;draft.delete(t.id);focusAdd(addSteps(t.id,[v])||t.id);}else if(e.key==="Escape"){open.delete(t.id);renderDayEvents();}};
        /* pasting a list adds one step per line */
        add.onpaste=e=>{const v=(e.clipboardData||{getData:()=>""}).getData("text");if(!/\n/.test(v.trim()))return;e.preventDefault();focusAdd(addSteps(t.id,v.split(/\r?\n/).map(l=>l.replace(/^\s*(?:[-*•]|\d+[.)])\s*/,"")))||t.id);};
      }
    });
  }
  const day=window.renderDayEvents;
  window.renderDayEvents=function(){const r=day.apply(this,arguments);try{decorate();}catch(e){console.warn("steps",e);}return r;};

  /* ---- a task with steps is made in its own box, one line per step ---- */
  let box=null,back=null,ownDate=false;
  window.addEventListener("keydown",e=>{if(e.key==="Escape"&&box&&box.classList.contains("show")){e.preventDefault();e.stopImmediatePropagation();shut(false);}},true);
  const clean=v=>String(v).replace(/^\s*(?:[-*\u2022]|\d+[.)])\s*/,"").trim();
  function build(){
    box=document.createElement("div");box.id="pbNewTask";box.className="nt-ov";
    box.innerHTML='<div class="nt-box" role="dialog" aria-modal="true" aria-labelledby="ntHead">'+
      '<div class="nt-head"><h3 id="ntHead">New task with a checklist</h3><button type="button" class="nt-x" data-nt="cancel" aria-label="Close">'+ic("x")+'</button></div>'+
      '<div class="nt-body"><label class="nt-l" for="ntTitle">Task</label><input type="text" id="ntTitle" maxlength="300" placeholder="For example: Phone case" autocomplete="off">'+
      '<div class="nt-two"><div><label class="nt-l" for="ntDate">Day</label><input type="date" id="ntDate"></div><label class="nt-rep"><input type="checkbox" id="ntRep"> <span>Repeat every week</span></label></div>'+
      '<span class="nt-l">Steps</span><ol id="ntSteps"></ol><button type="button" class="nt-more" data-nt="more">+ Add another step</button></div>'+
      '<div class="nt-foot"><button type="button" class="btn-ghost" data-nt="cancel">Cancel</button><button type="button" class="nt-go" data-nt="go">Create task</button></div></div>';
    document.body.appendChild(box);
    box.onclick=e=>{const b=e.target.closest("[data-nt]");if(!b)return;
      if(b.dataset.nt==="cancel")shut(true);
      else if(b.dataset.nt==="more")stepRow("",null).focus();
      else if(b.dataset.nt==="go")create();
      else if(b.dataset.nt==="del"){const li=b.closest("li");if(box.querySelectorAll("#ntSteps li").length>1)li.remove();else li.querySelector("input").value="";}};
    box.addEventListener("keydown",e=>{
      e.stopPropagation();
      if(e.key==="Escape"){e.preventDefault();shut(false);return;}
      if(e.key!=="Enter"||e.target.tagName==="BUTTON")return;
      e.preventDefault();
      if(e.ctrlKey){create();return;}
      if(e.target.id==="ntTitle"){box.querySelector("#ntSteps input").focus();return;}
      const li=e.target.closest("#ntSteps li");if(li)(li.nextElementSibling?li.nextElementSibling.querySelector("input"):stepRow("",null)).focus();
    });
  }
  function stepRow(v,after){
    const li=document.createElement("li");
    li.innerHTML='<input type="text" maxlength="300" placeholder="Next step" autocomplete="off"><button type="button" class="nt-del" data-nt="del" title="Remove this step" aria-label="Remove this step">'+ic("x")+'</button>';
    const i=li.querySelector("input");i.value=v;
    i.onkeydown=e=>{if(e.key==="Backspace"&&!i.value&&li.previousElementSibling){e.preventDefault();const p=li.previousElementSibling.querySelector("input");li.remove();p.focus();}};
    /* pasting a list fills one box per line */
    i.onpaste=e=>{const t=(e.clipboardData||{getData:()=>""}).getData("text");if(!/\n/.test(t.trim()))return;e.preventDefault();
      const l=t.split(/\r?\n/).map(clean).filter(Boolean);if(!l.length)return;let at=li,first=0;
      if(!i.value){i.value=l[0];first=1;}
      for(let n=first;n<l.length;n++)at=stepRow(l[n],at).parentNode;
      at.querySelector("input").focus();};
    const ol=box.querySelector("#ntSteps");if(after)after.after(li);else ol.appendChild(li);
    return i;
  }
  function shut(drop){box.classList.remove("show");if(drop){box.remove();box=null;}if(back&&back.isConnected)back.focus();}
  window.pbNewTaskOpen=function(){
    const title=$("#calEvTitle");back=document.activeElement;
    if(box&&!ownDate)$("#ntDate").value=calSelected;
    if(!box){ownDate=false;build();$("#ntDate").addEventListener("input",()=>{ownDate=true;});$("#ntTitle").value=title?title.value.trim():"";$("#ntDate").value=calSelected;$("#ntRep").checked=!!($("#calTaskRepeatChk")||{}).checked;stepRow("",null);stepRow("",null);stepRow("",null);}
    else if(title&&title.value.trim()&&!$("#ntTitle").value.trim())$("#ntTitle").value=title.value.trim();
    box.classList.add("show");
    ($("#ntTitle").value?box.querySelector("#ntSteps input"):$("#ntTitle")).focus();
  };
  function create(){
    const t=$("#ntTitle").value.trim();if(!t){$("#ntTitle").focus();return;}
    const date=$("#ntDate").value||calSelected;
    const steps=Array.from(box.querySelectorAll("#ntSteps input")).map(i=>clean(i.value)).filter(Boolean);
    calAddTask({date:date,text:t,repeat:$("#ntRep").checked?"weekly":"",steps:steps});
    shut(true);
    const title=$("#calEvTitle");if(title)title.value="";
    calSelected=date;const d=calParse(date);if(d)calCursor=new Date(d.getFullYear(),d.getMonth(),1);
    redraw();
    toast(date===calToday()?"Task added to today":"Task scheduled for "+calLongDate(date));
  }
  const addBtn=$("#calEvAdd");
  if(addBtn){
    const wrap=document.createElement("div");wrap.id="calStepsNew";
    wrap.innerHTML='<button type="button" class="tk-newbtn">+ New task with a checklist</button>';
    addBtn.parentNode.insertAdjacentElement("afterend",wrap);
    wrap.querySelector("button").onclick=()=>pbNewTaskOpen();
    const show=()=>{wrap.style.display=calAddKind==="task"?"":"none";};
    const sync=window.calSyncAddKind;
    window.calSyncAddKind=function(){const r=sync.apply(this,arguments);show();return r;};
    $("#calAddKind").querySelectorAll(".segbtn").forEach(x=>x.addEventListener("click",()=>{wrap.style.display=x.dataset.kind==="task"?"":"none";}));
    show();
  }
  try{if($("#tasksPanel").classList.contains("show"))renderCalendar();}catch(_){}
})();
