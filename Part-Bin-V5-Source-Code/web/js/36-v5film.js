/* =====================================================================
   Parts Bin, V5 setup and tour pictures (redrawn Oct 2026)
   ---------------------------------------------------------------------
   Flat, hand-built SVG in the same style as the part drawings
   (js/33-placeholders.js). No video, no canvas physics, no glow.
   The function names stay the same so nothing that calls them changes:
     pbFilmIntro(el)       the setup screen: a cabinet seen from the side,
                           one drawer slides out and a resistor lifts out of
                           it (about 2 s, then it rests). Reduced motion = still.
     pbFilmArt(el,key)     a still drawing for one tour slide.
     pbFilmIntroStill()    the same cabinet without movement (tour slide 1).
   Each returns {stop()} like before. `el` may be the old <canvas>; it is
   swapped for a <div> holding the SVG.
   ===================================================================== */
function pbfSwap(el,cls,svg){
  if(!el)return null;
  const d=document.createElement("div");d.className="pbf "+cls;if(el.id)d.id=el.id;d.setAttribute("aria-hidden","true");d.innerHTML=svg;
  if(el.dataset&&el.dataset.film)d.dataset.film=el.dataset.film;
  el.replaceWith(d);return d;
}
const pbfPart=(k,x,y,s,o)=>`<g transform="translate(${x} ${y}) scale(${s})"><rect width="160" height="120" fill="${PHC.tile}"/>${PH_DRAW[k](o||{})}</g>`;
const pbfLine=(x1,y1,x2,y2,dash)=>`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="currentColor" stroke-width="2" stroke-linecap="round"${dash?' stroke-dasharray="4 5"':""}/>`;
const pbfText=(x,y,t,size=11,anchor="middle",weight=400)=>`<text x="${x}" y="${y}" font-family="IBM Plex Sans,Segoe UI,sans-serif" font-size="${size}" font-weight="${weight}" fill="currentColor" text-anchor="${anchor}">${t}</text>`;

/* "Parts Bin V5" title picture (14 Oct): the name in the middle, ten part drawings
   around it pop in one after another, then a thin blue line draws itself around the
   frame and everything rests. Flat, no glow. anim=false gives the finished picture. */
function pbfLogo(anim){
  const spots=[["res",14,10],["soic",88,10],["ecap",162,10],["header",236,10],["crystal",236,86],["led",236,162],["smdres",162,162],["qfp",88,162],["to92",14,162],["usbc",14,86]];
  let g="";
  spots.forEach(([k,x,y],i)=>{
    const o=k==="res"?{ohms:10000}:k==="smdres"?{ohms:4700}:k==="led"?{color:"#3a9a4f"}:{};
    const st=(anim?"animation-delay:"+(0.15+i*0.12).toFixed(2)+"s;":"")+"transform-origin:"+(x+35)+"px "+(y+26)+"px";
    g+=`<g class="${anim?"pbf-pop":""}" style="${st}">${pbfPart(k,x,y,0.44,o)}<rect x="${x}" y="${y}" width="70.4" height="52.8" fill="none" stroke="currentColor" stroke-opacity=".35" stroke-width="1"/></g>`;
  });
  g+=`<text x="160" y="104" text-anchor="middle" font-family="Bricolage Grotesque,Segoe UI,sans-serif" font-size="22" font-weight="600" fill="currentColor" class="${anim?"pbf-fade":""}">Parts Bin</text>`;
  g+=`<text x="160" y="150" text-anchor="middle" font-family="Bricolage Grotesque,Segoe UI,sans-serif" font-size="46" font-weight="600" fill="#3b82f6" class="${anim?"pbf-v5":""}">V5</text>`;
  g+=`<rect x="5" y="3" width="310" height="218" rx="2" fill="none" stroke="#3b82f6" stroke-width="1.5" pathLength="1000" class="${anim?"pbf-trace":""}"/>`;
  return `<svg viewBox="0 0 320 224" width="100%" height="100%" preserveAspectRatio="xMidYMid meet" style="color:var(--txt)">${g}</svg>`;
}
function pbFilmIntro(el){const d=pbfSwap(el,"pbf-intro",pbfLogo(true));return {stop(){},el:d};}
function pbFilmIntroStill(){return pbfLogo(false);}

const PBF_ART={
  /* Offline first: the parts stay on the PC, the switch is off, the cloud is crossed out */
  online(){return `<rect x="20" y="40" width="130" height="92" rx="3" fill="${PHC.tile}" ${PH_S}/>`+pbfLine(62,150,108,150)+pbfLine(85,132,85,150)+
    pbfPart("res",30,52,0.34,{})+pbfPart("soic",90,52,0.34)+pbfPart("ecap",30,90,0.34)+pbfPart("header",90,90,0.34)+
    `<rect x="186" y="78" width="52" height="28" rx="14" fill="${PHC.tile}" ${PH_S}/><circle cx="200" cy="92" r="9" fill="${PHC.grey}" ${PH_S}/>`+pbfText(212,128,"Online mode: off")+
    `<path d="M260 96 a14 14 0 0 1 4-27 a20 20 0 0 1 38 4 a12 12 0 0 1 0 23 Z" fill="${PHC.tile}" ${PH_S}/>`+pbfLine(152,92,182,92,1)+pbfLine(242,92,256,92,1)+pbfLine(244,84,256,100)+pbfLine(256,84,244,100);},
  /* Claude reads your parts: a question, an answer with a drawer number */
  claude(){return `<rect x="20" y="24" width="190" height="34" rx="3" fill="none" stroke="currentColor" stroke-width="1.5"/>`+pbfText(30,46,"Where are my 10k resistors?",12,"start")+
    `<image href="assets/claude-icon.png" x="20" y="74" width="24" height="24"/>`+
    `<rect x="52" y="70" width="248" height="76" rx="3" fill="none" stroke="currentColor" stroke-width="1.5"/>`+pbfText(62,92,"Cabinet A · #1, section 1",12,"start",600)+pbfText(62,110,"98 in stock (C-0001)",12,"start")+pbfText(62,128,"Low at 20, so you're fine.",12,"start")+
    pbfPart("smdres",228,160,0.42,{ohms:10000})+pbfText(222,196,"",11);},
  /* Suppliers and part details: one part, two supplier IDs */
  suppliers(){return pbfPart("soic",24,40,0.7)+`<rect x="24" y="40" width="112" height="84" fill="none" ${PH_S}/>`+
    pbfText(160,58,"NE555 timer",13,"start",600)+pbfText(160,80,"Value 555  ·  Package SOIC-8",11,"start")+
    `<line x1="160" y1="96" x2="300" y2="96" stroke="currentColor" stroke-width="1"/>`+pbfText(160,116,"Supplier A   A-46749",11,"start")+pbfText(160,136,"Supplier B   B-20031",11,"start")+pbfText(160,166,"Filter the list by supplier.",11,"start");},
  /* List with photos: three rows */
  list(){let g="";[["res","C-0001","10kΩ resistor","98"],["ecap","C-0007","470µF capacitor","4"],["soic","C-0014","NE555 timer","9"]].forEach(([k,id,n,q],i)=>{const y=34+i*56;
    g+=pbfPart(k,24,y,0.36,k==="res"?{ohms:10000}:{})+pbfText(92,y+26,id,11,"start")+pbfText(150,y+26,n,12,"start")+pbfText(296,y+26,q,12,"end",600)+`<line x1="24" y1="${y+50}" x2="300" y2="${y+50}" stroke="currentColor" stroke-width="1"/>`;});return g;},
  /* No photo? A drawing for every common part */
  placeholders(){let g="";["res","smdres","ecap","soic","led","header","to92","crystal"].forEach((k,i)=>{g+=pbfPart(k,22+(i%4)*72,34+Math.floor(i/4)*80,0.4,k==="res"?{ohms:4700}:{});});return g;},
  /* TV mode: a screen on the wall with big tiles */
  tv(){let g=`<rect x="40" y="22" width="240" height="140" rx="3" fill="#1a1e25" ${PH_S}/>`+pbfLine(130,186,190,186)+pbfLine(160,162,160,186);
    [["C-0001","98"],["C-0007","4"],["C-0014","9"],["F-0001","2"]].forEach(([id,q],i)=>{const x=54+(i%2)*110,y=34+Math.floor(i/2)*62;
      g+=`<rect x="${x}" y="${y}" width="102" height="54" rx="2" fill="#272d36"/><text x="${x+8}" y="${y+18}" font-family="IBM Plex Mono,monospace" font-size="10" fill="#a2abb8">${id}</text><text x="${x+8}" y="${y+44}" font-family="IBM Plex Sans,sans-serif" font-size="20" font-weight="600" fill="#e6e9ee">${q}</text>`;});return g;},
  /* Labels that always fit: one printed label with a barcode */
  labels(){let bars="";let x=60;[2,1,3,1,2,2,1,3,1,1,2,3,1,2,1,2,3,1,2,1,1,3,2,1,2,1,3,1,2,2].forEach((w,i)=>{if(i%2===0)bars+=`<rect x="${x}" y="110" width="${w*2}" height="40" fill="${PHC.ink}"/>`;x+=w*2+2;});
    return `<rect x="40" y="40" width="240" height="140" rx="4" fill="#ffffff" ${PH_S}/><text x="60" y="72" font-family="IBM Plex Sans,sans-serif" font-size="15" font-weight="600" fill="${PHC.ink}">10kΩ 1% 0805 resistor</text><text x="60" y="94" font-family="IBM Plex Mono,monospace" font-size="12" fill="${PHC.ink}">C-0001 · Cabinet A #1</text>`+bars;},
  /* Safe updates: backup, signature, install */
  update(){const st=(y,svg,t,s)=>`<g transform="translate(30 ${y})">${svg}</g>`+pbfText(84,y+16,t,13,"start",600)+pbfText(84,y+34,s,11,"start");
    return st(20,`<rect x="0" y="6" width="40" height="30" rx="2" fill="${PHC.tile}" ${PH_S}/><path d="M0 14h40M15 24h10" ${PH_S}/>`,"1. Full backup first","No backup, no update.")+
      st(84,`<path d="M20 2 L38 9 V20 C38 31 30 38 20 40 C10 38 2 31 2 20 V9 Z" fill="${PHC.tile}" ${PH_S}/><path d="M12 21 l6 6 10-11" ${PH_S}/>`,"2. Signature checked","It must be signed by the Parts Bin key.")+
      st(148,`<rect x="0" y="2" width="40" height="28" rx="2" fill="${PHC.tile}" ${PH_S}/><path d="M12 38h16M20 30v8M13 13 l7 7 7-7M20 6v14" ${PH_S}/>`,"3. Installs and reopens","Your data stays put.");}
};
function pbFilmArtStill(el,key){
  const f=PBF_ART[key]||PBF_ART.online;
  const d=pbfSwap(el,"pbf-art",`<svg viewBox="0 0 320 220" width="100%" height="100%" preserveAspectRatio="xMidYMid meet">${f()}</svg>`);
  return {stop(){},el:d};
}

/* ---------------------------------------------------------------------------------------------
   Tour slide films (14 Oct: "add back the animations we had on the first V5, make sure they
   are good"). The original hand-coded canvas scenes with simple physics, on a flat background:
   the glowing gradient behind them is gone. A <canvas> gets the moving film; anything else gets
   the still drawing.
   --------------------------------------------------------------------------------------------- */
const PB_CLAUDE_IMG=new Image();PB_CLAUDE_IMG.src="assets/claude-icon.png";
const FILM_W=800,FILM_H=600,FILM_G=1500; /* px/s² gravity on the virtual stage */
const filmReduce=()=>{try{return window.matchMedia("(prefers-reduced-motion: reduce)").matches;}catch(e){return false;}};
/* Part drawings from the placeholder set, as images (data URLs: allowed offline). */
const filmImgCache={};
function filmImg(k){
  if(filmImgCache[k])return filmImgCache[k];
  const p=(typeof PH_LIB!=="undefined")&&PH_LIB.find(x=>x.k===k);const im=new Image();
  if(p)im.src=phDataUrl(p);filmImgCache[k]=im;return im;
}
/* Run draw(ctx,t,dt) every frame until the canvas is gone. */
/* smooth (the tour films): draw on every screen refresh instead of at most 40 times a second. */
function filmRun(canvas,draw,smooth){
  const ctx=canvas.getContext("2d");let last=null,t=0,alive=true,onScreen=true,lastDraw=0;
  /* less lag: draw at most about 40 times a second, never at more than 1.5x pixels, and not at all while hidden or scrolled away */
  const DPR=()=>Math.min(smooth?2:1.5,window.devicePixelRatio||1);
  try{new IntersectionObserver(es=>{onScreen=es[es.length-1].isIntersecting;},{threshold:0}).observe(canvas);}catch(_){}
  function size(){const r=canvas.getBoundingClientRect(),d=DPR();canvas.width=Math.max(1,Math.round(r.width*d));canvas.height=Math.max(1,Math.round(r.height*d));}
  size();
  function frame(now){
    if(!alive)return;
    if(!canvas.isConnected){alive=false;return;}
    if(document.hidden||!onScreen){last=null;if(!filmReduce())requestAnimationFrame(frame);return;}
    if(!smooth&&lastDraw&&now-lastDraw<24){if(!filmReduce())requestAnimationFrame(frame);return;}
    lastDraw=now;
    if(canvas.clientWidth&&Math.abs(canvas.width-canvas.clientWidth*DPR())>2)size();
    const dt=last==null?0:Math.min(0.05,(now-last)/1000);last=now;t+=dt;
    const s=Math.min(canvas.width/FILM_W,canvas.height/FILM_H),ox=(canvas.width-FILM_W*s)/2,oy=(canvas.height-FILM_H*s)/2;
    ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,canvas.width,canvas.height);
    ctx.setTransform(s,0,0,s,ox,oy);
    draw(ctx,t,dt);
    if(!filmReduce())requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  return {stop(){alive=false;}};
}
const ease=(x)=>x<0?0:x>1?1:x*x*(3-2*x);
const easeOut=(x)=>1-Math.pow(1-Math.max(0,Math.min(1,x)),3);
function rrect(c,x,y,w,h,r){c.beginPath();c.moveTo(x+r,y);c.arcTo(x+w,y,x+w,y+h,r);c.arcTo(x+w,y+h,x,y+h,r);c.arcTo(x,y+h,x,y,r);c.arcTo(x,y,x+w,y,r);c.closePath();}
function stageBg(c,t,hue){c.fillStyle="#1a1e25";c.fillRect(-400,-300,1600,1200);c.fillStyle="#272d36";c.fillRect(-400,470,1600,330);}


function pbFilmArtCanvas(canvas,key){
  const bodies=[];let T0=0;
  const drop=(k,x,y,vx,vr)=>bodies.push({img:filmImg(k),x,y,vx:vx||0,vy:0,rot:0,vr:vr||0,w:96});
  function physics(dt,floor,walls){
    bodies.forEach(b=>{b.vy+=FILM_G*dt;b.x+=b.vx*dt;b.y+=b.vy*dt;b.rot+=b.vr*dt;
      if(b.y>floor-26){b.y=floor-26;b.vy*=-.42;b.vx*=.8;b.vr*=.6;if(Math.abs(b.vy)<40)b.vy=0;}
      if(walls){if(b.x<walls[0]){b.x=walls[0];b.vx*=-.5;}if(b.x>walls[1]){b.x=walls[1];b.vx*=-.5;}}});
    for(let i=0;i<bodies.length;i++)for(let j=i+1;j<bodies.length;j++){const a=bodies[i],b=bodies[j],dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy)||1,min=62;
      if(d<min){const push=(min-d)/2,nx=dx/d,ny=dy/d;a.x-=nx*push;a.y-=ny*push;b.x+=nx*push;b.y+=ny*push;const rv=(b.vx-a.vx)*nx+(b.vy-a.vy)*ny;if(rv<0){const J=-rv*.8;a.vx-=J*nx*.5;a.vy-=J*ny*.5;b.vx+=J*nx*.5;b.vy+=J*ny*.5;}}}
  }
  function drawBodies(c){bodies.forEach(b=>{c.save();c.translate(b.x,b.y);c.rotate(b.rot);if(b.img.complete&&b.img.naturalWidth)c.drawImage(b.img,-b.w/2,-b.w*.375,b.w,b.w*.75);c.restore();});}
  const txt=(c,s,x,y,size,col,al)=>{c.font=`800 ${size}px "Segoe UI",system-ui,sans-serif`;c.textAlign=al||"center";c.textBaseline="middle";c.fillStyle=col;c.fillText(s,x,y);};
  const spring={x:0,v:0};const springTo=(target,dt,k,d)=>{spring.v+=((target-spring.x)*(k||140)-spring.v*(d||11))*dt;spring.x+=spring.v*dt;return spring.x;};
  const scenes={
    /* Online mode: a switch flips, data dots stay home when off, fly to the cloud when on */
    online(c,t,dt){stageBg(c,t,210);const cyc=t%6,on=cyc>3;const knob=springTo(on?1:0,dt,160,12);
      c.fillStyle=on?"#3b82f6":"#334155";rrect(c,300,90,200,90,45);c.fill();c.fillStyle="#fff";c.beginPath();c.arc(345+knob*110,135,36,0,Math.PI*2);c.fill();
      txt(c,on?"Online mode: on":"Fully offline",400,225,30,"#e6edf3");
      c.fillStyle="#1e293b";rrect(c,170,300,180,130,14);c.fill();txt(c,"Your PC",260,450,20,"#94a3b8");
      c.fillStyle="#1e293b";c.beginPath();c.arc(600,350,52,0,Math.PI*2);c.arc(650,370,42,0,Math.PI*2);c.arc(560,380,40,0,Math.PI*2);c.fill();txt(c,"Only when you click",600,450,20,"#94a3b8");
      for(let i=0;i<8;i++){const ph=(t*.9+i/8)%1;let x,y;if(on&&i%3===0){x=260+ph*340;y=360-Math.sin(ph*Math.PI)*110;}else{const a=t*2+i*.8;x=260+Math.cos(a)*55;y=365+Math.sin(a*1.3)*35;}c.fillStyle=on&&i%3===0?"#fbbf24":"#60a5fa";c.beginPath();c.arc(x,y,7,0,Math.PI*2);c.fill();}},
    /* Claude: a chat bubble, then a pop-up panel springs in with bars growing */
    claude(c,t,dt){stageBg(c,t,262);const cyc=t%6.5,msg="Show me my Parts Bin",n=Math.min(msg.length,Math.floor(cyc*22));
      c.fillStyle="#1e293b";rrect(c,90,70,390,70,16);c.fill();txt(c,msg.slice(0,n)+(n<msg.length&&cyc*4%1<.5?"|":""),110,105,24,"#e6edf3","left");
      /* the official Claude icon (assets/claude-icon.png): spins while thinking, settles when the panel opens */
      c.save();c.translate(560,105);c.rotate(cyc<1.3?cyc/1.3*Math.PI*4:(cyc<1.8?Math.sin((cyc-1.3)/.5*Math.PI)*.12*(1-(cyc-1.3)/.5):0));   /* spins exactly 2 turns (ends upright), a small wobble, then sits straight */if(PB_CLAUDE_IMG.complete&&PB_CLAUDE_IMG.naturalWidth)c.drawImage(PB_CLAUDE_IMG,-34,-34,68,68);else{c.fillStyle="#d97757";for(let i=0;i<8;i++){c.rotate(Math.PI/4);rrect(c,-4,-30,8,26,4);c.fill();}}c.restore();
      const s=springTo(cyc>1.3&&cyc<6?1:0,dt,120,8);c.save();c.translate(430,345);c.scale(Math.max(0,s),Math.max(0,s));c.fillStyle="#0f172a";c.strokeStyle="#60a5fa";c.lineWidth=3;rrect(c,-280,-150,560,290,20);c.fill();c.stroke();
      txt(c,"Parts Bin inventory",-250,-118,22,"#e6edf3","left");const h=[.9,.55,.75,.35,.62],ks=["res","smdcap","soic","led","usbc"];
      h.forEach((v,i)=>{const k=(cyc-1.7-i*.12)/.7,g=(k<=0?0:k>=1?1:1+Math.sin(k*Math.PI*2.5)*Math.exp(-k*3)*.25*(1-k)+(easeOut(k)-1))*v;const x=-235+i*98,top=110-g*190;
        c.fillStyle=["#22c55e","#f59e0b","#3b82f6","#ef4444","#a855f7"][i];rrect(c,x,top,66,Math.max(0,g*190),8);c.fill();
        const p=ease((cyc-2.5-i*.15)/.35),im=filmImg(ks[i]);if(p>0&&im.complete&&im.naturalWidth){const hop=Math.abs(Math.sin(Math.min(1,p)*Math.PI))*26;c.globalAlpha=p;c.drawImage(im,x+1,top-54-hop,64,48);c.globalAlpha=1;}});
      c.restore();},
    /* Suppliers: parts drop and sort into two supplier bins */
    suppliers(c,t,dt){stageBg(c,t,190);if(!T0||t-T0>6){T0=t;bodies.length=0;}const lt=t-T0;
      if(bodies.length<6&&lt>bodies.length*.35){const k=["smdres","smdcap","soic","led","header","crystal"][bodies.length];const left=bodies.length%2===0;drop(k,400,-40,left?-200:200,left?-3:3);}
      c.fillStyle="#1e293b";rrect(c,90,340,250,150,16);c.fill();rrect(c,460,340,250,150,16);c.fill();txt(c,"Supplier A",215,515,22,"#94a3b8");txt(c,"Supplier B",585,515,22,"#94a3b8");
      physics(dt,490,[110,690]);bodies.forEach(b=>{if(b.x>360&&b.x<440&&b.y>300){b.vx+=(b.x<400?-1:1)*600*dt;}});drawBodies(c);},
    /* List with photos: rows slide in on springs, one photo pops up bigger */
    list(c,t,dt){stageBg(c,t,220);const cyc=t%6;const keys=["res","smdind","soic","led","usbc"];
      keys.forEach((k,i)=>{const x=80+(1-easeOut((cyc-i*.15)/.6))*-700,y=110+i*78;c.fillStyle="#1e293b";rrect(c,x,y,640,62,12);c.fill();const im=filmImg(k);if(im.complete&&im.naturalWidth)c.drawImage(im,x+10,y+6,66,50);c.fillStyle="#cbd5e1";rrect(c,x+95,y+22,220,16,6);c.fill();c.fillStyle="#475569";rrect(c,x+470,y+22,90,16,6);c.fill();});
      const pop=springTo(cyc>2.2&&cyc<4.8?1:0,dt,150,10);if(pop>.02){const im=filmImg("soic");c.save();c.translate(260,300);c.scale(pop,pop);c.fillStyle="#0f172a";c.strokeStyle="#60a5fa";c.lineWidth=3;rrect(c,-120,-100,240,200,16);c.fill();c.stroke();if(im.complete)c.drawImage(im,-100,-80,200,150);c.restore();}},
    /* Placeholder pictures: drawings rain down and pile up with bounces */
    placeholders(c,t,dt){stageBg(c,t,160);if(!T0||t-T0>7){T0=t;bodies.length=0;}const lt=t-T0;const ks=["res","smdres","ecap","smdind","coil","qfp","diode","led","to92","switch","spool","pcb"];
      if(bodies.length<ks.length&&lt>bodies.length*.28)drop(ks[bodies.length],180+Math.random()*440,-60,(Math.random()-.5)*180,(Math.random()-.5)*6);
      physics(dt,520,[70,730]);drawBodies(c);txt(c,"No photo? Pick a drawing",400,80,30,"#e6edf3");},
    /* TV mode: a TV on a stand, tiles page across, gentle drift */
    tv(c,t,dt){stageBg(c,t,230);const dx=Math.sin(t*.4)*6,dy=Math.cos(t*.3)*4;c.save();c.translate(dx,dy);
      c.fillStyle="#0b0f16";c.strokeStyle="#334155";c.lineWidth=10;rrect(c,120,70,560,340,18);c.fill();c.stroke();c.fillStyle="#334155";c.fillRect(380,410,40,50);rrect(c,300,455,200,14,6);c.fill();
      const page=Math.floor(t/2.2)%3,fade=Math.min(1,(t%2.2)/.4);c.globalAlpha=fade;
      for(let r=0;r<3;r++)for(let q=0;q<3;q++){const x=150+q*170,y=100+r*100;c.fillStyle="#141b26";rrect(c,x,y,155,86,10);c.fill();c.fillStyle=["#3fb950","#e3a008","#f0605d"][(r+q+page)%3];c.fillRect(x,y,6,86);txt(c,String((r*3+q+1)*(page+2)*7),x+60,y+54,30,"#e8edf5");c.fillStyle="#475569";rrect(c,x+20,y+14,100,12,5);c.fill();}
      c.globalAlpha=1;c.restore();txt(c,"Big text, always moving",400,520,26,"#94a3b8");},
    /* Labels: labels feed out of a printer; long names shrink to fit */
    labels(c,t,dt){stageBg(c,t,40);c.fillStyle="#1e293b";rrect(c,250,60,300,110,18);c.fill();c.fillStyle="#0b0f16";c.fillRect(290,150,220,12);
      const names=["10k resistor","100nF 0402 X7R capacitor 16V","ESP32"],cyc=t%(names.length*1.6),i=Math.floor(cyc/1.6),k=easeOut((cyc%1.6)/1.2);
      for(let n=0;n<=i;n++){const kk=n===i?k:1,y=160+kk*140+(i-n)*0,x=300+(n-i)*230*(n<i?1:0);c.save();c.translate(x+(i-n)*-230,y);c.fillStyle="#fff";rrect(c,0,0,200,120,8);c.fill();
        const nm=names[n];let fs=22;c.font=`700 ${fs}px sans-serif`;while(c.measureText(nm).width>180&&fs>12){fs--;c.font=`700 ${fs}px sans-serif`;}
        c.fillStyle="#000";c.textAlign="center";c.fillText(nm,100,24);for(let b=0;b<30;b++){if((b*7+n)%3)c.fillRect(20+b*5.4,40,b%4?2:4,50);}c.font="700 12px monospace";c.fillText("C-00"+(12+n),100,106);c.restore();}
      txt(c,"Every label the same size",400,560,24,"#94a3b8");},
    /* Updates: backup box fills, shield checks, progress runs */
    update(c,t,dt){stageBg(c,t,140);const cyc=t%6;const p1=ease(cyc/1.6),p2=ease((cyc-1.8)/1.6),p3=ease((cyc-3.6)/.8);
      c.fillStyle="#1e293b";rrect(c,150,110,150,120,14);c.fill();c.fillStyle="#22c55e";rrect(c,160,220-100*p1,130,100*p1,8);c.fill();txt(c,"Backup",225,255,20,"#94a3b8");
      c.fillStyle="#1e293b";rrect(c,500,110,150,120,14);c.fill();if(p3>0){c.strokeStyle="#22c55e";c.lineWidth=10;c.lineCap="round";c.beginPath();c.moveTo(540,170);c.lineTo(540+22*Math.min(1,p3*2),170+22*Math.min(1,p3*2));if(p3>.5)c.lineTo(562+40*(p3-.5)*2,192-50*(p3-.5)*2);c.stroke();}txt(c,"Signature",575,255,20,"#94a3b8");
      c.fillStyle="#1e293b";rrect(c,150,330,500,24,12);c.fill();c.fillStyle="#3b82f6";rrect(c,150,330,500*p2,24,12);c.fill();txt(c,p2<1?"Downloading…":"Installed, reopening",400,395,24,"#e6edf3");}
  };
  const f=scenes[key]||scenes.online;
  return filmRun(canvas,(c,t,dt)=>f(c,t,dt));
}

function pbFilmArt(el,key){
  if(el&&el.tagName==="CANVAS"&&typeof pbFilmArtCanvas==="function")return pbFilmArtCanvas(el,key);
  return pbFilmArtStill(el,key);
}

/* ---------------------------------------------------------------------------------------------
   Update pop-up film (Nov 2026: "low quality and not scaled right"). One inline SVG that
   fills the pane (CSS: css/film.css), pure vector, CSS translate/opacity only, so it is sharp at
   any scaling. A flat cabinet like the app icon: the drawers open in turn, a part drops in, the
   front closes over it, then the real new version fades in. Colours are CSS variables, so all
   three styles work. Plays once and rests; reduced motion = the finished frame.
   This file loads after 21-update.js, so this pbLaunchFilm replaces the old one (same name and
   signature; the tour slide 1 path with `text` is unchanged).
   --------------------------------------------------------------------------------------------- */
function pbfUpdFilm(ver){
  const W=150,H=74,G=12,X0=(520-2*W-G)/2,Y0=44,L=(x1,y1,x2,y2,w)=>`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="uf3-lead" stroke-width="${w}"/>`;
  const parts=[
    (x,y)=>L(x-34,y,x+34,y,2.5)+`<rect x="${x-18}" y="${y-7}" width="36" height="14" rx="6" fill="#d8c08a"/><rect x="${x-10}" y="${y-7}" width="4" height="14" fill="#7a4b2a"/><rect x="${x-2}" y="${y-7}" width="4" height="14" fill="#111"/><rect x="${x+6}" y="${y-7}" width="4" height="14" fill="#c0392b"/>`,
    (x,y)=>`<rect x="${x-16}" y="${y-11}" width="32" height="22" rx="2" fill="#2b2f36"/>`+[0,1,2,3].map(i=>`<rect x="${x-13+i*8}" y="${y-16}" width="3" height="5" class="uf3-pin"/><rect x="${x-13+i*8}" y="${y+11}" width="3" height="5" class="uf3-pin"/>`).join(""),
    (x,y)=>`<path d="M${x-8} ${y+2} v-8 a8 8 0 0 1 16 0 v8 z" fill="#ef4444"/><rect x="${x-10}" y="${y+2}" width="20" height="3" fill="#ef4444"/>`+L(x-4,y+5,x-4,y+16,2)+L(x+4,y+5,x+4,y+13,2)
  ];
  let s=`<rect x="${X0-16}" y="${Y0-16}" width="${2*W+G+32}" height="${3*H+2*G+32}" rx="10" class="uf3-body"/>`;
  for(let r=0;r<3;r++)for(let c=0;c<2;c++){
    const i=r*2+c,x=X0+c*(W+G),y=Y0+r*(H+G),dl=(0.5+i*0.8).toFixed(1)+"s";
    s+=`<clipPath id="uf3cp${i}"><rect x="${x}" y="${y-120}" width="${W}" height="${H+150}"/></clipPath>`+
      `<rect x="${x}" y="${y}" width="${W}" height="${H}" rx="6" class="uf3-tray"/>`+
      `<g clip-path="url(#uf3cp${i})"><g class="uf3-pt" style="animation-delay:${dl}">${parts[i%3](x+W/2,y+14)}</g></g>`+
      `<g class="uf3-dr" style="animation-delay:${dl}"><rect x="${x}" y="${y}" width="${W}" height="${H}" rx="8" fill="#fff"/>`+
      `<rect x="${x+W/2-26}" y="${y+H/2-4.5}" width="52" height="9" rx="4.5" fill="#3b82f6"/></g>`;
  }
  const v=String(ver||"").replace(/[<>&"]/g,"");
  if(v)s+=`<text class="uf3-ver" x="260" y="${Y0+3*H+2*G+70}" text-anchor="middle">${v}</text>`;
  return `<svg class="uf3-svg" viewBox="40 14 440 378" preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false">${s}</svg>`;
}
function pbLaunchFilm(film,text){
  if(!film)return;
  if(text){film.classList.add("pbf","pbf-intro");film.innerHTML=pbfLogo(true);return;}   /* tour slide 1: the animated "Parts Bin V5" picture */
  const ver=(typeof pbUpdPending!=="undefined"&&pbUpdPending&&pbUpdPending.version)?String(pbUpdPending.version).replace(/\.0$/,""):"";
  film.classList.remove("pbf","pbf-art","pbf-intro","uf2","go");film.classList.add("uf3");
  film.innerHTML=pbfUpdFilm(ver);
}

/* ---------------------------------------------------------------------------------------------
   Tour pictures (Nov 2026: "still looks really bad, add your own animations"). One flat SVG
   per What's New slide, drawn from simplified pieces of the real app (sidebar rows, list rows,
   drawer grid...). Pure vector, viewBox 600x261 filling its box, CSS transform/opacity animation
   only, colours from CSS variables (css/film.css, classes tf-*). The base style of every piece is
   the FINISHED frame, so prefers-reduced-motion (animation:none) shows a complete still picture.
   The Claude slide only ever shows text: lines of a written reply, no generated pictures.
   --------------------------------------------------------------------------------------------- */
function pbfTourArt(key){
  let css="",n=0;
  const R=(x,y,w,h,c,rx,st)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx==null?4:rx}" class="${c}"${st?` style="${st}"`:""}/>`;
  const T=(x,y,t,sz,c,anc,st)=>`<text x="${x}" y="${y}" font-size="${sz||13}" class="${c||"tf-t"}"${anc?` text-anchor="${anc}"`:""}${st?` style="${st}"`:""}>${t}</text>`;
  const L=(x1,y1,x2,y2,c,st)=>`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="${c||"tf-ln"}"${st?` style="${st}"`:""}/>`;
  const kf=(name,body)=>{css+=`@keyframes ${name}{${body}}`;return name;};
  const id=()=>"tk"+(++n);
  /* run an animation forever with the given period (s) and delay */
  const loop=(name,P,d)=>`animation:${name} ${P}s ease-in-out ${d||0}s infinite both`;
  /* on for the window s..e (percent of the period), off outside it */
  const win=(s,e,onv,offv)=>kf(id(),`0%,${Math.max(0,s-3)}%{${offv}}${s}%,${e}%{${onv}}${Math.min(100,e+3)}%,100%{${offv}}`);
  const inn=(d,extra)=>`class="tf-in" style="--d:${d}s${extra||""}"`;
  /* text written out left to right: the text plus a cover that slides away, then wipes back */
  const typed=(x,y,t,sz,c,cw,P,s,e)=>{
    const k=kf(id(),`0%,${s}%{transform:scaleX(1)}${e}%,94%{transform:scaleX(0)}98%,100%{transform:scaleX(1)}`);
    return T(x,y,t,sz,c)+R(x-2,y-sz,cw+4,sz+6,"tf-cov",0,loop(k,P));
  };
  const win0=(x,y,w,h)=>R(x,y,w,h,"tf-win",8);
  const row=(x,y,w,h,thumb,bw)=>R(x,y,w,h,"tf-row",5)+(thumb?R(x+8,y+4,28,h-8,"tf-thumb",3):"")+R(x+(thumb?46:12),y+h/2-4,bw,8,"tf-bar",4);
  /* small flat part drawings, about 28 x 20, centred on 0,0 */
  const dr=(k,cx,cy,s)=>{
    const g={
      res:`<line x1="-14" y1="0" x2="14" y2="0" class="tf-ln"/><rect x="-9" y="-4" width="18" height="8" rx="4" class="tf-amber"/>`,
      ic:[-5,0,5].map(v=>`<line x1="-11" y1="${v}" x2="11" y2="${v}" class="tf-ln"/>`).join("")+`<rect x="-7" y="-8" width="14" height="16" rx="1.5" class="tf-ink"/>`,
      led:`<line x1="-3" y1="3" x2="-3" y2="11" class="tf-ln"/><line x1="3" y1="3" x2="3" y2="9" class="tf-ln"/><path d="M-7 3 v-6 a7 7 0 0 1 14 0 v6 z" class="tf-red"/>`,
      cap:`<line x1="-3" y1="5" x2="-3" y2="12" class="tf-ln"/><line x1="3" y1="5" x2="3" y2="12" class="tf-ln"/><rect x="-6" y="-9" width="12" height="15" rx="2" class="tf-acc"/>`,
      screw:`<rect x="-13" y="-5" width="6" height="10" rx="2" class="tf-mutf"/><rect x="-8" y="-2" width="20" height="4" class="tf-mutf"/>`,
      spool:`<circle r="10" class="tf-green-s"/><circle r="3.5" class="tf-green-s"/>`
    }[k];
    return `<g transform="translate(${cx} ${cy}) scale(${s||1})">${g}</g>`;
  };
  let s="",P;
  const k0=String(key||"")==="intro"?"v5":String(key||"");
  if(k0==="v5"){
    s+=win0(24,18,552,224)+R(32,26,96,208,"tf-pane",5);
    for(let i=0;i<6;i++)s+=`<g ${inn(.15+i*.08)}>`+R(42,40+i*32,76,22,"tf-row",4)+R(50,47+i*32,i%2?36:50,8,"tf-bar",4)+`</g>`;
    s+=R(42,40,76,22,"tf-mark",4,loop(kf(id(),"0%,10%{transform:translateY(0)}20%,36%{transform:translateY(32px)}46%,62%{transform:translateY(64px)}72%,88%{transform:translateY(32px)}100%{transform:translateY(0)}"),9));
    s+=`<g ${inn(.2)}>`+R(144,30,150,18,"tf-bar",5)+R(440,30,128,18,"tf-row",9)+`</g>`;
    const kinds=["res","ic","led","cap"];
    for(let i=0;i<4;i++)s+=`<g ${inn(.5+i*.16)}>`+row(144,60+i*34,424,28,true,70+((i*47)%90))+dr(kinds[i],144+22,60+i*34+14,.9)+R(512,60+i*34+7,46,14,"tf-pill",7)+`</g>`;
    s+=`<g class="tf-pop" style="--d:1.5s">`+R(436,196,132,38,"tf-acc",8)+T(502,221,"Parts Bin V5",16,"tf-onacc tf-b","middle")+`</g>`;
  }
  else if(k0==="online"){
    P=8;
    s+=win0(24,40,200,180)+R(36,52,176,20,"tf-bar",5);
    for(let i=0;i<3;i++)s+=`<g ${inn(.2+i*.12)}>`+row(36,86+i*40,176,32,true,60+i*14)+`</g>`;
    const tog=(y,lab,s0,e0,withState)=>{
      const trk=kf(id(),`0%,${s0-3}%{fill:var(--bg3)}${s0}%,${e0}%{fill:var(--accent)}${e0+4}%,100%{fill:var(--bg3)}`);
      const knb=kf(id(),`0%,${s0-3}%{transform:translateX(0)}${s0}%,${e0}%{transform:translateX(28px)}${e0+4}%,100%{transform:translateX(0)}`);
      return T(262,y-12,lab,13,"tf-m")+`<rect x="262" y="${y}" width="56" height="28" rx="14" class="tf-trk" style="${loop(trk,P)}"/>`+
        `<circle cx="276" cy="${y+14}" r="10" class="tf-knob" style="transform:translateX(28px);${loop(knb,P)}"/>`+
        (withState?T(330,y+19,"Offline",13,"tf-m",0,"opacity:0;"+loop(win(0,24,"opacity:1","opacity:0"),P))+T(330,y+19,"Online",13,"tf-t tf-b",0,loop(win(28,80,"opacity:1","opacity:0"),P)):"");
    };
    s+=tog(110,"Online mode",24,78,true)+tog(178,"Update checks",50,88,false);
    const on=win(27,80,"opacity:1","opacity:.35");
    s+=`<g style="${loop(on,P)}">`+L(384,124,404,124,"tf-acc-s")+L(404,74,404,174,"tf-acc-s")+L(404,74,420,74,"tf-acc-s")+L(404,124,420,124,"tf-acc-s")+L(404,174,420,174,"tf-acc-s")+`</g>`;
    ["Auto-fill","Daily rates","Photo links"].forEach((t,i)=>{
      const y=52+i*50;
      s+=`<g style="${loop(on,P)}">`+R(420,y,156,44,"tf-card",8)+
        `<g style="opacity:0;${loop(win(27,80,"opacity:0","opacity:1"),P)}"><rect x="434" y="${y+19}" width="12" height="9" rx="2" class="tf-mutf"/><path d="M436 ${y+19} v-3 a4 4 0 0 1 8 0 v3" class="tf-ln"/></g>`+
        `<path d="M435 ${y+22} l4 4 l8 -9" class="tf-chk" style="${loop(win(27,80,"opacity:1","opacity:0"),P)}"/>`+
        T(460,y+27,t,14,"tf-t")+`</g>`;
    });
  }
  else if(k0==="claude"){
    P=11;
    s+=win0(24,18,180,224)+T(38,42,"Your parts",13,"tf-m tf-b");
    const names=["10k resistor","100nF capacitor","LM358 op amp","Blue LED","M3 screws","Black PETG"],qty=["4","6","12","40","25","1"];
    for(let i=0;i<6;i++){
      const y=54+i*29;
      s+=R(34,y,160,24,"tf-row",5)+T(44,y+16,names[i],11.5,"tf-t")+T(184,y+16,qty[i],12,"tf-m tf-b","end")+
        R(34,y,160,24,"tf-hl",5,"opacity:0;"+loop(win(5+i*6,12+i*6,"opacity:1","opacity:0"),P));
    }
    s+=win0(216,18,360,224)+`<g ${inn(.2)}>`+R(366,30,198,30,"tf-acc",12)+T(465,50,"What am I low on?",13,"tf-onacc","middle")+`</g>`;
    s+=R(228,72,336,130,"tf-card",12);
    const lines=["You are low on three parts.","10k resistor: 4 left, low at 20","100nF capacitor: 6 left, low at 25","Black PETG: 1 spool left","I only read your parts and reply in text."];
    lines.forEach((t,i)=>{s+=typed(242,98+i*22,t,13,i===4?"tf-m":"tf-t",t.length*6.7,P,42+i*9,50+i*9);});
    s+=R(228,212,336,20,"tf-field",10)+R(240,219,90,6,"tf-bar",3);
  }
  else if(k0==="suppliers"){
    P=11;
    s+=win0(24,18,268,224);
    const f=[["Value","10k"],["Package","0603"],["Maker","Yageo"],["Part no.","RC0603FR-0710KL"]];
    f.forEach((a,i)=>{const y=60+i*32;s+=T(40,y,a[0],12,"tf-m")+L(40,y+9,276,y+9,"tf-sep")+typed(122,y,a[1],14,"tf-t tf-b",a[1].length*8,P,4+i*8,10+i*8);});
    s+=T(40,196,"Original IDs",12,"tf-m");
    s+=`<g style="${loop(win(40,94,"opacity:1","opacity:0"),P)}">`+R(40,206,112,26,"tf-chip",13)+T(96,223,"LCSC C25804",12,"tf-t","middle")+`</g>`;
    s+=`<g style="${loop(win(50,94,"opacity:1","opacity:0"),P)}">`+R(160,206,118,26,"tf-chip",13)+T(219,223,"Mouser 11-10K",12,"tf-t","middle")+`</g>`;
    s+=R(308,18,268,30,"tf-field",6)+T(322,38,"All suppliers",13,"tf-m",0,"opacity:0;"+loop(win(0,50,"opacity:1","opacity:0"),P))+T(322,38,"Supplier: LCSC",13,"tf-t tf-b",0,loop(win(54,88,"opacity:1","opacity:0"),P))+`<path d="M552 30 l6 6 l6 -6" class="tf-ln"/>`;
    for(let i=0;i<5;i++){
      const y=58+i*36,mo=(i===1||i===3),dim=mo?`;opacity:.25;${loop(win(54,88,"opacity:.25","opacity:1"),P)}`:"";
      s+=`<g ${inn(.2+i*.1,dim)}>`+row(308,y,268,30,true,60+i*11)+T(566,y+20,mo?"Mouser":"LCSC",12,mo?"tf-m":"tf-t tf-b","end")+`</g>`;
    }
  }
  else if(k0==="list"){
    P=10;
    s+=win0(24,18,552,224)+R(34,26,532,34,"tf-card",6)+T(48,48,"Stock value",12,"tf-m")+T(128,49,"$1,284",16,"tf-t tf-b");
    s+=R(124,33,74,20,"tf-bar",4,"opacity:1;"+loop(win(58,88,"opacity:1","opacity:0"),P));
    s+=`<ellipse cx="546" cy="43" rx="11" ry="6.5" class="tf-ln"/><circle cx="546" cy="43" r="3" class="tf-mutf"/>`+L(537,52,555,34,"tf-slash","opacity:1;"+loop(win(58,88,"opacity:1","opacity:0"),P));
    const kinds=["res","cap","ic","led","screw"];
    for(let i=0;i<5;i++){const y=70+i*34;s+=`<g ${inn(.2+i*.1)}>`+row(34,y,532,30,true,80+((i*53)%120))+dr(kinds[i],34+22,y+15,.9)+R(500,y+8,56,14,"tf-pill",7)+`</g>`;}
    s+=`<g style="${loop(win(14,46,"opacity:1","opacity:0"),P)}">`+R(84,82,108,84,"tf-bigtile",8)+dr("cap",138,124,3.2)+`</g>`;
    s+=`<path d="M0 0 l0 15 l4 -3.5 l3 7 l3 -1.5 l-3 -7 l5 -.5 z" class="tf-cur" style="transform:translate(52px,86px);${loop(kf(id(),"0%{transform:translate(240px,170px)}14%,46%{transform:translate(52px,86px)}62%,100%{transform:translate(240px,170px)}"),P)}"/>`;
  }
  else if(k0==="placeholders"){
    P=12;
    s+=win0(24,18,552,224)+R(40,36,170,188,"tf-card",8)+R(58,52,134,96,"tf-photo",6);
    s+=R(58,164,100,10,"tf-bar",5)+R(58,184,70,8,"tf-bar",4)+R(58,202,48,12,"tf-pill",6);
    const ks=["res","ic","led","cap","screw","spool"];
    ks.forEach((k,i)=>{
      const c=i%3,r=(i/3)|0,x=244+c*112,y=36+r*94,a=4+i*16,b=a+9;
      s+=`<g class="tf-pop" style="--d:${.2+i*.1}s">`+R(x,y,100,84,"tf-tile",8)+dr(k,x+50,y+42,2.4)+`</g>`;
      s+=R(x,y,100,84,"tf-ring",8,`opacity:${i===0?1:0};`+loop(win(a,b,"opacity:1","opacity:0"),P));
      s+=`<g style="opacity:${i===0?1:0};${loop(win(a,b,"opacity:1","opacity:0"),P)}">`+dr(k,125,100,2.5)+`</g>`;
    });
  }
  else if(k0==="tv"){
    P=12;
    s+=R(70,22,380,190,"tf-tv",12)+R(228,212,64,8,"tf-card",0)+R(200,220,120,6,"tf-card",3);
    s+=`<clipPath id="tvcp"><rect x="84" y="36" width="352" height="162" rx="4"/></clipPath><rect x="84" y="36" width="352" height="162" rx="4" class="tf-pane"/>`;
    const drift=kf(id(),"0%,58%{transform:translate(0,0)}66%,92%{transform:translate(14px,9px)}100%{transform:translate(0,0)}");
    s+=`<g clip-path="url(#tvcp)"><g style="${loop(drift,P)}">`;
    const pageA=[["248","Parts"],["12","Low"],["3","Orders"]];
    s+=`<g style="opacity:1;${loop(win(0,28,"opacity:1","opacity:0"),P)}">`+pageA.map((a,i)=>R(100+i*100,62,92,96,"tf-card",8)+T(146+i*100,112,a[0],34,"tf-t tf-b","middle")+T(146+i*100,142,a[1],14,"tf-m","middle")).join("")+`</g>`;
    s+=`<g style="opacity:0;${loop(win(33,61,"opacity:1","opacity:0"),P)}">`+[0,1,2,3].map(i=>R(100,56+i*34,290,28,"tf-row",5)+R(112,66+i*34,80+i*20,10,"tf-bar",4)+T(376,76+i*34,String(120-i*31),18,"tf-t tf-b","end")).join("")+`</g>`;
    s+=`<g style="opacity:0;${loop(win(66,96,"opacity:1","opacity:0"),P)}">`+T(100,78,"Running low",20,"tf-t tf-b")+[["10k resistor","4"],["100nF capacitor","6"],["Black PETG","1"]].map((a,i)=>T(100,112+i*30,a[0],18,"tf-t")+T(388,112+i*30,a[1],20,"tf-amber-t tf-b","end")).join("")+`</g>`;
    s+=`</g></g>`;
    [0,1,2].forEach(i=>{s+=`<circle cx="${244+i*16}" cy="240" r="4" class="${i===0?"tf-acc":"tf-mutf"}" style="${loop(win(i*33,i*33+28,"fill:var(--accent)","fill:var(--line)"),P)}"/>`;});
    const press=kf(id(),"0%,58%{transform:translateY(0)}62%,68%{transform:translateY(4px)}74%,100%{transform:translateY(0)}");
    s+=`<g style="${loop(press,P)}">`+R(494,96,48,48,"tf-key",9)+T(518,128,"N",22,"tf-t tf-b","middle")+`</g>`+T(518,166,"Move",12,"tf-m","middle");
  }
  else if(k0==="labels"){
    P=8;
    const names=[50,104,132],bars=[3,1,2,1,3,2,1,1,3,1,2,2,1,3,1,1,2,3,1,2,1,3,2,1,1,2,3,1,2,2];
    for(let i=0;i<3;i++){
      const x=24+i*196,y=62;
      s+=`<g ${inn(.2+i*.15)}>`+L(x,44,x+160,44,"tf-dim")+L(x,39,x,49,"tf-dim")+L(x+160,39,x+160,49,"tf-dim")+
        R(x,y,160,124,"tf-label",8,i===2?loop(kf(id(),"0%,24%{stroke:var(--amber)}36%,88%{stroke:var(--line)}96%,100%{stroke:var(--amber)}"),P):"")+
        R(x+14,y+16,names[i],14,"tf-bar2",5,i===2?`transform-origin:${x+14}px 0;transform-box:view-box;transform:scaleX(.71);`+loop(kf(id(),"0%,24%{transform:scaleX(1)}38%,88%{transform:scaleX(.71)}98%,100%{transform:scaleX(1)}"),P):"")+
        R(x+14,y+38,56,8,"tf-bar",4);
      let bx=x+14;bars.forEach(w=>{if(bx+w*1.6>x+146)return;s+=R(bx,y+60,w*1.6,38,"tf-ink",0);bx+=w*1.6+2.2;});
      s+=T(x+14,y+114,"C-000"+(i+1),10.5,"tf-m")+`</g>`;
    }
    s+=T(300,236,"Same size, same barcode",13,"tf-m","middle");
  }
  else if(k0==="update"){
    P=12;
    const cx=[24,216,408],cards=["Backup","Check","Install"];
    cards.forEach((t,i)=>{
      s+=`<g ${inn(.15+i*.15)}>`+R(cx[i],40,168,150,"tf-card",10)+T(cx[i]+84,216,(i+1)+"  "+t,15,"tf-t tf-b","middle")+`</g>`;
      s+=R(cx[i],40,168,150,"tf-ring",10,`opacity:${i===2?1:0};`+loop(win(4+i*30,28+i*30,"opacity:1","opacity:0"),P));
      if(i<2)s+=`<path d="M${cx[i]+176} 108 l8 7 l-8 7" class="tf-ln"/>`;
    });
    const fall=kf(id(),"0%,6%{transform:translateY(-22px);opacity:0}12%{opacity:1}22%,90%{transform:translateY(0);opacity:1}98%,100%{transform:translateY(-22px);opacity:0}");
    s+=`<g style="${loop(fall,P)}">`+R(88,66,32,42,"tf-file",3)+R(94,76,20,4,"tf-bar",2)+R(94,84,14,4,"tf-bar",2)+`</g>`+R(62,108,84,48,"tf-tray",6)+R(72,124,64,6,"tf-bar",3);
    s+=`<path d="M300 70 l34 11 v28 c0 22 -15 35 -34 43 c-19 -8 -34 -21 -34 -43 v-28 z" class="tf-shield"/>`;
    s+=`<path d="M284 112 l11 11 l22 -24" class="tf-chk2" style="${loop(kf(id(),"0%,36%{stroke-dashoffset:60}46%,92%{stroke-dashoffset:0}98%,100%{stroke-dashoffset:60}"),P)}"/>`;
    s+=R(424,64,136,82,"tf-pane",6)+R(424,64,136,16,"tf-row",0)+
      T(492,114,"V4",30,"tf-m tf-b","middle","opacity:0;"+loop(win(0,66,"opacity:1","opacity:0"),P))+T(492,114,"V5",30,"tf-accl-t tf-b","middle",loop(win(74,94,"opacity:1","opacity:0"),P))+
      R(438,128,108,8,"tf-track",4)+R(438,128,108,8,"tf-acc",4,"transform-origin:438px 0;transform-box:view-box;"+loop(kf(id(),"0%,62%{transform:scaleX(0)}74%,92%{transform:scaleX(1)}98%,100%{transform:scaleX(0)}"),P));
    s+=T(300,244,"Your data stays put",13,"tf-m","middle");
  }
  return `<svg class="tf-svg" viewBox="0 0 600 261" preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false"><style>${css}</style>${s}</svg>`;
}
