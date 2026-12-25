/* =====================================================================
   Parts Bin, Labels: Code-39 barcodes, single + sheet printing
   ===================================================================== */
/* ---------- Code 39 barcode ---------- */
const C39={"0":"111221211","1":"211211112","2":"112211112","3":"212211111","4":"111221112","5":"211221111","6":"112221111","7":"111211212","8":"211211211","9":"112211211","A":"211112112","B":"112112112","C":"212112111","D":"111122112","E":"211122111","F":"112122111","G":"111112212","H":"211112211","I":"112112211","J":"111122211","K":"211111122","L":"112111122","M":"212111121","N":"111121122","O":"211121121","P":"112121121","Q":"111111222","R":"211111221","S":"112111221","T":"111121221","U":"221111112","V":"122111112","W":"222111111","X":"121121112","Y":"221121111","Z":"122121111","-":"121111212",".":"221111211"," ":"122111211","$":"121212111","/":"121211121","+":"121112121","%":"111212121","*":"121121211"};
function code39SVG(data){data=String(data).toUpperCase().replace(/[^0-9A-Z\-\. \$\/\+%]/g,"");const seq="*"+data+"*";const N=1,W=3,h=90,M=14;let x=M;const r=[];for(let c=0;c<seq.length;c++){const pat=C39[seq[c]];if(!pat)continue;for(let i=0;i<9;i++){const w=(pat[i]==="2"?W:N);if(i%2===0)r.push(`<rect x="${x}" y="0" width="${w}" height="${h}"/>`);x+=w;}x+=N;}const total=x+M;return `<svg viewBox="0 0 ${total} ${h}" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg"><rect x="0" y="0" width="${total}" height="${h}" fill="#fff"/><g fill="#000">${r.join("")}</g></svg>`;}
let labelId=null;
/* V5: every label is the same size. The name has a fixed two-line box; a name
   that won't fit gets a smaller font on THAT label only (never below ~65% of the
   normal size), and if it still won't fit it ends in "…". The barcode and ID
   never change size. Sizes are worked out from the label's printed width. */
const LBL_GEOM={ /* base font px, min font px, label text width mm: [single, sheet] */
  xs:{f:8.5,min:6,w:[38,46]}, sm:{f:11,min:7.5,w:[55,60]}, md:{f:14,min:9,w:[80,94]}, lg:{f:19,min:12.5,w:[120,194]}};
function labelNameFont(name,size,sheet){
  const g=LBL_GEOM[size]||LBL_GEOM.md,wpx=(sheet?g.w[1]:g.w[0])*3.78-(size==="xs"?8:16),boxH=g.f*1.2*2,len=String(name||"").length*1.06;
  for(let f=g.f;f>=g.min;f-=0.5){const lines=Math.floor(boxH/(f*1.2)+0.01),cpl=Math.floor(wpx/(f*0.56));if(lines*cpl>=len)return f;}
  return -g.min;   /* negative = still too long at the smallest size: end it with "…" */
}
function buildLabel(it,size,sheet){const l=locOf(it);const r=labelNameFont(it.name,size||labelSize||"md",!!sheet),f=Math.abs(r);const g=LBL_GEOM[size||labelSize||"md"]||LBL_GEOM.md;const clamp=r<0?`;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:${Math.max(1,Math.floor(g.f*2/f+0.01))}`:"";return `<div class="plabel"><div class="ln"${f<g.f||clamp?` style="font-size:${f}px${clamp}"`:""}>${esc(it.name)}</div>${code39SVG(it.partId||"PART")}<div class="lid">${esc(it.partId||"")}</div><div class="lloc">${l?"@ "+esc(l):""}</div></div>`;}
let labelSize="md";
function wireSizeSeg(id){const g=$("#"+id);if(!g)return;g.querySelectorAll(".segbtn").forEach(b=>b.onclick=()=>{labelSize=b.dataset.sz;state.settings.labelSize=labelSize;persist();document.querySelectorAll("#lblSizeSingle .segbtn,#lblSizeSheet .segbtn").forEach(x=>x.classList.toggle("on",x.dataset.sz===labelSize));});}
function syncSizeSeg(){document.querySelectorAll("#lblSizeSingle .segbtn,#lblSizeSheet .segbtn").forEach(x=>x.classList.toggle("on",x.dataset.sz===labelSize));}
/* Self-contained print stylesheet, mirrors the #printArea rules in base.css.
   Used only for the macOS browser-print path below. */
const LABEL_PRINT_CSS="*{margin:0;padding:0;box-sizing:border-box}html,body{background:#fff;color:#000;font-family:-apple-system,Arial,sans-serif}.pa-single{padding:14mm 10mm;text-align:center}.pa-sheet{padding:8mm;display:grid;grid-template-columns:1fr 1fr;gap:6mm}.plabel{text-align:center;color:#000;break-inside:avoid;page-break-inside:avoid;padding:6px 8px}.pa-single .plabel{max-width:80mm;margin:0 auto}.pa-sheet .plabel,.pa-single .plabel{border:1px dashed #bbb;border-radius:6px}.plabel .ln{font-weight:700;font-size:14px;color:#000;margin-bottom:4px;line-height:1.2;height:33.6px;overflow:hidden;word-break:break-word}.plabel .lloc{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.plabel .lid{font-family:'Courier New',monospace;letter-spacing:2px;font-weight:700;font-size:14px;color:#000;margin-top:2px}.plabel .lloc{font-size:11px;color:#444}.plabel svg{width:100%;height:72px}.pa-sm .plabel .ln{font-size:11px;height:26.4px}.pa-sm .plabel .lid{font-size:11px}.pa-sm .plabel svg{height:48px}.pa-sm.pa-single .plabel{max-width:55mm}.pa-sm.pa-sheet{grid-template-columns:1fr 1fr 1fr}.pa-xs .plabel{padding:3px 4px}.pa-xs .plabel .ln{font-size:8.5px;margin-bottom:1px;height:20.4px}.pa-xs .plabel .lid{font-size:8.5px;letter-spacing:1px;margin-top:0}.pa-xs .plabel .lloc{font-size:7.5px}.pa-xs .plabel svg{height:30px}.pa-xs.pa-single .plabel{max-width:38mm}.pa-xs.pa-sheet{grid-template-columns:repeat(4,1fr);gap:3mm}.pa-lg .plabel .ln{font-size:19px;height:45.6px}.pa-lg .plabel .lid{font-size:19px}.pa-lg .plabel svg{height:108px}.pa-lg.pa-single .plabel{max-width:120mm}.pa-lg.pa-sheet{grid-template-columns:1fr}";
/* macOS (WKWebView) silently ignores window.print(); write the labels to a temp
   HTML file and open it in the default browser, which prints normally. */
async function printViaBrowser(cls,inner){
  const inv=window.__TAURI__&&window.__TAURI__.core&&window.__TAURI__.core.invoke;
  const html='<!doctype html><html><head><meta charset="utf-8"><title>Parts Bin labels</title><style>'+LABEL_PRINT_CSS+'</style></head><body><div class="'+cls+'">'+inner+'</div><script>window.onload=function(){setTimeout(function(){try{window.print();}catch(e){}},300);};window.onafterprint=function(){setTimeout(function(){try{window.close();}catch(e){}},150);};<\/script></body></html>';
  if(inv){try{await inv("print_html",{html:html});return;}catch(e){console.error(e);}}
  const pa=$("#printArea");pa.className=cls;pa.innerHTML=inner;document.body.classList.add("printing");window.print();
}
function printLabels(items){if(!items.length)return;const cls=(items.length>1?"pa-sheet":"pa-single")+" pa-"+(labelSize||"md");const per={lg:4,md:10,sm:21,xs:40}[labelSize||"md"]||10;let inner;if(items.length>1){const h=items.map(it=>buildLabel(it,labelSize||"md",true));const pg=[];for(let i=0;i<h.length;i+=per)pg.push('<div class="pa-pg">'+h.slice(i,i+per).join("")+"</div>");inner=pg.join("");}else inner=items.map(it=>buildLabel(it,labelSize||"md",false)).join("");if(/Macintosh|Mac OS X/.test(navigator.userAgent)){printViaBrowser(cls,inner);return;}const pa=$("#printArea");pa.className=cls;pa.innerHTML=inner;document.body.classList.add("printing");window.print();}
function openLabel(id){const it=state.items.find(i=>i.id===id);if(!it)return;labelId=id;$("#lpName").textContent=it.name;$("#lpId").textContent=it.partId||"";$("#lpLoc").textContent=locOf(it)?("@ "+locOf(it)):"";$("#lpBar").innerHTML=code39SVG(it.partId||"PART");syncSizeSeg();$("#lpCopies").value=1;$("#labelOverlay").classList.add("show");}
$("#labelClose").onclick=()=>$("#labelOverlay").classList.remove("show");
$("#labelOverlay").onclick=e=>{if(e.target===$("#labelOverlay"))$("#labelOverlay").classList.remove("show")};
document.querySelectorAll("#labelOverlay [data-cp]").forEach(b=>b.onclick=()=>{$("#lpCopies").value=b.dataset.cp;});
$("#labelPrintBtn").onclick=()=>{const it=state.items.find(i=>i.id===labelId);if(!it)return;const n=Math.max(1,Math.min(200,Number($("#lpCopies").value)||1));printLabels(Array.from({length:n},()=>it));};
window.addEventListener("afterprint",()=>{document.body.classList.remove("printing");$("#printArea").innerHTML="";$("#printArea").className="";});

/* multi-label sheet */
function openSheet(){
  const list=scopeItems();
  if(!list.length)return toast("Nothing here to print");
  /* Each row: small photo (hover for the big preview), ID + name, where it is; a search box filters the rows. */
  $("#selList").innerHTML=list.map(i=>{const T=TYPES[i.type]||TYPES.components,w=locOf(i),hay=[i.partId,i.name,i.lcsc,i.value,i.package,i.mfr,i.mpn,i.code,w].map(x=>String(x||"")).join(" ").toLowerCase();return `<div class="selrow" data-hay="${esc(hay)}"><span class="cs-th">${pbImgSrc(i.img)?`<img src="${esc(i.img)}" alt="" loading="lazy" decoding="async" data-peek="${esc(i.id)}">`:ic(T.icon)}</span><span class="cs-ot"><span><b>${esc(i.partId||"")}</b>${esc(i.name)}</span>${w?`<small>${esc(w)}</small>`:""}</span><span class="sqty"><button type="button" class="sq-m" aria-label="One fewer label">−</button><input type="number" class="selqty" min="0" max="200" step="1" value="0" data-id="${i.id}" aria-label="Labels to print"><button type="button" class="sq-p" aria-label="One more label">+</button></span></div>`;}).join("");
  $("#selQ").value="";selFilter();
  $("#selList").querySelectorAll(".selrow").forEach(r=>{const q=r.querySelector(".selqty"),set=v=>{q.value=Math.max(0,Math.min(200,Math.round(Number(v)||0)));updateSelCount();};
    r.querySelector(".sq-m").onclick=()=>set(Number(q.value)-1);r.querySelector(".sq-p").onclick=()=>set(Number(q.value)+1);
    q.oninput=()=>{if(q.value!=="")set(q.value);};q.onchange=()=>set(q.value);q.onfocus=()=>q.select();});
  syncSizeSeg();$("#sheetOverlay").classList.add("show");
}
/* How many of each part to print (the number box on every row). Everything starts at 0. */
function pbLabelPlan(){return [...document.querySelectorAll("#selList .selqty")].map(q=>({id:q.dataset.id,n:Math.max(0,Math.min(200,Math.round(Number(q.value)||0)))})).filter(x=>x.n>0);}
function pbLabelCount(){return pbLabelPlan().reduce((a,x)=>a+x.n,0);}
function updateSelCount(){const pb=$("#sheetPrintBtn"),plan=pbLabelPlan(),n=plan.reduce((a,x)=>a+x.n,0),rows=[...document.querySelectorAll("#selList .selrow")];if(pb){pb.disabled=!n;pb.style.opacity=n?"":".5";}const shown=rows.filter(r=>r.style.display!=="none");rows.forEach(r=>r.classList.toggle("on",Number(r.querySelector(".selqty").value)>0));$("#selCount").textContent=(n?n+" label"+(n===1?"":"s")+" · "+plan.length+" part"+(plan.length===1?"":"s"):"Nothing to print yet")+(shown.length<rows.length?" · "+shown.length+" shown":"");$("#selAll").checked=shown.length>0&&shown.every(r=>Number(r.querySelector(".selqty").value)>0);}
/* Search: every word must match (ID, name, value, package, maker, part no., Original ID, barcode, place). */
function selFilter(){const q=$("#selQ").value.trim().toLowerCase().split(/\s+/).filter(Boolean);document.querySelectorAll("#selList .selrow").forEach(r=>{r.style.display=q.every(t=>r.dataset.hay.includes(t))?"":"none";});$("#selAllLbl").textContent=q.length?"One of each shown":"One of each";updateSelCount();}
$("#selQ").oninput=selFilter;
$("#labelsBtn").onclick=openSheet;
$("#sheetClose").onclick=()=>$("#sheetOverlay").classList.remove("show");
$("#sheetOverlay").onclick=e=>{if(e.target===$("#sheetOverlay"))$("#sheetOverlay").classList.remove("show")};
$("#selAll").onchange=()=>{document.querySelectorAll("#selList .selrow").forEach(r=>{if(r.style.display!=="none")r.querySelector(".selqty").value=$("#selAll").checked?Math.max(1,Number(r.querySelector(".selqty").value)||0):(Number(r.querySelector(".selqty").value)===1?0:Number(r.querySelector(".selqty").value));});updateSelCount();};
$("#sheetPrintBtn").onclick=()=>{const plan=pbLabelPlan();if(!plan.length)return toast("Set a number next to at least one part");if(pbLabelCount()>2000)return toast("That is more than 2000 labels. Lower some numbers.");const items=[];plan.forEach(x=>{const it=state.items.find(y=>y.id===x.id);if(it)for(let k=0;k<x.n;k++)items.push(it);});$("#sheetOverlay").classList.remove("show");printLabels(items);};

