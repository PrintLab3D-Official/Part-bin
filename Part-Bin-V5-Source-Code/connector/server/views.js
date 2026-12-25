/* =====================================================================
   Parts Bin connector — visuals shown inside the Claude chat (MCP Apps)
   ---------------------------------------------------------------------
   One self-contained HTML page (ui://parts-bin/view). The official MCP Apps
   client (@modelcontextprotocol/ext-apps, app-with-deps bundle) is INLINED
   into the page at startup, so the visual never loads anything from the
   internet. It draws whichever view the tool result asks for:
     overview     stock health, parts by type, busiest compartments, low stock
     parts        part cards (quantity, stock colour, where, IDs)
     bom          BOM check table (have / short / missing, match method)
     compartment  a map of one compartment with the asked-for part lit up
   Colours, corners and fonts are Parts Bin's own (Clean Light / Clean Dark), picked
   by the chat's light or dark theme.
   No photos: Parts Bin never shares photos with Claude.
   ===================================================================== */
/* Part of the self-updating core (see core.js): no package imports here. The raw
   client bundle source is handed in by the loader (deps.appsClientSource). */

/* The client bundle ends with `export{… OO as App, x9 as applyDocumentTheme, …}`.
   Turn that export list into plain constants so the code can live inside one inline module. */
function inlineClient(raw) {
  if (!raw) throw new Error("MCP Apps client bundle not provided");
  let src = String(raw);
  const at = src.lastIndexOf("export{");
  if (at < 0) throw new Error("MCP Apps client bundle: export list not found");
  const list = src.slice(at + 7, src.indexOf("}", at));
  const want = ["App", "applyDocumentTheme", "applyHostStyleVariables", "applyHostFonts"];
  const map = {};
  for (const part of list.split(",")) { const m = part.trim().match(/^(\S+)\s+as\s+(\S+)$/); if (m && want.includes(m[2])) map[m[2]] = m[1]; }
  for (const w of want) if (!map[w]) throw new Error("MCP Apps client bundle: " + w + " not exported");
  src = src.slice(0, at) + want.map(w => `const PB_${w}=${map[w]};`).join("") + src.slice(src.indexOf("}", at) + 1);
  return src.replace(/<\/script/gi, "<\\/script");
}

export const CSS = `
:root{color-scheme:light dark;
  --bg:light-dark(#ffffff,#1a1e25);--bg2:light-dark(#f5f6f8,#21262e);--bg3:light-dark(#eceef2,#272d36);--line:light-dark(#d5dae1,#353c48);
  --txt:light-dark(#161b22,#e6e9ee);--mut:light-dark(#566070,#a2abb8);--accent:#3b82f6;
  --ok:#22c55e;--low:#facc15;--out:#ef4444;--on-ok:#052e16;--on-low:#1a1400;--on-out:#1a0000;--mono:"IBM Plex Mono",Consolas,ui-monospace,monospace}
*{box-sizing:border-box}
html,body{background:transparent}
body{margin:0;font-family:"IBM Plex Sans","Segoe UI",system-ui,sans-serif;font-size:13px;line-height:1.4;color:var(--txt)}
#root{background:var(--bg);border:1px solid var(--line);border-radius:12px;overflow:hidden}
.hd{display:flex;align-items:center;gap:10px;padding:12px 16px;border-bottom:1px solid var(--line);background:var(--bg2)}
.mark{width:26px;height:26px;border-radius:6px;background:var(--accent);display:grid;grid-template-columns:repeat(2,7px);grid-auto-rows:7px;gap:2px;place-content:center;flex:none}
.mark i{background:#fff;border-radius:1px}
h1{font-family:"Bricolage Grotesque",Bahnschrift,"Segoe UI",sans-serif;font-size:15px;font-weight:600;margin:0;line-height:1.2}
.sub{color:var(--mut);font-size:11.5px}
.body{padding:14px 16px;display:flex;flex-direction:column;gap:12px}
.tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(100px,1fr));border:1px solid var(--line);border-radius:8px;overflow:hidden;gap:1px;background:var(--line)}
.tile{background:var(--bg);padding:9px 12px}
.tile span{display:flex;align-items:center;gap:6px;font-size:11.5px;color:var(--mut)}
.tile b{display:block;font-size:21px;font-weight:600;font-variant-numeric:tabular-nums;line-height:1.25;margin-top:2px}
.dot{display:inline-block;width:8px;height:8px;border-radius:2px;flex:none}
.in,.have{--c:var(--ok);--on:var(--on-ok)}.low,.short{--c:var(--low);--on:var(--on-low)}.out,.missing{--c:var(--out);--on:var(--on-out)}
.dot.in,.dot.low,.dot.out,.health i{background:var(--c)}
.cols{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px}
.sec{border:1px solid var(--line);border-radius:8px;padding:10px 12px;min-width:0}
.sec h2{font-size:12px;font-weight:600;margin:0 0 6px}
.bar{display:grid;grid-template-columns:minmax(80px,38%) 1fr 32px;align-items:center;gap:8px;padding:3px 0;font-size:12px}
.lab{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}
.trk{display:block;height:6px;border-radius:2px;background:var(--bg3);overflow:hidden}
.fil{display:block;height:100%;background:var(--accent)}
.num{text-align:right;color:var(--mut);font-variant-numeric:tabular-nums}
.health{display:flex;height:8px;gap:2px;border-radius:2px;overflow:hidden}
.health i{display:block;height:100%}
.legend{display:flex;gap:14px;flex-wrap:wrap;font-size:12px;color:var(--mut);margin-top:6px}
.legend span{display:flex;align-items:center;gap:6px}
.row{display:flex;align-items:center;gap:8px;padding:5px 0;border-top:1px solid var(--line);font-size:12px}
.row:first-of-type{border-top:0}
.row .lab{flex:1}
.id{font-family:var(--mono);font-size:11px;color:var(--mut);flex:none}
.st{display:inline-block;font-weight:600;padding:1px 7px;border-radius:4px;font-size:11px;white-space:nowrap;background:var(--c);color:var(--on)}
.cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:8px}
.card{display:flex;flex-direction:column;gap:6px;background:var(--bg2);border:1px solid var(--line);border-radius:8px;padding:10px 12px;min-width:0}
.card.low,.card.out{border-color:var(--c)}
.top{display:flex;justify-content:space-between;align-items:center;gap:8px;min-height:18px}
.nm{font-weight:600;line-height:1.3;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere}
.qty{display:flex;align-items:baseline;gap:6px;margin-top:auto}
.qty b{font-size:22px;font-weight:600;font-variant-numeric:tabular-nums;line-height:1.1}
.qty span,.where{font-size:11.5px;color:var(--mut)}
.where{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.spool{font-size:11.5px;color:var(--mut)}
.spool div{display:flex;justify-content:space-between;gap:8px;font-variant-numeric:tabular-nums}
.spool.on div{color:var(--txt)}
.spool .trk{height:4px;margin-top:2px}
.chips{display:flex;flex-wrap:wrap;gap:4px}
.chip{font-size:11px;padding:0 6px;border-radius:4px;border:1px solid var(--line);color:var(--mut);max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.scroll{overflow-x:auto;border:1px solid var(--line);border-radius:8px}
table{width:100%;border-collapse:collapse;font-size:12px}
th{text-align:left;font-weight:600;font-size:11.5px;color:var(--mut);padding:7px 10px;background:var(--bg2);border-bottom:1px solid var(--line);white-space:nowrap}
td{padding:7px 10px;border-bottom:1px solid var(--line);vertical-align:top}
tr:last-child td{border-bottom:0}
td.n,th.n{text-align:right;font-variant-numeric:tabular-nums}
.muted{color:var(--mut)}
.grid{display:grid;gap:4px}
.cell{min-height:52px;border-radius:4px;background:var(--bg2);border:1px solid var(--line);padding:4px 7px;font-size:11px;overflow:hidden;min-width:0}
.cell .cl{display:flex;justify-content:space-between;align-items:center;color:var(--mut);font-size:10px}
.cell .cp{font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cell.hit{border:2px solid var(--accent);padding:3px 6px;background:color-mix(in srgb,var(--accent) 18%,var(--bg))}
.cell.empty{background:transparent;border-style:dashed}
.note{font-size:12px;color:var(--mut)}
`;

export const VIEW = `
const $=s=>document.querySelector(s);
const esc=s=>String(s==null?"":s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const root=$("#root");
function bars(rows){const max=Math.max(1,...rows.map(r=>r[1]));return rows.map(([l,v])=>'<div class="bar"><span class="lab" title="'+esc(l)+'">'+esc(l)+'</span><span class="trk"><span class="fil" style="width:'+Math.max(2,Math.round(v/max*100))+'%"></span></span><span class="num">'+esc(v)+'</span></div>').join("");}
function head(title,sub){return '<div class="hd"><span class="mark" aria-hidden="true"><i></i><i></i><i></i><i></i></span><div><h1>'+esc(title)+'</h1><div class="sub">'+esc(sub)+'</div></div></div>';}
function tile(label,v,kind){return '<div class="tile"><span>'+(kind?'<i class="dot '+kind+'"></i>':'')+esc(label)+'</span><b>'+esc(v)+'</b></div>';}
function where(p){return p.compartment?(p.compartment.where?esc(p.compartment.where):esc(p.compartment.name)+(p.compartment.cell?" · "+esc(p.compartment.cell):"")):(p.location?esc(p.location):'Not placed');}
function spools(p){const s=p.filament&&p.filament.spools;return s?s.map(x=>'<div class="spool'+(x.inUse?" on":"")+'"><div><span>Spool '+esc(x.spool)+(x.inUse?", in use":"")+'</span><span>'+esc(x.grams)+' g</span></div><span class="trk"><span class="fil" style="width:'+Math.max(0,Math.min(100,x.grams/10))+'%"></span></span></div>').join(""):"";}
const word=s=>s==="out"?"Out":s==="low"?"Low":"In stock";
function overview(d){
  const h=d.health,tot=Math.max(1,h.in+h.low+h.out);
  return head("Parts Bin inventory",d.exportedAt?"Updated "+new Date(d.exportedAt).toLocaleString():"")+'<div class="body">'+
  '<div class="tiles">'+tile("Parts",d.parts)+tile("Units in stock",d.units)+tile("Low",h.low,"low")+tile("Out",h.out,"out")+(d.value!=null?tile("Stock value",d.value):'')+'</div>'+
  '<div><div class="health">'+["in","low","out"].filter(k=>h[k]).map(k=>'<i class="'+k+'" style="width:'+(h[k]/tot*100)+'%"></i>').join("")+'</div><div class="legend"><span><i class="dot in"></i>'+h.in+' in stock</span><span><i class="dot low"></i>'+h.low+' low</span><span><i class="dot out"></i>'+h.out+' out</span></div></div>'+
  '<div class="cols"><div class="sec"><h2>Needs restocking</h2>'+(d.lowList.length?d.lowList.map(x=>'<div class="row"><span class="id">'+esc(x.partId)+'</span><span class="lab" title="'+esc(x.name)+'">'+esc(x.name)+'</span><span class="num">'+esc(x.qty)+' / '+esc(x.low)+'</span><span class="st '+(Number(x.qty)>0?"low":"out")+'">'+(Number(x.qty)>0?"Low":"Out")+'</span></div>').join(""):'<div class="muted">Nothing is low.</div>')+'</div>'+
  '<div class="sec"><h2>Parts by type</h2>'+bars(d.byType.map(x=>[x.label,x.count]))+'<h2 style="margin-top:12px">Busiest compartments</h2>'+(d.byCompartment.length?bars(d.byCompartment.map(x=>[x.name,x.count])):'<div class="muted">No compartments yet.</div>')+'</div></div></div>';
}
function parts(d){
  return head(d.title||"Parts",d.shown+" of "+d.found+" shown")+'<div class="body"><div class="cards">'+d.parts.map(p=>{
    const chips=[p.value,p.package,p.mfr,p.mpn].filter(Boolean).concat((p.originalIds||[]).map(x=>x.id+(x.company?" · "+x.company:"")));
    return '<div class="card '+esc(p.stock)+'"><div class="top"><span class="id">'+esc(p.partId)+'</span><span class="st '+esc(p.stock)+'"'+(p.stock==="low"?' title="Alert at '+esc(p.low)+'"':'')+'>'+word(p.stock)+'</span></div>'+
    '<div class="nm" title="'+esc(p.name)+'">'+esc(p.name)+'</div>'+(chips.length?'<div class="chips">'+chips.map(x=>'<span class="chip">'+esc(x)+'</span>').join("")+'</div>':'')+
    '<div class="qty"><b>'+esc(p.qty)+'</b><span>in stock</span></div><div class="where" title="'+where(p)+'">'+where(p)+'</div>'+spools(p)+'</div>';}).join("")+'</div></div>';
}
function bom(d){
  const s=d.summary;
  return head("BOM check"+(d.boards>1?", "+d.boards+" boards":""),s.lines+" lines matched against Parts Bin")+'<div class="body">'+
  '<div class="tiles">'+tile("Have",s.have,"in")+tile("Short",s.short,"low")+tile("Missing",s.missing,"out")+'</div>'+
  '<div class="scroll"><table><thead><tr><th>Line</th><th>Part</th><th class="n">Need</th><th class="n">Have</th><th>Status</th><th>Matched by</th><th>Where</th></tr></thead><tbody>'+
  d.lines.map(l=>'<tr><td>'+esc(l.designator||l.line)+'</td><td>'+esc(l.name||l.value||l.mpn||"")+(l.matchedName&&l.matchedName!==l.name?'<div class="muted">'+esc(l.partId)+" "+esc(l.matchedName)+'</div>':"")+'</td><td class="n">'+l.need+'</td><td class="n">'+l.have+'</td><td><span class="st '+l.status+'">'+(l.status==="short"?"Short "+l.shortBy:l.status==="have"?"Have":"Missing")+'</span></td><td class="muted">'+esc(({original_id:"Original ID",mpn:"part number",value_package:"value + package",name:"name only",none:"no match"})[l.method]||l.method)+'</td><td>'+(l.where?esc(l.where):"")+'</td></tr>').join("")+'</tbody></table></div></div>';
}
function comp(d){
  const c=d.compartment,cells=[];
  /* V5.1: a cell can hold several parts, one per section (x.parts); older exports only have x.partId. */
  const secs=c.sections||1;
  for(let i=1;i<=c.rows*c.cols;i++){const x=c.cells.find(k=>k.index===i)||{index:i,label:"#"+i,partId:null};
    const ps=(x.parts&&x.parts.length?x.parts:(x.partId?[{partId:x.partId,section:1}]:[])).filter(q=>d.parts[q.partId]);
    const hit=ps.some(q=>d.highlight.includes(q.partId));
    cells.push('<div class="cell'+(hit?" hit":"")+(ps.length?"":" empty")+'"><div class="cl"><span>'+esc(x.label)+(ps.length>1?' · '+ps.length+' parts':'')+'</span>'+(ps.length?'<i class="dot '+(ps.some(q=>d.parts[q.partId].stock==="out")?"out":ps.some(q=>d.parts[q.partId].stock==="low")?"low":"in")+'"></i>':'')+'</div>'+ps.map(q=>{const p=d.parts[q.partId];return '<div class="cp" title="'+esc(p.name)+'">'+(secs>1?'<span class="muted">S'+q.section+'</span> ':'')+esc(p.name)+'</div><div class="muted">'+esc(p.partId)+' · '+esc(p.qty)+'</div>';}).join("")+'</div>');}
  const loose=d.loose.map(p=>'<span class="chip">'+esc(p.partId)+' '+esc(p.name)+' · '+esc(p.qty)+'</span>').join("");
  return head(c.name,(c.kind||"compartment")+", "+c.rows+"×"+c.cols+(secs>1?", "+secs+" sections each":"")+(d.highlight.length?", showing "+d.highlight.join(", "):""))+'<div class="body">'+
    (c.mode==="simple"?'<div class="muted">Parts are kept loose in this one (no positions).</div>':'<div class="scroll" style="border:0"><div class="grid" style="grid-template-columns:repeat('+c.cols+',minmax(84px,1fr))">'+cells.join("")+'</div></div>')+
    (loose?'<div><div class="note">Anywhere in it:</div><div class="chips">'+loose+'</div></div>':'')+'</div>';
}
function show(r){
  const d=r&&r.structuredContent;
  if(!d||!d.view){root.innerHTML='<div class="body muted">'+esc(r&&r.content&&r.content[0]&&r.content[0].text||"Nothing to show.")+'</div>';return;}
  root.innerHTML=d.view==="overview"?overview(d):d.view==="parts"?parts(d):d.view==="bom"?bom(d):d.view==="compartment"?comp(d):"";
}
const app=new PB_App({name:"Parts Bin",version:"5.0.0"});
function ctx(c){if(!c)return;try{if(c.theme)PB_applyDocumentTheme(c.theme);}catch(e){}}
app.ontoolresult=show;
app.onhostcontextchanged=ctx;
await app.connect();
ctx(app.getHostContext());
`;

export function buildViewHtml(appsClientSource) {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><title>Parts Bin</title><style>${CSS}</style></head><body><div id="root"><div class="muted">Loading…</div></div><script type="module">${inlineClient(appsClientSource)}\n${VIEW}</script></body></html>`;
}
