// grass.js: real grass blades near the camera, for the new look (the default; off with #look=old). Loaded by index.html as a normal script.
// One mesh draws every blade (an instanced clump of three blades per grid cell): the grid follows the camera in whole cells, so
// blades stay put in the world while you walk; past the radius they shrink away into the ground texture. Each blade takes its
// colour from the grass texture under it (so it melts into the ground), sways in the wind and bends away from the player.
// Where grass may grow comes from a top-down mask picture (MASK_W metres across, centred on the shaft): white = grass, black = none.
// window.GRASS = { make(opts) } -> { mesh, mask(list), update(t, cam, player), setRadius(r) }
(function(){
const T=window.THREE; if(!T) return;
const MASK_W=128, MASK_PX=512; // the mask covers -64..64 m in x and z (25 cm a pixel)

// one clump: three tapered blades leaning a little apart, with 4 segments each (y = 0..1 along the blade, scaled in the shader)
function clumpGeo(seg,W,TP){ W=W||.022; TP=TP==null?.92:TP;
  const pos=[], nor=[], k=[], idx=[]; let base=0;
  const B=[[0,0,0,1],[.05,.035,2.1,.8],[-.045,.04,4.2,.9]]; // x, z offset, turn, height factor
  for(const [ox,oz,turn,hk] of B){
    const c=Math.cos(turn), s=Math.sin(turn), w=W;
    for(let i=0;i<=seg;i++){ const y=i/seg, ww=w*(1-Math.pow(y,TP<.9?2.2:1)*TP);
      for(const side of [-1,1]){ const lx=side*ww; pos.push(ox+lx*c, y*hk, oz-lx*s); nor.push(s,0,c); k.push(y,hk); } }
    for(let i=0;i<seg;i++){ const a=base+i*2; idx.push(a,a+1,a+2, a+1,a+3,a+2); }
    base+=(seg+1)*2; }
  // a tiny flower head on the first blade's tip (gk.y = -1): shown on a few clumps only (daisies and buttercups), squashed to nothing on the rest
  pos.push(0,1,0); nor.push(0,1,0); k.push(1,-1);
  for(let i=0;i<5;i++){ const a=i/5*Math.PI*2; pos.push(Math.cos(a)*.032,1,Math.sin(a)*.032); nor.push(0,1,0); k.push(1,-1); }
  for(let i=0;i<5;i++) idx.push(base,base+1+(i+1)%5,base+1+i);
  const g=new T.InstancedBufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3)); g.setAttribute('normal',new T.Float32BufferAttribute(nor,3));
  g.setAttribute('gk',new T.Float32BufferAttribute(k,2)); g.setIndex(idx); return g; }

function make(o){
  // o: {grassTex, uvScale (ground uv per metre, x and -z), radius, spacing, height}
  const cv=document.createElement('canvas'); cv.width=cv.height=MASK_PX; const g2=cv.getContext('2d');
  const maskT=new T.CanvasTexture(cv); maskT.minFilter=maskT.magFilter=T.LinearFilter; maskT.generateMipmaps=false; maskT.flipY=false; /* canvas row 0 is z=-64, the same way round as the shader reads it */
  const U={uTime:{value:0},uCam:{value:new T.Vector2()},uP:{value:new T.Vector3(0,-99,0)},uR:{value:o.radius||12},uSP:{value:o.spacing||.16},
    uN:{value:0},uH:{value:o.height||.3},uMask:{value:maskT},uMW:{value:MASK_W},uG:{value:o.grassTex},uUV:{value:o.uvScale||.2},uOn:{value:1},uPave:{value:null},uPW:{value:96},uPOn:{value:0},uHR:{value:0}};
  // style (look.js ground=): paint/flat = wide, round-tipped toon blades in the painted lawn's colours; soft = the usual blades, gentler shading
  const ST=o.style||'', PT=(ST==='paint'||ST==='flat')&&window.LOOK&&LOOK.PAINT_GLSL;
  const geo=PT?clumpGeo(3,.034,.75):clumpGeo(3); if(PT) U.uSP.value*=1.3;
  const m=new T.MeshStandardMaterial({roughness:.82,metalness:0,side:T.DoubleSide});
  m.userData.noEnvScale=true;
  m.onBeforeCompile=function(sh){
    T.Material.prototype.onBeforeCompile.call(this,sh); // the game's own patch (glow tags, sky light by depth)
    Object.assign(sh.uniforms,U);
    sh.vertexShader=sh.vertexShader.replace('#include <common>',`#include <common>
attribute vec2 gk; uniform float uTime,uR,uSP,uN,uH,uMW,uUV,uOn; uniform vec2 uCam; uniform vec3 uP; uniform sampler2D uMask,uG,uPave; uniform float uPW,uPOn,uHR;
varying vec3 vGC; varying float vGY;
float gh(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float gH1(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5453);}
float gVN(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(gH1(i),gH1(i+vec2(1,0)),f.x),mix(gH1(i+vec2(0,1)),gH1(i+vec2(1,1)),f.x),f.y);}
vec3 gPos; vec3 gNor;`+(PT?LOOK.PAINT_GLSL:'')+(ST==='soft'?'#define G_SOFT\n':''))
    .replace('#include <beginnormal_vertex>',`
  float id=float(gl_InstanceID), gx=mod(id,uN), gz=floor(id/uN);
  vec2 cell=(vec2(gx,gz)-floor(uN*0.5))*uSP+floor(uCam/uSP)*uSP;
  float r1=gh(cell), r2=gh(cell+17.3), r3=gh(cell+5.7), r4=gh(cell+9.1);
  vec2 wp=cell+vec2(r1,r2)*uSP;
  float d=length(wp-uCam), fade=1.0-smoothstep(uR*0.3,uR*0.95,d);
  vec4 mk=texture2D(uMask,wp/uMW+0.5);
  float pvd=uPOn>0.5?texture2D(uPave,wp/uPW+0.5).r*4.0-2.0:2.0; // the new look's paving map: no blades on it, short ones right beside the kerb
  float hgt=uH*(0.6+0.8*r3)*fade*fade*smoothstep(0.35,0.75,mk.a)*smoothstep(0.02,0.16,pvd)*uOn;
  if(uHR>0.0){ float rr=length(wp), n=gVN(wp*0.8)*0.7+gVN(wp*2.6+5.1)*0.3, er=uHR+1.45+0.9*(n-0.5); hgt*=smoothstep(er-0.25,er+0.35,rr+0.3*(gVN(wp*6.0)-0.5)); } // thin out into the trampled earth round the shaft (same edge as look.js)
  float isF=step(gk.y,-0.5), r5=gh(cell+3.3), fl=isF*step(r5,0.06);
  float ang=r4*6.2832, ca=cos(ang), sa=sin(ang);
  vec3 lp=vec3(position.x*ca-position.z*sa, position.y, position.x*sa+position.z*ca); lp.xz*=mix(1.0,fl*(0.8+0.5*r1)*smoothstep(0.03,0.08,hgt),isF); // a flower shrinks away with its blade (no flat flowers left lying over the hole, the earth or the paving)
  float y=gk.x;
  // wind: slow gusts rolling across the field plus a quick flutter; the tips move most
  float gust=sin(dot(wp,vec2(0.11,0.07))*3.0-uTime*1.6)*0.5+0.5;
  vec2 wind=vec2(0.8,0.45)*(0.25+0.75*gust)*0.55+vec2(sin(uTime*3.1+r1*20.0),cos(uTime*2.7+r2*20.0))*0.08;
  vec2 lean=(vec2(r2,r3)-0.5)*0.5;
  // the player pushes blades aside
  vec2 dp=wp-uP.xz; float pd=length(dp); vec2 push=pd<0.7&&abs(uP.y)<0.6?normalize(dp+1e-4)*(0.7-pd)*1.6:vec2(0.0);
  vec2 bend=(wind+lean+push)*y*y;
  float hh=lp.y*hgt;
  gPos=vec3(wp.x+lp.x+bend.x*hgt, hh*(1.0-0.3*dot(bend,bend)), wp.y+lp.z+bend.y*hgt);
  gNor=normalize(mix(vec3(normal.x*ca-normal.z*sa,0.0,normal.x*sa+normal.z*ca),vec3(0.0,1.0,0.0),0.8)); // mostly facing up, so the blades take the same light as the ground they stand on
  // colour: the ground texture's colour here (a blurred look-up), a little darker at the root and a touch lighter at the tip, so the field blends into the ground
  vec3 gc=textureLod(uG,vec2(wp.x,-wp.y)*uUV,4.0).rgb*mk.rgb;
  if(uHR>0.0){ float lm=gVN(wp*0.13)*0.65+gVN(wp*0.41+3.7)*0.35; gc*=mix(vec3(0.82,0.86,0.8),vec3(1.1,1.08,0.92),lm); } // the new look's lawn patches (look.js), so blades match the ground
  `+(PT?`gc=lkPaintGrass(wp,textureLod(uG,vec2(wp.x,-wp.y)*uUV,4.0).rgb)*mk.rgb; vGC=gc*mix(0.7,0.94,y)*vec3(1.0+0.06*y,1.0+0.03*y,1.0-0.12*y)*(0.95+0.1*r3);`:`
  #ifdef G_SOFT
  vGC=gc*mix(0.85,1.04,y)*(0.95+0.1*r3);
  #else
  vGC=gc*mix(0.72,1.06,y)*vec3(1.0+0.05*y*r1,1.0+0.02*y,1.0-0.08*y)*(0.92+0.16*r3);
  #endif
  `)+`vGY=y;
  if(isF>0.5){ bool ctr=length(position.xz)<0.001; vGC=r5<0.045?(ctr?vec3(0.85,0.55,0.05):vec3(0.8,0.8,0.74)):vec3(0.85,0.62,0.04); }
  vec3 objectNormal=gNor;`)
    .replace('#include <begin_vertex>','vec3 transformed=gPos;');
    sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vGC; varying float vGY;')
      .replace('vec4 diffuseColor = vec4( diffuse, opacity );','vec4 diffuseColor = vec4( vGC, opacity );')
    if(ST) sh.fragmentShader=sh.fragmentShader.replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\nnormal=normalize(vNormal);'); // both sides of a blade lit alike (no dark backs)
  };
  m.customProgramCacheKey=function(){ return T.Material.prototype.customProgramCacheKey.call(this)+'|grass'+ST; };
  const mesh=new T.Mesh(geo,m); mesh.frustumCulled=false; mesh.receiveShadow=true; mesh.castShadow=false; mesh.name='grassBlades'; mesh.userData.live=true;
  mesh.userData.noAO=true; // the blades are placed in the shader: other passes (corner shading) can't draw them
  function setPave(p){ U.uPave.value=p.lkPave.value; U.uPW.value=p.lkPW.value; U.uPOn.value=p.lkPOn.value; U.uHR.value=p.lkHR.value; }
  function setRadius(r,sp){ U.uR.value=r; if(sp) U.uSP.value=sp; const n=Math.ceil(2*r/U.uSP.value)+1; U.uN.value=n; geo.instanceCount=n*n; }
  setRadius(U.uR.value);
  // mask: list of {circle:[x,z,r]} / {box:[x0,x1,z0,z1]} / {line:[[x,z],...],w} / {ring:[x,z,r],w}; tint(x,z,colour) gives the ground's tint
  function mask(list,tint){
    const s=MASK_PX/MASK_W, X=x=>(x+MASK_W/2)*s, Z=z=>(z+MASK_W/2)*s;
    // ground tint in rgb (the ground mesh multiplies its texture by it), grass allowed in alpha
    const id=g2.createImageData(MASK_PX,MASK_PX), c=new T.Color(), N=64, tc=[];
    for(let j=0;j<=N;j++) for(let i=0;i<=N;i++){ tint((i/N-.5)*MASK_W,(j/N-.5)*MASK_W,c); tc.push(c.r,c.g,c.b); }
    for(let y=0;y<MASK_PX;y++) for(let x=0;x<MASK_PX;x++){ const fi=x/MASK_PX*N, fj=y/MASK_PX*N, i=fi|0, j=fj|0, k=(j*(N+1)+i)*3, p=(y*MASK_PX+x)*4;
      for(let ch=0;ch<3;ch++) id.data[p+ch]=Math.min(255,tc[k+ch]*255); id.data[p+3]=255; }
    g2.putImageData(id,0,0);
    g2.globalCompositeOperation='destination-out'; g2.fillStyle='#000'; g2.strokeStyle='#000'; g2.lineCap='round'; g2.lineJoin='round';
    for(const e of list){
      if(e.circle){ g2.beginPath(); g2.arc(X(e.circle[0]),Z(e.circle[1]),e.circle[2]*s,0,Math.PI*2); g2.fill(); }
      else if(e.box){ const [x0,x1,z0,z1]=e.box; g2.fillRect(X(x0),Z(z0),(x1-x0)*s,(z1-z0)*s); }
      else if(e.ring){ g2.lineWidth=e.w*s; g2.beginPath(); g2.arc(X(e.ring[0]),Z(e.ring[1]),e.ring[2]*s,0,Math.PI*2); g2.stroke(); }
      else if(e.line){ g2.lineWidth=e.w*s; g2.beginPath(); e.line.forEach((p,i)=>i?g2.lineTo(X(p[0]),Z(p[1])):g2.moveTo(X(p[0]),Z(p[1]))); g2.stroke(); }
      else if(e.outside){ g2.beginPath(); g2.rect(0,0,MASK_PX,MASK_PX); g2.arc(X(0),Z(0),e.outside*s,0,Math.PI*2,true); g2.fill('evenodd'); } }
    g2.globalCompositeOperation='source-over';
    // the canvas keeps rgb where alpha is 0 only as black; grass colour there never shows (no blades), so that is fine
    maskT.needsUpdate=true; }
  function update(t,cam,player,on){ U.uTime.value=t; U.uCam.value.set(cam.x,cam.z); if(player) U.uP.value.copy(player); U.uOn.value=on?1:0; mesh.visible=!!on; }
  return {mesh,mask,update,setRadius,setPave,U};
}
window.GRASS={make,MASK_W};
})();
