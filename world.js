// world.js: the new look of the world (designed 2026-12): grass and dirt, the ten rock layers of the shaft,
// the mountains, the trees, and the town's roads. A plain script (no build step, works from file://).
// index.html uses it when the new world is on (WNEW); everything here is built from code at load time.
// window.WORLD = { grassTex, dirtTex, layerTex, groundTint, farField, mountains, makeTree, forest, roadTex, ROADS, buildRoads }
(function(){
'use strict';
const T=window.THREE; if(!T) return;

// ---------- tileable noise ----------
function hash(x,y,s){ let h=(Math.imul(x|0,374761393)+Math.imul(y|0,668265263)+Math.imul(s|0,1442695041))|0; h=Math.imul(h^(h>>>13),1274126177); return ((h^(h>>>16))>>>0)/4294967296; }
// value noise that repeats every p (and py) cells; the random lattice for each size and seed is worked out once and kept
const LAT=new Map();
function lattice(p,py,s){ const k=p+py*4096+s*16777216; let L=LAT.get(k); if(!L){ L=new Float32Array(p*py); for(let y=0;y<py;y++) for(let x=0;x<p;x++) L[y*p+x]=hash(x,y,s); LAT.set(k,L); } return L; }
function vnoise(x,y,p,s,py){ py=py||p; const L=lattice(p,py,s);
  const xi=Math.floor(x), yi=Math.floor(y), xf=x-xi, yf=y-yi, u=xf*xf*(3-2*xf), v=yf*yf*(3-2*yf);
  const x0=((xi%p)+p)%p, y0=((yi%py)+py)%py, x1=x0+1===p?0:x0+1, y1=(y0+1===py?0:y0+1)*p, r0=y0*p;
  const a=L[r0+x0], b=L[r0+x1], c=L[y1+x0], d=L[y1+x1];
  return a+(b-a)*u+(c-a)*v+(a-b-c+d)*u*v; }
// fractal noise over one tile (u,v in 0..1), p cells across at the coarsest octave; py lets it stretch (streaks)
function fbm(u,v,p,oct,s,py){ py=py||p; let t=0,a=.5,n=0; for(let o=0;o<oct;o++){ t+=a*vnoise(u*p,v*py,p,s+o*31,py); n+=a; a*=.5; p*=2; py*=2; } return t/n; }
// cellular noise: jittered points on a p x py grid (tileable). Sets W.d1, W.d2 (in cells), W.id (0..1 per cell), W.dx/W.dy (offset to the nearest point)
const W={d1:0,d2:0,id:0,dx:0,dy:0}, PTS=new Map();
function points(p,py,s,jit){ const k=p+py*4096+s*16777216+Math.round(jit*100)*1.7e10; let P=PTS.get(k); if(!P){ P=new Float32Array(p*py*3);
  for(let y=0;y<py;y++) for(let x=0;x<p;x++){ const i=(y*p+x)*3; P[i]=.5+(hash(x,y,s)-.5)*jit; P[i+1]=.5+(hash(x,y,s+7)-.5)*jit; P[i+2]=hash(x,y,s+13); } PTS.set(k,P); } return P; }
function worley(u,v,p,s,jit,py){ py=py||p; jit=jit==null?.85:jit; const P=points(p,py,s,jit), x=u*p, y=v*py, xi=Math.floor(x), yi=Math.floor(y); let d1=9,d2=9,id=0,bx=0,by=0;
  for(let j=-1;j<=1;j++){ const cy=yi+j, wy=((cy%py)+py)%py; for(let i=-1;i<=1;i++){ const cx=xi+i, wx=((cx%p)+p)%p, q=(wy*p+wx)*3;
    const dx=cx+P[q]-x, dy=cy+P[q+1]-y, d=dx*dx+dy*dy;
    if(d<d1){ d2=d1; d1=d; id=P[q+2]; bx=dx; by=dy; } else if(d<d2) d2=d; } }
  W.d1=Math.sqrt(d1); W.d2=Math.sqrt(d2); W.id=id; W.dx=bx; W.dy=by; return W; }
const clamp=(x,a,b)=>x<a?a:x>b?b:x, sm=(a,b,x)=>{x=clamp((x-a)/(b-a),0,1);return x*x*(3-2*x);}, mix=(a,b,t)=>a+(b-a)*t;
const RGBC=new Map(), rgb=h=>{let a=RGBC.get(h); if(!a){ const c=new T.Color(h); a=[c.r,c.g,c.b]; RGBC.set(h,a); } return a;}; // colours are worked out once (never change the arrays it gives)
const mixc=(a,b,t)=>[mix(a[0],b[0],t),mix(a[1],b[1],t),mix(a[2],b[2],t)];
const mulc=(a,k)=>[a[0]*k,a[1]*k,a[2]*k];

// ---------- texture maker ----------
// fill(u,v,o) sets o.c=[r,g,b] (0..1, sRGB), o.h (height 0..1, for the bump map) and optionally o.e=[r,g,b] (glow)
// opts.async: hand back the texture at once (one flat colour) and paint it a few rows at a time in the background, so loading never stalls;
// a number there is its place in the queue (lower first, true = 10)
const JOBS=[]; let jobT=null;
function flushJobs(){ while(JOBS.length){ if(JOBS[0].step()) JOBS.shift(); } } /* for screenshots: finish every texture still being painted at once */
function runJobs(){ jobT=null; const t0=performance.now(); while(JOBS.length&&performance.now()-t0<14){ const j=JOBS[0]; if(j.step()) JOBS.shift(); } if(JOBS.length) jobT=setTimeout(runJobs,4); }
function makeTex(N,fill,opts){ opts=opts||{};
  const mk=()=>{const c=document.createElement('canvas');c.width=c.height=N;return c;};
  const cc=mk(), bc=mk(), gc=cc.getContext('2d'), gb=bc.getContext('2d'), ic=gc.createImageData(N,N), ib=gb.createImageData(N,N);
  let ec=null, ge=null, ie=null; if(opts.glow){ ec=mk(); ge=ec.getContext('2d'); ie=ge.createImageData(N,N); }
  const o={c:[0,0,0],h:.5,e:null}, gr=opts.grain||.03;
  const row=y=>{ for(let x=0;x<N;x++){ o.e=null; fill(x/N,y/N,o); const k=(y*N+x)*4, g=(Math.random()-.5)*gr;
    ic.data[k]=clamp(o.c[0]+g,0,1)*255; ic.data[k+1]=clamp(o.c[1]+g,0,1)*255; ic.data[k+2]=clamp(o.c[2]+g,0,1)*255; ic.data[k+3]=255;
    const hb=clamp(o.h,0,1)*255; ib.data[k]=ib.data[k+1]=ib.data[k+2]=hb; ib.data[k+3]=255;
    if(ie){ const e=o.e||[0,0,0]; ie.data[k]=clamp(e[0],0,1)*255; ie.data[k+1]=clamp(e[1],0,1)*255; ie.data[k+2]=clamp(e[2],0,1)*255; ie.data[k+3]=255; } } };
  const tex=c=>{const t=new T.CanvasTexture(c);t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=WORLD.aniso||4;return t;};
  const t=tex(cc); t.colorSpace=T.SRGBColorSpace; t.userData={bump:tex(bc)}; if(ec){ const e=tex(ec); e.colorSpace=T.SRGBColorSpace; t.userData.emis=e; }
  const finish=()=>{ gc.putImageData(ic,0,0); gb.putImageData(ib,0,0); if(ie) ge.putImageData(ie,0,0); if(opts.after) opts.after(gc,gb,N);
    t.needsUpdate=true; t.userData.bump.needsUpdate=true; if(ec) t.userData.emis.needsUpdate=true; t.userData.ready=true; };
  if(!opts.async){ for(let y=0;y<N;y++) row(y); finish(); return t; }
  // meanwhile: the texture's average colour (from a few samples), no bumps
  let r=0,g=0,b=0,e0=0,e1=0,e2=0; for(let i=0;i<16;i++){ o.e=null; fill((i%4+.5)/4,((i>>2)+.5)/4,o); r+=o.c[0]; g+=o.c[1]; b+=o.c[2]; if(o.e){e0+=o.e[0];e1+=o.e[1];e2+=o.e[2];} }
  const css=(a,b2,c)=>`rgb(${clamp(a/16,0,1)*255|0},${clamp(b2/16,0,1)*255|0},${clamp(c/16,0,1)*255|0})`;
  gc.fillStyle=css(r,g,b); gc.fillRect(0,0,N,N); gb.fillStyle='#808080'; gb.fillRect(0,0,N,N); if(ge){ ge.fillStyle=css(e0,e1,e2); ge.fillRect(0,0,N,N); }
  let y=0; const pri=typeof opts.async==='number'?opts.async:10, job={pri,step:()=>{ row(y++); if(y<N) return false; finish(); return true; }};
  let at=JOBS.findIndex(j=>j.pri>pri); if(at<0) at=JOBS.length; JOBS.splice(at,0,job); if(!jobT) jobT=setTimeout(runJobs,0); // lower pri goes first
  return t; }

// ---------- grass ----------
function grassTex(N,async){ const G1=rgb('#3f7a2a'), G2=rgb('#5d9a36'), G3=rgb('#86b04a'), DRY=rgb('#a3a85a'), CL=rgb('#2f6a26'), SOIL=rgb('#5a4a2c');
  return makeTex(N,(u,v,o)=>{ const n=fbm(u,v,4,4,11), m=fbm(u,v,16,3,12), f=fbm(u,v,64,2,13);
    let c=mixc(G1,G2,sm(.3,.7,n)); c=mixc(c,G3,sm(.55,.8,m)*.55); c=mixc(c,DRY,sm(.68,.85,fbm(u,v,3,3,14))*.35);
    worley(u,v,22,15,.9); if(W.id<.22&&W.d1<.42){ const k=1-W.d1/.42; c=mixc(c,CL,.55*sm(0,.4,k)); } // clover clumps
    if(fbm(u,v,8,3,16)>.74&&f>.5) c=mixc(c,SOIL,.35); // thin bare spots
    c=mulc(c,.86+.28*f); o.c=c; o.h=.35+.4*f+.25*m; },
  {grain:.05, after:(g,gb,N)=>{ // blades: short strokes in light and dark greens, wrapped round the edges so the tile still repeats
    g.lineCap='round'; const R=Math.random, cols=['rgba(35,80,22,.5)','rgba(140,190,80,.45)','rgba(200,215,120,.35)'], paths=[];
    for(let c=0;c<3;c++) for(let w=0;w<3;w++) paths.push(new Path2D()); // one path per colour and thickness: a few big strokes instead of thousands of small ones
    for(let i=0;i<N*N/45;i++){ const x=R()*N, y=R()*N, l=(3+R()*8)*N/512, a=-Math.PI/2+(R()-.5)*1.1, x2=x+Math.cos(a)*l, y2=y+Math.sin(a)*l, k=R(), P=paths[(k<.4?0:k<.8?1:2)*3+(R()*3|0)];
      for(const ox of [-N,0,N]) for(const oy of [-N,0,N]){ if(x+ox<-20||x+ox>N+20||y+oy<-20||y+oy>N+20) continue; P.moveTo(x+ox,y+oy); P.lineTo(x2+ox,y2+oy); } }
    paths.forEach((P,i)=>{ g.strokeStyle=cols[i/3|0]; g.lineWidth=(.9+(i%3)*.55)*N/512; g.stroke(P); });
    gb.drawImage(g.canvas,0,0); },async}); }
// ---------- trampled dirt by the hole ----------
function dirtTex(N,async){ const D1=rgb('#6a4d32'), D2=rgb('#4e3722'), D3=rgb('#8a6a48'), PB=rgb('#8f877a');
  return makeTex(N,(u,v,o)=>{ const n=fbm(u,v,6,5,21), f=fbm(u,v,48,2,22); let c=mixc(D2,D1,sm(.25,.75,n)); c=mixc(c,D3,sm(.6,.85,fbm(u,v,12,3,23))*.6); let h=.4+.3*n+.2*f;
    worley(u,v,18,24,.9); if(W.id<.45){ const r=.18+.2*hash(W.id*1e4|0,1,25); if(W.d1<r){ const k=Math.sqrt(1-(W.d1/r)**2); c=mixc(c,mulc(PB,.7+.5*W.id+.25*(-W.dx-W.dy)),.9); h=.6+.4*k; } }
    worley(u,v,60,26,.9); if(W.id<.3&&W.d1<.25){ c=mulc(c,1.12); h+=.1; }
    o.c=mulc(c,.85+.3*f); o.h=h; },{grain:.06,async}); }

// ---------- the ten rock layers ----------
// each layer has its own look; c1/c2 are the layer colours from core.js so the HUD colours still match
const LN=!/[#&]layers=old/.test(location.hash); /* layer look batch 1 (default since 2026-12-17; #layers=old for the old look) */
function layerTex(i,L,N,async){
  const C1=rgb(L.c1), C2=rgb(L.c2), o2=(a)=>a;
  const F=[
  // 0 Topsoil: dark crumbly earth in small clods, half-buried stones of all sizes and a few thin roots
  (u,v,o)=>{ const n=fbm(u,v,6,5,101), f=fbm(u,v,40,3,102); let c=mixc(mulc(C2,.7),mulc(C1,1.08),sm(.2,.8,n)); let h=.3+.25*n;
    worley(u,v,36,106,.9); const cl=1-W.d1/.75; c=mulc(c,.78+.32*clamp(cl,0,1)+.12*(-W.dx-W.dy)); h+=.25*clamp(cl,0,1); // crumbs
    c=mulc(c,.9+.2*f);
    const r=Math.abs(fbm(u,v,3,4,103)-.5), rk=fbm(u,v,4,2,107); if(r<.005&&rk>.58){ c=mixc(c,rgb('#5e4330'),.6); h+=.1; }
    worley(u,v,11,105,.95); if(W.id<.2){ const rr=(.12+.3*W.id/.2)*(.8+.4*fbm(u,v,40,2,108)); if(W.d1<rr){ const k=Math.sqrt(1-(W.d1/rr)**2); c=mixc(c,mulc(rgb(['#7f776c','#8a6d4f','#6d675f','#9a8c78'][(W.id*13)|0&3]),.42+.33*k+.18*(-W.dx-W.dy)/rr*k),clamp(k*3,0,1)*.9); h=.5+.45*k; } else if(W.d1<rr*1.25) c=mulc(c,.75); }
    o.c=c; o.h=h; },
  // 1 Clay: smooth, sticky streaks, a few drying cracks and pale grit
  (u,v,o)=>{ const s=fbm(u,v,3,4,111), n=fbm(u,v,8,4,112); let c=mixc(C2,mulc(C1,1.06),sm(.3,.7,s*.65+n*.35)); c=mixc(c,rgb('#c98a5c'),sm(.6,.78,fbm(u,v,4,3,113))*.3);
    const sc=Math.abs(((u*9+v*4+.25*fbm(u,v,4,2,119))%1)-.5), sp=sm(.5,.66,fbm(u,v,2,3,120)); if(sc<.05&&sp>0){ const k=sp*(1-sc/.05); c=mulc(c,1-.14*k); } // spade scrapes
    let h=.45+.2*s+.15*n-(sc<.05?.12*sp:0); worley(u,v,5,114,.9); const ck=sm(.68,.78,fbm(u,v,3,3,115)), e=W.d2-W.d1; if(ck>0&&e<.012){ c=mulc(c,1-.25*ck*(1-e/.012)); h=.45-.25*ck; } // a few fine drying cracks, in patches
    if(hash(u*N|0,v*N|0,116)<.004){ c=mixc(c,[1,.95,.85],.6); } o.c=mulc(c,.92+.12*fbm(u,v,64,2,117)); o.h=h; },
  // 2 Gravel: a bed of rounded pebbles in greys, tans and rust, with sand in between
  (u,v,o)=>{ let c=mulc(C2,.6+.3*fbm(u,v,40,2,121)), h=.2; const pal=['#8f8a80','#6f6a63','#a39985','#7f6650','#99958d','#5f5b55','#94785c'];
    c=mixc(c,rgb('#8a7b62'),.35);
    for(const [p,s,rr] of [[26,123,.4],[13,122,.44]]){ worley(u,v,p,s,.8); const r=rr*(.8+.25*hash(W.id*1e5|0,2,s)); const gap=W.d2-W.d1; if(W.d1<r&&gap>.06&&hash(W.id*1e5|0,5,s)<(p===13?.55:.75)){ const k=Math.sqrt(1-(W.d1/r)**2)*sm(.06,.16,gap);
      c=mulc(rgb(pal[(W.id*pal.length)|0]),.62+.38*k+.25*(-W.dx-W.dy)/r*k); c=mulc(c,.9+.2*fbm(u,v,80,1,124)); h=.4+.6*k*(p===13?1:.7); } }
    const gl=c[0]*.3+c[1]*.59+c[2]*.11; c=mixc(c,[gl,gl,gl],.3); o.c=c; o.h=h; },
  // 3 Limestone: pale beds of rock with thin dark seams, little pits and a few spiral shell fossils
  (u,v,o)=>{ const w=fbm(u,v,3,3,131)*.9, b=v*7+w, f=b-Math.floor(b); let c=mixc(C2,mulc(C1,1.07),.5+.5*Math.sin(Math.floor(b)*2.7)); c=mixc(c,rgb('#e8e0c8'),sm(.6,.9,fbm(u,v,8,3,132))*.35);
    let h=.5+.2*fbm(u,v,24,3,133); if(f<.035){ c=mulc(c,.8); h=.25; }
    worley(u,v,48,134,.9); if(W.id<.12&&W.d1<.2){ c=mulc(c,.85+.15*W.d1/.2); h-=.15; }
    worley(u,v,5,135,.6); if(W.id<.1&&W.d1<.22){ const a=Math.atan2(W.dy,W.dx), r=W.d1/.22, sp=(r*3-(a/6.283))%1, ridge=Math.abs(((sp+1)%1)-.5), k=sm(1,.7,r); c=mixc(c,rgb('#efe6cc'),.3*k); if(ridge<.1){ c=mulc(c,1-.18*k); h=.5+.2*k; } } // the odd shell fossil
    o.c=mulc(c,.94+.1*fbm(u,v,90,1,136)); o.h=h; },
  // 4 Granite: a fine speckle of crystals: pink feldspar, glassy grey quartz and a little black mica, with a few hairline joints
  (u,v,o)=>{ worley(u,v,90,141,.95); const id=W.id, e=W.d2-W.d1, t=hash(id*1e5|0,3,1); let c, h=.55;
    if(id<.11){ c=mulc(rgb('#2e2a28'),.8+.4*t); h=.42; } else if(id<.38){ c=mulc(rgb('#c9c4bd'),.72+.3*t); h=.62; } else c=mulc(mixc(C1,C2,hash(id*1e5|0,3,3)),.9+.25*t);
    c=mulc(c,.82+.25*sm(0,.35,e)); worley(u,v,150,145,.95); c=mulc(c,.94+.12*W.id);
    const j=Math.abs(fbm(u,v,2,4,142)-.5); if(j<.004){ c=mulc(c,.5); h=.1; }
    c=mixc(c,mulc(C2,.9),.18+.22*fbm(u,v,4,3,143)); c=mixc(c,mulc(mixc(C1,C2,.5),.95),.12); o.c=c; o.h=h+.15*fbm(u,v,30,2,144); },
  // 5 Basalt: dark, tall columns split by deep joints, rough faces with a few gas bubbles
  (u,v,o)=>{ worley(u,v,9,151,.6,3); const e=W.d2-W.d1, id=W.id, f=fbm(u,v,24,4,152); let c=mulc(mixc(C2,C1,.3+.6*id),1.05+.5*f); c=mixc(c,rgb('#4d5361'),.22); let h=.55+.3*f+.15*(W.dx);
    if(e<.07){ const k=1-e/.07; c=mulc(c,1-.8*k*k); h=.55-.5*k; } else if(e<.11) c=mulc(c,1.15);
    const cr=Math.abs(fbm(u,v,6,3,155,2)-.5); if(cr<.006){ c=mulc(c,.55); h-=.2; } // the cracks across each column
    worley(u,v,28,154,.9); if(W.id<.07&&W.d1<.2){ const k=1-W.d1/.22; c=mulc(c,.45+.3*(1-k)+.25*W.dy); h-=.3*k; }
    o.c=c; o.h=h; },
  // 6 Upper mantle: dark red rock with green olivine grains and thin glowing cracks
  (u,v,o)=>{ let c=mulc(mixc(C2,rgb('#5a2a1c'),.45),.75+.4*fbm(u,v,8,4,161)), h=.5+.3*fbm(u,v,24,3,162);
    worley(u,v,34,163,.9); if(W.id<.25&&W.d1<.3){ c=mixc(c,rgb('#6f8a3a'),.7); h+=.1; }
    worley(u+(fbm(u,v,4,3,166)-.5)*.18,v+(fbm(u,v,4,3,167)-.5)*.18,6,164,.9); const e=W.d2-W.d1, ck=sm(.04,0,e); c=mulc(c,1-.45*ck); const g=ck*sm(.42,.62,fbm(u,v,3,3,165))*(.6+.4*fbm(u,v,12,2,168)); if(g>0){ const hot=mixc(rgb('#ff5a14'),rgb('#ffc040'),g); c=mixc(c,hot,g); h-=.4*g; o.e=mulc(hot,g); }
    o.c=c; o.h=h; },
  // 7 Lower mantle: hot crust plates with wide glowing seams and pools of molten rock
  (u,v,o)=>{ worley(u+(fbm(u,v,3,3,176)-.5)*.22,v+(fbm(u,v,3,3,177)-.5)*.22,5,171,.9); const e=W.d2-W.d1; let c=mulc(mixc(rgb('#5a2412'),C2,.4+.4*W.id),.7+.4*fbm(u,v,20,3,172)), h=.6+.2*fbm(u,v,30,2,173);
    const pool=sm(.7,.8,fbm(u,v,3,4,174))*.85, seam=sm(.03+.09*fbm(u,v,6,2,178),0,e)*sm(.3,.55,fbm(u,v,3,3,179)), g=Math.max(seam,pool)*(.6+.4*fbm(u,v,10,3,175)); c=mulc(c,1-.4*sm(.05,0,e)*(1-seam));
    if(g>0){ const hot=mixc(rgb('#ff4a10'),rgb('#ffd060'),g*g); c=mixc(c,hot,g); h-=.5*g; o.e=mulc(hot,g); } o.c=c; o.h=h; },
  // 8 Outer core: liquid iron, a dark red-hot skin with a soft sheen, slowly swirling sideways, with glowing streams flowing along it
  (u,v,o)=>{ const q=fbm(u,v,3,4,181), w=fbm(u,v,3,4,186,5), n=fbm(u+q*.35,v+w*.2,3,5,183), f=fbm(u+q*.25+n*.15,v+w*.3,3,5,187,6);
    let c=mixc(rgb('#3a160c'),rgb('#7a3014'),sm(.25,.8,n)); c=mulc(c,.8+.4*f); let h=.55+.2*n+.1*f;
    const sf=fbm(u+q*.3,v+w*.08+n*.05,2,4,188,8), g=sm(.045,0,Math.abs(sf-.5))*sm(.3,.6,fbm(u,v,3,3,184)); // streams: a sideways-stretched noise's middle line
    if(g>0){ const hot=mixc(rgb('#d0460c'),rgb('#ffb04a'),g*g); c=mixc(c,hot,g); h-=.25*g; o.e=mulc(hot,g); }
    else o.e=mulc(c,.12);
    o.c=c; o.h=h; },
  // 9 Inner core: a solid ball of iron crystals, white-hot gold, every facet catching the light differently
  (u,v,o)=>{ worley(u+(fbm(u,v,3,3,193)-.5)*.15,v+(fbm(u,v,3,3,194)-.5)*.15,6,191,.9); const e=W.d2-W.d1, id=W.id, sh=.6+.4*hash(id*1e5|0,4,1)+.25*(W.dx*Math.cos(id*30)+W.dy*Math.sin(id*30));
    let c=mulc(mixc(C2,rgb('#fff6d0'),.35+.4*hash(id*1e5|0,4,2)),sh); let h=.5+.4*sh;
    if(e<.03){ c=mixc(c,[1,.97,.85],.25*(1-e/.03)); h=.95-4*e; } worley(u,v,40,192,.9); if(W.id<.05&&W.d1<.1){ c=[1,1,.95]; }
    o.c=mulc(c,.92); o.h=h; o.e=mulc(c,e<.03?.55:.22+.12*sh); },
  ];
  // layer look batch 1 (2026-12-17, default; #layers=old to compare; LN): new recipes for the four plainest layers
  if(LN) Object.assign(F,{
  // 1 Clay: wavy beds of orange and brick-red clay with blue-grey bands, wet streaks running down, pale grit lumps and patches of drying cracks
  1:(u,v,o)=>{ const w=fbm(u,v,3,4,211)-.5, b=v*7+w*3.2+.6*(fbm(u,v,8,2,212)-.5)+.8*Math.sin(v*6.2832*2+w*4), f=b-Math.floor(b), bi=((Math.floor(b)%7)+7)%7, t0=hash(bi,3,213), t1=hash((bi+1)%7,3,213), tone=mix(t0,t1,sm(.75,1,f));
    let c=mixc(rgb('#8f5232'),rgb('#c98858'),.25+.65*tone); c=mixc(c,rgb('#8a8080'),.3*sm(.2,.06,tone)); c=mixc(c,rgb('#d09060'),.35*sm(.6,.95,tone));
    c=mixc(c,rgb('#7a4a30'),.25*sm(.45,.8,fbm(u,v,4,3,219))); const st=fbm(u,v,24,3,214); c=mulc(c,.92+.14*st);
    const wt=sm(.66,.82,fbm(u+.3*w,v,7,3,215,3)); c=mulc(c,1-.15*wt); let h=.5+.12*st+.06*sm(.75,1,f)-.06*wt;
    worley(u,v,22,216,.9); if(W.id<.06&&W.d1<.25){ const k=1-W.d1/.25; c=mixc(c,rgb('#dcb48c'),.6*k); h+=.2*k; }
    worley(u,v,7,217,.9); const e=W.d2-W.d1, ck=sm(.6,.72,fbm(u,v,3,3,218))*(1-wt); if(ck>0&&e<.02){ const k=ck*(1-e/.02); c=mulc(c,1-.5*k); h-=.3*k; }
    o.c=c; o.h=h; },
  // 4 Granite: a coarse, clear speckle: pink feldspar, milky quartz and black mica crystals with dark grain edges, a few hairline joints
  4:(u,v,o)=>{ worley(u,v,56,241,.95); const id=W.id, e=W.d2-W.d1, t=hash(id*1e5|0,3,1), dd=W.dx-W.dy; let c, h;
    if(id<.1){ c=mulc(rgb('#3a3432'),.8+.4*t); h=.45; } else if(id<.4){ c=mulc(rgb('#cfc8c0'),.8+.2*t); h=.65; } else { c=mulc(mixc(rgb('#c99a8c'),rgb('#a87268'),t),.9+.2*hash(id*1e5|0,3,5)); h=.55; }
    c=mixc(c,rgb('#a8888a'),.3); c=mulc(c,.86+.2*sm(0,.25,e)+.06*dd); worley(u,v,110,245,.95); c=mulc(c,.9+.18*W.id);
    c=mixc(c,rgb('#9a8a86'),.15*sm(.5,.8,fbm(u,v,3,3,243)));
    const j=Math.abs(fbm(u,v,2,4,242)-.5); if(j<.003){ c=mulc(c,.45); h=.1; }
    o.c=c; o.h=h+.15*fbm(u,v,30,2,244); },
  // 7 Lower mantle: a few big dark crust plates, wrinkled, split by glowing seams of changing width with charred edges, and the odd big pool of melt
  7:(u,v,o)=>{ const qx=fbm(u,v,2,4,271)-.5, qy=fbm(u,v,2,4,272)-.5; worley(u+qx*.35,v+qy*.35,3,273,.95); const e=W.d2-W.d1, id=W.id, n=fbm(u,v,12,4,274), r=fbm(u,v,40,2,275);
    let c=mulc(mixc(rgb('#3a1408'),rgb('#6e2a12'),.3+.5*id),.7+.5*n*(.8+.3*r)), h=.55+.25*n;
    const wr=Math.abs(fbm(u,v,6,3,276,4)-.5); c=mulc(c,.85+.3*sm(0,.08,wr));
    const sw=.025+.07*sm(.3,.8,fbm(u,v,3,3,277)), seam=sm(sw,0,e), pool=sm(.68,.8,fbm(u+qy*.3,v+qx*.3,2,4,278));
    const g=Math.max(seam*(.65+.35*fbm(u,v,8,2,279)),pool)*(.8+.25*fbm(u,v,14,2,280)); c=mulc(c,1-.5*sm(sw*2.5,0,e)*(1-seam));
    if(g>0){ const hot=mixc(rgb('#ff3a08'),rgb('#ffd070'),g*g*g); c=mixc(c,hot,g); h-=.5*g; o.e=mulc(hot,g); }
    o.c=c; o.h=h; },
  // 9 Inner core: white-hot solid iron: broad swirls of gold and deep orange, a fine glint of tiny crystal facets, and bright fissures glowing through
  9:(u,v,o)=>{ const q=fbm(u,v,2,4,291)-.5, w=fbm(u,v,2,4,292)-.5, n=fbm(u+q*.5,v+w*.5,3,5,295), m=fbm(u+n*.2,v,6,3,296);
    let c=mixc(rgb('#b85410'),rgb('#ffc850'),sm(.25,.75,n)); c=mixc(c,rgb('#fff0b8'),.5*sm(.62,.85,n)); c=mulc(c,.88+.2*m);
    worley(u,v,70,293,.95); c=mulc(c,.9+.2*hash(W.id*1e5|0,4,1)); // tiny crystal facets catching the light
    const fz=Math.abs(fbm(u+q*.3,v+w*.3,4,4,294)-.5), fis=sm(.014,0,fz)*sm(.4,.65,fbm(u,v,3,3,297)); c=mixc(c,rgb('#ffe49a'),.8*fis);
    o.c=c; o.h=.5+.25*n-.3*fis; o.e=mulc(c,.22+.3*sm(.55,.85,n)+.6*fis); } });
  return makeTex(N,F[i],{glow:i>=6||(LN&&i===9),grain:i>=8?.02:.04,async}); }

// ---------- the ground's big patches (vertex colours so the grass tile never shows as a repeating pattern) ----------
function groundTint(x,z,out){ const n=fbm(x/260+.5,z/260+.5,6,4,301), m=fbm(x/90+.5,z/90+.5,6,3,302);
  const k=.84+.3*n; out.setRGB(k*(.97+.08*m),k*(1+.04*(n-.5)),k*(.92-.06*m)); return out; }

// ---------- far field: rolling ground from the town out to the foot of the mountains ----------
const SUN=new T.Vector3(30,45,20).normalize();
function farHeight(x,z){ const r=Math.hypot(x,z), a=Math.atan2(z,x);
  if(WORLD.hills){ // new look (index.html, the default; off with #look=old): gentle rolling hills and dips start just past the town ground (60 m) and grow outwards
    const k=sm(60,82,r); if(k<=0) return 0;
    const roll=fbm(x/150+.5,z/150+.5,4,4,403)-.5, swell=fbm(x/70+.5,z/70+.5,4,3,404)-.5;
    return k*(1.2+10*roll+3.5*swell*sm(60,110,r))+sm(90,170,r)*(5+9*fbm(a/6.2832+.5,r/400,8,4,401)+6*sm(130,180,r)*fbm(a/6.2832+.5,.3,16,3,402)); }
  const k=sm(64,120,r); if(k<=0) return 0;
  return k*(2+9*fbm(a/6.2832+.5,r/400,8,4,401)+5*sm(120,175,r)*fbm(a/6.2832+.5,.3,16,3,402)); }
function farField(grassMat,seg){ seg=seg||160; const R0=58, R1=200, NR=36, pos=[], col=[], uv=[], idx=[], c=new T.Color();
  for(let j=0;j<=NR;j++){ const r=R0+(R1-R0)*Math.pow(j/NR,1.6); for(let i=0;i<=seg;i++){ const a=i/seg*Math.PI*2, x=Math.cos(a)*r, z=Math.sin(a)*r, y=farHeight(x,z)-(j===0?.02:0);
    pos.push(x,y,z); uv.push(x*.2,z*.2); groundTint(x,z,c); const dark=sm(70,160,r)*.15; col.push(c.r*(1-dark),c.g*(1-dark*.6),c.b*(1-dark)); } }
  for(let j=0;j<NR;j++) for(let i=0;i<seg;i++){ const a=j*(seg+1)+i, b=a+1, cc=a+seg+1, d=cc+1; idx.push(a,b,cc,b,d,cc); }
  const g=new T.BufferGeometry(); g.setAttribute('position',new T.Float32BufferAttribute(pos,3)); g.setAttribute('uv',new T.Float32BufferAttribute(uv,2)); g.setAttribute('color',new T.Float32BufferAttribute(col,3)); g.setIndex(idx); g.computeVertexNormals();
  const m=new T.Mesh(g,grassMat); m.receiveShadow=true; return m; }

// ---------- mountains: a ring of peaks round the valley, with forests on the lower slopes, bare rock and snow on top ----------
// drawn with their own light and haze (not the scene fog, which would hide them completely at this distance)
function mountains(fogColor,hi){
  const grp=new T.Group();
  const ridge=(a,s,oct,sd)=>{ let t=0,amp=.5,n=0,p=7; for(let o=0;o<oct;o++){ const v=1-Math.abs(2*vnoise(a*p,s*p*.6+o*3.1,p,sd+o*7)-1); t+=amp*v*v*(o?t*1.6+.25:1); n+=amp; amp*=.5; p*=2; } return clamp(t/n*1.25,0,1); };
  const band=(R0,R1,NR,NS,hMax,seed,far)=>{ const pos=[],idx=[];
    for(let j=0;j<=NR;j++){ const t=j/NR, r=R0+(R1-R0)*t; for(let i=0;i<=NS;i++){ const a=i/NS, th=a*Math.PI*2;
      const big=fbm(a,seed*.37,4,3,511+seed), env=Math.pow(Math.sin(Math.PI*Math.min(1,t*(far?1.1:1.35))),.7), pk=Math.pow(ridge(a+seed*.13,t*1.6+seed,(hi?6:5)+(WORLD.hills?1:0),501+seed*11),1.5);
      let h=hMax*env*(.18+.82*big*big)*(.2+.8*pk); if(!far) h=h*sm(0,.2,t)-2;
      pos.push(Math.cos(th)*r,h,Math.sin(th)*r); } }
    for(let j=0;j<NR;j++) for(let i=0;i<NS;i++){ const a=j*(NS+1)+i, b=a+1, c=a+NS+1, d=c+1; idx.push(a,b,c,b,d,c); }
    const SM=!!WORLD.hills; // new look: smooth slopes, coloured per corner (the classic look keeps flat facets, like the trees)
    if(SM&&PM) return paintBand(pos,idx,hMax,far);
    let g=new T.BufferGeometry(); g.setAttribute('position',new T.Float32BufferAttribute(pos,3)); g.setIndex(idx); if(!SM) g=g.toNonIndexed(); g.computeVertexNormals();
    const P=g.attributes.position, Nn=g.attributes.normal, C=new T.Float32BufferAttribute(new Float32Array(P.count*3),3); g.setAttribute('color',C);
    const GR=rgb('#5b9440'), FO=rgb('#2a5530'), RK=rgb('#8f8578'), RK2=rgb('#5a524b'), SN=rgb('#f6f8fc'), lin=a=>a.map(x=>Math.pow(x,2.2));
    for(let k=0;k<P.count;k+=SM?1:3){ // one colour per facet (per corner when smooth), from its middle: meadows and forest low down, bare rock higher and on steep faces, snow on the tops
      const x=SM?P.getX(k):(P.getX(k)+P.getX(k+1)+P.getX(k+2))/3, y=SM?P.getY(k):(P.getY(k)+P.getY(k+1)+P.getY(k+2))/3, z=SM?P.getZ(k):(P.getZ(k)+P.getZ(k+1)+P.getZ(k+2))/3, ny=Nn.getY(k), a=Math.atan2(z,x)/6.2832+.5, n=fbm(a,y/200+.5,24,3,521), j=hash(k,7,531)*.08-.04;
      let c=mixc(GR,FO,sm(2,14,y+n*12)); const rock=Math.max(sm(48,70,y+n*28),sm(.4,.2,ny)*sm(28,50,y)); c=mixc(c,mixc(RK,RK2,sm(.3,.7,n)),rock);
      const snow=sm(62,74,y+n*26)*sm(.08,.3,ny); c=mixc(c,SN,snow); c=lin(c.map(v=>v+j));
      const lit=.28+1.0*Math.max(0,Nn.getX(k)*SUN.x+ny*SUN.y+Nn.getZ(k)*SUN.z); for(let q=0;q<(SM?1:3);q++) C.setXYZ(k+q,c[0]*lit,c[1]*lit,c[2]*lit); }
    const m=new T.Mesh(g,new T.ShaderMaterial({vertexColors:true,fog:false,uniforms:{haze:{value:fogColor},far:{value:far?1:0}},
      defines:SM?{SMOOTH:''}:{},
      vertexShader:'varying vec3 vC,vP;varying float vH;uniform float far;void main(){vC=color;vP=position;float d=length(position.xz);vH=clamp(mix(.32,.58,far)-position.y/mix(260.,380.,far)+(d-170.)/1100.,mix(.08,.32,far),.8);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
      fragmentShader:'uniform vec3 haze;varying vec3 vC,vP;varying float vH;\n#ifdef SMOOTH\nfloat hn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);float a=fract(sin(dot(i,vec2(127.1,311.7)))*43758.5),b=fract(sin(dot(i+vec2(1,0),vec2(127.1,311.7)))*43758.5),c=fract(sin(dot(i+vec2(0,1),vec2(127.1,311.7)))*43758.5),d=fract(sin(dot(i+1.,vec2(127.1,311.7)))*43758.5);return mix(mix(a,b,f.x),mix(c,d,f.x),f.y);}\nfloat gl(vec2 p){return hn(p)*.5+hn(p*2.3+3.1)*.3+hn(p*5.3+7.7)*.2;}\n#endif\nvoid main(){vec3 c=vC;\n#ifdef SMOOTH\n/* rock gullies running down the slopes and a fine grain, so smooth slopes still read as rock and the snow breaks up */ float g=gl(vec2(vP.x/5.,vP.y/26.))*.5+gl(vec2(vP.z/5.,vP.y/26.)+9.)*.5, d=hn(vP.xz/2.+vP.y/3.)*.5+hn(vP.zx/.9)*.5; c*=(.62+.7*g)*(.88+.24*d);\n#endif\ngl_FragColor=vec4(mix(c,haze,vH),1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}'}));
    m.frustumCulled=false; return m; };
  // painted mountains (default since 2026-12-16, the designer approved; #mtn=old gives the 2026-12-09 ones): base colour per corner, lit in the shader in soft toon
  // steps with cool blue-violet shadows, crisp snow caps on the gentle tops, rock on the steep faces, and a sky-blue haze that fades each range
  const PM=!/[#&]mtn=old/.test(location.hash);
  const paintBand=(pos,idx,hMax,far)=>{ const g=new T.BufferGeometry(); g.setAttribute('position',new T.Float32BufferAttribute(pos,3)); g.setIndex(idx); g.computeVertexNormals();
    const P=g.attributes.position, Nn=g.attributes.normal, C=new T.Float32BufferAttribute(new Float32Array(P.count*3),3); g.setAttribute('color',C);
    const MD=rgb('#7fb85a'), FO=rgb('#4f9150'), FD=rgb('#3a7447'), RK=rgb('#ab9f98'), RK2=rgb('#7c7b86'), SN=rgb('#ffffff'), lin=a=>a.map(x=>Math.pow(Math.max(0,x),2.2));
    for(let k=0;k<P.count;k++){ const x=P.getX(k), y=P.getY(k), z=P.getZ(k), ny=Nn.getY(k), a=Math.atan2(z,x)/6.2832+.5, n=fbm(a,y/200+.5,24,3,521), n2=fbm(a,y/90+.5,60,2,522), hy=y/hMax;
      let c=mixc(MD,mixc(FO,FD,n2),sm(.04,.16,hy+n*.08)); // meadow at the foot, forest above
      const rock=Math.max(far?sm(.38,.52,hy+n*.16):sm(.3,.42,hy+n*.16),sm(.62,.45,ny)*sm(far?.25:.12,far?.4:.25,hy)); c=mixc(c,mixc(RK,RK2,sm(.35,.65,n)),rock);
      const snow=sm(.44,.48,hy+n*.18-(far?.04:0))*sm(.45,.6,ny); c=mixc(c,SN,snow); C.setXYZ(k,...lin(c.map(v=>v+(hash(k,7,531)-.5)*.04))); }
    const m=new T.Mesh(g,new T.ShaderMaterial({vertexColors:true,fog:false,uniforms:{haze:{value:fogColor},far:{value:far?1:0},sun:{value:SUN}},
      vertexShader:'varying vec3 vC,vP,vN;varying float vH;uniform float far;void main(){vC=color;vP=position;vN=normal;float d=length(position.xz);vH=clamp(mix(.03,.16,far)-position.y/1500.+(d-170.)/1300.,mix(.02,.14,far),.45);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
      fragmentShader:'uniform vec3 haze,sun;uniform float far;varying vec3 vC,vP,vN;varying float vH;\nfloat hn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);float a=fract(sin(dot(i,vec2(127.1,311.7)))*43758.5),b=fract(sin(dot(i+vec2(1,0),vec2(127.1,311.7)))*43758.5),c=fract(sin(dot(i+vec2(0,1),vec2(127.1,311.7)))*43758.5),d=fract(sin(dot(i+1.,vec2(127.1,311.7)))*43758.5);return mix(mix(a,b,f.x),mix(c,d,f.x),f.y);}\n'
        +'void main(){vec3 n=normalize(vN);float l=dot(n,sun)+(hn(vP.xz/7.+vP.y/9.)-.5)*.25;\n/* two soft steps of light: shadow, mid, sunlit, like a painted backdrop */ float t=smoothstep(-.02,.1,l)*.55+smoothstep(.42,.54,l)*.45;\nvec3 c=vC*mix(vec3(.46,.5,.64),vec3(1.1,1.07,1.0),t);\n/* soft paint blotches */ float g=hn(vP.xz/22.+vP.y/40.)*.6+hn(vP.zx/9.)*.4;c*=.93+.14*g;\nvec3 hz=mix(haze,vec3(.55,.68,.9),.35);gl_FragColor=vec4(mix(c,hz,vH),1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}'}));
    m.frustumCulled=false; return m; };
  const F=WORLD.hills?2:1; // the new look's smooth slopes need a finer mesh to keep sharp ridges
  grp.add(band(170,300,(hi?32:18)*F,(hi?420:220)*F,165,1,false));
  grp.add(band(320,430,10*F,(hi?240:120)*F,230,4,true));
  return grp; }

// ---------- trees ----------
// makeTree(seed, kind, size, lod): one mesh with vertex colours, faceted like the bushes. kind 'oak' (round leafy crown) or 'pine' (tiers of jagged boughs).
// lod 1 = a light version for the far forest. Returns a Group; userData.r is the trunk radius (for collision).
const TREE_M=new T.MeshStandardMaterial({vertexColors:true,flatShading:true,roughness:.9});
function makeTree(seed,kind,size,lod){
  if(WORLD.treeModel){ const g=WORLD.treeModel(seed,kind,size||1,lod); if(g) return g; } /* index.html sets this to use the Blender trees (models/trees_glb.js); null: the code-built tree below */
  let s=(Math.abs(seed|0)*7919)%233280; const R=()=>(s=(s*9301+49297)%233280)/233280, rr=(a,b)=>a+R()*(b-a); size=size||1;
  const pos=[], col=[], up=new T.Vector3(0,1,0), q=new T.Quaternion(), m4=new T.Matrix4();
  const add=(geo,colAt)=>{ geo=geo.index?geo.toNonIndexed():geo; geo.computeVertexNormals(); const p=geo.attributes.position.array, n=geo.attributes.normal.array;
    for(let i=0;i<p.length;i+=9){ const cx=(p[i]+p[i+3]+p[i+6])/3, cy=(p[i+1]+p[i+4]+p[i+7])/3, cz=(p[i+2]+p[i+5]+p[i+8])/3, nx=(n[i]+n[i+3]+n[i+6])/3, ny=(n[i+1]+n[i+4]+n[i+7])/3, nz=(n[i+2]+n[i+5]+n[i+8])/3;
      const c=colAt(cx,cy,cz,nx,ny,nz); for(let k=0;k<9;k++) pos.push(p[i+k]); for(let k=0;k<3;k++) col.push(c[0],c[1],c[2]); } };
  const lin=c=>[Math.pow(c[0],2.2),Math.pow(c[1],2.2),Math.pow(c[2],2.2)];
  const bark=rgb(kind==='pine'?'#5a3e2a':'#6b4a30'), barkD=rgb('#3e2a1c');
  const limb=(a,b,r0,r1,sides)=>{ const v=b.clone().sub(a), L=v.length(), g=new T.CylinderGeometry(r1,r0,L,sides||6,1,true); g.translate(0,L/2,0); q.setFromUnitVectors(up,v.normalize()); g.applyMatrix4(m4.makeRotationFromQuaternion(q)); g.translate(a.x,a.y,a.z);
    add(g,(x,y,z,nx,ny,nz)=>lin(mulc(mixc(barkD,bark,.4+.6*Math.max(0,nx*SUN.x+nz*SUN.z+.3)),.9+rr(0,.2)))); };
  if(kind==='pine'){
    const Ht=rr(6.5,8.5)*size, tiers=lod?4:rr(6,8)|0, rb=rr(1.7,2.2)*size, top=new T.Vector3(0,Ht,0);
    limb(new T.Vector3(0,0,0),new T.Vector3(0,Ht*.85,0),.26*size,.06*size,lod?5:7);
    const D=rgb('#1c3f26'), M=rgb('#2d5e35'), Lt=rgb('#5f8f4a');
    for(let t=0;t<tiers;t++){ const k=t/(tiers-1), y0=Ht*(.18+.68*k), hgt=Ht*(.3-.1*k), r=rb*(1-.78*k)*rr(.9,1.1), seg=lod?7:rr(9,12)|0;
      const g=new T.ConeGeometry(r,hgt,seg,lod?1:2,true), p=g.attributes.position;
      for(let i=0;i<p.count;i++){ const y=p.getY(i); if(y<-hgt/2+.01){ const a=Math.atan2(p.getZ(i),p.getX(i)), j=rr(.75,1.15); p.setXYZ(i,p.getX(i)*j,y-rr(0,.35)*size+Math.sin(a*seg)*.08*size,p.getZ(i)*j); } else if(y<hgt/2-.01){ p.setX(i,p.getX(i)*rr(.9,1.1)); p.setZ(i,p.getZ(i)*rr(.9,1.1)); } }
      g.translate(0,y0+hgt/2,0); g.rotateY(rr(0,6.28));
      add(g,(x,y,z,nx,ny,nz)=>{ const sun=Math.max(0,nx*SUN.x+ny*SUN.y+nz*SUN.z), t2=clamp(.25+.45*sun+.3*(y/Ht)+rr(-.08,.08),0,1); return lin(t2<.5?mixc(D,M,t2*2):mixc(M,Lt,(t2-.5)*2)); }); }
    const g=new T.ConeGeometry(rb*.2,Ht*.16,lod?6:8); g.translate(0,Ht*.94,0); add(g,()=>lin(mixc(rgb('#2d5e35'),rgb('#5f8f4a'),.5)));
  } else {
    const Ht=rr(3.4,4.4)*size, cr=rr(2,2.6)*size, base=new T.Vector3(0,0,0), fork=new T.Vector3(rr(-.15,.15),Ht*.55,rr(-.15,.15));
    limb(base,fork,.32*size,.22*size,lod?5:8);
    const blobs=[]; const nb=lod?4:rr(6,9)|0;
    for(let b=0;b<nb;b++){ const a=b/nb*6.283+rr(-.3,.3), out=b===0?0:rr(.45,.85)*cr, y=b===0?Ht+cr*.35:Ht+rr(-.1,.55)*cr; blobs.push({p:new T.Vector3(Math.cos(a)*out,y,Math.sin(a)*out),r:(b===0?.75:rr(.5,.7))*cr}); }
    for(const bl of blobs.slice(1)) limb(fork,bl.p.clone().multiplyScalar(.7).setY(mix(fork.y,bl.p.y,.75)),.17*size,.07*size,lod?4:6);
    const D=rgb('#24481c'), M=rgb('#3f7a2c'), Lt=rgb('#86b24c'), cy=Ht+cr*.2;
    for(const bl of blobs){ const g=new T.IcosahedronGeometry(bl.r,lod?1:2), p=g.attributes.position, ph=rr(0,6);
      for(let i=0;i<p.count;i++){ const x=p.getX(i), y=p.getY(i), z=p.getZ(i), d=1+.16*Math.sin(x*3.1/size+ph)*Math.sin(z*2.7/size+ph*1.3)+.1*Math.sin(y*4.3/size+ph); p.setXYZ(i,x*d,y*d*.85,z*d); }
      g.translate(bl.p.x,bl.p.y,bl.p.z);
      add(g,(x,y,z,nx,ny,nz)=>{ const sun=Math.max(0,nx*SUN.x+ny*SUN.y+nz*SUN.z), t2=clamp(.15+.5*sun+.25*((y-cy)/cr+.5)+rr(-.1,.1),0,1); return lin(t2<.5?mixc(D,M,t2*2):mixc(M,Lt,(t2-.5)*2)); }); }
  }
  const geo=new T.BufferGeometry(); geo.setAttribute('position',new T.Float32BufferAttribute(pos,3)); geo.setAttribute('color',new T.Float32BufferAttribute(col,3)); geo.computeVertexNormals();
  const mesh=new T.Mesh(geo,TREE_M); mesh.castShadow=!lod; mesh.receiveShadow=!lod; const g=new T.Group(); g.add(mesh); g.rotation.y=rr(0,6.28); g.userData.r=(kind==='pine'?.3:.4)*size; return g; }

// the far forest: a few light tree models repeated (instanced) in a belt round the valley, thinning out towards the town
function forest(count,clearOf){ const grp=new T.Group(), protos=[], dummy=new T.Object3D(), c=new T.Color();
  for(let k=0;k<6;k++){ const t=makeTree(900+k*17,k<3?'pine':'oak',1,1), m=t.children[0]; protos.push(m.geometry); }
  const lists=protos.map(()=>[]); let n=0, tries=0;
  while(n<count&&tries<count*20){ tries++; const a=Math.random()*Math.PI*2, r=62+Math.pow(Math.random(),.7)*110, x=Math.cos(a)*r, z=Math.sin(a)*r;
    const dens=fbm(a/6.2832+.5,r/300,8,3,601); if(dens<.42+.25*(1-sm(62,110,r))) continue; if(clearOf&&clearOf(x,z)) continue;
    const k=(dens>.6?Math.random()*3:3+Math.random()*3)|0; lists[k].push([x,farHeight(x,z)-.1,z,.8+Math.random()*.6,Math.random()*6.28]); n++; }
  lists.forEach((L,k)=>{ if(!L.length) return; const im=new T.InstancedMesh(protos[k],TREE_M,L.length);
    L.forEach((t,i)=>{ dummy.position.set(t[0],t[1],t[2]); dummy.rotation.set(0,t[4],0); dummy.scale.setScalar(t[3]); dummy.updateMatrix(); im.setMatrixAt(i,dummy.matrix); const v=.8+Math.random()*.35; im.setColorAt(i,c.setRGB(v,v*(.95+Math.random()*.1),v)); });
    im.castShadow=false; im.receiveShadow=false; im.userData.n=L.length; grp.add(im); });
  return grp; }

// ---------- roads ----------
// road texture: u runs across the road (edging stones on both sides), v along it; one tile is as long as the road is wide
function roadTex(N,async){ const pal=['#8f8a82','#7d786f','#9c958a','#a39b8c','#857a6c','#6f6b66','#958b7c'];
  return makeTex(N,(u,v,o)=>{ const MO=rgb('#4d453a'); let c=mulc(MO,.8+.3*fbm(u,v,30,2,701)), h=.15;
    const edge=u<.1?u/.1:u>.9?(1-u)/.1:-1;
    if(edge>=0){ // long edging stones laid along the road
      const row=v*5, ri=Math.floor(row+(u<.5?0:.5)), fr=row+(u<.5?0:.5)-ri; const inK=Math.min(fr,1-fr)*5, inU=Math.min(edge, 1-edge)*10, k=Math.min(inK,inU);
      if(k>.12){ const id=hash(ri,u<.5?1:2,702); c=mulc(rgb('#b0a898'),.78+.25*id+.1*fbm(u,v,40,2,703)); h=.55+.25*sm(.12,.6,k); } }
    else { // cobbles in rough rows across the road
      const uu=(u-.1)/.8; worley(uu,v,8,704,.7,8); const r=.36+.1*hash(W.id*1e5|0,5,1);
      if(W.d1<r){ const k=Math.sqrt(1-(W.d1/r)**2); c=mulc(rgb(pal[(W.id*pal.length)|0]),.66+.36*k+.18*(-W.dx-W.dy)*k); c=mulc(c,.92+.16*fbm(u,v,60,2,705)); h=.25+.7*k; }
      else if(fbm(u,v,12,2,706)>.6) c=mixc(c,rgb('#4f6a34'),.5); }
    o.c=c; o.h=h; },{grain:.05,async}); }
// cobbles for the roads' middles: laid in world space (COB metres a tile), the same stones under every road and the plaza,
// so where roads join or overlap their cobbles are one continuous pavement instead of two patterns on top of each other
const COB=3;
function cobbleTex(N,async){ const pal=['#8f8a82','#7d786f','#9c958a','#a39b8c','#857a6c','#6f6b66','#958b7c'];
  return makeTex(N,(u,v,o)=>{ let c=mulc(rgb('#4d453a'),.8+.3*fbm(u,v,30,2,701)), h=.15;
    worley(u,v,12,714,.75); const r=.36+.1*hash(W.id*1e5|0,5,1);
    if(W.d1<r){ const k=Math.sqrt(1-(W.d1/r)**2); c=mulc(rgb(pal[(W.id*pal.length)|0]),.66+.36*k+.18*(-W.dx-W.dy)*k); c=mulc(c,.92+.16*fbm(u,v,60,2,705)); h=.25+.7*k; }
    else if(fbm(u,v,12,2,706)>.6) c=mixc(c,rgb('#4f6a34'),.5);
    o.c=c; o.h=h; },{grain:.05,async}); }
// a soft worn-earth fringe under each road
function fringeTex(){ const cv=document.createElement('canvas'); cv.width=64; cv.height=4; const g=cv.getContext('2d'), gr=g.createLinearGradient(0,0,64,0);
  gr.addColorStop(0,'rgba(92,72,46,0)'); gr.addColorStop(.25,'rgba(92,72,46,.75)'); gr.addColorStop(.75,'rgba(92,72,46,.75)'); gr.addColorStop(1,'rgba(92,72,46,0)'); g.fillStyle=gr; g.fillRect(0,0,64,4);
  const t=new T.CanvasTexture(cv); t.colorSpace=T.SRGBColorSpace; return t; }

// The town's roads. ROADS[i] belongs to town building i (index into PLOTS/CITY) and appears when it is built.
// Every building has one except the tents (0). Points are [x,z] on the ground; w = width. The plaza is a paved ring round the
// hole that comes with the first road. ring:[x,z,r] = a paved round place (round the well and the statue).
const PLAZA={r:8.1,w:2.6}, PLAZA_STRIP={ring:[0,0,8.1],w:2.6};
const ROADS={
  1:[{ring:[7,11,2.95],w:1.9},{pts:[[4.35,6.84],[5.42,8.52]],w:2.2}],             // well: a paved ring from the edge of its own stone apron, joined to the plaza
  2:[{pts:[[-7.96,1.51],[-12.5,2.4],[-15.6,3.1]],w:2.4}],                          // cottages, to their garden gate
  3:[{pts:[[8.02,1.13],[12.5,1.9],[16,2.45]],w:2.4}],                              // inn
  4:[{pts:[[-1.35,7.99],[-2.3,13],[-3.3,18.4]],w:2.4}],                            // market hall
  5:[{pts:[[-2.52,14.2],[2,15.3],[6,16.9],[9.7,19.2]],w:2.2}],                    // bank: a street off the market road
  6:[{pts:[[6.87,4.29],[18,11.3],[28,17.3],[33.5,19.7]],w:2.6},{cross:{a:.5307,r:40,g:.61,w:2.6}}], // station: out to the track, then a plank crossing to the platform
  7:[{pts:[[1.41,-7.97],[1.2,-13],[.6,-17],[0,-20.4]],w:2.6}],                    // town hall: the main avenue, past the Mayor's stand
  8:[{pts:[[-12,2.3],[-13.6,6.2],[-16.6,10.6],[-19.6,13],[-22,14.4]],w:2.2}],     // hotel: off the cottages road, swinging wide of the cottages
  9:[{ring:[5,-15,3.25],w:1.5}],                                                    // statue: a paved ring from the foot of its steps, touching the avenue
  10:[{pts:[[.93,-14.8],[-3,-15.3],[-7,-15.8],[-10.6,-16.4]],w:2.2}],              // museum (built apart from the ten): off the town hall avenue to its door
};
// a road is two flat strips: the whole width (edging stones and cobbles) underneath, and its cobbled middle on top. Every strip has a height of
// its own (no two at the same height, so they never flicker), and every cobbled middle lies above every edge: where roads join or cross,
// the cobbles cover the other road's edging stones, so the joins come out clean
function ribbon(pts,w,y,closed,u0,u1,uvW,world){ u0=u0||0; u1=u1==null?1:u1; uvW=uvW||w; const curve=new T.CatmullRomCurve3(pts.map(p=>new T.Vector3(p[0],0,p[1])),!!closed,'centripetal');
  const L=curve.getLength(), n=Math.max(2,Math.ceil(L/.4)), P=curve.getSpacedPoints(n), pos=[], uv=[], idx=[]; let acc=0;
  for(let i=0;i<=n;i++){ const a=P[Math.max(0,i-1)], b=P[Math.min(n,i+1)], tx=b.x-a.x, tz=b.z-a.z, tl=Math.hypot(tx,tz)||1, nx=-tz/tl, nz=tx/tl;
    if(i) acc+=P[i].distanceTo(P[i-1]); pos.push(P[i].x+nx*w/2,y,P[i].z+nz*w/2, P[i].x-nx*w/2,y,P[i].z-nz*w/2);
    if(world) uv.push((P[i].x+nx*w/2)/world,(P[i].z+nz*w/2)/world,(P[i].x-nx*w/2)/world,(P[i].z-nz*w/2)/world); else uv.push(u0,acc/uvW,u1,acc/uvW); }
  for(let i=0;i<n;i++){ const a=i*2; idx.push(a,a+2,a+1,a+1,a+2,a+3); }
  const g=new T.BufferGeometry(); g.setAttribute('position',new T.Float32BufferAttribute(pos,3)); g.setAttribute('uv',new T.Float32BufferAttribute(uv,2)); g.setIndex(idx); g.computeVertexNormals(); return g; }
function circlePts(cx,cz,r){ const p=[]; for(let i=0;i<48;i++){ const a=i/48*Math.PI*2; p.push([cx+Math.cos(a)*r,cz+Math.sin(a)*r]); } return p; }
let RM=null, CM=null, FM=null, WM=null, NSTRIP=0;
// a level crossing: wooden boards laid along the rails, between and beside them, level with the sleeper tops (the rails stand just above)
function crossing(c){ const g=new T.Group(), ta=c.a, tx=-Math.sin(ta), tz=Math.cos(ta), B=new T.BoxGeometry(.24,.05,c.w);
  const k=c.g/.61; for(const d of [-.85,-.37,-.12,.13,.37,.85]){ const r=c.r+d*k; // four boards between the rails, one outside each, a gap at each rail
    const b=new T.Mesh(B,WM); b.position.set(Math.cos(ta)*r,.125,Math.sin(ta)*r); b.rotation.y=Math.atan2(tx,tz); b.castShadow=b.receiveShadow=true; g.add(b); }
  return g; }
// Rounded corners where a road ends on another road, the plaza or a paved ring: on both sides of the join a curved patch of
// cobbles (same world-space pattern) fills the corner, edged by a curve of edging stones, radius FIL_R, so the roads flow into each other.
const FIL_R=1.1;
function roadCurve(r){ return r._c||(r._c=new T.CatmullRomCurve3(r.pts.map(p=>new T.Vector3(p[0],0,p[1])),false,'centripetal')); }
function allStrips(){ const a=[PLAZA_STRIP]; for(const i in ROADS) for(const r of ROADS[i]) if(!r.cross) a.push(r); return a; }
function nearOn(r,x,z){ if(r.ring){ const [cx,cz,rr]=r.ring, dx=x-cx, dz=z-cz, L=Math.hypot(dx,dz)||1; return {d:Math.abs(L-rr),px:cx+dx/L*rr,pz:cz+dz/L*rr,tx:-dz/L,tz:dx/L}; }
  const P=r._P||(r._P=roadCurve(r).getSpacedPoints(300)); let best=1e9,bi=0; for(let i=0;i<P.length;i++){ const d=Math.hypot(P[i].x-x,P[i].z-z); if(d<best){best=d;bi=i;} }
  const a=P[Math.max(0,bi-1)], b=P[Math.min(P.length-1,bi+1)], tl=Math.hypot(b.x-a.x,b.z-a.z)||1; return {d:best,px:P[bi].x,pz:P[bi].z,tx:(b.x-a.x)/tl,tz:(b.z-a.z)/tl}; }
function fillets(A,end,B,yFill,yEdge,g){
  const E=end?A.pts[A.pts.length-1]:A.pts[0], tg=roadCurve(A).getTangent(end?1:0), dx=end?-tg.x:tg.x, dz=end?-tg.z:tg.z; // d: from the join into road A
  const nb=nearOn(B,E[0],E[1]), hA=A.w*.4, hB=B.w*.4, e=A.w*.1, R=FIL_R;
  for(const s of [1,-1]){ const nx=-dz*s, nz=dx*s; let C,T1,T2,O,back=[], inB;
    if(B.ring){ const [qx,qz,rr]=B.ring, sB=((E[0]-qx)*dx+(E[1]-qz)*dz)>0?1:-1, rho=rr+sB*hB; inB=p=>{ const l=Math.hypot(p[0]-qx,p[1]-qz)||1, k=(l-sB*.4)/l; return [qx+(p[0]-qx)*k,qz+(p[1]-qz)*k]; };
      const root=(ox,oz,rad)=>{ const b=ox*dx+oz*dz, c=ox*ox+oz*oz-rad*rad, D=b*b-c; if(D<0) return null; const r1=-b-Math.sqrt(D), r2=-b+Math.sqrt(D); return r1>0?r1:r2>0?r2:null; };
      const ox=E[0]+nx*(hA+R)-qx, oz=E[1]+nz*(hA+R)-qz, t=root(ox,oz,rho+sB*R); if(t==null) continue;
      O=[qx+ox+dx*t,qz+oz+dz*t]; T1=[O[0]-nx*R,O[1]-nz*R]; const gl=Math.hypot(O[0]-qx,O[1]-qz); T2=[qx+(O[0]-qx)/gl*rho,qz+(O[1]-qz)/gl*rho];
      const cx=E[0]+nx*hA-qx, cz=E[1]+nz*hA-qz, tc=root(cx,cz,rho); if(tc==null) continue; C=[qx+cx+dx*tc,qz+cz+dz*tc];
      let a1=Math.atan2(T2[1]-qz,T2[0]-qx), a2=Math.atan2(C[1]-qz,C[0]-qx), da=a2-a1; da-=Math.round(da/(2*Math.PI))*2*Math.PI;
      for(let i=1;i<6;i++){ const a=a1+da*i/6; back.push([qx+Math.cos(a)*rho,qz+Math.sin(a)*rho]); } }
    else { let bx=-nb.tz, bz=nb.tx; if(bx*dx+bz*dz<0){ bx=-bx; bz=-bz; } inB=p=>[p[0]-bx*.4,p[1]-bz*.4]; const px=nb.px+bx*hB, pz=nb.pz+bz*hB; let ux=nb.tx, uz=nb.tz; if(ux*nx+uz*nz<0){ ux=-ux; uz=-uz; }
      const ax=E[0]+nx*hA, az=E[1]+nz*hA, den=dx*(-uz)-dz*(-ux); if(Math.abs(den)<1e-6) continue; // A's line ax+d*t = B's line px+u*v
      const t=((px-ax)*(-uz)-(pz-az)*(-ux))/den; C=[ax+dx*t,az+dz*t];
      const th=Math.acos(Math.max(-1,Math.min(1,dx*ux+dz*uz))), tl=R/Math.tan(th/2); let bsx=dx+ux, bsz=dz+uz; const bl=Math.hypot(bsx,bsz)||1;
      T1=[C[0]+dx*tl,C[1]+dz*tl]; T2=[C[0]+ux*tl,C[1]+uz*tl]; O=[C[0]+bsx/bl*R/Math.sin(th/2),C[1]+bsz/bl*R/Math.sin(th/2)]; }
    let a1=Math.atan2(T1[1]-O[1],T1[0]-O[0]), a2=Math.atan2(T2[1]-O[1],T2[0]-O[0]), da=a2-a1; da-=Math.round(da/(2*Math.PI))*2*Math.PI;
    const arc=r=>{ const p=[]; for(let i=0;i<=12;i++){ const a=a1+da*i/12; p.push([O[0]+Math.cos(a)*r,O[1]+Math.sin(a)*r]); } return p; };
    // the cobbled patch: a fan from the corner C round T1, the arc, T2 (and along the ring back to C)
    // the patch reaches .4 m into both roads (same cobbles, so the overlap can't be seen): that hides their edging stones even where B curves
    const T1i=[T1[0]-nx*.4,T1[1]-nz*.4], Ci=inB([C[0]-nx*.4,C[1]-nz*.4]); C=Ci;
    const ring=[T1i,T1,...arc(R-e),T2,inB(T2),...back.map(inB)], pos=[], uv=[], idx=[]; pos.push(C[0],yFill,C[1]); uv.push(C[0]/COB,C[1]/COB);
    for(const q of ring){ pos.push(q[0],yFill,q[1]); uv.push(q[0]/COB,q[1]/COB); }
    for(let i=1;i<ring.length;i++){ const a=ring[i-1], b=ring[i], cr=(a[1]-C[1])*(b[0]-C[0])-(a[0]-C[0])*(b[1]-C[1]); if(cr>=0) idx.push(0,i,i+1); else idx.push(0,i+1,i); }
    const fg=new T.BufferGeometry(); fg.setAttribute('position',new T.Float32BufferAttribute(pos,3)); fg.setAttribute('uv',new T.Float32BufferAttribute(uv,2)); fg.setIndex(idx); fg.computeVertexNormals();
    const fm=new T.Mesh(fg,CM); fm.receiveShadow=true; g.add(fm);
    const ed=new T.Mesh(ribbon(arc(R-e/2),e,yFill+.0004,false,0,.1,A.w),RM); ed.receiveShadow=true; g.add(ed); } }
function buildRoads(list,y,mat,cmat){ if(!RM){ RM=mat; CM=cmat||mat; FM=new T.MeshBasicMaterial({map:fringeTex(),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
    WM=new T.MeshStandardMaterial({color:new T.Color('#7a5634').convertSRGBToLinear(),roughness:.85}); }
  const g=new T.Group();
  for(const r of list){ if(r.cross){ g.add(crossing(r.cross)); continue; }
    const pts=r.ring?circlePts(r.ring[0],r.ring[1],r.ring[2]):r.pts, closed=!!r.ring, k=NSTRIP++;
    const edge=new T.Mesh(ribbon(pts,r.w,.014+.0012*k,closed),RM); edge.receiveShadow=true; g.add(edge);
    const mid=new T.Mesh(CM===RM?ribbon(pts,r.w*.8,.045+.0012*k,closed,.1,.9,r.w):ribbon(pts,r.w*.8,.045+.0012*k,closed,0,1,1,COB),CM); mid.receiveShadow=true; g.add(mid);
    const fr=new T.Mesh(ribbon(pts,r.w+1.3,.006,closed),FM); fr.renderOrder=-1; g.add(fr);
    if(!closed&&CM!==RM) for(const end of [0,1]){ const E=end?pts[pts.length-1]:pts[0]; // rounded corners where this road ends on another
      for(const B of allStrips()) if(B!==r&&nearOn(B,E[0],E[1]).d<.35){ fillets(r,end,B,.045+.0012*k+.0004,.014+.0012*k+.0004,g); break; } } }
  return g; }
// how close a point is to any road of buildings < n (for clearing grass, flowers, bushes and trees off the roads)
function roadDist(x,z,i){ let best=1e9; const list=i==='plaza'?[{ring:[0,0,PLAZA.r],w:PLAZA.w}]:ROADS[i]||[];
  for(const r of list){ if(r.cross) continue; const pts=r.ring?circlePts(r.ring[0],r.ring[1],r.ring[2]):r.pts, n=pts.length, cl=!!r.ring;
    for(let k=0;k<(cl?n:n-1);k++){ const a=pts[k], b=pts[(k+1)%n], dx=b[0]-a[0], dz=b[1]-a[1], l2=dx*dx+dz*dz||1, t=clamp(((x-a[0])*dx+(z-a[1])*dz)/l2,0,1), d=Math.hypot(x-a[0]-dx*t,z-a[1]-dz*t)-r.w/2; if(d<best) best=d; } }
  return best; }

const WORLD={flushJobs,treeModel:null,aniso:4,grassTex,dirtTex,layerTex,groundTint,farField,farHeight,mountains,makeTree,TREE_M,forest,roadTex,cobbleTex,ROADS,PLAZA,PLAZA_STRIP,buildRoads,roadDist,fbm,noise:{vnoise,worley,hash}};
window.WORLD=WORLD;
})();
