/* =====================================================================
   Parts Bin, Inventory list: stats, render, item cards, quantity steppers
   ===================================================================== */
/* ---------- render ---------- */
/* "Match values" search (14 Oct): with the switch on, a value typed in the search box
   matches every way of writing it. 10k = 10kΩ = 10K = 10000 = 10 kohm, 4k7 = 4.7k,
   100n = 100nF = 0.1µF, 2u2 = 2.2µ. m = milli and M = mega are kept apart. A unit in the
   search (Ω/R, F, H, V, A, W) must match; with no unit any unit matches. */
const PB_SI={p:1e-12,n:1e-9,u:1e-6,"µ":1e-6,m:1e-3,"":1,k:1e3,K:1e3,M:1e6,G:1e9};
function pbValUnit(u){u=(u||"").toLowerCase();if(u==="ω"||u==="r"||u.startsWith("ohm"))return "ohm";return u==="f"||u==="h"||u==="v"||u==="a"||u==="w"?u:"";}
function pbVals(str){
  const out=[],s=String(str||"").replace(/,/g,".");
  s.replace(/(\d+)([pnuµmkKMGR])(\d+)/g,(m0,a,p,b)=>{out.push({v:Number(a+"."+b)*(p==="R"?1:PB_SI[p]),u:p==="R"?"ohm":""});return " ";})
   .replace(/(\d+(?:\.\d+)?)\s*([pnuµmkKMG])?\s*(Ω|ohms?|R\b|F\b|H\b|V\b|A\b|W\b)?/g,(m0,n,p,u)=>{if(p||u)out.push({v:Number(n)*PB_SI[p||""],u:pbValUnit(u)});return " ";});
  return out.filter(x=>isFinite(x.v)&&x.v>0);
}
function pbValMatch(q,it){
  const want=pbVals(q);if(!want.length)return null;          /* not a value: fall back to normal search */
  const have=pbVals((it.value||"")+" "+(it.name||""));
  return want.every(w=>have.some(h=>Math.abs(h.v-w.v)<=w.v*1e-6&&(!w.u||!h.u||w.u===h.u)));
}
function scopeItems(){return state.tab==="all"?state.items.slice():state.items.filter(i=>i.type===state.tab)}
function isLow(it){return it.low>0&&Number(it.qty)<=Number(it.low)}
/* ---------- inventory filters (session-only, combine with search + sort) ---------- */
const listFilter={oid:"",stock:"all",loc:"",co:"",val:"",pkg:"",mfr:""};
/* Value / Package / Maker work like a parts catalogue's column filters (14 Oct). */
const PB_ATTR_F=[["val","value","#flVal","Any value"],["pkg","package","#flPkg","Any package"],["mfr","mfr","#flMfr","Any maker"]];
function filterActive(){return !!(listFilter.oid||listFilter.stock!=="all"||listFilter.loc||listFilter.co||listFilter.val||listFilter.pkg||listFilter.mfr);}
function filterCountActive(){return (listFilter.oid?1:0)+(listFilter.stock!=="all"?1:0)+(listFilter.loc?1:0)+(listFilter.co?1:0)+(listFilter.val?1:0)+(listFilter.pkg?1:0)+(listFilter.mfr?1:0);}
function applyListFilter(list){
  const oid=listFilter.oid.toLowerCase();
  if(oid)list=list.filter(i=>(i.lcsc||"").toLowerCase().includes(oid)||(i.moreIds||[]).some(x=>String(x.id||"").toLowerCase().includes(oid)));
  PB_ATTR_F.forEach(([k,field])=>{const w=listFilter[k];if(w)list=list.filter(i=>String(i[field]||"").trim().toLowerCase()===w.toLowerCase());});
  if(listFilter.co&&typeof itemHasCompany==="function")list=list.filter(i=>itemHasCompany(i,listFilter.co));
  if(listFilter.stock==="in")list=list.filter(i=>Number(i.qty)>0);
  else if(listFilter.stock==="low")list=list.filter(isLow);
  else if(listFilter.stock==="out")list=list.filter(i=>Number(i.qty)===0);
  if(listFilter.loc){
    if(listFilter.loc==="__none")list=list.filter(i=>!locOf(i));
    else{const want=listFilter.loc.toLowerCase();list=list.filter(i=>{const inC=compartmentOf(i.id);return (inC&&inC.toLowerCase().startsWith(want))||((i.loc||"").toLowerCase()===want);});}
  }
  return list;
}
/* Every place a part can be: free-text locations plus compartments. */
function filterLocOptions(){
  const set=new Set();
  state.items.forEach(i=>{if(i.loc)set.add(i.loc.trim());});
  const comps=state.compartments.map(c=>c.name);
  const locs=[...set].filter(l=>!comps.includes(l)).sort((a,b)=>a.localeCompare(b));
  return {comps:comps.sort((a,b)=>a.localeCompare(b)),locs};
}
function syncFilterUI(){
  const btn=$("#filterBtn");if(!btn)return;
  const n=filterCountActive();
  btn.classList.toggle("on",n>0);
  btn.innerHTML=ic("filter")+"<span>Filter & sort</span>"+(n?'<span class="fbadge">'+n+'</span>':"");
  $("#flOid").value=listFilter.oid;
  {const cs=$("#flCo");const cl=(state.settings.companies||[]);cs.innerHTML='<option value="">Any supplier</option>'+cl.map(c=>`<option value="${esc(c.id)}">${esc(c.name)}</option>`).join("");if(!cl.some(c=>c.id===listFilter.co))listFilter.co="";cs.value=listFilter.co;cs.parentElement.style.display=cl.length?"":"none";}
  $("#flStock").querySelectorAll(".segbtn").forEach(b=>b.classList.toggle("on",b.dataset.st===listFilter.stock));
  /* the values this tab's parts actually have, with how many of each */
  PB_ATTR_F.forEach(([k,field,sel,any])=>{const el=$(sel);if(!el)return;const m=new Map();scopeItems().forEach(i=>{const v=String(i[field]||"").trim();if(v)m.set(v,(m.get(v)||0)+1);});
    const vals=[...m.keys()].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}));el.innerHTML='<option value="">'+any+'</option>'+vals.map(v=>`<option value="${esc(v)}">${esc(v)} (${m.get(v)})</option>`).join("");
    if(!vals.includes(listFilter[k]))listFilter[k]="";el.value=listFilter[k];el.parentElement.style.display=vals.length?"":"none";});
  const o=filterLocOptions(),sel=$("#flLoc");
  sel.innerHTML='<option value="">Anywhere</option><option value="__none">No location set</option>'+
    (o.comps.length?'<optgroup label="Compartments">'+o.comps.map(c=>`<option value="${esc(c)}">${esc(c)}</option>`).join("")+'</optgroup>':"")+
    (o.locs.length?'<optgroup label="Locations">'+o.locs.map(l=>`<option value="${esc(l)}">${esc(l)}</option>`).join("")+'</optgroup>':"");
  sel.value=listFilter.loc;if(sel.value!==listFilter.loc){listFilter.loc="";sel.value="";}
}
function openFilter(){syncFilterUI();const p=$("#filterPop");p.style.left="";p.style.right="";p.classList.add("show");const r=p.getBoundingClientRect();if(r.right>window.innerWidth-8){p.style.left="auto";p.style.right="0";}$("#flOid").focus();}
function closeFilter(){$("#filterPop").classList.remove("show");}
function clearFilter(){listFilter.oid="";listFilter.stock="all";listFilter.loc="";listFilter.co="";listFilter.val="";listFilter.pkg="";listFilter.mfr="";syncFilterUI();render();}
(function(){
  const btn=$("#filterBtn");if(!btn)return;
  btn.onclick=e=>{e.stopPropagation();if($("#filterPop").classList.contains("show"))closeFilter();else openFilter();};
  $("#flOid").oninput=()=>{listFilter.oid=$("#flOid").value.trim();render();};
  $("#flStock").querySelectorAll(".segbtn").forEach(b=>b.onclick=()=>{listFilter.stock=b.dataset.st;syncFilterUI();render();});
  $("#flLoc").onchange=()=>{listFilter.loc=$("#flLoc").value;render();};
  {const ss=$("#searchScope");if(ss){const ph=()=>{const si=$("#search");if(si)si.placeholder=ss.value==="oid"?"Search the supplier's own numbers (Original ID)":ss.value==="pid"?"Search our Part IDs (C-0001 ...)":ss.value==="name"?"Search by name":"Search parts…";};
    ss.value=(state.settings&&state.settings.searchScope)||"all";ph();ss.onchange=()=>{state.settings.searchScope=ss.value;persist();ph();render();};}}
  {const sv=$("#searchVals");if(sv){sv.checked=!!state.settings.searchVals;sv.onchange=()=>{state.settings.searchVals=sv.checked;persist();render();};}}
  PB_ATTR_F.forEach(([k,,sel])=>{const el=$(sel);if(el)el.onchange=()=>{listFilter[k]=el.value;syncFilterUI();render();};});
  $("#flCo").onchange=()=>{listFilter.co=$("#flCo").value;syncFilterUI();render();};
  $("#flClear").onclick=clearFilter;
  $("#flDone").onclick=closeFilter;
  $("#filterPop").onclick=e=>e.stopPropagation();
  document.addEventListener("click",e=>{if(!e.target.closest(".filtwrap"))closeFilter();});
  document.addEventListener("keydown",e=>{if(e.key==="Escape"&&$("#filterPop").classList.contains("show"))closeFilter();});
  syncFilterUI();
})();
function render(){
  if(pbRowQ){clearTimeout(pbRowQ.timer);pbRowQ=null;}
  updateAddBtn();
  /* #grid is shared with projects/orders/archive/compartments, so the compact
     list layout is opt-in per render and always cleared first. */
  $("#grid").classList.remove("compactlist");$("#grid").classList.remove("dash");$("#stats").style.display="";const cb=$("#compBar");if(cb)cb.style.display="none";
  /* Line under the greeting: what this page is (the version now sits in the sidebar). */
  const sh=$("#subhead");if(sh)sh.textContent=state.tab==="dash"?"Dashboard · "+new Date().toLocaleDateString(undefined,{weekday:"long",day:"numeric",month:"long"}):state.tab==="all"?"All parts":({projects:"Projects",orders:"Orders",archive:"Archive",compartments:"Compartments"}[state.tab]||(TYPES[state.tab]&&TYPES[state.tab].label)||"");
  if(state.tab==="dash"){if(typeof renderDash==="function")renderDash();else{$("#toolbar").style.display="none";$("#stats").innerHTML="";$("#grid").innerHTML="";}return;}
  if(state.tab==="projects"){renderProjects();return;}
  if(state.tab==="orders"){renderOrders();return;}
  if(state.tab==="archive"){renderArchive();return;}
  if(state.tab==="compartments"){renderCompartments();return;}
  $("#toolbar").style.display="flex";
  const q=$("#search").value.toLowerCase().replace(/\s+/g," ").trim();   /* extra spaces never matter */
  const qt=q?q.split(" "):[],hit=s=>{s=String(s==null?"":s).toLowerCase().replace(/\s+/g," ");return qt.every(w=>s.includes(w));};   /* every word must be there, in any order (16 Dec) */
  const sort=$("#sortSel").value,lowOnly=$("#lowSel").value==="low";
  let list=scopeItems();
  const total=list.length,lowCount=list.filter(isLow).length,outCount=list.filter(i=>Number(i.qty)===0).length;
  const value=list.reduce((s,i)=>s+(Number(i.price||0)*Number(i.qty||0)),0);
  const units=list.reduce((s,i)=>s+Number(i.qty||0),0);
  const unitWord=state.tab==="all"?"Items":TYPES[state.tab].unit;
  const hv=!!state.settings.hideValue;
  $("#stats").innerHTML=`<div class="stat"><div class="n">${total}</div><div class="l">${unitWord}</div></div>`+(hv?"":`<div class="stat"><div class="n">${units}</div><div class="l">Total units</div></div>`)+`<div class="stat warn"><div class="n">${lowCount}</div><div class="l">Low stock</div></div><div class="stat danger"><div class="n">${outCount}</div><div class="l">Out of stock</div></div>`+(hv?"":`<div class="stat valstat"><div class="n">${money(value)}</div><div class="l">Inventory value</div></div>`)+pbEyeBtn(hv);
  /* Search also matches Original IDs (supplier catalogue numbers) since 14 Oct 2026 (asked for). */
  const vq=state.settings.searchVals&&q?$("#search").value.trim():"";
  if(vq&&list.some(i=>pbValMatch(vq,i)!==null)){list=list.filter(i=>pbValMatch(vq,i));}
  else if(q&&(state.settings.searchScope||"all")!=="all"){
    /* Search in one place only (21 Nov): a supplier's own number can look just like our Part ID, so it can be searched on its own. */
    const sc=state.settings.searchScope,oids=i=>[i.lcsc].concat((i.moreIds||[]).map(x=>x&&x.id)).filter(Boolean).join(" ").toLowerCase();
    list=list.filter(i=>sc==="oid"?hit(oids(i)):sc==="pid"?hit(i.partId||""):hit(i.name||""));
  }
  else if(q)list=list.filter(i=>hit(i.name+" "+(i.partId||"")+" "+(i.lcsc||"")+" "+(i.moreIds||[]).map(x=>x&&x.id||"").join(" ")+" "+locOf(i)+" "+(i.material||"")+" "+(i.colorName||"")+" "+(i.code||"")+" "+(i.value||"")+" "+(i.package||"")+" "+(i.mfr||"")+" "+(i.mpn||"")+" "+(i.notes||"")));
  if(lowOnly)list=list.filter(isLow);
  list=applyListFilter(list);
  /* "12 of 40" whenever anything narrows the list */
  const lc=$("#listCount");if(lc)lc.textContent=(q||lowOnly||filterActive())?(list.length+" of "+total):"";
  const fc=$("#filterCount");if(fc)fc.textContent=list.length+" match"+(list.length===1?"":"es");
  const fb=$("#filterBtn");if(fb){const n=filterCountActive();fb.classList.toggle("on",n>0);fb.innerHTML=ic("filter")+"<span>Filter & sort</span>"+(n?'<span class="fbadge">'+n+'</span>':"");}
  list.sort((a,b)=>{if(sort==="name")return a.name.localeCompare(b.name);if(sort==="id")return (a.partId||"").localeCompare(b.partId||"");if(sort==="qtyAsc")return a.qty-b.qty;if(sort==="qtyDesc")return b.qty-a.qty;if(sort==="valDesc")return (b.price*b.qty)-(a.price*a.qty);});
  /* Exactly what the user is looking at, after search + filter + sort.
     js/23-bom.js exports this when the scope is "This list". */
  state.viewList=list;
  const grid=$("#grid");
  if(!list.length){grid.innerHTML=`<div class="empty" style="grid-column:1/-1"><div class="big">${ic("box")}</div>${(q||lowOnly||filterActive())?`No matching items.${filterActive()?' <button class="btn-ghost" id="emptyClearFilter" style="margin-left:8px">Clear filters</button>':""}`:"Nothing here yet. Hit <b>Add item</b> to start."}</div>`;const ecf=$("#emptyClearFilter");if(ecf)ecf.onclick=clearFilter;return;}
  /* Compact list is a layout swap only, same list, same search/sort/filter
     above, same per-item wiring below (compactRow carries the identical
     data-edit / data-label / data-incu / data-decu hooks). */
  /* "photolist" (V5) is the compact list with a small photo per row. */
  const photoList=state.settings.listView==="photolist";
  const compact=state.settings.listView==="compact"||photoList;
  grid.classList.toggle("compactlist",compact);
  grid.classList.toggle("photolist",photoList);
  /* Big lists (speed pass, Nov 2026): paint the first screenful at once and add the rest in small
     chunks right after, so 1000 parts no longer block the click for ~100 ms. Drawn in one go instead
     when the page is scrolled (a shorter page would throw the scroll position away) or a find
     highlight is active. pbFlushRows() finishes the job on demand for anything that looks a row up. */
  const rows=list.map(compact?compactRow:card),head=compact?compactHeader():"";
  const byId=new Map(list.map(it=>[String(it.id),it.id]));
  /* One pass over the hooks instead of 7 lookups per part (14 Oct 2026: with
     1000 parts the old per-part querySelector calls took most of the draw time). */
  const wire=root=>{
    root.querySelectorAll("[data-edit],[data-label],[data-exp],[data-inc],[data-dec],[data-incu],[data-decu]").forEach(el=>{
      const d=el.dataset,k=d.edit??d.label??d.exp??d.inc??d.dec??d.incu??d.decu;
      if(!byId.has(k))return;const id=byId.get(k);
      if(d.edit!==undefined)el.onclick=()=>openModal(id);
      else if(d.label!==undefined)el.onclick=()=>openLabel(id);
      else if(d.exp!==undefined)el.onclick=e=>{e.stopPropagation();const c=el.closest(".card");c.classList.toggle("expanded");if(expanded.has(id))expanded.delete(id);else expanded.add(id);};
      else if(d.inc!==undefined)el.onclick=()=>bump(id,1,false);
      else if(d.dec!==undefined)el.onclick=()=>bump(id,-1,false);
      else if(d.incu!==undefined)el.onclick=()=>bump(id,1,true);
      else el.onclick=()=>bump(id,-1,true);
    });
    root.querySelectorAll("[data-copyid]").forEach(b=>b.onclick=e=>{
      e.stopPropagation();const v=b.dataset.copyid;
      try{ (navigator.clipboard&&navigator.clipboard.writeText?navigator.clipboard.writeText(v):Promise.reject()).then(()=>toast("Copied "+v)).catch(()=>toast("Couldn't copy")); }catch(_){ toast("Couldn't copy"); }
    });
    /* In compact mode the whole row opens the item (buttons/links still win). */
    if(compact)root.querySelectorAll(".crow:not(.crhead)").forEach(r=>{r.onclick=e=>{if(e.target.closest("button,a"))return;openModal(r.dataset.card);};});
  };
  let scrolled=false;for(let e=grid;e;e=e.parentElement)if(e.scrollTop>0){scrolled=true;break;}
  const FIRST=60;
  if(rows.length>FIRST+60&&!scrolled&&!(typeof pbPin!=="undefined"&&pbPin)){
    grid.innerHTML=head+rows.slice(0,FIRST).join("");wire(grid);
    pbRowQ={rows,i:FIRST,wire,grid,last:grid.lastElementChild,timer:setTimeout(()=>pbRowsPump(false),0)};
  }else{grid.innerHTML=head+rows.join("");wire(grid);}
}
let pbRowQ=null;
function pbRowsPump(all){
  const q=pbRowQ;if(!q)return;
  if(!q.last||!q.last.isConnected){pbRowQ=null;return;}
  do{
    const t=document.createElement("template");t.innerHTML=q.rows.slice(q.i,q.i+150).join("");q.i+=150;
    q.wire(t.content);const l=t.content.lastElementChild;q.grid.appendChild(t.content);if(l)q.last=l;
  }while(all&&q.i<q.rows.length);
  if(q.i>=q.rows.length)pbRowQ=null;else q.timer=setTimeout(()=>pbRowsPump(false),0);
}
/* Finish drawing a big list now (find / scan / show-in-list need the real row). */
function pbFlushRows(){if(pbRowQ){clearTimeout(pbRowQ.timer);pbRowsPump(true);}}
/* One-line inventory row used when Settings → Inventory view is "Compact list".
   Deliberately carries the same data-* hooks as card() so render()'s wiring is
   shared. No photo is emitted at all here, the space is reclaimed, not hidden. */
function compactRow(it){
  const low=isLow(it),out=Number(it.qty)===0;
  const T=TYPES[it.type]||TYPES.components;
  const inDrawer=compartmentOf(it.id),ploc=inDrawer||it.loc||"";
  const isPack=it.perPack>0,packs=isPack?(+(it.qty/it.perPack).toFixed(2)):it.qty;
  const qtyTitle=isPack?`${packs} pack${packs===1?'':'s'} · ${it.qty} units`:`${it.qty} in stock`;
  const stateTitle=out?", out of stock":(low?", low stock":"");
  return `<div class="crow ${out?'out':low?'low':''}" data-card="${it.id}" title="${esc(it.name)}${stateTitle}">`+
    (state.settings.listView==="photolist"
      ? `<span class="cr-t cr-thumb" title="${esc(T.one)}">${pbImgSrc(it.img)?`<img src="${esc(it.img)}" alt="" loading="lazy" decoding="async" data-peek="${esc(it.id)}">`:(typeof phAutoSrc==="function"&&phAutoSrc(it))?`<img class="autoimg" src="${phAutoSrc(it)}" alt="" data-auto="1" data-peek="${esc(it.id)}">`:ic(T.icon)}</span>`
      : `<span class="cr-t" title="${esc(T.one)}">${ic(T.icon)}</span>`)+
    `<span class="cr-id">${esc(it.partId||"-")}</span>`+
    `<span class="cr-name" title="${esc(it.name)}">${esc(it.name)}</span>`+
    `<span class="cr-lcsc">${it.lcsc?`<button type="button" class="crcopy" data-copyid="${esc(it.lcsc)}" title="Copy Original ID (${esc(it.lcsc)})">${ic("copy")}<span>${esc(pbMidCut(it.lcsc,16))}</span></button>`:""}</span>`+
    `<span class="cr-loc"${ploc?` title="${esc(ploc)}"`:""}>${ploc?ic(inDrawer?"grid":"pin")+esc(ploc):""}</span>`+
    `<span class="cr-price">${it.price>0?money(it.price):""}</span>`+
    `<span class="cr-qty" title="${esc(qtyTitle)}">${out?`<span class="cr-st out">${ic("warn")}Out</span>`:low?`<span class="cr-st low">${ic("warn")}Low</span>`:""}<b>${it.qty}</b>${isPack?`<i>×${it.perPack}</i>`:""}</span>`+
    `<span class="cr-act">`+
      `<button class="iconbtn" data-decu="${it.id}" title="Remove one">−</button>`+
      `<button class="iconbtn" data-incu="${it.id}" title="Add one">+</button>`+
      (it.link?`<a class="iconbtn crbuy" href="${esc(it.link)}" target="_blank" rel="noopener" title="Buy more of this">${ic("cart")}</a>`:`<span class="iconbtn crbuy-none" aria-hidden="true"></span>`)+
      `<button class="iconbtn" data-label="${it.id}" title="Barcode label">${ic("tag")}</button>`+
      `<button class="iconbtn" data-edit="${it.id}" title="Edit">${ic("edit")}</button>`+
    `</span>`+
  `</div>`;
}
/* Header row for the compact list, labels the columns so the two IDs are clear. */
/* keep both ends of a long ID, cut the middle */
window.pbMidCut=function(s,max){s=String(s==null?"":s);max=max||16;if(s.length<=max)return s;const a=Math.ceil((max-1)/2),b=Math.floor((max-1)/2);return s.slice(0,a)+"…"+s.slice(s.length-b);};
function compactHeader(){
  return `<div class="crow crhead" aria-hidden="true">`+
    `<span class="cr-t"></span>`+
    `<span class="cr-id" title="Parts Bin's own ID for this item">ID</span>`+
    `<span class="cr-name">Name</span>`+
    `<span class="cr-lcsc" title="The supplier's / original catalogue ID">Orig. ID</span>`+
    `<span class="cr-loc">Loc</span>`+
    `<span class="cr-price">Price</span>`+
    `<span class="cr-qty">Qty</span>`+
    `<span class="cr-act"></span>`+
  `</div>`;
}
function card(it){
  const low=isLow(it);const out=Number(it.qty)===0;const shop=shopName(it.link);const T=TYPES[it.type]||TYPES.components;
  const fit=it.imgFit||"cover",pos=it.imgPos||"50% 50%";const z=it.imgZoom||1;const tf=fit==='cover'&&z!==1?`;transform:scale(${z});transform-origin:${pos}`:'';
  const img=pbImgSrc(it.img)?`<img src="${esc(it.img)}" loading="lazy" decoding="async" referrerpolicy="no-referrer" data-t="${it.type}" style="object-fit:${fit};object-position:${pos}${tf}" onerror="imgFail(this)">`:(typeof phAutoSrc==="function"&&phAutoSrc(it))?`<img class="autoimg" src="${phAutoSrc(it)}" alt="" data-auto="1" style="object-fit:contain">`:`<div class="ph">${ic(T.icon)}</div>`;
  const swatch=it.type==='filament'&&it.color?`<div class="swatch" style="background:${it.color}"></div>`:"";
  const lowText="Low stock";
  const meta=[];
  meta.push(`<span class="chip">${ic("id")}<b>${esc(it.partId||"-")}</b></span>`);
  if(state.tab==="all")meta.push(`<span class="chip">${ic(T.icon)} ${T.one}</span>`);
  if(it.type==='filament'){if(it.material)meta.push(`<span class="chip"><b>${esc(it.material)}</b></span>`);if(it.dia)meta.push(`<span class="chip">${esc(it.dia)}</span>`);if(it.colorName)meta.push(`<span class="chip">${esc(it.colorName)}</span>`);if(it.weight)meta.push(`<span class="chip">${esc(it.weight)} g left</span>`);}
  const inDrawer=compartmentOf(it.id);const ploc=inDrawer||it.loc;if(ploc)meta.push(`<span class="chip">${ic(inDrawer?"grid":"pin")}<b>${esc(ploc)}</b></span>`);
  if(it.code)meta.push(`<span class="chip">${ic("code")} ${esc(it.code)}</span>`);
  (typeof itemOrigIds==="function"?itemOrigIds(it):(it.lcsc?[{co:"",id:it.lcsc}]:[])).forEach(x=>{const cn=x.co&&typeof companyName==="function"?companyName(x.co):"";meta.push(`<button type="button" class="chip oidchip" data-copyid="${esc(x.id)}" title="Original ID${cn?" from "+esc(cn):""}. Click to copy">${ic("copy")}<span>${esc(x.id)}</span>${cn?` <span class="cochip">${esc(cn)}</span>`:""}</button>`);});
  if(it.price>0)meta.push(`<span class="chip">${money(it.price)} ea</span>`);
  const isPack=it.perPack>0;const packs=isPack?(+(it.qty/it.perPack).toFixed(2)):it.qty;const qtyHtml=isPack?`<span class="num">${packs}</span><span style="color:var(--mut)">${packs===1?'pack':'packs'} · <b style="color:var(--txt)">${it.qty}</b> units</span>`:`<span class="num">${it.qty}</span><span style="color:var(--mut)">in stock</span>`;
  const unitRow=`<div class="ctlrow"><span class="ctll">${isPack?'Exact units (e.g. one broke)':'Quantity'}</span><div class="stepper"><button data-decu="${it.id}">−</button><span class="ctlv">${it.qty}</span><button data-incu="${it.id}">+</button></div></div>`;
  const packRowC=isPack?`<div class="ctlrow"><span class="ctll">Whole packs (×${it.perPack})</span><div class="stepper"><button data-dec="${it.id}">−</button><span class="ctlv">${packs}</span><button data-inc="${it.id}">+</button></div></div>`:``;
  const controls=packRowC+unitRow;
  const qtyBlock=isPack
    ? `<div class="qty">${qtyHtml}<button class="iconbtn expandbtn" data-exp="${it.id}" title="Adjust stock">${ic("chev")}</button></div><div class="controls">${controls}</div>`
    : `<div class="qty">${qtyHtml}<div class="stepper"><button data-decu="${it.id}">−</button><button data-incu="${it.id}">+</button></div></div>`;
  /* Long supplier names stay on one line: a bit smaller from 14 letters, then "…" (full text on hover). */
  const buyTxt=shop?'Buy at '+shop:'Buy more';
  const buy=it.link?`<a href="${esc(it.link)}" target="_blank" rel="noopener" title="${esc(buyTxt)}"><div class="buybtn">${ic("cart")}<span class="buytxt">${shop?`<span class="buyat">Buy at </span>${esc(shop)}`:esc(buyTxt)}</span></div></a>`:`<div class="buybtn disabled" style="flex:1">No link</div>`;
  const badge=(out?`<div class="outbadge">${ic("warn")}Out of stock</div>`:low?`<div class="lowbadge">${ic("warn")}${lowText}</div>`:"")+`<div class="pid">${esc(it.partId||'')}</div>`;
  return `<div class="card ${out?'out':low?'low':''} ${expanded.has(it.id)?'expanded':''}" data-card="${it.id}"><div class="thumb">${img}${badge}${swatch}</div><div class="cbody"><div class="cname">${esc(it.name)}</div><div class="meta">${meta.join("")}</div>${qtyBlock}</div><div class="cfoot">${buy}<button class="iconbtn" data-label="${it.id}" title="Barcode label">${ic("tag")}</button><button class="iconbtn" data-edit="${it.id}" title="Edit">${ic("edit")}</button></div></div>`;
}
const expanded=new Set();
function bump(id,d,unit){const it=state.items.find(i=>i.id===id);if(!it)return;const step=unit?1:(it.perPack>0?it.perPack:1);it.qty=Math.max(0,Number(it.qty)+d*step);persist();render()}


/* V5: hide / show the inventory value (hover the stat, click the small button).
   Remembered in settings so it stays hidden while filming or sharing the screen. */
/* Small muted eye button: hides/shows the money value and unit totals (settings.hideValue). Hidden = nothing on screen says so. */
function pbEyeBtn(hidden){const o=hidden?'<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>':'<path d="M17.9 17.9A10.4 10.4 0 0 1 12 19c-6.4 0-10-7-10-7a17.6 17.6 0 0 1 4.1-5M9.9 5.2A9.7 9.7 0 0 1 12 5c6.4 0 10 7 10 7a17.7 17.7 0 0 1-2.2 3.2M1 1l22 22M9.9 9.9a3 3 0 0 0 4.2 4.2"/>';return `<button type="button" class="pb-eye" data-valeye="1" title="${hidden?"Show totals":"Hide totals"}" aria-label="${hidden?"Show totals":"Hide totals"}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${o}</svg></button>`;}
document.addEventListener("click",e=>{const b=e.target.closest("[data-valeye]");if(!b)return;state.settings.hideValue=!state.settings.hideValue;persist();render();});

/* V5 "List with photos": hovering a row's small photo shows it bigger in a
   floating preview next to the row (not full screen); it follows the pointer
   and disappears when the pointer leaves the photo. */
(function(){
  const peek=document.createElement("div");peek.id="thumbPeek";peek.className="thumbpeek";document.body.appendChild(peek);
  let on=null;
  function place(e){const w=peek.offsetWidth||260,h=peek.offsetHeight||260;let x=e.clientX+18,y=e.clientY-h/2;if(x+w>window.innerWidth-8)x=e.clientX-w-18;y=Math.max(8,Math.min(window.innerHeight-h-8,y));peek.style.left=x+"px";peek.style.top=y+"px";}
  document.addEventListener("mouseover",e=>{const img=e.target.closest&&e.target.closest("img[data-peek]");if(!img||img===on)return;on=img;const it=state.items.find(i=>i.id===img.dataset.peek);if(!it)return;const src=pbImgSrc(it.img)?it.img:(img.dataset.auto?img.src:"");if(!src)return;peek.innerHTML='<img src="'+esc(src)+'" alt=""><div class="tp-name">'+esc(it.name)+(img.dataset.auto?' <span class="tp-note">(drawing, no photo yet)</span>':'')+'</div>';peek.classList.add("show");place(e);});
  document.addEventListener("mousemove",e=>{if(on)place(e);});
  document.addEventListener("mouseout",e=>{if(on&&e.target===on){on=null;peek.classList.remove("show");}});
  document.addEventListener("scroll",()=>{on=null;peek.classList.remove("show");},true);
})();
