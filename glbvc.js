// Baked shading for the Blender models (since 2026-12-16, visual update batch 3). tools/blender/vcbake.py bakes corner shading
// (ambient occlusion, painted light and wear) into each vertex as COLOR_0. readStaticGLB (index.html and its copies) reads only
// positions, normals and materials, so GLBVC(G,b64) adds the vertex colours afterwards, to the group readStaticGLB just made from
// the same file: it walks the file's nodes in the same order and gives each mesh a 'color' attribute (3 floats per corner).
// mergeStatic then multiplies them with the material's colour (bakedMat has vertexColors on). Models without COLOR_0 are left as
// they are. Must run before mergeStatic. Returns G.
(function(){
function GLBVC(G,b64){ try{
  const bin=Uint8Array.from(atob(b64),c=>c.charCodeAt(0)), dv=new DataView(bin.buffer);
  const jl=dv.getUint32(12,true), J=JSON.parse(new TextDecoder().decode(bin.subarray(20,20+jl))), B0=20+jl+8;
  if(!(J.meshes||[]).some(m=>m.primitives.some(p=>p.attributes.COLOR_0!==undefined))) return G;
  const col=k=>{ const a=J.accessors[k], v=J.bufferViews[a.bufferView], n=a.type==='VEC4'?4:3, st=v.byteStride||0, o=B0+(v.byteOffset||0)+(a.byteOffset||0), out=new Float32Array(a.count*3);
    const sz={5126:4,5123:2,5121:1}[a.componentType], div={5126:1,5123:65535,5121:255}[a.componentType], step=st||n*sz;
    for(let i=0;i<a.count;i++) for(let c=0;c<3;c++){ const p=o+i*step+c*sz; out[i*3+c]=(sz===4?dv.getFloat32(p,true):sz===2?dv.getUint16(p,true):dv.getUint8(p))/div; }
    return out; };
  const node=(i,o)=>{ const N=J.nodes[i]; let k=0;
    if(N.mesh!==undefined) for(const pr of J.meshes[N.mesh].primitives){ const m=o.children[k++];
      if(m&&m.isMesh&&pr.attributes.COLOR_0!==undefined) m.geometry.setAttribute('color',new THREE.BufferAttribute(col(pr.attributes.COLOR_0),3)); }
    (N.children||[]).forEach((c,j)=>{ const ch=o.children[k+j]; if(ch) node(c,ch); }); };
  J.scenes[J.scene||0].nodes.forEach((i,j)=>{ if(G.children[j]) node(i,G.children[j]); });
 }catch(e){ console.warn('GLBVC',e); } return G; }
window.GLBVC=GLBVC;
})();
