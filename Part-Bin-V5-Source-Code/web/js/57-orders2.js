/* Orders, Dec 2026: a delivery list (grouped by when it is due) and a check-in sheet (tick what really came in the box).
   Replaces renderOrders() and the old one-button "Arrived" card. receiveOrder() in 04-orders.js still does the stock work. */
(function(){
  "use strict";
  let showAllArrived=false;
  const day=k=>{try{return new Date(k+"T00:00:00");}catch(e){return null;}};
  const nice=k=>{const d=day(k);return d&&!isNaN(d)?d.toLocaleDateString(undefined,{weekday:"short",day:"numeric",month:"short"}):k;};
  const daysTo=k=>{const d=day(k);if(!d||isNaN(d))return null;const n=new Date();n.setHours(0,0,0,0);return Math.round((d-n)/86400000);};
  function progress(o){
    if(!o.exp)return null;const left=daysTo(o.exp);if(left===null)return null;
    if(left<0)return {pct:100,late:true};
    const start=o.created?new Date(o.created):new Date();start.setHours(0,0,0,0);
    const end=day(o.exp),now=new Date();now.setHours(0,0,0,0);
    const span=Math.max(1,Math.round((end-start)/86400000)),done=Math.round((now-start)/86400000);
    return {pct:Math.max(4,Math.min(100,Math.round(done/span*100))),late:false};
  }
  function dueLabel(o){
    const d=daysTo(o.exp);if(d===null)return {cls:"",txt:"On the way"};
    if(d<0)return {cls:"bad",txt:"Late by "+(-d)+" day"+(d===-1?"":"s")};
    if(d===0)return {cls:"warn",txt:"Due today"};
    if(d===1)return {cls:"warn",txt:"Due tomorrow"};
    return {cls:"",txt:"Due "+nice(o.exp)};
  }
  function row(o){
    const arr=o.status==="arrived",lines=orderLines(o),units=orderUnits(o);
    const photo=pbImgSrc(o.img)?`<img src="${esc(o.img)}" alt="" referrerpolicy="no-referrer">`:`<span class="orow-ph">${ic("orders")}</span>`;
    const st=arr?{cls:"ok",txt:"Arrived"+(o.arrivedAt?" · "+new Date(o.arrivedAt).toLocaleDateString(undefined,{day:"numeric",month:"short"}):"")}:dueLabel(o);
    const names=lines.slice(0,3).map(l=>esc(l.name)+" ×"+(l.qty||1)).join(" · ")+(lines.length>3?" · +"+(lines.length-3)+" more":"");
    const pr=arr?null:progress(o);
    const partial=!arr&&o.orig?` · <b>part of it already checked in</b>`:"";
    const bar=pr?`<div class="orow-bar${pr.late?" late":""}" title="Ordered ${o.created?new Date(o.created).toLocaleDateString(undefined,{day:"numeric",month:"short"}):"?"} → due ${esc(nice(o.exp))}"><i style="width:${pr.pct}%"></i></div>`:"";
    const track=o.tracking&&!arr?`<a class="orow-btn" href="https://t.17track.net/en#nums=${encodeURIComponent(o.tracking)}" target="_blank" rel="noopener" title="Track the parcel (${esc(maskTrack(o.tracking))})">Track ${O_EXT}</a>`
      :!arr?`<button type="button" class="orow-btn orow-addtr" data-edit="${o.id}" title="No tracking number yet. Add one to get a Track button.">Add tracking</button>`:"";
    const act=arr?"":`<button type="button" class="orow-btn go" data-ci="${o.id}">${ic("check")} Check in</button>`;
    return `<div class="orow${arr?" arr":""}${pr&&pr.late?" late":""}"><div class="orow-th">${photo}</div><div class="orow-main"><div class="orow-top"><b class="orow-name" title="${esc(o.name)}">${esc(o.name)}</b></div><div class="orow-sub" title="${esc(lines.map(l=>l.name+" ×"+(l.qty||1)).join(", "))}">${names}</div><div class="orow-meta">${lines.length} product${lines.length===1?"":"s"} · ${units} unit${units===1?"":"s"}${partial}</div>${bar}</div><div class="orow-stc"><span class="orow-st ${st.cls}">${esc(st.txt)}</span></div><div class="orow-act">${track}${act}<button type="button" class="orow-ic" data-edit="${o.id}" title="Edit order" aria-label="Edit order">${ic("edit")}</button><button type="button" class="orow-ic" data-oarc="${o.id}" title="Archive order" aria-label="Archive order">${ic("archive")}</button></div></div>`;
  }
  window.renderOrders=function renderOrders(){
    $("#toolbar").style.display="none";
    const list=state.orders.filter(o=>!o.archived);
    const pending=list.filter(o=>o.status!=="arrived"),arrived=list.filter(o=>o.status==="arrived").sort((a,b)=>(b.arrivedAt||0)-(a.arrivedAt||0));
    const inc=pending.reduce((s,o)=>s+orderUnits(o),0),late=pending.filter(o=>{const d=daysTo(o.exp);return d!==null&&d<0;}).length;
    $("#stats").innerHTML=`<div class="stat"><div class="n">${pending.length}</div><div class="l">On the way</div></div><div class="stat${late?" warn":""}"><div class="n">${late}</div><div class="l">Late</div></div><div class="stat"><div class="n">${inc}</div><div class="l">Units incoming</div></div><div class="stat"><div class="n">${arrived.length}</div><div class="l">Arrived</div></div>`;
    const grid=$("#grid");
    if(!list.length){grid.innerHTML=`<div class="empty" style="grid-column:1/-1"><div class="big">${ic("orders")}</div>No orders yet. Hit <b>New order</b> to track a package.</div>`;return;}
    const byDue=(a,b)=>(a.exp||"9999")<(b.exp||"9999")?-1:(a.exp||"9999")>(b.exp||"9999")?1:(b.created||0)-(a.created||0);
    const g={late:[],week:[],later:[]};
    pending.sort(byDue).forEach(o=>{const d=daysTo(o.exp);(d!==null&&d<0?g.late:d!==null&&d<=7?g.week:g.later).push(o);});
    const sec=(t,a,cls)=>a.length?`<div class="ol-sec ${cls||""}"><span>${t}</span><em>${a.length}</em></div>`+a.map(row).join(""):"";
    const shownArr=showAllArrived?arrived:arrived.slice(0,6);
    grid.innerHTML=`<div class="ol">${sec("Late",g.late,"bad")}${sec("Due this week",g.week)}${sec("Later or no date",g.later)}${sec("Arrived",shownArr,"ok")}${arrived.length>6?`<button type="button" class="ol-more" data-oall="1">${showAllArrived?"Show fewer":"Show all "+arrived.length+" arrived"}</button>`:""}</div>`;
    grid.onclick=e=>{
      const b=e.target.closest("[data-ci],[data-edit],[data-oarc],[data-oall]");if(!b||!grid.contains(b))return;
      const d=b.dataset;
      if(d.ci)orderCheckIn(d.ci);
      else if(d.edit)openOrder(d.edit);
      else if(d.oarc){const o=state.orders.find(x=>x.id===d.oarc);if(o){o.archived=true;persist();render();toast("Order archived");}}
      else if(d.oall){showAllArrived=!showAllArrived;renderOrders();}
    };
  };

  /* ---- the check-in sheet ---- */
  window.orderCheckIn=function orderCheckIn(id){
    const o=state.orders.find(x=>x.id===id);if(!o||o.status==="arrived")return;
    const lines=orderLines(o).map(l=>Object.assign({},l));
    const rows=lines.map((l,i)=>({i,on:true,qty:Number(l.qty)||1,max:Number(l.qty)||1,comp:l.comp||"",ex:orderLineExisting(l)}));
    const comps=(state.compartments||[]).slice().sort((a,b)=>String(a.name).localeCompare(String(b.name),undefined,{numeric:true}));
    document.querySelectorAll(".ci-ov").forEach(x=>x.remove());
    const ov=document.createElement("div");ov.className="rs-ov ci-ov";document.body.appendChild(ov);
    const close=()=>{ov.remove();document.removeEventListener("keydown",key);};
    const key=e=>{if(e.key==="Escape")close();};document.addEventListener("keydown",key);
    function draw(){
      const lst=ov.querySelector(".ci-list"),sc=lst?lst.scrollTop:0;
      const n=rows.filter(r=>r.on&&r.qty>0).length,units=rows.reduce((s,r)=>s+(r.on?r.qty:0),0);
      const all=rows.every(r=>r.on&&r.qty===r.max);
      ov.innerHTML=`<div class="rs-box ci-box" role="dialog" aria-label="Check in order"><h3>Check in: ${esc(o.name)}</h3><div class="ci-sub">Tick what came in the box. Anything you leave out stays on order.</div><div class="ci-list">${rows.map(r=>{const l=lines[r.i];
        const badge=r.ex?`<span class="ci-ok">✓ ${esc(r.ex.partId||"in library")}, adds to stock</span>`:`<span class="ci-new">New part</span>`;
        const where=!r.ex&&r.on?`<select data-cw="${r.i}" aria-label="Drawer for ${esc(l.name)}"><option value="">No drawer yet</option>${comps.map(c=>`<option value="${c.id}"${c.id===r.comp?" selected":""}>${esc(c.name)}</option>`).join("")}</select>`:"";
        return `<div class="ci-row${r.on?"":" off"}"><button type="button" class="task-check rv-ck${r.on?" on":""}" data-ct="${r.i}" aria-pressed="${r.on}" aria-label="Came in the box">${r.on?ic("check"):""}</button><div class="ci-t"><span class="ci-n" title="${esc(l.name)}">${esc(l.name)}</span><span class="ci-b">${badge}</span>${where}</div><div class="ci-q"><button type="button" data-cm="${r.i}" aria-label="One less">−</button><b>${r.qty}</b><span>of ${r.max}</span><button type="button" data-cp="${r.i}" aria-label="One more">+</button></div></div>`;}).join("")}</div><div class="ci-foot"><button type="button" class="rs-cancel" data-cc="1">Cancel</button><button type="button" class="rs-go" data-cg="1"${n?"":" disabled"}>${n?(all?"Everything arrived":"Check in "+units+" unit"+(units===1?"":"s")):"Nothing ticked"}</button></div></div>`;
      const l2=ov.querySelector(".ci-list");if(l2)l2.scrollTop=sc;
    }
    ov.onclick=e=>{
      const b=e.target.closest("button");if(!b)return;const d=b.dataset;
      if(d.cc)return close();
      if(d.ct!==undefined){const r=rows[+d.ct];r.on=!r.on;if(r.on&&r.qty<1)r.qty=r.max;draw();return;}
      if(d.cm!==undefined){const r=rows[+d.cm];r.qty=Math.max(0,r.qty-1);r.on=r.qty>0;draw();return;}
      if(d.cp!==undefined){const r=rows[+d.cp];r.qty=Math.min(r.max,r.qty+1);r.on=true;draw();return;}
      if(d.cg){
        const picks=rows.filter(r=>r.on&&r.qty>0).map(r=>({i:r.i,qty:r.qty,comp:r.comp}));if(!picks.length)return;
        const res=orderCheckInApply(o,picks);close();persist();render();
        toast((res.done?o.name+" arrived. "+res.units+" units added ✓":res.units+" units added. The rest of "+o.name+" is still on order.")+pbNoDrawerNote());
      }
    };
    ov.addEventListener("change",e=>{const s=e.target.closest("[data-cw]");if(s){rows[+s.dataset.cw].comp=s.value;}});
    draw();
  };
  /* Stock work for a part of an order. Left-over quantities stay on the order; the original lines are kept for when it is complete. */
  window.orderCheckInApply=function orderCheckInApply(o,picks){
    if(!Array.isArray(o.items)||!o.items.length)o.items=orderLines(o).map(l=>Object.assign({},l));
    if(!o.orig)o.orig=o.items.map(l=>{const c=Object.assign({},l);delete c.img;return c;});
    const tmp={id:o.id,name:o.name,img:o.orig.length===1?o.img||null:null,items:picks.map(p=>Object.assign({},o.items[p.i],{qty:p.qty,comp:p.comp||o.items[p.i].comp||""}))};
    receiveOrder(tmp);
    const units=picks.reduce((s,p)=>s+p.qty,0);
    picks.forEach(p=>{o.items[p.i].qty=Number(o.items[p.i].qty||0)-p.qty;});
    const rest=o.items.filter(l=>Number(l.qty)>0);
    if(!rest.length){o.items=o.orig;delete o.orig;o.status="arrived";o.arrivedAt=Date.now();if(state.settings.autoArchive)o.archived=true;return {done:true,units:orderUnits(o)};}
    o.items=rest;return {done:false,units};
  };
  /* the old one-click path (connector, live link) keeps working: everything that is left arrives */
  const oldArrive=window.arriveOrder;
  window.arriveOrder=function arriveOrder(id){const o=state.orders.find(x=>x.id===id);if(o&&o.orig){const left=orderLines(o).length;const picks=orderLines(o).map((l,i)=>({i,qty:Number(l.qty)||1,comp:l.comp||""}));if(left){const r=orderCheckInApply(o,picks);persist();render();toast(o.name+" arrived. "+r.units+" units added ✓");return;}}oldArrive(id);};
})();

/* Editing a partly checked-in order: the kept full list becomes "what already arrived" plus the edited rest. */
(function(){
  const btn=document.getElementById("oSave");if(!btn||!btn.onclick)return;
  const save=btn.onclick,key=l=>String(l.name||"").trim().toLowerCase()+"|"+(l.type||"components");
  const sum=list=>{const m=new Map();(list||[]).forEach(l=>{const k=key(l),x=m.get(k);if(x)x.qty=Number(x.qty||0)+Number(l.qty||0);else m.set(k,Object.assign({},l,{qty:Number(l.qty||0)}));});return m;};
  btn.onclick=function(){
    const o=orderEdit?state.orders.find(x=>x.id===orderEdit):null;
    let got=null;
    if(o&&o.orig){const left=sum(o.items);got=[...sum(o.orig).values()].map(l=>{const r=left.get(key(l));l.qty-=r?r.qty:0;return l;}).filter(l=>l.qty>0);}
    const out=save.apply(this,arguments);
    if(got&&o.orig&&!document.getElementById("orderOverlay").classList.contains("show")){
      o.orig=[...sum(got.concat((o.items||[]).map(l=>{const c=Object.assign({},l);delete c.img;return c;}))).values()];persist();
    }
    return out;
  };
})();
