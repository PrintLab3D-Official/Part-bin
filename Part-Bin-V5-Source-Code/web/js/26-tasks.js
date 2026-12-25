/* =====================================================================
   Parts Bin, Daily tasks + calendar, in a slide-in side panel.
   ---------------------------------------------------------------------
   Tasks:  state.settings.tasks     = [{id,text,done,ts, date?:"YYYY-MM-DD", repeat?:"weekly"}]
           A task with a date is SCHEDULED: it stays in the calendar until that
           day, then appears in the Daily tasks list (and stays there until
           ticked). "weekly" makes a routine: ticking it schedules next week's.
           doneDay ("YYYY-MM-DD", 5.0.2) = the day it was ticked; cleared on un-tick.
           Which day a task BELONGS to (taskDay): an open task belongs to its date and
           rolls forward into today until ticked; a done task stays on its date, or on
           the day it was ticked if that was later (it was rolled forward). Only the
           day's own tasks show in its list / progress / confetti, never older done ones.
   Events: state.settings.calEvents = [{id,date:"YYYY-MM-DD",time:"HH:MM"|"",title,note,notified?, repeat?:"daily"|"weekly"|"monthly"}]
           A repeating event is stored ONCE (date = first day) and expanded when a day
           is looked at (calEventsOn / calEventsBetween); editing or deleting it
           changes the whole series. No repeat field = one-off. Monthly keeps the
           first day-of-month (31st -> last day of shorter months).
           color?: a CAL_COLORS name (17 Oct 2026), e.g. red for public holidays; none = the
           usual blue. It colours the calendar dot, the event's stripe and its Dashboard icon.
           Events are separate from tasks; they raise an in-app notification
           when their time comes (calTick, driven by the live heartbeat).
   Both persist with everything else via persist(). The assistant can read
   and edit the calendar through calEventsForAI() / calAddEvent() /
   calDeleteEvent(), unless Settings → AI assistant turns that off, in
   which case the assistant is not given the calendar at all.
   ===================================================================== */
function tasksArr(){ if(!Array.isArray(state.settings.tasks))state.settings.tasks=[]; return state.settings.tasks; }
function calEvents(){ if(!Array.isArray(state.settings.calEvents))state.settings.calEvents=[]; return state.settings.calEvents; }

/* ---------- dates (local time, no libraries) ---------- */
function calPad(n){return String(n).padStart(2,"0");}
function calKey(d){return d.getFullYear()+"-"+calPad(d.getMonth()+1)+"-"+calPad(d.getDate());}
function calParse(k){const m=String(k||"").match(/^(\d{4})-(\d{2})-(\d{2})$/);return m?new Date(+m[1],+m[2]-1,+m[3]):null;}
/* Strict check for dates typed in or sent by Claude: a real calendar day only (2026-02-31 is not one). calParse stays lenient so saved data keeps loading. */
function calValid(k){const m=String(k||"").match(/^(\d{4})-(\d{2})-(\d{2})$/);if(!m)return null;const d=new Date(+m[1],+m[2]-1,+m[3]);return d.getFullYear()===+m[1]&&d.getMonth()===+m[2]-1&&d.getDate()===+m[3]?d:null;}
function calToday(){return calKey(new Date());}
const CAL_MONTHS=["January","February","March","April","May","June","July","August","September","October","November","December"];
const CAL_DAYS=["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"];
function calLongDate(k){const d=calParse(k);if(!d)return k;return CAL_DAYS[(d.getDay()+6)%7]+" "+d.getDate()+" "+CAL_MONTHS[d.getMonth()];}
function calTime12(t){const m=String(t||"").match(/^(\d{1,2}):(\d{2})$/);if(!m)return "";let h=+m[1];const ap=h>=12?"pm":"am";h=h%12||12;return h+":"+m[2]+" "+ap;}
const CAL_REPEATS=["daily","weekly","monthly"];
/* Event colours (17 Oct: "one for public holidays, another for this and that"). Names, so Claude can set them too. */
const CAL_COLORS={blue:"#3b82f6",green:"#22c55e",yellow:"#eab308",orange:"#f97316",red:"#ef4444",purple:"#a855f7",pink:"#ec4899",teal:"#14b8a6",grey:"#94a3b8"};
function calColorOf(e){return e&&CAL_COLORS[e.color]?e.color:"";}
function calColorHex(e){const c=calColorOf(e);return c?CAL_COLORS[c]:"";}
function calSwatches(attr,cur){return Object.keys(CAL_COLORS).map(k=>`<button type="button" class="cal-sw${k===(cur||"blue")?" on":""}" ${attr}="${k}" style="--sw:${CAL_COLORS[k]}" title="${k[0].toUpperCase()+k.slice(1)}" aria-label="${k}"></button>`).join("");}
function calRepeatOf(e){return CAL_REPEATS.includes(e&&e.repeat)?e.repeat:"";}
function calRepeatLabel(r){return r==="daily"?"every day":r==="weekly"?"every week":r==="monthly"?"every month":"";}
/* Does event e fall on day k ("YYYY-MM-DD")? Repeats start on e.date and never go backwards. */
function calEventOccursOn(e,k){
  if(!e||!e.date||k<e.date)return false;
  if(k===e.date)return true;
  const r=calRepeatOf(e);if(!r)return false;
  if(r==="daily")return true;
  const a=calParse(e.date),b=calParse(k);if(!a||!b)return false;
  if(r==="weekly")return Math.round((Date.UTC(b.getFullYear(),b.getMonth(),b.getDate())-Date.UTC(a.getFullYear(),a.getMonth(),a.getDate()))/864e5)%7===0;
  const last=new Date(b.getFullYear(),b.getMonth()+1,0).getDate();
  return b.getDate()===Math.min(a.getDate(),last);
}
/* Every occurrence from..to (inclusive keys) as copies with date = that day and seriesDate = first day. */
function calEventsBetween(fk,tk,cap){
  const out=[],a=calParse(fk),b=calParse(tk);if(!a||!b)return out;
  const evs=calEvents(),max=cap||2000;
  for(let d=new Date(a);d<=b&&out.length<max;d.setDate(d.getDate()+1)){
    const k=calKey(d);
    evs.forEach(e=>{if(calEventOccursOn(e,k))out.push(Object.assign({},e,{date:k,seriesDate:e.date}));});
  }
  return out;
}
function calEventsOn(k){return calEvents().filter(e=>calEventOccursOn(e,k)).map(e=>e.date===k?e:Object.assign({},e,{date:k,seriesDate:e.date})).sort((a,b)=>(a.time||"99").localeCompare(b.time||"99"));}
/* The day a done task belongs to ("" = undated and ticked before 5.0.2: no day known, stays in today's list as before). */
function taskDay(t){if(!t.done)return t.date||"";const d=t.date||"",k=t.doneDay||"";return k>d?k:d;}
/* ---------- Dec 2026 task model ----------
   A task now belongs to ONE day (its date) and stays there: nothing rolls forward any more.
     done            ticked
     missed:"day"    "not done": the X button, or the day ended without a tick (also while the app was closed).
                     Waits in the calendar's review until it is moved to a later day or let go.
     stopped:true    "never reschedule": kept saved on its day, never comes back.
   Weekly tasks are ONE rule in state.settings.taskSeries = [{id,text,start,stoppedOn?,seen,missedWeeks?,steps?}],
   expanded only for the days being looked at (like repeating events). A real task is saved only when a week is
   touched (ticked, X, moved, edited): {seriesId,occ:"day of that week"}. A week that is never touched can never stop
   the repeat; "Stop repeating" (stoppedOn) is the only way it ends. */
const TASK_LIM={perDay:300,series:500,kept:3000};
function seriesArr(){if(!Array.isArray(state.settings.taskSeries))state.settings.taskSeries=[];return state.settings.taskSeries;}
function calAddDays(k,n){const d=calParse(k);if(!d)return k;d.setDate(d.getDate()+n);return calKey(d);}
function calDayDiff(a,b){const x=calParse(a),y=calParse(b);return Math.round((Date.UTC(y.getFullYear(),y.getMonth(),y.getDate())-Date.UTC(x.getFullYear(),x.getMonth(),x.getDate()))/864e5);}
function taskStatus(t){return t.done?"done":t.stopped?"stopped":t.missed?"missed":"open";}
function seriesOccursOn(s,k){if(!s||!calParse(k)||k<s.start||(s.stoppedOn&&k>=s.stoppedOn))return false;return calDayDiff(s.start,k)%7===0;}
/* 19 Dec: a weekly rule shows ONLY its current week (s.cur). The next week appears once the current one is ticked, X'd (or the day ended
   without a tick = missed), never several weeks ahead. Old saved future copies beyond s.cur are hidden (taskDormant), never deleted. */
function seriesNextOcc(s,from){const d=calDayDiff(s.start,from);return d<0?s.start:calAddDays(s.start,(Math.floor(d/7)+1)*7);}
function seriesResolved(s,k){const t=tasksArr().find(x=>x.seriesId===s.id&&x.occ===k);return !!(t&&(t.done||t.missed||t.stopped));}
function seriesAdvanceOver(s,k){let n=0;const today=calToday();while(seriesResolved(s,k)&&n++<60)k=seriesNextOcc(s,k>today?k:today);return k;}
function seriesCurOf(s){
  if(s.cur)return s.cur;
  const today=calToday();return seriesAdvanceOver(s,s.start>=today?s.start:seriesNextOcc(s,calAddDays(today,-1)));
}
function seriesSyncAll(){let ch=false;seriesArr().forEach(s=>{const c=seriesAdvanceOver(s,seriesCurOf(s));if(c!==s.cur){s.cur=c;ch=true;}});return ch;}
/* The day a task is listed on (open and not-done tasks: their date, undated = today; done: taskDay). */
function taskKeyDay(t){return t.done?taskDay(t):(t.date||calToday());}
/* One pass over the tasks per calendar redraw instead of one pass per day cell (42 cells). */
let taskIdx=null;
function tasksIndexBegin(){const byDay=new Map(),saved=new Set();tasksArr().forEach(t=>{const k=taskDormant(t)?"":taskKeyDay(t);if(k){let a=byDay.get(k);if(!a)byDay.set(k,a=[]);a.push(t);}if(t.seriesId)saved.add(t.seriesId+"|"+t.occ);});taskIdx={byDay:byDay,saved:saved};}
function tasksIndexEnd(){taskIdx=null;}
/* Weekly rules shown on day k (today or later) when that week has no saved task yet. */
/* A weekly copy that was only saved by looking at it, left over after "Stop repeating": kept, but not shown. */
function taskDormant(t){
  if(!t.seriesId||t.done||t.missed||t.stopped||(t.moved&&t.moved.length)||t.date!==t.occ)return false;
  if(Array.isArray(t.steps)&&t.steps.some(x=>x.done))return false;
  const s=seriesArr().find(x=>x.id===t.seriesId);if(!s)return false;
  if(s.stoppedOn&&t.occ>=s.stoppedOn)return true;
  return !!(t.occ>seriesCurOf(s));   /* a leftover saved copy of a later week: the next week only shows after the current one is ticked or X'd */
}
/* Tasks that were not done on day k and have since been moved: a read-only red line stays on k. */
function calTracesOn(k){return tasksArr().filter(t=>t.date!==k&&Array.isArray(t.missedDays)&&t.missedDays.includes(k));}
/* Not done and "never" tasks cannot be ticked until that is undone. */
function taskLocked(t){return !!t&&!t.done&&!!(t.missed||t.stopped);}
const TASK_LOCKED_MSG="Marked as not done. Undo that first with the X button.";
function seriesVirtualOn(k){
  const out=[],S=seriesArr();if(!S.length||k<calToday())return out;
  const saved=taskIdx?taskIdx.saved:new Set(tasksArr().filter(t=>t.seriesId).map(t=>t.seriesId+"|"+t.occ));
  S.forEach(s=>{if(seriesOccursOn(s,k)&&seriesCurOf(s)===k&&!saved.has(s.id+"|"+k))out.push({id:"sv:"+s.id+":"+k,text:s.text,done:false,ts:0,date:k,occ:k,seriesId:s.id,repeat:"weekly",virtual:true,steps:(s.steps||[]).map(x=>({id:x.id,text:x.text,done:false}))});});
  return out;
}
function calTasksOn(k){const base=taskIdx?(taskIdx.byDay.get(k)||[]):tasksArr().filter(t=>taskKeyDay(t)===k&&!taskDormant(t));return base.concat(seriesVirtualOn(k));}
/* Today's list: today's open tasks and weekly ones, plus done tasks that belong to today. Not-done tasks wait in the review instead. */
function tasksDueToday(){const today=calToday();return tasksArr().filter(t=>{if(t.done)return taskDay(t)===today||!taskDay(t);if(t.stopped||t.missed)return false;return (!t.date||t.date===today)&&!taskDormant(t);}).concat(seriesVirtualOn(today));}
/* A task by id. A weekly task that is only a rule so far ("sv:<series>:<day>") is saved the moment you touch it. */
function taskPeek(id){const t=tasksArr().find(x=>x.id===id);if(t)return t;const m=String(id).match(/^sv:(.+):(\d{4}-\d{2}-\d{2})$/);if(!m)return null;const s=seriesArr().find(x=>x.id===m[1]);return s?{id:id,text:s.text,done:false,seriesId:s.id,occ:m[2],date:m[2],repeat:"weekly",virtual:true,steps:(s.steps||[]).map(x=>({id:x.id,text:x.text,done:false}))}:null;}
function seriesMaterialize(sid,k){
  const s=seriesArr().find(x=>x.id===sid);if(!s)return null;
  let t=tasksArr().find(x=>x.seriesId===sid&&x.occ===k);if(t)return t;
  t={id:uid(),text:s.text,done:false,ts:Date.now(),date:k,repeat:"weekly",seriesId:sid,occ:k};
  if(s.steps&&s.steps.length)t.steps=s.steps.map(x=>({id:x.id,text:x.text,done:false}));
  if(k<=calToday())t.notified=true;
  tasksArr().push(t);return t;
}
function taskFind(id){const t=tasksArr().find(x=>x.id===id);if(t)return t;const m=String(id).match(/^sv:(.+):(\d{4}-\d{2}-\d{2})$/);return m?seriesMaterialize(m[1],m[2]):null;}
function tasksMissedList(){return tasksArr().filter(t=>t.missed&&!t.done&&!t.stopped).sort((a,b)=>a.missed<b.missed?-1:a.missed>b.missed?1:0);}
function tasksLimitCheck(day){
  const a=tasksArr();
  if(a.length>=TASK_LIM.kept){try{tasksArchiveOld(true);}catch(_){}return "There are "+a.length+" tasks stored, which is the limit. Parts Bin is moving old finished ones to its history, try again in a moment.";}
  let n=0;for(let i=0;i<a.length;i++)if(a[i].date===day)n++;
  if(n>=TASK_LIM.perDay)return "That day already has "+n+" tasks (the limit is "+TASK_LIM.perDay+" a day).";
  return "";
}
/* One-time change to the new model (idempotent, only adds fields): undated open tasks get today's date, and weekly
   copies that were chained one per week become ONE rule (the copies stay as that week's saved tasks). */
function tasksMigrateV2(){
  if(state.settings.tasksV2)return false;
  const today=calToday(),a=tasksArr(),groups=new Map();
  a.forEach(t=>{if(!t.done&&!t.date){t.date=today;t.notified=true;}});
  a.forEach(t=>{if(t.repeat==="weekly"&&t.date&&!t.seriesId){const d=calParse(t.date);if(!d)return;const key=String(t.text||"").trim().toLowerCase()+"|"+((d.getDay()+6)%7);let g=groups.get(key);if(!g)groups.set(key,g=[]);g.push(t);}});
  groups.forEach(g=>{
    if(seriesArr().length>=TASK_LIM.series){g.forEach(t=>{delete t.repeat;});return;}
    g.sort((p,q)=>p.date<q.date?-1:p.date>q.date?1:0);
    const last=g[g.length-1],s={id:uid(),text:g[0].text,start:g[0].date,seen:calAddDays(today,-1)};
    if(Array.isArray(last.steps)&&last.steps.length)s.steps=last.steps.map(x=>({id:x.id,text:x.text}));
    seriesArr().push(s);g.forEach(t=>{t.seriesId=s.id;t.occ=t.date;});
  });
  state.settings.tasksV2=true;return true;
}
/* A day has ended (also several at once when the app was closed): open tasks of earlier days become "not done", and
   weekly weeks that passed without a tick are saved as not done too (the last 10 per rule; older ones are only counted). */
function tasksMarkMissed(today){
  let n=0;
  tasksArr().forEach(t=>{if(!t.done&&!t.stopped&&!t.missed&&t.date&&t.date<today&&!taskDormant(t)){t.missed=t.date;t.notified=true;n++;}});
  const per=new Map();
  tasksArr().forEach(t=>{if(t.seriesId){let z=per.get(t.seriesId);if(!z)per.set(t.seriesId,z=new Set());z.add(t.occ);}});
  const yest=calAddDays(today,-1);
  seriesArr().forEach(s=>{
    const from=s.seen||calAddDays(s.start,-1);
    if(from>=yest)return;
    const have=per.get(s.id)||new Set(),cur=seriesCurOf(s),miss=[];
    /* only the current week can be missed: it is saved as "not done", and the next week takes its place */
    if(cur<today&&(!s.stoppedOn||cur<s.stoppedOn)&&!have.has(cur))miss.push(cur);
    miss.forEach(m=>{const t=seriesMaterialize(s.id,m);if(t){t.missed=m;t.notified=true;n++;}});
    s.seen=yest;
  });
  seriesSyncAll();
  return n;
}
function calAddTask(t){
  const today=calToday();let date=String(t.date||"");if(!calParse(date))date="";
  const day=date||today,lim=tasksLimitCheck(day);
  if(lim){try{toast(lim);}catch(_){}return null;}
  const x={id:uid(),text:String(t.text||"Task").trim().slice(0,300)||"Task",done:false,ts:Date.now(),date:day};
  if(day<today)x.missed=day;   /* a task for a day that is already over is waiting for the review */
  if(day<=today)x.notified=true;   /* you just made it, so no "Task for today" banner about it (17 Oct) */
  const steps=Array.isArray(t.steps)&&t.steps.length?t.steps.map(s=>({id:uid(),text:String(s).slice(0,300),done:false})):null;
  if(steps)x.steps=steps;
  if(t.repeat==="weekly"){
    if(seriesArr().length>=TASK_LIM.series)toast("You already have "+TASK_LIM.series+" weekly tasks, so this one won't repeat");
    else{const s={id:uid(),text:x.text,start:day,seen:calAddDays(today,-1)};if(steps)s.steps=steps.map(q=>({id:q.id,text:q.text}));seriesArr().push(s);x.seriesId=s.id;x.occ=day;x.repeat="weekly";}
  }
  tasksArr().push(x);persist();
  if($("#tasksPanel").classList.contains("show")){renderTasks();renderCalendar();}
  return x;
}

/* Notifications for the day: each event once its time arrives (all-day ones
   on first sight of the day), and one summary when scheduled tasks land in
   today's list. Called from the live heartbeat and at boot. */
function calTick(){
  try{
    const today=calToday(),now=new Date(),hm=calPad(now.getHours())+":"+calPad(now.getMinutes());
    let ch=false;
    /* Day rollover (first, so the day summary covers today's all-day events before they get their own banner): tasksDayEnd() (below) deletes only what the two settings allow. */
    const v2=tasksMigrateV2();if(seriesSyncAll())ch=true;
    if(state.settings.tasksDay!==today||v2){
      if(state.settings.tasksDay&&state.settings.tasksDay!==today&&tasksDayEnd(state.settings.tasksDay,today)&&$("#tasksPanel").classList.contains("show"))renderTasks();
      const newMiss=tasksMarkMissed(today),was=state.settings.tasksDay;
      state.settings.tasksDay=today;ch=true;
      if($("#tasksPanel").classList.contains("show")){if(calSelected===was)calSelected=today;try{renderTasks();renderCalendar();}catch(_){}}
      calDaySummary(today);
      const pend=tasksMissedList().length;
      if(newMiss>0&&pend>0)pbQueueNotify("cal","info",pend+" task"+(pend===1?"":"s")+" not done","Move them to another day, or let them go. Nothing is deleted.",[{label:"Review",fn:()=>{document.querySelectorAll(".overlay.show").forEach(o=>o.classList.remove("show"));const m0=tasksMissedList()[0];calSelected=(m0&&m0.missed)||today;calCursor=calParse(calSelected)||new Date();openTasks("cal");}}]);
      try{tasksArchiveOld(false);}catch(_){}
    }
    calEvents().forEach(e=>{
      if(calRepeatOf(e)){      /* a series: once per day, remembered in notifiedOn */
        if(e.notifiedOn===today||!calEventOccursOn(e,today)||(e.time&&e.time>hm))return;
        e.notifiedOn=today;ch=true;
        pbQueueNotify("cal","ok",(e.time?calTime12(e.time)+" · ":"Today · ")+e.title,e.note||"From your calendar");
        return;
      }
      if(e.notified||e.date!==today)return;
      if(e.time&&e.time>hm)return;
      e.notified=true;ch=true;
      pbQueueNotify("cal","ok",(e.time?calTime12(e.time)+" · ":"Today · ")+e.title,e.note||"From your calendar");
    });
    /* past events that were never seen (app closed): mark them so they don't fire days late */
    calEvents().forEach(e=>{if(!calRepeatOf(e)&&!e.notified&&e.date<today){e.notified=true;ch=true;}});
    /* Scheduled tasks: each one is announced once, the first time its day is seen. */
    const due=tasksArr().filter(t=>t.date===today&&!t.done&&!t.missed&&!t.stopped&&!t.notified);
    if(due.length){
      due.forEach(t=>{t.notified=true;});ch=true;
      if(due.length===1)pbQueueNotify("cal","ok","Task for today: "+due[0].text,due[0].date<today?"Scheduled for "+calLongDate(due[0].date):"From your calendar");
      else pbQueueNotify("cal","ok",due.length+" tasks for today",due.slice(0,3).map(t=>t.text).join(", ")+(due.length>3?"…":""));
    }
    if(ch){if(typeof pbHistQuiet==="function")pbHistQuiet(persist);else persist();}
  }catch(e){}
}
/* First time Parts Bin is open on a new day: ONE blue banner with what the day holds and buttons
   to jump straight to the task list or the calendar (17 Oct 2026). The tasks and all-day
   events it covers are marked as announced, so they don't get their own banners as well. Events
   with a time still get their own banner when the time comes. */
function calDaySummary(today){
  const tks=tasksDueToday().filter(t=>!t.done),evs=calEventsOn(today);
  if(!tks.length&&!evs.length)return;
  const n=(c,w)=>c+" "+w+(c===1?"":"s");
  const title=tks.length&&evs.length?"You have "+n(tks.length,"task")+" and "+n(evs.length,"event")+" today":tks.length?"You have "+n(tks.length,"task")+" today":"You have "+n(evs.length,"event")+" today";
  const names=evs.map(e=>(e.time?calTime12(e.time)+" ":"")+e.title).concat(tks.map(t=>t.text));
  const msg=names.slice(0,3).join(", ")+(names.length>3?" and "+(names.length-3)+" more":"");
  const acts=[];
  acts.push({label:"Jump to calendar",fn:()=>{calSelected=today;calCursor=new Date();openTasks("cal");}});   /* the Tasks tab is gone (Nov 2026): tasks live in the calendar */
  tks.forEach(t=>{if(t.date)t.notified=true;});
  evs.forEach(e=>{if(e.time)return;const o=calEvents().find(x=>x.id===e.id);if(!o)return;if(calRepeatOf(o))o.notifiedOn=today;else o.notified=true;});
  pbQueueNotify("cal","info",title,msg,acts);
}
/* The day `ended` is over (today is a later day). Unfinished tasks are never deleted.
   tasksAutoClear ("Delete completed tasks after the day ends"): completed tasks of the
   day that ended go. tasksAutoClearOld (Settings, off by default, needs the first one):
   completed tasks of every earlier day go too. Completed tasks of today or later days stay.
   Returns how many were deleted. */
function tasksDayEnd(ended,today){
  if(!state.settings.tasksAutoClear)return 0;
  const old=!!state.settings.tasksAutoClearOld,before=tasksArr().length;
  state.settings.tasks=tasksArr().filter(t=>{
    if(!t.done)return true;
    const d=taskDay(t)||ended;            /* undated, ticked before 5.0.2: it was in the ended day's list */
    if(d===ended||(old&&d<today)){
      /* the weekly rule remembers this week is dealt with, or it would be made again as "not done" */
      const s=t.seriesId&&seriesArr().find(q=>q.id===t.seriesId);
      if(s&&t.occ&&(!s.seen||t.occ>s.seen))s.seen=t.occ;
      return false;
    }
    return true;
  });
  return before-tasksArr().length;
}
/* a real clock time, 00:00 to 23:59 (25:99 used to be accepted and shown as 1:99 pm) */
function calTimeValid(t){return /^([01]?\d|2[0-3]):[0-5]\d$/.test(String(t||""));}
function calAddEvent(ev){
  if(ev&&ev.time&&!calTimeValid(ev.time))ev.time="";
  const e={id:uid(),date:String(ev.date||calToday()),time:String(ev.time||"").slice(0,5),title:String(ev.title||"Event").trim(),note:String(ev.note||"").trim()};
  if(!calParse(e.date))e.date=calToday();
  if(CAL_REPEATS.includes(ev.repeat))e.repeat=ev.repeat;
  if(CAL_COLORS[ev.color]&&ev.color!=="blue")e.color=ev.color;
  calEvents().push(e);persist();
  if($("#tasksPanel").classList.contains("show"))renderCalendar();
  return e;
}
function calDeleteEvent(id){
  const list=calEvents(),i=list.findIndex(e=>e.id===id);if(i<0)return null;
  const [e]=list.splice(i,1);persist();
  if($("#tasksPanel").classList.contains("show"))renderCalendar();
  return e;
}
/* Find an event by id, or by title (and date if given), for the assistant. */
function calFindEvent(q,date){
  const n=String(q||"").trim().toLowerCase();if(!n)return null;
  const list=calEvents();
  return list.find(e=>e.id===q)||list.find(e=>e.title.toLowerCase()===n&&(!date||e.date===date))||list.find(e=>e.title.toLowerCase().includes(n)&&(!date||e.date===date))||null;
}
/* What the assistant is shown: a week back, two months ahead. */
function calEventsForAI(){
  const now=new Date();const from=new Date(now);from.setDate(from.getDate()-7);const to=new Date(now);to.setDate(to.getDate()+62);
  const fk=calKey(from),tk=calKey(to);
  const seen=new Set();   /* a repeating event is listed ONCE (the assistant is told it repeats), not once per date */
  return calEventsBetween(fk,tk,400).sort((a,b)=>(a.date+(a.time||"")).localeCompare(b.date+(b.time||""))).filter(e=>{if(!calRepeatOf(e))return true;if(seen.has(e.id))return false;seen.add(e.id);return true;}).slice(0,80);
}

/* ---------- panel state ---------- */
let tasksView="cal", calCursor=new Date(), calSelected=calToday();

function taskBadge(x){
  if(!x.date)return "";
  const today=calToday();
  const when=x.date===today?"Today":(x.date<today?"From "+calLongDate(x.date):calLongDate(x.date));
  return `<span class="task-when${x.date<today&&!x.done?" late":""}">${esc(when)}${x.repeat==="weekly"?" · weekly":""}</span>`;
}
function renderTasks(){
  const el=$("#tasksList");if(!el)return;
  const t=tasksDueToday();
  const today=calToday(),later=tasksArr().filter(x=>x.done?taskDay(x)>today:(x.date&&x.date>today)).length;   /* only days still to come, never past days */
  el.innerHTML=t.length
    ? t.map(x=>`<div class="task-row${x.done?" done":""}" data-id="${x.id}" tabindex="0"><button class="task-check" data-tg="${x.id}" title="${x.done?"Mark as not done":"Mark as done"}" aria-pressed="${x.done?"true":"false"}">${x.done?ic("check"):""}</button><span class="task-txt"><span class="task-edit" data-tedit="${x.id}" title="Click to edit">${esc(x.text)}</span>${taskBadge(x)}</span><button class="task-del" data-del="${x.id}" title="Delete task">${ic("x")}</button></div>`).join("")
    : `<div class="tasks-empty"><div class="tasks-empty-ic">${ic("tasks")}</div><b>Nothing planned for today</b><span>Type a task above and press Enter, or schedule tasks for later days in the Calendar tab. Finish the lot for a little celebration.</span></div>`;
  if(later>0)el.innerHTML+=`<button type="button" class="tasks-later" id="tasksLater">${later} task${later===1?"":"s"} scheduled for later, open the calendar</button>`;
  const lb=$("#tasksLater");if(lb)lb.onclick=()=>setTasksView("cal");
  el.querySelectorAll("[data-tg]").forEach(b=>b.onclick=()=>toggleTask(b.dataset.tg));
  el.querySelectorAll("[data-del]").forEach(b=>b.onclick=e=>{e.stopPropagation();deleteTask(b.dataset.del);});
  el.querySelectorAll("[data-tedit]").forEach(sp=>sp.onclick=e=>{e.stopPropagation();taskInlineEdit(sp,sp.dataset.tedit);});
  el.querySelectorAll(".task-row").forEach(r=>r.onkeydown=e=>{
    if(e.target!==r)return;
    if(e.key===" "||e.key==="Enter"){e.preventDefault();toggleTask(r.dataset.id);}
    else if(e.key==="Delete"||e.key==="Backspace"){e.preventDefault();deleteTask(r.dataset.id);}
    else if(e.key==="ArrowDown"&&r.nextElementSibling){e.preventDefault();r.nextElementSibling.focus();}
    else if(e.key==="ArrowUp"&&r.previousElementSibling){e.preventDefault();r.previousElementSibling.focus();}
  });
  const done=t.filter(x=>x.done).length;
  $("#tasksCount").textContent=t.length?(done===t.length?"All "+t.length+" done ✓":done+" of "+t.length+" done"):"";
  const bar=$("#tasksProg");if(bar){bar.style.display=t.length?"":"none";bar.firstElementChild.style.width=(t.length?Math.round(done/t.length*100):0)+"%";}
  $("#tasksClearDone").style.display=done?"":"none";
  try{renderCalendar();}catch(_){}   /* the calendar always matches the list, even when its tab is not showing */
}
/* A finished task being reopened (un-ticked, X, moved to another day): its steps start again, so it never reads "4/4, not done".
   Only when every step was ticked, so un-ticking one step keeps the others. */
function taskStepsReset(x){if(x&&Array.isArray(x.steps)&&x.steps.length&&x.steps.every(s=>s.done))x.steps.forEach(s=>{s.done=false;});}
function toggleTask(id){
  if(taskLocked(taskPeek(id))){try{toast(TASK_LOCKED_MSG);}catch(_){}return;}
  const x=taskFind(id);if(!x)return;
  x.done=!x.done;
  if(x.done){x.doneDay=calToday();delete x.missed;delete x.stopped;}
  else{delete x.doneDay;taskStepsReset(x);if(x.date&&x.date<calToday())x.missed=x.date;}   /* un-ticking a task of an earlier day: it was not done */
  /* A weekly task is a rule now (taskSeries): ticking one week needs no copy of the next. */
  /* Confetti only when this tick finished TODAY's list (ticking another day's task in the calendar never counts). */
  const due=tasksDueToday();
  if(x.done&&due.includes(x)&&due.every(t=>t.done)){try{toast("All of today's tasks are done");}catch(_){}}
  seriesSyncAll();persist();renderTasks();
  if($("#tasksViewCal").style.display!=="none")renderCalendar();
  const row=$('#tasksList [data-id="'+x.id+'"]');if(row)row.focus();
}
function deleteTask(id){taskRemove(id);$("#taskInput").focus();}
function addTask(){
  const v=$("#taskInput").value.trim();if(!v)return;
  if(calAddTask({text:v,date:calToday()}))$("#taskInput").value="";
}

/* ---------- calendar (month grid, Monday first) ---------- */
function renderCalendar(){
  const g=$("#calGrid");if(!g)return;
  const y=calCursor.getFullYear(),m=calCursor.getMonth();
  $("#calTitle").innerHTML='<b>'+CAL_MONTHS[m]+'</b> '+y;
  const first=new Date(y,m,1),lead=(first.getDay()+6)%7;      // days from Monday before the 1st
  const start=new Date(y,m,1-lead);
  const today=calToday();
  let h="";
  for(let i=0;i<42;i++){
    const d=new Date(start.getFullYear(),start.getMonth(),start.getDate()+i);
    const k=calKey(d),other=d.getMonth()!==m,evs=calEventsOn(k),tks=calTasksOn(k);
    const dots=evs.slice(0,2).map(e=>calColorHex(e)?`<i style="background:${calColorHex(e)}"></i>`:"<i></i>").join("")+tks.slice(0,2).map(t=>'<i class="tk'+(t.done?" dn":"")+'"></i>').join("");
    h+=`<button type="button" class="cal-day${other?" other":""}${k===today?" today":""}${k===calSelected?" sel":""}" data-day="${k}" title="${esc(calLongDate(k))}${evs.length?" · "+evs.length+" event"+(evs.length===1?"":"s"):""}${tks.length?" · "+tks.length+" task"+(tks.length===1?"":"s"):""}"><span class="cal-n">${d.getDate()}</span><span class="cal-dots">${dots}</span></button>`;
  }
  g.innerHTML=h;
  g.querySelectorAll(".cal-day").forEach(b=>b.onclick=()=>{calSelected=b.dataset.day;const d=calParse(calSelected);if(d&&d.getMonth()!==m){calCursor=new Date(d.getFullYear(),d.getMonth(),1);}renderCalendar();});
  renderDayEvents();
}
let calAddKind="task",calNewColor="blue";   /* colour for the next new event; stays picked, handy for adding several holidays */
function calRenderNewColors(){const w=$("#calEvColors");if(!w)return;w.innerHTML=`<span class="cal-swlab">Colour</span>`+calSwatches("data-newcol",calNewColor);
  w.querySelectorAll("[data-newcol]").forEach(b=>b.onclick=()=>{calNewColor=b.dataset.newcol;calRenderNewColors();});}
function renderDayEvents(){
  const el=$("#calDay");if(!el)return;
  const evs=calEventsOn(calSelected),tks=calTasksOn(calSelected);
  $("#calDayTitle").textContent=(calSelected===calToday()?"Today · ":"")+calLongDate(calSelected);
  let h="";
  if(tks.length)h+=`<div class="cal-sec">Tasks for this day</div>`+tks.map(t=>`<div class="cal-task${t.done?" done":""}"><button class="task-check" data-ctg="${t.id}" title="${t.done?"Mark as not done":"Mark as done"}">${t.done?ic("check"):""}</button><span class="cal-ev-body"><span class="cal-ev-t task-edit" data-tedit="${t.id}" title="Click to edit">${esc(t.text)}</span>${!t.done&&t.date&&t.date<calSelected?`<span class="cal-ev-n">From ${esc(calLongDate(t.date))}, not ticked yet</span>`:""}${t.repeat==="weekly"?`<span class="cal-ev-n">Repeats every week</span>`:""}</span><button class="task-del" data-tkdel="${t.id}" title="Delete task">${ic("x")}</button></div>`).join("");
  if(evs.length)h+=`<div class="cal-sec">Events</div>`+evs.map(e=>`<div class="cal-ev" data-ev="${e.id}"${calColorHex(e)?` style="--evc:${calColorHex(e)}"`:""}><span class="cal-ev-time">${e.time?esc(calTime12(e.time)):"All day"}</span><span class="cal-ev-body"><span class="cal-ev-t">${esc(e.title)}</span>${calRepeatOf(e)?`<span class="cal-ev-n">Repeats ${calRepeatLabel(e.repeat)}</span>`:""}${e.note?`<span class="cal-ev-n">${esc(e.note)}</span>`:""}</span><button class="task-del" data-evdel="${e.id}" title="${calRepeatOf(e)?"Delete the whole series (every day it repeats)":"Delete event"}">${ic("x")}</button></div>`).join("");
  el.innerHTML=h||`<div class="cal-empty">Nothing on this day. Schedule a task or add an event below.</div>`;
  el.querySelectorAll("[data-evdel]").forEach(b=>b.onclick=async()=>{
    const ser=evs.find(e=>e.id===b.dataset.evdel&&calRepeatOf(e));
    /* A repeating event is one stored event: deleting it removes every day it repeats, so say so first. */
    if(ser&&!(await pbAskDelete("\""+ser.title+"\" repeats "+calRepeatLabel(ser.repeat)+" (since "+calLongDate(ser.seriesDate||ser.date)+"). Deleting it removes it from every day, not just this one.",{title:"Delete the whole series?",ok:"Delete series"})))return;
    calDeleteEvent(b.dataset.evdel);if(ser)toast("Deleted the whole repeating series");});
  el.querySelectorAll("[data-tkdel]").forEach(b=>b.onclick=()=>{state.settings.tasks=tasksArr().filter(y=>y.id!==b.dataset.tkdel);persist();renderCalendar();});
  el.querySelectorAll("[data-ctg]").forEach(b=>b.onclick=()=>{toggleTask(b.dataset.ctg);renderCalendar();});
  el.querySelectorAll("[data-tedit]").forEach(sp=>sp.onclick=()=>taskInlineEdit(sp,sp.dataset.tedit));
}
function calSyncAddKind(){
  $("#calAddKind").querySelectorAll(".segbtn").forEach(b=>b.classList.toggle("on",b.dataset.kind===calAddKind));
  const task=calAddKind==="task";
  $("#calEvTitle").placeholder=task?"Task for this day…":"New event…";
  $("#calEvTime").style.display=task?"none":"";$("#calEvNote").style.display=task?"none":"";
  $("#calTaskRepeat").style.display=task?"":"none";
  $("#calEvRepeat").style.display=task?"none":"";
  $("#calEvColors").style.display=task?"none":"";
}
/* Bug 14: edit an event in the app (the add form fills with it and its button says Save). A repeating event changes in every date. */
let calEditingEv=null;
function calStartEditEvent(id){
  const e=calEvents().find(y=>y.id===id);if(!e)return;
  calEditingEv=id;calAddKind="event";calSyncAddKind();
  $("#calEvTitle").value=e.title||"";$("#calEvTime").value=e.time||"";$("#calEvNote").value=e.note||"";$("#calEvRepeat").value=calRepeatOf(e)||"";
  calNewColor=e.color||"blue";calRenderNewColors();$("#calEvAdd").textContent="Save";$("#calEvTitle").focus();
}
function calEndEditEvent(){calEditingEv=null;const b=$("#calEvAdd");if(b)b.textContent="Add";}
function calAddFromForm(){
  const t=$("#calEvTitle").value.trim();if(!t){$("#calEvTitle").focus();return;}
  if(calEditingEv){
    const e0=calEvents().find(y=>y.id===calEditingEv),rep=e0&&calRepeatOf(e0);
    const r=calEditEvent(calEditingEv,{title:t,time:$("#calEvTime").value,note:$("#calEvNote").value,repeat:$("#calEvRepeat").value,color:calNewColor});
    toast(r?(rep?"Event saved (every date it repeats)":"Event saved"):"That event no longer exists");
    calEndEditEvent();$("#calEvTitle").value="";$("#calEvTime").value="";$("#calEvNote").value="";$("#calEvRepeat").value="";renderCalendar();return;
  }
  if(calAddKind==="task"){
    calAddTask({date:calSelected,text:t,repeat:$("#calTaskRepeatChk").checked?"weekly":""});
    $("#calTaskRepeatChk").checked=false;
    toast(calSelected===calToday()?"Task added to today":"Task scheduled for "+calLongDate(calSelected));
  }else{
    calAddEvent({date:calSelected,time:$("#calEvTime").value,title:t,note:$("#calEvNote").value,repeat:$("#calEvRepeat").value,color:calNewColor});
    toast("Event added");
  }
  $("#calEvTitle").value="";$("#calEvTime").value="";$("#calEvNote").value="";$("#calEvRepeat").value="";$("#calEvTitle").focus();
  renderCalendar();
}
function calGoToday(){calCursor=new Date();calSelected=calToday();renderCalendar();}

/* ---------- panel ---------- */
function setTasksView(v){
  v="cal";   /* Nov 2026: the Tasks tab is hidden, the panel is the calendar (the task code stays for the connector and the calendar's own lists) */
  tasksView=v;
  $("#tasksTabs").querySelectorAll(".segbtn").forEach(b=>b.classList.toggle("on",b.dataset.view===v));
  $("#tasksViewTasks").style.display=v==="tasks"?"":"none";
  $("#tasksViewCal").style.display=v==="cal"?"":"none";
  if(v==="cal"){renderCalendar();}else{renderTasks();$("#taskInput").focus();}
}
function openTasks(view){
  reviewLater=false;reviewShown=50;
  try{if(typeof aiClosePanel==="function"&&$("#aiPanel").classList.contains("show"))aiClosePanel();}catch(_){}
  $("#tasksPanel").classList.add("show");$("#tasksScrim").classList.add("show");
  setTasksView("cal");
}
function closeTasks(){ $("#tasksPanel").classList.remove("show");$("#tasksScrim").classList.remove("show"); }
/* Public entry for the Dashboard's "Upcoming" link and the new-day banner. */
window.pbOpenCalendar=function(day){ try{ if(day&&calParse(day)){calSelected=day;const d=calParse(day);calCursor=new Date(d.getFullYear(),d.getMonth(),1);} openTasks("cal"); }catch(_){} };
/* ---------- wiring ---------- */
$("#tasksBtn").innerHTML=ic("cal");
$("#tasksIcon").innerHTML=ic("cal");
$("#tasksClose").innerHTML=ic("x");
$("#tasksBtn").onclick=()=>openTasks();
$("#tasksClose").onclick=closeTasks;
$("#tasksScrim").onclick=closeTasks;
$("#taskAdd").onclick=addTask;
$("#taskInput").addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();addTask();}});
/* "Clear done" clears the done tasks in today's list only, never other days'. */
$("#tasksClearDone").onclick=()=>{const gone=new Set(tasksDueToday().filter(x=>x.done));state.settings.tasks=tasksArr().filter(x=>!gone.has(x));persist();renderTasks();};
/* Both switches (panel + Settings) set the same keys; tasksSyncClear() keeps every copy in place (no re-render, so the slide animation stays). */
function tasksSyncClear(){
  const a=!!state.settings.tasksAutoClear,o=!!state.settings.tasksAutoClearOld;
  ["#tasksAutoClear","#setTasksClear"].forEach(s=>{const e=$(s);if(e)e.checked=a;});
  const e=$("#setTasksClearOld");if(e){e.checked=o;e.disabled=!a;e.closest("label").classList.toggle("off",!a);}
}
function tasksSetClear(on){state.settings.tasksAutoClear=on;if(!state.settings.tasksDay)state.settings.tasksDay=calToday();persist();tasksSyncClear();toast(on?"Completed tasks will be deleted after their day ends":"Completed tasks are kept");}
$("#tasksAutoClear").onchange=()=>tasksSetClear($("#tasksAutoClear").checked);
if($("#setTasksClear"))$("#setTasksClear").onchange=()=>tasksSetClear($("#setTasksClear").checked);
if($("#setTasksClearOld"))$("#setTasksClearOld").onchange=()=>{state.settings.tasksAutoClearOld=$("#setTasksClearOld").checked;persist();tasksSyncClear();toast(state.settings.tasksAutoClearOld?"Completed tasks from earlier days will be deleted too":"Earlier days' completed tasks are kept");};
tasksSyncClear();
$("#tasksTabs").querySelectorAll(".segbtn").forEach(b=>b.onclick=()=>setTasksView(b.dataset.view));
$("#calPrev").innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 6l-6 6 6 6"/></svg>';
$("#calNext").innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>';
$("#calPrev").onclick=()=>{calCursor=new Date(calCursor.getFullYear(),calCursor.getMonth()-1,1);renderCalendar();};
$("#calNext").onclick=()=>{calCursor=new Date(calCursor.getFullYear(),calCursor.getMonth()+1,1);renderCalendar();};
$("#calToday").onclick=calGoToday;
$("#calEvAdd").onclick=calAddFromForm;
$("#calAddKind").querySelectorAll(".segbtn").forEach(b=>b.onclick=()=>{if(b.dataset.kind==="task"&&calEditingEv){calEndEditEvent();$("#calEvTitle").value="";$("#calEvTime").value="";$("#calEvNote").value="";}calAddKind=b.dataset.kind;calSyncAddKind();$("#calEvTitle").focus();});
calRenderNewColors();calSyncAddKind();
/* Boot: let the notification centre settle, then raise today's events/tasks. */
setTimeout(calTick,3500);
setInterval(calTick,20000);   /* events fire within 20 s of their time (the heartbeat also calls it) */
["calEvTitle","calEvTime","calEvNote"].forEach(id=>$("#"+id).addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();calAddFromForm();}}));
document.addEventListener("keydown",e=>{
  if(!$("#tasksPanel").classList.contains("show"))return;
  if(e.key==="Escape"){if(e.target.matches&&e.target.matches(".task-editin"))return;closeTasks();return;}
  if(tasksView==="cal"&&!e.target.matches("input,textarea,select")){
    if(e.key==="ArrowLeft"||e.key==="ArrowRight"||e.key==="ArrowUp"||e.key==="ArrowDown"){
      e.preventDefault();const d=calParse(calSelected)||new Date();
      d.setDate(d.getDate()+(e.key==="ArrowLeft"?-1:e.key==="ArrowRight"?1:e.key==="ArrowUp"?-7:7));
      calSelected=calKey(d);calCursor=new Date(d.getFullYear(),d.getMonth(),1);renderCalendar();
    }else if(e.key==="t"||e.key==="T"){calGoToday();}
  }
});

/* ---------- V5: edit / remove in place ----------
   Used by the Claude connector's change requests (js/30-claude.js), so a
   change made from Claude goes through the same data and redraw as a click. */
function tasksRefresh(){try{if($("#tasksPanel").classList.contains("show")){renderTasks();renderCalendar();}}catch(_){}}
function taskSetDate(x,k){
  if(!calParse(k))return false;
  const old=x.date||"";
  if(old&&old!==k)x.moved=(Array.isArray(x.moved)?x.moved:[]).concat(old).slice(-10);
  if(old&&old!==k&&taskLocked(x))x.missedDays=(Array.isArray(x.missedDays)?x.missedDays:[]).filter(d=>d!==old).concat(old).slice(-10);
  if(Array.isArray(x.missedDays)){x.missedDays=x.missedDays.filter(d=>d!==k);if(!x.missedDays.length)delete x.missedDays;}
  if(x.done)taskStepsReset(x);
  x.date=k;delete x.missed;delete x.stopped;x.done=false;delete x.doneDay;
  if(k<calToday()){x.missed=k;x.notified=true;}   /* a task moved to a day that is already over is "not done" there, not a silent open one */
  if(k>calToday())delete x.notified;
  return true;
}
function taskMakeWeekly(x){
  if(x.seriesId||seriesArr().length>=TASK_LIM.series)return false;
  const s={id:uid(),text:x.text,start:x.date||calToday(),seen:calAddDays(calToday(),-1)};
  if(Array.isArray(x.steps)&&x.steps.length)s.steps=x.steps.map(q=>({id:q.id,text:q.text}));
  seriesArr().push(s);x.seriesId=s.id;x.occ=s.start;x.repeat="weekly";return true;
}
function seriesStopAfter(x){const s=seriesArr().find(q=>q.id===x.seriesId);if(s)s.stoppedOn=calAddDays(x.occ||x.date||calToday(),7);delete x.repeat;return !!s;}
/* 19 Dec (bug 15): renaming a weekly task, or adding / removing / renaming its steps, also changes the weekly rule from this week on,
   so next week's copy matches (a past week's copy stays as it was). */
function seriesSyncText(x){
  const s=x&&x.seriesId&&seriesArr().find(q=>q.id===x.seriesId);if(!s)return;
  if(!((x.occ||x.date||"")>=calToday()||(x.occ||x.date||"")>=seriesCurOf(s)))return;
  s.text=x.text;const st=(Array.isArray(x.steps)?x.steps:[]).map(q=>({id:q.id,text:q.text}));
  if(st.length)s.steps=st;else delete s.steps;
}
function taskEdit(id,p){
  const x=taskFind(id);if(!x)return null;
  if(p.text!=null&&String(p.text).trim())x.text=String(p.text).trim();
  if(p.date!==undefined){if(p.date&&calParse(p.date)){if(p.date!==x.date)taskSetDate(x,String(p.date));}else if(!p.date)x.date=calToday();}
  if(p.repeat!==undefined){
    if(p.repeat==="weekly"&&!x.seriesId)taskMakeWeekly(x);
    else if(p.repeat!=="weekly"&&x.seriesId)seriesStopAfter(x);
  }
  if(p.stopRepeat&&x.seriesId)seriesStopAfter(x);
  if(p.status!==undefined){
    if(x.done)taskStepsReset(x);
    if(p.status==="open"){delete x.missed;delete x.stopped;x.done=false;delete x.doneDay;}
    else if(p.status==="missed"){x.done=false;delete x.doneDay;delete x.stopped;x.missed=x.date||calToday();}
    else if(p.status==="stopped"){x.done=false;delete x.doneDay;delete x.missed;x.stopped=true;}
  }
  seriesSyncText(x);seriesSyncAll();persist();tasksRefresh();return x;
}
/* X on a task: "not done". Pressing it again undoes that (and "never"). Only today and earlier can be marked. */
function taskMiss(id){
  const x=taskFind(id);if(!x)return;
  if(taskLocked(x)){delete x.missed;delete x.stopped;}
  else{if(x.date&&x.date>calToday()){toast("That task is not due yet. Move it to another day, or delete it.");return;}
    if(x.done)taskStepsReset(x);
    x.done=false;delete x.doneDay;x.missed=x.date||calToday();}
  seriesSyncAll();persist();tasksRefresh();
}
function taskReschedule(ids,k){let n=0;ids.forEach(id=>{const x=taskFind(id);if(x&&taskSetDate(x,k))n++;});if(n){seriesSyncAll();persist();tasksRefresh();}return n;}
function taskNever(ids){let n=0;ids.forEach(id=>{const x=taskFind(id);if(!x)return;x.stopped=true;delete x.missed;x.done=false;delete x.doneDay;n++;});if(n){seriesSyncAll();persist();tasksRefresh();}return n;}
/* Edit a task's text in place (Tasks list and calendar day). Enter or clicking away saves, Esc cancels,
   an empty box keeps the old text. Works for any day, past ones included (18 Oct). */
function taskInlineEdit(span,id){
  const t=taskPeek(id);if(!t||span.querySelector("input"))return;
  const inp=document.createElement("input");inp.type="text";inp.className="task-editin";inp.value=t.text;inp.maxLength=300;
  span.textContent="";span.appendChild(inp);inp.focus();inp.select();
  let done=false;
  const finish=save=>{if(done)return;done=true;const v=inp.value.trim();
    if(save&&v&&v!==t.text)taskEdit(id,{text:v});else{renderTasks();}};
  inp.onkeydown=e=>{e.stopPropagation();if(e.key==="Enter"){e.preventDefault();finish(true);}else if(e.key==="Escape"){e.preventDefault();finish(false);}};
  inp.onclick=e=>e.stopPropagation();
  inp.onblur=()=>finish(true);
}
/* Delete. A weekly task's single week is skipped instead (the rule would only put it back), a real delete needs the series stopped. */
function taskRemove(id){
  const x=taskPeek(id);if(!x)return null;
  if(x.virtual||(x.seriesId&&(x.occ||x.date)>=calToday())){
    const r=taskFind(id);r.stopped=true;delete r.missed;r.done=false;delete r.doneDay;seriesSyncAll();persist();tasksRefresh();
    try{toast("Skipped this week. The task still repeats.");}catch(_){}
    return r;
  }
  const list=tasksArr(),i=list.findIndex(y=>y.id===id);if(i<0)return null;const [t]=list.splice(i,1);persist();tasksRefresh();return t;
}
function calEditEvent(id,p){
  const e=calEvents().find(y=>y.id===id);if(!e)return null;
  if(p.title!=null&&String(p.title).trim())e.title=String(p.title).trim();
  if(p.date!=null&&calParse(p.date))e.date=String(p.date);
  if(p.time!==undefined)e.time=/^\d{1,2}:\d{2}$/.test(String(p.time||""))?String(p.time).padStart(5,"0"):"";
  if(p.note!==undefined)e.note=String(p.note||"").trim();
  if(p.color!==undefined){if(CAL_COLORS[p.color]&&p.color!=="blue")e.color=p.color;else delete e.color;}
  if(p.repeat!==undefined){if(CAL_REPEATS.includes(p.repeat))e.repeat=p.repeat;else delete e.repeat;delete e.notifiedOn;}
  if(p.date!=null||p.time!==undefined){delete e.notified;delete e.notifiedOn;}
  persist();tasksRefresh();return e;
}

/* ---------- Dec 2026: "not done" review, move pop-up ---------- */
let reviewLater=false,reviewShown=50;const reviewSel=new Set();
function taskShortDay(k){const d=calParse(k);return d?CAL_DAYS[(d.getDay()+6)%7].slice(0,3)+" "+d.getDate()+" "+CAL_MONTHS[d.getMonth()].slice(0,3):k;}
/* A small box: Tomorrow / In a week / any later day, plus extra buttons. Resolves {date} or {action}, or null when cancelled. */
function pbDayPick(title,extras){
  return new Promise(res=>{
    const tm=calAddDays(calToday(),1),wk=calAddDays(calToday(),7),ov=document.createElement("div");
    ov.className="rs-ov";
    ov.innerHTML='<div class="rs-box" role="dialog" aria-modal="true" aria-label="Move task"><h3>'+esc(title)+'</h3><div class="rs-quick"><button type="button" data-d="'+tm+'">Tomorrow</button><button type="button" data-d="'+wk+'">In a week</button></div><div class="rs-date"><input type="date" min="'+tm+'" value="'+tm+'" aria-label="Day"><button type="button" class="rs-go">Move</button></div>'+(extras||[]).map(e=>'<button type="button" class="rs-x'+(e.danger?" danger":"")+'" data-a="'+e.key+'">'+esc(e.label)+'</button>').join("")+'<button type="button" class="rs-cancel">Cancel</button></div>';
    document.body.appendChild(ov);
    const end=v=>{ov.remove();document.removeEventListener("keydown",kd,true);res(v);};
    const kd=e=>{if(e.key==="Escape"){e.preventDefault();e.stopPropagation();end(null);}};
    document.addEventListener("keydown",kd,true);
    ov.onclick=e=>{
      if(e.target===ov)return end(null);
      const b=e.target.closest("button");if(!b)return;
      if(b.dataset.d)return end({date:b.dataset.d});
      if(b.dataset.a)return end({action:b.dataset.a});
      if(b.classList.contains("rs-cancel"))return end(null);
      if(b.classList.contains("rs-go")){const v=ov.querySelector("input").value;if(!calParse(v)||v<tm){toast("Pick tomorrow or a later day");return;}end({date:v});}
    };
    ov.querySelector(".rs-go").focus();
  });
}
async function taskOpenMove(id){
  const x=taskPeek(id);if(!x)return;
  const ex=[];if(x.seriesId&&seriesArr().some(s=>s.id===x.seriesId))ex.push({key:"stoprep",label:"Stop repeating every week"});
  ex.push({key:"del",label:x.seriesId?"Skip this week":"Delete this task",danger:true});
  const r=await pbDayPick("Move \u201c"+String(x.text).slice(0,60)+"\u201d",ex);if(!r)return;
  if(r.date){taskReschedule([id],r.date);toast("Moved to "+calLongDate(r.date));}
  else if(r.action==="stoprep"){const t=taskFind(id);if(t&&seriesStopAfter(t)){persist();tasksRefresh();toast("It won't repeat after this week");}}
  else if(r.action==="del"){if(x.seriesId||await pbAskDelete("Delete this task?",{ok:"Delete"}))taskRemove(id);}
}
/* 10 Dec 2026: the "not done" review column is gone. A task that was not done is simply
   marked on its own day, and its row there has Reschedule. */
/* the red bar can be closed with the X; it stays closed until there are more not-done tasks than when it was closed */
let calReviewClosedAt=-1;
function renderReview(){
  let el=document.getElementById("calReview");const list=tasksMissedList(),g=document.getElementById("calGrid");
  if(list.length>calReviewClosedAt&&calReviewClosedAt>=0)calReviewClosedAt=-1;
  /* 19 Dec: the red "not done" bar was removed at the user's request; not-done tasks are still shown on their own days */
  if(true){if(el)el.remove();return;}
  if(!list.length||!g||calReviewClosedAt>=0){if(el)el.remove();return;}
  if(!el){el=document.createElement("div");el.id="calReview";g.parentNode.insertBefore(el,g);}
  el.style.cssText="display:flex;align-items:center;gap:10px;margin:0 0 8px;padding:6px 10px;border-radius:8px;background:rgba(239,68,68,.12);font-size:12px";
  el.innerHTML="<span style='flex:1'>"+list.length+" task"+(list.length===1?"":"s")+" not done</span><button type='button' class='btn-ghost' id='calReviewGo'>Show next</button><button type='button' id='calReviewX' title='Hide this' aria-label='Hide this bar' style='background:none;border:0;box-shadow:none;padding:0 4px;min-width:0;width:auto;height:auto;color:var(--mut);font-size:15px;line-height:1;cursor:pointer;opacity:.7'>\u2715</button>";
  el.querySelector("#calReviewGo").onclick=calGoNotDone;
  el.querySelector("#calReviewX").onclick=()=>{calReviewClosedAt=tasksMissedList().length;el.remove();};
}
/* Jump to the next day that has a not-done task (oldest first), so each one can be rescheduled or let go. */
function calGoNotDone(){
  const days=[...new Set(tasksMissedList().map(t=>t.missed).filter(Boolean))].sort();if(!days.length)return;
  const i=days.indexOf(calSelected),k=days[i>=0?(i+1)%days.length:0];
  calSelected=k;const d=calParse(k);if(d)calCursor=new Date(d.getFullYear(),d.getMonth(),1);renderCalendar();
}

/* ---------- Dec 2026: old finished tasks move to a history in IndexedDB, never into the 5 MB settings ----------
   Done and "never" tasks older than 60 days (older than a week when the task list is full) are kept there, one record per month.
   The history is part of every backup. It holds up to 200,000 tasks; when full, nothing is deleted, old tasks just stay where they are. */
const TASK_ARCH_CAP=200000;
let taskArchBusy=false;
function taskArchDB(){return new Promise((res,rej)=>{const r=indexedDB.open("pb_taskarch",1);r.onupgradeneeded=()=>r.result.createObjectStore("m",{keyPath:"k"});r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);});}
function taskArchTx(db,mode,fn){return new Promise((res,rej)=>{const tx=db.transaction("m",mode);let rq;try{rq=fn(tx.objectStore("m"));}catch(e){rej(e);return;}tx.oncomplete=()=>res(rq&&rq.result);tx.onerror=()=>rej(tx.error);tx.onabort=()=>rej(tx.error);});}
window.pbTaskArchiveRead=async function(){const db=await taskArchDB();try{return (await taskArchTx(db,"readonly",st=>st.getAll()))||[];}finally{db.close();}};
window.pbTaskArchiveWrite=async function(arr){const db=await taskArchDB();try{await taskArchTx(db,"readwrite",st=>st.clear());for(const r of (arr||[]))if(r&&r.k)await taskArchTx(db,"readwrite",st=>st.put(r));}finally{db.close();}};
async function tasksArchiveOld(force){
  if(taskArchBusy)return;
  const a=tasksArr();if(!force&&a.length<600)return;
  const cutoff=calAddDays(calToday(),force?-7:-60);
  const old=a.filter(t=>(t.done||t.stopped)&&((taskKeyDay(t)||t.date||"")<cutoff));
  if(!old.length)return;
  if((state.settings.taskArchiveCount||0)+old.length>TASK_ARCH_CAP){console.warn("task history is full");return;}
  taskArchBusy=true;
  try{
    const db=await taskArchDB(),by=new Map();
    old.forEach(t=>{const k=(taskKeyDay(t)||t.date||"0000-00").slice(0,7);let z=by.get(k);if(!z)by.set(k,z=[]);z.push(t);});
    try{
      for(const [k,list] of by){
        const cur=await taskArchTx(db,"readonly",st=>st.get(k)),rec=cur||{k:k,tasks:[]},have=new Set(rec.tasks.map(t=>t.id));
        list.forEach(t=>{if(!have.has(t.id))rec.tasks.push(t);});
        await taskArchTx(db,"readwrite",st=>st.put(rec));
      }
    }finally{db.close();}
    const gone=new Set(old.map(t=>t.id));   /* removed from the settings only after every month is safely written */
    state.settings.tasks=tasksArr().filter(t=>!gone.has(t.id));
    state.settings.taskArchiveCount=(state.settings.taskArchiveCount||0)+old.length;
    persist();tasksRefresh();
  }catch(e){console.warn("task history",e);}
  finally{taskArchBusy=false;}
}
