/* =====================================================================
   Parts Bin, Companies for Original IDs (V5)
   ---------------------------------------------------------------------
   A part can come from more than one company, and each has its own
   catalogue number (one uses C-numbers, another a SKU…). Additive:
     state.settings.companies = [{id, name}]           Settings → Companies
     item.lcsc     the main Original ID (unchanged, as before)
     item.lcscCo   which company that main ID belongs to (optional)
     item.moreIds  [{co, id}] any extra Original IDs, each with its company
   Older parts simply have no company. Filter & sort → Company shows only the
   parts that have an ID from that company.
   ===================================================================== */
function companies(){if(!Array.isArray(state.settings.companies))state.settings.companies=[];return state.settings.companies;}
function companyName(id){const c=companies().find(x=>x.id===id);return c?c.name:"";}
/* Every Original ID on a part, main one first: [{co, id}] */
function itemOrigIds(it){
  const out=[];if(it&&String(it.lcsc||"").trim())out.push({co:it.lcscCo||"",id:String(it.lcsc).trim()});
  (it&&Array.isArray(it.moreIds)?it.moreIds:[]).forEach(x=>{if(x&&String(x.id||"").trim())out.push({co:x.co||"",id:String(x.id).trim()});});
  return out;
}
function itemHasCompany(it,co){return itemOrigIds(it).some(x=>x.co===co);}
function coOptions(sel){return '<option value="">No supplier</option>'+companies().map(c=>`<option value="${esc(c.id)}"${c.id===sel?" selected":""}>${esc(c.name)}</option>`).join("");}

/* ---------- item editor ---------- */
let coEditRows=[];
function coFillEditor(it){
  $("#fLcscCo").innerHTML=coOptions(it&&it.lcscCo||"");
  coEditRows=(it&&Array.isArray(it.moreIds)?it.moreIds:[]).map(x=>({co:x.co||"",id:x.id||""}));
  coRenderRows();
}
function coRenderRows(){
  const box=$("#fMoreIds");if(!box)return;
  box.innerHTML=coEditRows.map((r,i)=>`<div class="withbtn coidrow"><input type="text" data-idi="${i}" value="${esc(r.id)}" placeholder="Another Original ID"><select class="filt" data-coi="${i}">${coOptions(r.co)}</select><button type="button" class="btn-ghost" data-rmi="${i}" title="Remove this ID">✕</button></div>`).join("");
  box.querySelectorAll("[data-coi]").forEach(s=>s.onchange=()=>{coEditRows[+s.dataset.coi].co=s.value;});
  box.querySelectorAll("[data-idi]").forEach(s=>s.oninput=()=>{coEditRows[+s.dataset.idi].id=s.value;});
  box.querySelectorAll("[data-rmi]").forEach(b=>b.onclick=()=>{coEditRows.splice(+b.dataset.rmi,1);coRenderRows();});
}
/* Added into the item editor's save data (js/07-items.js). */
function coReadEditor(){return {lcscCo:$("#fLcscCo").value||"",moreIds:coEditRows.map(r=>({co:r.co||"",id:String(r.id||"").trim()})).filter(r=>r.id)};}
$("#fAddId").onclick=()=>{coEditRows.push({co:"",id:""});coRenderRows();const l=$("#fMoreIds").querySelector("[data-idi]:last-of-type");const all=$("#fMoreIds").querySelectorAll("[data-idi]");if(all.length)all[all.length-1].focus();};

/* ---------- Settings → Companies ---------- */
function renderCompanies(){
  const el=$("#coList");if(!el)return;
  const list=companies();
  el.innerHTML=list.length?list.map(c=>{
    const n=state.items.filter(i=>itemHasCompany(i,c.id)).length;
    return `<div class="listrow"><span style="flex:1">${esc(c.name)}</span><span class="hint" style="margin:0 8px 0 0">${n} part${n===1?"":"s"}</span><button class="tabpre" data-coren="${esc(c.id)}">Rename</button><button data-corm="${esc(c.id)}" title="Remove supplier">✕</button></div>`;
  }).join(""):`<div class="sub">No suppliers yet, add the places you buy from below.</div>`;
  el.querySelectorAll("[data-coren]").forEach(b=>b.onclick=async()=>{const c=companies().find(x=>x.id===b.dataset.coren);const v=await pbInput("New name for "+c.name,c.name,{ok:"Rename"});if(v&&v.trim()){c.name=v.trim().slice(0,60);persist();renderCompanies();render();}});
  el.querySelectorAll("[data-corm]").forEach(b=>b.onclick=async()=>{
    const c=companies().find(x=>x.id===b.dataset.corm);const n=state.items.filter(i=>itemHasCompany(i,c.id)).length;
    if(!(await pbAskDelete("Remove "+c.name+"?"+(n?"\n\nThe Original IDs on its "+n+" part"+(n===1?"":"s")+" are kept; they just won't have a supplier any more.":""),{ok:"Remove"})))return;
    state.items.forEach(i=>{if(i.lcscCo===c.id)i.lcscCo="";(i.moreIds||[]).forEach(x=>{if(x.co===c.id)x.co="";});});
    state.settings.companies=companies().filter(x=>x.id!==c.id);if(listFilter.co===c.id)listFilter.co="";persist();renderCompanies();render();
  });
  const unassigned=state.items.filter(i=>String(i.lcsc||"").trim()&&!i.lcscCo).length;
  $("#coBulk").style.display=(list.length&&unassigned)?"":"none";
  $("#coBulkHint").textContent=unassigned+" part"+(unassigned===1?" has":"s have")+" an Original ID with no supplier.";
  $("#coBulkSel").innerHTML=list.map(c=>`<option value="${esc(c.id)}">${esc(c.name)}</option>`).join("");
}
$("#coAdd").onclick=()=>{
  const v=$("#coNew").value.trim().slice(0,60);if(!v)return;
  if(companies().some(c=>c.name.toLowerCase()===v.toLowerCase()))return toast(v+" is already on the list");
  companies().push({id:uid(),name:v});$("#coNew").value="";persist();renderCompanies();toast("Added "+v);
};
$("#coNew").onkeydown=e=>{if(e.key==="Enter")$("#coAdd").click();};
$("#coBulkGo").onclick=()=>{
  const co=$("#coBulkSel").value;if(!co)return;
  const pre=$("#coBulkPre").value.trim().toLowerCase();
  const hit=state.items.filter(i=>String(i.lcsc||"").trim()&&!i.lcscCo&&(!pre||String(i.lcsc).trim().toLowerCase().startsWith(pre)));
  if(!hit.length)return toast("No parts match that");
  hit.forEach(i=>i.lcscCo=co);persist();renderCompanies();render();toast(hit.length+" Original ID"+(hit.length===1?"":"s")+" now from "+companyName(co));
};
$("#settingsBtn").addEventListener("click",renderCompanies);

/* ---------- BOM import: which company the file's IDs are from ---------- */
function coFillBom(){const s=$("#bomCo");if(s){const keep=s.value;s.innerHTML=coOptions(keep);s.value=keep&&companies().some(c=>c.id===keep)?keep:"";}}
