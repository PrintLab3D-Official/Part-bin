/* =====================================================================
   Parts Bin, part matching (shared)
   One file used by BOTH the app (window.pbMatch) and the Claude connector
   (copied into connector/server/shared/ at build time and require()d), so the
   BOM check and "is this part already in the library?" always agree.

   Match order for a BOM line / new part:
     1. Original ID (LCSC-style catalogue number)   method "original_id"
     2. Manufacturer part number (MPN)              method "mpn"
     3. Value + package (4k7 = 4.7kΩ = 4700R, C0603 = 0603)  method "value_package"
     4. Name                                        method "name"
   Value and package are read from the item's own fields, or, for items that
   don't have them (everything made before V5), worked out from the name.
   Works on app items (lcsc) and on the connector's export rows (originalId).
   ===================================================================== */
(function(root){
  "use strict";
  const MULT={p:1e-12,n:1e-9,u:1e-6,"µ":1e-6,"μ":1e-6,m:1e-3,"":1,k:1e3,K:1e3,M:1e6,G:1e9};
  function sig(n){if(!isFinite(n)||n<=0)return String(n);return String(Number(n.toPrecision(3)));}
  const s=v=>(v==null?"":String(v)).trim();

  /* "4k7" "4.7k" "4700Ω" "4.7 kohm" -> "R:4700";  "100nF" "0.1uF" "100n" -> "C:1e-7";  "10uH" -> "L:0.00001" */
  function normValue(v){
    let t=s(v).replace(/\s+/g,"").replace(/,/g,".");
    if(!t)return "";
    let m;
    // RKM notation: 4k7, 4R7, 2n2, 0R, 1M5, 4u7
    if((m=t.match(/^(\d+)([RrKkMGpnuµμ])(\d+)(F|H|Ω|ohms?)?$/i))){
      const L=m[2],u=(m[4]||"").toLowerCase();
      const pre=(L==="R"||L==="r")?"":L;
      const kind=u.startsWith("f")?"C":u.startsWith("h")?"L":("pnuµμ".includes(L)?"C":"R");
      const num=parseFloat(m[1]+"."+m[3])*(MULT[pre]!==undefined?MULT[pre]:MULT[pre.toLowerCase()]||1);
      return kind+":"+sig(num);
    }
    if((m=t.match(/^(\d+(?:\.\d+)?)(p|n|u|µ|μ|m|k|K|M|G)?(Ω|ohms?|R|F|H)?$/i))){
      let pre=m[2]||"",unit=(m[3]||"");
      const ul=unit.toLowerCase();
      let kind="";
      if(ul==="f")kind="C";else if(ul==="h")kind="L";else if(unit==="Ω"||ul.startsWith("ohm")||ul==="r")kind="R";
      else if("pnuµμ".includes(pre)&&pre)kind="C";          // "100n" on its own is a capacitor
      else if(pre==="k"||pre==="K"||pre==="M")kind="R";       // "10k" on its own is a resistor
      if(!kind)return "";
      if(pre==="m"&&kind==="R")pre="m";                        // milliohm
      if(pre==="M"&&kind!=="R")pre="m";                        // "1MF" is never meant; treat M as milli for C/L
      const mult=MULT[pre]!==undefined?MULT[pre]:1;
      return kind+":"+sig(parseFloat(m[1])*mult);
    }
    return "";
  }
  /* First value-looking token in a free-text name ("10k resistor 0603" -> "R:10000"). */
  function valueFromText(txt){
    const toks=s(txt).replace(/[(),;/|]/g," ").split(/\s+/);
    for(const k of toks){const n=normValue(k.replace(/^[±~]/,""));if(n)return n;}
    // "10 kΩ", "100 nF" split by a space
    for(let i=0;i<toks.length-1;i++){const n=normValue(toks[i]+toks[i+1]);if(n&&/^\d/.test(toks[i]))return n;}
    return "";
  }

  const CHIP=["01005","0201","0402","0603","0805","1206","1210","1812","2010","2512","2220"];
  /* "C0603" "R_0603_1608Metric" "0603" -> "0603";  "SOT-23-3" -> "SOT-23";  "SOIC-8" = "SOP-8" -> "SO-8" */
  function normPackage(p){
    let t=s(p).toUpperCase();
    if(!t)return "";
    for(const c of CHIP){if(new RegExp("(^|[^0-9])"+c+"([^0-9]|$)").test(t))return c;}
    t=t.replace(/_?\d+(\.\d+)?X\d+(\.\d+)?(X\d+(\.\d+)?)?MM.*$/,"").replace(/_?[0-9.]+MM.*$/,"");
    let m;
    if((m=t.match(/SOT-?23(?:-(\d))?/)))return (m[1]&&m[1]!=="3")?"SOT-23-"+m[1]:"SOT-23";
    if((m=t.match(/\b(SOIC|SOP|SO)-?(\d+)\b/)))return "SO-"+m[2];
    if((m=t.match(/\b(TSSOP|MSOP|SSOP|QFN|DFN|LQFP|TQFP|QFP|DIP|PDIP|SIP|HTSSOP|VQFN|WQFN|UQFN|LGA|BGA)-?(\d+)\b/)))return m[1].replace(/^PDIP$/,"DIP")+"-"+m[2];
    if((m=t.match(/\b(SOT|SOD|TO|SC)-?(\d+[A-Z]?)(?:-(\d+))?\b/)))return m[1]+"-"+m[2]+(m[3]?"-"+m[3]:"");
    if((m=t.match(/\b(SMA|SMB|SMC|MELF|MINIMELF|SMAF)\b/)))return m[1];
    return t.replace(/[^A-Z0-9]/g,"");
  }
  function packageFromText(txt){
    const t=s(txt).toUpperCase();
    for(const c of CHIP){if(new RegExp("(^|[^0-9.])"+c+"([^0-9]|$)").test(t))return c;}
    const m=t.match(/\b(SOT-?23(-\d)?|SOT-?223|SOT-?89|SOD-?\d+[A-Z]?|SOIC-?\d+|SOP-?\d+|TSSOP-?\d+|MSOP-?\d+|QFN-?\d+|DFN-?\d+|LQFP-?\d+|TQFP-?\d+|DIP-?\d+|TO-?\d+[A-Z]?|SMA|SMB|SMC)\b/);
    return m?normPackage(m[0]):"";
  }
  const normId=v=>s(v).toUpperCase().replace(/\s+/g,"");
  const normMpn=v=>s(v).toUpperCase().replace(/[^A-Z0-9]/g,"");
  const normName=v=>s(v).toLowerCase().replace(/[^a-z0-9µμΩ.]+/g," ").trim();

  /* The comparable keys of an item (app item or export row). */
  function keysOf(it){
    const name=s(it.name);
    return {
      id:normId(it.lcsc!=null&&it.lcsc!==""?it.lcsc:it.originalId),
      ids:[it.lcsc,it.originalId].concat((it.moreIds||[]).map(x=>x&&x.id),(it.originalIds||[]).map(x=>x&&x.id)).map(normId).filter(Boolean),
      mpn:normMpn(it.mpn),
      value:normValue(it.value)||valueFromText(it.value)||valueFromText(name),
      pkg:normPackage(it.package)||packageFromText(name),
      name:normName(name)
    };
  }
  /* Same for a BOM line / request: {lcsc|originalId, mpn, value, package, name|comment} */
  function keysOfLine(l){
    const name=s(l.name||l.comment||l.description);
    return {
      id:normId(l.lcsc||l.originalId||l.lcscPart||""),
      mpn:normMpn(l.mpn),
      value:normValue(l.value)||valueFromText(l.value)||valueFromText(name),
      pkg:normPackage(l.package||l.footprint)||packageFromText(name),
      name:normName(name||l.value)
    };
  }
  const qtyOf=it=>Number(it.qty)||0;
  const byQty=a=>a.slice().sort((x,y)=>qtyOf(y)-qtyOf(x));

  /* Find a line in the library. Returns {item, method, others} or {item:null, method:"none"}. */
  function findMatch(line,items){
    const k=keysOfLine(line);const list=(items||[]).map(it=>({it,k:keysOf(it)}));
    const pick=(arr,method)=>{const s=byQty(arr.map(x=>x.it));return {item:s[0],method,others:s.slice(1)};};
    let hit;
    if(k.id){hit=list.filter(x=>x.k.ids.includes(k.id));if(hit.length)return pick(hit,"original_id");}
    if(k.mpn&&k.mpn.length>=3){hit=list.filter(x=>x.k.mpn&&x.k.mpn===k.mpn);if(hit.length)return pick(hit,"mpn");}
    if(k.value&&k.pkg){hit=list.filter(x=>x.k.value===k.value&&x.k.pkg===k.pkg);if(hit.length)return pick(hit,"value_package");}
    if(k.name){hit=list.filter(x=>x.k.name&&x.k.name===k.name);if(hit.length)return pick(hit,"name");}
    return {item:null,method:"none",others:[]};
  }

  /* BOM rows -> have / short / missing per line. qty per line is what the board needs. */
  function checkBom(rows,items,opts){
    const mult=Math.max(1,Number(opts&&opts.boards)||1);
    /* Blank rows (a spreadsheet's footer/total line) are not parts: leave them out. */
    const real=(rows||[]).map((r,i)=>({r,i})).filter(({r})=>r&&[r.lcsc,r.originalId,r.mpn,r.value,r.name,r.comment,r.description].some(v=>s(v)));
    return real.map(({r,i})=>{
      const need=Math.max(0,Math.round((Number(r.qty)||1)*mult));
      const m=findMatch(r,items);
      const out={line:i+1,designator:s(r.designator),name:s(r.name||r.comment||r.value),value:s(r.value),package:s(r.package||r.footprint),mpn:s(r.mpn),originalId:s(r.lcsc||r.originalId),need,method:m.method};
      if(!m.item){out.status="missing";out.have=0;out.shortBy=need;return out;}
      const have=qtyOf(m.item);
      out.partId=m.item.partId||"";out.matchedName=s(m.item.name);out.have=have;
      if(m.others.length)out.alsoMatches=m.others.map(o=>o.partId||o.name);
      if(m.method==="name")out.note="Matched by name only (no Original ID, part number or value + package match): check it is the right package.";
      if(have>=need){out.status="have";out.shortBy=0;}else{out.status="short";out.shortBy=need-have;}
      return out;
    });
  }

  const api={normValue,normPackage,valueFromText,packageFromText,keysOf,keysOfLine,findMatch,checkBom,version:1};
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
  else root.pbMatch=api;
})(typeof window!=="undefined"?window:globalThis);
