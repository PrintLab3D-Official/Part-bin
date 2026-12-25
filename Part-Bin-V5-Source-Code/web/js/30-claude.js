/* =====================================================================
   Parts Bin, Claude connector, app side (V5)
   ---------------------------------------------------------------------
   Setting: Settings → AI assistant → "Let Claude connect to Parts Bin"
   (state.settings.claudeLink, OFF by default). Off = the folder below
   doesn't exist and the connector says so.

   Folder (resolved in Rust, never by the page):
     Windows  %LOCALAPPDATA%\com.printlab3d.partsbin\claude\
     Linux    ~/.local/share/com.printlab3d.partsbin/claude/
     macOS    ~/Library/Application Support/com.printlab3d.partsbin/claude/
   • inventory.json  written ~1 s after any change. Built ONLY from the
                     allow-lists below, never a copy of settings, so the API
                     key, chats, assistant memory/instructions, PIN, photos and
                     order tracking numbers can never end up in it.
   • inbox/          change requests from the connector. Polled every 2 s
                     while the app is open (and unlocked); anything waiting
                     when the app was closed is applied at the next launch.
   • results/        one answer per request.
   Every change goes through the app's own functions (nextPartId, placeItem,
   calAddTask, persist…), so validation, the recovery snapshot, stock alerts
   and this export all run exactly as for a click. Each one is logged in
   "Changes by Claude" with Undo; deleting a part, task or event waits for
   the user's OK here in the app.
   ===================================================================== */
const CL_SCHEMA=1;
let clExportT=null,clPollT=null,clAliveAt=0,clAppVersion="";
const clInv=()=>window.__TAURI__&&window.__TAURI__.core&&window.__TAURI__.core.invoke;
/* V5: the connection also needs Online mode (js/32-online.js); edits need "Allow Claude to edit". */
function clOn(){return !!state.settings.claudeLink&&(typeof pbOnlineOn!=="function"||pbOnlineOn())&&!!clInv()&&!window.__pbHalt;}
function clLog(){if(!Array.isArray(state.settings.claudeLog))state.settings.claudeLog=[];return state.settings.claudeLog;}
try{window.__TAURI__&&window.__TAURI__.app&&window.__TAURI__.app.getVersion().then(v=>clAppVersion=v).catch(()=>{});}catch(_){}

/* ---------- export (allow-list only) ---------- */
function clStock(it){return Number(it.qty)===0?"out":(isLow(it)?"low":"in");}
function clCompOf(it){
  const p=findPlacement(it.id);if(!p)return null;
  const c=state.compartments.find(x=>x.id===p.compId);if(!c)return null;
  /* V5.1 (additive): section (1..sections; null for a simple unit), sections, and the full where text. */
  return {id:c.id,name:String(c.name||""),cell:p.idx>=0?compCellName(c,p.idx):null,section:p.idx>=0?(p.section||1):null,sections:compSecs(c),where:compartmentOf(it.id)};
}
function clPart(it){
  const o={partId:it.partId||"",type:it.type||"components",typeLabel:(TYPES[it.type]||TYPES.components).one,
    name:String(it.name||""),value:it.value||"",package:it.package||"",mfr:it.mfr||"",mpn:it.mpn||"",
    originalId:String(it.lcsc||""),originalIds:(typeof itemOrigIds==="function"?itemOrigIds(it):[]).map(x=>({company:(typeof companyName==="function"&&companyName(x.co))||"",id:x.id})),barcode:it.code||"",qty:Number(it.qty)||0,low:Number(it.low)||0,stock:clStock(it),
    compartment:clCompOf(it),location:it.loc||"",price:Number(it.price)||0,perPack:Number(it.perPack)||0,
    buyLink:/^https?:\/\//i.test(it.link||"")?it.link:"",notes:it.notes||""};
  if(it.type==="filament"){
    o.filament={material:it.material||"",diameter:it.dia||"",color:it.color||"",colorName:it.colorName||"",weight:it.weight||""};
    if(typeof pbSpoolView==="function"){const v=pbSpoolView(it);o.filament.spools=v.list.filter(x=>!x.done).sort((a,b)=>a.n-b.n).map(x=>({spool:x.n,grams:x.g,inUse:x.id===v.on}));}
  }
  return o;
}
function clExport(){
  const byId={};state.items.forEach(i=>byId[i.id]=i);
  return {
    schema:CL_SCHEMA,app:"Parts Bin",appVersion:clAppVersion,exportedAt:new Date().toISOString(),currency:state.settings.currency||"$",
    permissions:{edit:!!state.settings.claudeEdit},
    display:{showValue:!state.settings.hideValue},
    parts:state.items.map(clPart),
    compartments:state.compartments.map(c=>({id:c.id,name:String(c.name||""),kind:c.kind||"",mode:compMode(c),rows:c.rows||1,cols:c.cols||1,location:c.loc||"",sections:compSecs(c),
      /* partId = the first part (as before); parts = every part with its section (V5.1). */
      cells:(c.cells||[]).map((cell,i)=>{const ps=cellParts(cell).filter(p=>byId[p.itemId]).map(p=>({partId:byId[p.itemId].partId,section:p.section||1}));return {index:i+1,label:compCellName(c,i),partId:ps.length?ps[0].partId:null,parts:ps};}).filter(x=>x.partId||!/^#\d+$/.test(x.label)),
      simpleParts:state.items.filter(i=>i.comp===c.id).map(i=>i.partId)})),
    projects:state.projects.map(p=>({id:p.id,name:String(p.name||""),desc:p.desc||"",location:p.loc||"",archived:!!p.archived,
      parts:(p.components||[]).map(c=>{const it=byId[c.id];return {partId:it?it.partId:null,name:it?it.name:"(deleted part)",qtyNeeded:Number(c.qty)||1,qtyHave:it?Number(it.qty)||0:0};}),
      checklist:(p.checklist||[]).map((x,i)=>({step:i+1,text:String(x.text||""),done:!!x.done}))})),
    orders:state.orders.map(o=>({id:o.id,name:String(o.name||""),status:o.status||"pending",expected:o.exp||"",created:o.created?new Date(o.created).toISOString():"",
      arrivedAt:o.arrivedAt?new Date(o.arrivedAt).toISOString():"",archived:!!o.archived,
      lines:orderLines(o).map(l=>{const c=l.comp&&state.compartments.find(x=>x.id===l.comp);return {name:String(l.name||""),type:l.type||"components",qty:Number(l.qty)||1,price:Number(l.price)||0,
        originalId:String(l.lcsc||""),value:l.value||"",package:l.package||"",mfr:l.mfr||"",mpn:l.mpn||"",compartment:c?c.name:(()=>{const ex=orderLineExisting(l);const pc=ex&&clCompOf(ex);return pc?(pc.name||""):"";})()};})})),
    /* day = the day the task belongs to (5.0.2): open ones = their date, or today once due/undated; done ones = their
       date, or the day they were ticked if later; "" = done before 5.0.2 with no date (day unknown). */
    tasks:clTasksOut(),
    taskSeries:seriesArr().slice(0,500).map(s=>({id:s.id,text:String(s.text||""),start:s.start||"",stoppedOn:s.stoppedOn||""})),
    events:calEvents().map(e=>({id:e.id,date:e.date||"",time:e.time||"",title:String(e.title||""),note:e.note||"",repeat:e.repeat||"",color:e.color||""}))
  };
}
/* Tasks for Claude: 60 days back to a year ahead, plus everything open or not done (max 2000). A task belongs to ONE day now
   (no roll-forward): status = open | done | missed (not done, waiting for the user) | stopped (never rescheduled). */
function clTasksOut(){
  const td=calToday(),lo=calAddDays(td,-60),hi=calAddDays(td,365);
  const keep=tasksArr().filter(t=>{if(taskDormant(t))return false;const st=taskStatus(t);if(st==="missed"||st==="open")return true;const d=taskKeyDay(t)||"";return d>=lo&&d<=hi;});
  keep.sort((a,b)=>{const x=taskStatus(a)==="done"?1:0,y=taskStatus(b)==="done"?1:0;return x-y;});
  return keep.slice(0,2000).map(t=>{const st=taskStatus(t),day=taskKeyDay(t)||"";
    const o={id:t.id,text:String(t.text||""),done:!!t.done,status:st,date:t.date||"",repeat:t.repeat||(t.seriesId?"weekly":""),day,doneOn:t.done?t.doneDay||"":""},L=clSteps(t);
    if(t.missed&&!t.done)o.missedOn=t.missed;if(t.moved&&t.moved.length)o.moved=t.moved.slice(-5);if(t.seriesId){o.seriesId=t.seriesId;o.occ=t.occ||"";}
    if(L.length){o.checklist=L.map(x=>({id:x.id,text:String(x.text||""),done:!!x.done}));o.progress=L.filter(x=>x.done).length+"/"+L.length;}return o;});
}
async function clWrite(name,obj){const inv=clInv();if(!inv)return;try{await inv("claude_write",{name,json:JSON.stringify(obj,null,1)});}catch(e){console.warn("claude_write",name,e);}}
function clWriteExport(){clearTimeout(clExportT);clExportT=null;if(clOn())clWrite("inventory.json",clExport());}
/* Called from persist() (one guarded line in 01-core.js). */
function pbClaudeScheduleExport(){if(!clOn())return;clearTimeout(clExportT);clExportT=setTimeout(clWriteExport,1000);}

/* ---------- checklists inside a task (js/54-steps.js: task.steps=[{id,text,done}]) ---------- */
const clSteps=t=>Array.isArray(t&&t.steps)?t.steps:[];
/* A step is named by its id, its number (1 = first) or its text. Returns the position, or -1. */
function clTaskStep(t,ref){
  const L=clSteps(t),i=L.findIndex(x=>x.id===ref);return i>=0?i:clFindStep({checklist:L},ref);
}
const clList=v=>v===undefined||v===null?[]:(Array.isArray(v)?v:[v]);
/* [refs] -> {idx:[positions]} (no repeats) or {err} */
function clTaskSteps(t,refs){
  const idx=[];
  for(const r of refs){const i=r==null||r===""?-1:clTaskStep(t,r);if(i<0)return {err:"no checklist item \""+r+"\" in \""+t.text+"\" (use the item id, number or text from list_tasks)"};if(!idx.includes(i))idx.push(i);}
  return {idx};
}
function clNewSteps(list){
  const out=clList(list).map(x=>String(x==null?"":x).trim().slice(0,300)).filter(Boolean);
  return out.length>100?{err:"at most 100 checklist items at once"}:{texts:out};
}
const clStepData=t=>({id:t.id,done:!!t.done,progress:clSteps(t).length?clSteps(t).filter(x=>x.done).length+"/"+clSteps(t).length:"",checklist:clSteps(t).map(x=>({id:x.id,text:x.text,done:!!x.done}))});
const clStepNames=list=>list.length>3?list.length+" items":list.map(x=>"\""+x.text+"\"").join(", ");

/* ---------- applying requests ---------- */
const CL_FIELDS={name:["s",200],value:["s",80],package:["s",80],mfr:["s",120],mpn:["s",120],notes:["s",2000],link:["url"],lcsc:["s",60],code:["s",120],
  qty:["int"],low:["int"],price:["num"],perPack:["int"],material:["s",60],dia:["s",20],colorName:["s",80],weight:["s",20]};
const CL_ALIAS={originalId:"lcsc",buyLink:"link",barcode:"code",manufacturer:"mfr",diameter:"dia"};
function clClean(args,{partial}){
  const out={},bad=[];
  for(const k0 of Object.keys(args||{})){
    const k=CL_ALIAS[k0]||k0;const spec=CL_FIELDS[k];if(!spec){bad.push(k0);continue;}
    let v=args[k0];
    if(spec[0]==="s"){v=String(v==null?"":v).trim().slice(0,spec[1]);}
    else if(spec[0]==="url"){v=String(v||"").trim();if(v&&!/^https?:\/\//i.test(v))return {err:"link must start with http:// or https://"};}
    else if(spec[0]==="int"){v=Number(v);if(!Number.isFinite(v)||v<0||Math.round(v)!==v)return {err:k0+" must be a whole number 0 or more"};}
    else if(spec[0]==="num"){v=Number(v);if(!Number.isFinite(v)||v<0)return {err:k0+" must be a number 0 or more"};}
    out[k]=v;
  }
  if(bad.length)return {err:"these fields can't be set: "+bad.join(", ")+". Allowed: "+Object.keys(CL_FIELDS).join(", ")};
  if(!partial&&!out.name)return {err:"a part needs a name"};
  if(partial&&out.name==="")return {err:"name can't be empty"};
  return {data:out};
}
function clFindPart(ref){const r=String(ref||"").trim().toLowerCase();if(!r)return null;return state.items.find(i=>String(i.partId||"").toLowerCase()===r)||state.items.find(i=>i.id===ref)||null;}
function clFindComp(ref){
  /* Spaces don't count ("Drawer 6x3" finds "Drawer  6x3"). */
  const nm=v=>String(v||"").replace(/\s+/g," ").trim().toLowerCase();
  const r=nm(ref);if(!r)return null;
  const byId=state.compartments.find(c=>c.id===ref);if(byId)return byId;
  const exact=state.compartments.filter(c=>nm(c.name)===r);if(exact.length===1)return exact[0];
  const part=state.compartments.filter(c=>nm(c.name).includes(r));return part.length===1?part[0]:null;
}
/* compartment + optional cell + optional section -> placeItem() selection, or {err}.
   V5.1: a cell can hold several parts, so an occupied cell is no longer refused;
   with no section the part goes into the first empty section of that cell. */
function clPlacement(compRef,cellRef,itemId,secRef){
  if(compRef==null||compRef==="")return {sel:null};
  const c=clFindComp(compRef);if(!c)return {err:"no compartment called \""+compRef+"\" (or more than one matches). Use list_compartments."};
  if(cellRef==null||cellRef===""||compMode(c)==="simple")return {sel:{compId:c.id,idx:-1}};
  const cells=c.cells||[];let idx=-1;const s=String(cellRef).trim();
  if(/^#?\d+$/.test(s)){idx=parseInt(s.replace("#",""),10)-1;}
  else idx=cells.findIndex((x,i)=>compCellName(c,i).toLowerCase()===s.toLowerCase());
  const n=(c.rows||1)*(c.cols||1);
  if(idx<0||idx>=n)return {err:"\""+c.name+"\" has no cell \""+cellRef+"\""};
  const ns=compSecs(c);let section;
  if(secRef!=null&&secRef!==""){section=parseInt(String(secRef).replace(/^section\s*/i,""),10);if(!(section>=1&&section<=ns))return {err:"\""+c.name+"\" has "+ns+" section"+(ns===1?"":"s")+" per cell, so there is no section "+secRef};}
  return {sel:{compId:c.id,idx,section}};
}
/* Other parts in the same cell and section, for the reply text. */
function clSharing(itemId){
  const p=findPlacement(itemId);if(!p||p.idx<0)return "";
  const c=state.compartments.find(x=>x.id===p.compId);
  const o=cellParts(c.cells[p.idx]).filter(x=>x.itemId!==itemId&&x.section===p.section).map(x=>state.items.find(i=>i.id===x.itemId)).filter(Boolean);
  return o.length?" (shares that section with "+o.map(clLabel).join(", ")+")":"";
}
const clSnapPart=(it,keepImg)=>{if(!it)return null;const s=JSON.parse(JSON.stringify(it));if(!keepImg)delete s.img;s._place=findPlacement(it.id);return s;};
const clSnap=o=>o?JSON.parse(JSON.stringify(o)):null;
/* 5.0.1: v:2 entries are undone/redone from e.ch (exact copies, js/37-history.js), never from before/after. */
let clLastAdded=null;
function clAddLog(e){const L=clLog();L.unshift(Object.assign({id:uid(),ts:Date.now(),status:"applied",v:2},e));if(L.length>300)L.length=300;clLastAdded=L[0];return L[0];}
/* Exact copies of the newest changes are kept up to ~1.2 MB of text (photos are stored separately); older entries
   keep their line in the list but can't be undone any more. */
function clLogBudget(){let n=0;clLog().forEach(e=>{if(!e.ch)return;n+=pbhSize(e.ch);if(n>1200000){delete e.ch;e.trimmed=true;}});}
/* Record the exact change for a log entry: cap = pbhCapture() taken before it was applied. */
function clAttach(e,cap){const ch=pbhDiff(cap,pbhCapture());delete e.before;delete e.after;delete e.undo;delete e.full;if(ch)e.ch=ch;else e.noop=true;clLogBudget();}
const clLabel=it=>(it.partId?it.partId+" ":"")+it.name;

/* ---------- orders + projects (V5.1) ----------
   Same rules as the buttons: marking an order arrived adds its products to stock
   (new parts for ones not in the library); parts put in a project are taken out of
   stock, and taking them out (or deleting the project) puts them back. Every change
   is logged with Undo, Undo also reverses the stock change. Photos are never
   touched by Claude and are kept through edits and undo. */
const clNorm=v=>String(v||"").replace(/\s+/g," ").trim().toLowerCase();
function clFindIn(list,ref){const r=clNorm(ref);if(!r)return null;const byId=list.find(x=>x.id===ref);if(byId)return byId;const ex=list.filter(x=>clNorm(x.name)===r);if(ex.length===1)return ex[0];const pt=list.filter(x=>clNorm(x.name).includes(r));return pt.length===1?pt[0]:null;}
const clOrderSnap=o=>{if(!o)return null;const s=clSnap(o);delete s.img;(s.items||[]).forEach(l=>delete l.img);return s;};
const clProjSnap=p=>{if(!p)return null;const s=clSnap(p);delete s.photos;return s;};
/* Older log entries (before 5.0.1) hold order snapshots without photos: for those, keep line photos by product name. */
function clCarryImgs(lines,old){(lines||[]).forEach(l=>{if(l.img)return;const m=(old||[]).find(o=>o&&o.img&&clNorm(o.name)===clNorm(l.name));if(m)l.img=m.img;});}
/* Which existing line each incoming line is: Original ID first, then exact name, then the same position.
   Returns an array of indexes into old (-1 = a new line). Each existing line is used once. */
function clMatchLines(inc,old){
  const map=inc.map(()=>-1),used=new Set(),oid=v=>String(v||"").trim().toLowerCase();
  const take=(i,j)=>{map[i]=j;used.add(j);};
  inc.forEach((x,i)=>{const id=oid(x&&(x.originalId!=null?x.originalId:x.lcsc));if(!id)return;const j=old.findIndex((o,k)=>!used.has(k)&&oid(o&&o.lcsc)===id);if(j>=0)take(i,j);});
  inc.forEach((x,i)=>{if(map[i]>=0)return;const n=clNorm(x&&x.name);if(!n)return;const j=old.findIndex((o,k)=>!used.has(k)&&clNorm(o&&o.name)===n);if(j>=0)take(i,j);});
  inc.forEach((x,i)=>{if(map[i]>=0)return;if(i<old.length&&!used.has(i))take(i,i);});
  return map;
}
/* Validate incoming order lines. With `old` (edit_order) they are MERGED: an incoming line that matches an
   existing one starts as a full copy of it (photo, image URL, buy link, anything else stored on the line) and
   only the fields Claude actually sent are changed. Unmatched incoming lines are new; existing lines that
   nothing matched are dropped (that is how Claude removes a line). */
function clOrderLines(lines,old){
  if(!Array.isArray(lines)||!lines.length)return {err:"an order needs at least one product line"};
  if(lines.length>300)return {err:"at most 300 lines"};
  const map=old?clMatchLines(lines,old):lines.map(()=>-1),out=[];let kept=0,added=0;
  for(const [i,x] of lines.entries()){
    const n=i+1,m=map[i]>=0?old[map[i]]:null,has=k=>x&&x[k]!=null;
    const o=m?clSnap(m):{name:"",type:"components",qty:1,price:0,loc:"",lcsc:"",link:"",img:null,comp:"",value:"",package:"",mfr:"",mpn:""};
    if(m)kept++;else added++;
    if(has("name")||!m){const name=String(x&&x.name||"").trim().slice(0,200);if(!name)return {err:"line "+n+" needs a name"};o.name=name;}
    if(has("qty")||!m){const qty=x.qty==null?1:Number(x.qty);if(!Number.isInteger(qty)||qty<1)return {err:"line "+n+": qty must be a whole number 1 or more"};o.qty=qty;}
    if(has("price")||!m){const price=x.price==null?0:Number(x.price);if(!Number.isFinite(price)||price<0)return {err:"line "+n+": price must be 0 or more"};o.price=price;}
    if(has("type")||!m){o.type=x.type&&TYPES[x.type]?x.type:(m?o.type:"components");}
    if(has("buyLink")||has("link")||!m){const link=String(x.buyLink||x.link||"").trim();if(link&&!/^https?:\/\//i.test(link))return {err:"line "+n+": link must start with http:// or https://"};o.link=link;}
    if(has("compartment")||!m){let comp="";if(x.compartment){const c=clFindComp(x.compartment);if(!c)return {err:"line "+n+": no compartment called \""+x.compartment+"\""};comp=c.id;}o.comp=comp;}
    const sv=(k,key,mx)=>{if(has(k)||!m)o[key]=String(x&&x[k]||"").trim().slice(0,mx);};
    if(has("originalId")||has("lcsc")||!m)o.lcsc=String(x.originalId||x.lcsc||"").trim().slice(0,60);
    sv("value","value",80);sv("package","package",80);sv("mfr","mfr",120);sv("mpn","mpn",120);
    out.push(o);
  }
  return {lines:out,kept,added,removed:old?old.length-kept:0};
}
/* [{partId,qty}] -> {map:{itemId:qty}} */
function clProjParts(list){
  const map={};
  for(const x of (Array.isArray(list)?list:[])){
    const it=clFindPart(x&&x.partId);if(!it)return {err:"no part "+(x&&x.partId)};
    const q=x.qty==null?1:Number(x.qty);if(!Number.isInteger(q)||q<1)return {err:it.partId+": qty must be a whole number 1 or more"};
    map[it.id]=(map[it.id]||0)+q;
  }
  return {map};
}
/* Take/return stock for a project: delta {itemId:+n taken}. Refuses if stock is short. */
function clProjStock(delta){
  for(const id in delta){const it=state.items.find(i=>i.id===id),d=delta[id];if(d>0&&(!it||Number(it.qty)<d))return {err:"not enough "+(it?clLabel(it):"stock")+" in stock: has "+(it?it.qty:0)+", the project needs "+d+" more"};}
  const applied={};
  for(const id in delta){const it=state.items.find(i=>i.id===id);if(!it||!delta[id])continue;it.qty=Math.max(0,Number(it.qty)-delta[id]);applied[id]=-delta[id];}
  return {applied};
}
const clProjComps=p=>{const m={};(p.components||[]).forEach(c=>{const id=c&&c.id||c;m[id]=(m[id]||0)+(Number(c&&c.qty)||1);});return m;};
function clFindStep(p,ref){
  const L=p.checklist||[];if(/^\d+$/.test(String(ref).trim())){const i=parseInt(ref,10)-1;return i>=0&&i<L.length?i:-1;}
  const r=clNorm(ref);let i=L.findIndex(x=>clNorm(x.text)===r);if(i>=0)return i;
  const m=L.map((x,k)=>clNorm(x.text).includes(r)?k:-1).filter(k=>k>=0);return m.length===1?m[0]:-1;
}
/* Reverse the stock/fill side effects recorded in e.undo. */
function clUndoEffects(u){
  if(!u)return;
  Object.entries(u.qty||{}).forEach(([id,d])=>{const it=state.items.find(x=>x.id===id);if(it)it.qty=Math.max(0,Number(it.qty)-d);});
  (u.fills||[]).forEach(f=>{const it=state.items.find(x=>x.id===f.id);if(it&&it[f.f]===f.v)it[f.f]=f.f==="price"?0:"";});
  (u.imgFills||[]).forEach(id=>{const it=state.items.find(x=>x.id===id);if(it)it.img=null;});
  (u.newItems||[]).forEach(id=>{unplaceItem(id);state.items=state.items.filter(x=>x.id!==id);});
}

/* Every applied change gets an exact before/after copy (e.ch) for Undo and Redo. */
function clApply(req){
  const cap=pbhCapture();clLastAdded=null;const r=clApplyOp(req),e=clLastAdded;clLastAdded=null;
  if(typeof pbSpoolsFit==="function")pbSpoolsFit();   /* spools follow a changed quantity inside the same Undo step */
  if(e&&e.status==="applied"&&e.kind!=="print")clAttach(e,cap);
  return r;
}
/* Returns {status, message, data?}. Writes nothing for pending deletes except the log. */
function clApplyOp(req){
  const op=String(req.op||""),a=req.args||{};
  const ok=(message,data)=>({status:"applied",message,data});
  const no=message=>({status:"rejected",message});
  if(!state.settings.claudeEdit)return no("Claude can look at Parts Bin but isn't allowed to change it. Ask the user to turn on Settings → Online & Claude → Allow Claude to edit.");
  switch(op){
    case "add_part":{
      const {data,err}=clClean(Object.fromEntries(Object.entries(a).filter(([k])=>!["type","compartment","cell","section","force"].includes(k))),{partial:false});if(err)return no(err);
      const type=a.type&&TYPES[a.type]?a.type:"components";
      if(!a.force&&typeof pbMatch!=="undefined"){
        const m=pbMatch.findMatch({lcsc:data.lcsc,mpn:data.mpn,value:data.value,package:data.package,name:data.name},state.items);
        if(m.item)return no("Already in the library as "+clLabel(m.item)+" (matched by "+m.method.replace("_"," ")+", qty "+m.item.qty+"). Use adjust_quantity to add stock, or send force:true to add a separate part.");
      }
      const pl=clPlacement(a.compartment,a.cell,null,a.section);if(pl.err)return no(pl.err);
      const it=Object.assign({type,name:"",qty:0,low:Number(state.settings.defLow)||0,loc:"",price:0,link:"",code:"",lcsc:"",img:null,imgFit:"cover",imgPos:"50% 50%",imgZoom:1,perPack:0,material:"",dia:"",color:"",colorName:"",weight:"",value:"",package:"",mfr:"",mpn:"",notes:""},data);
      it.id=uid();it.partId=nextPartId(type);state.items.push(it);
      if(pl.sel)placeItem(it.id,pl.sel);
      clAddLog({op,summary:"Added "+clLabel(it)+" (qty "+it.qty+")",kind:"part",ref:it.id,before:null,after:clSnapPart(it),req:req.id});
      const where=compartmentOf(it.id);
      return ok("Added "+clLabel(it)+(where?" in "+where+clSharing(it.id):""),{partId:it.partId,where:where||"not placed",compartment:clCompOf(it)});
    }
    case "update_part":{
      const it=clFindPart(a.partId);if(!it)return no("no part "+a.partId);
      const {data,err}=clClean(a.fields||{},{partial:true});if(err)return no(err);
      /* V5.1: update_part can also move the part (compartment / cell / section), same rules as move_part. */
      const moving=a.compartment!==undefined||a.cell!==undefined||a.section!==undefined;
      let pl=null;if(moving){const cur=findPlacement(it.id),cc=cur&&state.compartments.find(x=>x.id===cur.compId);
        pl=clPlacement(a.compartment!==undefined?a.compartment:(cc?cc.id:""),a.cell!==undefined?a.cell:(cur&&cur.idx>=0?String(cur.idx+1):""),it.id,a.section);if(pl.err)return no(pl.err);}
      if(!Object.keys(data).length&&!moving)return no("nothing to change");
      const before=clSnapPart(it);Object.assign(it,data);
      /* weight = the spool in use; the other spools are never touched */
      if(data.weight!==undefined&&it.type==="filament"&&String(data.weight)!==""&&typeof pbSpoolSet==="function"&&Number(it.qty)>0)pbSpoolSet(it,null,parseFloat(data.weight));
      if(moving){placeItem(it.id,pl.sel);if(pl.sel)it.loc="";}
      const where=compartmentOf(it.id)||it.loc||"not placed";
      clAddLog({op,summary:"Edited "+clLabel(it)+": "+Object.keys(data).concat(moving?["location → "+where]:[]).join(", "),kind:"part",ref:it.id,before,after:clSnapPart(it),req:req.id});
      return ok("Updated "+clLabel(it)+" ("+where+")"+(moving?clSharing(it.id):""),{partId:it.partId,where,compartment:clCompOf(it)});
    }
    case "adjust_quantity":{
      const it=clFindPart(a.partId);if(!it)return no("no part "+a.partId);
      const cur=Number(it.qty)||0;let next;
      if(a.set!=null){next=Number(a.set);}else if(a.delta!=null){next=cur+Number(a.delta);}else return no("send set or delta");
      if(!Number.isFinite(next)||Math.round(next)!==next)return no("quantity must be a whole number");
      if(next<0)return no("that would take "+clLabel(it)+" below zero (has "+cur+")");
      const before=clSnapPart(it);it.qty=next;
      clAddLog({op,summary:clLabel(it)+": qty "+cur+" → "+next,kind:"part",ref:it.id,before,after:clSnapPart(it),req:req.id});
      return ok(clLabel(it)+" now "+next,{partId:it.partId,qty:next});
    }
    case "log_print":{
      const it=clFindPart(a.partId);if(!it)return no("no part "+a.partId);
      if(it.type!=="filament")return no(clLabel(it)+" is not a filament");
      const before=clSnapPart(it),r=pbSpoolPrint(it,a.grams,a.spool,!!a.useNextSpool);
      if(r.err)return no(r.err);
      if(r.over)return no("Spool "+r.spool+" of "+clLabel(it)+" only has "+r.has+" g, "+r.over+" g short. Nothing changed. Ask the user, then send useNextSpool:true to take the rest from Spool "+r.next+".");
      const text=pbSpoolUsedText(r.used);
      clAddLog({op,summary:"Print on "+clLabel(it)+": "+text,kind:"part",ref:it.id,before,after:clSnapPart(it),req:req.id});
      return ok("Took "+text,{partId:it.partId,qty:Number(it.qty)||0,inUse:r.now});
    }
    case "set_spool":{
      const it=clFindPart(a.partId);if(!it)return no("no part "+a.partId);
      if(it.type!=="filament")return no(clLabel(it)+" is not a filament");
      if(a.grams===undefined&&!a.inUse)return no("send grams, inUse:true, or both");
      const before=clSnapPart(it),r=pbSpoolSet(it,a.spool,a.grams,!!a.inUse);if(r.err)return no(r.err);
      const what="Spool "+r.spool+(a.grams!==undefined?" set to "+r.grams+" g":"")+(a.inUse?(a.grams!==undefined?" and":"")+" now in use":"");
      clAddLog({op,summary:clLabel(it)+": "+what,kind:"part",ref:it.id,before,after:clSnapPart(it),req:req.id});
      return ok(what,{partId:it.partId,spool:r.spool,grams:r.grams});
    }
    case "move_part":{
      const it=clFindPart(a.partId);if(!it)return no("no part "+a.partId);
      const pl=clPlacement(a.compartment,a.cell,it.id,a.section);if(pl.err)return no(pl.err);
      const before=clSnapPart(it);placeItem(it.id,pl.sel);if(pl.sel)it.loc="";
      const where=compartmentOf(it.id)||"no compartment";
      clAddLog({op,summary:"Moved "+clLabel(it)+" to "+where,kind:"part",ref:it.id,before,after:clSnapPart(it),req:req.id});
      const cp=clCompOf(it);
      return ok(clLabel(it)+" is now in "+where+clSharing(it.id),{partId:it.partId,compartment:where,where,cell:cp?cp.cell:null,section:cp?cp.section:null});
    }
    case "delete_part":{
      const it=clFindPart(a.partId);if(!it)return no("no part "+a.partId);
      clAddLog({op,status:"pending",summary:"Delete "+clLabel(it)+"?",kind:"part",ref:it.id,before:null,after:null,req:req.id});
      return {status:"awaiting_confirmation",message:"Waiting for you to confirm in Parts Bin (Changes by Claude)."};
    }
    case "add_order":{
      const name=String(a.name||"").trim().slice(0,200);if(!name)return no("an order needs a name");
      if(a.expected&&!calValid(a.expected))return no("expected must be a real date written YYYY-MM-DD");
      const L=clOrderLines(a.lines);if(L.err)return no(L.err);
      const o={id:uid(),name,tracking:"",exp:a.expected||"",img:null,items:L.lines,status:"pending",created:Date.now()};
      state.orders.push(o);
      clAddLog({op,summary:"Added order \""+name+"\" ("+L.lines.length+" product"+(L.lines.length===1?"":"s")+")",kind:"order",ref:o.id,before:null,after:clOrderSnap(o),req:req.id});
      return ok("Added order \""+name+"\", nothing goes into stock until it is marked arrived",{id:o.id});
    }
    case "edit_order":{
      const o=clFindIn(state.orders,a.id||a.order);if(!o)return no("no order \""+(a.id||a.order)+"\" (or more than one matches). Use list_orders.");
      if(a.expected!==undefined&&a.expected!==""&&!calValid(a.expected))return no("expected must be a real date written YYYY-MM-DD");
      let L=null;if(a.lines!==undefined){if(o.status==="arrived")return no("\""+o.name+"\" has already arrived and its products are in stock, edit those parts instead");L=clOrderLines(a.lines,orderLines(o));if(L.err)return no(L.err);}
      if(a.name!==undefined&&!String(a.name).trim())return no("name can't be empty");
      const before=clOrderSnap(o),ch=[];
      if(a.name!==undefined){o.name=String(a.name).trim().slice(0,200);ch.push("name");}
      if(a.expected!==undefined){o.exp=a.expected||"";ch.push("expected date");}
      /* a partly checked-in order keeps o.orig (what the full order was): the edit goes into it too, like the app's own editor does */
      const ordKey=l=>String(l.name||"").trim().toLowerCase()+"|"+(l.type||"components");
      const ordSum=list=>{const m=new Map();(list||[]).forEach(l=>{const k=ordKey(l),x=m.get(k);if(x)x.qty=Number(x.qty||0)+Number(l.qty||0);else m.set(k,Object.assign({},l,{qty:Number(l.qty||0)}));});return m;};
      let got=null;if(L&&o.orig){const left=ordSum(o.items);got=[...ordSum(o.orig).values()].map(l=>{const r=left.get(ordKey(l));l.qty-=r?r.qty:0;return l;}).filter(l=>l.qty>0);}
      if(L){o.items=L.lines;["type","qty","price","loc","link"].forEach(k=>delete o[k]);
        if(got&&o.orig)o.orig=[...ordSum(got.concat(o.items.map(l=>{const c=Object.assign({},l);delete c.img;return c;}))).values()];ch.push("products ("+L.kept+" updated, "+L.added+" added, "+L.removed+" removed)");}
      if(a.archived!==undefined){o.archived=!!a.archived;ch.push(a.archived?"archived":"unarchived");}
      if(!ch.length)return no("nothing to change");
      clAddLog({op,summary:"Edited order \""+o.name+"\": "+ch.join(", "),kind:"order",ref:o.id,before,after:clOrderSnap(o),req:req.id});
      return ok("Order \""+o.name+"\" updated",{id:o.id});
    }
    case "mark_order_arrived":{
      const o=clFindIn(state.orders,a.id||a.order);if(!o)return no("no order \""+(a.id||a.order)+"\" (or more than one matches). Use list_orders.");
      if(o.status==="arrived")return ok("\""+o.name+"\" was already marked arrived",{id:o.id});
      const before=clOrderSnap(o),F=["lcsc","link","price","value","package","mfr","mpn"];
      const was={};state.items.forEach(i=>{was[i.id]={qty:Number(i.qty)||0,img:!!i.img};F.forEach(f=>was[i.id][f]=i[f]);});
      /* same path as the app's Arrived button: a part-checked-in order brings in only what is left and keeps its history */
      const unitsIn=orderUnits(o);
      if(o.orig&&typeof orderCheckInApply==="function")orderCheckInApply(o,orderLines(o).map((l,i)=>({i,qty:Number(l.qty)||1,comp:l.comp||""})));else receiveOrder(o);
      const u={qty:{},fills:[],imgFills:[],newItems:[]};
      state.items.forEach(i=>{const w=was[i.id];if(!w){u.newItems.push(i.id);return;}const d=(Number(i.qty)||0)-w.qty;if(d)u.qty[i.id]=d;F.forEach(f=>{if(!w[f]&&i[f])u.fills.push({id:i.id,f,v:i[f]});});if(!w.img&&i.img)u.imgFills.push(i.id);});
      const units=unitsIn,added=Object.keys(u.qty).map(id=>state.items.find(i=>i.id===id)).filter(Boolean).map(clLabel),made=u.newItems.map(id=>state.items.find(i=>i.id===id)).filter(Boolean).map(clLabel);
      clAddLog({op,summary:"Marked order \""+o.name+"\" arrived: "+units+" units into stock"+(made.length?" ("+made.length+" new part"+(made.length===1?"":"s")+")":""),kind:"order",ref:o.id,before,after:clOrderSnap(o),undo:u,req:req.id});
      return ok("\""+o.name+"\" arrived, "+units+" units added to stock",{id:o.id,units,toppedUp:added,newParts:made});
    }
    case "delete_order":{
      const o=clFindIn(state.orders,a.id||a.order);if(!o)return no("no order \""+(a.id||a.order)+"\"");
      clAddLog({op,status:"pending",summary:"Delete order \""+o.name+"\"?",kind:"order",ref:o.id,before:null,after:null,req:req.id});
      return {status:"awaiting_confirmation",message:"Waiting for you to confirm in Parts Bin (Changes by Claude)."};
    }
    case "add_project":{
      const name=String(a.name||"").trim().slice(0,200);if(!name)return no("a project needs a name");
      const P=clProjParts(a.parts);if(P.err)return no(P.err);
      const steps=(Array.isArray(a.checklist)?a.checklist:[]).map(t=>String(t||"").trim().slice(0,300)).filter(Boolean);
      const S=clProjStock(P.map);if(S.err)return no(S.err);
      const loc=String(a.location||"").trim().slice(0,120);if(loc&&!state.locations.some(l=>l.toLowerCase()===loc.toLowerCase()))state.locations.push(loc);
      const p={id:uid(),name,desc:String(a.desc||"").trim().slice(0,4000),loc,photos:[],components:Object.entries(P.map).map(([id,qty])=>({id,qty})),checklist:steps.map(text=>({text,done:false})),archived:false};
      state.projects.push(p);
      const n=Object.values(P.map).reduce((s,q)=>s+q,0);
      clAddLog({op,summary:"Added project \""+name+"\""+(n?" ("+n+" part"+(n===1?"":"s")+" taken from stock)":""),kind:"project",ref:p.id,before:null,after:clProjSnap(p),undo:{qty:S.applied},req:req.id});
      return ok("Added project \""+name+"\""+(n?", "+n+" part"+(n===1?"":"s")+" taken out of stock for it":""),{id:p.id});
    }
    case "edit_project":{
      const p=clFindIn(state.projects,a.id||a.project);if(!p)return no("no project \""+(a.id||a.project)+"\" (or more than one matches). Use list_projects.");
      if(a.name!==undefined&&!String(a.name).trim())return no("name can't be empty");
      const cur=clProjComps(p),next=Object.assign({},cur),ch=[];
      if(a.addParts!==undefined){const A=clProjParts(a.addParts);if(A.err)return no(A.err);for(const id in A.map)next[id]=(next[id]||0)+A.map[id];ch.push("parts added");}
      if(a.removeParts!==undefined){for(const x of (Array.isArray(a.removeParts)?a.removeParts:[])){const it=clFindPart(x&&x.partId);if(!it||!next[it.id])return no((x&&x.partId)+" isn't in this project");const q=x.qty==null?next[it.id]:Number(x.qty);if(!Number.isInteger(q)||q<1)return no("removeParts qty must be a whole number 1 or more");next[it.id]=Math.max(0,next[it.id]-q);if(!next[it.id])delete next[it.id];}ch.push("parts removed");}
      let rm=[];if(a.removeSteps!==undefined){rm=(Array.isArray(a.removeSteps)?a.removeSteps:[a.removeSteps]).map(r=>clFindStep(p,r));if(rm.some(i=>i<0))return no("couldn't find one of the steps to remove (use the step number or its text)");ch.push("steps removed");}
      const add=(Array.isArray(a.addSteps)?a.addSteps:[]).map(t=>String(t||"").trim().slice(0,300)).filter(Boolean);if(add.length)ch.push("steps added");
      /* A finished project whose parts already went back (p.partsReturned) holds no stock: editing its parts changes nothing in stock,
         unless the edit reopens it (a step is added or none left done), then everything it lists is taken out again. */
      const ret=!!p.partsReturned;let reopen=false;
      if(ret){const L=(p.checklist||[]).filter((_,i)=>!rm.includes(i)).concat(add.map(()=>({done:false})));reopen=!(L.length>0&&L.every(x=>x.done));}
      const held=ret?{}:cur,delta={};
      if(!ret||reopen)new Set([...Object.keys(held),...Object.keys(next)]).forEach(id=>{const d=(next[id]||0)-(held[id]||0);if(d)delta[id]=d;});
      const before=clProjSnap(p);
      const S=clProjStock(delta);if(S.err)return no(S.err);
      if(reopen)p.partsReturned=false;
      if(a.name!==undefined){p.name=String(a.name).trim().slice(0,200);ch.push("name");}
      if(a.desc!==undefined){p.desc=String(a.desc||"").trim().slice(0,4000);ch.push("description");}
      if(a.location!==undefined){p.loc=String(a.location||"").trim().slice(0,120);if(p.loc&&!state.locations.some(l=>l.toLowerCase()===p.loc.toLowerCase()))state.locations.push(p.loc);ch.push("location");}
      if(a.addParts!==undefined||a.removeParts!==undefined){const oldC=p.components||[];p.components=Object.entries(next).map(([id,qty])=>Object.assign({},oldC.find(c=>c&&c.id===id),{id,qty}));}
      if(rm.length){const drop=new Set(rm);p.checklist=(p.checklist||[]).filter((_,i)=>!drop.has(i));}
      if(add.length)p.checklist=(p.checklist||[]).concat(add.map(text=>({text,done:false})));
      if(a.archived!==undefined){p.archived=!!a.archived;ch.push(a.archived?"archived":"unarchived");}
      if(!ch.length)return no("nothing to change");
      const moved=Object.entries(delta).map(([id,d])=>{const it=state.items.find(i=>i.id===id);return (it?it.partId:"?")+(d>0?" −"+d+" from stock":" +"+(-d)+" back to stock");});
      clAddLog({op,summary:"Edited project \""+p.name+"\": "+ch.join(", ")+(moved.length?" ("+moved.join(", ")+")":""),kind:"project",ref:p.id,before,after:clProjSnap(p),undo:{qty:S.applied},req:req.id});
      return ok("Project \""+p.name+"\" updated"+(moved.length?", "+moved.join(", "):""),{id:p.id});
    }
    case "tick_project_step":{
      /* One step (step) or several at once (steps), one request, one log entry, one Undo. */
      const p=clFindIn(state.projects,a.id||a.project);if(!p)return no("no project \""+(a.id||a.project)+"\" (or more than one matches). Use list_projects.");
      const refs=a.steps!==undefined?(Array.isArray(a.steps)?a.steps:[a.steps]):[a.step];
      if(!refs.length||refs.some(r=>r==null||r===""))return no("say which step(s): the step number or its text");
      const idx=[];for(const r of refs){const i=clFindStep(p,r);if(i<0)return no("no step \""+r+"\" in \""+p.name+"\" (use the step number or its text)");if(!idx.includes(i))idx.push(i);}
      const want=a.done===undefined?true:!!a.done,todo=idx.filter(i=>!!p.checklist[i].done!==want);
      if(!todo.length)return ok((idx.length===1?"That step was":"Those steps were")+" already "+(want?"ticked":"not ticked"),{id:p.id});
      const before=clProjSnap(p);todo.forEach(i=>p.checklist[i].done=want);
      const allDone=p.checklist.length>0&&p.checklist.every(x=>x.done);let archived=false;
      if(want&&allDone&&!p.archived&&state.settings.autoArchive){p.archived=true;archived=true;}
      if(want&&allDone){try{celebrateProject(p.name,archived);}catch(_){}}
      if(!want&&typeof projReopen==="function")projReopen(p);
      if(want&&allDone&&typeof projReturnParts==="function")projReturnParts(p);   /* parts back only if the project's switch is on, once */
      const names=todo.map(i=>"\""+p.checklist[i].text+"\"");
      clAddLog({op,summary:(want?"Ticked ":"Un-ticked ")+(todo.length>3?todo.length+" steps":names.join(", "))+" in \""+p.name+"\""+(archived?" (all done, archived)":""),kind:"project",ref:p.id,before,after:clProjSnap(p),req:req.id});
      return ok((want?"Ticked ":"Un-ticked ")+names.join(", ")+(allDone&&want?", every step is done":""),{id:p.id,done:p.checklist.filter(x=>x.done).length,steps:p.checklist.length});
    }
    case "delete_project":{
      const p=clFindIn(state.projects,a.id||a.project);if(!p)return no("no project \""+(a.id||a.project)+"\"");
      clAddLog({op,status:"pending",summary:"Delete project \""+p.name+"\"?"+(p.partsReturned?"":p.archived?" (it is finished and archived, so its parts stay used)":" (its parts go back into stock)"),kind:"project",ref:p.id,before:null,after:null,req:req.id});
      return {status:"awaiting_confirmation",message:"Waiting for you to confirm in Parts Bin (Changes by Claude). If confirmed, the project's parts go back into stock."};
    }
    /* ---- compartments (V5.1) ---- */
    case "add_compartment":{
      const name=String(a.name||"").trim().slice(0,120);if(!name)return no("a compartment needs a name");
      if(state.compartments.some(c=>clNorm(c.name)===clNorm(name)))return no("there is already a compartment called \""+name+"\"");
      const kind=String(a.kind||"cabinet").trim().toLowerCase().slice(0,40)||"cabinet",K=compKind({kind});
      if(!COMP_KINDS.some(x=>x.k===kind)&&!customKinds().includes(kind))customKinds().push(kind);
      const mode=K.fixed?K.fixed:(a.mode==="simple"||a.mode==="advanced"?a.mode:(kind==="cabinet"?"advanced":"simple"));
      const rc=K.sizes.medium,rows=a.rows==null?rc[0]:Number(a.rows),cols=a.cols==null?rc[1]:Number(a.cols);
      if(![rows,cols].every(n=>Number.isInteger(n)&&n>=1&&n<=20))return no("rows and cols must be whole numbers from 1 to 20");
      const sections=a.sections==null?(kind==="cabinet"?2:1):Number(a.sections);if(!Number.isInteger(sections)||sections<1||sections>6)return no("sections must be 1 to 6");
      const loc=String(a.location||"").trim().slice(0,120);if(loc&&!state.locations.some(l=>l.toLowerCase()===loc.toLowerCase()))state.locations.push(loc);
      const c={id:uid(),name,rows,cols,loc,cells:Array.from({length:rows*cols},emptyCell),kind,mode,size:"custom",orient:a.vertical?"v":"h",sections};
      state.compartments.push(c);
      clAddLog({op,summary:"Added compartment \""+name+"\" ("+K.label+", "+(mode==="advanced"?rows+"×"+cols+(sections>1?", "+sections+" sections each":""):"simple")+")",kind:"comp",ref:c.id,before:null,after:clSnap(c),req:req.id});
      return ok("Added compartment \""+name+"\"",{id:c.id});
    }
    case "edit_compartment":{
      const c=clFindComp(a.id||a.compartment);if(!c)return no("no compartment \""+(a.id||a.compartment)+"\" (or more than one matches). Use list_compartments.");
      let nm=null,secs=null;const labels=[];
      if(a.name!==undefined){nm=String(a.name).trim().slice(0,120);if(!nm)return no("name can't be empty");if(state.compartments.some(x=>x!==c&&clNorm(x.name)===clNorm(nm)))return no("another compartment is already called \""+nm+"\"");}
      if(a.sections!==undefined){secs=Number(a.sections);if(!Number.isInteger(secs)||secs<1||secs>6)return no("sections must be 1 to 6");}
      if(a.cellLabels!==undefined){for(const x of (Array.isArray(a.cellLabels)?a.cellLabels:[])){const i=parseInt(String(x&&x.cell).replace("#",""),10)-1,n=(c.rows||1)*(c.cols||1);if(!(i>=0&&i<n))return no("\""+c.name+"\" has no cell "+(x&&x.cell)+" (cells are numbered 1 to "+n+")");labels.push([i,String(x.label||"").trim().slice(0,60)]);}}
      const before=clSnap(c),ch=[],moved=[];
      if(nm!==null){c.name=nm;ch.push("name");}
      if(a.location!==undefined){c.loc=String(a.location||"").trim().slice(0,120);if(c.loc&&!state.locations.some(l=>l.toLowerCase()===c.loc.toLowerCase()))state.locations.push(c.loc);ch.push("location");}
      if(secs!==null){(c.cells||[]).forEach((cell,idx)=>{if(!cell)return;cellParts(cell).forEach(p=>{if(p.section>secs){moved.push({itemId:p.itemId,idx,from:p.section});p.section=secs;}});cellSync(cell);});c.sections=secs;ch.push(secs+" section"+(secs===1?"":"s")+" per "+compKind(c).one);}
      labels.forEach(([i,l])=>{if(!c.cells[i])c.cells[i]=emptyCell();c.cells[i].label=l;});if(labels.length)ch.push(labels.length+" cell label"+(labels.length===1?"":"s"));
      if(!ch.length)return no("nothing to change (name, location, sections, cellLabels)");
      clAddLog({op,summary:"Edited compartment \""+c.name+"\": "+ch.join(", ")+(moved.length?" ("+moved.length+" part"+(moved.length===1?"":"s")+" moved to section "+secs+")":""),kind:"comp",ref:c.id,before,after:clSnap(c),undo:{moved},req:req.id});
      return ok("Compartment \""+c.name+"\" updated",{id:c.id,moved:moved.length});
    }
    case "delete_compartment":{
      const c=clFindComp(a.id||a.compartment);if(!c)return no("no compartment \""+(a.id||a.compartment)+"\"");
      const n=compItems(c).length;
      clAddLog({op,status:"pending",summary:"Delete compartment \""+c.name+"\"?"+(n?" ("+n+" part"+(n===1?"":"s")+" in it lose their location but stay in your inventory)":""),kind:"comp",ref:c.id,before:null,after:null,req:req.id});
      return {status:"awaiting_confirmation",message:"Waiting for the user's OK in Parts Bin (a pop-up in the app)."};
    }
    /* ---- print labels: needs the user's OK (a pop-up), then the normal print dialog ---- */
    case "print_labels":{
      const refs=Array.isArray(a.parts)?a.parts:[];if(!refs.length)return no("say which parts to print labels for (part IDs)");if(refs.length>300)return no("at most 300 parts at once");
      const its=[];for(const r of refs){const it=clFindPart(r);if(!it)return no("no part "+r);if(!its.includes(it))its.push(it);}
      const size=["xs","sm","md","lg"].includes(a.size)?a.size:(state.settings.labelSize||"md");
      const copies=a.copies==null?1:Number(a.copies);if(!Number.isInteger(copies)||copies<1||copies>50)return no("copies must be 1 to 50");
      const names={xs:"extra small",sm:"small",md:"medium",lg:"large"},n=its.length*copies;
      clAddLog({op,status:"pending",summary:"Print "+n+" "+(names[size]||"custom size")+" label"+(n===1?"":"s")+" ("+its.map(i=>i.partId).slice(0,8).join(", ")+(its.length>8?", …":"")+")?",kind:"print",ref:"",print:{ids:its.map(i=>i.id),size,copies},before:null,after:null,req:req.id});
      return {status:"awaiting_confirmation",message:"Parts Bin is asking the user to OK the printing (a pop-up in the app); then the normal print dialog opens."};
    }
    case "add_task":{
      if(!String(a.text||"").trim())return no("a task needs text");
      if(a.date&&!calValid(a.date))return no("date must be a real date written YYYY-MM-DD");
      const S=clNewSteps(a.steps);if(S.err)return no(S.err);
      const t=calAddTask({text:String(a.text).slice(0,300),date:a.date||"",repeat:a.repeat==="weekly"?"weekly":"",steps:S.texts});
      if(!t)return no("a limit was reached (300 tasks a day, 500 weekly routines, 3000 stored). Nothing was added.");
      clAddLog({op,summary:"Added task \""+t.text+"\""+(t.date?" on "+t.date:"")+(S.texts.length?" with a checklist of "+S.texts.length:""),kind:"task",ref:t.id,before:null,after:clSnap(t),req:req.id});
      return ok("Added task",clStepData(t));
    }
    case "edit_task":{
      /* Everything is checked before anything changes. Item numbers mean the list as it is now.
         Adding, renaming and reordering happen straight away; removing waits for the user's OK. */
      if(!taskPeek(a.id))return no("no task "+a.id);
      if(a.date&&!calValid(a.date))return no("date must be a real date written YYYY-MM-DD");
      if(a.status!==undefined&&!["open","missed","stopped"].includes(a.status))return no("status must be open, missed or stopped");
      const t=taskFind(a.id);if(!t)return no("no task "+a.id);
      const L=clSteps(t),ren=[];
      for(const x of clList(a.renameSteps)){const R=clTaskSteps(t,[x&&x.step]);if(R.err)return no(R.err);const v=String(x&&x.text||"").trim().slice(0,300);if(!v)return no("a checklist item needs text");ren.push([L[R.idx[0]],v]);}
      const rm=clTaskSteps(t,clList(a.removeSteps));if(rm.err)return no(rm.err);
      const gone=rm.idx.slice().sort((x,y)=>x-y).map(i=>L[i]);
      let order=null;
      if(a.stepOrder!==undefined){const O=clTaskSteps(t,clList(a.stepOrder));if(O.err)return no(O.err);
        if(O.idx.length!==L.length||clList(a.stepOrder).length!==L.length)return no("stepOrder must list every checklist item exactly once ("+L.length+" in this task)");
        order=O.idx.map(i=>L[i]);}
      const S=clNewSteps(a.addSteps);if(S.err)return no(S.err);
      const p={};["text","date","repeat","status"].forEach(k=>{if(a[k]!==undefined)p[k]=k==="text"?String(a[k]).slice(0,300):a[k];});
      if(a.stopRepeat)p.stopRepeat=true;
      const ch=[];if(p.text!==undefined)ch.push("text");if(p.date!==undefined)ch.push("date");if(p.repeat!==undefined)ch.push("repeat");if(p.status!==undefined)ch.push("status "+p.status);if(p.stopRepeat)ch.push("stopped repeating");
      if(ren.length)ch.push(ren.length+" item"+(ren.length===1?"":"s")+" renamed");
      if(order&&order.some((x,i)=>x!==L[i]))ch.push("checklist reordered");
      if(S.texts.length)ch.push("added "+clStepNames(S.texts.map(text=>({text}))));
      if(!ch.length&&!gone.length)return no("nothing to change");
      if(ch.length){
        const cap=pbhCapture(),before=clSnap(t);
        ren.forEach(([x,v])=>x.text=v);
        if(order)t.steps=order.slice();
        if(S.texts.length){t.steps=clSteps(t).concat(S.texts.map(text=>({id:uid(),text,done:false})));if(t.done)toggleTask(t.id);}
        taskEdit(t.id,p);
        const e=clAddLog({op,summary:"Edited task \""+t.text+"\": "+ch.join(", "),kind:"task",ref:t.id,before,after:clSnap(t),req:req.id});
        if(gone.length)clAttach(e,cap);   /* the removal below gets its own entry, so record this one now */
      }
      if(gone.length){
        clAddLog({op,status:"pending",summary:"Delete "+clStepNames(gone)+" from the checklist of \""+t.text+"\"?",kind:"steps",ref:t.id,steps:gone.map(x=>x.id),before:null,after:null,req:req.id});
        return {status:"awaiting_confirmation",message:(ch.length?"Done: "+ch.join(", ")+". ":"")+"Removing "+clStepNames(gone)+" is waiting for the user's OK in Parts Bin.",data:clStepData(t)};
      }
      return ok("Task updated",clStepData(t));
    }
    case "complete_task":{
      if(taskLocked(taskPeek(a.id))&&a.done!==false)return no("\""+taskPeek(a.id).text+"\" is marked "+(taskPeek(a.id).stopped?"never reschedule":"not done")+", so it can't be ticked. Use edit_task with status:\"open\" first, only if the user says they did it.");
      const t=taskFind(a.id);if(!t)return no("no task "+a.id);
      const want=a.done===undefined?true:!!a.done;
      const refs=a.steps!==undefined?clList(a.steps):(a.step!==undefined?[a.step]:null);
      if(refs){
        /* single checklist items, same rules as clicking them: the last tick ticks the task, an un-tick reopens it */
        if(!refs.length)return no("say which checklist item(s)");
        const R=clTaskSteps(t,refs);if(R.err)return no(R.err);
        const todo=R.idx.map(i=>t.steps[i]).filter(x=>!!x.done!==want);
        if(!todo.length)return ok((R.idx.length===1?"That item was":"Those items were")+" already "+(want?"ticked":"not ticked"),clStepData(t));
        const before=clSnap(t);todo.forEach(x=>x.done=want);
        const all=t.steps.every(x=>x.done),flip=(want&&all&&!t.done)||(!want&&t.done);
        if(flip)toggleTask(t.id);else persist();
        clAddLog({op,summary:(want?"Ticked ":"Un-ticked ")+clStepNames(todo)+" in \""+t.text+"\""+(flip?(want?" (all done, task ticked)":" (task reopened)"):""),kind:"task",ref:t.id,before,after:clSnap(t),req:req.id});
        return ok((want?"Ticked ":"Un-ticked ")+clStepNames(todo)+(flip&&want?", every item is done so the task is ticked":""),clStepData(t));
      }
      if(t.done===want)return ok("Task was already "+(want?"done":"not done"),{id:t.id});
      const before=clSnap(t);toggleTask(t.id);
      clAddLog({op,summary:(want?"Ticked off":"Un-ticked")+" \""+t.text+"\"",kind:"task",ref:t.id,before,after:clSnap(t),req:req.id});
      return ok(want?"Task done":"Task reopened",{id:t.id});
    }
    case "delete_task":{
      const t=taskPeek(a.id);if(!t)return no("no task "+a.id);
      clAddLog({op,status:"pending",summary:"Delete task \""+t.text+"\"?",kind:"task",ref:t.id,before:null,after:null,req:req.id});
      return {status:"awaiting_confirmation",message:"Waiting for you to confirm in Parts Bin (Changes by Claude)."};
    }
    case "add_event":{
      if(!calValid(a.date))return no("date must be a real date written YYYY-MM-DD");if(!String(a.title||"").trim())return no("an event needs a title");
      if(a.time&&!calTimeValid(a.time))return no("time must be a real clock time, HH:MM (24 h), from 00:00 to 23:59");
      if(a.repeat&&!CAL_REPEATS.includes(a.repeat))return no("repeat must be daily, weekly, monthly or empty");
      if(a.color&&!CAL_COLORS[a.color])return no("color must be one of "+Object.keys(CAL_COLORS).join(", "));
      const e=calAddEvent({repeat:a.repeat,color:a.color,date:a.date,time:a.time?String(a.time).padStart(5,"0"):"",title:String(a.title).slice(0,200),note:String(a.note||"").slice(0,1000)});
      clAddLog({op,summary:"Added event \""+e.title+"\" on "+e.date+(e.repeat?", repeats "+calRepeatLabel(e.repeat):""),kind:"event",ref:e.id,before:null,after:clSnap(e),req:req.id});
      return ok("Added event",{id:e.id});
    }
    case "edit_event":{
      const e=calEvents().find(x=>x.id===a.id);if(!e)return no("no event "+a.id);
      if(a.date&&!calValid(a.date))return no("date must be a real date written YYYY-MM-DD");
      if(a.time&&!calTimeValid(a.time))return no("time must be a real clock time, HH:MM (24 h), from 00:00 to 23:59");
      const before=clSnap(e);const p={};["title","date","time","note","repeat","color"].forEach(k=>{if(a[k]!==undefined)p[k]=a[k];});
      if(p.repeat&&!CAL_REPEATS.includes(p.repeat))return no("repeat must be daily, weekly, monthly or empty");
      if(p.color&&!CAL_COLORS[p.color])return no("color must be one of "+Object.keys(CAL_COLORS).join(", "));
      calEditEvent(e.id,p);
      clAddLog({op,summary:"Edited event \""+e.title+"\"",kind:"event",ref:e.id,before,after:clSnap(e),req:req.id});
      return ok("Event updated",{id:e.id});
    }
    case "delete_event":{
      const e=calEvents().find(x=>x.id===a.id);if(!e)return no("no event "+a.id);
      clAddLog({op,status:"pending",summary:"Delete event \""+e.title+"\" ("+e.date+")"+(CAL_REPEATS.includes(e.repeat)?" and its whole repeating series":"")+"?",kind:"event",ref:e.id,before:null,after:null,req:req.id});
      return {status:"awaiting_confirmation",message:"Waiting for you to confirm in Parts Bin (Changes by Claude)."};
    }
  }
  return no("unknown request \""+op+"\"");
}

/* Several changes in ONE request (so Claude doesn't need a separate call for each
   tick or edit). Each change is applied and logged on its own, with its own Undo;
   deletes/prints in a batch still wait for the user's OK. Sub-request ids are
   "<batch id>-<n>" so get_change_status works for each one. */
function clApplyBatch(req){
  if(!state.settings.claudeEdit)return clApply(req);   /* the standard "not allowed to change" answer */
  const ch=(req.args||{}).changes;
  if(!Array.isArray(ch)||!ch.length)return {status:"rejected",message:"send changes: [{op, args}, …]"};
  if(ch.length>100)return {status:"rejected",message:"at most 100 changes in one batch"};
  const results=[];let applied=0,waiting=0;const refused=[];
  ch.forEach((c,i)=>{
    const op=String(c&&c.op||""),rid=req.id.slice(0,56)+"-"+(i+1);let r;
    if(op==="batch")r={status:"rejected",message:"a batch can't contain another batch"};
    else{try{r=clApply({id:rid,op,args:(c&&c.args)||{}});}catch(e){r={status:"rejected",message:"Parts Bin hit an error: "+(e&&e.message||e)};}}
    if(r.status==="applied")applied++;else if(r.status==="awaiting_confirmation")waiting++;else refused.push("#"+(i+1)+" "+op+": "+r.message);
    results.push(Object.assign({n:i+1,op,requestId:rid},r));
  });
  const msg=applied+" of "+ch.length+" done"+(waiting?", "+waiting+" waiting for the user's OK":"")+(refused.length?", "+refused.length+" refused ("+refused.slice(0,3).join("; ")+(refused.length>3?"; …":"")+")":"");
  return {status:applied||waiting?"applied":"rejected",message:msg,data:{results}};
}
/* A pop-up in Parts Bin whenever Claude asks for an OK (deletes, printing).
   "Not now" leaves it waiting in Changes by Claude, where it can be allowed or refused later. */
function clAskPending(list){
  if(!list.length||typeof pbAsk!=="function")return;
  if(list.length===1){
    const e=list[0],pr=e.kind==="print";
    pbAsk(e.summary,{title:"Claude is asking",ok:pr?"Print":"Delete",cancel:"Not now",danger:!pr}).then(y=>{if(y)clConfirm(e.id,true);});
    return;
  }
  pbAsk("Claude is asking for your OK on "+list.length+" things:\n• "+list.slice(0,6).map(e=>e.summary).join("\n• ")+(list.length>6?"\n• …":""),{title:"Claude is asking",ok:"Review",cancel:"Later"}).then(y=>{if(y)openClaudeLog();});
}
/* ---------- confirm / reject / undo (all from the app UI) ---------- */
function clResult(reqId,r){if(reqId&&/^[A-Za-z0-9_-]{1,64}$/.test(reqId))clWrite("results/"+reqId+".json",Object.assign({id:reqId,ts:Date.now()},r));}
function clConfirm(logId,yes){
  const e=clLog().find(x=>x.id===logId);if(!e||e.status!=="pending")return;
  const cap=yes&&e.kind!=="print"?pbhCapture():null;
  clConfirmOp(logId,yes);
  if(cap&&e.status==="applied"){clAttach(e,cap);pbHistClaude([e.id]);persist();pbhFlush();clRenderLog();}
}
function clConfirmOp(logId,yes){
  const e=clLog().find(x=>x.id===logId);if(!e||e.status!=="pending")return;
  if(!yes){e.status="rejected";e.summary=e.summary.replace(/\?$/,"")+", you said no";persist();clResult(e.req,{status:"rejected",message:"The user said no in Parts Bin."});clRenderLog();return;}
  if(e.kind==="print"){
    const P=e.print||{},its=[];(P.ids||[]).forEach(id=>{const it=state.items.find(i=>i.id===id);if(it)for(let k=0;k<(P.copies||1);k++)its.push(it);});
    e.status="applied";e.summary=e.summary.replace(/^Print/,"Printed").replace(/\?$/,"");persist();
    clResult(e.req,{status:"applied",message:"The user said yes; the print dialog opened in Parts Bin."});clRenderLog();
    const keep=labelSize;labelSize=P.size||keep;try{printLabels(its);}finally{labelSize=keep;}
    return;
  }
  if(e.kind==="part"){
    const it=state.items.find(i=>i.id===e.ref);if(!it){e.status="rejected";persist();clResult(e.req,{status:"rejected",message:"That part no longer exists."});clRenderLog();return;}
    e.before=clSnapPart(it,true);unplaceItem(it.id);state.items=state.items.filter(i=>i.id!==it.id);if(typeof pbDropPartFromProjects==="function")pbDropPartFromProjects(it.id);
  }else if(e.kind==="task"){const t=taskPeek(e.ref);if(t&&!t.virtual)e.before=clSnap(t);taskRemove(e.ref);}
  else if(e.kind==="steps"){const t=tasksArr().find(x=>x.id===e.ref),drop=new Set(e.steps||[]);
    if(!t||!clSteps(t).some(x=>drop.has(x.id))){e.status="rejected";persist();clResult(e.req,{status:"rejected",message:"Those checklist items no longer exist."});clRenderLog();return;}
    e.before=clSnap(t);t.steps=t.steps.filter(x=>!drop.has(x.id));if(!t.steps.length)delete t.steps;
    seriesSyncText(t);
    if(t.steps&&t.steps.length&&t.steps.every(x=>x.done)&&!t.done&&!taskLocked(t))toggleTask(t.id);}
  else if(e.kind==="event"){const ev=calEvents().find(x=>x.id===e.ref);if(ev)e.before=clSnap(ev);calDeleteEvent(e.ref);}
  else if(e.kind==="order"){const o=state.orders.find(x=>x.id===e.ref);if(!o){e.status="rejected";persist();clResult(e.req,{status:"rejected",message:"That order no longer exists."});clRenderLog();return;}e.before=clSnap(o);state.orders=state.orders.filter(x=>x.id!==e.ref);}
  else if(e.kind==="project"){const p=state.projects.find(x=>x.id===e.ref);if(!p){e.status="rejected";persist();clResult(e.req,{status:"rejected",message:"That project no longer exists."});clRenderLog();return;}
    /* Same as the app's Delete: the project's parts go back into stock. Undo takes them out again. */
    e.before=clSnap(p);const q={},back=(p.partsReturned||p.archived)?{}:clProjComps(p);for(const id in back){const it=state.items.find(i=>i.id===id);if(it){it.qty=Number(it.qty)+back[id];q[id]=back[id];}}e.undo={qty:q};state.projects=state.projects.filter(x=>x.id!==e.ref);}
  else if(e.kind==="comp"){const c=state.compartments.find(x=>x.id===e.ref);if(!c){e.status="rejected";persist();clResult(e.req,{status:"rejected",message:"That compartment no longer exists."});clRenderLog();return;}
    /* Same as the app's Delete: parts in it lose their location but stay in the inventory. */
    e.before=clSnap(c);const simple=state.items.filter(i=>i.comp===c.id).map(i=>i.id);e.undo={simple};state.items.forEach(i=>{if(i.comp===c.id)delete i.comp;});state.compartments=state.compartments.filter(x=>x.id!==c.id);}
  e.status="applied";e.summary=e.summary.replace(/^Delete/,"Deleted").replace(/\?$/,"");
  persist();render();if(typeof tasksRefresh==="function")tasksRefresh();clResult(e.req,{status:"applied",message:"Deleted after the user confirmed in Parts Bin."});clRenderLog();
}
function clRestorePart(snap){
  const s=JSON.parse(JSON.stringify(snap)),place=s._place;delete s._place;
  let it=state.items.find(i=>i.id===s.id);
  if(!it){it=Object.assign({img:null},s);state.items.push(it);}
  else{const img=it.img;Object.keys(it).forEach(k=>{if(k!=="id"&&k!=="img"&&!(k in s))delete it[k];});Object.assign(it,s);if(!("img" in s))it.img=img;}
  placeItem(it.id,place||null);
}
/* 5.0.1: exact Undo / Redo from e.ch. If anything it touched has changed since, it says so and changes nothing. */
async function clUndo(logId){
  const e=clLog().find(x=>x.id===logId);if(!e||e.status!=="applied")return;
  if(e.v!==2)return clUndoLegacy(logId);
  return clSwapEntry(e,"b");
}
async function clRedo(logId){const e=clLog().find(x=>x.id===logId);if(!e||e.status!=="undone"||e.v!==2)return;return clSwapEntry(e,"a");}
async function clSwapEntry(e,to){
  if(e.noop){e.status=to==="b"?"undone":"applied";persist();clRenderLog();return;}
  if(!e.ch){pbAsk("This change is too old to "+(to==="b"?"undo":"redo")+", only the newest changes keep an exact copy.",{title:"Can't "+(to==="b"?"undo":"redo"),ok:"OK",cancel:"Close"});return;}
  if(pbhT)pbhCommit();
  const r=await pbhSwap(e.ch,to);
  if(!r.ok){pbAsk(r.msg,{title:to==="b"?"Can't undo":"Can't redo",ok:"OK",cancel:"Close"});return;}
  if(to==="b"){e.status="undone";e.undoneAt=Date.now();}else{e.status="applied";e.redoneAt=Date.now();}
  pbHistClaude([e.id]);persist();render();if(typeof tasksRefresh==="function")tasksRefresh();clRenderLog();toast(to==="b"?"Undone":"Redone");
}
/* Entries logged before 5.0.1 (no exact copy): the old way. */
function clUndoLegacy(logId){
  const e=clLog().find(x=>x.id===logId);if(!e||e.status!=="applied")return;
  if(e.kind==="part"){
    if(!e.before){const it=state.items.find(i=>i.id===e.ref);if(it){unplaceItem(it.id);state.items=state.items.filter(i=>i.id!==it.id);}}
    else clRestorePart(e.before);
  }else if(e.kind==="comp"){
    const i=state.compartments.findIndex(x=>x.id===e.ref),cur=i>=0?state.compartments[i]:null;
    if(!e.before){if(cur&&compItems(cur).length){toast("That compartment has parts in it now, move them out or delete it in Parts Bin");return;}if(i>=0)state.compartments.splice(i,1);}
    else if(!cur){/* undo a delete: bring it back with the parts that haven't been put anywhere else since */
      const b=clSnap(e.before);(b.cells||[]).forEach(cell=>{if(!cell)return;cell.parts=cellParts(cell).filter(p=>state.items.some(x=>x.id===p.itemId)&&!findPlacement(p.itemId));cellSync(cell);});
      state.compartments.push(b);((e.undo||{}).simple||[]).forEach(id=>{const it=state.items.find(x=>x.id===id);if(it&&!findPlacement(id))it.comp=b.id;});}
    else{const b=e.before;cur.name=b.name;cur.loc=b.loc;cur.kind=b.kind;cur.sections=b.sections;
      (b.cells||[]).forEach((bc,idx)=>{if(cur.cells[idx])cur.cells[idx].label=(bc&&bc.label)||"";});
      ((e.undo||{}).moved||[]).forEach(m=>{const cell=cur.cells[m.idx];const p=cellParts(cell).find(x=>x.itemId===m.itemId);if(p){p.section=m.from;cellSync(cell);}});}
  }else if(e.kind==="order"||e.kind==="project"){
    const list=e.kind==="order"?state.orders:state.projects,i=list.findIndex(x=>x.id===e.ref),keep=i>=0?list[i]:null;
    clUndoEffects(e.undo);
    if(!e.before){if(i>=0)list.splice(i,1);}
    else{const b=clSnap(e.before);if(keep){if(e.kind==="project"){if(!e.full&&!("photos" in b))b.photos=keep.photos||[];}else{if(!e.full){if(!("img" in b))b.img=keep.img||null;clCarryImgs(b.items,orderLines(keep));}}list[i]=b;}else{if(e.kind==="project"&&!b.photos)b.photos=[];list.push(b);}}
  }else{
    const list=e.kind==="task"?tasksArr():calEvents();const i=list.findIndex(x=>x.id===e.ref);
    if(!e.before){if(i>=0)list.splice(i,1);}
    else if(i>=0)list[i]=clSnap(e.before);else list.push(clSnap(e.before));
    if(typeof tasksRefresh==="function")tasksRefresh();
  }
  e.status="undone";e.undoneAt=Date.now();
  persist();render();clRenderLog();toast("Undone");
}

/* ---------- inbox polling ---------- */
async function clTick(){if(window.__pbPhotosP&&!window.__pbPhotosDone)return;   /* 5.0.1: wait until photos are loaded back (js/42-photos.js) */
  if(!clOn())return;
  const inv=clInv();
  if(Date.now()-clAliveAt>8000){clAliveAt=Date.now();clWrite("alive.json",{ts:clAliveAt,locked:!!(typeof appLocked==="function"&&appLocked())});}
  if(typeof appLocked==="function"&&appLocked())return;   /* the PIN lock is up: requests wait until it's unlocked */
  let raw=[];try{raw=await inv("claude_inbox_take");}catch(e){return;}
  if(!raw.length)return;
  let changed=0;const tickT=Date.now(),answers=[];const pendBefore=new Set(clLog().filter(e=>e.status==="pending").map(e=>e.id));
  for(const s of raw){
    let req=null;try{req=JSON.parse(s);}catch(_){}
    if(!req||typeof req!=="object"||!/^[A-Za-z0-9_-]{1,64}$/.test(String(req.id||"")))continue;
    let r;try{r=req.op==="batch"?clApplyBatch(req):clApply(req);}catch(e){r={status:"rejected",message:"Parts Bin hit an error: "+(e&&e.message||e)};}
    if(r.status!=="rejected")changed++;
    answers.push([req.id,r]);
    if(r.status==="applied")toast("Claude: "+r.message);
  }
  /* 5.0.1: save FIRST, then answer. Before, "applied" went back to Claude before the save, so a failed save
     (full storage, 30 Sep) still read as success while Claude's read-back showed the old data. */
  let saved=true;
  if(changed){pbHistClaude(clLog().filter(e=>e.ts>=tickT&&e.status==="applied").map(e=>e.id));saved=persist()!==false;render();pbhFlush();}
  const why=saved?"":((window.__pbSaveErr&&window.__pbSaveErr.name==="QuotaExceededError")?"Parts Bin's storage is full":String(window.__pbSaveErr&&(window.__pbSaveErr.message||window.__pbSaveErr)||"the save failed"));
  answers.forEach(([id,r])=>clResult(id,saved||r.status==="rejected"?r:Object.assign({},r,{status:"not_saved",applied:r.status,message:r.message+", but Parts Bin could NOT save it ("+why+"). It shows in Parts Bin until the app closes and is then lost. Tell the user; don't retry until it is fixed."})));
  clBadge();
  clAskPending(clLog().filter(e=>e.status==="pending"&&!pendBefore.has(e.id)).reverse());
}
/* V5.1 self-updating connector: the connector's tool code is built into app.exe
   (Rust CONNECTOR_FILES). Deliver it to claude/connector/ with SHA-256s in
   version.json; the installed connector's loader runs it next time Claude starts
   (or its own built-in copy if this one is missing or damaged). Local files only. */
async function clInstallConnector(){
  const inv=clInv();if(!inv||!clOn())return;
  try{
    const src=await inv("claude_connector_source"),files={};
    for(const n of Object.keys(src).sort()){const b=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(src[n]));files[n]=[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,"0")).join("");}
    const core=src["core.js"]||"",version=(core.match(/CORE_VERSION\s*=\s*"([^"]+)"/)||[])[1]||"0",api=+((core.match(/CORE_API\s*=\s*(\d+)/)||[])[1]||0);
    await inv("claude_install_connector",{versionJson:JSON.stringify({api,version,files})});
  }catch(e){console.warn("claude connector copy:",e);}
}
function clStart(){clearInterval(clPollT);clPollT=null;if(!clOn())return;clWriteExport();clInstallConnector();clTick();clPollT=setInterval(clTick,2000);}
function clStop(){clearInterval(clPollT);clPollT=null;clearTimeout(clExportT);const inv=clInv();if(inv)inv("claude_disable").catch(()=>{});}

/* ---------- UI: setting, badge, "Changes by Claude" ---------- */
function clBadge(){
  const b=$("#claudeBtn");if(!b)return;
  const L=clLog(),seen=Number(state.settings.claudeLogSeen)||0;
  const pend=L.filter(e=>e.status==="pending").length,fresh=L.filter(e=>e.ts>seen&&e.status!=="undone-marker").length;
  b.style.display=(state.settings.claudeLink&&(pend||fresh))?"":"none";
  b.querySelector(".cl-count").textContent=pend?String(pend)+"!":String(fresh);
  b.title=pend?(pend+" change"+(pend===1?"":"s")+" from Claude waiting for your OK"):(fresh+" new change"+(fresh===1?"":"s")+" by Claude");
}
function clRenderLog(){
  const box=$("#claudeLogList");if(!box)return;
  const L=clLog().filter(e=>e.status!=="undone-marker");
  box.innerHTML=L.length?L.map(e=>{
    const when=new Date(e.ts).toLocaleString();
    const act=e.status==="pending"?`<button class="btn-primary" data-clyes="${e.id}">${e.kind==="print"?"Print":"Delete"}</button><button class="btn-ghost" data-clno="${e.id}">${e.kind==="print"?"Don't print":"Keep it"}</button>`
      :e.status==="applied"&&e.op!=="undo"&&e.kind!=="print"&&(e.v!==2||e.ch||e.noop)?`<button class="btn-ghost" data-clundo="${e.id}">Undo</button>`
      :e.status==="undone"&&e.v===2&&(e.ch||e.noop)?`<span class="cl-st">Undone</span><button class="btn-ghost" data-clredo="${e.id}">Redo</button>`
      :e.status==="applied"&&e.trimmed?`<span class="cl-st">Too old to undo</span>`
      :`<span class="cl-st">${e.status==="undone"?"Undone":e.status==="rejected"?"Not done":""}</span>`;
    return `<div class="cl-row${e.status==="pending"?" pending":""}${e.status==="undone"||e.status==="rejected"?" dim":""}"><div class="cl-txt"><div>${esc(e.summary)}</div><div class="hint" style="margin:0">${esc(when)}</div></div><div class="cl-act">${act}</div></div>`;
  }).join(""):`<div class="hint">Nothing yet. When Claude changes something in Parts Bin, it shows up here with an Undo button.</div>`;
  box.querySelectorAll("[data-clyes]").forEach(b=>b.onclick=()=>clConfirm(b.dataset.clyes,true));
  box.querySelectorAll("[data-clno]").forEach(b=>b.onclick=()=>clConfirm(b.dataset.clno,false));
  box.querySelectorAll("[data-clundo]").forEach(b=>b.onclick=()=>clUndo(b.dataset.clundo));
  box.querySelectorAll("[data-clredo]").forEach(b=>b.onclick=()=>clRedo(b.dataset.clredo));
  clBadge();
}
function openClaudeLog(){state.settings.claudeLogSeen=Date.now();persist();clRenderLog();$("#claudeLogOverlay").classList.add("show");}
function closeClaudeLog(){$("#claudeLogOverlay").classList.remove("show");clBadge();}
function clRenderSetting(){
  const p=$("#claudeLinkPath");if(!p)return;
  if(!clInv()){p.textContent="Only available in the desktop app.";return;}
  clInv()("claude_path").then(x=>p.textContent=state.settings.claudeLink?("Shared file: "+x+"\\inventory.json"):"").catch(()=>{});
}
$("#claudeLogBtn").onclick=openClaudeLog;
if($("#claudeLogBtn2")){$("#claudeLogBtn2").onclick=openClaudeLog;}
$("#claudeBtn").onclick=openClaudeLog;
$("#claudeLogClose").onclick=closeClaudeLog;
$("#claudeLogOverlay").onclick=e=>{if(e.target===$("#claudeLogOverlay"))closeClaudeLog();};
$("#claudeLogClose").innerHTML=ic("x");
/* The official Claude icon (assets/claude-icon.png, from Anthropic's logo), not a drawing. */
const CL_LOGO='<img class="cl-logo" src="assets/claude-icon.png" alt="" aria-hidden="true" draggable="false">';
$("#claudeBtn").insertAdjacentHTML("afterbegin",CL_LOGO);
try{const h=$("#claudeLogOverlay .mhead h2");if(h)h.innerHTML=CL_LOGO+"<span>Changes by Claude</span>";}catch(_){}
["#claudeLogBtn","#claudeLogBtn2"].forEach(q=>{const b=$(q);if(b){b.insertAdjacentHTML("afterbegin",CL_LOGO);b.classList.add("cl-btnrow");}});
$("#settingsBtn").addEventListener("click",clRenderSetting);
/* Boot: on → write the export and start listening; off → make sure nothing is left on disk. */
if(!window.__pbHalt&&clInv()){setTimeout(()=>{if(clOn())clStart();else clInv()("claude_disable").catch(()=>{});},1500);}
clBadge();
