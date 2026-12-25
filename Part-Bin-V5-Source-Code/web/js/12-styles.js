/* =====================================================================
   Parts Bin, STYLES (Oct 2026 redesign)
   ---------------------------------------------------------------------
   Three styles, colours only (css/styles-presets.css). Layout, type and
   shapes never change between them.

   Old saved values are NOT rewritten. pbStyleKey() maps them when read:
     - one of the 3 new keys          -> itself
     - old light-looking presets       -> clean-light  (claude "Warm Paper", shopify "Commerce", neo "Neo Brutal")
     - old "main" + a light theme      -> clean-light  (light, paper, snow, mint, sakura)
     - anything else                   -> clean-dark
   So a restored old backup, or anyone who had a deleted preset, lands on a
   kept style automatically and nothing in their data changes.
   ===================================================================== */
const STYLES=[
  {key:"clean-light", name:"Clean Light",   desc:"White, for bright rooms.",                         sw:"#ffffff", ac:"#3b82f6"},
  {key:"clean-dark",  name:"Clean Dark",    desc:"Blue-grey, easy on the eyes at night.",            sw:"#1a1e25", ac:"#3b82f6"},
  {key:"hc",          name:"High contrast", desc:"7:1 or more. Status is shown by icon and word too.",sw:"#000000", ac:"#a9c9ff"}
];
const PB_OLD_LIGHT_STYLES=["claude","shopify","neo"];
const PB_OLD_LIGHT_THEMES=["light","paper","snow","mint","sakura"];
function pbStyleKey(){
  const s=state.settings||{},k=s.style;
  if(STYLES.some(x=>x.key===k))return k;
  if(PB_OLD_LIGHT_STYLES.includes(k))return "clean-light";
  if((!k||k==="main")&&PB_OLD_LIGHT_THEMES.includes(s.theme))return "clean-light";
  return "clean-dark";
}

/* Tag <body> with the style. CSS does the rest. Never touches inventory data. */
function applyStyle(){
  const key=pbStyleKey();
  document.body.setAttribute("data-style",key);
  document.body.classList.toggle("lighttheme",key==="clean-light");
  const m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute("content",key==="clean-light"?"#ffffff":key==="hc"?"#000000":"#1a1e25");
}

/* The picker in Settings → Appearance: one row per style. */
function renderStyles(){
  const g=$("#styleGrid");if(!g)return;
  const cur=pbStyleKey();
  g.innerHTML=STYLES.map(s=>
    `<button type="button" class="stylerow ${s.key===cur?'on':''}" data-style-key="${esc(s.key)}" aria-pressed="${s.key===cur}">`+
    `<span class="sr-radio"></span><span class="sr-sw" style="background:${esc(s.sw)}"><i style="background:${esc(s.ac)}"></i></span>`+
    `<span class="sr-name">${esc(s.name)}</span><span class="sr-desc">${esc(s.desc)}</span></button>`
  ).join("");
  g.querySelectorAll(".stylerow").forEach(b=>b.onclick=()=>{
    state.settings.style=b.dataset.styleKey;
    persist();
    applyStyle();
    renderStyles();
    const s=STYLES.find(x=>x.key===state.settings.style);
    toast((s?s.name:"Clean Dark")+" style applied");
  });
}
