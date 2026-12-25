/* =====================================================================
   Parts Bin, data schema version + step-by-step migrations (V5)
   ---------------------------------------------------------------------
   Loaded right after 00-boot.js and BEFORE 01-core.js, so it runs before
   any data is read into `state`.

   • The stored data carries a version in localStorage "pb_schema".
     Missing = 1 (V4 and older). This build understands PB_SCHEMA.
   • On the first launch of a newer build, the steps in PB_MIGRATIONS run in
     order (1→2, 2→3, …) on an in-memory copy of all seven pb_* keys.
   • Only if EVERY step succeeds is anything written, and "pb_schema" is
     written last. If a step throws, or a write fails, the original values
     are put back from memory and the app does NOT start: a plain screen
     explains, the data stays exactly as it was, and nothing can be saved
     over it (persist() checks window.__pbHalt). Never half-migrated.
   • The same pbMigrateData() is used when a backup file is restored, so an
     old backup is brought up to date the same way.
   Deliberately dependency-free, like 00-boot.js.
   ===================================================================== */
var PB_SCHEMA=3;
var PB_DATA_KEYS={items:"pb_items",projects:"pb_projects",orders:"pb_orders",compartments:"pb_compartments",materials:"pb_materials",locations:"pb_locations",settings:"pb_settings"};

/* Each step gets a deep copy of the data ({items, projects, …, settings}) and
   returns it changed. Steps must be additive: never delete user data. */
var PB_MIGRATIONS=[
  { to:2, name:"V5: task/calendar containers, ask V4 users about update checks",
    run:function(d){
      if(!d.settings||typeof d.settings!=="object"||Array.isArray(d.settings))d.settings={currency:"$",defLow:0};
      ["items","projects","orders","compartments","locations"].forEach(function(k){ if(!Array.isArray(d[k]))d[k]=d[k]==null?[]:d[k]; });
      if(d.settings.tasks!=null&&!Array.isArray(d.settings.tasks))throw new Error("settings.tasks is not a list");
      if(d.settings.calEvents!=null&&!Array.isArray(d.settings.calEvents))throw new Error("settings.calEvents is not a list");
      if(!Array.isArray(d.settings.tasks))d.settings.tasks=[];
      if(!Array.isArray(d.settings.calEvents))d.settings.calEvents=[];
      /* Someone who used an older version gets asked once whether to check for updates. */
      if(d.settings.updCheck===undefined&&(d.settings.onboarded||d.settings.seenVersion||d.items.length))d.settings.updAskPending=true;
      return d;
    }
  },
  { to:3, name:"V5.1: drawer sections, a cell can hold several parts, one per section",
    /* Additive: cell.itemId stays (it mirrors the first part); cell.parts is new.
       Cabinets get 2 sections, everything else 1. No item or quantity is touched. */
    run:function(d){
      if(!Array.isArray(d.compartments))return d;
      d.compartments.forEach(function(c){
        if(!c||typeof c!=="object")return;
        if(!(c.sections>=1))c.sections=((c.kind||"cabinet")==="cabinet")?2:1;
        if(!Array.isArray(c.cells))return;
        c.cells.forEach(function(cell){
          if(!cell||typeof cell!=="object")return;
          if(!Array.isArray(cell.parts))cell.parts=cell.itemId?[{itemId:cell.itemId,section:1}]:[];
        });
      });
      return d;
    }
  }
];

/* Bring a data object from schema `from` up to PB_SCHEMA. Throws on any failure.
   Returns a NEW object; the input is never modified. */
function pbMigrateData(data,from){
  from=Number(from)||1;
  if(from>PB_SCHEMA)throw new Error("This data was saved by a newer Parts Bin (data version "+from+"). Update Parts Bin to open it.");
  var d=JSON.parse(JSON.stringify(data||{}));
  for(var i=0;i<PB_MIGRATIONS.length;i++){
    var m=PB_MIGRATIONS[i];
    if(m.to<=from)continue;
    /* Test hook for the migration-failure test: localStorage pb_test_fail_migration = "<step>" */
    var ff=null;try{ff=localStorage.getItem("pb_test_fail_migration");}catch(_){}
    if(ff===String(m.to))throw new Error("Test: forced failure in step "+m.to);
    d=m.run(d)||d;
  }
  return d;
}

(function(){
  var stored=null;try{stored=localStorage.getItem("pb_schema");}catch(_){return;}
  var from=stored==null?1:(parseInt(stored,10)||1);
  window.__pbSchemaFrom=from;
  if(from===PB_SCHEMA)return;

  /* Fresh install: nothing stored at all, nothing to migrate. */
  var anyData=false;for(var k in PB_DATA_KEYS){try{if(localStorage.getItem(PB_DATA_KEYS[k])!=null)anyData=true;}catch(_){}}
  if(!anyData){try{localStorage.setItem("pb_schema",String(PB_SCHEMA));}catch(_){}window.__pbSchemaFrom=PB_SCHEMA;return;}

  /* 1. Read the originals (raw strings, so they go back byte-for-byte). */
  var raw={},data={};
  for(var key in PB_DATA_KEYS){
    raw[key]=localStorage.getItem(PB_DATA_KEYS[key]);
    try{data[key]=raw[key]==null?null:JSON.parse(raw[key]);}catch(e){data[key]=null;}
  }
  function putBack(){
    for(var key in PB_DATA_KEYS){
      try{ if(raw[key]==null)localStorage.removeItem(PB_DATA_KEYS[key]); else localStorage.setItem(PB_DATA_KEYS[key],raw[key]); }catch(_){}
    }
    try{ if(stored==null)localStorage.removeItem("pb_schema"); else localStorage.setItem("pb_schema",stored); }catch(_){}
  }
  try{
    if(from>PB_SCHEMA)throw new Error("Your data was saved by a newer version of Parts Bin (data version "+from+", this app understands "+PB_SCHEMA+"). Install the newer Parts Bin again, nothing has been changed.");
    /* 2. Migrate in memory. */
    var out=pbMigrateData(data,from);
    /* 3. Write every key, then the version. */
    for(var key2 in PB_DATA_KEYS){ if(out[key2]!==undefined&&out[key2]!==null)localStorage.setItem(PB_DATA_KEYS[key2],JSON.stringify(out[key2])); }
    localStorage.setItem("pb_schema",String(PB_SCHEMA));
    window.__pbMigrated={from:from,to:PB_SCHEMA,originals:raw};
  }catch(err){
    /* 4. Put everything back exactly as it was and stop. */
    putBack();
    window.__pbHalt={error:String(err&&err.message||err),from:from,to:PB_SCHEMA,originals:raw};
    window.addEventListener("DOMContentLoaded",pbShowHalt);
  }
})();

/* The "could not update your data" screen. Data is back as it was; offer a backup file. */
function pbShowHalt(){
  var h=window.__pbHalt;if(!h)return;
  window.__pbRendered=true; /* the boot guard should not paint its own screen over this */
  var inv=null;try{inv=window.__TAURI__&&window.__TAURI__.core&&window.__TAURI__.core.invoke;}catch(_){}
  var box=document.createElement("div");
  box.innerHTML='<div id="pbHalt" style="position:fixed;inset:0;z-index:2147483647;background:#0d1117;color:#e6edf3;font:15px/1.5 -apple-system,Segoe UI,Roboto,Arial,sans-serif;display:flex;align-items:center;justify-content:center;padding:24px">'+
    '<div style="max-width:580px;width:100%;background:#161b22;border:1px solid #2a3140;border-radius:16px;padding:26px 28px">'+
    '<div style="font-size:22px;font-weight:800;margin-bottom:6px">Parts Bin couldn\'t update your data</div>'+
    '<div style="color:#8b97a7;margin-bottom:12px">Nothing was lost. Your data has been put back exactly as it was before this version tried to update it, and Parts Bin has stopped so nothing can be saved over it.</div>'+
    '<pre id="pbHaltErr" style="white-space:pre-wrap;word-break:break-word;background:#0d1117;border:1px solid #2a3140;border-radius:10px;padding:12px;font:12.5px/1.5 Consolas,monospace;color:#f0a0a0;margin:0 0 12px"></pre>'+
    '<div id="pbHaltPath" style="color:#8b97a7;margin-bottom:14px;word-break:break-all"></div>'+
    '<div style="display:flex;gap:10px;flex-wrap:wrap">'+
    '<button id="pbHaltReload" style="background:#3b82f6;color:#fff;border:0;border-radius:10px;padding:10px 18px;font:inherit;font-weight:700;cursor:pointer">Try again</button>'+
    '<button id="pbHaltCopy" style="background:#1c2230;color:#e6edf3;border:1px solid #2a3140;border-radius:10px;padding:10px 18px;font:inherit;font-weight:700;cursor:pointer">Copy details</button>'+
    '</div></div></div>';
  document.body.appendChild(box.firstChild);
  var txt="Data version "+h.from+" → "+h.to+"\n"+h.error;
  document.getElementById("pbHaltErr").textContent=txt;
  document.getElementById("pbHaltReload").onclick=function(){location.reload();};
  document.getElementById("pbHaltCopy").onclick=function(){try{navigator.clipboard.writeText(txt);}catch(_){}};
  /* Also keep a backup file of the untouched data, so it is safe outside the app too. */
  if(inv){
    var d={app:"PartsBin",version:8,schema:h.from};
    for(var k in h.originals){try{d[k]=h.originals[k]==null?null:JSON.parse(h.originals[k]);}catch(_){}}
    inv("write_backup",{json:JSON.stringify(d,null,2),label:"before-failed-update-v"+h.from,stamp:(typeof pbStampLocal==="function"?pbStampLocal():undefined)}).then(function(p){
      document.getElementById("pbHaltPath").textContent="A backup of your data was also saved to: "+p;
    }).catch(function(){});
    try{inv("app_ready");}catch(_){}
  }
}
