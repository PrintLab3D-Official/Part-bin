/* =====================================================================
   Parts Bin, Backup / restore to JSON file
   ===================================================================== */
/* backup / restore */
/* Everything the user has, in the backup-file format. V5 adds "schema" (the data version,
   see js/00-schema.js) so a restore can bring an older file up to date. */
/* Local date and time, never UTC (a file saved in the evening used to be named for tomorrow). */
function pbDayLocal(d){d=d||new Date();return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");}
function pbStampLocal(d){d=d||new Date();const p=n=>String(n).padStart(2,"0");return pbDayLocal(d)+"-"+p(d.getHours())+p(d.getMinutes())+p(d.getSeconds());}
function pbBackupObject(){return {app:"PartsBin",version:8,schema:(typeof PB_SCHEMA!=="undefined"?PB_SCHEMA:1),savedAt:new Date().toISOString(),items:state.items,projects:state.projects,orders:state.orders,compartments:state.compartments,materials:state.materials,locations:state.locations,settings:state.settings};}
/* Write a backup straight into Documents/Parts Bin backups (desktop app only). Resolves to the file path. */
async function pbBackupToFolder(label,obj){
  const inv=window.__TAURI__&&window.__TAURI__.core&&window.__TAURI__.core.invoke;
  if(!inv)throw new Error("Backups to a folder only work in the desktop app");
  const o=obj||pbBackupObject();
  if(typeof pbTaskArchiveRead==="function"&&!o.taskArchive){try{o.taskArchive=await pbTaskArchiveRead();}catch(_){}}   /* old finished tasks live in their own store (js/26-tasks.js) */
  return await inv("write_backup",{json:JSON.stringify(o,null,2),label:String(label||"backup"),stamp:pbStampLocal()});
}
async function doBackup(){const o=pbBackupObject();if(typeof pbTaskArchiveRead==="function"){try{o.taskArchive=await pbTaskArchiveRead();}catch(_){}}const blob=new Blob([JSON.stringify(o,null,2)],{type:"application/json"});const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download="parts-bin-backup-"+pbDayLocal()+".json";a.click();toast("Backup downloaded");}
const restoreInput=document.createElement("input");restoreInput.type="file";restoreInput.accept="application/json";restoreInput.style.display="none";document.body.appendChild(restoreInput);
restoreInput.onchange=e=>{const f=e.target.files[0];if(!f)return;const r=new FileReader();r.onload=async()=>{try{let d=JSON.parse(r.result);if(!d.items)throw 0;
  if(d.app&&d.app!=="PartsBin"){toast("That file isn't a Parts Bin backup");return;}
  /* V5: bring an older backup up to this version's data format first (same steps as an app update). */
  const fromSchema=Number(d.schema)||1;
  if(typeof PB_SCHEMA!=="undefined"&&fromSchema>PB_SCHEMA){pbAsk("This backup was made by a newer version of Parts Bin (data version "+fromSchema+"). Update Parts Bin first, then restore it.",{ok:"OK",cancel:"Close"});return;}
  /* 31: a damaged file is refused before anything is touched */
  if(!Array.isArray(d.items)||d.items.some(i=>!i||typeof i!=="object")||["projects","orders","compartments","materials","locations"].some(k=>d[k]!==undefined&&d[k]!==null&&!Array.isArray(d[k]))||(d.settings!==undefined&&d.settings!==null&&(typeof d.settings!=="object"||Array.isArray(d.settings))))throw 0;
  /* 27: always asks (the "ask before deleting" switch does not skip it), and says which parts of your data this file does not have: those stay as they are now */
  {const miss=[["projects","projects"],["orders","orders"],["compartments","compartments"],["settings","settings and tasks"]].filter(([k])=>!d[k]).map(x=>x[1]);
   if(!(await pbAsk("Restore "+d.items.length+" items? This replaces your current data."+(miss.length?"\n\nThis file has no "+miss.join(", ")+", so your current "+miss.join(", ")+" stay as they are now (they are not cleared).":""),{ok:"Replace my data",cancel:"Cancel",danger:true})))return;}
  if(typeof pbMigrateData==="function"){try{d=Object.assign({},d,pbMigrateData({items:d.items,projects:d.projects,orders:d.orders,compartments:d.compartments,materials:d.materials,locations:d.locations,settings:d.settings},fromSchema));}catch(err){pbAsk("Couldn't bring this backup up to date, so nothing was changed.\n\n"+(err&&err.message||err),{ok:"OK",cancel:"Close"});return;}}
  const keep={items:state.items,projects:state.projects,orders:state.orders,compartments:state.compartments,materials:state.materials,locations:state.locations,settings:state.settings};
  try{
  state.items=d.items;if(d.projects)state.projects=d.projects;if(d.orders)state.orders=d.orders;if(d.compartments)state.compartments=d.compartments;if(d.materials)state.materials=d.materials;if(d.locations)state.locations=d.locations;if(d.settings)state.settings=d.settings;if(typeof pbTaskArchiveWrite==="function"){try{await pbTaskArchiveWrite(Array.isArray(d.taskArchive)?d.taskArchive:[]);}catch(x){console.warn("task history restore",x);}}ensurePartIds();migrate();try{migrateCompartments();}catch(x){}persist();/* re-apply everything that normally only runs at boot, so a restored backup looks right without a restart */try{applyStyle();applyFont();applyTheme();applyDensity();applyListView();applyFitTabs();setGreeting();applyCustomTabs();applyHiddenTabs();if(typeof applyAutofill==="function")applyAutofill();}catch(x){}render();toast("Restored "+d.items.length+" items");
  }catch(x2){Object.assign(state,keep);try{persist();render();}catch(_){}throw x2;}   /* 31: if anything fails half way, everything goes back as it was */
  }catch(x){toast("Invalid backup file, nothing was changed")}};r.readAsText(f);e.target.value="";};


/* V5: after a data update (js/00-schema.js), keep the pre-update data as a file too. */
(function(){
  const m=window.__pbMigrated;if(!m||!window.__TAURI__)return;
  setTimeout(async()=>{
    try{await window.__pbPhotosP;}catch(_){}
    let d={app:"PartsBin",version:8,schema:m.from,savedAt:new Date().toISOString()};
    for(const k in m.originals){try{d[k]=m.originals[k]==null?null:JSON.parse(m.originals[k]);}catch(_){}}
    if(typeof pbPhotoResolve==="function")d=pbPhotoResolve(d);   /* 5.0.1: put the photos in the file, not their references */
    pbBackupToFolder("before-data-update-v"+m.from,d).then(p=>{try{toast("Parts Bin updated your data. A copy of the old data is in "+p);}catch(_){}}).catch(e=>console.warn("pre-update backup file:",e));
  },2500);
})();
