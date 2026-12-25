/* Project page, Dec 2026: click a project to see its steps (left, scrolls in its own box) and its parts with have / short / on order
   (right), plus "Order the missing parts". Edit still opens the old 3-step editor (openProject in 03-projects.js).
   A part row in a project is {id, qty, need?}: qty = what the project already holds (taken out of stock), need = how many it needs in all. */
(function(){
  "use strict";
  let pid=null,ov=null;
  const proj=()=>state.projects.find(x=>x.id===pid);
  const itemOf=c=>state.items.find(i=>i.id===(c&&c.id||c));
  const needOf=c=>Math.max(Number(c.need)||0,Number(c.qty)||1);
  function onOrder(it){
    let n=0;(state.orders||[]).forEach(o=>{if(o.status==="arrived")return;orderLines(o).forEach(l=>{if(orderLineExisting(l)===it)n+=Number(l.qty)||0;});});return n;
  }
  function partRows(p){
    return (p.components||[]).map(c=>typeof c==="string"?{id:c,qty:1}:c).map(c=>{
      const it=itemOf(c);if(!it)return null;
      const have=Number(c.qty)||1,need=needOf(c),short=Math.max(0,need-have),ord=onOrder(it),stock=Math.max(0,Number(it.qty)||0);
      const fromStock=Math.min(short,stock),buy=Math.max(0,short-ord-fromStock);
      return {c,it,have,need,short,ord,stock,fromStock,buy};
    }).filter(Boolean);
  }
  function draw(){
    const p=proj();if(!p){close();return;}
    const sc0=[...ov.querySelectorAll(".pp-scroll")].map(e=>e.scrollTop),nv=ov.querySelector("#ppNew"),typed=nv?nv.value:"",hadFocus=nv&&document.activeElement===nv;
    const steps=p.checklist||[],done=steps.filter(x=>x.done).length,pct=steps.length?Math.round(done/steps.length*100):0;
    const rows=partRows(p),buyTotal=rows.reduce((s,r)=>s+r.buy,0),shortRows=rows.filter(r=>r.short>0).length;
    const photo=(p.photos||[])[0];
    const stepHTML=steps.length?steps.map((s,i)=>`<div class="pp-step${s.done?" d":""}"><button type="button" class="task-check${s.done?" on":""}" data-ps="${i}" aria-pressed="${!!s.done}" aria-label="Tick step">${s.done?ic("check"):""}</button><span class="pp-st" data-ps="${i}">${esc(s.text)}</span><button type="button" class="pp-x" data-px="${i}" aria-label="Remove step" title="Remove step">${ic("x")}</button></div>`).join(""):`<div class="pp-empty">No steps yet. Add the first one below.</div>`;
    const partHTML=rows.length?rows.map(r=>{
      const chips=r.short===0?`<span class="pp-chip ok">Have all</span>`:`<span class="pp-chip warn">Short ${r.short}</span>`+(r.ord?`<span class="pp-chip blue">${r.ord} on order</span>`:"")+(r.buy&&!r.ord?`<span class="pp-chip">Buy ${r.buy}</span>`:"");
      const take=r.short>0&&r.fromStock>0?`<button type="button" class="pp-take" data-pt="${r.it.id}">Take ${r.fromStock} from stock</button>`:"";
      return `<div class="pp-part"><div class="pp-pt"><span class="pp-pn" title="${esc(r.it.name)}">${esc(r.it.name)}</span><span class="pp-pid">${esc(r.it.partId||"")} · ${r.stock} in stock</span><span class="pp-chips">${chips}${take}</span></div><div class="pp-q"><button type="button" data-pm="${r.it.id}" aria-label="Need one less"${r.need<=r.have?" disabled":""}>−</button><b>${r.have}</b><span>of ${r.need}</span><button type="button" data-pp="${r.it.id}" aria-label="Need one more">+</button></div></div>`;
    }).join(""):`<div class="pp-empty">No parts in this project yet. Press Edit to add some.</div>`;
    ov.innerHTML=`<div class="pp-box" role="dialog" aria-label="${esc(p.name)}"><div class="pp-head">${pbImgSrc(photo)?`<img class="pp-ph" src="${esc(photo)}" alt="" referrerpolicy="no-referrer">`:""}<div class="pp-hm"><h2>${esc(p.name)}</h2>${p.desc?`<div class="pp-desc">${esc(p.desc)}</div>`:""}<div class="pp-prog"><i style="width:${pct}%"></i></div><div class="pp-pl">${done} of ${steps.length} steps done${p.loc?" · "+esc(p.loc):""}</div></div><button type="button" class="pp-btn" data-pe="1">${ic("edit")} Edit</button><button type="button" class="pp-btn ic" data-pc="1" aria-label="Close">${ic("x")}</button></div>
      <div class="pp-cols"><section class="pp-col"><div class="pp-ct">Steps</div><div class="pp-scroll" id="ppSteps">${stepHTML}</div><div class="pp-add"><input id="ppNew" type="text" placeholder="Add a step" maxlength="300"><button type="button" class="pp-btn" data-pa="1">Add</button></div></section>
      <section class="pp-col"><div class="pp-ct">Parts <em>${rows.length?(shortRows?shortRows+" short":"all there"):""}</em></div><div class="pp-scroll">${partHTML}</div><div class="pp-foot"><button type="button" class="pp-btn go" data-po="1"${buyTotal?"":" disabled"}>${buyTotal?"Order the missing parts ("+buyTotal+")":"Nothing to order"}</button></div></section></div></div>`;
    ov.querySelectorAll(".pp-scroll").forEach((e,i)=>{e.scrollTop=sc0[i]||0;});const n2=ov.querySelector("#ppNew");if(n2){n2.value=typed;if(hadFocus)n2.focus();}
  }
  function toggleStep(i){
    const p=proj();if(!p||!p.checklist||!p.checklist[i])return;const c=p.checklist[i];c.done=!c.done;
    const allDone=p.checklist.every(x=>x.done);let archived=false;
    if(allDone&&!p.archived&&state.settings.autoArchive){p.archived=true;archived=true;}
    if(allDone&&c.done)projReturnParts(p);
    if(!c.done)projReopen(p);
    persist();render();
    if(archived){close();}else draw();
    if(allDone&&c.done){try{celebrateProject(p.name,archived);}catch(_){}}
  }
  function bump(id,d){
    const p=proj();if(!p)return;const c=(p.components||[]).find(x=>(x&&x.id)===id);if(!c)return;
    c.need=Math.max(Number(c.qty)||1,needOf(c)+d);persist();render();draw();
  }
  function take(id){
    const p=proj(),it=state.items.find(i=>i.id===id);if(!p||!it)return;const c=(p.components||[]).find(x=>(x&&x.id)===id);if(!c)return;
    const amt=Math.min(Math.max(0,needOf(c)-(Number(c.qty)||1)),Math.max(0,Number(it.qty)||0));if(amt<1)return;
    it.qty=Number(it.qty)-amt;c.qty=(Number(c.qty)||1)+amt;persist();render();draw();toast("Took "+amt+" × "+it.name+" from stock into the project");
  }
  function orderMissing(){
    const p=proj();if(!p)return;const rows=partRows(p).filter(r=>r.buy>0);if(!rows.length)return;
    close();
    openOrder(null);
    oLines=rows.map(r=>Object.assign(blankLine(),{name:r.it.name,type:r.it.type||"components",qty:r.buy,price:Number(r.it.price)||0,lcsc:r.it.lcsc||"",link:r.it.link||"",value:r.it.value||"",package:r.it.package||"",mfr:r.it.mfr||"",mpn:r.it.mpn||""}));
    renderOLines();$("#oName").value="Parts for "+p.name;
    toast("Order started with the missing parts. Check it and save.");
  }
  function close(){if(ov){ov.remove();ov=null;}document.removeEventListener("keydown",key);pid=null;}
  function key(e){if(e.key==="Escape"&&!document.querySelector("#projOverlay.show,#orderOverlay.show"))close();}
  window.openProjectPage=function openProjectPage(id){
    if(!state.projects.some(x=>x.id===id))return;
    close();pid=id;ov=document.createElement("div");ov.className="rs-ov pp-ov";document.body.appendChild(ov);document.addEventListener("keydown",key);
    ov.onclick=e=>{
      const b=e.target.closest("[data-ps],[data-px],[data-pt],[data-pm],[data-pp],[data-pe],[data-pc],[data-pa],[data-po]");if(!b)return;const d=b.dataset;
      if(d.ps!==undefined)toggleStep(+d.ps);
      else if(d.px!==undefined){const p=proj();if(p&&p.checklist){p.checklist.splice(+d.px,1);persist();render();draw();}}
      else if(d.pt)take(d.pt);
      else if(d.pm)bump(d.pm,-1);
      else if(d.pp)bump(d.pp,1);
      else if(d.pe){const x=pid;close();openProject(x);}
      else if(d.pc)close();
      else if(d.pa)addStep();
      else if(d.po)orderMissing();
    };
    ov.onkeydown=e=>{if(e.key==="Enter"&&e.target.id==="ppNew"){e.preventDefault();addStep();}};
    draw();
  };
  function addStep(){
    const p=proj(),inp=$("#ppNew");if(!p||!inp)return;const v=inp.value.trim();if(!v)return;
    (p.checklist=p.checklist||[]).push({text:v,done:false});persist();render();draw();
    const sc=$("#ppSteps");if(sc)sc.scrollTop=sc.scrollHeight;const n=$("#ppNew");if(n)n.focus();
  }
  /* a click on a project card opens the page (the editor is the Edit button) */
  const oldRender=window.renderProjects;
  window.renderProjects=function renderProjects(){
    oldRender();
    document.querySelectorAll("#grid [data-proj]").forEach(c=>{c.onclick=()=>openProjectPage(c.dataset.proj);});
  };
})();
