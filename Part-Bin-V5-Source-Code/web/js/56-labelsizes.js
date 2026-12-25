/* =====================================================================
   Parts Bin, label sizes (4 Dec 2026).
   Every print is laid out on a real sheet: many labels per page, each one
   the exact size in millimetres. The four sizes fill in the boxes, and the
   width and height can be changed to fit any sticker paper.
     settings.labelSize = "xs" | "sm" | "md" | "lg" | "custom"
     settings.labelDim  = {w,h,paper,margin,gap}      (additive)
   ===================================================================== */
(function(){
  const PRE={xs:[46,22],sm:[62,32],md:[95,43],lg:[192,62]};
  const NAMES={xs:"extra small",sm:"small",md:"medium",lg:"large",custom:"custom size"};
  const PAPER={a4:["A4",210,297],letter:["Letter",215.9,279.4]};
  const num=(v,d,lo,hi)=>{v=Number(v);return v===v&&String(v)!==""?Math.min(hi,Math.max(lo,v)):d;};
  const cfg=()=>{const d=state.settings.labelDim||{};return {w:num(d.w,PRE.md[0],20,200),h:num(d.h,PRE.md[1],12,140),paper:PAPER[d.paper]?d.paper:"a4",margin:num(d.margin,8,0,30),gap:num(d.gap,3,0,20)};};
  const save=o=>{state.settings.labelDim=Object.assign(cfg(),o);persist();};
  let start=1;

  function layout(){
    const c=cfg(),P=PAPER[c.paper],pw=P[1],ph=P[2];
    let [w,h]=PRE[labelSize]||[c.w,c.h];
    w=Math.min(w,pw-2*c.margin);h=Math.min(h,ph-1-2*c.margin);
    const cols=Math.max(1,Math.floor((pw-2*c.margin+c.gap)/(w+c.gap)+1e-6));
    const rows=Math.max(1,Math.floor((ph-1-2*c.margin+c.gap)/(h+c.gap)+1e-6));
    return {w:w,h:h,pw:pw,ph:ph,paper:P[0],margin:c.margin,gap:c.gap,cols:cols,rows:rows,per:cols*rows};
  }
  function label(it,L){
    const w=L.w,h=L.h,loc=locOf(it),len=String(it.name||"").length*1.05,lines=h>=18?2:1;
    let nf=Math.max(1.9,Math.min(5.2,h*0.105,w*0.065));
    while(nf>1.9&&Math.floor((w-3)/(nf*0.55))*lines<len)nf-=0.2;
    const idf=Math.max(1.9,Math.min(5.2,h*0.11,w*0.07)),lf=Math.max(1.7,idf*0.74);
    const mm=v=>v.toFixed(2)+"mm";
    return '<div class="pbl" style="width:'+mm(w)+';height:'+mm(h)+'"><div class="pbl-n" style="font-size:'+mm(nf)+';-webkit-line-clamp:'+lines+'">'+esc(it.name)+'</div><div class="pbl-b">'+code39SVG(it.partId||"PART")+'</div><div class="pbl-i" style="font-size:'+mm(idf)+'">'+esc(it.partId||"")+'</div>'+(h>=20&&loc?'<div class="pbl-l" style="font-size:'+mm(lf)+'">@ '+esc(loc)+'</div>':"")+'</div>';
  }
  const CSS=".pbl-pg{box-sizing:border-box;display:grid;justify-content:center;align-content:start;overflow:hidden;background:#fff;color:#000;font-family:Arial,sans-serif;break-after:page;page-break-after:always}.pbl-pg:last-child{break-after:auto;page-break-after:auto}.pbl{box-sizing:border-box;display:flex;flex-direction:column;align-items:center;padding:1mm 1.4mm;border:0.2mm dashed #bbb;border-radius:1mm;overflow:hidden;text-align:center;color:#000;break-inside:avoid}.pbl-n{flex:none;max-width:100%;font-weight:700;line-height:1.15;display:-webkit-box;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere}.pbl-b{flex:1 1 0;min-height:0;width:100%;margin:0.5mm 0}.pbl-b svg{display:block;width:100%;height:100%}.pbl-i{flex:none;font-family:'Courier New',monospace;font-weight:700;letter-spacing:0.3mm;line-height:1.1}.pbl-l{flex:none;max-width:100%;color:#333;line-height:1.15;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}";
  const st=document.createElement("style");st.textContent=CSS;document.head.appendChild(st);

  function pages(items,L,skip){
    const cells=new Array(skip).fill("<div></div>").concat(items.map(it=>label(it,L)));
    const out=[];
    for(let i=0;i<cells.length;i+=L.per)out.push('<div class="pbl-pg" style="width:'+L.pw+'mm;height:'+(L.ph-1)+'mm;padding:'+L.margin+'mm;gap:'+L.gap+'mm;grid-template-columns:repeat('+L.cols+','+L.w+'mm);grid-auto-rows:'+L.h+'mm">'+cells.slice(i,i+L.per).join("")+"</div>");
    return out.join("");
  }
  window.printLabels=function(items){
    if(!items.length)return;
    const L=layout(),inner=pages(items,L,Math.min(start,L.per)-1),page="@page{size:"+L.pw+"mm "+L.ph+"mm;margin:0}";
    start=1;
    if(/Macintosh|Mac OS X/.test(navigator.userAgent)){
      const html='<!doctype html><html><head><meta charset="utf-8"><title>Parts Bin labels</title><style>'+page+'html,body{margin:0;padding:0;background:#fff}'+CSS+'</style></head><body>'+inner+'<script>window.onload=function(){setTimeout(function(){window.print();},300);};<\/script></body></html>';
      const inv=window.__TAURI__&&window.__TAURI__.core&&window.__TAURI__.core.invoke;
      if(inv){inv("print_html",{html:html}).catch(e=>{console.error(e);toast("Couldn't open the print page");});return;}
    }
    let ps=$("#pbLblPage");if(!ps){ps=document.createElement("style");ps.id="pbLblPage";document.head.appendChild(ps);}ps.textContent=page;
    const pa=$("#printArea");pa.className="pb-lbls";pa.innerHTML=inner;document.body.classList.add("printing");window.print();
  };
  window.addEventListener("afterprint",()=>{const ps=$("#pbLblPage");if(ps)ps.remove();});

  /* ---- the size boxes and the little picture of the sheet, in both pop-ups ---- */
  const panels=[];
  const count=p=>p.single?Math.max(1,Math.min(200,Number($("#lpCopies").value)||1)):pbLabelCount();
  function paint(p){
    const L=layout(),c=cfg(),q=s=>p.el.querySelector(s),on=document.activeElement;
    const set=(s,v)=>{const i=q(s);if(i!==on)i.value=v;};
    const d=PRE[labelSize]||[c.w,c.h];
    set("[data-f=w]",d[0]);set("[data-f=h]",d[1]);set("[data-f=margin]",c.margin);set("[data-f=gap]",c.gap);set("[data-f=paper]",c.paper);set("[data-f=start]",Math.min(start,L.per));
    const n=count(p),skip=Math.min(start,L.per)-1,pg=n?Math.ceil((n+skip)/L.per):0;
    let cells="";for(let i=0;i<L.per&&i<400;i++){const used=i>=skip&&i<skip+n;cells+='<rect x="'+(L.margin+(L.pw-2*L.margin-(L.cols*L.w+(L.cols-1)*L.gap))/2+(i%L.cols)*(L.w+L.gap)).toFixed(1)+'" y="'+(L.margin+Math.floor(i/L.cols)*(L.h+L.gap)).toFixed(1)+'" width="'+L.w+'" height="'+L.h+'" fill="'+(used?"#3b82f6":"#d9dee6")+'"/>';}
    q(".lf-sheet").innerHTML='<svg viewBox="0 0 '+L.pw+' '+L.ph+'" aria-hidden="true"><rect width="'+L.pw+'" height="'+L.ph+'" fill="#fff"/>'+cells+'</svg>';
    q(".lf-info").innerHTML='<b>'+L.per+' label'+(L.per===1?"":"s")+' on one '+L.paper+' page</b><span>'+L.cols+' across, '+L.rows+' down, each '+L.w+' x '+L.h+' mm</span><span>'+(n?n+" label"+(n===1?"":"s")+" = "+pg+" page"+(pg===1?"":"s"):"Nothing to print yet")+'</span>'+(L.w<35?'<span class="lf-warn">Under 35 mm wide the barcode may be hard to scan.</span>':"")+'<span>In the print window keep the scale at 100%.</span>';
  }
  const paintAll=()=>panels.forEach(p=>{try{paint(p);}catch(e){console.warn("labels",e);}});
  function build(segId,single){
    const seg=$("#"+segId);if(!seg)return;
    const b=document.createElement("button");b.type="button";b.className="segbtn";b.dataset.sz="custom";b.textContent="Custom";seg.appendChild(b);
    const el=document.createElement("div");el.className="lblfit";
    const box=(f,t,lo,hi,step)=>'<label><span>'+t+'</span><input type="number" data-f="'+f+'" min="'+lo+'" max="'+hi+'" step="'+step+'"></label>';
    el.innerHTML='<details class="lf-adv"><summary>Advanced: exact size, paper and spacing</summary><div class="lf-fields">'+box("w","Width mm",20,200,1)+box("h","Height mm",12,140,1)+'<label><span>Paper</span><select data-f="paper"><option value="a4">A4</option><option value="letter">Letter</option></select></label>'+box("margin","Page edge mm",0,30,.5)+box("gap","Space between mm",0,20,.5)+box("start","Start at label",1,400,1)+'</div></details><div class="lf-view"><div class="lf-sheet"></div><div class="lf-info"></div></div>';
    seg.insertAdjacentElement("afterend",el);
    b.addEventListener("click",()=>{const d=el.querySelector(".lf-adv");if(d)d.open=true;});
    panels.push({el:el,single:single});
    el.querySelectorAll("[data-f]").forEach(i=>{
      const apply=()=>{const f=i.dataset.f;if(i.value==="")return;
        if(f==="start")start=Math.round(num(i.value,1,1,400));
        else if(f==="w"||f==="h"){const lim=f==="w"?[20,200]:[12,140],v=Number(i.value);if(!(v>=lim[0]&&v<=lim[1]))return;const d=PRE[labelSize]||[cfg().w,cfg().h],o={w:d[0],h:d[1]};o[f]=v;labelSize="custom";state.settings.labelSize="custom";save(o);syncSizeSeg();}
        else if(f==="paper")save({paper:i.value});
        else save({[f]:Number(i.value)});
        paintAll();};
      i.oninput=apply;i.onchange=()=>{apply();i.blur();paintAll();};
    });
  }
  build("lblSizeSingle",true);build("lblSizeSheet",false);
  wireSizeSeg("lblSizeSingle");wireSizeSeg("lblSizeSheet");
  document.querySelectorAll("#lblSizeSingle .segbtn,#lblSizeSheet .segbtn").forEach(b=>b.addEventListener("click",paintAll));
  syncSizeSeg();
  const after=(name,fn)=>{const o=window[name];window[name]=function(){const r=o.apply(this,arguments);fn();return r;};};
  after("updateSelCount",paintAll);
  after("openLabel",()=>{start=1;paintAll();});
  after("openSheet",()=>{start=1;paintAll();});
  $("#labelsBtn").onclick=window.openSheet;
  $("#lpCopies").addEventListener("input",paintAll);
  document.querySelectorAll("#labelOverlay [data-cp]").forEach(b=>b.addEventListener("click",paintAll));
  $("#selAll").addEventListener("change",paintAll);
  window.pbLabelSizeName=s=>NAMES[s]||"medium";
  paintAll();
})();
