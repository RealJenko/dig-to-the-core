// look.js: real surface detail for the new look (the default; #look=old turns it off), from the CC0 photo textures in textures/looktex.js (window.LOOKTEX).
// The game's own colours stay: each photo is used as *detail* round its own average colour (pattern, bumps, rough and smooth
// patches), multiplied onto the colour the model or code texture already has. Loaded by index.html as a normal script.
// window.LOOK = { on, tex(key,srgb), detail(material, opts), surfKind(materialName), triplanar: {vert, frag, uniforms()} }
(function(){
const T=window.THREE; if(!T) return;
const on=!/(^|[#&])(look|world)=old/.test(location.hash)&&!!window.LOOKTEX;
const cache={}, mean={};
// ground style (to match the Blender buildings and toon characters): #ground=paint (the default) (painted colour
// patches, chunky blades, light stone paving), soft (the photos at half strength, softer blades, lighter paving), flat (paint, no blades)
const GS0=on?((location.hash.match(/[#&]ground=(\w+)/)||[])[1]||'paint'):'', GS=GS0==='photo'?'':GS0, PAINT=GS==='paint'||GS==='flat'; // painted is the default since 2026-12-16; #ground=photo gives the photo ground
// painted lawn: three greens in big soft patches, a light brush-stroke streak, and only a little of the code texture's grain
const PAINT_GLSL=`float lkpH(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5453);}
float lkpN(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(lkpH(i),lkpH(i+vec2(1,0)),f.x),mix(lkpH(i+vec2(0,1)),lkpH(i+vec2(1,1)),f.x),f.y);}
vec3 lkPaintGrass(vec2 xz,vec3 tx){float m=lkpN(xz*0.07)*0.6+lkpN(xz*0.19+3.7)*0.4, s=lkpN(vec2(xz.x*0.8+xz.y*0.35,xz.y*2.2-xz.x*0.4)+9.1);
 vec3 c=mix(vec3(0.16,0.36,0.08),vec3(0.25,0.47,0.11),smoothstep(0.32,0.48,m)); c=mix(c,vec3(0.33,0.52,0.12),smoothstep(0.6,0.74,m));
 c*=0.95+0.1*s; return c*mix(vec3(1.0),tx/vec3(0.36,0.6,0.21),0.18);}
vec3 lkPaintDirt(vec2 xz){float m=lkpN(xz*0.6)*0.65+lkpN(xz*1.9+4.4)*0.35;
 return mix(vec3(0.27,0.17,0.1),vec3(0.37,0.25,0.15),smoothstep(0.35,0.65,m))*(0.94+0.12*lkpN(xz*5.0));}
`;
// a texture from the packed pictures (decoded in the background; it shows once ready). Also measures the picture's average colour.
function tex(k,srgb){ if(!on||!LOOKTEX[k]) return null; const key=k+(srgb?'s':''); if(cache[key]) return cache[key];
  const im=new Image(), t=new T.Texture(im); t.wrapS=t.wrapT=T.RepeatWrapping; t.anisotropy=8; if(srgb) t.colorSpace=T.SRGBColorSpace;
  im.onload=()=>{ t.needsUpdate=true; if(!mean[k]){ const c=document.createElement('canvas'); c.width=c.height=1; const g=c.getContext('2d'); g.drawImage(im,0,0,1,1);
    const d=g.getImageData(0,0,1,1).data; mean[k]=new T.Color(d[0]/255,d[1]/255,d[2]/255); const L=x=>Math.pow(x,2.2); mean[k].setRGB(L(mean[k].r),L(mean[k].g),L(mean[k].b)); } for(const f of (t.userData.wait||[])) f(); };
  im.src=LOOKTEX[k]; return cache[key]=t; }
const TBN=`mat3 lkTBN(vec3 eye,vec3 n,vec2 uv){vec3 q0=dFdx(eye),q1=dFdy(eye);vec2 s0=dFdx(uv),s1=dFdy(uv);vec3 q1p=cross(q1,n),q0p=cross(n,q0);
  vec3 t=q1p*s0.x+q0p*s1.x,b=q1p*s0.y+q0p*s1.y;float det=max(dot(t,t),dot(b,b));float sc=det==0.0?0.0:inversesqrt(det);return mat3(t*sc,b*sc,n);}\n`;
// detail(m,{c,n,r,s,k,ck,rk}): photo colour c (detail round its average, strength ck), normal map n (strength k), roughness r (strength rk),
// all at s times the material's own texture repeat. The material must have a map (its uv is used). Keeps the material's bump map too.
const UNTILE_GLSL=`float lkUH(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float lkUN(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(lkUH(i),lkUH(i+vec2(1.0,0.0)),f.x),mix(lkUH(i+vec2(0.0,1.0)),lkUH(i+vec2(1.0)),f.x),f.y);}
vec4 lkUT(sampler2D t,vec2 uv){float a=smoothstep(0.36,0.64,lkUN(uv*0.29+vec2(3.1,7.7))),b=smoothstep(0.4,0.6,lkUN(uv*0.23+vec2(11.3,1.9)));
 return mix(mix(texture2D(t,uv),texture2D(t,uv+vec2(0.43,0.29)),a),texture2D(t,uv+vec2(0.71,0.57)),b*0.85);}
`;
function detail(m,o){ if(!on||!m||m.userData.lkDetail) return m; m.userData.lkDetail=1;
  if(PAINT&&o.paint) o=Object.assign({},o,o.paint==='grass'?{c:null,ck:0,k:(o.k==null?1:o.k)*.25}:{c:null,ck:0,k:(o.k==null?1:o.k)*.5});
  if(GS==='soft'&&o.paint) o=Object.assign({},o,{ck:(o.ck==null?.6:o.ck)*.45,k:(o.k==null?1:o.k)*.5});
  const C=o.c?tex(o.c,true):null, N=o.n?tex(o.n):null, R=o.r?tex(o.r):null;
  const U={lkC:{value:C},lkN:{value:N},lkR:{value:R},lkS:{value:o.s||1},lkK:{value:o.k==null?1:o.k},lkCK:{value:o.ck==null?.6:o.ck},lkRK:{value:o.rk==null?.6:o.rk},lkM:{value:new T.Color(.5,.5,.5)}};
  if(C){ const set=()=>{ if(mean[o.c]) U.lkM.value.copy(mean[o.c]); }; (C.userData.wait=C.userData.wait||[]).push(set); set(); }
  const PT=PAINT&&!!o.paint; // painted: no photo colour (ck 0 above), weaker photo bumps, colour from lkPaintGrass / lkPaintDirt
  const P=!!o.pave; if(P) Object.assign(U,PAVE_U,{lkRD:{value:tex('rock_r')}});
  const UT=!!o.untile; // break the texture's repeat: the map (and its bumps and glow) is read at three shifted spots and blended by a slow noise
  const prev=m.onBeforeCompile;
  m.onBeforeCompile=function(sh,r){ prev.call(this,sh,r); Object.assign(sh.uniforms,U);
    if(P||PT) sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 lkWP;').replace('#include <begin_vertex>','#include <begin_vertex>\nlkWP=(modelMatrix*vec4(transformed,1.0)).xyz;');
    sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\n'+(PAINT?'#define LK_PAINT\n':'')+(GS==='soft'?'#define LK_SOFT\n':'')+'uniform sampler2D lkC,lkN,lkR;uniform float lkS,lkK,lkCK,lkRK;uniform vec3 lkM;\n'+TBN+(PT||P&&PAINT?PAINT_GLSL:'')+(P?PAVE_GLSL:(PT?'varying vec3 lkWP;\n':'')))
      .replace('#include <map_fragment>','#include <map_fragment>\n'+(C?'{vec3 d=texture2D(lkC,vMapUv*lkS).rgb/max(lkM,vec3(0.02));diffuseColor.rgb*=mix(vec3(1.0),d,lkCK);}':'')+(PT&&!P?(o.paint==='grass'?'diffuseColor.rgb=lkPaintGrass(lkWP.xz,diffuseColor.rgb);':'diffuseColor.rgb=mix(diffuseColor.rgb,lkPaintDirt(lkWP.xz)*'+(o.paintK||'1.0')+',0.85);'):'')+(P?PAVE_COLOR:''))
      .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n'+(R?'roughnessFactor=clamp(roughnessFactor*mix(1.0,0.45+1.1*texture2D(lkR,vMapUv*lkS).g,lkRK),0.04,1.0);':'')+(P?'roughnessFactor=mix(roughnessFactor,lkPR,lkPv);':''))
      .replace('#include <common>','#include <common>\n'+(UT?UNTILE_GLSL:''))
      .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n'+(N?'{vec3 dn=texture2D(lkN,vMapUv*lkS).xyz*2.0-1.0;dn.xy*=lkK;normal=normalize(lkTBN(-vViewPosition,normal,vMapUv*lkS)*dn);}':'')+(P?PAVE_NORMAL:''));
    if(UT){ const CH=T.ShaderChunk, ut=(k,a)=>CH[k].split('texture2D( '+a+',').join('lkUT( '+a+',');
      sh.fragmentShader=sh.fragmentShader.replace('#include <map_fragment>',ut('map_fragment','map')).replace('#include <emissivemap_fragment>',ut('emissivemap_fragment','emissiveMap')).replace('#include <bumpmap_pars_fragment>',ut('bumpmap_pars_fragment','bumpMap')); }
  };
  const pk=m.customProgramCacheKey; m.customProgramCacheKey=function(){ return pk.call(this)+'|lk'+(C?1:0)+(N?1:0)+(R?1:0)+(P?1:0)+(UT?1:0)+(PT?'p'+o.paint:'')+GS; };
  return m; }

// ---------- paving (new look): every road, the plaza and the paved rings drawn into the ground as ONE shape ----------
// paveSet(list) turns the roads into a distance map (PW metres square round the shaft, PN pixels): how far each spot is from the
// paving's edge, joined with a smooth union (rounded corners of radius PK where roads meet), plus how far along the nearest road it is
// (for the kerb stones' joints). The ground's shader (detail with pave:true) lays rounded cobbles inside and a band of long kerb stones
// round the edge. One shape, so bends and joins can never show two layers of paving on top of each other.
const PW=96, PN=1280, PK=1.0, KERB_L=.5;
const PAVE_U={lkPave:{value:null},lkPW:{value:PW},lkPOn:{value:0},lkHR:{value:3.7},lkDT:{value:on?tex('dirt_c',true):null}}; // lkHR: the shaft's radius (index.html sets it); lkDT: the earth photo for the trampled ground round it
function paveSet(list){ if(!on) return;
  const s=PN/PW, NN=PN*PN, D=paveSet.D||(paveSet.D=new Float32Array(NN)), Dn=paveSet.Dn||(paveSet.Dn=new Float32Array(NN)), A=paveSet.A||(paveSet.A=new Float32Array(NN));
  const R=paveSet.R||(paveSet.R=new Float32Array(NN)), At=paveSet.At||(paveSet.At=new Float32Array(NN)); D.fill(9); Dn.fill(9);
  for(const r of list){ let P;
    if(r.ring){ const [cx,cz,rr]=r.ring, n=Math.max(32,Math.ceil(rr*2*Math.PI/.5)); P=[]; for(let i=0;i<n;i++){ const a=i/n*Math.PI*2; P.push([cx+Math.cos(a)*rr,cz+Math.sin(a)*rr]); } P.push(P[0]); }
    else { const c=new T.CatmullRomCurve3(r.pts.map(p=>new T.Vector3(p[0],0,p[1])),false,'centripetal'); P=c.getSpacedPoints(Math.max(2,Math.ceil(c.getLength()/.5))).map(v=>[v.x,v.z]); }
    const hw=r.w/2, M=hw+PK+.1, M2=M*M; let x0=1e9,x1=-1e9,z0=1e9,z1=-1e9; for(const p of P){ x0=Math.min(x0,p[0]); x1=Math.max(x1,p[0]); z0=Math.min(z0,p[1]); z1=Math.max(z1,p[1]); }
    const i0=Math.max(0,Math.floor((x0-M+PW/2)*s)), i1=Math.min(PN-1,Math.ceil((x1+M+PW/2)*s)), j0=Math.max(0,Math.floor((z0-M+PW/2)*s)), j1=Math.min(PN-1,Math.ceil((z1+M+PW/2)*s));
    for(let j=j0;j<=j1;j++) R.fill(M2,j*PN+i0,j*PN+i1+1);
    let acc=0;
    for(let k=0;k+1<P.length;k++){ const a=P[k], b=P[k+1], ax=a[0], az=a[1], dx=b[0]-ax, dz=b[1]-az, l2=dx*dx+dz*dz||1e-9, sl=Math.sqrt(l2);
      const bi0=Math.max(i0,Math.floor((Math.min(ax,b[0])-M+PW/2)*s)), bi1=Math.min(i1,Math.ceil((Math.max(ax,b[0])+M+PW/2)*s));
      const bj0=Math.max(j0,Math.floor((Math.min(az,b[1])-M+PW/2)*s)), bj1=Math.min(j1,Math.ceil((Math.max(az,b[1])+M+PW/2)*s));
      for(let j=bj0;j<=bj1;j++){ const z=(j+.5)/s-PW/2, ez=z-az, row=j*PN; for(let i=bi0;i<=bi1;i++){ const ex=(i+.5)/s-PW/2-ax;
        let t=(ex*dx+ez*dz)/l2; t=t<0?0:t>1?1:t; const qx=ex-dx*t, qz=ez-dz*t, dd=qx*qx+qz*qz, q=row+i;
        if(dd<R[q]){ R[q]=dd; At[q]=acc+t*sl; } } }
      acc+=sl; }
    for(let j=j0;j<=j1;j++) for(let i=i0;i<=i1;i++){ const q=j*PN+i, rq=R[q]; if(rq>=M2) continue; const b=Math.sqrt(rq)-hw, a=D[q];
      if(b<Dn[q]){ Dn[q]=b; A[q]=At[q]; }
      const h=Math.max(PK-Math.abs(a-b),0)/PK; D[q]=Math.min(a,b)-h*h*PK*.25; } } // smooth union: rounded corners where roads meet
  const px=paveSet.px||(paveSet.px=new Uint8Array(NN*4));
  for(let q=0;q<NN;q++){ if(D[q]>=2){ px[q*4]=255; px[q*4+1]=px[q*4+2]=128; px[q*4+3]=255; continue; } const d=Math.max(-2,D[q]), ph=A[q]/KERB_L*Math.PI*2; px[q*4]=Math.round((d+2)/4*255); px[q*4+1]=Math.round(127.5+127.5*Math.cos(ph)); px[q*4+2]=Math.round(127.5+127.5*Math.sin(ph)); px[q*4+3]=255; }
  let t=PAVE_U.lkPave.value; if(!t){ t=new T.DataTexture(px,PN,PN,T.RGBAFormat); t.magFilter=t.minFilter=T.LinearFilter; t.generateMipmaps=false; PAVE_U.lkPave.value=t; } else t.image.data.set(px);
  t.needsUpdate=true; PAVE_U.lkPOn.value=list.length?1:0; }
const PAVE_GLSL=`
uniform sampler2D lkPave,lkRD,lkDT; uniform float lkPW,lkPOn,lkHR; varying vec3 lkWP;
vec2 lkH2(vec2 p){p=vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3)));return fract(sin(p)*43758.5453);}
float lkH1(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5453);}
float lkVN(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(lkH1(i),lkH1(i+vec2(1,0)),f.x),mix(lkH1(i+vec2(0,1)),lkH1(i+vec2(1,1)),f.x),f.y);}
// cobbles: distance to the nearest stone's border (cell units) and that stone's id
vec2 lkCR; float lkIR;
vec3 lkCob(vec2 p){vec2 n=floor(p),f=fract(p),mg=vec2(0),mr=vec2(0);float md=8.0;
 for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 g=vec2(float(i),float(j)),o=0.1+0.8*lkH2(n+g),r=g+o-f;float d=dot(r,r);if(d<md){md=d;mr=r;mg=g;}}
 lkCR=mr; lkIR=8.0; md=8.0;for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 g=mg+vec2(float(i),float(j)),o=0.1+0.8*lkH2(n+g),r=g+o-f;if(dot(mr-r,mr-r)>0.00001){md=min(md,dot(0.5*(mr+r),normalize(r-mr)));lkIR=min(lkIR,0.5*length(r-mr));}}
 return vec3(md,lkH1(n+mg),lkH1(n+mg+7.7));}
`;
// colour (after the grass): lkPv = how much paving is here (0..1), lkHt = its height in metres (for the light), lkPR = its roughness
const PAVE_COLOR=`float lkPv=0.0,lkHt=0.0,lkPR=1.0;
{vec2 xz=lkWP.xz;
 // the lawn: soft lighter and darker patches (the same ones colour the grass blades in grass.js)
 #ifdef LK_PAINT
 diffuseColor.rgb=lkPaintGrass(xz,diffuseColor.rgb);
 #else
 {float m=lkVN(xz*0.13)*0.65+lkVN(xz*0.41+3.7)*0.35; diffuseColor.rgb*=mix(vec3(0.82,0.86,0.8),vec3(1.1,1.08,0.92),m);}
 #endif
 // trampled earth round the shaft mouth: the earth photo, darker and damper near the edge, fading into the lawn along a ragged line
 {float rr=length(xz), n=lkVN(xz*0.8)*0.7+lkVN(xz*2.6+5.1)*0.3, er=lkHR+1.45+0.9*(n-0.5);
  float dk=1.0-smoothstep(er-0.7,er+0.1,rr+0.3*(lkVN(xz*6.0)-0.5));
  #ifdef LK_PAINT
  vec3 dc=lkPaintDirt(xz)*mix(0.7,1.0,smoothstep(lkHR,lkHR+1.1,rr));
  #else
  vec3 dc=texture2D(lkDT,xz*0.45).rgb*vec3(0.86,0.8,0.74)*mix(0.6,1.0,smoothstep(lkHR,lkHR+1.1,rr));
  #ifdef LK_SOFT
  dc=mix(dc,vec3(0.4,0.29,0.19),0.45);
  #endif
  #endif
  diffuseColor.rgb=mix(diffuseColor.rgb,dc,dk*step(0.5,lkPOn+1.0));}
 vec4 pv=texture2D(lkPave,xz/lkPW+0.5); float d=pv.r*4.0-2.0; d=lkPOn>0.5?d:2.0;
 float fw=max(fwidth(d),0.004); lkPv=1.0-smoothstep(-fw,fw,d);
 float kw=0.24, along=atan(pv.b-0.5,pv.g-0.5)/6.2832; float fa=fract(along), jd=min(fa,1.0-fa)*${KERB_L.toFixed(2)};
 // cobbles, 28 cm stones
 #ifdef LK_PAINT
 vec2 cp=xz/0.42;
 #else
 vec2 cp=xz/0.3;
 #endif
 float cfw=fwidth(cp.x)+fwidth(cp.y), far=smoothstep(0.25,0.6,cfw), kf=fwidth(d)+0.004;
 if(d<0.1){ vec3 cb=lkCob(cp); // only on (and just round) the paving: the stone pattern costs time
 // a stone: its edge rounded off (border distance) and its top domed from its middle (distance to its centre), so no ridges
 // u: 0 at the stone's middle, 1 at its border; cutting it off at .93 rounds the corners (they lie further out) and leaves a thin joint
 float cr=length(lkCR), u=mix(cr/(cr+max(cb.x,0.0)),cr/(lkIR*1.32),0.4), uw=max(0.035,cfw*0.6); // part polygon, part circle: rounded stones
 float st=1.0-smoothstep(0.93-uw,0.93+uw,u), dome=sqrt(max(0.0,1.0-pow(u/0.95,3.0))), rim=1.0;
 float rd=texture2D(lkRD,xz*0.9).g, rd2=texture2D(lkRD,xz*0.23+0.37).g;
 vec3 sc=mix(vec3(0.065,0.064,0.06),vec3(0.18,0.175,0.165),cb.y)*mix(vec3(1.0),vec3(1.07,1.0,0.88),cb.z*0.7);
 sc*=(0.6+0.55*rd)*(0.7+0.3*dome);
 #ifdef LK_PAINT
 sc=mix(vec3(0.36,0.34,0.31),vec3(0.5,0.47,0.42),cb.y)*mix(vec3(1.0),vec3(1.06,1.0,0.9),cb.z)*(0.9+0.12*rd)*(0.78+0.22*dome);
 #endif
 #ifdef LK_SOFT
 sc*=1.7;
 #endif
 float moss=smoothstep(0.62,0.85,lkVN(xz*2.3))*0.7;
 vec3 gc=mix(vec3(0.04,0.038,0.034),vec3(0.035,0.055,0.014),moss)*(0.8+0.4*rd2);
 #ifdef LK_PAINT
 gc=vec3(0.2,0.185,0.165); moss=0.0;
 #endif
 #ifdef LK_SOFT
 gc*=1.8;
 #endif
 vec3 cob=mix(gc,sc,st);
 #ifdef LK_PAINT
 cob=mix(cob,vec3(0.38,0.355,0.32),far);
 #elif defined(LK_SOFT)
 cob=mix(cob,vec3(0.17,0.165,0.155)*(0.8+0.3*rd2),far);
 #else
 cob=mix(cob,vec3(0.1,0.098,0.09)*(0.7+0.5*rd2),far);
 #endif
 float cobH=st*dome*0.04*(1.0-far);
 // kerb: long granite stones round the edge, a dark joint every ${KERB_L} m and a hairline where they meet the cobbles
 float kb=min(min(-d,d+kw),jd), kst=smoothstep(0.004,0.004+kf*1.5,kb), bev=smoothstep(0.0,0.025,kb);
 float kid=lkVN(xz*0.9);
 vec3 kc=vec3(0.28,0.275,0.26)*(0.82+0.3*kid)*(0.7+0.45*texture2D(lkRD,xz*1.7+0.5).g)*(0.85+0.15*bev);
 #ifdef LK_PAINT
 kc=vec3(0.56,0.53,0.48)*(0.92+0.1*kid)*(0.85+0.15*bev);
 #elif defined(LK_SOFT)
 kc*=1.35;
 #endif
 kc=mix(vec3(0.05,0.048,0.04),kc,kst);
 float inK=smoothstep(-kw-kf,-kw+kf,d);
 vec3 pc=mix(cob,kc,inK); lkHt=mix(cobH,0.03*bev,inK); lkPR=mix(mix(0.97,0.72,st),0.8,inK);
 diffuseColor.rgb=mix(diffuseColor.rgb,pc,lkPv); }
 // grass right beside the kerb sits a little in its shade
 float ao=mix(0.62,1.0,smoothstep(0.0,0.3,d)); diffuseColor.rgb*=mix(1.0,ao,step(0.0,d)*lkPOn);
 }
`;
// light: the paving's own bumps on a flat ground (the grass's bumps don't show through it)
const PAVE_NORMAL=`{vec3 up=normalize((viewMatrix*vec4(0.0,1.0,0.0,0.0)).xyz); vec3 sp=-vViewPosition, sx=dFdx(sp), sy=dFdy(sp);
 vec3 r1=cross(sy,up), r2=cross(up,sx); float det=dot(sx,r1)*faceDirection; vec2 dh=vec2(dFdx(lkHt),dFdy(lkHt));
 vec3 pn=normalize(abs(det)*up-sign(det)*(dh.x*r1+dh.y*r2)); normal=normalize(mix(normal,pn,lkPv));}
`;
// surface kind from a material's name (Blender models): 1 wood, 2 brick, 3 plaster, 4 roof tiles, 5 stone, 0 none
function surfKind(name){ name=(name||'').toLowerCase();
  if(/brick/.test(name)) return 2;
  if(/roof|shingle|mansard/.test(name)) return 4;
  if(/plaster|whitewash|^wall_|paint_white/.test(name)) return 3;
  if(/stone|cobble|^steps$|plinth|mortar|^slab|^rock|boulder|grindstone|hearth|wet_rock|^pile_/.test(name)) return 5;
  if(/^(leaf|pine)(_dark|_light)?$/.test(name)) return 6; // foliage: no photo, a leaf-clump pattern made in the shader
  if(/^bark/.test(name)) return 5; // the stone photo reads as rough bark (the wood one looked like planks)
  if(/wood|plank|timber|^beam|^log$|boards|crate|^barrel(?!_lid)|ladder_r|tower_|sleeper|shop_(floor|trim)|door_panel|sign_board|stand_wood/.test(name)) return 1;
  return 0; }
// three-sided projection for models without texture coordinates (the merged Blender models). Kind k (1-5) picks an atlas cell:
// row 1 wood, brick, plaster; row 2 roof, stone. Tile sizes in metres per kind. Needs attribute 'rme' (z = kind) in the vertex shader.
const triplanar={
  vert:`varying vec3 lkP;varying vec3 lkNo;varying vec3 lkAX;varying vec3 lkAY;varying vec3 lkAZ;varying float lkKind;\n`,
  vertMain:`{float sc=length(modelMatrix[0].xyz);lkP=position*sc;lkNo=normal;lkKind=rme.z;lkAX=normalize(normalMatrix*vec3(1.0,0.0,0.0));lkAY=normalize(normalMatrix*vec3(0.0,1.0,0.0));lkAZ=normalize(normalMatrix*vec3(0.0,0.0,1.0));}\n`,
  frag:`uniform sampler2D lkAC,lkAN,lkAR;varying vec3 lkP;varying vec3 lkNo;varying vec3 lkAX;varying vec3 lkAY;varying vec3 lkAZ;varying float lkKind;
vec2 lkCell(float k){float i=k-1.0;return vec2(mod(i,3.0),1.0-floor(i/3.0));}
float lkSize(float k){return k<1.5?2.2:k<2.5?1.8:k<3.5?2.5:k<4.5?2.4:2.2;}
vec3 lkH3(vec3 p){p=vec3(dot(p,vec3(127.1,311.7,74.7)),dot(p,vec3(269.5,183.3,246.1)),dot(p,vec3(113.5,271.9,124.6)));return fract(sin(p)*43758.5453);}
// foliage (kind 6): small leaf clumps as 3D cells; returns (gap from the cell's edge, cell's shade) and the clump's bulge direction
vec2 lkLeaf(vec3 q,out vec3 dir){vec3 i=floor(q),f=fract(q);float m1=8.0,m2=8.0;vec3 best=vec3(0.0);float hb=0.0;
 for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){vec3 g=vec3(float(x),float(y),float(z)),h=lkH3(i+g),r=g+h*0.8-f;float d=dot(r,r);
  if(d<m1){m2=m1;m1=d;best=r;hb=h.x;}else if(d<m2)m2=d;}
 dir=-normalize(best+1e-4);return vec2(sqrt(m2)-sqrt(m1),hb);}
vec4 lkA(sampler2D t,vec2 uv,vec2 cell){vec2 g=fract(uv)*(1.0-2.0/512.0)+1.0/512.0;vec2 dx=dFdx(uv)/vec2(3.0,2.0),dy=dFdy(uv)/vec2(3.0,2.0);return textureGrad(t,(cell+g)/vec2(3.0,2.0),dx,dy);}\n`,
  // after map_fragment: colour; after roughnessmap: roughness; after normal_fragment_maps: normal
  fragColor:`float lkOn=step(0.5,lkKind)*step(lkKind,5.5);vec2 lkC0;vec3 lkW;vec2 lkUX,lkUY,lkUZ;vec3 lkLD=vec3(0.0);
if(lkKind>5.5){vec3 bd;vec2 big=lkLeaf(lkP*2.2+3.7,bd),lf=lkLeaf(lkP*11.0,lkLD);lkLD=normalize(lkLD+bd*0.8); /* big clumps with dark hollows between, small leaves on them */
 diffuseColor.rgb*=mix(0.55,1.0,smoothstep(0.0,0.35,big.x))*mix(0.72,1.0,smoothstep(0.0,0.3,lf.x))*(0.88+0.24*lf.y);diffuseColor.rgb*=mix(vec3(1.0),vec3(1.1,1.08,0.8),big.y*0.35);}
if(lkOn>0.5){lkC0=lkCell(floor(lkKind+0.5));vec3 n=normalize(lkNo);lkW=pow(abs(n),vec3(4.0));lkW/=dot(lkW,vec3(1.0));float s=1.0/lkSize(lkKind);
 lkUX=lkP.zy*s;lkUY=lkP.xz*s;lkUZ=lkP.xy*s;
 vec3 d=(lkA(lkAC,lkUX,lkC0).rgb*lkW.x+lkA(lkAC,lkUY,lkC0).rgb*lkW.y+lkA(lkAC,lkUZ,lkC0).rgb*lkW.z)*2.0;
 d=mix(vec3(dot(d,vec3(0.3,0.59,0.11))),d,0.35);diffuseColor.rgb*=mix(vec3(1.0),d,0.75);}\n`,
  fragRough:`if(lkOn>0.5){float r=lkA(lkAR,lkUX,lkC0).g*lkW.x+lkA(lkAR,lkUY,lkC0).g*lkW.y+lkA(lkAR,lkUZ,lkC0).g*lkW.z;roughnessFactor=clamp(roughnessFactor*(0.55+0.7*r),0.04,1.0);}\n`,
  fragNormal:`if(lkKind>5.5){mat3 V=mat3(lkAX,lkAY,lkAZ);normal=normalize(normal+V*lkLD*0.55*faceDirection);}
if(lkOn>0.5){vec3 n=normalize(lkNo);float k=0.8;
 vec3 tx=lkA(lkAN,lkUX,lkC0).xyz*2.0-1.0,ty=lkA(lkAN,lkUY,lkC0).xyz*2.0-1.0,tz=lkA(lkAN,lkUZ,lkC0).xyz*2.0-1.0;tx.xy*=k;ty.xy*=k;tz.xy*=k;
 vec3 nx=vec3(tx.xy+n.zy,abs(tx.z)*n.x),ny=vec3(ty.xy+n.xz,abs(ty.z)*n.y),nz=vec3(tz.xy+n.xy,abs(tz.z)*n.z);
 vec3 o=normalize(nx.zyx*lkW.x+ny.xzy*lkW.y+nz.xyz*lkW.z);mat3 V=mat3(lkAX,lkAY,lkAZ);
 normal=normalize(normal+(normalize(V*o)-normalize(V*n))*faceDirection);}\n`,
  uniforms(){ return {lkAC:{value:tex('surf_c')},lkAN:{value:tex('surf_n')},lkAR:{value:tex('surf_r')}}; }
};
// colour change for a Blender part in the new look, by its material name (moss on rocks glowed neon green under the sky light)
function tint(name){ return /^moss/.test(name||'')?[.5,.55,.42]:null; }
window.LOOK={on,gs:GS,paint:PAINT,PAINT_GLSL,tex,detail,surfKind,tint,triplanar,paveSet,pave:PAVE_U};
})();
