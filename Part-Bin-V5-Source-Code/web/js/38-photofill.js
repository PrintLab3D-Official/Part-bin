/* =====================================================================
   Parts Bin, bring back missing photos from a backup (5.0.1)
   ---------------------------------------------------------------------
   Settings → Data & privacy. Reads a Parts Bin backup .json and ONLY fills
   photo fields that are empty now, never names, quantities, prices or any
   other field, and never adds or removes anything. The user sees the list
   first. One persist() = one step on the top Undo button (js/37-history.js).
     parts          item.img, matched by id
     order lines    same order id, then Original ID (lcsc), then exact name,
                    each line used once; the order's own photo too
     projects       photos, only when the project has none now
   Only stored photos (data:image/…) are copied, never web links.
   ===================================================================== */
const pfPhoto=v=>typeof v==="string"&&/^data:image\//i.test(v);
const pfEmpty=v=>!v||(typeof v==="string"&&(!v.trim()||/^@@pbphoto:/.test(v)));   /* 5.0.1: a photo reference still in the data = its photo is missing */
function pfPlan(d){
  const out=[];
  const items=Array.isArray(d.items)?d.items:[],orders=Array.isArray(d.orders)?d.orders:[],projects=Array.isArray(d.projects)?d.projects:[];
  items.forEach(b=>{if(!b||!pfPhoto(b.img))return;const it=state.items.find(i=>i.id===b.id);if(it&&pfEmpty(it.img))out.push({label:"Part "+(it.partId?it.partId+" ":"")+it.name,apply:()=>{it.img=b.img;}});});
  orders.forEach(bo=>{
    const o=state.orders.find(x=>x&&x.id===bo.id);if(!o)return;
    if(pfPhoto(bo.img)&&pfEmpty(o.img))out.push({label:"Order \""+o.name+"\" (its own photo)",apply:()=>{o.img=bo.img;}});
    if(!Array.isArray(o.items)||!Array.isArray(bo.items))return;
    const used=new Set(),oid=v=>String(v||"").trim().toLowerCase(),nm=v=>String(v||"").replace(/\s+/g," ").trim().toLowerCase();
    bo.items.forEach(bl=>{
      if(!bl||!pfPhoto(bl.img))return;
      let j=-1;
      if(oid(bl.lcsc))j=o.items.findIndex((l,k)=>!used.has(k)&&oid(l&&l.lcsc)===oid(bl.lcsc));
      if(j<0&&nm(bl.name))j=o.items.findIndex((l,k)=>!used.has(k)&&nm(l&&l.name)===nm(bl.name));
      if(j<0)return;used.add(j);const l=o.items[j];
      if(pfEmpty(l.img))out.push({label:"Order \""+o.name+"\": "+(l.lcsc?l.lcsc+" ":"")+l.name,apply:()=>{l.img=bl.img;}});
    });
  });
  projects.forEach(bp=>{const p=state.projects.find(x=>x&&x.id===bp.id);const ph=(Array.isArray(bp.photos)?bp.photos:[]).filter(pfPhoto);
    if(p&&ph.length&&!(Array.isArray(p.photos)&&p.photos.length))out.push({label:"Project \""+p.name+"\" ("+ph.length+" photo"+(ph.length===1?"":"s")+")",apply:()=>{p.photos=ph.slice(0,6);}});});
  return out;
}
const pfInput=document.createElement("input");pfInput.type="file";pfInput.accept="application/json,.json";pfInput.style.display="none";document.body.appendChild(pfInput);
pfInput.onchange=e=>{
  const f=e.target.files[0];pfInput.value="";if(!f)return;
  const r=new FileReader();
  r.onload=async()=>{
    let d=null;try{d=JSON.parse(r.result);}catch(_){}
    if(!d||typeof d!=="object"||!Array.isArray(d.items))return pbAsk("That file isn't a Parts Bin backup.",{title:"Bring back photos",ok:"OK",cancel:"Close"});
    const plan=pfPlan(d);
    if(!plan.length)return pbAsk("Nothing to bring back: every photo in that backup is already in Parts Bin (or the things it belongs to no longer exist).",{title:"Bring back photos",ok:"OK",cancel:"Close"});
    const yes=await pbAsk("This backup has "+plan.length+" photo"+(plan.length===1?"":"s")+" that "+(plan.length===1?"is":"are")+" missing now:\n• "+plan.slice(0,12).map(x=>x.label).join("\n• ")+(plan.length>12?"\n• … and "+(plan.length-12)+" more":"")+"\n\nOnly these photos are added. Nothing else changes.",{title:"Bring back photos",ok:"Bring back",cancel:"Cancel"});
    if(!yes)return;
    plan.forEach(x=>x.apply());persist();render();toast(plan.length+" photo"+(plan.length===1?"":"s")+" brought back, Undo at the top takes "+(plan.length===1?"it":"them")+" back out");
  };
  r.readAsText(f);
};
if($("#setPhotoFill"))$("#setPhotoFill").onclick=()=>pfInput.click();
