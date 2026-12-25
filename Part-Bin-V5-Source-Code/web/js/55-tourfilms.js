/* =====================================================================
   Parts Bin, films for the What's New tour (4 Dec 2026, short version)
   ---------------------------------------------------------------------
   Each film is made from real pictures of the app (assets/tour, taken at
   1200 x 860 with sample parts), so it looks like the app and only shows
   things the app really does. A film plays for a few seconds, holds its
   last frame, then starts again. No floor, no caption strip: the slide's
   title and text sit under the picture.
   pbFilmArtCanvas is wrapped: keys listed in PBT are drawn here, all other
   keys still go to the original films.
   To retake the pictures keep the same size, or update the numbers below.
   ===================================================================== */
(function(){
  const W=1200,H=860,HOLD=3.5;
  const imgs={};
  function img(n){if(!imgs[n]){imgs[n]=new Image();imgs[n].src="assets/tour/"+n+".webp";if(imgs[n].decode)imgs[n].decode().catch(()=>{});}return imgs[n];}
  const clamp=x=>x<0?0:x>1?1:x;
  const lerp=(a,b,k)=>a+(b-a)*k;
  /* value of a list of [time, ...numbers] at time t, eased between neighbours */
  function track(list,t){
    let a=list[0];
    for(let i=1;i<list.length;i++){const b=list[i];if(t>=b[0]){a=b;continue;}
      if(t<=a[0])break;const k=ease((t-a[0])/(b[0]-a[0]));return a.slice(1).map((v,j)=>lerp(v,b[j+1],k));}
    return a.slice(1);
  }
  /* put the wanted rectangle of the picture in the middle of the canvas, never
     showing past the picture's edge unless the shapes leave no choice */
  function view(cw,ch,r){
    const s=Math.min(cw/r[2],ch/r[3]);
    const place=(size,full,mid)=>{const seen=size/s;if(seen>=full)return (seen-full)/2*s;return -Math.max(0,Math.min(full-seen,mid-seen/2))*s;};
    return {s,x:place(cw,W,r[0]+r[2]/2),y:place(ch,H,r[1]+r[3]/2)};
  }
  function pointer(c,x,y,k,press){
    c.save();c.translate(x,y);c.scale(k*(1-press*.15),k*(1-press*.15));
    c.beginPath();c.moveTo(0,0);c.lineTo(0,22);c.lineTo(6,17);c.lineTo(10,26);c.lineTo(15,24);c.lineTo(11,16);c.lineTo(18,15);c.closePath();
    c.fillStyle="#ffffff";c.fill();c.strokeStyle="#0b1220";c.lineWidth=1.8;c.lineJoin="round";c.stroke();c.restore();
  }

  const FULL=[0,0,W,H];
  const PBT={
    /* Dashboard: the ring fills, then a closer look at what needs attention */
    dash:{len:5,shots:[[0,"dash"]],
      cam:[[0,280,105,640,190],[1.7,280,105,640,190],[2.7,...FULL],[3.6,...FULL],[4.6,285,265,580,430]],
      paint(c,t){
        const e=easeOut((t-.25)/1.3);if(e>=1)return;
        c.strokeStyle="#272d36";c.lineWidth=15.6;c.beginPath();c.arc(363,191,40.2,-Math.PI/2+e*Math.PI*2,Math.PI*1.5);c.stroke();
      }},
    /* Find component: press the crosshair, the drawer stays lit */
    find:{len:5,shots:[[0,"list"],[1.85,"found"]],
      cam:[[0,...FULL],[.5,...FULL],[1.4,640,270,540,320],[1.9,640,270,540,320],[1.91,...FULL],[2.5,...FULL],[3.7,250,340,660,520]],
      mouse:[[0,900,640],[.4,900,640],[1.4,1081,429],[2.2,1081,429],[3.6,404,448]],clicks:[1.6]},
    /* a checklist inside one task, ticked step by step */
    steps:{len:5.4,shots:[[0,"steps0"],[1.3,"steps1"],[2,"steps2"],[2.7,"steps3"],[3.4,"steps4"],[4.1,"steps5"]],
      cam:[[0,700,420,500,360]],
      mouse:[[0,1130,740],[1.2,941,550],[1.45,941,550],[1.9,941,580],[2.15,941,580],[2.6,941,610],[2.85,941,610],[3.3,941,640],[3.55,941,640],[4,941,670],[4.4,941,670],[5.2,1100,750]],
      clicks:[1.2,1.9,2.6,3.3,4]},
    /* right-click a part */
    menu:{len:4,shots:[[0,"list"],[1.7,"menu"]],
      cam:[[0,...FULL],[.5,...FULL],[1.5,330,340,700,440],[2.1,330,340,700,440],[3,390,390,620,430]],
      mouse:[[0,900,700],[.4,900,700],[1.4,592,417],[2.3,592,417],[3.4,660,520]],clicks:[1.6]}
  };

  function draw(c,f,t){
    const cv=c.canvas,cw=cv.width,ch=cv.height;
    c.setTransform(1,0,0,1,0,0);c.fillStyle="#1a1e25";c.fillRect(0,0,cw,ch);
    /* a very slow drift, so even the held frames feel alive */
    const cam0=track(f.cam,t),dr=1+0.012*Math.sin(t*.55),cam1=[cam0[0]+cam0[2]*(1-1/dr)/2,cam0[1]+cam0[3]*(1-1/dr)/2,cam0[2]/dr,cam0[3]/dr];
    const v=view(cw,ch,cam1);
    c.setTransform(v.s,0,0,v.s,v.x,v.y);
    c.imageSmoothingEnabled=true;c.imageSmoothingQuality="high";
    let at=0;for(let i=0;i<f.shots.length;i++)if(t>=f.shots[i][0])at=i;
    const show=(i,a)=>{const m=img(f.shots[i][1]);if(!m.complete||!m.naturalWidth)return;c.globalAlpha=a;c.drawImage(m,0,0,W,H);c.globalAlpha=1;};
    const mix=at?clamp((t-f.shots[at][0])/.2):1;
    if(mix<1)show(at-1,1);
    show(at,mix);
    if(f.paint)f.paint(c,t);
    if(f.mouse){
      const p=track(f.mouse,t);
      /* a normal-sized pointer at any zoom; it fades out when the film is done */
      const k=Math.max(.6,Math.min(1.05,cw/(820*v.s))),fade=1-clamp((t-(f.len-.45))/.45);
      let press=0;(f.clicks||[]).forEach(q=>{const e=t-q;if(e>=0&&e<.45){const u=e/.45;press=Math.sin(Math.min(1,e/.24)*Math.PI);
        c.globalAlpha=(1-u)*.4;c.fillStyle="#3b82f6";c.beginPath();c.arc(p[0],p[1],(6+u*20)*k,0,Math.PI*2);c.fill();
        c.globalAlpha=1-u;c.strokeStyle="#3b82f6";c.lineWidth=2*k;c.stroke();c.globalAlpha=1;}});
      c.globalAlpha=fade;pointer(c,p[0],p[1],k,press);c.globalAlpha=1;
    }
  }

  const orig=pbFilmArtCanvas;
  pbFilmArtCanvas=function(canvas,k){
    const f=PBT[k];if(!f)return orig(canvas,k);
    f.shots.forEach(s=>img(s[1]));
    if(filmReduce()){
      const still=()=>filmRun(canvas,c=>draw(c,f,f.len));
      f.shots.forEach(s=>img(s[1]).addEventListener("load",still,{once:true}));
      return still();
    }
    /* the clock waits for the pictures, so nothing starts half loaded */
    let t0=null;
    return filmRun(canvas,(c,t)=>{
      const ready=f.shots.every(s=>img(s[1]).complete);
      if(!ready){draw(c,f,0);return;}
      if(t0==null)t0=t;
      const run=(t-t0)%(f.len+HOLD);
      draw(c,f,Math.min(run,f.len));
      /* a short fade where it starts over */
      const fade=t-t0>f.len?Math.max(0,1-(f.len+HOLD-run)/.25,t-t0>f.len+HOLD?1-run/.25:0):0;
      if(fade>0){c.setTransform(1,0,0,1,0,0);c.globalAlpha=fade;c.fillStyle="#1a1e25";c.fillRect(0,0,c.canvas.width,c.canvas.height);c.globalAlpha=1;}
    },true);
  };
  window.PB_TOUR_FILMS=PBT;
})();
