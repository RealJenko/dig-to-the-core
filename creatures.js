// Dig to the Core: little underground creatures that pop out of the shaft walls (glow worm, mole, crystal beetle), built from code.
// Loaded as a normal script by index.html and preview/creatures.html.
// CRITTERS.build(kind, hue) gives a THREE.Group in metres: the hole in the wall is at the origin, the wall is the x-y plane and the creature
// comes out along +z (up is +y). CRITTERS.pose(g, t, out, now) animates it: t = seconds, out = 0 (inside the wall) to 1 (all the way out).
// CRITTERS.hole(r) gives a dark hole with a crumbly rim, to stick on the wall. Glowing materials carry userData.glow (the game's High graphics).
(function(){
const T=window.THREE;
const MC={};
function M(hex,o){ o=o||{}; const k=hex+JSON.stringify(o); if(MC[k]) return MC[k];
  let m; if(o.glow){ m=new T.MeshBasicMaterial({color:hex,toneMapped:false,transparent:o.a!=null,opacity:o.a??1}); m.userData.glow=true; }
  else { m=new T.MeshStandardMaterial({color:hex,roughness:o.r??.6,metalness:o.m??0,flatShading:!!o.flat,emissive:o.e||'#000',emissiveIntensity:o.ek??1});
    m.color.convertSRGBToLinear(); if(o.e) m.emissive.convertSRGBToLinear(); }
  return MC[k]=m; }
function mesh(geo,m,x,y,z,sx,sy,sz){ const o=new T.Mesh(geo,m); o.position.set(x||0,y||0,z||0); if(sx!=null) o.scale.set(sx,sy??sx,sz??sx); o.castShadow=true; return o; }
const sph=(r,a,b)=>new T.SphereGeometry(r,a||16,b||12), cyl=(r1,r2,h,s)=>new T.CylinderGeometry(r1,r2,h,s||8);
function stick(a,b,r,m){ // a thin rod from point a to point b
  const d=new T.Vector3().subVectors(b,a), o=new T.Mesh(cyl(r,r,d.length(),6),m); o.position.copy(a).addScaledVector(d,.5);
  o.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),d.clone().normalize()); return o; }
function eye(r,x,y,z,g){ const w=mesh(sph(r,12,10),M('#ffffff',{r:.3}),x,y,z); const p=mesh(sph(r*.58,10,8),M('#1a1210',{r:.2}),0,0,r*.55); w.add(p);
  const h=mesh(sph(r*.2,8,6),M('#ffffff',{glow:1}),r*.2,r*.25,r*.95); w.add(h); g.add(w); return w; }

// ---- glow worm: a soft, segmented worm with glowing stripes and little feelers, wriggling out head first ----
function worm(hue){
  const g=new T.Group(), body=M(hue||'#b8e08a',{r:.55,e:hue||'#9be36a',ek:.25}), glow=M('#c8ff7a',{glow:1}), segs=[];
  for(let i=0;i<8;i++){ const r=.05-i*.0035, s=new T.Group(); s.add(mesh(sph(r,16,12),body,0,0,0,1,.92,1.05));
    if(i>0&&i%2===0) s.add(mesh(new T.TorusGeometry(r*.98,r*.13,6,20),glow,0,0,0)); segs.push(s); g.add(s); }
  const head=segs[0];
  eye(.017,.022,.022,.036,head); eye(.017,-.022,.022,.036,head);
  const mouth=mesh(new T.TorusGeometry(.012,.003,6,12,Math.PI),M('#3a2a1a',{r:.6}),0,-.008,.048); mouth.rotation.z=Math.PI; head.add(mouth);
  for(const sx of [1,-1]){ const a=new T.Vector3(sx*.015,.04,.01), b=new T.Vector3(sx*.035,.085,.03); head.add(stick(a,b,.0035,body)); head.add(mesh(sph(.011,10,8),glow,b.x,b.y,b.z)); }
  g.userData={kind:'worm',segs,len:.075}; return g; }

// ---- mole: a chubby velvet digger with a big pink nose, tiny squinting eyes and broad pink paws ----
function mole(){
  const g=new T.Group(), fur=M('#5a4a44',{r:.95}), belly=M('#8a7466',{r:.95}), pink=M('#f29a9a',{r:.5}), claw=M('#f4e6d0',{r:.4});
  const bodyG=new T.Group(); g.add(bodyG);
  bodyG.add(mesh(sph(.11,20,16),fur,0,0,-.05,1,.9,1.25)); bodyG.add(mesh(sph(.08,16,12),belly,0,-.04,-.01,1,.7,1.1));
  const head=new T.Group(); head.position.set(0,.01,.09); bodyG.add(head);
  head.add(mesh(sph(.078,18,14),fur,0,0,0,1,.92,1.05));
  head.add(mesh(sph(.034,14,10),fur,0,-.008,.065,1,.85,1.1)); // snout
  head.add(mesh(sph(.024,14,10),pink,0,-.004,.098)); // nose
  for(const sx of [1,-1]){ const e=mesh(sph(.012,10,8),M('#140c08',{r:.2}),sx*.034,.028,.058,1,.45,1); e.rotation.z=sx*.25; head.add(e); // squinting eyes
    head.add(mesh(sph(.012,8,6),M('#f7b0a8',{r:.6}),sx*.05,-.006,.05,1,.7,.6)); // rosy cheeks
    for(let k=0;k<3;k++) head.add(stick(new T.Vector3(sx*.022,-.004+(k-1)*.006,.088),new T.Vector3(sx*.075,.004+(k-1)*.014,.1),.0016,M('#2a201c',{r:.5}))); }
  const paws=[];
  for(const sx of [1,-1]){ const p=new T.Group(); p.position.set(sx*.075,-.04,.1); bodyG.add(p);
    p.add(mesh(sph(.038,14,10),pink,0,0,0,1.15,.45,1)); for(let k=0;k<4;k++){ const c=mesh(new T.ConeGeometry(.007,.028,6),claw,(k-1.5)*.016,0,.04); c.rotation.x=Math.PI/2; p.add(c); }
    p.rotation.z=sx*.5; paws.push(p); }
  g.userData={kind:'mole',head,paws,bodyG}; return g; }

// ---- crystal beetle: a dark, round beetle with glowing crystals growing out of its shell ----
function beetle(hue){
  const g=new T.Group(), shell=M('#2c2440',{r:.35,m:.3}), dark=M('#1a1424',{r:.6}), cg=M(hue||'#9a7bff',{glow:1}), cs=M(hue||'#b9a2ff',{r:.15,e:hue||'#7a5cff',ek:.5});
  const bodyG=new T.Group(); g.add(bodyG);
  const sh=mesh(sph(.07,20,14,),shell,0,.02,-.01,1,.62,1.25); bodyG.add(sh);
  bodyG.add(mesh(new T.BoxGeometry(.003,.05,.17),dark,0,.055,-.01)); // the line where the wing cases meet
  const head=mesh(sph(.035,14,10),dark,0,.01,.085,1,.8,.9); bodyG.add(head);
  eye(.011,.02,.022,.1,bodyG); eye(.011,-.02,.022,.1,bodyG);
  for(const sx of [1,-1]){ bodyG.add(stick(new T.Vector3(sx*.012,.03,.11),new T.Vector3(sx*.045,.075,.15),.0022,dark)); bodyG.add(mesh(sph(.007,8,6),cg,sx*.045,.075,.15)); }
  const crys=[]; [[0,.06,-.03,.022,.07,0,0],[.03,.05,-.06,.016,.05,.4,-.3],[-.032,.052,-.055,.017,.055,-.4,-.25],[.012,.048,.03,.012,.035,.2,.3],[-.018,.045,.035,.011,.03,-.3,.25]]
    .forEach(([x,y,z,r,h,rz,rx],i)=>{ const p=new T.LatheGeometry([new T.Vector2(0,0),new T.Vector2(r,0),new T.Vector2(r,h),new T.Vector2(0,h+r*1.6)],6);
      const c=mesh(p,i%2?cs:cg,x,y,z); c.rotation.set(rx,i,rz); bodyG.add(c); crys.push(c); });
  const legs=[];
  for(const sx of [1,-1]) for(let k=0;k<3;k++){ const L=new T.Group(); L.position.set(sx*.05,0,.04-k*.05); bodyG.add(L);
    L.add(stick(new T.Vector3(0,0,0),new T.Vector3(sx*.04,.015,0),.004,dark)); L.add(stick(new T.Vector3(sx*.04,.015,0),new T.Vector3(sx*.065,-.025,(1-k)*.015),.0035,dark)); legs.push(L); }
  g.userData={kind:'beetle',legs,crys,bodyG}; return g; }

function hole(r){ // a dark hole with a crumbly rim, facing +z
  const g=new T.Group(), dk=M('#120a05',{r:1}), rim=M('#5a3a22',{r:1,flat:true});
  const d=new T.Mesh(new T.CircleGeometry(r,20),dk); d.position.z=.004; g.add(d);
  for(let k=0;k<9;k++){ const a=k/9*Math.PI*2+.3, c=mesh(new T.IcosahedronGeometry(r*.28,0),rim,Math.cos(a)*r*1.05,Math.sin(a)*r*1.05,.01,1,1,.55); c.rotation.set(k,k*2,k*3); g.add(c); }
  return g; }

function build(kind,hue){ if(window.CRITTERS.model){ const g=window.CRITTERS.model(kind,hue); if(g) return g; } /* the game sets CRITTERS.model to its Blender creatures (models/creaturesmodels_glb.js) */
  return kind==='worm'?worm(hue):kind==='mole'?mole():beetle(hue); }

function pose(g,t,out,now){ const u=g.userData, o=Math.max(0,Math.min(1,out));
  if(u.kind==='worm'){ // wriggles out head first; the tail stays in the hole
    const ext=o*u.segs.length; u.segs.forEach((s,i)=>{ const z=(ext-i)*u.len*.75-.02, k=Math.max(0,Math.min(1,ext-i));
      s.visible=z>-.06; s.position.set(Math.sin(t*6-i*.9)*.025*k,Math.sin(t*3-i*.7)*.01*k+(i?0:.01),Math.max(-.05,z)); s.rotation.y=Math.cos(t*6-i*.9)*.3*k; });
    u.segs[0].rotation.x=-.15+Math.sin(t*2.3)*.12; }
  else if(u.kind==='mole'){ // pops out, looks about, waves its paws
    u.bodyG.position.set(0,0,-.2+o*.25); u.bodyG.rotation.x=-.2*(1-o);
    u.head.rotation.y=Math.sin(t*1.7)*.35*o; u.head.rotation.x=Math.sin(t*2.9)*.08;
    u.paws.forEach((p,i)=>{ p.rotation.x=Math.sin(t*9+i*Math.PI)*.45*o; }); }
  else { // scuttles out, legs going, crystals pulsing
    u.bodyG.position.set(Math.sin(t*1.3)*.02*o,.0,-.15+o*.22); u.bodyG.rotation.y=Math.sin(t*1.3)*.25*o;
    u.legs.forEach((L,i)=>{ L.rotation.y=Math.sin(t*16+i*2.1)*.35*o; L.rotation.z=Math.cos(t*16+i*2.1)*.15*o; });
    const p=.85+.15*Math.sin(t*4); u.crys.forEach((c,i)=>c.scale.setScalar(p+(i%2)*.05)); }
}

window.CRITTERS={model:null,build,pose,hole,KINDS:['worm','mole','beetle'],NAMES:{worm:'Glow worm',mole:'Mole',beetle:'Crystal beetle'}};
})();
