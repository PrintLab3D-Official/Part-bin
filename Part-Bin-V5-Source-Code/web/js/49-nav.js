/* Sidebar (Nov 2026 redesign): custom tabs live in the Inventory group, counts, automatic fold so it never scrolls. */
(function(){
  const sb=document.querySelector(".sidebar"),nav=sb&&sb.querySelector(".nav");if(!nav)return;
  function counts(){
    try{const L=(typeof state!=="undefined"&&state.items)||[];
      nav.querySelectorAll(".navtab[data-tab]").forEach(b=>{
        const k=b.dataset.tab;if(["dash","projects","orders","compartments","archive"].includes(k))return;
        let c=b.querySelector(".cnt");if(!c){c=document.createElement("span");c.className="cnt";b.appendChild(c);}
        c.textContent=k==="all"?L.length:L.filter(i=>i.type===k).length;});}catch(e){}
  }
  /* ---- Sidebar groups (21 Nov): you can rename the headers, add or remove groups and choose which tab sits where.
     Saved in settings.navGroups = [{name, tabs:[keys]}]; missing = Inventory / Work / Storage. Dashboard stays on top, on its own. ---- */
  const DEFAULT_GROUPS=()=>[{name:"Inventory",tabs:["all","components","filament","pcbs","screws"]},{name:"Work",tabs:["projects","orders"]},{name:"Storage",tabs:["compartments","archive"]}];
  function effective(){
    const tabs={};nav.querySelectorAll(".navtab[data-tab]").forEach(b=>{if(b.dataset.tab!=="dash")tabs[b.dataset.tab]=b;});
    const saved=(typeof state!=="undefined"&&state.settings&&Array.isArray(state.settings.navGroups)&&state.settings.navGroups.length)?state.settings.navGroups:DEFAULT_GROUPS();
    const used=new Set();
    const gs=saved.map(g=>({name:String(g.name||"").slice(0,24),tabs:(g.tabs||[]).filter(k=>tabs[k]&&!used.has(k)&&used.add(k))}));
    Object.keys(tabs).forEach(k=>{if(!used.has(k)){if(!gs.length)gs.push({name:"Tabs",tabs:[]});gs[0].tabs.push(k);used.add(k);}});
    return {gs,tabs};
  }
  function applyGroups(){
    const {gs,tabs}=effective();
    nav.querySelectorAll(".navgh").forEach(h=>h.remove());
    let anchor=nav.querySelector('[data-tab="dash"]');if(!anchor)return;
    const after=el=>{nav.insertBefore(el,anchor.nextSibling);anchor=el;};
    gs.forEach(g=>{if(!g.tabs.length)return;const h=document.createElement("div");h.className="navgh";h.textContent=g.name||" ";after(h);g.tabs.forEach(k=>after(tabs[k]));});
  }
  function labelOf(b){const l=b.querySelector(".lbl");return (l?l.textContent:b.textContent).trim();}
  function saveGroups(gs){state.settings.navGroups=gs.map(g=>({name:g.name,tabs:g.tabs.slice()}));persist();applyGroups();shape();renderGroupEd();}
  function renderGroupEd(){
    const pane=document.querySelector('.set-pane[data-pane="tabs"]');if(!pane)return;
    let ed=document.getElementById("navGroupEd");
    if(!ed){ed=document.createElement("div");ed.id="navGroupEd";pane.insertBefore(ed,pane.firstChild);}
    const {gs,tabs}=effective();
    const names=gs.map(g=>g.name);
    ed.innerHTML='<label>Sidebar groups <span style="font-weight:400;color:var(--mut);font-size:12px">rename the headings, add or remove groups, and choose which tab sits in which group</span></label>'+
      gs.map((g,gi)=>'<div class="ng"><div class="ng-h"><input type="text" value="'+esc(g.name)+'" maxlength="24" data-ng-name="'+gi+'" aria-label="Group name"><span class="mut ng-n">'+g.tabs.length+(g.tabs.length===1?" tab":" tabs")+'</span><button type="button" class="btn-ghost" data-ng-del="'+gi+'"'+(gs.length<2?" disabled":"")+'>Remove group</button></div>'+
        (g.tabs.length?g.tabs.map((k,ti)=>'<div class="ng-t"><span class="nm">'+esc(labelOf(tabs[k]))+'</span><select data-ng-move="'+gi+'|'+ti+'" aria-label="Move to group">'+names.map((n,ni)=>'<option value="'+ni+'"'+(ni===gi?" selected":"")+'>'+esc(n||"(no name)")+'</option>').join("")+'</select><button type="button" class="btn-ghost" data-ng-up="'+gi+'|'+ti+'"'+(ti===0?" disabled":"")+'>Up</button><button type="button" class="btn-ghost" data-ng-down="'+gi+'|'+ti+'"'+(ti===g.tabs.length-1?" disabled":"")+'>Down</button></div>').join(""):'<div class="hint">No tabs in this group, so its heading is hidden.</div>')+'</div>').join("")+
      '<div class="ng-foot"><button type="button" class="btn-ghost" id="ngAdd">Add group</button><button type="button" class="btn-ghost" id="ngReset">Back to Inventory, Work, Storage</button></div>';
    ed.onclick=e=>{const b=e.target.closest("button");if(!b||b.disabled)return;const cur=effective().gs;
      if(b.id==="ngAdd"){cur.push({name:"New group",tabs:[]});saveGroups(cur);}
      else if(b.id==="ngReset"){delete state.settings.navGroups;persist();applyGroups();shape();renderGroupEd();}
      else if(b.dataset.ngDel!==undefined){const gi=+b.dataset.ngDel,gone=cur.splice(gi,1)[0];cur[0].tabs=cur[0].tabs.concat(gone.tabs);saveGroups(cur);}
      else if(b.dataset.ngUp!==undefined||b.dataset.ngDown!==undefined){const d=b.dataset.ngUp!==undefined?-1:1,p=(b.dataset.ngUp||b.dataset.ngDown).split("|").map(Number),a=cur[p[0]].tabs;const j=p[1]+d;if(j>=0&&j<a.length){[a[p[1]],a[j]]=[a[j],a[p[1]]];saveGroups(cur);}}
    };
    ed.onchange=e=>{const sel=e.target.closest("[data-ng-move]");if(!sel)return;const p=sel.dataset.ngMove.split("|").map(Number),cur=effective().gs,k=cur[p[0]].tabs.splice(p[1],1)[0];cur[+sel.value].tabs.push(k);saveGroups(cur);};
    ed.oninput=e=>{const inp=e.target.closest("[data-ng-name]");if(!inp)return;const cur=effective().gs;cur[+inp.dataset.ngName].name=inp.value;state.settings.navGroups=cur.map(g=>({name:g.name,tabs:g.tabs.slice()}));persist();applyGroups();shape();};
    ed.onfocusout=e=>{if(e.target.closest&&e.target.closest("[data-ng-name]"))renderGroupEd();};
  }
  const sp=window.setShowPane;if(typeof sp==="function")window.setShowPane=function(k){const r=sp.apply(this,arguments);if(k==="tabs")try{renderGroupEd();}catch(e){}return r;};

  function shape(){
    nav.querySelectorAll(".navtab.customtab").forEach(b=>{
      if(!b.querySelector(".lbl")){const t=[...b.childNodes].filter(n=>n.nodeType===3);const txt=t.map(n=>n.textContent).join("").trim();t.forEach(n=>n.remove());const s=document.createElement("span");s.className="lbl";s.textContent=txt;s.title=txt;b.appendChild(s);}
    });
    applyGroups();
    /* hide a group header when every tab under it is hidden */
    nav.querySelectorAll(".navgh").forEach(h=>{let e=h.nextElementSibling,any=false;while(e&&!e.classList.contains("navgh")){if(e.classList.contains("navtab")&&e.style.display!=="none")any=true;e=e.nextElementSibling;}h.style.display=any?"":"none";});
    counts();fit();
  }
  let more=null;
  function ensureMore(){if(more)return;more=document.createElement("button");more.type="button";more.className="navtab navmore";more.innerHTML='<span class="lbl">More</span>';more.title="Show the other inventory tabs";more.onclick=()=>{sb.classList.toggle("sbopen");more.querySelector(".lbl").textContent=sb.classList.contains("sbopen")?"Less":"More";};const a=nav.querySelector('[data-tab="all"]');a.parentNode.insertBefore(more,a.nextSibling);}
  function over(){return sb.scrollHeight>sb.clientHeight+1;}
  function fit(){
    ensureMore();sb.classList.remove("sbf1","sbf2","sbopen");more.querySelector(".lbl").textContent="More";
    if(!over())return;sb.classList.add("sbf1");if(!over())return;sb.classList.add("sbf2");
  }
  const tr=window.tabRenderNav;if(typeof tr==="function")window.tabRenderNav=function(){const r=tr.apply(this,arguments);shape();return r;};
  const hr=window.applyHiddenTabs;if(typeof hr==="function")window.applyHiddenTabs=function(){const r=hr.apply(this,arguments);shape();return r;};
  const rd=window.render;if(typeof rd==="function")window.render=function(){const r=rd.apply(this,arguments);counts();return r;};
  window.addEventListener("resize",()=>{clearTimeout(fit.t);fit.t=setTimeout(fit,80);});
  window.pbNavFit=fit;shape();setTimeout(shape,400);
})();
/* No em dashes on screen: swap them for a comma at display time (covers strings in files we must not edit). */
(function(){const t=window.toast;if(typeof t==="function")window.toast=function(m){return t.call(this,typeof m==="string"?m.replace(/\s[—]\s/g,", ").replace(/—/g,","):m);};})();
