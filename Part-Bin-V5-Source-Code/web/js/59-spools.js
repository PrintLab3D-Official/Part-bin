/* =====================================================================
   Parts Bin, filament spools (10 Dec 2026).
   Every spool of a filament has its own grams. Data is additive:
     item.spools  = [{id,n,g,full,done?}]   done = used up or taken out
     item.spoolOn = id of the spool prints come from
   No migration: until something changes, the list is worked out from what is
   saved (quantity = how many spools, the saved weight = Spool 1, the rest are
   full 1000 g rolls). item.weight is kept equal to the spool in use, for
   backups and older readers.
   ===================================================================== */
(function(){
  "use strict";
  const FULL=1000,MAX=200;let goneSeq=0;
  const r2=v=>Math.round(v*100)/100;
  const count=q=>Math.min(MAX,Math.max(0,Math.floor(Number(q)||0)));
  const isFil=it=>!!it&&it.type==="filament";
  const make=(n,g)=>({id:uid(),n,g,full:Math.max(FULL,g)});
  const live=list=>list.filter(s=>!s.done).sort((a,b)=>a.n-b.n);
  function derive(qty,weight){
    const w=parseFloat(weight),out=[];
    for(let i=0;i<count(qty);i++)out.push(make(i+1,i===0&&w>=0?r2(w):FULL));
    return out;
  }
  const activeOf=(list,on)=>{const l=live(list);return l.find(s=>s.id===on)||l[0]||null;};
  /* Match the number of spools in use to the quantity: more = full new rolls, fewer = the one in use goes first. */
  function fitList(list,on,qty){
    const q=count(qty);let n=list.reduce((m,s)=>Math.max(m,s.n||0),0);
    /* more = first bring back the spool a quantity drop took away (it keeps its own grams), only then add full new rolls */
    while(live(list).length<q){const back=list.filter(s=>s.done&&s.gone).sort((a,b)=>b.gone-a.gone)[0];if(back){back.done=false;delete back.gone;}else list.push(make(++n,FULL));}
    while(live(list).length>q){const s=activeOf(list,on);s.done=true;s.gone=Date.now()*1000+(goneSeq++%1000);}
    const a=activeOf(list,on);return a?a.id:"";
  }
  /* The spools of an item as they are now, without saving anything. */
  function view(it){
    if(Array.isArray(it.spools)){const list=it.spools.map(s=>Object.assign({},s));return {list,on:fitList(list,it.spoolOn,it.qty)};}
    const list=derive(it.qty,it.weight);return {list,on:list[0]?list[0].id:""};
  }
  function put(it,v){
    it.spools=v.list;it.spoolOn=v.on;
    const a=activeOf(v.list,v.on);if(a)it.weight=String(a.g);
  }

  /* ---- quantity changed somewhere else (+ / -, an order arriving, a project, Claude) ---- */
  const seen=new WeakMap();
  const remember=()=>(state.items||[]).forEach(it=>{if(isFil(it)&&!it.spools)seen.set(it,{qty:it.qty,weight:it.weight});});
  function fitAll(){
    (state.items||[]).forEach(it=>{
      if(!isFil(it))return;
      if(Array.isArray(it.spools)){
        const v=view(it),before=JSON.stringify([it.spools,it.spoolOn]);
        if(JSON.stringify([v.list,v.on])!==before)put(it,v);
        return;
      }
      const was=seen.get(it);
      if(!was||count(was.qty)===count(it.qty))return;
      const list=derive(was.qty,was.weight);put(it,{list,on:fitList(list,list[0]&&list[0].id,it.qty)});
    });
    remember();
  }
  window.pbSpoolsFit=fitAll;
  window.pbSpoolView=view;

  /* Set one spool's grams (n = spool number, none = the one in use) and/or make it the one in use. */
  window.pbSpoolSet=function(it,n,grams,use){
    const v=view(it),s=n?live(v.list).find(x=>x.n===Number(n)):activeOf(v.list,v.on);
    if(!s)return {err:n?"there is no spool "+n:"there is no spool in stock"};
    if(grams!==undefined&&grams!==null&&grams!==""){
      const g=Number(grams);if(!Number.isFinite(g)||g<0||g>100000)return {err:"grams must be a number from 0 up"};
      s.g=r2(g);s.full=Math.max(s.full||FULL,s.g);
    }
    if(use)v.on=s.id;
    put(it,v);return {spool:s.n,grams:s.g};
  };
  /* A print: grams off the spool in use. More than it holds only goes on to the next spool when spill is true. */
  window.pbSpoolPrint=function(it,grams,n,spill){
    const g=r2(Number(grams));if(!Number.isFinite(g)||g<=0)return {err:"grams must be more than 0"};
    const v=view(it),list=live(v.list),start=n?list.find(x=>x.n===Number(n)):activeOf(v.list,v.on);
    if(!start)return {err:n?"there is no spool "+n:"there is no spool in stock"};
    const total=r2(list.reduce((s,x)=>s+x.g,0));
    if(g>total)return {err:"only "+total+" g is left on all spools together"};
    if(g>start.g&&!spill){const next=list.find(x=>x!==start&&x.g>0);return {over:r2(g-start.g),spool:start.n,has:start.g,next:next&&next.n};}
    let left=g;const used=[];
    for(const s of [start].concat(list.filter(x=>x!==start))){
      if(left<=0)break;
      const take=Math.min(s.g,left);if(take<=0)continue;
      s.g=r2(s.g-take);left=r2(left-take);used.push({spool:s.n,grams:r2(take),left:s.g});
      if(s.g<=0){s.done=true;it.qty=Math.max(0,(Number(it.qty)||0)-1);}
    }
    const keep=!start.done?start:live(v.list)[0];
    v.on=keep?keep.id:"";put(it,v);
    if(!keep)it.weight="0";
    return {used,grams:g,now:keep?{spool:keep.n,grams:keep.g}:null};
  };
  const usedText=u=>u.map(x=>x.grams+" g from Spool "+x.spool+(x.left<=0?" (now empty)":"")).join(", ");
  window.pbSpoolUsedText=usedText;

  /* ---- on the card and the list row ---- */
  const pct=s=>Math.min(100,Math.round(s.g/(s.full||FULL)*100));
  /* Card: one line (spool, grams, button), a thin bar, and the other spools on one small line. */
  function block(it){
    const v=view(it),a=activeOf(v.list,v.on);if(!a)return "";
    const rest=live(v.list).filter(s=>s!==a);
    return `<div class="spools"><div class="sp-top"><span>Spool ${a.n}</span><b>${a.g} g</b><button type="button" class="sp-log" data-print="${it.id}" title="Take a print off this spool">Log a print</button></div>`+
      `<div class="sp-bar"><i style="width:${pct(a)}%"></i></div>`+
      (`<div class="sp-rest" title="${rest.map(s=>"Spool "+s.n+": "+s.g+" g").join("\n")}">${rest.map(s=>`<span>Spool ${s.n}: ${s.g} g</span>`).join("")}</div>`)+`</div>`;
  }
  const card0=card;
  card=function(it){
    let h=card0.apply(this,arguments);
    if(!isFil(it))return h;
    const b=block(it);if(!b)return h;
    return h.replace(/<span class="chip">[^<]* g left<\/span>/,"").replace('</div><div class="cfoot">',b+'</div><div class="cfoot">');
  };
  /* Both list views (plain and with photos): the same small gauge after the name. */
  const row0=compactRow;
  compactRow=function(it){
    const h=row0.apply(this,arguments);
    if(!isFil(it))return h;
    const v=view(it),a=activeOf(v.list,v.on);if(!a)return h;
    const rest=live(v.list).length-1,tip=live(v.list).map(s=>"Spool "+s.n+": "+s.g+" g"+(s===a?" (in use)":"")).join("\n")+"\nClick to log a print";
    return h.replace(/<span class="cr-name"([^>]*)>([\s\S]*?)<\/span>/,(m,at,name)=>`<span class="cr-name hasg"${at}><span class="cr-nm">${name}</span><button type="button" class="sp-pill" data-print="${it.id}" title="${tip}"><span>${a.g} g${rest>0?` <em>+${rest}</em>`:""}</span><i><b style="width:${pct(a)}%"></b></i></button></span>`);
  };

  /* ---- log a print ---- */
  window.pbLogPrint=function(id){
    const it=state.items.find(i=>i.id===id);if(!isFil(it))return;
    const v=view(it),a=activeOf(v.list,v.on);if(!a){toast("There is no spool in stock for this filament");return;}
    document.querySelectorAll(".sp-ov").forEach(x=>x.remove());
    const ov=document.createElement("div");ov.className="rs-ov sp-ov";
    ov.innerHTML=`<div class="rs-box" role="dialog" aria-modal="true" aria-label="Log a print"><h3>Log a print: ${esc(it.name)}</h3>`+
      `<label class="sp-l">Spool<select>${live(v.list).map(s=>`<option value="${s.n}"${s===a?" selected":""}>Spool ${s.n}, ${s.g} g</option>`).join("")}</select></label>`+
      `<label class="sp-l">Grams used<input type="number" min="0" step="0.1" inputmode="decimal"></label>`+
      `<div class="sp-note" role="status"></div><button type="button" class="rs-go">Take it off the spool</button><button type="button" class="rs-cancel">Cancel</button></div>`;
    document.body.appendChild(ov);
    const inp=ov.querySelector("input"),sel=ov.querySelector("select"),note=ov.querySelector(".sp-note"),go=ov.querySelector(".rs-go");
    let spill=false;
    const reset=()=>{spill=false;note.textContent="";go.textContent="Take it off the spool";};
    inp.oninput=reset;sel.onchange=reset;
    const close=()=>ov.remove();
    const save=()=>{
      const res=pbSpoolPrint(it,inp.value,sel.value,spill);
      if(res.err){note.textContent=res.err.charAt(0).toUpperCase()+res.err.slice(1)+".";return;}
      if(res.over){spill=true;note.textContent="Spool "+res.spool+" only has "+res.has+" g. Take the other "+res.over+" g from Spool "+res.next+"?";go.textContent="Yes, use the next spool too";return;}
      close();persist();render();toast(usedText(res.used));
    };
    go.onclick=save;ov.querySelector(".rs-cancel").onclick=close;
    ov.onclick=e=>{if(e.target===ov)close();};
    ov.onkeydown=e=>{e.stopPropagation();if(e.key==="Enter"&&e.target.tagName!=="BUTTON"){e.preventDefault();save();}else if(e.key==="Escape"){e.preventDefault();close();}};
    inp.focus();
  };
  document.addEventListener("click",e=>{const b=e.target.closest&&e.target.closest("[data-print]");if(!b)return;e.preventDefault();e.stopPropagation();pbLogPrint(b.dataset.print);},true);
  const rows0=pbItemRows;
  pbItemRows=function(it){
    const r=rows0.apply(this,arguments);
    if(isFil(it)&&count(it.qty)>0)r.splice(1,0,{label:"Log a print",icon:"filament",run:()=>pbLogPrint(it.id)});
    return r;
  };

  /* ---- the editor: one line per spool ---- */
  let ed=null,pending=null;
  const old=$("#fWeight").closest("div");
  const box=document.createElement("div");box.id="spoolBox";old.parentNode.insertBefore(box,old.nextSibling);
  function drawBox(){
    const show=!!ed&&$("#fType").value==="filament";
    box.hidden=!show;old.hidden=show&&live(ed.list).length>0;
    if(!show){return;}
    const a=activeOf(ed.list,ed.on),l=live(ed.list);
    box.innerHTML=`<label>Spools <span>grams left on each one, a full roll is ${FULL} g</span></label>`+
      (l.length?l.map(s=>`<div class="sp-row"><span class="sp-n">Spool ${s.n}</span><input type="number" min="0" step="0.1" data-sg="${s.id}" value="${s.g}" aria-label="Grams left on spool ${s.n}"><span>g</span>`+
        (s===a?`<span class="sp-use on">In use</span>`:`<button type="button" class="sp-use" data-su="${s.id}">Use this one</button>`)+`</div>`).join("")
        :`<div class="sp-none">No spool in stock.</div>`)+
      `<button type="button" class="btn-ghost sp-add">+ Add a full spool</button>`;
    box.querySelectorAll("[data-sg]").forEach(i=>i.oninput=()=>{const s=ed.list.find(x=>x.id===i.dataset.sg),g=Number(i.value);if(s&&i.value!==""&&g>=0){s.g=r2(g);s.full=Math.max(s.full||FULL,s.g);ed.touched=true;}});
    box.querySelectorAll("[data-su]").forEach(b=>b.onclick=()=>{ed.on=b.dataset.su;ed.touched=true;drawBox();});
    box.querySelector(".sp-add").onclick=()=>{$("#fQty").value=count($("#fQty").value)+1;ed.on=fitList(ed.list,ed.on,$("#fQty").value);ed.touched=true;drawBox();};
  }
  $("#fQty").addEventListener("change",()=>{if(!ed)return;ed.on=fitList(ed.list,ed.on,$("#fQty").value);drawBox();});
  const open0=openModal;
  openModal=function(id){
    ed=null;pending=null;
    const r=open0.apply(this,arguments);
    const it=id&&state.items.find(i=>i.id===id);
    if(it&&isFil(it))ed=Object.assign({touched:false},view(it));
    else{const list=derive($("#fQty").value,"");ed={list,on:list[0]?list[0].id:"",touched:false};}
    drawBox();return r;
  };
  $("#fType").addEventListener("change",()=>drawBox());
  const save0=$("#mSave").onclick;
  $("#mSave").onclick=function(){
    pending=null;
    if(ed&&$("#fType").value==="filament"&&$("#fName").value.trim()&&Number($("#fQty").value)>=0){
      const shown=activeOf(ed.list,ed.on);
      ed.on=fitList(ed.list,ed.on,$("#fQty").value);
      const a=activeOf(ed.list,ed.on);
      if(a&&shown&&a.id!==shown.id){$("#fWeight").value=a.g;ed.touched=true;}
      else if(a&&ed.touched)$("#fWeight").value=a.g;
      else if(a&&Number($("#fWeight").value)!==a.g&&$("#fWeight").value!==""){a.g=r2(Math.max(0,Number($("#fWeight").value)));ed.touched=true;}
      pending={id:state.editId,known:new Set(state.items.map(i=>i.id)),ed};
    }
    return save0.apply(this,arguments);
  };

  const persist0=persist;
  persist=function(){
    try{
      if(pending){
        const it=pending.id?state.items.find(i=>i.id===pending.id):state.items.find(i=>!pending.known.has(i.id));
        if(it&&isFil(it)){if(pending.ed.touched||it.spools){it.qty=Number(it.qty)||0;put(it,{list:pending.ed.list,on:pending.ed.on});}pending=null;}
      }
      fitAll();
    }catch(e){console.warn("spools",e);}
    return persist0.apply(this,arguments);
  };
  remember();
  try{render();}catch(_){}
})();
