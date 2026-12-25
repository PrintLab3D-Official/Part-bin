/* =====================================================================
   Parts Bin, Compartments: storage units (cabinets, shelves, drawers,
   boxes…), simple vs advanced tracking, placement picker
   ---------------------------------------------------------------------
   Data shape (all additive, a V3 compartment keeps working untouched):
     { id, name, rows, cols, loc, cells:[{label,itemId}],   V3 fields
       kind:"cabinet"|"shelf"|"drawer"|"box"|…|<custom>,   V4: what it is
       mode:"simple"|"advanced",                            V4: how deep
       size:"small"|"medium"|"large"|"custom",              V4: label only
       sections:1..6 }                                      V5.1: sections per cell
   • advanced: a part is put in one exact cell. V5.1: a cell holds a list
               cells[i].parts=[{itemId,section}] (section 1..sections), so
               one drawer can hold two parts, one per section. cells[i].itemId
               is kept as a mirror of the first part (cellSync) for anything
               that still reads it. A part is still in ONE place only, and
               its quantity is still item.qty, sections never split stock.
   • simple:   a part is just "in this unit", stored on the ITEM as
               item.comp = compartment id. Right for bags and loose bins.
   migrateCompartments() fills kind/mode on anything older, silently. The
   V5.1 cell.parts/sections fields come from schema step 3 (00-schema.js).
   ===================================================================== */
const COMP_KINDS=[
  {k:"cabinet",label:"Drawer cabinet",icon:"grid",  one:"drawer", sizes:{small:[3,3],medium:[6,3],large:[8,4]}},
  {k:"shelf",  label:"Shelf",         icon:"shelf", one:"slot",   sizes:{small:[2,3],medium:[3,4],large:[4,6]}},
  {k:"drawer", label:"Drawer",        icon:"drawer",one:"section",sizes:{small:[1,3],medium:[2,4],large:[3,6]}},
  {k:"box",    label:"Box",           icon:"box",   one:"slot",   sizes:{small:[1,2],medium:[2,3],large:[3,4]}},
  {k:"bin",    label:"Bin",           icon:"box",   one:"slot",   sizes:{small:[1,2],medium:[2,3],large:[3,4]}},
  {k:"bag",    label:"Bag",           icon:"tag",   one:"pocket", sizes:{small:[1,2],medium:[1,4],large:[2,4]}, fixed:"simple"},   /* a bag is portable: no positions */
  {k:"rack",   label:"Rack",          icon:"shelf", one:"slot",   sizes:{small:[2,2],medium:[4,3],large:[6,4]}}
];
/* User-added kinds live in settings so they show in the picker next time. */
function customKinds(){ if(!Array.isArray(state.settings.compKinds))state.settings.compKinds=[]; return state.settings.compKinds; }
function compKind(c){
  const k=(c&&c.kind)||"cabinet";
  return COMP_KINDS.find(x=>x.k===k)||{k,label:k.charAt(0).toUpperCase()+k.slice(1),icon:"box",one:"slot",sizes:{small:[1,2],medium:[2,3],large:[3,4]}};
}
function compMode(c){ const K=compKind(c); if(K.fixed)return K.fixed; return (c&&c.mode==="simple")?"simple":"advanced"; }
/* "v" = vertical: tall slots side by side (spools standing up); "h" = the usual wide drawers. */
function compOrient(c){ return (c&&c.orient==="v")?"v":"h"; }
function compCellName(c,i){ const cell=(c.cells||[])[i]; return (cell&&cell.label)?cell.label:("#"+(i+1)); }
/* ---------- V5.1 sections ---------- */
function compSecs(c){ const n=parseInt(c&&c.sections,10); return n>=1?Math.min(6,n):1; }
/* The parts in a cell, [{itemId,section}]. Fills cell.parts from an old single itemId if needed. */
function cellParts(cell){
  if(!cell||typeof cell!=="object")return [];
  if(!Array.isArray(cell.parts))cell.parts=cell.itemId?[{itemId:cell.itemId,section:1}]:[];
  return cell.parts;
}
/* Tidy a cell after a change: drop empties, order by section, mirror the first part into cell.itemId. */
function cellSync(cell){
  if(!cell||typeof cell!=="object")return;
  cell.parts=cellParts(cell).filter(p=>p&&p.itemId).map(p=>({itemId:p.itemId,section:Math.max(1,parseInt(p.section,10)||1)})).sort((a,b)=>a.section-b.section);
  cell.itemId=cell.parts.length?cell.parts[0].itemId:"";
}
const emptyCell=()=>({label:"",itemId:"",parts:[]});
/* "section 2", only when the unit has more than one section per cell. */
function compSecName(c,s){ return compSecs(c)>1&&s>=1?"section "+s:""; }
/* First section of a cell with nothing in it (or 1 if all are used). */
function cellFreeSection(c,idx){
  const used=new Set(cellParts((c.cells||[])[idx]).map(p=>p.section));
  for(let s=1;s<=compSecs(c);s++)if(!used.has(s))return s;
  return 1;
}

/* Fill in V4 fields on older compartments. A unit that already has parts or
   labels in its grid stays advanced (nothing is hidden); an untouched grid
   becomes simple. No prompts, one persist if anything changed. */
function migrateCompartments(){
  let ch=false;
  (state.compartments||[]).forEach(c=>{
    if(!c||typeof c!=="object")return;
    if(!Array.isArray(c.cells)){c.cells=[];ch=true;}
    if(!c.kind){c.kind="cabinet";ch=true;}
    if(c.mode!=="simple"&&c.mode!=="advanced"){c.mode=c.cells.some(x=>x&&(x.label||x.itemId))?"advanced":"simple";ch=true;}
    if(!c.rows||!c.cols){c.rows=c.rows||1;c.cols=c.cols||1;ch=true;}
    if(!(c.sections>=1)){c.sections=c.kind==="cabinet"?2:1;ch=true;}
    c.cells.forEach(cell=>{if(cell&&typeof cell==="object"&&!Array.isArray(cell.parts)){cellParts(cell);ch=true;}});
  });
  if(ch)persist();
}
migrateCompartments();

/* ---------- compartments tab ---------- */
function compItems(c){ const inCells=new Set();(c.cells||[]).forEach(x=>cellParts(x).forEach(p=>inCells.add(p.itemId)));return state.items.filter(i=>i.comp===c.id||inCells.has(i.id)); }
function renderCompartments(){
  $("#toolbar").style.display="none";
  const pending=syncCandidates().reduce((s,r)=>s+r.items.length,0);
  /* 5.0.1: the bar can be closed once everything is synced; it comes back when something needs syncing. */
  if(pending&&state.settings.compBarHide)state.settings.compBarHide=false;
  $("#compBar").style.display=pending||!state.settings.compBarHide?"flex":"none";
  $("#compSyncHint").textContent=pending?pending+" part"+(pending===1?" has":"s have")+" a plain-text location that isn't a compartment yet.":"Every located part is in a compartment.";
  const list=state.compartments;
  const positions=list.filter(c=>compMode(c)==="advanced").reduce((s,c)=>s+((c.cells||[]).length),0);
  const used=list.reduce((s,c)=>s+((c.cells||[]).filter(x=>x&&(x.label||cellParts(x).length)).length),0);
  const parts=new Set();list.forEach(c=>compItems(c).forEach(i=>parts.add(i.id)));
  $("#stats").innerHTML=`<div class="stat"><div class="n">${list.length}</div><div class="l">Storage units</div></div><div class="stat"><div class="n">${parts.size}</div><div class="l">Parts stored</div></div><div class="stat"><div class="n">${positions}</div><div class="l">Positions</div></div><div class="stat"><div class="n">${used}</div><div class="l">Positions filled</div></div>`;
  const grid=$("#grid");
  if(!list.length){grid.innerHTML=`<div class="empty" style="grid-column:1/-1"><div class="big">${ic("grid")}</div>No storage yet. Hit <b>New compartment</b> to add a drawer cabinet, shelf, box or bag.</div>`;return;}
  grid.innerHTML=list.map(compCard).join("");
  list.forEach(c=>{
    const card=grid.querySelector(`[data-comp="${c.id}"]`);if(!card)return;
    const e=card.querySelector("[data-compedit]");if(e)e.onclick=()=>openComp(c.id);
    card.querySelectorAll("[data-cell]").forEach(d=>d.onclick=()=>openCell(c.id,+d.dataset.cell));
    card.querySelectorAll("[data-openitem]").forEach(d=>d.onclick=()=>openModal(d.dataset.openitem));
  });
}
/* Everything in one unit, in a popup (with a quick filter), for big bags and drawers. */
function openCompList(id){
  const c=state.compartments.find(x=>x.id===id);if(!c)return;
  const items=compItems(c).slice().sort((a,b)=>(a.partId||"").localeCompare(b.partId||""));
  $("#compListTitle").textContent=c.name;
  $("#compListSub").textContent=items.length+" part"+(items.length===1?"":"s")+" · "+compKind(c).label;
  $("#compListQ").value="";
  const paint=()=>{
    const q=$("#compListQ").value.trim().toLowerCase();
    const rows=items.filter(i=>!q||(i.name+" "+(i.partId||"")+" "+(i.lcsc||"")).toLowerCase().includes(q));
    $("#compListBody").innerHTML=rows.length?rows.map(i=>{const T=TYPES[i.type]||TYPES.components;return `<button type="button" class="complrow" data-openitem="${i.id}"><span class="cr-t">${ic(T.icon)}</span><span class="cr-id">${esc(i.partId||"")}</span><span class="cr-name">${esc(i.name)}</span><span class="cr-lcsc">${esc(i.lcsc||"")}</span><span class="cr-qty"><b>${i.qty}</b></span></button>`;}).join(""):`<div class="hint">No match.</div>`;
    $("#compListBody").querySelectorAll("[data-openitem]").forEach(b=>b.onclick=()=>{closeCompList();openModal(b.dataset.openitem);});
  };
  $("#compListQ").oninput=paint;paint();
  $("#compListOverlay").classList.add("show");$("#compListQ").focus();
}
function closeCompList(){$("#compListOverlay").classList.remove("show");}
$("#compListClose").onclick=closeCompList;$("#compListOverlay").onclick=e=>{if(e.target===$("#compListOverlay"))closeCompList();};
function compCard(c){
  const K=compKind(c),simple=compMode(c)==="simple",cells=c.cells||[];
  const meta=[`<span class="chip">${ic(K.icon)} ${esc(K.label)}</span>`,`<span class="chip" title="${simple?"Parts are recorded as being in here, nothing more":"Each part has an exact position"}">${simple?"Simple":"Advanced"}</span>`];
  if(!simple)meta.push(`<span class="chip">${c.rows}×${c.cols} · ${cells.length} ${K.one}s${compSecs(c)>1?" · "+compSecs(c)+" sections each":""}${compOrient(c)==="v"?" · vertical":""}</span>`);
  if(c.loc)meta.unshift(`<span class="chip">${ic("pin")}<b>${esc(c.loc)}</b></span>`);
  let body="";
  if(simple){
    const items=compItems(c);
    body=items.length
      ?`<div class="complist cardscroll" data-keep="c:${c.id}" style="--need:${items.length*29}px">${items.map(i=>`<button type="button" class="ptag compitem" data-openitem="${i.id}" title="Open ${esc(i.name)}">${esc(i.partId||"")} ${esc(i.name)}</button>`).join("")}</div>`
      :`<div class="compempty">Nothing stored here yet. Add a part and choose this ${esc(K.label.toLowerCase())} under Location.</div>`;
  }else{
    /* V5.1: a cell with 2+ parts lists every name (one line each) and shows a small count badge. */
    const drawers=cells.map((cell,i)=>{
      const ps=cellParts(cell).map(p=>({s:p.section,it:state.items.find(x=>x.id===p.itemId)})).filter(x=>x.it);
      const lbl=(cell&&cell.label)||"",filled=!!(lbl||ps.length),multi=ps.length>1;
      const tip=[lbl||(ps.length?"":K.one+" "+(i+1))].concat(ps.map(x=>(compSecs(c)>1?"Section "+x.s+": ":"")+x.it.name)).filter(Boolean).join("\n");
      const inner=lbl?`<span>${esc(lbl)}</span>`:multi?ps.slice(0,3).map(x=>`<span>${esc(x.it.name)}</span>`).join(""):`<span>${esc(ps[0]?ps[0].it.name:"")}</span>`;
      /* Redesign (Oct 2026): drawn like a real cabinet. Position label (column letter + row number,
         like A1), a handle, and a status square: green stocked, yellow low, red out. */
      const pos=String.fromCharCode(65+(i%c.cols))+(Math.floor(i/c.cols)+1);
      const st=!ps.length?"":ps.some(x=>Number(x.it.qty)===0)?"out":ps.some(x=>isLow(x.it))?"low":"ok";
      return `<div class="drawer ${filled?'filled':''}${multi?' multi':''}${st?' st-'+st:''}" data-cell="${i}" title="${esc(tip)}"><i class="dlab">${pos}</i>${st?`<i class="dst" aria-label="${st==="ok"?"In stock":st==="low"?"Low":"Out"}"></i>`:""}${inner}${multi?`<b class="dcount" title="${ps.length} parts in this ${esc(K.one)}">${ps.length}</b>`:""}<i class="dhandle"></i></div>`;
    }).join("");
    body=`<div class="cab3d"><div class="cabplate">${esc(c.name)}</div><div class="drawergrid${compOrient(c)==="v"?" vert":""}" style="grid-template-columns:repeat(${c.cols},${compOrient(c)==="v"?"minmax(30px,44px)":"1fr"})">${drawers}</div></div>`;
  }
  return `<div class="ccard" data-comp="${c.id}"><div class="cchead"><div class="cname">${esc(c.name)}</div><button class="iconbtn" data-compedit="${c.id}" title="Edit this ${esc(K.label.toLowerCase())}">${ic("edit")}</button></div><div class="meta">${meta.join("")}</div>${body}</div>`;
}
/* Where is this item? "Cabinet · resistors" / "Cabinet · #4" (advanced), "Cabinet · #14 · section 2"
   when the unit has sections (V5.1), or just "Bag of parts" (simple). */
function compartmentOf(itemId){
  const p=findPlacement(itemId);if(!p)return "";
  const c=state.compartments.find(x=>x.id===p.compId);if(!c)return "";
  if(p.idx<0)return c.name;
  const sn=compSecName(c,p.section);
  return c.name+" · "+compCellName(c,p.idx)+(sn?" · "+sn:"");
}
/* {compId, idx, section}, idx -1 = simple placement (section 0). */
function findPlacement(itemId){
  for(const c of state.compartments){const cells=c.cells||[];for(let i=0;i<cells.length;i++){const hit=cellParts(cells[i]).find(p=>p.itemId===itemId);if(hit)return {compId:c.id,idx:i,section:hit.section||1};}}
  const it=state.items.find(i=>i.id===itemId);
  if(it&&it.comp&&state.compartments.some(c=>c.id===it.comp))return {compId:it.comp,idx:-1,section:0};
  return null;
}
function locOf(it){return compartmentOf(it.id)||it.loc||"";}
/* Take an item out of every compartment (cell or simple). Other parts in the same cell stay. */
function unplaceItem(itemId){
  state.compartments.forEach(c=>(c.cells||[]).forEach(cell=>{if(cell&&cellParts(cell).some(p=>p.itemId===itemId)){cell.parts=cell.parts.filter(p=>p.itemId!==itemId);cellSync(cell);}}));
  const it=state.items.find(i=>i.id===itemId);if(it&&it.comp)delete it.comp;
}
/* Put an item somewhere: {compId,idx>=0,section?} exact cell (+ section; default = first free one),
   {compId,idx:-1} simple. Never touches quantities. */
function placeItem(itemId,sel){
  unplaceItem(itemId);
  if(!sel)return;
  const c=state.compartments.find(x=>x.id===sel.compId);if(!c)return;
  const it=state.items.find(i=>i.id===itemId);
  if(sel.idx>=0&&compMode(c)==="advanced"){
    if(!c.cells[sel.idx])c.cells[sel.idx]=emptyCell();
    const cell=c.cells[sel.idx];
    const s=Math.min(compSecs(c),Math.max(1,parseInt(sel.section,10)||cellFreeSection(c,sel.idx)));
    cellParts(cell).push({itemId,section:s});cellSync(cell);
  }
  else if(it)it.comp=c.id;
}

/* ---------- editor ---------- */
let compEdit=null,compDraft={kind:"cabinet",mode:"advanced",size:"medium",orient:"h",secs:2};
function compRenderKinds(){
  const sel=$("#compKind");
  const custom=customKinds().filter(k=>!COMP_KINDS.some(x=>x.k===k));
  sel.innerHTML=COMP_KINDS.map(k=>`<option value="${k.k}">${esc(k.label)}</option>`).join("")+custom.map(k=>`<option value="${esc(k)}">${esc(compKind({kind:k}).label)}</option>`).join("")+'<option value="__other">Other…</option>';
  const cur=compDraft.kind;
  if([...sel.options].some(o=>o.value===cur))sel.value=cur;else{sel.value="__other";}
  $("#compKindOther").style.display=sel.value==="__other"?"":"none";
  if(sel.value==="__other")$("#compKindOther").value=(cur&&cur!=="__other")?cur:"";
}
function compSyncMode(){
  const K=compKind({kind:compDraft.kind});
  if(K.fixed)compDraft.mode=K.fixed;
  $("#compModeSeg").style.display=K.fixed?"none":"";
  const adv=compDraft.mode==="advanced";
  $("#compModeSeg").querySelectorAll(".segbtn").forEach(b=>b.classList.toggle("on",b.dataset.mode===compDraft.mode));
  $("#compOrientSeg").querySelectorAll(".segbtn").forEach(b=>b.classList.toggle("on",b.dataset.orient===compDraft.orient));
  $("#compModeHint").textContent=K.fixed
    ?`A ${K.label.toLowerCase()} is portable, so parts are simply recorded as being in it.`
    :adv
    ?`You pick the exact ${K.one} when you store a part, and that position shows on the part.`
    :`A part is just recorded as being in this ${K.label.toLowerCase()}, nothing more. Right for bags and loose bins where a position can't be tracked.`;
  $("#compSizeBox").style.display=adv?"":"none";
  compSyncSecs();
}
/* V5.1: sections per cell (1–6). */
function compSyncSecs(){
  const K=compKind({kind:compDraft.kind}),n=compDraft.secs||1;
  $("#compSecOne").textContent=K.one;
  $("#compSecSeg").querySelectorAll(".segbtn").forEach(b=>b.classList.toggle("on",+b.dataset.secs===n));
  $("#compSecHint").textContent=n>1?`Each ${K.one} is split into ${n} sections, and each section can hold its own part (e.g. two kinds of display in one ${K.one}).`:`One part per ${K.one}.`;
}
function compSyncSize(){
  $("#compSizeSeg").querySelectorAll(".segbtn").forEach(b=>b.classList.toggle("on",b.dataset.size===compDraft.size));
  const K=compKind({kind:compDraft.kind});
  if(compDraft.size!=="custom"){const rc=K.sizes[compDraft.size]||K.sizes.medium;$("#compRows").value=rc[0];$("#compCols").value=rc[1];}
  $("#compCustom").style.display=compDraft.size==="custom"?"":"none";
  const rows=clampN($("#compRows").value,1,20),cols=clampN($("#compCols").value,1,20);
  $("#compSizeHint").textContent=`${rows} × ${cols} = ${rows*cols} ${K.one}${rows*cols===1?"":"s"}`;
  renderCompPreview();
}
function openComp(id){
  const c=id?state.compartments.find(x=>x.id===id):null;compEdit=id||null;
  $("#compTitle").textContent=id?"Edit compartment":"New compartment";
  $("#compName").value=c?c.name:"";$("#compLoc").value=c?(c.loc||""):"";
  compDraft={kind:c?(c.kind||"cabinet"):"cabinet",mode:c?compMode(c):"advanced",size:c?(c.size||"custom"):"medium",orient:c?compOrient(c):"h",secs:c?compSecs(c):2};
  compRenderKinds();
  if(c){$("#compRows").value=c.rows||6;$("#compCols").value=c.cols||3;}
  compSyncMode();compSyncSize();
  $("#compDelete").style.display=id?"inline-flex":"none";
  $("#compOverlay").classList.add("show");$("#compName").focus();
}
function clampN(v,lo,hi){v=parseInt(v,10);if(isNaN(v))v=lo;return Math.max(lo,Math.min(hi,v));}
function renderCompPreview(){const r=clampN($("#compRows").value,1,20),c=clampN($("#compCols").value,1,20);const g=$("#compPreview");const v=compDraft.orient==="v";g.classList.toggle("vert",v);g.style.gridTemplateColumns=`repeat(${c},${v?"minmax(18px,28px)":"1fr"})`;g.innerHTML=Array(r*c).fill('<div class="ppcell"></div>').join("");}
$("#compRows").oninput=()=>{compDraft.size="custom";compSyncSize();};
$("#compCols").oninput=()=>{compDraft.size="custom";compSyncSize();};
$("#compKind").onchange=()=>{const v=$("#compKind").value;$("#compKindOther").style.display=v==="__other"?"":"none";if(v!=="__other"){compDraft.kind=v;if(!compEdit)compDraft.secs=v==="cabinet"?2:1;compSyncMode();compSyncSize();}else{$("#compKindOther").focus();}};
$("#compKindOther").oninput=()=>{const v=$("#compKindOther").value.trim().toLowerCase();if(v){compDraft.kind=v;compSyncMode();compSyncSize();}};
$("#compModeSeg").querySelectorAll(".segbtn").forEach(b=>b.onclick=()=>{compDraft.mode=b.dataset.mode;compSyncMode();});
$("#compOrientSeg").querySelectorAll(".segbtn").forEach(b=>b.onclick=()=>{compDraft.orient=b.dataset.orient;compSyncMode();renderCompPreview();});
$("#compSizeSeg").querySelectorAll(".segbtn").forEach(b=>b.onclick=()=>{compDraft.size=b.dataset.size;compSyncSize();});
$("#compSecSeg").querySelectorAll(".segbtn").forEach(b=>b.onclick=()=>{compDraft.secs=+b.dataset.secs;compSyncSecs();});
function closeComp(){$("#compOverlay").classList.remove("show");}
$("#compClose").onclick=closeComp;$("#compOverlay").onclick=e=>{if(e.target===$("#compOverlay"))closeComp();};
$("#compDelete").onclick=async()=>{
  if(!(await pbAskDelete("Delete this compartment? Its positions and labels are lost (parts stay in your inventory).")))return;
  state.items.forEach(i=>{if(i.comp===compEdit)delete i.comp;});
  state.compartments=state.compartments.filter(x=>x.id!==compEdit);persist();closeComp();render();toast("Compartment deleted");
};
$("#compSave").onclick=()=>{
  const name=$("#compName").value.replace(/\s+/g," ").trim();if(!name)return toast("Give it a name");
  if(state.compartments.some(c=>c.id!==compEdit&&String(c.name||"").replace(/\s+/g," ").trim().toLowerCase()===name.toLowerCase()))return toast("A compartment called “"+name+"” already exists");
  let kind=compDraft.kind;
  if($("#compKind").value==="__other"){kind=$("#compKindOther").value.trim().toLowerCase();if(!kind)return toast("Type what kind of storage this is");if(!COMP_KINDS.some(x=>x.k===kind)&&!customKinds().includes(kind))customKinds().push(kind);}
  const KK=compKind({kind});
  const mode=KK.fixed?KK.fixed:(compDraft.mode==="simple"?"simple":"advanced");
  const orient=compDraft.orient==="v"?"v":"h";
  const rows=clampN($("#compRows").value,1,20),cols=clampN($("#compCols").value,1,20);
  const sections=clampN(compDraft.secs,1,6);
  const loc=$("#compLoc").value.trim();if(loc&&!state.locations.some(l=>l.toLowerCase()===loc.toLowerCase()))state.locations.push(loc);
  if(compEdit){
    const c=state.compartments.find(x=>x.id===compEdit);
    const old=c.cells||[],oc=c.cols||cols,or=c.rows||rows;const nc=[];
    for(let i=0;i<rows*cols;i++){const rr=Math.floor(i/cols),cc=i%cols;const oi=rr*oc+cc;nc.push((rr<or&&cc<oc&&old[oi])?old[oi]:emptyCell());}
    /* Positions that fall off a smaller grid: those parts stay "in" the unit (simple placement) rather than vanishing. */
    old.forEach((cell,oi)=>{const rr=Math.floor(oi/oc),cc=oi%oc;if(rr>=rows||cc>=cols)cellParts(cell).forEach(p=>{const it=state.items.find(i=>i.id===p.itemId);if(it)it.comp=c.id;});});
    /* Switching to simple keeps the grid data but the parts become "in the unit". */
    if(mode==="simple")nc.forEach(cell=>{cellParts(cell).forEach(p=>{const it=state.items.find(i=>i.id===p.itemId);if(it)it.comp=c.id;});if(cell){cell.parts=[];cellSync(cell);}});
    /* Fewer sections than before: parts in a section that no longer exists move to the last one (they stay in their cell). */
    nc.forEach(cell=>{if(!cell)return;cellParts(cell).forEach(p=>{if(p.section>sections)p.section=sections;});cellSync(cell);});
    Object.assign(c,{name,rows,cols,loc,cells:nc,kind,mode,size:compDraft.size,orient,sections});
  }else{
    const cells=Array.from({length:rows*cols},emptyCell);
    state.compartments.push({id:uid(),name,rows,cols,loc,cells,kind,mode,size:compDraft.size,orient,sections});
  }
  persist();closeComp();render();toast("Compartment saved");
};

/* ---------- one position (advanced units) ----------
   V5.1: the pop-up lists every section and what is in it. Adding, moving,
   taking out and the −/+ quantity buttons apply straight away (like the
   steppers on the cards); Save stores the label. */
let cellComp=null,cellIdx=-1;
function openCell(compId,idx){
  const c=state.compartments.find(x=>x.id===compId);if(!c)return;cellComp=compId;cellIdx=idx;
  if(!c.cells[idx])c.cells[idx]=emptyCell();
  const cell=c.cells[idx],K=compKind(c);
  $("#cellTitle").textContent=c.name+", "+K.one+" "+(idx+1);
  $("#cellLabel").value=cell.label||"";
  renderCellSecs();
  $("#cellOverlay").classList.add("show");$("#cellLabel").focus();
}
function renderCellSecs(){
  const c=state.compartments.find(x=>x.id===cellComp);if(!c)return;
  const cell=c.cells[cellIdx]||emptyCell(),K=compKind(c),n=compSecs(c),ps=cellParts(cell);
  const here=new Set(ps.map(p=>p.itemId));
  let html="";
  for(let sN=1;sN<=n;sN++){
    const its=ps.filter(p=>Math.min(p.section,n)===sN).map(p=>state.items.find(i=>i.id===p.itemId)).filter(Boolean);
    const moveOpts=Array.from({length:n},(_,k)=>k+1).filter(k=>k!==sN).map(k=>`<option value="sec:${k}">To section ${k}</option>`).join("")+`<option value="other">To another ${esc(K.one)} or compartment…</option><option value="out">Take it out (no location)</option>`;
    html+=`<div class="cellsec"><div class="cellsec-h">${n>1?"Section "+sN:"Stored here"}${its.length?"":' <span>· empty</span>'}</div>`+
      its.map(it=>`<div class="cellsec-p${Number(it.qty)===0?" out":isLow(it)?" low":""}"><span class="cs-th sm">${pbImgSrc(it.img)?`<img src="${esc(it.img)}" alt="" loading="lazy" decoding="async" data-peek="${esc(it.id)}">`:ic((TYPES[it.type]||TYPES.components).icon)}</span><button type="button" class="cs-name" data-csopen="${it.id}" title="Open this part"><span class="cs-id">${esc(it.partId||"")}</span>${esc(it.name)}</button><div class="stepper"><button type="button" data-csdec="${it.id}" title="Remove one">−</button><span class="cs-q">${it.qty}</span><button type="button" data-csinc="${it.id}" title="Add one">+</button></div><select class="filt cs-move" data-csmove="${it.id}" title="Move this part"><option value="">Move…</option>${moveOpts}</select></div>`).join("")+
      `<div class="cs-pick" data-cspick="${sN}"><input type="text" class="cs-find" placeholder="+ Add a part${n>1?" to section "+sN:""}, type to search…" autocomplete="off" spellcheck="false"><div class="cs-list" style="display:none"></div></div></div>`;
  }
  const box=$("#cellSecs");box.innerHTML=html;
  const done=msg=>{persist();render();renderCellSecs();if(msg)toast(msg);};
  /* "+ Add a part": a search box with small photos (type to filter by ID, name, value,
     package, maker, part number, Original ID or where it is now; ↑ ↓ Enter; hover a photo
     for the big preview). Replaces the plain dropdown, which couldn't search or show photos. */
  const cands=state.items.filter(i=>!here.has(i.id)).slice().sort((a,b)=>(a.partId||"").localeCompare(b.partId||""));
  const hay=new Map(cands.map(i=>[i.id,[i.partId,i.name,i.lcsc,i.value,i.package,i.mfr,i.mpn,i.code,compartmentOf(i.id)||i.loc].map(x=>String(x||"")).join(" ").toLowerCase()]));
  box.querySelectorAll("[data-cspick]").forEach(pk=>{
    const inp=pk.querySelector("input"),list=pk.querySelector(".cs-list"),sec=+pk.dataset.cspick;let rows=[],hi=0;
    const add=id=>{const it=state.items.find(i=>i.id===id);placeItem(id,{compId:c.id,idx:cellIdx,section:sec});if(it)it.loc="";done((it?it.name:"Part")+" → "+compartmentOf(id));};
    const mark=()=>list.querySelectorAll(".cs-opt").forEach((b,k)=>{b.classList.toggle("hi",k===hi);if(k===hi)b.scrollIntoView({block:"nearest"});});
    const paint=()=>{
      const q=inp.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
      rows=cands.filter(i=>q.every(t=>hay.get(i.id).includes(t))).slice(0,100);hi=0;
      list.innerHTML=rows.length?rows.map(i=>{const T=TYPES[i.type]||TYPES.components,w=compartmentOf(i.id);
        return `<button type="button" class="cs-opt" data-csid="${i.id}"><span class="cs-th">${pbImgSrc(i.img)?`<img src="${esc(i.img)}" alt="" loading="lazy" decoding="async" data-peek="${esc(i.id)}">`:ic(T.icon)}</span><span class="cs-ot"><span><b>${esc(i.partId||"")}</b>${esc(i.name)}</span><small>${w?"now in "+esc(w):"not placed yet"} · qty ${esc(i.qty)}</small></span></button>`;}).join("")
        :`<div class="hint" style="margin:6px 8px">No part matches “${esc(inp.value.trim())}”.</div>`;
      list.querySelectorAll("[data-csid]").forEach(b=>b.onmousedown=e=>{e.preventDefault();add(b.dataset.csid);});
      mark();
    };
    const open=()=>{if(list.style.display==="none"){list.style.display="";paint();}};
    inp.onfocus=open;inp.onclick=open;
    inp.oninput=()=>{list.style.display="";paint();};
    inp.onblur=()=>setTimeout(()=>{list.style.display="none";},150);
    inp.onkeydown=e=>{
      if(e.key==="ArrowDown"||e.key==="ArrowUp"){e.preventDefault();open();if(rows.length){hi=(hi+(e.key==="ArrowDown"?1:-1)+rows.length)%rows.length;mark();}}
      else if(e.key==="Enter"){e.preventDefault();if(rows[hi])add(rows[hi].id);}
      else if(e.key==="Escape"&&list.style.display!=="none"){e.preventDefault();e.stopPropagation();list.style.display="none";}
    };
  });
  box.querySelectorAll("[data-csinc]").forEach(b=>b.onclick=()=>{bump(b.dataset.csinc,1,true);renderCellSecs();});
  box.querySelectorAll("[data-csdec]").forEach(b=>b.onclick=()=>{bump(b.dataset.csdec,-1,true);renderCellSecs();});
  box.querySelectorAll("[data-csopen]").forEach(b=>b.onclick=()=>{closeCell();openModal(b.dataset.csopen);});
  box.querySelectorAll("[data-csmove]").forEach(sel=>sel.onchange=()=>{
    const id=sel.dataset.csmove,v=sel.value,it=state.items.find(i=>i.id===id);if(!v||!it)return;
    if(v.startsWith("sec:")){placeItem(id,{compId:c.id,idx:cellIdx,section:+v.slice(4)});done(it.name+" → "+compartmentOf(id));}
    else if(v==="out"){unplaceItem(id);done(it.name+" taken out (no location)");}
    else{closeCell();openPlaceMove(id);}
  });
}
function closeCell(){$("#cellOverlay").classList.remove("show");}
$("#cellClose").onclick=closeCell;$("#cellOverlay").onclick=e=>{if(e.target===$("#cellOverlay"))closeCell();};
$("#cellClear").onclick=()=>{const c=state.compartments.find(x=>x.id===cellComp);if(c&&c.cells[cellIdx]){c.cells[cellIdx]=emptyCell();persist();}closeCell();render();toast("Position cleared");};
$("#cellSave").onclick=()=>{const c=state.compartments.find(x=>x.id===cellComp);if(c){if(!c.cells[cellIdx])c.cells[cellIdx]=emptyCell();c.cells[cellIdx].label=$("#cellLabel").value.trim();persist();}closeCell();render();toast("Position updated");};

/* ---------- placement picker (from item form, or "Move" in a cell) ---------- */
let placeSel=null,placeMoveId=null,placeCur=null;
/* One place for every pick: the item form keeps it until Save; a Move applies it now. */
function placePick(sel){
  if(placeMoveId){
    const id=placeMoveId,it=state.items.find(i=>i.id===id);placeMoveId=null;
    placeItem(id,sel);if(it&&sel)it.loc="";persist();closePlace();render();
    if(it)toast(it.name+" → "+(compartmentOf(id)||"no location"));return;
  }
  placeSel=sel;updatePlaceLabel();closePlace();
}
function openPlaceMove(itemId){placeMoveId=itemId;const p=findPlacement(itemId);openPlace(p);}
function updatePlaceLabel(){
  const el=$("#fPlaceLabel");if(!el)return;
  const it=state.editId?state.items.find(i=>i.id===state.editId):null;
  const legacy=(it&&it.loc&&!placeSel)?` <span class="placelegacy">· old location text: ${esc(it.loc)}</span>`:"";
  if(placeSel){const c=state.compartments.find(x=>x.id===placeSel.compId);el.innerHTML=c?(ic(compKind(c).icon)+" "+esc(c.name)+(placeSel.idx>=0?" · "+esc(compCellName(c,placeSel.idx))+(compSecName(c,placeSel.section)?" · "+esc(compSecName(c,placeSel.section)):""):"")):"No location";}
  else el.innerHTML="No location"+legacy;
}
function openPlace(cur){
  if(cur===undefined||cur instanceof Event){cur=placeSel;placeMoveId=null;}
  const sel=$("#placeComp");
  sel.innerHTML=state.compartments.map(c=>`<option value="${c.id}">${esc(c.name)} (${esc(compKind(c).label)}${compMode(c)==="advanced"?", "+c.rows+"×"+c.cols:""})</option>`).join("");
  $("#placePickRow").style.display=state.compartments.length?"":"none";
  $("#placeNoneYet").style.display=state.compartments.length?"none":"";
  $("#placeNewName").value="";$("#placeNewKind").innerHTML=COMP_KINDS.map(k=>`<option value="${k.k}">${esc(k.label)}</option>`).join("");$("#placeNewKind").value="drawer";
  if(state.compartments.length){placeCur=cur||null;sel.value=(cur&&cur.compId)||state.compartments[0].id;renderPlaceGrid();}
  else{$("#placeGrid").innerHTML="";$("#placeSimple").style.display="none";}
  $("#placeOverlay").classList.add("show");
  if(!state.compartments.length)$("#placeNewName").focus();
}
/* Quick-create from the item form: a simple-mode unit, selected straight away. */
function placeQuickCreate(){
  const name=$("#placeNewName").value.replace(/\s+/g," ").trim();if(!name)return toast("Give the compartment a name");
  if(state.compartments.some(c=>String(c.name||"").replace(/\s+/g," ").trim().toLowerCase()===name.toLowerCase()))return toast("A compartment called “"+name+"” already exists");
  if(state.compartments.some(c=>c.name.toLowerCase()===name.toLowerCase()))return toast("You already have a compartment called that");
  const kind=$("#placeNewKind").value||"drawer",K=compKind({kind});
  const rc=K.sizes.medium;
  const c={id:uid(),name,rows:rc[0],cols:rc[1],loc:"",cells:Array.from({length:rc[0]*rc[1]},emptyCell),kind,mode:"simple",size:"medium",orient:"h",sections:kind==="cabinet"?2:1};
  state.compartments.push(c);persist();
  toast("Compartment created: "+name);placePick({compId:c.id,idx:-1});
}
function renderPlaceGrid(){
  const c=state.compartments.find(x=>x.id===$("#placeComp").value);const g=$("#placeGrid"),hint=$("#placeHint"),simpleBtn=$("#placeSimple");
  if(!c){g.innerHTML="";return;}
  g.classList.toggle("vert",compOrient(c)==="v");
  const K=compKind(c);
  $("#placeSecs").style.display="none";$("#placeSecs").innerHTML="";
  if(compMode(c)==="simple"){
    g.innerHTML="";g.style.display="none";
    hint.textContent=`This ${K.label.toLowerCase()} is in simple mode: the part is recorded as being in it, with no exact position.`;
    simpleBtn.style.display="";simpleBtn.textContent="Store in "+c.name;
    simpleBtn.onclick=()=>placePick({compId:c.id,idx:-1});
    return;
  }
  simpleBtn.style.display="none";g.style.display="";
  hint.textContent=`Tap a ${K.one} to store this part there.`;
  g.style.gridTemplateColumns=`repeat(${c.cols},${compOrient(c)==="v"?"minmax(30px,44px)":"1fr"})`;
  const me=placeMoveId||state.editId,n=compSecs(c);
  const names=cell=>cellParts(cell).map(p=>p.itemId===me?"this part":((state.items.find(x=>x.id===p.itemId)||{}).name||"")).filter(Boolean);
  g.innerHTML=(c.cells||[]).map((cell,i)=>{const nm=names(cell);const txt=(cell&&cell.label)||nm.join(" + ");const sel=placeCur&&placeCur.compId===c.id&&placeCur.idx===i;const filled=!!((cell&&cell.label)||nm.length);return `<div class="drawer ${filled?'filled':''} ${sel?'psel':''}" data-pi="${i}" title="${esc(txt||(K.one+' '+(i+1)))}"><span>${esc(txt||(i+1))}</span></div>`;}).join("");
  /* V5.1: a unit with sections asks which section after the cell is tapped. */
  g.querySelectorAll("[data-pi]").forEach(d=>d.onclick=()=>{
    const idx=+d.dataset.pi;if(n<2)return placePick({compId:c.id,idx,section:1});
    g.querySelectorAll(".drawer").forEach(x=>x.classList.toggle("psel",x===d));
    const ps=cellParts(c.cells[idx]),box=$("#placeSecs");
    box.innerHTML=`<div class="hint" style="margin:0 0 6px">Which section of ${esc(K.one)} ${esc(compCellName(c,idx))}?</div>`+Array.from({length:n},(_,k)=>k+1).map(sN=>{const nm=ps.filter(p=>p.section===sN).map(p=>p.itemId===me?"this part":((state.items.find(x=>x.id===p.itemId)||{}).name||""));return `<button type="button" class="btn-ghost placesec${placeCur&&placeCur.compId===c.id&&placeCur.idx===idx&&placeCur.section===sN?" on":""}" data-ps="${sN}"><b>Section ${sN}</b><span>${nm.length?esc(nm.join(", ")):"empty"}</span></button>`;}).join("");
    box.style.display="";
    box.querySelectorAll("[data-ps]").forEach(b=>b.onclick=()=>placePick({compId:c.id,idx,section:+b.dataset.ps}));
  });
}
function closePlace(){$("#placeOverlay").classList.remove("show");placeMoveId=null;}
$("#placeComp").onchange=renderPlaceGrid;
$("#placeClose").onclick=closePlace;$("#placeOverlay").onclick=e=>{if(e.target===$("#placeOverlay"))closePlace();};
$("#placeNone").onclick=()=>placePick(null);
$("#placeNewGo").onclick=placeQuickCreate;
$("#placeNewName").addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();placeQuickCreate();}});
$("#fPlaceBtn").onclick=openPlace;

/* ---------- Sync with compartments ----------
   Every free-text location still on an item (the V3 way: "Supplier drawer",
   "Shelf 2") becomes a compartment, you choose the type per location, and
   the items move into it (simple placement). A location that already matches
   a compartment's name just moves its items in. */
function syncCandidates(){
  const map=new Map();
  state.items.forEach(i=>{
    const l=String(i.loc||"").trim();if(!l)return;
    if(findPlacement(i.id))return;                                  // already placed somewhere
    const k=l.toLowerCase();
    if(!map.has(k)){map.set(k,{name:l,items:[],existing:state.compartments.find(c=>c.name.toLowerCase()===k)||null});}
    map.get(k).items.push(i);
  });
  return [...map.values()].sort((a,b)=>a.name.localeCompare(b.name));
}
function openSync(){
  const rows=syncCandidates();
  const body=$("#syncBody");
  if(!rows.length){body.innerHTML=`<div class="hint">Nothing to sync: every part with a location is already in a compartment.</div>`;$("#syncGo").style.display="none";}
  else{
    const kinds=COMP_KINDS.map(k=>`<option value="${k.k}">${esc(k.label)}</option>`).join("");
    body.innerHTML=`<div class="hint" style="margin-top:0">These location names are still plain text on your parts. Tick the ones to turn into compartments, pick what each one is, and the parts move in.</div>`+
      rows.map((r,i)=>`<div class="syncrow"><label class="ckrow" style="padding:0"><input type="checkbox" class="synck" data-i="${i}" checked></label><div class="syncname"><b>${esc(r.name)}</b><span>${r.items.length} part${r.items.length===1?"":"s"}${r.existing?" · compartment already exists, parts will move in":""}</span></div>${r.existing?"":`<select class="filt synckind" data-i="${i}">${kinds}</select>`}</div>`).join("");
    body.querySelectorAll(".synckind").forEach(s=>{const r=rows[+s.dataset.i];s.value=/drawer|cabinet/i.test(r.name)?"drawer":/shelf/i.test(r.name)?"shelf":/bag/i.test(r.name)?"bag":/box/i.test(r.name)?"box":/bin/i.test(r.name)?"bin":"drawer";});
    $("#syncGo").style.display="";
    $("#syncGo").onclick=()=>{
      let made=0,moved=0;
      rows.forEach((r,i)=>{
        const ck=body.querySelector('.synck[data-i="'+i+'"]');if(!ck||!ck.checked)return;
        let c=r.existing;
        if(!c){const kind=(body.querySelector('.synckind[data-i="'+i+'"]')||{}).value||"drawer",K=compKind({kind}),rc=K.sizes.medium;
          c={id:uid(),name:r.name,rows:rc[0],cols:rc[1],loc:"",cells:Array.from({length:rc[0]*rc[1]},emptyCell),kind,mode:"simple",size:"medium",orient:"h",sections:kind==="cabinet"?2:1};
          state.compartments.push(c);made++;}
        r.items.forEach(it=>{it.comp=c.id;it.loc="";moved++;});
      });
      persist();closeSync();render();
      toast((made?made+" compartment"+(made===1?"":"s")+" created, ":"")+moved+" part"+(moved===1?"":"s")+" moved in");
    };
  }
  $("#syncOverlay").classList.add("show");
}
function closeSync(){$("#syncOverlay").classList.remove("show");}
$("#syncClose").onclick=closeSync;$("#syncCancel").onclick=closeSync;$("#syncOverlay").onclick=e=>{if(e.target===$("#syncOverlay"))closeSync();};
$("#compSyncBtn").onclick=openSync;
if($("#compBarClose")){$("#compBarClose").innerHTML=ic("x");$("#compBarClose").onclick=()=>{state.settings.compBarHide=true;persist();$("#compBar").style.display="none";};}
