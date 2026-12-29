import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { DEFAULT_WATER_DETAIL } from './waterDetail.js';

// One transparent surface, one correctly mirrored camera. No screen-space
// refraction pass that redraws fish or stretches above-water objects underwater.
export function createWaterReflection(geometry, normalMap, waveLighting = false) {
  const shader = {
    uniforms: {
      color: { value: new THREE.Color('#2d9fab') }, tDiffuse: { value: null }, textureMatrix: { value: null },
      normalMap: { value: normalMap }, time: { value: 0 }, orthographic: { value: 1 },
      detail: { value: DEFAULT_WATER_DETAIL / 100 },
    },
    vertexShader: `uniform mat4 textureMatrix; varying vec4 mirrorUv;
      #ifdef WAVE_LIGHTING
        varying float elevation;
      #endif
      varying vec2 waterUv; varying vec2 seaWorld; varying vec3 viewPosition; varying vec3 viewNormal;
      void main(){ mirrorUv=textureMatrix*vec4(position,1.0); waterUv=uv;seaWorld=(modelMatrix*vec4(position,1.)).xz;
        #ifdef WAVE_LIGHTING
          elevation=position.z;
        #endif
        vec4 p=modelViewMatrix*vec4(position,1.0); viewPosition=p.xyz;
        viewNormal=normalize(normalMatrix*normal); gl_Position=projectionMatrix*p; }`,
    fragmentShader: `uniform sampler2D tDiffuse,normalMap; uniform vec3 color;
      uniform float time,orthographic,detail; varying vec4 mirrorUv; varying vec2 waterUv;
      varying vec3 viewPosition,viewNormal;varying vec2 seaWorld;
      #ifdef WAVE_LIGHTING
        varying float elevation;
      #endif
      void main(){
        vec2 ripple=texture2D(normalMap,waterUv*3.0+vec2(time*0.006,time*0.003)).rg*2.0-1.0;
        vec2 uv=mirrorUv.xy/mirrorUv.w+ripple*.004*detail;
        // Drift the smaller ripples with the swell. Rotating the second
        // layer avoids repeating the same highlights in straight rows.
        vec2 drift=seaWorld*vec2(.067,.106)+ripple*.16+vec2(.014,.024)*time;
        vec2 wind=texture2D(normalMap,drift).rg*2.-1.;
        #ifdef WAVE_LIGHTING
          mat2 turn=mat2(.80,.60,-.60,.80);
          vec2 folds=turn*seaWorld*vec2(.143,.207)+wind*.064-vec2(.021,.037)*time;
          vec2 crossWind=texture2D(normalMap,folds).rg*2.-1.;
          wind+=turn*crossWind*.65;
          vec2 fine=texture2D(normalMap,seaWorld*vec2(.31,.52)+wind*.08+time*.06).rg*2.-1.;
          fine+=texture2D(normalMap,turn*folds*2.37-time*.09).gr*2.-1.;
          vec3 n=normalize((vec4(viewNormal,0.)*viewMatrix).xyz + vec3(wind.x,0.,wind.y)*.09*detail);
          uv+= (mat3(viewMatrix)*vec3(n.x,0.,n.z)).xy*.094;
        #endif
        vec2 pixel=vec2(1.0/512.0);
        vec3 reflected=texture2D(tDiffuse,uv).rgb*0.4;
        reflected+=(texture2D(tDiffuse,uv+vec2(pixel.x,0.0)).rgb+texture2D(tDiffuse,uv-vec2(pixel.x,0.0)).rgb
          +texture2D(tDiffuse,uv+vec2(0.0,pixel.y)).rgb+texture2D(tDiffuse,uv-vec2(0.0,pixel.y)).rgb)*0.15;
        vec3 eye=normalize(mix(-viewPosition,vec3(0.0,0.0,1.0),orthographic));
        float facing=clamp(dot(normalize(viewNormal),eye),0.0,1.0);
        float fresnel=0.02+0.45*pow(1.0-facing,5.0);
        float depth=clamp((length(seaWorld)-17.)/25.,0.,1.);
        vec3 tint=color*mix(vec3(1.22,1.35,1.1),vec3(.43,.8,.86),depth);
        float caustic=smoothstep(.21,.55,length(wind))*(.5+.5*ripple.x);
        tint+=vec3(.08,.13,.1)*caustic*(1.-depth)*.28*detail;
        float alpha=0.34+depth*.15+fresnel*.45;
        #ifdef WAVE_LIGHTING
          vec3 viewDir=(vec4(eye,0.)*viewMatrix).xyz;
          vec3 sun=normalize(vec3(10.,19.,-17.));
          float exposure=dot(n,sun)-sun.y;
          vec3 facet=normalize(n+vec3(fine.x,0.,fine.y)*.16*detail);
          float glint=pow(clamp(dot(facet,normalize(viewDir+sun)),0.,1.),480.)*.72;
          float light=clamp(.36+exposure*2.4+elevation*.65,0.,1.);
          vec3 sea=mix(vec3(.002,.055,.14),vec3(.012,.48,.43),light);
          tint=mix(tint,sea,.85)+vec3(.17,.34,.32)*smoothstep(.68,1.,light);
          tint+=vec3(1.,.97,.76)*glint*1.1;
          alpha=clamp(alpha+.22+glint*.14+depth*.15,.0,.96);
        #endif
        gl_FragColor=vec4(mix(tint,reflected,fresnel/alpha),alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  };
  const surface = new Reflector(geometry, { shader, textureWidth: 512, textureHeight: 512, multisample: 0, clipBias: 0.003 });
  // Reflector clones uniforms. Share the texture owned and disposed by createWater.
  surface.material.uniforms.normalMap.value = normalMap;
  if (waveLighting) surface.material.defines.WAVE_LIGHTING = 1;
  surface.name = 'single-water-reflection';
  surface.material.transparent = true; surface.material.depthWrite = false;
  const mirrorRender = surface.onBeforeRender;
  const reflectionSky = new THREE.Color('#bdd8dc');
  const daySky = reflectionSky.clone(), nightSky = new THREE.Color('#102a40');
  const tintDay = new THREE.Color('#168e96'), tintNight = new THREE.Color('#123c52');
  surface.onBeforeRender = function(renderer, scene, camera) {
    surface.material.uniforms.orthographic.value = camera.isOrthographicCamera ? 1 : 0;
    const hidden = [];
    scene.traverse(o => { if (o.visible && o.userData.skipWaterReflection) { hidden.push(o); o.visible = false; } });
    const background = scene.background; scene.background = reflectionSky;
    try { mirrorRender.call(surface, renderer, scene, camera); }
    finally { scene.background = background; hidden.forEach(o => { o.visible = true; }); }
  };
  return {
    surface,
    setSurfaceDetail(percent) {
      if (Number.isFinite(percent)) surface.material.uniforms.detail.value = THREE.MathUtils.clamp(percent, 0, 100) / 100;
    },
    update(time, daylight) {
      surface.material.uniforms.time.value = time;
      surface.material.uniforms.color.value.copy(tintNight).lerp(tintDay, daylight);
      reflectionSky.copy(nightSky).lerp(daySky, daylight);
    },
    dispose() { surface.dispose(); },
  };
}
