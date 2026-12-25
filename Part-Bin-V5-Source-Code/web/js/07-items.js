/* =====================================================================
   Parts Bin, Add/Edit item: modal, image fit/zoom, autocomplete, auto-fill
   ===================================================================== */
/* ---------- add/edit item ---------- */
function applyTypeFields(){const t=$("#fType").value;$("#filFields").style.display=t==='filament'?"flex":"none";$("#qtyLabel").textContent=t==='filament'?"Spools / Quantity *":(t==='pcbs'?"Boards / Quantity *":"Amount / Quantity *");const it=state.editId?state.items.find(i=>i.id===state.editId):null;$("#pidTag").textContent=(it&&it.partId)?("ID "+it.partId):("ID "+nextPartId(t)+" (auto)");$("#pidTag").style.display="inline-block";}
/* What the open editor started from (no photo), so Save can leave alone fields you did not touch if something else (Claude) changed them meanwhile. */
let edOpen=null;
const edSame=(a,b)=>JSON.stringify(a===undefined||a===null?"":a)===JSON.stringify(b===undefined||b===null?"":b);
function openModal(id){
  state.editId=id;state.img=null;state.imgFit="cover";state.imgPos="50% 50%";
  const it=id?state.items.find(i=>i.id===id):null;
  /* New item: default to the current tab if it's a real item type (not orders/compartments/archive/hidden), else Components. */
  const keys=itemTypeKeys();
  const t=it?it.type:(keys.includes(state.tab)?state.tab:(keys[0]||"components"));
  $("#fType").value=t;
  $("#mTitle").textContent=id?"Edit item":"Add item";
  $("#mDelete").style.display=id?"block":"none";
  $("#fName").value=it?.name||"";$("#fQty").value=it?.qty??1;$("#fLow").value=it?(it.low??0):(state.settings.defLow||0);$("#fLoc").value=it?.loc||"";
  $("#fPrice").value=it?.price||"";$("#fLink").value=it?.link||"";$("#fCode").value=it?.code||"";$("#fLcsc").value=it?.lcsc||"";$("#fImgUrl").value=(it&&it.img&&/^https?:/.test(it.img))?it.img:"";
  $("#fValue").value=it?.value||"";$("#fPackage").value=it?.package||"";$("#fMfr").value=it?.mfr||"";$("#fMpn").value=it?.mpn||"";$("#fNotes").value=it?.notes||"";$("#fDetails").open=!!(it&&(it.value||it.package||it.mfr||it.mpn||it.notes));
  $("#fMaterial").value=it?.material||"";$("#fDia").value=it?.dia||"1.75 mm";$("#fColor").value=it?.color||"#3b82f6";$("#fColorName").value=it?.colorName||"";$("#fWeight").value=it?.weight||"";
  edOpen=it?JSON.parse(JSON.stringify(it,(k,v)=>k==="img"?undefined:v)):null;
  state.img=it?.img||null;state.imgFit=it?.imgFit||"cover";state.imgPos=it?.imgPos||"50% 50%";state.imgZoom=it?.imgZoom||1;
  $("#fPackChk").checked=!!(it&&it.perPack);$("#fPerPack").value=(it&&it.perPack)||"";$("#packRow").style.display=(it&&it.perPack)?"block":"none";
  placeSel=id?findPlacement(id):null;updatePlaceLabel();
  if(typeof coFillEditor==="function")coFillEditor(it);
  syncFitControls();applyTypeFields();paintDrop();$("#overlay").classList.remove("closing");$("#overlay").classList.add("show");$("#fName").focus();
}
$("#fType").onchange=applyTypeFields;
function parsePos(){const p=(state.imgPos||"50% 50%").split(" ");return{x:parseInt(p[0])||50,y:parseInt(p[1])||50}}
function syncFitControls(){const fit=state.imgFit||"cover";$("#fitCover").classList.toggle("on",fit==="cover");$("#fitContain").classList.toggle("on",fit==="contain");const ph=$("#posHint");if(ph)ph.style.display=fit==="cover"?"block":"none";const zr=$("#zoomRow");if(zr)zr.style.display=fit==="cover"?"flex":"none";const z=state.imgZoom||1;if($("#fZoom"))$("#fZoom").value=Math.round(z*100);if($("#zoomVal"))$("#zoomVal").textContent=z.toFixed(1)+"×";}
function paintDrop(){const d=$("#drop");if(state.img&&!pbImgSrc(state.img)){d.classList.add("has");d.innerHTML=`<div class="linkedph">This photo is a web link, so Parts Bin doesn't load it.<br><button type="button" class="btn-ghost" id="copyImgBtn">Save a copy in Parts Bin</button> <button type="button" class="btn-ghost" id="rmImg">Remove</button></div>`;$("#rmImg").onclick=e=>{e.stopPropagation();state.img=null;$("#fImgUrl").value="";paintDrop();};$("#copyImgBtn").onclick=e=>{e.stopPropagation();pbCopyImageInto(state.img);};$("#fitRow").style.display="none";return;}if(state.img){d.classList.add("has");d.innerHTML=`<img src="${esc(state.img)}" referrerpolicy="no-referrer" draggable="false" style="object-fit:${state.imgFit};object-position:${state.imgPos};${state.imgFit==='cover'&&(state.imgZoom||1)!==1?`transform:scale(${state.imgZoom});transform-origin:${state.imgPos};`:''}cursor:${state.imgFit==='cover'?'move':'default'}"><div class="rep" id="repImg">↺ Replace</div><div class="rm" id="rmImg">✕ Remove</div>`;$("#rmImg").onclick=e=>{e.stopPropagation();state.img=null;$("#fImgUrl").value="";paintDrop();};$("#repImg").onclick=e=>{e.stopPropagation();fileInput.click();};$("#fitRow").style.display="block";setupDrag();}else{d.classList.remove("has");d.innerHTML=`<div id="dropMsg">Click or drop an image here</div>`;$("#fitRow").style.display="none";}}
function setupDrag(){const d=$("#drop"),img=d.querySelector("img");if(!img)return;let drag=false;function setPos(e){if(state.imgFit!=="cover")return;const r=img.getBoundingClientRect();const x=Math.round(Math.max(0,Math.min(100,(e.clientX-r.left)/r.width*100)));const y=Math.round(Math.max(0,Math.min(100,(e.clientY-r.top)/r.height*100)));state.imgPos=x+"% "+y+"%";img.style.objectPosition=state.imgPos;img.style.transformOrigin=state.imgPos;}d.onpointerdown=e=>{if(e.target.id==="rmImg"||e.target.id==="repImg"||state.imgFit!=="cover")return;drag=true;try{d.setPointerCapture(e.pointerId);}catch(_){}setPos(e);};d.onpointermove=e=>{if(drag)setPos(e);};d.onpointerup=d.onpointercancel=()=>{drag=false;};}
$("#fitCover").onclick=()=>{state.imgFit="cover";syncFitControls();paintDrop();};
$("#fitContain").onclick=()=>{state.imgFit="contain";syncFitControls();paintDrop();};
$("#fZoom").oninput=()=>{state.imgZoom=(+$("#fZoom").value)/100;if($("#zoomVal"))$("#zoomVal").textContent=state.imgZoom.toFixed(1)+"×";const img=$("#drop img");if(img&&state.imgFit==="cover"){img.style.transform=state.imgZoom!==1?"scale("+state.imgZoom+")":"";img.style.transformOrigin=state.imgPos;}};
$("#fPackChk").onchange=()=>{$("#packRow").style.display=$("#fPackChk").checked?"block":"none";};
$("#addPackBtn").onclick=()=>{const pp=Number($("#fPerPack").value)||0;if(pp>0){$("#fQty").value=(Number($("#fQty").value)||0)+pp;toast("Added a pack of "+pp);}else{toast("Enter units per pack first");$("#fPerPack").focus();}};
function closeModal(){const ov=$("#overlay");if(ov.classList.contains("show")&&!ov.classList.contains("closing")&&!(window.matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches)){ov.classList.add("closing");setTimeout(()=>{if(ov.classList.contains("closing")){ov.classList.remove("closing");ov.classList.remove("show");}},170);}else ov.classList.remove("show");$("#acMat").classList.remove("show");$("#acLoc").classList.remove("show")}
$("#addBtn").onclick=()=>{if(state.tab==="projects")openProject(null);else if(state.tab==="orders")openOrder(null);else if(state.tab==="compartments")openComp(null);else openModal(null);};
$("#mClose").onclick=closeModal;$("#mCancel").onclick=closeModal;
$("#overlay").onclick=e=>{if(e.target===$("#overlay"))closeModal()};
$("#mDelete").onclick=async()=>{if(await pbAskDelete("Delete this item?")){const did=state.editId;unplaceItem(did);state.items=state.items.filter(i=>i.id!==did);pbDropPartFromProjects(did);persist();closeModal();render();toast("Deleted")}};
$("#mSave").onclick=async()=>{
  const name=$("#fName").value.replace(/\s+/g," ").trim();if(!name)return toast("Name is required");
  /* 18: whole numbers only */
  if(!Number.isInteger(Number($("#fQty").value||0))||!Number.isInteger(Number($("#fLow").value||0)))return toast("Quantity must be a whole number (no decimals)");
  /* 17: the same name again asks first (a part you rename keeps its old name without a question) */
  {const key=x=>String(x||"").replace(/\s+/g," ").trim().toLowerCase(),me=state.editId&&state.items.find(i=>i.id===state.editId);
   const same=state.items.filter(i=>i.id!==state.editId&&key(i.name)===key(name));
   if(same.length&&!(me&&key(me.name)===key(name))&&!(await pbAsk("You already have a part called “"+same[0].name+"” ("+same[0].partId+"). Save this one as well?",{ok:"Save anyway",cancel:"Go back"})))return;}
  const t=$("#fType").value,fil=t==='filament';
  /* Free-text location is legacy: kept as stored (never lost) but cleared once the part is placed in a compartment. */
  let loc=$("#fLoc").value.trim();if(placeSel)loc="";
  if(Number($("#fQty").value)<0||Number($("#fLow").value)<0)return toast("Quantity can't be below 0");
  const data={type:t,name,qty:Math.max(0,Number($("#fQty").value)||0),low:Math.max(0,Number($("#fLow").value)||0),loc,price:Number($("#fPrice").value)||0,link:$("#fLink").value.trim(),code:$("#fCode").value.trim(),lcsc:$("#fLcsc").value.trim(),img:state.img||null,imgFit:state.imgFit,imgPos:state.imgPos,imgZoom:state.imgZoom||1,perPack:($("#fPackChk").checked?Math.max(0,Number($("#fPerPack").value)||0):0),material:fil?$("#fMaterial").value.trim():"",dia:fil?$("#fDia").value:"",color:fil?$("#fColor").value:"",colorName:fil?$("#fColorName").value.trim():"",weight:fil?($("#fWeight").value||""):"",
    /* V5 optional part details (blank on older items, never required) */
    value:$("#fValue").value.trim(),package:$("#fPackage").value.trim(),mfr:$("#fMfr").value.trim(),mpn:$("#fMpn").value.trim(),notes:$("#fNotes").value.trim()};
  if(typeof coReadEditor==="function")Object.assign(data,coReadEditor());   /* V5: company of each Original ID */
  if(fil&&data.material&&!state.materials.some(m=>m.toLowerCase()===data.material.toLowerCase()))state.materials.push(data.material);
  if(loc&&!state.locations.some(l=>l.toLowerCase()===loc.toLowerCase()))state.locations.push(loc);
  if(state.editId){const ex=state.items.find(i=>i.id===state.editId);const oldType=ex.type;const kept=[];
    if(edOpen&&edOpen.id===ex.id)Object.keys(data).forEach(k=>{if(k!=="img"&&edSame(data[k],edOpen[k])&&!edSame(ex[k],edOpen[k])){kept.push(k);delete data[k];}});   /* untouched in the form, changed elsewhere meanwhile: keep the newer value */
    Object.assign(ex,data);if(kept.length)setTimeout(()=>toast("Kept a newer change made elsewhere: "+kept.join(", ")),400);if(oldType!==t&&!ex.partId.startsWith(TYPES[t].pre+'-'))ex.partId=nextPartId(t);}
  else{data.id=uid();data.partId=nextPartId(t);state.items.push(data);}
  const theId=state.editId||data.id;
  placeItem(theId,placeSel);
  persist();closeModal();render();toast("Saved");
};

$("#fImgUrl").onchange=e=>{const v=e.target.value.trim();if(/^https?:\/\//i.test(v))pbCopyImageInto(v);};
/* Download a pasted photo link ONCE and keep the picture inside the app, like an upload. */
async function pbCopyImageInto(url){if(typeof pbOnlineOn==="function"&&!pbOnlineOn())return toast("Turn on Online mode (Settings → Online & Claude) to save photos from links, or drop a photo file in instead");toast("Saving a copy of the photo from "+(shopName(url)||"that link")+"…");try{state.img=await pbCopyImage(url);state.imgFit="cover";state.imgPos="50% 50%";$("#fImgUrl").value="";syncFitControls();paintDrop();toast("Photo saved in Parts Bin ✓");}catch(e){toast("Couldn't get that photo, save it to your PC and drop it in instead");}}
const drop=$("#drop"),fileInput=$("#fileInput");
drop.onclick=e=>{if(!state.img)fileInput.click();};
fileInput.onchange=e=>{handleFile(e.target.files[0]);e.target.value="";};
drop.ondragover=e=>{e.preventDefault();drop.style.borderColor="var(--accent)"};
drop.ondragleave=()=>drop.style.borderColor="";
drop.ondrop=e=>{e.preventDefault();drop.style.borderColor="";handleFile(e.dataTransfer.files[0])};
function handleFile(file){if(!file||!file.type.startsWith("image/"))return;const r=new FileReader();r.onload=()=>{const im=new Image();im.onload=()=>{const max=700,sc=Math.min(1,max/Math.max(im.width,im.height));const c=document.createElement("canvas");c.width=im.width*sc;c.height=im.height*sc;c.getContext("2d").drawImage(im,0,0,c.width,c.height);state.img=c.toDataURL("image/jpeg",0.85);$("#fImgUrl").value="";paintDrop();};im.src=r.result;};r.readAsDataURL(file);}

/* autocomplete */
function attachAC(input,list,supplier){
  let sel=-1;
  function build(){const v=input.value.toLowerCase().trim();let m=supplier().filter(x=>x.toLowerCase().includes(v));m.sort((a,b)=>{const ap=a.toLowerCase().startsWith(v)?0:1,bp=b.toLowerCase().startsWith(v)?0:1;return ap-bp||a.localeCompare(b)});let html=m.slice(0,8).map(x=>`<div class="acitem">${esc(x)}</div>`).join("");const exact=supplier().some(x=>x.toLowerCase()===v);if(v&&!exact)html+=`<div class="acitem acnew" data-new="1">+ Add "${esc(input.value.trim())}"</div>`;if(!html){list.classList.remove("show");return;}list.innerHTML=html;sel=-1;[...list.querySelectorAll(".acitem")].forEach(el=>el.onmousedown=e=>{e.preventDefault();input.value=el.dataset.new?input.value.trim():el.textContent;list.classList.remove("show");});list.classList.add("show");}
  input.addEventListener("input",build);input.addEventListener("focus",build);
  input.addEventListener("keydown",e=>{const items=[...list.querySelectorAll(".acitem")];if(e.key==="ArrowDown"){e.preventDefault();sel=Math.min(items.length-1,sel+1);items.forEach((el,i)=>el.classList.toggle("sel",i===sel));}else if(e.key==="ArrowUp"){e.preventDefault();sel=Math.max(0,sel-1);items.forEach((el,i)=>el.classList.toggle("sel",i===sel));}else if(e.key==="Enter"&&sel>=0&&items[sel]){e.preventDefault();const el=items[sel];input.value=el.dataset.new?input.value.trim():el.textContent;list.classList.remove("show");}else if(e.key==="Escape")list.classList.remove("show");});
  document.addEventListener("click",e=>{if(!list.parentElement.contains(e.target))list.classList.remove("show");});
}
attachAC($("#fMaterial"),$("#acMat"),()=>state.materials);
attachAC($("#fLoc"),$("#acLoc"),()=>state.locations);
attachAC($("#pLoc"),$("#acPLoc"),()=>state.locations);

["search","sortSel","lowSel"].forEach(id=>$("#"+id).oninput=render);

/* Read a product page's photo + price (og: tags, then JSON-LD). Shared by the
   item editor, the BOM review and the order editor. Throws if unreachable. */
async function fetchLinkMeta(url){
  const html=await fetchPage(url);const doc=new DOMParser().parseFromString(html,"text/html");
  const og=p=>{const m=doc.querySelector(`meta[property="${p}"],meta[name="${p}"]`);return m?m.getAttribute("content"):null;};
  let img=og("og:image")||og("og:image:secure_url")||og("twitter:image")||og("twitter:image:src");
  let price=og("product:price:amount")||og("og:price:amount")||og("twitter:data1");
  if(!price){for(const s of doc.querySelectorAll('script[type="application/ld+json"]')){try{const off=findOffer(JSON.parse(s.textContent));if(off){price=off;break;}}catch(e){}}}
  if(img)img=new URL(img,url).href;
  if(price){price=String(price).replace(/[^0-9.]/g,"");price=price?+price:0;}
  return {img:img||"",price:price||0};
}
/* Downscale a picked image file to a data URL (same size the item editor stores). */
function readImageFile(file,cb){
  if(!file||!file.type.startsWith("image/"))return;
  const r=new FileReader();r.onload=()=>{const im=new Image();im.onload=()=>{const max=700,sc=Math.min(1,max/Math.max(im.width,im.height));const c=document.createElement("canvas");c.width=im.width*sc;c.height=im.height*sc;c.getContext("2d").drawImage(im,0,0,c.width,c.height);cb(c.toDataURL("image/jpeg",0.85));};im.src=r.result;};r.readAsDataURL(file);
}
/* auto-fill from link */
$("#autofillBtn").onclick=async()=>{
  if(!pbAutofillOn())return toast(typeof pbOnlineOn==="function"&&!pbOnlineOn()?"Auto-fill needs Online mode (Settings → Online & Claude)":"Auto-fill is off, turn it on in Settings → Data & privacy");
  const url=$("#fLink").value.trim();
  if(!url||!/^https?:/.test(url))return toast("Paste a full product link first (https://…)");
  toast("Fetching from "+(shopName(url)||"link")+"…");
  try{
    const html=await fetchPage(url);const doc=new DOMParser().parseFromString(html,"text/html");
    const og=p=>{const m=doc.querySelector(`meta[property="${p}"],meta[name="${p}"]`);return m?m.getAttribute("content"):null;};
    let img=og("og:image")||og("og:image:secure_url")||og("twitter:image")||og("twitter:image:src");
    let price=og("product:price:amount")||og("og:price:amount")||og("twitter:data1");
    if(!price){const ld=[...doc.querySelectorAll('script[type="application/ld+json"]')];for(const s of ld){try{const j=JSON.parse(s.textContent);const off=findOffer(j);if(off){price=off;break;}}catch(e){}}}
    let got=[];
    if(img){img=new URL(img,url).href;try{state.img=await pbCopyImage(img);state.imgFit="cover";state.imgPos="50% 50%";$("#fImgUrl").value="";syncFitControls();paintDrop();got.push("image");}catch(_){}}
    if(price){price=String(price).replace(/[^0-9.]/g,"");if(price){$("#fPrice").value=price;got.push("price");}}
    toast(got.length?("Got "+got.join(" + ")+" ✓"):"No image/price found, paste an image URL instead");
  }catch(e){toast("Couldn't read that site (it may block this). Paste an image URL instead.");}
};
function findOffer(j){if(!j)return null;if(Array.isArray(j)){for(const x of j){const r=findOffer(x);if(r)return r;}return null;}if(typeof j==="object"){if(j.offers){const o=Array.isArray(j.offers)?j.offers[0]:j.offers;if(o&&(o.price||o.lowPrice))return o.price||o.lowPrice;}if(j.price)return j.price;for(const k in j){if(typeof j[k]==="object"){const r=findOffer(j[k]);if(r)return r;}}}return null;}
/* V5 privacy: Auto-fill only runs when the user turned it on (Settings → Data & privacy,
   off by default), goes straight to the shop (no third-party proxies), and only on a click. */
function pbAutofillOn(){return !!state.settings.autofillNet&&(typeof pbOnlineOn!=="function"||pbOnlineOn());}
function pbHttpFetch(){return (window.__TAURI__&&window.__TAURI__.http&&window.__TAURI__.http.fetch)||window.fetch.bind(window);} /* pb-net:helper */
async function fetchPage(url){if(!pbAutofillOn())throw new Error("off");const r=await pbHttpFetch()(url,{method:"GET"}); /* pb-net:autofill */ if(r.ok){const t=await r.text();if(t)return t;}throw new Error("blocked");}
/* Download an image once (only ever on a user action) and downscale it to a data URL, same as an upload. */
async function pbCopyImage(url){if(typeof pbOnlineOn==="function"&&!pbOnlineOn())throw new Error("Online mode is off");const r=await pbHttpFetch()(url,{method:"GET"}); /* pb-net:imgcopy */ if(!r.ok)throw new Error("http "+r.status);const b=await r.blob();return await pbBlobToJpeg(b);}
function pbBlobToJpeg(blob){return new Promise((res,rej)=>{const u=URL.createObjectURL(blob);const im=new Image();im.onload=()=>{try{const max=700,sc=Math.min(1,max/Math.max(im.width,im.height));const c=document.createElement("canvas");c.width=Math.max(1,Math.round(im.width*sc));c.height=Math.max(1,Math.round(im.height*sc));c.getContext("2d").drawImage(im,0,0,c.width,c.height);URL.revokeObjectURL(u);res(c.toDataURL("image/jpeg",0.85));}catch(e){URL.revokeObjectURL(u);rej(e);}};im.onerror=()=>{URL.revokeObjectURL(u);rej(new Error("not an image"));};im.src=u;});}
/* Settings → Data: turn every stored photo link (items, orders, order lines) into a saved copy. */
async function pbCopyAllLinkedPhotos(btn,opts){opts=opts||{};
  const jobs=[];state.items.forEach(it=>{if(it.img&&!pbImgSrc(it.img))jobs.push(it);});
  state.orders.forEach(o=>{if(o.img&&!pbImgSrc(o.img))jobs.push(o);(o.items||[]).forEach(l=>{if(l&&l.img&&!pbImgSrc(l.img))jobs.push(l);});});
  if(!jobs.length)return toast("No linked photos, everything is already saved in Parts Bin");
  if(typeof pbOnlineOn==="function"&&!pbOnlineOn())return toast("Turn on Online mode (Settings → Online & Claude) first");
  if(btn)btn.disabled=true;let ok=0,bad=0;
  for(const o of jobs){try{o.img=await pbCopyImage(o.img);ok++;}catch(_){bad++;}if(opts.progress)opts.progress(ok+bad,jobs.length);}
  if(btn)btn.disabled=false;persist();render();
  toast("Saved "+ok+" photo"+(ok===1?"":"s")+(bad?" · "+bad+" couldn't be reached (kept as links, not loaded)":""));
  return {ok,bad};
}
function pbLinkedPhotoCount(){let n=0;state.items.forEach(it=>{if(it.img&&!pbImgSrc(it.img))n++;});state.orders.forEach(o=>{if(o.img&&!pbImgSrc(o.img))n++;(o.items||[]).forEach(l=>{if(l&&l.img&&!pbImgSrc(l.img))n++;});});return n;}

