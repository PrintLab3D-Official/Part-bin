/* =====================================================================
   Parts Bin — scanner camera: off when closed, and tips while aiming
   (16 Oct 2026)
   ---------------------------------------------------------------------
   1. The camera light stayed on until Parts Bin closed. A camera that was
      still starting when the scanner closed (or when the camera was
      switched) was never stopped. Now every camera stream the scanner opens
      is remembered and stopped the moment the scanner closes, and one that
      arrives after that is stopped as soon as it arrives.
   2. While the scanner is open a small check looks at the picture a few
      times a second (it never leaves the PC, nothing is saved). Only when
      there is really a barcode in view, or the scanner found a code it
      could not read, it says what to do: move closer, too close, hold
      still, or blurry.
   ===================================================================== */
const pbCam={streams:new Set(),gen:0,timer:0,prev:null,last:"",same:0,since:0};
(function(){
  const md=navigator.mediaDevices;if(!md||!md.getUserMedia)return;
  const orig=md.getUserMedia.bind(md);
  md.getUserMedia=function(c){
    const mine=$("#scanOverlay").classList.contains("show"),gen=pbCam.gen;
    return orig(c).then(s=>{
      if(!mine)return s;
      if(gen!==pbCam.gen||!$("#scanOverlay").classList.contains("show")){s.getTracks().forEach(t=>t.stop());return s;}
      pbCam.streams.add(s);return s;
    });
  };
})();
function pbCamOff(){
  pbCam.gen++;
  pbCam.streams.forEach(s=>s.getTracks().forEach(t=>{try{t.stop();}catch(_){}}));pbCam.streams.clear();
  const v=$("#scanVideo");
  if(v){try{const s=v.srcObject;if(s&&s.getTracks)s.getTracks().forEach(t=>t.stop());}catch(_){}try{v.pause();v.srcObject=null;}catch(_){}}
}
stopScan=(function(orig){return function(){try{orig.apply(this,arguments);}catch(_){}pbCamOff();pbCamHint("");};})(stopScan);
/* Safety net: whenever the scanner is not on screen no camera may be running (17 Oct: the light
   sometimes stayed on after closing). Checked every 2 s, and the moment the window is hidden. */
function pbCamGuard(){
  try{
    if($("#scanOverlay").classList.contains("show"))return;
    const v=$("#scanVideo"),s=v&&v.srcObject,live=s&&s.getTracks&&s.getTracks().some(t=>t.readyState==="live");
    if(live||pbCam.streams.size)pbCamOff();
  }catch(_){}
}
setInterval(pbCamGuard,2000);
document.addEventListener("visibilitychange",()=>{if(document.hidden)pbCamGuard();});
window.addEventListener("pagehide",pbCamOff);
/* closeScanner calls stopScan through its global name, so the camera goes off on X, Esc, a click outside and a read. */

/* ---------- aiming tips ---------- */
/* Tips only when there is really a code in view (16 Oct: the first version spoke at
   any busy picture). Two signals, nothing else:
   - a barcode: many parallel bars, all one direction, crossed by a line with lots of
     dark/light changes (the labels Parts Bin prints are Code 39 barcodes);
   - the scanner library itself saying it found a code but could not read it
     (checksum / format errors; NOT "nothing found"), which covers QR codes. */
const PBC_W=320;
let pbcCanvas=null;
(function(){
  const R=window.ZXing&&ZXing.BrowserCodeReader&&ZXing.BrowserCodeReader.prototype;if(!R||!R.decodeFromStream)return;
  const orig=R.decodeFromStream;
  R.decodeFromStream=function(st,el,cb){
    const wrap=typeof cb==="function"?function(res,err){
      try{if(err&&((ZXing.ChecksumException&&err instanceof ZXing.ChecksumException)||(ZXing.FormatException&&err instanceof ZXing.FormatException)))pbCam.zxSeen=Date.now();}catch(_){}
      return cb.apply(this,arguments);}:cb;
    return orig.call(this,st,el,wrap);
  };
})();
function pbCamLook(v){
  if(!v||!v.videoWidth)return null;
  const W=PBC_W,H=Math.max(60,Math.round(W*v.videoHeight/v.videoWidth));
  if(!pbcCanvas){pbcCanvas=document.createElement("canvas");}
  pbcCanvas.width=W;pbcCanvas.height=H;const cx=pbcCanvas.getContext("2d",{willReadFrequently:true});
  cx.drawImage(v,0,0,W,H);return pbCamMeasure(cx.getImageData(0,0,W,H).data,W,H);
}
function pbCamMeasure(px,W,H){
  const g=new Float32Array(W*H);for(let i=0,j=0;i<g.length;i++,j+=4)g[i]=.299*px[j]+.587*px[j+1]+.114*px[j+2];
  const B=8,bw=Math.floor(W/B),bh=Math.floor(H/B),N=bw*bh,sx=new Float32Array(N),sy=new Float32Array(N),weak=new Uint16Array(N),strong=new Uint16Array(N);
  for(let y=1;y<bh*B-1;y++)for(let x=1;x<bw*B-1;x++){const i=y*W+x,gx=Math.abs(g[i+1]-g[i-1]),gy=Math.abs(g[i+W]-g[i-W]),b=Math.floor(y/B)*bw+Math.floor(x/B);
    sx[b]+=gx;sy[b]+=gy;const m=gx+gy;if(m>16){weak[b]++;if(m>70)strong[b]++;}}
  /* bar block: strong gradient in one direction only (1 = vertical bars, 2 = horizontal bars) */
  const dir=new Uint8Array(N);
  for(let b=0;b<N;b++){const hi=Math.max(sx[b],sy[b]),lo=Math.min(sx[b],sy[b]);if(hi/(B*B)>6&&hi>2.5*(lo+B*B))dir[b]=sx[b]>=sy[b]?1:2;}
  const seen=new Uint8Array(N);let best=null;
  for(let b=0;b<N;b++){if(!dir[b]||seen[b])continue;const d=dir[b];
    const st=[b];seen[b]=1;let n=0,x0=1e9,x1=-1,y0=1e9,y1=-1,ws=0,ss=0;
    while(st.length){const c=st.pop(),cx=c%bw,cy=(c-cx)/bw;n++;ws+=weak[c];ss+=strong[c];x0=Math.min(x0,cx);x1=Math.max(x1,cx);y0=Math.min(y0,cy);y1=Math.max(y1,cy);
      for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){const nx=cx+dx,ny=cy+dy;if(nx<0||ny<0||nx>=bw||ny>=bh)continue;const k=ny*bw+nx;if(dir[k]===d&&!seen[k]){seen[k]=1;st.push(k);}}}
    if(!best||n>best.n)best={n,d,x0,x1,y0,y1,sharp:ss/Math.max(1,ws)};}
  let bars=false,len=0,thick=0,sharp=0,edge=false;
  if(best&&best.n>=6){
    /* count dark/light changes along the middle line across the bars */
    const v=best.d===1,a0=(v?best.x0:best.y0)*B,a1=(v?best.x1:best.y1)*B+B-1,mid=Math.round(((v?best.y0+best.y1:best.x0+best.x1)/2+.5)*B);
    let lo=255,hi=0;const at=t=>v?g[Math.min(H-1,mid)*W+Math.min(W-1,t)]:g[Math.min(H-1,t)*W+Math.min(W-1,mid)];
    for(let t=a0;t<=a1;t++){const q=at(t);if(q<lo)lo=q;if(q>hi)hi=q;}
    const thr=(lo+hi)/2,hyst=Math.max(8,(hi-lo)*.15);let flips=0,up=at(a0)>thr,last=a0;const runs=[];
    for(let t=a0;t<=a1;t++){const q=at(t);if((up&&q<thr-hyst)||(!up&&q>thr+hyst)){up=!up;flips++;runs.push(t-last);last=t;}}
    /* barcodes mix narrow and wide bars (Code 39: 1 and 3); blinds, fences and stripes are all one width */
    const rs=runs.slice(1).sort((p,q)=>p-q),mixed=rs.length>=6&&rs[Math.floor(rs.length*.85)]>=1.8*Math.max(1,rs[Math.floor(rs.length*.15)]);
    const span=v?(best.x1-best.x0+1):(best.y1-best.y0+1),cross=v?(best.y1-best.y0+1):(best.x1-best.x0+1);
    if(flips>=10&&mixed&&hi-lo>30&&cross>=2){bars=true;len=span/(v?bw:bh);thick=cross/(v?bh:bw);sharp=best.sharp;
      edge=v?(best.x0===0||best.x1===bw-1):(best.y0===0||best.y1===bh-1);}
  }
  let move=0;if(pbCam.prev&&pbCam.prev.length===g.length){let d=0;for(let i=0;i<g.length;i+=3)d+=Math.abs(g[i]-pbCam.prev[i]);move=d/(g.length/3);}
  pbCam.prev=g;
  return {bars,len,thick,sharp,edge,move,qr:!bars&&Date.now()-(pbCam.zxSeen||0)<1200};
}
function pbCamTip(m){
  if(!m||!(m.bars||m.qr))return "";
  if(m.move>14)return "Hold still";
  if(m.qr)return "Code seen. Hold still and keep it inside the box";
  if(m.edge||m.len>.85)return "Too close, move back a little";
  if(m.len<.3)return "Move closer";
  if(m.sharp<.22)return "Blurry: hold still, or move back a little so it can focus";
  return "";
}
function pbCamHint(t){
  let el=$("#scanHint");
  if(!el){const w=document.querySelector("#scanOverlay .scanwrap");if(!w)return;el=document.createElement("div");el.id="scanHint";el.className="scanhint";el.setAttribute("role","status");el.setAttribute("aria-live","polite");w.appendChild(el);}
  if(el.textContent!==t)el.textContent=t;el.classList.toggle("on",!!t);
}
function pbCamTick(){
  if(!$("#scanOverlay").classList.contains("show")){clearInterval(pbCam.timer);pbCam.timer=0;pbCamHint("");return;}
  if(Date.now()-pbCam.since<1200)return; /* give the reader a moment first */
  let t="";try{t=pbCamTip(pbCamLook($("#scanVideo")));}catch(_){}
  /* a tip shows only after the same one 3 times in a row (about 1 s); it goes after 3 empty looks */
  if(t===pbCam.last)pbCam.same++;else{pbCam.last=t;pbCam.same=0;}
  if(t&&pbCam.same>=2)pbCamHint(t);else if(!t&&pbCam.same>=2)pbCamHint("");
}
openScanner=(function(orig){return function(){const r=orig.apply(this,arguments);
  pbCam.prev=null;pbCam.last="";pbCam.same=0;pbCam.since=Date.now();pbCamHint("");
  clearInterval(pbCam.timer);pbCam.timer=setInterval(pbCamTick,300);return r;};})(openScanner);
document.addEventListener("visibilitychange",()=>{if(document.hidden&&$("#scanOverlay").classList.contains("show"))closeScanner();});
