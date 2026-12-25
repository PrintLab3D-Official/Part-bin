/* =====================================================================
   Parts Bin, choose a part's ID (5.0.1)
   ---------------------------------------------------------------------
   Click the "ID …" tag in the item editor to type the Part ID you want
   (e.g. C-0001). It is applied when you press Save. If another part already
   has that ID, Parts Bin asks first; that part is KEPT (stock, photo,
   location, everything) and gets the next free ID of its type. Printed labels
   of both parts then show old IDs, so the question says to reprint them.
   One Save = one step on the top Undo button.
   ===================================================================== */
let pbPidWant=null;
const pbPidOk=v=>/^[A-Za-z0-9][A-Za-z0-9-]{0,23}$/.test(v);
function pbPidPaint(){
  const t=$("#pidTag");if(!t||!pbPidWant)return;
  t.textContent="ID "+pbPidWant+" (changes when you Save)";
}
(function(){
  const t=$("#pidTag");if(!t)return;
  t.classList.add("pid-edit");t.tabIndex=0;t.setAttribute("role","button");t.title="Click to choose this part's ID";
  const edit=async()=>{
    const it=state.editId?state.items.find(i=>i.id===state.editId):null;
    const cur=pbPidWant||(it&&it.partId)||nextPartId($("#fType").value);
    const v=await pbInput("Type the Part ID you want for this part (for example C-0001). If another part already has it, you'll be asked before anything changes.",cur,{title:"Part ID",ok:"Use this ID",cancel:"Cancel"});
    if(v==null)return;const w=String(v).trim().toUpperCase();
    if(!w||(it&&w===String(it.partId||"").toUpperCase())){pbPidWant=null;if(typeof applyTypeFields==="function")applyTypeFields();return;}
    if(!pbPidOk(w))return toast("An ID can use letters, numbers and dashes, like C-0001");
    pbPidWant=w;pbPidPaint();
  };
  t.onclick=edit;t.onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();edit();}};
  /* a fresh editor forgets the choice; a type change keeps it on show */
  const _open=window.openModal;if(typeof _open==="function")window.openModal=function(){pbPidWant=null;return _open.apply(this,arguments);};
  const _types=window.applyTypeFields;if(typeof _types==="function")window.applyTypeFields=function(){const r=_types.apply(this,arguments);pbPidPaint();return r;};
  if($("#fType"))$("#fType").addEventListener("change",pbPidPaint);
  const save=$("#mSave"),orig=save&&save.onclick;if(!orig)return;
  save.onclick=async function(e){
    const want=pbPidWant;
    if(!want)return orig.call(this,e);
    const editId=state.editId,other=state.items.find(i=>String(i.partId||"").toUpperCase()===want&&i.id!==editId);
    if(other){
      const yes=await pbAsk(want+" already belongs to \""+other.name+"\".\n\nGive "+want+" to this part? \""+other.name+"\" is kept with all its stock and details and gets the next free ID instead.\n\nReprint the labels of both parts afterwards.",{title:"Take this ID?",ok:"Take the ID",cancel:"Cancel"});
      if(!yes)return;
    }
    const had=new Set(state.items.map(i=>i.id));
    orig.call(this,e);
    const saved=editId?state.items.find(i=>i.id===editId):state.items.find(i=>!had.has(i.id));
    if(!saved||(editId&&$("#overlay").classList.contains("show")))return;   /* the save didn't go through (e.g. no name) */
    pbPidWant=null;
    let moved="";
    if(other&&state.items.includes(other)){const was=saved.partId;saved.partId="__pbtmp__";other.partId=nextPartId(other.type);if(other.partId===want)other.partId=was;moved=", \""+other.name+"\" is now "+other.partId;}
    saved.partId=want;
    persist();render();toast("Part ID is now "+want+moved);
  };
})();
