import * as T from 'three';
import { ISLES, radius, SCALE, VILLAS, VILLA_ISLAND } from './lagoon.js';
import { OCEAN_RADIUS } from './world.js';
import { seabedHeight } from './seabed.js';
import { createTides, PATCH } from './tidalPool.js';
import { auroraGLSL } from './aurora.js';

const noise = /* glsl */ `
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*4375.48);}
float noise(vec2 p){
  vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
}
`;

const poolDepth = (x, z) => 9.5 * (1 - T.MathUtils.smoothstep(Math.hypot(x, z), 13, 17));

// Shore distances use the same three contours as the swimmer.
export function depthAt(x, z) {
  let edge = 100;
  for (const island of ISLES) {
    const a = x - island.x,
      b = z - island.z;
    edge = Math.min(edge, Math.hypot(a, b) - radius(island.id, Math.atan2(b, a)));
  }
  // Carve a deep central pool inside the reef. A full dive needs clearance
  // around the entire circular route, including the shelf off Sport Island.
  const pool = poolDepth(x, z);
  const resort = Math.hypot((x - 10) / 13, (z - 32) / 14);
  const bank =
    1.75 + 0.14 * Math.cos(x * 0.8 + Math.sin(z * 0.6)) + 0.27 * Math.sin(z * 0.64) + Math.max(0, resort - 0.82) * 7;
  return Math.max(pool, Math.min(9.5, Math.max(0, edge * 0.46), bank));
}

// The divers, rocks and corals use the original island's units. Cut the deep
// channel into that same shelf, then taper the shelf into the other beaches.
export function mainShelfHeight(x, z, depth) {
  const u = ISLES[0].x + SCALE * x, v = ISLES[0].z + SCALE * z;
  const outer = (-0.15 - (depth ?? depthAt(u, v))) / SCALE;
  const blend = T.MathUtils.smoothstep(Math.hypot(x, z), OCEAN_RADIUS - 9, OCEAN_RADIUS);
  if (blend === 1) return outer;
  return Math.min((-0.15 - poolDepth(u, v)) / SCALE, T.MathUtils.lerp(seabedHeight(x, z), outer, blend));
}

// Sample the existing island wave simulation once per frame, including casts,
// splashes and spring motion. The same texture drives displacement and normals.
function islandWaves(islandWater) {
  const size = 96;
  const values = new Uint16Array(size * size);
  const texture = new T.DataTexture(values, size, size, T.RedFormat, T.HalfFloatType);
  texture.minFilter = texture.magFilter = T.LinearFilter;
  const samples = [];
  for (let i = 0; i < values.length; i++) {
    const x = ((i % size + 0.5) / size * 2 - 1) * OCEAN_RADIUS;
    const z = ((Math.floor(i / size) + 0.5) / size * 2 - 1) * OCEAN_RADIUS;
    if (Math.hypot(x, z) < OCEAN_RADIUS + 1) samples.push({ i, x, z });
  }
  return {
    texture,
    update() {
      for (const { i, x, z } of samples)
        values[i] = T.DataUtils.toHalfFloat(islandWater.surfaceHeight(x, z) * SCALE);
      texture.needsUpdate = true;
    }
  };
}

export function createLagoonWater(scene, { archipelago = false, islandWater, fireworks } = {}) {
  const waves = archipelago && islandWater ? islandWaves(islandWater) : null;
  const eye = archipelago
    ? `cameraPosition * ${SCALE.toFixed(6)} + vec3(${ISLES[0].x.toFixed(6)}, 0., ${ISLES[0].z.toFixed(6)})`
    : 'cameraPosition';
  let showSky = true, submerged = false;
  const uniforms = {
    time: { value: 0 }, day: { value: 0 }, aspect: { value: 1 }, shallows: { value: 1 },
    auroraEnabled: { value: true },
    show: { value: false },
  };
  const sky = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      uniforms,
      depthWrite: false,
      depthTest: false,
      vertexShader: `varying vec2 p;
      void main(){p=uv;gl_Position=vec4(position.xy,1.,1.);}`,
      fragmentShader: `varying vec2 p;uniform float time,day,aspect;
    uniform bool auroraEnabled, show;
    ${auroraGLSL}
    ${noise}
    void main(){
      vec2 q=vec2((p.x-.5)*aspect,p.y);
      vec3 c=mix(vec3(.065,.27,.35),vec3(.004,.011,.084),smoothstep(.45,1.,p.y));
      if(show) c*=vec3(.15,.09,.29);
      vec2 star=q*110.;float seed=hash(floor(star));
      float d=length(fract(star)-.5);
      c+=step(.91,seed)*(.55+.3*sin(seed*487.+time))*exp(-d*d*85.)*smoothstep(.52,.81,p.y);
      if(auroraEnabled && day<1.) c+=aurora(p,aspect,time)*(show ? .26 : 1.28);
      float m=length(q-(show ? vec2(-.345*aspect,.89) : vec2(-.25*aspect,.81)));
      c+=vec3(.9,.86,.6)*(1.-smoothstep(.029,.031,m)+.33*exp(-m*24.));
      vec3 sunny=mix(vec3(.91,1.,.89),vec3(.14,.61,.99),smoothstep(.58,1.07,p.y));
      float clouds=noise(q*vec2(4.,11.)+.012*time)+.3*noise(q*vec2(15.,48.));
      sunny+=.24*smoothstep(.72,.99,clouds);
      vec3 distant=mix(vec3(.006,.053,.13),vec3(.01,.29,.51),day);
      gl_FragColor=vec4(mix(distant,mix(c,sunny,day),smoothstep(.19,.68,p.y)),1.);
      #include <colorspace_fragment>
    }`,
    })
  );
  sky.frustumCulled = false;
  sky.renderOrder = -100;
  scene.add(sky);
  const tides = createTides(112, depthAt);
  // Half floats support linear filtering in WebGL 2 without a float-linear extension.
  // Interpolate the wave field before computing normals to avoid stair-step reflections.
  const heights = new Uint16Array(tides.h.length);
  const ripple = new T.DataTexture(heights, 112, 112, T.RedFormat, T.HalfFloatType);
  ripple.minFilter = ripple.magFilter = T.LinearFilter;
  ripple.needsUpdate = true;
  const shared = {
    ...uniforms,
    ripple: { value: ripple },
    waveZone: { value: new T.Vector3(PATCH.x, PATCH.z, PATCH.width) },
    splash: { value: new T.Vector3(0, 0, -10) },
    swimmer: { value: new T.Vector2(1000, 1000) },
    islandWaves: { value: waves?.texture ?? null },
    island: { value: new T.Vector3(ISLES[0].x, ISLES[0].z, OCEAN_RADIUS * SCALE) },
  };
  // Actual sloping seabed and a translucent surface. Both share the depth attribute.
  const sea = new T.PlaneGeometry(220, 220, 272, 272).rotateX(-Math.PI / 2);
  const pos = sea.attributes.position,
    values = new Float32Array(pos.count);
  for (let i = 0; i < values.length; i++) {
    const x = pos.getX(i),
      z = pos.getZ(i);
    const spread = 1 + 4 * T.MathUtils.smoothstep(Math.max(Math.abs(x), Math.abs(z)), 92, 110);
    pos.setXYZ(i, x * spread, 0, z * spread);
    values[i] = depthAt(x * spread, z * spread);
  }
  sea.setAttribute('depthM', new T.BufferAttribute(values, 1));
  const floor = sea.clone();
  for (let i = 0; i < values.length; i++) {
    const y = archipelago
      ? SCALE * mainShelfHeight((pos.getX(i) - ISLES[0].x) / SCALE, (pos.getZ(i) - ISLES[0].z) / SCALE, values[i])
      : -0.15 - values[i];
    floor.attributes.position.setY(i, y);
  }
  const bottom = new T.Mesh(
    floor,
    new T.ShaderMaterial({
      uniforms: shared,
      vertexShader: `varying vec3 v;
      void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec3 v;uniform float day,time,shallows;
      ${noise}
      void main(){
        vec2 p=v.xz;
        if(length(p)>96.)discard;
        p+=v.y*vec2(.56,.78);
        float grain=noise(p*21.)*.07+.07*sin(p.y*5.+sin(p.x*1.3)+noise(p*.7)*4.);
        float a=noise(p*.97+time*.24)+noise(p*.68-time*.19);
        float b=noise(p*1.6-time*.15);
        float light=exp(-abs(a-1.)*22.)+.55*exp(-abs(b-.55)*32.);
        vec3 sand=mix(vec3(1.,.905,.65),vec3(.17,.69,.62),smoothstep(0.,5.,-v.y));
        vec3 c=(sand+grain+vec3(.64,.9,.77)*light*.77*shallows)*mix(vec3(.16,.47,.56),vec3(1.),day);
        // Soft deck shadows on the sand, anchored to the same local pier frame.
        vec2 jet=v.xz-vec2(${VILLA_ISLAND.x.toFixed(4)},${VILLA_ISLAND.z.toFixed(4)});
        jet=vec2(jet.x+jet.y,jet.y-jet.x)*.7071068;
        jet+=vec2(.1,1.7);
        float shade=(1.-smoothstep(.67,1.62,abs(jet.x)))*step(14.,jet.y)*step(jet.y,37.);
        ${VILLAS.map(
          ({ d, side }) => `
        shade+=1.-smoothstep(2.4,3.75,max(abs(jet.x-(${(5.18 * side).toFixed(2)})),abs(jet.y-${d.toFixed(1)})));`
        ).join('\n')}
        c*=1.-.48*min(1.,shade);
        c=mix(c,vec3(.013,.27,.34),smoothstep(5.,10.,-v.y)*.57);
        vec3 eye=${eye};
        c=mix(c,vec3(.006,.132,.224),smoothstep(10.,28.,length(v-eye)) * step(eye.y,-.1));
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`,
    })
  );
  scene.add(bottom);
  const liquid = /* glsl */ `
    uniform vec3 waveZone,splash,island;
    uniform vec2 swimmer;
    uniform sampler2D ripple,islandWaves;
    uniform float time,shallows;
    float shelfWeight(vec2 p){
      #ifdef ISLAND_WAVES
        return 1.-smoothstep(.8,1.,distance(p,island.xy)/island.z);
      #else
        return 0.;
      #endif
    }
    float surface(vec2 p){
      vec2 uv=(p-waveZone.xy)/waveZone.z+.5;
      float h=texture2D(ripple,uv).r*shallows;
      float t=time-splash.z,d=distance(p,splash.xy);
      h+=.105*sin(d*5.-t*17.)*exp(-abs(d-t*3.2)*1.8-t*1.1);
      float r=distance(p,swimmer);
      h+=.065*sin(r*5.-time*6.)*exp(-r*.7);
      float swell=.042*sin(dot(p,vec2(.63,1.2))+time)+.035*sin(.8*p.x-.73*p.y-time*.9+sin(p.y*.6));
      #ifdef ISLAND_WAVES
        vec2 local=(p-island.xy)/(2.*island.z)+.5;
        swell=mix(swell,texture2D(islandWaves,local).r,shelfWeight(p));
      #endif
      return h+swell;
    }
  `;
  const water = new T.Mesh(
    sea,
    new T.ShaderMaterial({
      defines: { ...(waves && { ISLAND_WAVES: 1 }), ...(fireworks && { FIREWORKS: 1 }) },
      // Keep the live arrays. The fireworks update them in place before drawing.
      uniforms: fireworks ? {
        ...shared, fireworkCenters: { value: fireworks.centers }, fireworkGlows: { value: fireworks.glows },
      } : shared,
      transparent: true,
      side: T.DoubleSide,
      depthWrite: false,
      vertexShader: `attribute float depthM;varying float depth;varying vec3 v;
      ${liquid}
      void main(){depth=depthM;v=position;v.y+=surface(v.xz);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(v,1.);}`,
      fragmentShader: `varying vec3 v;varying float depth;uniform float day;
      uniform bool auroraEnabled, show;
      #ifdef FIREWORKS
        uniform vec3 fireworkCenters[${ISLES.length}],fireworkGlows[${ISLES.length}];
      #endif
      ${liquid}
      ${noise}
      void main(){
        vec2 p=v.xz;
        float h=surface(p);
        vec2 slope=(vec2(surface(p+vec2(.24,0.)),surface(p+vec2(0.,.24)))-h)/.24;
        vec2 detail=vec2(noise(p*2.+time*.51),noise(p*.94-time*.42))-.5;
        vec3 normal=normalize(vec3(-slope.x,.73,-slope.y)+vec3(detail.x,0.,detail.y)*.24);
        vec3 eye=${eye};
        vec3 view=isOrthographic ? vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]) : normalize(eye-v);
        float f=pow(1.-abs(dot(view,normal)),3.);
        float spec=pow(max(dot(reflect(-view,normal),normalize(vec3(-.3,.72,-.58))),0.),74.);
        float deep=smoothstep(1.,9.,depth);
        float inner=1.-smoothstep(20.,42.,length(p));
        vec3 teal=mix(vec3(.006,.68,.69),mix(vec3(.006,.29,.53),vec3(.003,.53,.55),inner),deep);
        vec3 night=mix(vec3(.0,.43,.48),mix(vec3(.004,.066,.19),vec3(.005,.23,.34),inner),deep);
        vec3 c=mix(night,teal,day)+vec3(.04,.22,.24)*(detail.x*.23+slope.y);
        if(auroraEnabled && day<1.){
          float shine=pow(.5+.5*sin(p.x*.36+2.*detail.y+4.*slope.y+p.y*.054+time*.1),5.);
          c+=mix(vec3(.05,.55,.29),vec3(.02,.08,.28),.5+.5*sin(p.x*.26))*shine*(.04+f)*(1.-day);
        }
        c=mix(c,mix(vec3(.16,.35,.48),vec3(.86,.98,.98),day),f*.63);
        float foam=1.-smoothstep(.02,.17,abs(depth-.49-h*1.8-detail.x*.24));
        c+=vec3(.64,1.,1.)*(foam*.63+spec*.51);
        float fade=smoothstep(70.,113.,length(p));
        float farSea=smoothstep(96.,166.,length(p));
        c=mix(c,mix(vec3(.006,.053,.13),vec3(.01,.29,.51),day),fade*.84);
        float opacity=clamp(mix(.46+.41*deep,.34+.15*deep,shelfWeight(p))+.26*f+foam*.27+spec,.3,.97);
        opacity=mix(.93,opacity,shallows);
        c=mix(vec3(.015,.36,.46)*(.72+.28*day)+.35*spec+.2*foam,c,shallows);
        #ifdef FIREWORKS
          if(show) {
            c*=vec3(.29,.33,.5);
            opacity=mix(opacity,.97,.65);
          }
          if(day<1. && eye.y>0. && fade<1.){
            for(int i=0;i<${ISLES.length};i++){
              vec3 glow=fireworkGlows[i];
              if(dot(glow,glow)<.000001) continue;
              // The vertical normal gives the broad path to the mirrored bloom.
              // Individual wave facets catch the sharper, broken streaks of light.
              vec3 halfDir=normalize(view+normalize(fireworkCenters[i]-v));
              float path=exp2(-62.*(1.-halfDir.y));
              float glint=exp2(-310.*(1.-dot(normal,halfDir)));
              c+=glow*(.13*path+.69*glint+.58*glint*glint*glint)*(1.-fade);
            }
          }
        #endif
        if(eye.y<0.) c=mix(c,vec3(.006,.132,.224),smoothstep(8.,27.,length(v-eye)));
        gl_FragColor=vec4(c,mix(opacity,1.,fade)*(1.-farSea));
        #include <colorspace_fragment>
      }`,
    })
  );
  water.renderOrder = 1;
  scene.add(water);
  return {
    setAurora(enabled) {
      uniforms.auroraEnabled.value = Boolean(enabled);
    },
    setSkyVisible(visible) {
      showSky = visible;
      sky.visible = showSky && !submerged;
    },
    stir(x, z) {
      tides.stir(x, z);
      shared.splash.value.set(x, z, uniforms.time.value);
    },
    update(time, dt, day, aspect, under, swimmer, clearWater, show = false) {
      uniforms.show.value = show;
      uniforms.shallows.value = Number(clearWater);
      uniforms.time.value = time;
      uniforms.day.value = day;
      uniforms.aspect.value = aspect;
      submerged = under;
      sky.visible = showSky && !submerged;
      waves?.update();
      if (tides.step(dt)) {
        for (let i = 0; i < heights.length; i++) heights[i] = T.DataUtils.toHalfFloat(tides.h[i]);
        ripple.needsUpdate = true;
      }
      shared.swimmer.value.set(swimmer?.x ?? 1000, swimmer?.z ?? 1000);
    },
    dispose() {
      waves?.texture.dispose();
      ripple.dispose();
    },
  };
}
