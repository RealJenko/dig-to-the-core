// threefix.js: makes three.js r187 (vendor/three.min.js) light and colour things the way r128 did, which the
// game and the preview pages were made with. Load it right after vendor/three.min.js, in the game and every preview page.
// What changed between r128 and r187, and what this file does about it:
// - Colour management: r187 reads '#hex' colours as sRGB and converts them; r128 used the numbers as they are.
//   The whole palette was picked under r128, so colour management stays off.
// - Light units: r128 made every light PI times brighter ("non-physical" lights). The light chunks multiply by PI again.
// - Lamp falloff: r128 faded point and spot lights linearly to zero at their range; r187 uses the inverse-square law.
//   getDistanceAttenuation gets the old formula back.
// Texture colour: use tex.colorSpace=THREE.SRGBColorSpace where r128 code had tex.encoding=THREE.sRGBEncoding.
// Bending meshes need no material.skinning flag any more (SkinnedMesh does it by itself).
(function(){
  if(!window.THREE) return;
  THREE.ColorManagement.enabled=false;
  const C=THREE.ShaderChunk, bad=[];
  const rep=(k,a,b)=>{ const s=C[k], n=s.replace(a,b); if(n===s) bad.push(k+': '+a); C[k]=n; };
  rep('lights_pars_begin','vec3 irradiance = ambientLightColor;','vec3 irradiance = ambientLightColor * PI;');
  rep('lights_pars_begin','light.color = directionalLight.color;','light.color = directionalLight.color * PI;');
  rep('lights_pars_begin','light.color = pointLight.color;','light.color = pointLight.color * PI;');
  rep('lights_pars_begin','light.color = spotLight.color * spotAttenuation;','light.color = spotLight.color * spotAttenuation * PI;');
  rep('lights_pars_begin','vec3 irradiance = mix( hemiLight.groundColor, hemiLight.skyColor, hemiDiffuseWeight );','vec3 irradiance = mix( hemiLight.groundColor, hemiLight.skyColor, hemiDiffuseWeight ) * PI;');
  rep('lights_pars_begin',/float getDistanceAttenuation\([^)]*\) \{[\s\S]*?\n\}/,
    'float getDistanceAttenuation( const in float lightDistance, const in float cutoffDistance, const in float decayExponent ) {\n'+
    '\tif ( cutoffDistance > 0.0 && decayExponent > 0.0 ) return pow( saturate( - lightDistance / cutoffDistance + 1.0 ), decayExponent );\n'+
    '\treturn 1.0;\n}');
  if(bad.length) console.warn('threefix: these shader patches found nothing to change (new three.js version?)\n'+bad.join('\n'));
})();
