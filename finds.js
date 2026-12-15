// Dig to the Core: the rare finds (3 per layer, 30 in all), their names, texts and little 3D models built from code.
// Loaded as a normal script by index.html (collection book, museum cases) and preview/buildings.html (museum preview).
// FINDS.list[i] = {name, layer, text}; FINDS.build(i) gives a THREE.Group in metres, resting on y=0 (about 10-20 cm across),
// FINDS.glowMats lists the materials that should glow in the game's High graphics.
(function(){
const T=window.THREE;
const MC={};
function M(hex,o){ o=o||{}; const k=hex+JSON.stringify(o); if(MC[k]) return MC[k];
  let m; if(o.glow){ m=new T.MeshBasicMaterial({color:hex,toneMapped:false}); m.userData.glow=true; }
  else { m=new T.MeshStandardMaterial({color:hex,roughness:o.r??.6,metalness:o.m??0,flatShading:!!o.flat,transparent:o.a!=null,opacity:o.a??1,emissive:o.e||'#000',emissiveIntensity:o.ek??1});
    m.color.convertSRGBToLinear(); if(o.e) m.emissive.convertSRGBToLinear(); }
  return MC[k]=m; }
function mesh(geo,m,x,y,z,rx,ry,rz,sx,sy,sz){ const o=new T.Mesh(geo,m); o.position.set(x||0,y||0,z||0); o.rotation.set(rx||0,ry||0,rz||0); if(sx!=null) o.scale.set(sx,sy??sx,sz??sx); o.castShadow=true; return o; }
const cyl=(r1,r2,h,s)=>new T.CylinderGeometry(r1,r2,h,s||20), sph=(r,a,b)=>new T.SphereGeometry(r,a||16,b||12);
function lumpy(r,seed,det,amt){ const g=new T.IcosahedronGeometry(r,det||1), p=g.attributes.position; let s=seed*9301+7;
  const R=()=>(s=(s*16807)%2147483647)/2147483647; const seen=new Map();
  for(let i=0;i<p.count;i++){ const k=p.getX(i).toFixed(4)+','+p.getY(i).toFixed(4)+','+p.getZ(i).toFixed(4); if(!seen.has(k)) seen.set(k,1+(R()-.5)*(amt||.35)); const f=seen.get(k); p.setXYZ(i,p.getX(i)*f,p.getY(i)*f,p.getZ(i)*f); }
  g.computeVertexNormals(); return g; }
function gem(r,h,sides){ // a cut gem: a flat top, a crown and a pointed pavilion
  const pts=[new T.Vector2(0,-h*.62),new T.Vector2(r,0),new T.Vector2(r*.62,h*.3),new T.Vector2(0,h*.3)]; return new T.LatheGeometry(pts,sides||8); }
function prism(r,h,tip){ // a crystal: a six-sided column with a pointed top
  const pts=[new T.Vector2(0,0),new T.Vector2(r,0),new T.Vector2(r,h),new T.Vector2(0,h+tip)]; return new T.LatheGeometry(pts,6); }
function shape(pts,depth,bev){ const s=new T.Shape(); pts.forEach((p,i)=>i?s.lineTo(p[0],p[1]):s.moveTo(p[0],p[1]));
  const g=new T.ExtrudeGeometry(s,{depth,bevelEnabled:!!bev,bevelSize:bev||0,bevelThickness:bev||0,bevelSegments:2,curveSegments:12}); g.translate(0,0,-depth/2); return g; }
function ellipse(rx,ry,n){ const p=[]; for(let i=0;i<n;i++){ const a=i/n*Math.PI*2; p.push([Math.cos(a)*rx,Math.sin(a)*ry]); } return p; }

const B=[ // one builder per find, in order
  // ---- Topsoil ----
  g=>{ const cu=M('#b9743c',{r:.45,m:.3}), dk=M('#8a5228',{r:.5,m:.3}); // old copper coin, lying a little tilted, with a wheat sheaf
    const c=new T.Group(); c.add(mesh(cyl(.042,.042,.007,32),cu,0,.0035)); c.add(mesh(new T.TorusGeometry(.039,.0035,6,32),cu,0,.007,0,Math.PI/2));
    for(let k=-1;k<=1;k++) c.add(mesh(new T.BoxGeometry(.003,.0025,.04),dk,k*.008,.008,.004,0,k*.25)); c.add(mesh(sph(.006,8,6),dk,0,.008,-.016,0,0,0,1,.4,1.6));
    c.rotation.set(.12,0,.08); c.position.y=.004; g.add(c); },
  g=>{ const ru=M('#8b4a2b',{r:.85,m:.2,flat:true}), dk=M('#3a2216',{r:.9}); // rusty horseshoe, lying flat
    g.add(mesh(new T.TorusGeometry(.055,.013,8,24,Math.PI*1.45),ru,0,.012,0,-Math.PI/2,0,Math.PI*.775,1,1,.7));
    for(const f of [.1,.24,.38,.62,.76,.9]){ const b=Math.PI*(.775+f*1.45); g.add(mesh(new T.BoxGeometry(.007,.006,.007),dk,Math.cos(b)*.055,.0205,-Math.sin(b)*.055)); } },
  g=>{ g.add(mesh(sph(.032,20,16),M('#2f7fd6',{r:.12,a:.85}),0,.032)); // blue glass marble with a white twist inside
    g.add(mesh(new T.TorusGeometry(.016,.005,6,20),M('#f4f8ff',{r:.3}),0,.032,0,.6,.4,0,1,1,.5)); g.add(mesh(sph(.007,8,6),M('#ffffff',{r:.1}),.012,.05,.016)); },
  // ---- Clay ----
  g=>{ const cl=M('#e9dfcc',{r:.75}); // white clay pipe
    g.add(mesh(cyl(.018,.014,.038,16),cl,-.045,.026)); g.add(mesh(cyl(.013,.013,.004,16),M('#5a4232',{r:.9}),-.045,.044));
    g.add(mesh(cyl(.0055,.0045,.13,10),cl,.02,.012,0,0,0,Math.PI/2+.06)); g.add(mesh(sph(.009,10,8),cl,-.045,.008)); },
  g=>{ const tc=new T.MeshStandardMaterial({color:new T.Color('#c4643a').convertSRGBToLinear(),roughness:.8,side:T.DoubleSide}), bl=new T.MeshStandardMaterial({color:new T.Color('#2f5f9a').convertSRGBToLinear(),roughness:.7,side:T.DoubleSide}); // painted pot shard: a curved piece of a pot with a blue band and dots
    const sh=new T.Group(); sh.position.set(0,.03,0); sh.rotation.set(-1.15,.3,0); g.add(sh);
    const arc=(r,h,y,m)=>{ const c=new T.CylinderGeometry(r,r,h,20,1,true,-.6,1.2); c.translate(0,y,-r); sh.add(mesh(c,m)); };
    arc(.09,.08,0,tc); arc(.0912,.014,.012,bl); for(let k=-2;k<=2;k++) sh.add(mesh(sph(.004,6,4),M('#f2ead8',{r:.6}),Math.sin(k*.22)*.0915,-.018,Math.cos(k*.22)*.0915-.09)); },
  g=>{ const cl=M('#b8683e',{r:.8}), dk=M('#3a2418',{r:.9}); // little clay figure: a round body, head, stubby arms, two dots for eyes
    g.add(mesh(cyl(.022,.032,.06,14),cl,0,.03)); g.add(mesh(sph(.022,14,10),cl,0,.078)); for(const s of [-1,1]) g.add(mesh(cyl(.007,.008,.035,8),cl,s*.03,.045,0,0,0,s*.7));
    for(const s of [-1,1]) g.add(mesh(sph(.0035,6,4),dk,s*.008,.082,.02)); g.add(mesh(new T.BoxGeometry(.012,.002,.002),dk,0,.071,.021)); },
  // ---- Gravel ----
  g=>{ const fl=M('#5f5c58',{r:.4,flat:true}); // flint arrowhead, chipped
    g.add(mesh(shape([[0,.06],[.026,-.01],[.012,-.024],[.006,-.04],[-.006,-.04],[-.012,-.024],[-.026,-.01]],.008,.002),fl,0,.008,0,-Math.PI/2,0,0)); },
  g=>{ g.add(mesh(lumpy(.03,3,1,.45),M('#f2c14e',{r:.3,m:.35,flat:true}),0,.026,0,.3,.2,0,1.2,.8,1)); }, // gold nugget
  g=>{ const cols=['#6e3020','#d9c3a0','#a8582f','#efe4d2','#7a3524','#e6d6b8']; // banded agate: a rough pebble cut open, wavy bands on the flat face
    g.add(mesh(lumpy(.05,13,1,.25),M('#8a6a52',{r:.95,flat:true}),0,.018,0,0,0,0,1,.4,.8));
    for(let k=0;k<6;k++){ const r=.044-k*.0068, pts=[]; for(let i=0;i<24;i++){ const a=i/24*Math.PI*2; pts.push([Math.cos(a)*r*(1+.12*Math.sin(3*a+k)),Math.sin(a)*r*.78*(1+.1*Math.cos(2*a+k*.7))]); }
      g.add(mesh(shape(pts,.002),M(cols[k],{r:.25}),k*.0012,.034+k*.0006,k*.001,-Math.PI/2)); } },
  g=>{ const st=M('#d9c9a2',{r:.8}), dk=M('#b8a67e',{r:.85}); // spiral shell fossil: ribbed coils winding in, set in a bit of rock
    g.add(mesh(lumpy(.05,5,1,.2),M('#cbbd99',{r:.95,flat:true}),0,.01,0,0,0,0,1.3,.3,1)); const sp=new T.Group(); sp.position.set(0,.056,0); sp.rotation.set(Math.PI/2-.25,0,0); g.add(sp); // standing on its edge
    for(let i=0;i<72;i++){ const a=i*.22, r=.048*Math.exp(-i*.03); sp.add(mesh(sph(r*.34,10,8),i%3?st:dk,Math.cos(a)*r,0,Math.sin(a)*r,0,-a,0,1,.75,.75)); }
    sp.add(mesh(cyl(.016,.016,.012,16),dk,0,0,0)); },
  g=>{ const sl=M('#cfc0a0',{r:.9}), bn=M('#7d6a4c',{r:.8}); // fish fossil on a slab
    g.add(mesh(new T.BoxGeometry(.16,.02,.1),sl,0,.01)); g.add(mesh(shape(ellipse(.045,.016,20),.004),bn,-.005,.021,0,-Math.PI/2));
    g.add(mesh(shape([[0,0],[.025,.02],[.02,0],[.025,-.02]],.004),bn,.035,.021,0,-Math.PI/2));
    for(let k=0;k<7;k++) g.add(mesh(new T.BoxGeometry(.002,.003,.026-Math.abs(k-3)*.003),M('#e8dcc0',{r:.8}),-.032+k*.009,.024,0));
    g.add(mesh(sph(.004,6,4),M('#3a2e20'),-.038,.024,-.004)); },
  g=>{ const st=M('#d6c39a',{r:.85}), dot=M('#a8916a',{r:.9}); // sea urchin fossil: a dome with five rows of dots
    g.add(mesh(sph(.045,24,12,),st,0,0,0,0,0,0,1,.65,1)); g.children[0].geometry=new T.SphereGeometry(.045,24,12,0,Math.PI*2,0,Math.PI/2);
    for(let r=0;r<5;r++) for(let k=1;k<6;k++){ const a=r/5*Math.PI*2, el=k/6*Math.PI/2; g.add(mesh(sph(.004,6,4),dot,Math.cos(a)*Math.sin(el)*.046,Math.cos(el)*.03,Math.sin(a)*Math.sin(el)*.046)); } },
  // ---- Granite ----
  g=>{ const q=M('#eef4f8',{r:.08,a:.8}), base=M('#9b8f86',{r:.9,flat:true}); // quartz crystal cluster
    g.add(mesh(lumpy(.04,7,1,.3),base,0,.01,0,0,0,0,1.3,.4,1));
    [[0,0,0,.016,.09],[.025,.01,.5,.012,.065],[-.022,-.008,-.45,.011,.06],[.006,-.022,-.3,.009,.045]].forEach(([x,z,t,r,h])=>g.add(mesh(prism(r,h,r*1.6),q,x,.012,z,t*.5,0,t))); },
  g=>{ g.add(mesh(new T.DodecahedronGeometry(.034,0),M('#8e1626',{r:.15,e:'#3a0008',ek:.6}),0,.03,0,.4,.3,.1)); }, // garnet
  g=>{ g.add(mesh(lumpy(.055,11,1,.25),M('#6d6560',{r:.95,flat:true}),0,.026,0,0,.4,0,1.2,.5,1)); // a rock with bright threads of silver running over it
    const sv=M('#eef1f4',{r:.15,m:.3,e:'#30343a',ek:.6}), tube=(pts,r)=>g.add(mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p=>new T.Vector3(...p))),20,r,5),sv));
    tube([[-.064,.03,.01],[-.03,.052,.004],[0,.056,-.006],[.03,.053,.006],[.064,.03,-.004]],.0045); tube([[-.01,.056,-.004],[.004,.05,.03],[.012,.03,.05]],.003); tube([[.02,.055,0],[.03,.047,-.035],[.034,.03,-.05]],.0028); },
  g=>{ g.add(mesh(new T.TetrahedronGeometry(.05,0),M('#16141c',{r:.05,flat:true}),0,.02,0,.6,.2,.9,1.3,.5,.8)); }, // obsidian shard, glassy black
  g=>{ const am=M('#9b5fd6',{r:.15,e:'#2a0a40',ek:.5,flat:true}); // amethyst geode, cut in half: a grey bowl lined with purple crystals
    const gg=new T.Group(); gg.position.set(0,.045,0); gg.rotation.set(.55,0,0); g.add(gg);
    gg.add(mesh(new T.SphereGeometry(.05,18,10,0,Math.PI*2,Math.PI/2,Math.PI/2),new T.MeshStandardMaterial({color:new T.Color('#7a756f').convertSRGBToLinear(),roughness:.95,flatShading:true,side:T.DoubleSide})));
    gg.add(mesh(new T.RingGeometry(.043,.05,24),new T.MeshStandardMaterial({color:new T.Color('#d8d0e0').convertSRGBToLinear(),roughness:.6,side:T.DoubleSide}),0,0,0,-Math.PI/2));
    for(let k=0;k<64;k++){ const a=k*2.39, el=Math.PI/2+.12+(k%8)*.18, d=new T.Vector3(Math.cos(a)*Math.sin(el),Math.cos(el),Math.sin(a)*Math.sin(el)); const c=mesh(new T.ConeGeometry(.0065,.02,6),am); c.position.copy(d).multiplyScalar(.042); c.lookAt(0,0,0); c.rotateX(Math.PI/2); gg.add(c); } },
  g=>{ g.add(mesh(cyl(.03,.03,.07,6),M('#3b3b42',{r:.8,flat:true}),0,.035)); g.add(mesh(cyl(.03,.026,.008,6),M('#4c4c55',{r:.8,flat:true}),0,.074)); }, // a tiny perfect basalt column
  // ---- Upper mantle ----
  g=>{ g.add(mesh(gem(.03,.05,8),M('#8fd13a',{r:.1,e:'#1e3a00',ek:.5,flat:true}),0,.031,0,.25,0,.1)); }, // peridot
  g=>{ g.add(mesh(new T.OctahedronGeometry(.032,1),M('#dff2ff',{r:.15,e:'#2a4050',ek:.5,flat:true}),0,.034,0,.2,.6,0,1,1.15,1)); }, // rough diamond
  g=>{ g.add(mesh(sph(.028,20,14),M('#ff9a3a',{glow:true}),0,.03)); g.add(mesh(sph(.036,20,14),M('#ffcf8a',{a:.35,r:.1}),0,.03)); }, // glowing mantle pearl
  // ---- Lower mantle ----
  g=>{ const bl=M('#2f6bff',{r:.1,e:'#081a50',ek:.6,flat:true}); [[0,0,0,.016,.07],[.02,.008,.5,.012,.05],[-.018,-.01,-.5,.012,.045]].forEach(([x,z,t,r,h])=>g.add(mesh(prism(r,h,r*1.4),bl,x,0,z,t*.4,0,t))); }, // blue deep crystal
  g=>{ g.add(mesh(gem(.034,.05,10),M('#d0102e',{r:.1,e:'#400008',ek:.6,flat:true}),0,.031,0,.2,.3,0)); }, // ruby
  g=>{ g.add(mesh(lumpy(.045,17,1,.25),M('#2c2630',{r:.9,flat:true}),0,.03,0,0,0,0,1,.7,1)); // star stone: a dark pebble with a glowing star in it
    const st=[]; for(let k=0;k<10;k++){ const a=k/10*Math.PI*2+Math.PI/2, r=k%2?.011:.026; st.push([Math.cos(a)*r,Math.sin(a)*r]); } g.add(mesh(shape(st,.004),M('#fff0a0',{glow:true}),0,.062,0,-Math.PI/2)); },
  // ---- Outer core ----
  g=>{ const p=[]; for(let i=0;i<=12;i++){ const t=i/12, a=t*Math.PI; p.push(new T.Vector2(Math.sin(a)*.03*(1-t*.55)+.0001,.075*(1-t)-.0)); } // iron droplet: a shiny teardrop lying on its side
    g.add(mesh(new T.LatheGeometry(p.reverse(),20),M('#9aa3ad',{r:.15,m:.3}),0,.021,0,0,0,Math.PI/2-.2)); },
  g=>{ g.add(mesh(lumpy(.04,23,1,.4),M('#2e2a2a',{r:.85,flat:true}),0,.03)); const fi=M('#5c5a5a',{r:.6,m:.3}); // lodestone with iron filings standing up
    for(let k=0;k<26;k++){ const a=k*2.39, el=.3+(k%5)*.22, x=Math.cos(a)*Math.sin(el), z=Math.sin(a)*Math.sin(el), y=Math.cos(el); const f=mesh(new T.ConeGeometry(.002,.02,4),fi,x*.044,.03+y*.04,z*.044); f.lookAt(x*2,.03+y*2,z*2); f.rotateX(Math.PI/2); g.add(f); } },
  g=>{ const mt=M('#c8b8a0',{r:.2,m:.3}); g.add(mesh(cyl(.045,.05,.006,24),mt,0,.003)); // frozen metal splash: a crown of drops round a little column
    for(let k=0;k<9;k++){ const a=k/9*Math.PI*2; g.add(mesh(cyl(.004,.007,.035,8),mt,Math.cos(a)*.036,.02,Math.sin(a)*.036,Math.sin(a)*.4,0,-Math.cos(a)*.4)); g.add(mesh(sph(.006,8,6),mt,Math.cos(a)*.043,.04,Math.sin(a)*.043)); }
    g.add(mesh(cyl(.006,.01,.05,10),mt,0,.028)); g.add(mesh(sph(.01,10,8),mt,0,.062)); },
  // ---- Inner core ----
  g=>{ const ir=M('#f3e3b0',{r:.2,m:.3,e:'#3a2a00',ek:.5}); // core crystal: stacked iron cubes, warm white-gold
    [[0,0,0,.04],[.03,.01,.6,.026],[-.026,-.012,.3,.022],[.004,.028,.9,.02]].forEach(([x,z,r,s])=>g.add(mesh(new T.BoxGeometry(s,s,s),ir,x,s*.5+(r>.5?.01:0),z,0,r,r>.5?.5:0))); },
  g=>{ const gl=M('#7ff0ff',{glow:true}), br=M('#c9a24a',{r:.35,m:.3}); // humming orb: a glowing ball in two brass rings
    g.add(mesh(sph(.022,18,14),gl,0,.05)); g.add(mesh(new T.TorusGeometry(.036,.003,6,32),br,0,.05,0,.4,0,0)); g.add(mesh(new T.TorusGeometry(.036,.003,6,32),br,0,.05,0,Math.PI/2,.9,0));
    g.add(mesh(cyl(.012,.02,.012,12),br,0,.006)); g.add(mesh(cyl(.003,.003,.02,6),br,0,.02)); },
  g=>{ const s=new T.Shape(); s.moveTo(0,-.035); s.bezierCurveTo(-.06,.005,-.03,.045,0,.02); s.bezierCurveTo(.03,.045,.06,.005,0,-.035); // heart of the Earth: a glowing heart-shaped stone on a dark stand
    const hg=new T.ExtrudeGeometry(s,{depth:.02,bevelEnabled:true,bevelSize:.008,bevelThickness:.01,bevelSegments:3,curveSegments:16}); hg.translate(0,0,-.01);
    const h=mesh(hg,M('#e8401c',{r:.35,e:'#ff3a10',ek:.75}),0,.05,0,-.25); g.add(h);
    g.add(mesh(cyl(.02,.026,.01,16),M('#3a2a20',{r:.8}),0,.005)); },
];
const L=[ // name, text
  ['Old copper coin','A worn penny with a wheat sheaf on it. Somebody lost it long ago.'],
  ['Rusty horseshoe','Still has a few nails in it. Lucky? Maybe.'],
  ['Blue glass marble','A glass marble with a white twist inside, from a game played a hundred years ago.'],
  ['Clay pipe','An old white clay pipe with a long, thin stem.'],
  ['Painted pot shard','A piece of a pot with a blue band round it.'],
  ['Little clay figure','A tiny figure with a round tummy. Whoever made it gave it a smile.'],
  ['Flint arrowhead','Chipped into shape from flint, sharp even now.'],
  ['Gold nugget','A real lump of gold, washed into the gravel by an ancient river.'],
  ['Banded agate','Cut open, it shows rings of red, cream and brown like a slice of cake.'],
  ['Spiral shell fossil','The shell of a sea creature, turned to stone. This was once the sea floor!'],
  ['Fish fossil','A whole little fish pressed into the stone, every rib still there.'],
  ['Sea urchin fossil','A round sea urchin with five rows of dots, millions of years old.'],
  ['Quartz crystal','Clear six-sided crystals that grew in a crack in the granite.'],
  ['Garnet','A deep red twelve-sided crystal.'],
  ['Silver vein','A rock with bright threads of real silver running through it.'],
  ['Obsidian shard','Volcanic glass, black and sharp. It cooled too fast to make crystals.'],
  ['Amethyst geode','A dull rock that cracks open to show purple crystals inside.'],
  ['Tiny basalt column','A perfect six-sided column, just like the big ones, only small.'],
  ['Peridot','A bright green gem carried up from the mantle.'],
  ['Rough diamond','Squeezed out of plain carbon by the weight of the whole world above.'],
  ['Glowing mantle pearl','Warm to the touch and glowing softly. Nobody knows what it is.'],
  ['Blue deep crystal','A blue crystal that only grows deep down, under huge pressure.'],
  ['Ruby','A blood-red gem, rarer than gold.'],
  ['Star stone','A dark pebble with a little glowing star inside. Strange.'],
  ['Iron droplet','A drop of the molten core, frozen solid on the way up.'],
  ['Lodestone','A natural magnet. Iron filings stand up all over it.'],
  ['Frozen metal splash','A splash of molten metal, frozen in the moment it landed.'],
  ['Core crystal','Iron crystals from the very centre of the Earth, warm and golden.'],
  ['Humming orb','It floats a little and hums one deep, steady note.'],
  ['Heart of the Earth','A glowing stone shaped like a heart. It beats, very slowly.'],
];
const list=L.map(([name,text],i)=>({name,text,layer:Math.floor(i/3)}));
function build(i){ if(window.FINDS.model){ const m=window.FINDS.model(i); if(m){ const g=new T.Group(); g.add(m); g.userData.find=i; return g; } } /* the game sets FINDS.model to its Blender finds (models/findsmodels_glb.js); else the code-built ones below */
  const g=new T.Group(); B[i](g); g.traverse(o=>{ if(o.isMesh){ o.castShadow=true; o.receiveShadow=true; } }); g.userData.find=i; return g; }
// the museum's cases (models/museum_glb.js, marker case_<layer>): put the layer's found finds on the shelf, about 2.2x life size
// so they show from across the room; tsc = the scale the museum is drawn at, has(i) = is find i found
function fillCase(node,layer,has,tsc){ while(node.children.length) node.remove(node.children[0]);
  for(let k=0;k<3;k++){ const i=layer*3+k; if(!has(i)) continue; const g=build(i); g.scale.setScalar(2.2/tsc); g.position.set((k-1)*.17,0,0); g.rotation.y=(1-k)*.35; node.add(g); } }
window.FINDS={list,build,fillCase,N:list.length,PER:3,model:null};
})();
