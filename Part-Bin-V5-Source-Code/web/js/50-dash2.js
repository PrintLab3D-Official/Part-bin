/* =====================================================================
   Parts Bin, Dashboard layout (Nov 2026)
   Fits the Dashboard to one screen: picks the wide or narrow layout, gives each
   block as many 36px rows as its real height allows, draws the drawer map.
   Redraws on every size change (ResizeObserver on #grid). Nothing here stores data.
   ===================================================================== */
function pbd2Links(narrow){
  const sh=$("#subhead");if(!sh)return;
  let el=$("#dashLinks");
  if(!el){el=document.createElement("span");el.id="dashLinks";el.className="d2-links";sh.insertAdjacentElement("afterend",el);
    el.onclick=e=>{const b=e.target.closest("[data-d2l]");if(!b)return;if(b.dataset.d2l==="chg")pbd2OpenChanges();else pbd2Go("comp");};}
  el.style.display="";
  const hid=pbdHidden();
  el.innerHTML=(narrow&&!hid.includes("map")?`<button type="button" data-d2l="map">Drawer map</button>`:"")+(hid.includes("changes")?"":`<button type="button" data-d2l="chg" title="What changed recently, yours and Claude's">Changes</button>`);
}
function pbd2Cell(c,i){
  /* Same cells as before (34x22; ok filled, low part-filled, out crossed). A cell with 2+ sections is divided into equal parts, each drawn in the same style from its own status. */
  const cell=(c.cells||[])[i],ps=cellParts(cell).map(p=>({s:p.section||1,it:state.items.find(x=>x.id===p.itemId)})).filter(x=>x.it);
  const n=Math.max(ps.length,compSecs(c)),cls=it=>pbdIsOut(it)?"out":isLow(it)?"low":"ok";
  const attr=(tip)=>`type="button" data-dash-cell="${esc(c.id)}|${i}" aria-label="${esc(tip)}"`;
  if(n<=1){const p=ps[0],st=p?cls(p.it):"";const tip=c.name+" · "+compCellName(c,i)+(p?": "+p.it.name:": empty");return `<button ${attr(tip)} class="cell ${st}"></button>`;}
  const all=[],strips=[],k=Math.min(n,3);
  for(let s=1;s<=n;s++){const p=ps.find(x=>x.s===s);all.push("section "+s+": "+(p?p.it.name:"empty"));if(s<=k)strips.push(`<span class="ss ${p?cls(p.it):""}" style="top:${(s-1)*100/k}%;height:${100/k}%"></span>`);}
  return `<button ${attr(c.name+" · "+compCellName(c,i)+" · "+all.join(", "))} class="cell split">${strips.join("")}</button>`;
}
function pbd2Map(grid){
  const mb=grid.querySelector(".mapblk"),box=mb&&mb.querySelector(".map");if(!box)return;
  const cabs=(state.compartments||[]).filter(c=>compMode(c)==="advanced"&&c.rows>0&&c.cols>0);
  if(!cabs.length){box.innerHTML=`<p class="mut">No drawers drawn yet. Add a cabinet under Compartments to see it here.</p>`;return;}
  mb.style.maxHeight=Math.floor(grid.clientHeight*0.5)+"px";
  const keep=box.querySelector('.dash-cabs')?box.querySelector('.dash-cabs').scrollLeft:0;
  box.innerHTML=`<div class="dash-legend dash-maplegend"><span><i class="cell"></i>Empty</span><span><i class="cell ok"></i>Stocked</span><span><i class="cell low"></i>Low</span><span><i class="cell out"></i>Out</span></div><div class="dash-cabs">`+
    cabs.map(c=>{let cells="";for(let i=0;i<c.rows*c.cols;i++)cells+=pbd2Cell(c,i);
      return `<div class="dash-cab"><h3>${esc(c.name)}${pbdHasSize(c)?"":` <span>${c.rows}x${c.cols}</span>`}</h3><div class="dash-cgrid" style="grid-template-columns:repeat(${c.cols},34px)">${cells}</div></div>`;}).join("")+`</div>`;
  const cb=box.querySelector('.dash-cabs');if(cb){cb.scrollLeft=keep;cb.onwheel=e=>{if(Math.abs(e.deltaY)>Math.abs(e.deltaX)&&cb.scrollWidth>cb.clientWidth){cb.scrollLeft+=e.deltaY;e.preventDefault();}};}
}
const PBD2_EMPTY={attn:"Every part is above its low-stock level.",today:"Nothing coming up.",orders:"Nothing on order.",projects:"No open projects."};
function pbd2Fit(){
  const grid=$("#grid"),main=document.querySelector("main.main");if(!grid)return;
  const on=state.tab==="dash";
  document.body.classList.toggle("on-dash",on);
  if(!on){const l=$("#dashLinks");if(l)l.style.display="none";return;}
  if(!grid.classList.contains("dash2")){pbd2Links(false);return;}
  /* a screen turned on its side: everything in one column, drawer map included */
  const tall=innerHeight>innerWidth&&innerWidth>=600;
  const narrow=!tall&&(main.clientWidth<1100||innerHeight<760);
  /* 19 Dec (bug 13): the drawer map only stays when the window is tall enough for it AND for two useful cards beside it; otherwise it is the "Drawer map" link, so the cards are never squashed to one row */
  const roomy=grid.clientHeight>=800;
  grid.classList.toggle("narrow",narrow);pbd2Links(narrow||!roomy);
  const has=k=>!!grid.querySelector('[data-sec="'+k+'"]'),A=has("attn"),U=has("today"),O=has("orders"),P=has("projects"),M=has("map")&&!narrow&&roomy;
  grid.classList.toggle("nomap",has("map")&&!narrow&&!roomy);
  const tallRow={attn:"minmax(0,1.7fr)",today:"minmax(0,.8fr)",orders:"minmax(0,.8fr)",projects:"minmax(0,.8fr)",map:"auto"};
  let lines=[],stock,cols,rowsDef=["auto"];
  if(tall){
    cols="minmax(0,1fr)";stock="stock";
    ["attn","today","orders","projects","map"].forEach(k=>{if(has(k)){lines.push(k);rowsDef.push(tallRow[k]);}});
  }else if(!narrow){
    const R=[];if(U&&O)R.push(["today","orders"]);else if(U||O){const x=U?"today":"orders";R.push([x,x]);}
    if(P)R.push(["projects","projects"]);if(M)R.push(["map","map"]);
    cols=A?"1.8fr 1fr 1fr":"1fr 1fr";stock=A?"stock stock stock":"stock stock";
    lines=R.length?R.map(r=>(A?"attn ":"")+r.join(" ")):(A?["attn attn attn"]:[]);
    rowsDef=rowsDef.concat(lines.map(l=>/map/.test(l)?"auto":"minmax(0,1fr)"));
  }else{
    cols="1fr 1fr";stock="stock stock";const R=[];if(U)R.push("today");if(O)R.push("orders");
    if(A){if(R.length)R.forEach(x=>lines.push("attn "+x));else lines.push("attn attn");}else R.forEach(x=>lines.push(x+" "+x));
    if(P)lines.push("projects projects");
    rowsDef=rowsDef.concat(lines.map(()=>"minmax(0,1fr)"));
  }
  grid.style.gridTemplateColumns=cols;grid.style.gridTemplateRows=rowsDef.join(" ");
  grid.style.gridTemplateAreas=[stock].concat(lines).map(l=>'"'+l+'"').join(" ");
  if(M)pbd2Map(grid);
  grid.classList.toggle("compact",innerHeight<740);
  grid.querySelectorAll("[data-list]").forEach(el=>{
    const k=el.dataset.list,all=pbd2L[k]||[],host=el.querySelector("tbody")||el;
    const msg=PBD2_EMPTY[k];
    host.innerHTML=all.length?all.slice(0,300).map(pbd2Row[k]).join(""):(host.tagName==="TBODY"?`<tr><td colspan="6" class="mut">${msg}</td></tr>`:`<p class="mut">${msg}</p>`);
    const rows=()=>host.querySelectorAll(".d2row");
    /* nothing is cut: a box that has more rows than fit simply scrolls (no scrollbar), 21 Nov */
    const a=el.parentNode.querySelector(".d2all");a.textContent=k==="today"?"Calendar":"";a.style.display=a.textContent?"":"none";
  });
  pbd2Trim(grid);
}
/* A card shows only rows that fit whole (a row cut in half looked broken); how many are left out is said in its title ("+3 more"). */
function pbd2Trim(grid){
  grid.querySelectorAll("[data-list]").forEach(el=>{
    const rows=[...el.querySelectorAll(".d2row")];rows.forEach(r=>{r.style.display="";});el.scrollTop=0;
    const lim=el.getBoundingClientRect().bottom+0.5;let hidden=0,cut=false;
    rows.forEach((r,i)=>{if(cut||(i>0&&r.getBoundingClientRect().bottom>lim)){cut=true;r.style.display="none";hidden++;}});
    const h=el.closest(".dash-sec")&&el.closest(".dash-sec").querySelector("h2");if(!h)return;
    let m=h.querySelector(".d2more");
    if(hidden){if(!m){m=document.createElement("small");m.className="d2more";const all=h.querySelector(".d2all");h.insertBefore(m,all||null);}m.textContent="+"+hidden+" more";}
    else if(m)m.remove();
  });
}
document.addEventListener("keydown",e=>{const c=e.target.closest&&e.target.closest("[data-dash-cell]");if(c&&(e.key==="Enter"||e.key===" ")){e.preventDefault();c.click();}});
(function(){
  if(typeof render!=="function")return;
  const orig=render;
  const clearTmp=()=>{if(!window.pbTmpLow)return;window.pbTmpLow=false;try{if(listFilter.stock==="low")listFilter.stock="all";syncFilterUI();}catch(_){}};
  const chip=()=>{let c=$("#pbTmpFilter");if(window.pbTmpLow&&state.tab==="all"){if(!c){c=document.createElement("div");c.id="pbTmpFilter";c.className="pb-tmpfilter";c.innerHTML='<span>Showing low and out only</span><button type="button" title="Show everything again" aria-label="Clear the low and out filter">×</button>';c.querySelector("button").onclick=()=>{clearTmp();render();};const tb=$("#toolbar");tb.parentNode.insertBefore(c,tb);}}else if(c)c.remove();};
  render=function(){if(window.pbTmpLow&&(state.tab!=="all"||listFilter.stock!=="low"))clearTmp();const g=$("#grid");if(state.tab!=="dash"&&g){g.classList.remove("dash2","narrow");g.style.gridTemplateColumns="";g.style.gridTemplateRows="";g.style.gridTemplateAreas="";}   /* the Dashboard sets these inline; they made the card grid 3 uneven columns (huge cards) after visiting it */const r=orig.apply(this,arguments);try{chip();}catch(_){}if(state.tab!=="dash"){try{pbd2Fit();}catch(_){}}return r;};
  let raf=0;const again=()=>{if(state.tab!=="dash"||raf)return;raf=requestAnimationFrame(()=>{raf=0;try{pbd2Fit();}catch(_){}});};
  const g=$("#grid");if(g&&typeof ResizeObserver==="function")new ResizeObserver(again).observe(g);
  window.addEventListener("resize",again);
  if(document.fonts&&document.fonts.ready)document.fonts.ready.then(again);
  if(state.tab==="dash")try{render();}catch(_){}
})();

/* hover over a drawer: a small box says what is in it (as in the old Parts Bin) */
(function(){let cur=null;
  document.addEventListener("mouseover",e=>{const b=e.target.closest&&e.target.closest("[data-dash-cell]");
    if(!b){if(cur){cur=null;try{pbdTip(null);}catch(_){}}return;}
    if(b===cur)return;cur=b;const p=b.dataset.dashCell.split("|");try{pbdTip(b,p[0],+p[1]);}catch(_){}});
  document.addEventListener("scroll",()=>{if(cur){cur=null;try{pbdTip(null);}catch(_){}}},true);
})();
