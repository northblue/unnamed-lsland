import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { terrainHeight } from './world.js';

const TREE_SCALE = 0.91;
const TAU = 2 * Math.PI;
const polar = (a, r, y) => new THREE.Vector3(Math.sin(a) * r, y, Math.cos(a) * r);
const gold = '#ffbf39';
const papers = ['#eb1347', '#04bec1', '#ef3d25', '#8663ed', '#ffae15', '#f73981', '#32c575'];
const lamps = ['#fff095', '#ff204a', '#22ffb2', '#ffb524', '#60bcff', '#ff58bf'];
// Height of the tips, spread, height of the skirt, number of folds.
const tiers = [
  [4.95, 6.65, 5.6, 16], [7.45, 5.94, 5.3, 14], [9.9, 5.12, 5, 13],
  [12.2, 4.33, 4.7, 12], [14.4, 3.52, 4.3, 10], [16.48, 2.7, 4, 9], [18.5, 1.85, 3.7, 7],
];

// Sweep a folded skirt from its shaded core out to the individual turned-up branch tips.
// Vertex colours include the shadow of the skirt above and little pockets of snow.
function firGeometry() {
  const positions = [], colors = [], indices = [];
  tiers.forEach(([y, radius, rise, folds], layer) => {
    const steps = folds * 10, start = positions.length / 3;
    const pine = new THREE.Color(layer % 2 ? '#169364' : '#0e805c');
    const fresh = new THREE.Color('#5dd88f'), snow = new THREE.Color('#edfffa');
    for (let i = 0; i < steps; i++) {
      const phase = i * TAU / steps, a = phase + layer * 0.71;
      const tip = (1 + Math.cos(folds * phase)) / 2;
      const ridge = Math.pow(tip, 0.6);
      const fork = Math.sin(folds * phase * 3);
      const length = 0.91 + 0.09 * ridge + 0.023 * fork + 0.025 * Math.sin(a * 7);
      const drop = 0.36 * tip + 0.075 * fork + 0.13 * Math.cos(a * 5);
      const light = (0.72 + 0.28 * Math.cos(a + 0.4)) * (0.62 + 0.46 * ridge);
      const ice = THREE.MathUtils.smoothstep(tip + 0.24 * Math.sin(a * 5), 0.26, 0.77);
      const bough = pine.clone().multiplyScalar(light);
      const edge = bough.clone().lerp(fresh, 0.12 + 0.21 * ridge);
      function vertex(r, height, color) {
        positions.push(...polar(a, r * length * radius, y + height).toArray());
        colors.push(...color.toArray());
      }
      vertex(0, rise, bough);
      vertex(0.36, rise * 0.56, bough.clone().multiplyScalar(layer === tiers.length - 1 ? 0.95 : 0.25));
      vertex(0.60, rise * 0.31 - drop * 0.32, bough.clone().multiplyScalar(0.60));
      vertex(0.84, rise * 0.108 - drop * 0.66, bough);
      vertex(0.95 - ice * 0.08, rise * (0.04 + ice * 0.052) - drop * 0.87, edge);
      vertex(0.98 - ice * 0.045, rise * (0.018 + ice * 0.045) - drop, edge.clone().lerp(snow, ice * 0.94));
      vertex(1.015, 0.07 - drop, edge.clone().lerp(snow, ice));
      vertex(0.97, -0.09 - drop, bough.clone().multiplyScalar(0.42));
      vertex(0, 0.3, bough.clone().multiplyScalar(0.10));
      const current = start + i * 9, next = start + ((i + 1) % steps) * 9;
      for (let j = 0; j < 8; j++) {
        indices.push(current+j, current+j+1, next+j, next+j, current+j+1, next+j+1);
      }
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  return geometry;
}

function goldStar() {
  const positions = [], colors = [];
  for (const side of [1, -1]) {
    const point = (i, scale, depth) => {
      const r = (i % 2 ? 0.81 : 1.88) * scale;
      positions.push(Math.sin(i * TAU / 10) * r, Math.cos(i * TAU / 10) * r, depth * side);
    };
    for (let i = 0; i < 10; i++) {
      positions.push(0, 0, 0.62 * side);
      point(i, 0.93, 0.08); point(i + 1, 0.93, 0.08);
      point(i, 0.93, 0.08); point(i + 1, 0.93, 0.08); point(i, 1, 0);
      point(i, 1, 0); point(i + 1, 1, 0); point(i + 1, 0.93, 0.08);
      for (const c of ['#fffde2', i % 2 ? '#ff9921' : '#fff383', i % 2 ? '#ffc521' : '#fffac2',
        ...Array(6).fill('#ffe675')]) colors.push(...new THREE.Color(c).toArray());
    }
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  shape.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const star = new THREE.Mesh(shape, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, toneMapped: false }));
  star.name = 'five-point-star';
  star.position.y = 23.36;
  star.rotation.y = 0.55;
  return star;
}

// Reuse the same gift and ribbon geometry for the parcels on the tree and around its foot.
function giftParts() {
  const box = (x, y, z, lift) => new THREE.BoxGeometry(x, y, z).translate(0, lift, 0);
  const paper = mergeGeometries([box(1, 0.79, 1, -0.06), box(1.08, 0.2, 1.08, 0.35)]);
  const loops = [-1, 1].map(side => {
    const curve = new THREE.CubicBezierCurve3(
      new THREE.Vector3(0, 0.5, 0), new THREE.Vector3(0.43 * side, 1.14, 0.13),
      new THREE.Vector3(0.76 * side, 0.51, -0.13), new THREE.Vector3(0, 0.5, 0));
    return new THREE.TubeGeometry(curve, 12, 0.055, 5, false);
  });
  const ribbon = mergeGeometries([
    box(1.01, 0.81, 0.16, -0.06), box(0.16, 0.81, 1.01, -0.06),
    box(1.09, 0.213, 0.16, 0.35), box(0.16, 0.22, 1.09, 0.35), ...loops,
    new THREE.SphereGeometry(0.12, 8, 5).translate(0, 0.52, 0),
  ]);
  return { paper, ribbon };
}

// Painted, glossy ornaments stay colourful under the island's blue moonlight.
function enamel(daylight, gloss) {
  return new THREE.ShaderMaterial({
    uniforms: { daylight, gloss: { value: gloss } }, toneMapped: false,
    vertexShader: `
      varying vec3 tint, n;
      void main(){
        tint = instanceColor;
        n = normalize(normalMatrix * mat3(instanceMatrix) * normal);
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying vec3 tint, n;
      uniform float daylight, gloss;
      void main(){
        vec3 N = normalize(n);
        float light = max(0., dot(N, normalize(vec3(-.46,.76,.53))));
        float shine = pow(max(0.,dot(N,normalize(vec3(-.36,.50,.86)))),32.);
        float edge = pow(1.-abs(N.z), 3.);
        vec3 color = tint * (.48 + daylight*.18 + light*.55) + gloss * (shine + edge * .28);
        gl_FragColor = vec4(color,1.);
        #include <colorspace_fragment>
      }`,
  });
}

// The cores are solid. Soft halos use one additive billboard batch, not a light per bulb.
function halos(clock, daylight) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    uniforms: { clock, daylight },
    vertexShader: `
      uniform float clock;
      varying vec3 tint;
      varying vec2 p;
      void main(){
        vec4 center = modelViewMatrix * instanceMatrix[3];
        float size = instanceMatrix[0].x;
        float twinkle = .79 + .21*sin(clock*2.3 + dot(instanceMatrix[3].xyz,vec3(5.,9.,3.)));
        center.xy += position.xy * size * (.83 + .17 * twinkle);
        center.z += size * .09;
        gl_Position = projectionMatrix * center;
        tint = instanceColor * twinkle;
        p = position.xy * 2.;
      }`,
    fragmentShader: `
      uniform float daylight;
      varying vec3 tint;
      varying vec2 p;
      void main(){
        float r = length(p);
        float light = pow(max(0.,1.-r),3.) + .15 * exp(-58.*r*r);
        gl_FragColor = vec4(tint,light * (.75-.56*daylight));
        #include <colorspace_fragment>
      }`,
  });
}

// The orthographic camera can put the entire player behind a bough. Cut a small
// feathered opening only in the nearer decorations, keeping the rest of the tree opaque.
function keepPlayerVisible(material, player) {
  material.onBeforeCompile = shader => {
    shader.uniforms.playerCenter = player;
    shader.vertexShader = 'uniform vec3 playerCenter; varying vec3 toBranch;\n' +
      shader.vertexShader.replace(/void main\s*\(\s*\)\s*{/, `void main() {
        vec4 branch = vec4(position, 1.);
        #ifdef USE_INSTANCING
          branch = instanceMatrix * branch;
        #endif
        toBranch = (modelViewMatrix * branch - viewMatrix * vec4(playerCenter, 1.)).xyz;`);
    shader.fragmentShader = 'varying vec3 toBranch;\n' +
      shader.fragmentShader.replace(/void main\s*\(\s*\)\s*{/, `void main() {
        if (toBranch.z > .4 && dot(toBranch.xy,toBranch.xy) < 4.) {
          float grain = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00583))));
          if (smoothstep(1.12, 2., length(toBranch.xy)) <= grain) discard;
        }`);
  };
}

// A few tiny drifting gold flecks, drawn together and confined to the tree.
function stardust(clock, daylight) {
  const points = [];
  for (let i = 0; i < 96; i++) {
    const y = (i * 7.37) % 21;
    points.push(...polar(i * 2.4, 9 - y * 0.28 + 2 * Math.sin(i * 13), y).toArray());
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  const material = new THREE.ShaderMaterial({
    uniforms: { clock, daylight }, transparent: true, depthWrite: false, toneMapped: false,
    vertexShader: `
      uniform float clock;
      varying float brightness;
      void main(){
        vec3 p = position;
        float phase = p.z * 5. + clock * 1.6;
        p.y += .6 * sin(.43 * clock + p.x);
        p.x += .28 * cos(.52 * clock + p.y);
        brightness = pow(.5 + .5 * sin(phase), 2.);
        gl_PointSize = 2. + 4. * brightness;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.);
      }`,
    fragmentShader: `
      uniform float daylight;
      varying float brightness;
      void main(){
        vec2 p = abs(gl_PointCoord - .5);
        float spark = 1. - smoothstep(.25,.74,sqrt(p.x)+sqrt(p.y));
        gl_FragColor = vec4(1., .91, .62, spark * brightness * (1. - .65*daylight));
        #include <colorspace_fragment>
      }`,
  });
  const dust = new THREE.Points(geometry, material);
  dust.userData.skipWaterReflection = true;
  return dust;
}

function bunting(base, posts, wire, bulb, cylinder) {
  const positions = [], colors = [];
  posts.forEach((post, row) => {
    const anchor = new THREE.Vector3(post.x - base.x, terrainHeight(post.x, post.z) - terrainHeight(base.x, base.z), post.z - base.z).divideScalar(TREE_SCALE);
    cylinder(anchor.clone().add(new THREE.Vector3(0, 1.1, 0)), 0.095, 2.3, '#ae2535');
    cylinder(anchor.clone().add(new THREE.Vector3(0, 2.13, 0)), 0.16, 0.19, gold);
    anchor.y += 2.34;
    bulb(anchor, '#ffe697', 0.21);
    const top = new THREE.Vector3(0, 22.08, 0);
    const point = t => {
      const p = top.clone().lerp(anchor, t);
      p.y -= 5.2 * t * (1 - t);
      return p;
    };
    wire(Array.from({ length: 21 }, (_, i) => point(i / 20)), 0.032);
    for (let i = 0; i < 19; i++) {
      const t = 0.082 + 0.0475 * i;
      const left = point(t), right = point(t + 0.033), tip = point(t + 0.013);
      tip.y -= 0.99;
      tip.x -= anchor.x * 0.016;
      tip.z -= anchor.z * 0.016;
      positions.push(...left.toArray(), ...right.toArray(), ...tip.toArray());
      const c = new THREE.Color(['#ff3643', '#ffc62b', '#12d6bc', '#fc629a', '#65aaff'][(row * 3 + i) % 5]);
      colors.push(...c.toArray(), ...c.toArray(), ...c.clone().multiplyScalar(0.64).toArray());
      bulb(point(t + 0.04), '#ffe792', 0.083);
    }
  });
  const geometry = new THREE.BufferGeometry();
  const points = new THREE.Float32BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', points);
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, vertexColors: true, toneMapped: false }));
  mesh.name = 'pennants';
  return { mesh, flutter(time) {
    // The two corners on the cable never move.
    for (let i = 2; i < points.count; i += 3) {
      const wave = Math.sin(time * 2.1 + i * 0.27);
      points.setXYZ(i, positions[3*i] + 0.19 * wave, positions[3*i+1] + 0.045 * wave * wave,
        positions[3*i+2] + 0.16 * Math.sin(time * 2.6 + i * 0.31));
    }
    points.needsUpdate = true;
  } };
}

export function createChristmasTree([base, ...posts]) {
  const root = new THREE.Group();
  root.name = 'christmas-fir';
  root.scale.setScalar(TREE_SCALE);
  root.position.set(base.x, terrainHeight(base.x, base.z), base.z);
  const clock = { value: 0 }, daylight = { value: 1 };
  const fir = new THREE.Mesh(firGeometry(), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, toneMapped: false }));
  fir.name = 'snowy-boughs';
  fir.castShadow = true;
  const star = goldStar();
  root.add(fir, star);
  const boxes = [], bows = [], balls = [], bulbs = [], glow = [], rods = [], cables = [], ribbons = [];
  const dummy = new THREE.Object3D();
  function add(batch, p, color, size, yaw = 0, tilt = 0, height = size) {
    dummy.position.copy(p);
    dummy.scale.set(size, height, size);
    dummy.rotation.set(0, yaw, tilt, 'YXZ');
    dummy.updateMatrix();
    batch.push({ matrix: dummy.matrix.clone(), color: new THREE.Color(color) });
  }
  function cylinder(p, radius, h, color) { add(rods, p, color, radius, 0, 0, h); }
  function parcel(p, i, size, yaw, tilt) {
    add(boxes, p, papers[i % papers.length], size, yaw, tilt);
    add(bows, p, i % 3 === 1 ? '#fff7c4' : i % papers.length === 4 ? '#db1240' : '#ffd55d', size, yaw, tilt);
  }
  function bulb(p, color, size) {
    const tint = new THREE.Color(color);
    add(bulbs, p, tint.clone().lerp(new THREE.Color('white'), 0.10), size);
    add(glow, p, tint, size * 12);
  }
  function wire(points, radius, closed = false, batch = cables) {
    batch.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points, closed), points.length, radius, 5, closed));
  }

  cylinder(new THREE.Vector3(0, 2.8, 0), 0.65, 5.6, '#824327');
  cylinder(new THREE.Vector3(0, 0.20, 0), 1.56 / TREE_SCALE, 0.4, '#b21030');
  cylinder(new THREE.Vector3(0, 0.41, 0), 1.58 / TREE_SCALE, 0.1, gold);
  cylinder(new THREE.Vector3(0, 22.15, 0), 0.14, 0.78, gold);
  add(glow, star.position, '#ffb326', 8.8);
  for (let i = 0; i < 10; i++) {
    const a = TAU * i / 10, size = i % 2 ? 0.56 : 0.73;
    parcel(polar(a, 1.08, 0.46 + size * 0.45), i, size, a + 0.12, 0);
    if (i % 3 === 0) parcel(polar(a, 1.02, 1.39), i + 2, 0.52, a - 0.24, 0.1);
  }
  const spiral = Array.from({ length: 98 }, (_, i) => polar(i * 0.23, 0.69, 1.3 + i * 0.035));
  wire(spiral, 0.044);
  spiral.forEach((p, i) => { if (i % 3 === 0) bulb(p, lamps[(i / 3) % lamps.length], 0.093); });

  tiers.forEach(([y, radius, rise, folds], layer) => {
    const swags = Math.ceil(folds / 2), phase = layer * 0.77;
    const scale = Math.min(1, 0.51 + radius * 0.095);
    const swag = a => (1 - Math.cos((a - phase) * swags)) * 0.5;
    const cord = a => polar(a, radius * (0.77 + 0.16 * swag(a)) + 0.09, y + (1.36 - 0.91 * swag(a)) * scale);
    const strand = Array.from({ length: swags * 16 }, (_, i) => cord(i * TAU / (swags * 16)));
    wire(strand, 0.065 * scale, true);
    if (layer % 2 === 0) {
      const band = strand.map(p => new THREE.Vector3(p.x * 0.978, p.y + 0.17, p.z * 0.978));
      wire(band, 0.107 * scale, true, ribbons);
    }
    const count = swags * 8;
    for (let i = 0; i < count; i++) {
      const a = TAU * i / count + phase;
      const p = cord(a);
      bulb(p, lamps[(i + 2 * layer) % lamps.length], 0.14 * scale);
      if (i % 4) continue;
      const j = i / 4 + layer;
      const present = i % 8 === 4 && (j + layer * 2) % 3 !== 0;
      const size = (present ? 0.85 : 0.32 + 0.06 * (j % 3)) * scale;
      const hanging = polar(a, radius * (present ? 1.028 : 0.99) + 0.17,
        y - (present ? 0.41 : 0.05 + 0.24 * (j % 2)) * scale);
      const neck = hanging.clone();
      neck.y += size * (present ? 0.61 : 1.08);
      wire([p, p.clone().lerp(neck, 0.62).add(polar(a, 0.09, 0)), neck], 0.024);
      if (present) parcel(hanging, j + layer * 3, size, a + 0.26 * Math.sin(j * 3.1 + 1), Math.cos(j) * 0.16);
      else {
        cylinder(neck, size * 0.34, 0.17 * scale, gold);
        add(balls, hanging, [gold, '#ff1745', '#00cdf3', '#fc3765', '#ffc645', '#ad4bff', '#ed1730'][(j + layer) % 7], size);
      }
    }
  });

  const flags = bunting(base, posts, wire, bulb, cylinder);
  root.add(flags.mesh);
  const goldCord = new THREE.Mesh(mergeGeometries(cables), new THREE.MeshBasicMaterial({ color: '#ffc95a', toneMapped: false }));
  const velvet = new THREE.Mesh(mergeGeometries(ribbons), new THREE.MeshBasicMaterial({ color: '#ed1640', toneMapped: false }));
  root.add(goldCord, velvet);
  const { paper, ribbon } = giftParts();
  function instances(name, data, geometry, material) {
    const mesh = new THREE.InstancedMesh(geometry, material, data.length);
    mesh.name = name;
    data.forEach(({ matrix, color }, i) => {
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, color);
    });
    root.add(mesh);
    return mesh;
  }
  const painted = enamel(daylight, 0.15);
  instances('presents', boxes, paper, painted);
  instances('bows', bows, ribbon, painted);
  instances('fittings', rods, new THREE.CylinderGeometry(1, 1, 1, 16), painted);
  instances('baubles', balls, new THREE.SphereGeometry(1, 16, 12), enamel(daylight, 1));
  instances('lights', bulbs, new THREE.IcosahedronGeometry(1, 1), new THREE.MeshBasicMaterial({ toneMapped: false }));
  instances('halos', glow, new THREE.PlaneGeometry(), halos(clock, daylight)).userData.skipWaterReflection = true;
  const lantern = new THREE.PointLight('#ffba58', 0, 10, 1.4);
  lantern.position.set(0, 3.4, 0);
  root.add(lantern, stardust(clock, daylight));
  const player = { value: new THREE.Vector3(0, -1000, 0) };
  const materials = new Set(root.children.map(object => object.material).filter(Boolean));
  materials.forEach(material => keepPlayerVisible(material, player));
  return {
    root,
    update(time, light, reducedMotion, position) {
      if (position) player.value.set(position.x, position.y + 0.86, position.z);
      daylight.value = light;
      fir.material.color.setScalar(0.46 + light * 0.54);
      flags.mesh.material.color.setScalar(0.76 + light * 0.24);
      lantern.intensity = 14 * (1 - light);
      const t = reducedMotion ? 0 : time;
      if (t !== clock.value) flags.flutter(t);
      clock.value = t;
    },
    dispose() {
      root.removeFromParent();
      root.traverse(object => {
        if (object.isInstancedMesh) object.dispose();
        object.geometry?.dispose();
      });
      materials.forEach(material => material.dispose());
    },
  };
}
