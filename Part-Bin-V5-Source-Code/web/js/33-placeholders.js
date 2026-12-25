/* =====================================================================
   Parts Bin, placeholder drawings (V5, redrawn Oct 2026)
   ---------------------------------------------------------------------
   For a part with no photo, the item editor offers simple flat drawings of
   common parts. Hand-built SVG, one rule set: every outline, lead and pin is
   a 2px ink line; bodies are flat fills; each drawing sits on its own light
   tile so it reads in every style. No gradients, no glow, no generated art.
   Picking one stores it like any other photo (an SVG data URL), so backups,
   cards, labels, TV and the lists all just work. Parts that already saved an
   older drawing keep it; only new picks use these.
   Smart picks: the resistor's colour bands and the SMD code come from the
   part's Value (or its name), the spool takes the filament colour, an LED
   takes its colour from the name.
   ===================================================================== */
const PHC={ink:"#2b313b",tile:"#eef1f4",black:"#262a31",grey:"#4a505a",metal:"#c3c9d1",gold:"#c9a227",copper:"#b8743a",
  green:"#2f7a4f",beige:"#d9c49a",ceramic:"#c9a77a",capblue:"#2f5f9e",stripe:"#c8d3e3",red:"#d9483b",filament:"#e07a2e"};
const PH_BAND=["#1b1b1b","#7a4a24","#c62828","#ef7d1a","#f2c230","#2e8b3e","#1f5fbf","#7b3fa0","#8a8a8a","#f4f4f4"];
const PH_S=`stroke="${PHC.ink}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"`;
const phL=(x1,y1,x2,y2)=>`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" ${PH_S}/>`;
const phT=(x,y,t,size=11,fill="#f4f4f4")=>`<text x="${x}" y="${y}" font-family="IBM Plex Mono,Consolas,monospace" font-size="${size}" font-weight="600" fill="${fill}" text-anchor="middle" dominant-baseline="central">${t}</text>`;

/* "4.7k", "10kΩ", "220R", "1M", "4k7" -> ohms (or null) */
function phOhms(s){
  s=String(s||"").replace(/,/g,".").replace(/Ω|ohms?/gi,"").replace(/(\d)\s*r\b/gi,"$1");
  let m=s.match(/(\d+)([rkm])(\d+)/i);if(m){const mul={r:1,k:1e3,m:1e6}[m[2].toLowerCase()];return Number(m[1]+"."+m[3])*mul;}
  m=s.match(/(\d+(?:\.\d+)?)\s*([km])?(?![a-z\d.])/i);if(!m)return null;
  const v=Number(m[1])*({k:1e3,m:1e6}[(m[2]||"").toLowerCase()]||1);return v>0&&v<1e10?v:null;
}
/* 4-band code: 2 digits + multiplier + gold (5%). */
function phBands(ohms){
  let e=Math.floor(Math.log10(ohms))-1,sig=Math.round(ohms/Math.pow(10,e));if(sig>=100){sig=Math.round(sig/10);e++;}
  return [PH_BAND[Math.floor(sig/10)],PH_BAND[sig%10],e<0?PHC.gold:PH_BAND[Math.min(e,9)],PHC.gold];
}
/* SMD 3-digit code: 10k -> 103, 220 -> 221, 4.7 -> 4R7 */
function phSmdCode(ohms){if(ohms<10)return String(+ohms.toFixed(1)).replace(".","R");const e=Math.floor(Math.log10(ohms))-1;return String(Math.round(ohms/Math.pow(10,e))).padStart(2,"0")+e;}

const PH_DRAW={
  res(o){const c=phBands(o.ohms||10000);
    return phL(10,60,44,60)+phL(116,60,150,60)+`<clipPath id="phrc"><rect x="44" y="44" width="72" height="32" rx="14"/></clipPath>`+
      `<rect x="44" y="44" width="72" height="32" rx="14" fill="${PHC.beige}"/><g clip-path="url(#phrc)"><rect x="56" y="44" width="7" height="32" fill="${c[0]}"/><rect x="68" y="44" width="7" height="32" fill="${c[1]}"/><rect x="80" y="44" width="7" height="32" fill="${c[2]}"/><rect x="99" y="44" width="7" height="32" fill="${c[3]}"/></g>`+
      `<rect x="44" y="44" width="72" height="32" rx="14" fill="none" ${PH_S}/>`;},
  smdres(o){return `<rect x="34" y="40" width="14" height="40" rx="2" fill="${PHC.metal}" ${PH_S}/><rect x="112" y="40" width="14" height="40" rx="2" fill="${PHC.metal}" ${PH_S}/><rect x="46" y="40" width="68" height="40" rx="2" fill="${PHC.black}" ${PH_S}/>`+phT(80,60,phSmdCode(o.ohms||10000),15);},
  smdcap(){return `<rect x="34" y="40" width="14" height="40" rx="2" fill="${PHC.metal}" ${PH_S}/><rect x="112" y="40" width="14" height="40" rx="2" fill="${PHC.metal}" ${PH_S}/><rect x="46" y="40" width="68" height="40" rx="2" fill="${PHC.ceramic}" ${PH_S}/>`;},
  ecap(){return phL(68,92,68,112)+phL(92,92,92,104)+`<rect x="54" y="18" width="52" height="74" rx="6" fill="${PHC.capblue}" ${PH_S}/><rect x="88" y="19" width="12" height="72" fill="${PHC.stripe}"/>`+phL(91,34,97,34)+phL(91,52,97,52)+phL(91,70,97,70)+`<rect x="54" y="18" width="52" height="74" rx="6" fill="none" ${PH_S}/>`+phL(54,28,106,28);},
  smdind(){return `<rect x="38" y="48" width="12" height="24" rx="2" fill="${PHC.metal}" ${PH_S}/><rect x="110" y="48" width="12" height="24" rx="2" fill="${PHC.metal}" ${PH_S}/><rect x="48" y="28" width="64" height="64" rx="4" fill="${PHC.grey}" ${PH_S}/>`+phT(80,60,"100",15);},
  coil(){let w="";for(let x=58;x<=102;x+=6)w+=phL(x,46,x,74);return phL(64,86,64,108)+phL(96,86,96,108)+`<rect x="54" y="44" width="52" height="32" fill="${PHC.copper}" ${PH_S}/>`+w+`<rect x="44" y="32" width="12" height="56" rx="2" fill="${PHC.grey}" ${PH_S}/><rect x="104" y="32" width="12" height="56" rx="2" fill="${PHC.grey}" ${PH_S}/>`;},
  soic(){let p="";[40,53,66,79].forEach(y=>{p+=phL(36,y,50,y)+phL(110,y,124,y);});return p+`<rect x="50" y="30" width="60" height="58" rx="3" fill="${PHC.black}" ${PH_S}/><circle cx="59" cy="39" r="3.5" fill="${PHC.metal}"/>`;},
  qfp(){let p="";for(let i=0;i<6;i++){const k=58+i*8.8,j=38+i*8.8;p+=phL(k,18,k,28)+phL(k,92,k,102)+phL(36,j,46,j)+phL(114,j,124,j);}return p+`<rect x="46" y="28" width="68" height="64" rx="2" fill="${PHC.black}" ${PH_S}/><circle cx="55" cy="37" r="3" fill="${PHC.metal}"/>`;},
  diode(){return phL(10,60,52,60)+phL(108,60,150,60)+`<clipPath id="phdc"><rect x="52" y="47" width="56" height="26" rx="4"/></clipPath><rect x="52" y="47" width="56" height="26" rx="4" fill="${PHC.black}"/><g clip-path="url(#phdc)"><rect x="92" y="47" width="8" height="26" fill="${PHC.metal}"/></g><rect x="52" y="47" width="56" height="26" rx="4" fill="none" ${PH_S}/>`;},
  led(o){const c=o.color||PHC.red;return phL(70,86,70,112)+phL(90,86,90,104)+`<path d="M60 86 V44 a20 20 0 0 1 40 0 V86 Z" fill="${c}" ${PH_S}/><path d="M56 86 H100 V80 H56 Z" fill="${c}" ${PH_S}/>`;},
  to92(){return phL(66,72,66,108)+phL(80,72,80,108)+phL(94,72,94,108)+`<path d="M58 72 V30 l6-6 h32 l6 6 V72 Z" fill="${PHC.black}" ${PH_S}/>`;},
  sot23(){return phL(80,44,80,30)+phL(68,72,68,86)+phL(92,72,92,86)+`<rect x="56" y="44" width="48" height="28" rx="2" fill="${PHC.black}" ${PH_S}/><circle cx="64" cy="64" r="2.5" fill="${PHC.metal}"/>`;},
  header(){let p="";for(let x=30;x<=130;x+=20)p+=phL(x,28,x,98);return p+`<rect x="20" y="56" width="120" height="16" rx="1" fill="${PHC.black}" ${PH_S}/>`;},
  crystal(){return phL(66,76,66,108)+phL(94,76,94,108)+`<rect x="40" y="36" width="80" height="40" rx="18" fill="${PHC.metal}" ${PH_S}/>`+phT(80,56,"16.000",11,PHC.ink);},
  switch(){return phL(32,38,44,38)+phL(32,82,44,82)+phL(116,38,128,38)+phL(116,82,128,82)+`<rect x="44" y="24" width="72" height="72" rx="3" fill="${PHC.metal}" ${PH_S}/><circle cx="80" cy="60" r="18" fill="${PHC.black}" ${PH_S}/>`+
    [[54,34],[106,34],[54,86],[106,86]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="2.5" fill="${PHC.ink}"/>`).join("");},
  module(){let c="";for(let y=46;y<=94;y+=8)c+=`<circle cx="30" cy="${y}" r="3" fill="${PHC.gold}"/><circle cx="130" cy="${y}" r="3" fill="${PHC.gold}"/>`;
    return `<rect x="30" y="16" width="100" height="88" rx="2" fill="${PHC.green}" ${PH_S}/>`+c+`<path d="M44 24 h12 v8 h12 v-8 h12 v8 h12 v-8 h12" fill="none" stroke="${PHC.gold}" stroke-width="2" stroke-linejoin="round"/><rect x="48" y="44" width="64" height="48" rx="2" fill="${PHC.metal}" ${PH_S}/>`;},
  usbc(){return `<rect x="30" y="40" width="100" height="40" rx="20" fill="${PHC.metal}" ${PH_S}/><rect x="40" y="48" width="80" height="24" rx="12" fill="${PHC.black}" ${PH_S}/><rect x="54" y="57" width="52" height="6" rx="3" fill="${PHC.metal}"/>`;},
  screw(){let t="";for(let x=58;x<=126;x+=8)t+=phL(x,50,x+6,70);return `<rect x="52" y="50" width="80" height="20" fill="${PHC.metal}" ${PH_S}/>`+t+`<rect x="52" y="50" width="80" height="20" fill="none" ${PH_S}/><path d="M52 38 V82 H40 a12 22 0 0 1 0 -44 Z" fill="${PHC.metal}" ${PH_S}/>`;},
  spool(o){const c=o.color||PHC.filament;return `<circle cx="80" cy="60" r="50" fill="${PHC.grey}" ${PH_S}/><circle cx="80" cy="60" r="42" fill="${c}" ${PH_S}/><circle cx="80" cy="60" r="18" fill="${PHC.grey}" ${PH_S}/><circle cx="80" cy="60" r="8" fill="${PHC.tile}" ${PH_S}/><circle cx="80" cy="34" r="3" fill="${PHC.ink}"/><circle cx="80" cy="86" r="3" fill="${PHC.ink}"/>`;},
  pcb(){return `<rect x="22" y="18" width="116" height="84" rx="3" fill="${PHC.green}" ${PH_S}/>`+[[32,28],[128,28],[32,92],[128,92]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="4" fill="${PHC.tile}" ${PH_S}/>`).join("")+
    `<path d="M50 40 H76 L86 50 H112 M50 80 H70 L80 70 H112 M56 60 H104" fill="none" stroke="${PHC.gold}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`+
    [[44,36],[108,46],[44,76],[108,66],[50,56],[102,56]].map(([x,y])=>`<rect x="${x}" y="${y}" width="8" height="8" fill="${PHC.gold}"/>`).join("");}
};
const PH_NAMES=[["res","Resistor"],["smdres","SMD resistor"],["smdcap","SMD capacitor"],["ecap","Electrolytic capacitor"],["smdind","SMD inductor"],["coil","Inductor (coil)"],
  ["soic","IC (SOIC)"],["qfp","IC (QFP)"],["diode","Diode"],["led","LED"],["to92","Transistor (TO-92)"],["sot23","SOT-23"],["header","Pin header"],["crystal","Crystal"],
  ["switch","Button / switch"],["module","Module / board"],["usbc","USB-C connector"],["screw","Screw"],["spool","Filament spool"],["pcb","PCB"]];
/* Same shape as before ({k,label,svg}) so the update pop-up, TV and the picker keep working. */
const PH_LIB=PH_NAMES.map(([k,label])=>({k,label,svg:PH_DRAW[k]({})}));
function phSvg(p,o){const inner=o?PH_DRAW[p.k](o):p.svg;return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 120" width="480" height="360"><rect width="160" height="120" fill="${PHC.tile}"/>${inner}</svg>`;}
function phDataUrl(p,o){return "data:image/svg+xml;base64,"+btoa(unescape(encodeURIComponent(phSvg(p,o))));}
/* What the part itself says: value/name for resistors, colour for spools and LEDs. */
function phOptsFor(k){
  const v=($("#fValue")&&$("#fValue").value)||"",n=($("#fName")&&$("#fName").value)||"",o={};
  if(k==="res"||k==="smdres"){const ohms=phOhms(v)||phOhms((n.match(/\d+(?:[.,]\d+)?\s*[kKmM]?\s*(?:Ω|ohm|R\b)/)||[""])[0])||phOhms((n.match(/\d+[rkm]\d+/i)||[""])[0]);if(ohms)o.ohms=ohms;}
  if(k==="spool"){const c=$("#fColor")&&$("#fColor").value;if(c&&/^#[0-9a-f]{6}$/i.test(c))o.color=c;}
  if(k==="led"){const m=n.toLowerCase().match(/\b(red|green|blue|yellow|white|orange|amber)\b/);if(m)o.color={red:"#d9483b",green:"#3a9a4f",blue:"#2f6fd1",yellow:"#f2c230",white:"#f4f4f4",orange:"#ef7d1a",amber:"#f0a020"}[m[1]];}
  return o;
}
/* No photo? The lists show a matching drawing guessed from the part's name and type (display only:
   nothing is saved, and a real photo always wins). Returns a data URL or "" when nothing fits. */
const phAutoCache=new Map();
function phAutoKey(it){
  const n=String(it.name||"").toLowerCase(),t=it.type;
  if(t==="filament")return "spool";if(t==="pcbs")return "pcb";if(t==="screws")return "screw";
  const smd=/\b(0201|0402|0603|0805|1206|1210|smd|sod|sot)\b/.test(n);
  if(/resistor|\bres\b|ohm|Ω/.test(n))return smd?"smdres":"res";
  if(/electrolytic|elko/.test(n))return "ecap";
  if(/capacitor|\bcap\b|\bnf\b|\bpf\b|µf|uf\b/.test(n))return "smdcap";
  if(/\bled\b/.test(n))return "led";
  if(/diode|1n4\d\d\d|schottky|zener/.test(n))return "diode";
  if(/inductor|choke|\buh\b|µh/.test(n))return /drum|coil|radial/.test(n)?"coil":"smdind";
  if(/header|pin strip|dupont/.test(n))return "header";
  if(/crystal|oscillator|mhz/.test(n))return "crystal";
  if(/switch|button|tactile/.test(n))return "switch";
  if(/usb/.test(n))return "usbc";
  if(/module|esp32|esp8266|breakout|board/.test(n))return "module";
  if(/to-?92|2n\d{4}|bc\d{3}/.test(n))return "to92";
  if(/sot-?23|mosfet|transistor|regulator/.test(n))return "sot23";
  if(/qfp|qfn|microcontroller|mcu|atmega|stm32/.test(n))return "qfp";
  if(/soic|\bic\b|timer|op-?amp|driver|ne555|lm\d+/.test(n))return "soic";
  return "";
}
function phAutoSrc(it){
  const k=phAutoKey(it);if(!k)return "";
  const o={};const v=phOhms(it.value)||phOhms((String(it.name||"").match(/\d+(?:[.,]\d+)?\s*[kKmM]?\s*(?:Ω|ohm|R\b)/)||[""])[0]);if((k==="res"||k==="smdres")&&v)o.ohms=v;
  if(k==="spool"&&/^#[0-9a-f]{6}$/i.test(it.color||""))o.color=it.color;
  if(k==="led"){const m=String(it.name||"").toLowerCase().match(/\b(red|green|blue|yellow|white|orange|amber)\b/);if(m)o.color={red:"#d9483b",green:"#3a9a4f",blue:"#2f6fd1",yellow:"#f2c230",white:"#f4f4f4",orange:"#ef7d1a",amber:"#f0a020"}[m[1]];}
  const key=k+JSON.stringify(o);if(!phAutoCache.has(key))phAutoCache.set(key,phDataUrl(PH_LIB.find(p=>p.k===k),o));
  return phAutoCache.get(key);
}
function openPlaceholders(){
  const g=$("#phGrid");
  g.innerHTML=PH_LIB.map(p=>`<button type="button" class="phpick" data-ph="${p.k}" title="${esc(p.label)}"><span class="phimg">${phSvg(p,phOptsFor(p.k))}</span><span class="phlab">${esc(p.label)}</span></button>`).join("");
  g.querySelectorAll("[data-ph]").forEach(b=>b.onclick=()=>{
    const p=PH_LIB.find(x=>x.k===b.dataset.ph);if(!p)return;
    state.img=phDataUrl(p,phOptsFor(p.k));state.imgFit="contain";state.imgPos="50% 50%";state.imgZoom=1;$("#fImgUrl").value="";
    syncFitControls();paintDrop();closePlaceholders();toast("Drawing picked: "+p.label);
  });
  $("#phOverlay").classList.add("show");
}
function closePlaceholders(){$("#phOverlay").classList.remove("show");}
$("#phBtn").onclick=openPlaceholders;
$("#phClose").onclick=closePlaceholders;
$("#phClose").innerHTML=ic("x");
$("#phOverlay").onclick=e=>{if(e.target===$("#phOverlay"))closePlaceholders();};
