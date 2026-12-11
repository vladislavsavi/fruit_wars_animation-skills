import * as THREE from 'three';
import { glowTexture, rng } from './textures.js';
import {
  MODEL_MANIFEST,
  preloadAssets,
  surfaceY,
  cloneModel,
  makeFruitWarrior,
  makeHalvedFruit,
  makeSliceableWarrior,
  makeWeapon,
  makeGear,
  makeArena,
  makeGardenProp,
  makeTree,
  makeSquad,
  makeDonkey,
  resolveCollisions,
  CLIP_STRIKE_APEX,
  strikeTimeFor,
  findWeaponHit,
} from './assets.js';

export {
  MODEL_MANIFEST,
  preloadAssets,
  surfaceY,
  cloneModel,
  makeFruitWarrior,
  makeHalvedFruit,
  makeSliceableWarrior,
  makeWeapon,
  makeGear,
  makeArena,
  makeGardenProp,
  makeTree,
  makeSquad,
  makeDonkey,
  resolveCollisions,
  CLIP_STRIKE_APEX,
  strikeTimeFor,
  findWeaponHit,
};

export const shadow = o => { o.traverse(c => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; } }); return o; };
export const box = (w, h, d, mat, p = [0, 0, 0], r = [0, 0, 0]) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(...p); m.rotation.set(...r); return m;
};

// Flat dark-earth Donkey hoofprint decal trail grounded on any arena terrain
export function hoofprintTrail(arena, points, { color = 0x4b3826, size = 0.24, count = null } = {}) {
  const grp = new THREE.Group();
  grp.userData.ignoreSurface = true;
  grp.userData.ignoreBounds = true;
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.96, metalness: 0.0, polygonOffset: true, polygonOffsetFactor: -1 });
  const geo = new THREE.CylinderGeometry(size * 0.52, size * 0.56, 0.02, 12);
  const items = [];
  const limit = count ?? points.length;
  for (let i = 0; i < Math.min(limit, points.length); i++) {
    const [x, z, yaw = 0] = points[i];
    const m = new THREE.Mesh(geo, mat);
    const y = arena ? arena.surfaceY(x, z) : 0;
    m.position.set(x, y + 0.012, z);
    m.scale.set(0.86, 1.0, 1.15);
    m.rotation.y = yaw;
    m.receiveShadow = true;
    m.userData.ignoreSurface = true;
    m.userData.ignoreBounds = true;
    grp.add(m);
    items.push(m);
  }
  grp.setProgress = (p = 1) => {
    const show = Math.round(THREE.MathUtils.clamp(p, 0, 1) * items.length);
    items.forEach((m, idx) => { m.visible = idx < show; });
  };
  return grp;
}

// ---------- Fruit Wars weapons (loaded from GLB) ----------
export const gardenAxe = (opts) => makeWeapon('garden_axe', opts);
export const gardenShears = (opts) => makeWeapon('garden_shears', opts);
export const glassBottle = (opts) => makeWeapon('glass_bottle', opts);
export const hoe = (opts) => makeWeapon('hoe', opts);
export const rake = (opts) => makeWeapon('rake', opts);
export const stick = (opts) => makeWeapon('stick', opts);

// ---------- Fruit Wars garden props (loaded from GLB) ----------
export const wheelbarrow = (opts) => makeGardenProp('wheelbarrow', opts);
export const wateringCan = (opts) => makeGardenProp('watering_can', opts);
export const goldenWateringCan = (opts = {}) => makeGardenProp('watering_can', { ...opts, golden: true });
export const clayPot = (opts) => makeGardenProp('clay_pot', opts);
export const compostCrate = (opts) => makeGardenProp('compost_crate', opts);
export const gardenBucket = (opts) => makeGardenProp('garden_bucket', opts);
export const gardenHose = (opts) => makeGardenProp('garden_hose', opts);
export const scarecrow = (opts) => makeGardenProp('scarecrow', opts);
export const gardenWell = (opts) => makeGardenProp('garden_well', opts);
export const beehive = (opts) => makeGardenProp('beehive', opts);

// ---------- effects ----------
let _glow;
export function glowSprite(color = 0xffffff, size = 1) {
  _glow = _glow || glowTexture();
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: _glow, color, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false }));
  s.scale.setScalar(size);
  return s;
}

// deterministic spark burst: update(dt since burst)
export function sparks(count = 60, { speed = 2.5, spread = 1, gravity = -6, life = 0.6, color = [1, 0.75, 0.3], size = 0.02, seed = 9, dir = new THREE.Vector3(0, 0, 1), additive = true, brightness = null } = {}) {
  const r = rng(seed);
  _glow = _glow || glowTexture();
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(count * 3), col = new Float32Array(count * 3);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mat = new THREE.PointsMaterial({
    size, map: _glow, vertexColors: true,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    transparent: true, depthWrite: false, toneMapped: !additive,
  });
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false;
  const V = [], Lf = [];
  const d = dir.clone().normalize();
  const gain = brightness ?? (additive ? 3.0 : 1.15);
  for (let i = 0; i < count; i++) {
    const v = new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize().multiplyScalar(spread).add(d).normalize().multiplyScalar(speed * (0.3 + r() * 0.9));
    V.push(v); Lf.push(life * (0.4 + r() * 0.8));
  }
  pts.update = (t) => {
    let maxA = 0;
    for (let i = 0; i < count; i++) {
      const tt = Math.max(0, t), v = V[i];
      pos[i * 3] = v.x * tt; pos[i * 3 + 1] = v.y * tt + 0.5 * gravity * tt * tt; pos[i * 3 + 2] = v.z * tt;
      const a = t < 0 ? 0 : Math.max(0, 1 - tt / Lf[i]);
      if (a > maxA) maxA = a;
      col[i * 3] = color[0] * (additive ? a * gain : gain);
      col[i * 3 + 1] = color[1] * (additive ? a * gain : gain);
      col[i * 3 + 2] = color[2] * (additive ? a * gain : gain);
    }
    if (!additive) mat.opacity = Math.min(1, maxA * 1.15);
    pts.visible = t >= 0 && maxA > 0.01;
    geo.attributes.position.needsUpdate = true; geo.attributes.color.needsUpdate = true;
  };
  pts.update(-1);
  return pts;
}

// glowing crescent blade slash arc: update(dt since slash)
export function slashArc(color = 0xfff3b0, radius = 0.78) {
  const geo = new THREE.RingGeometry(radius * 0.80, radius, 40, 1, -Math.PI * 0.45, Math.PI * 0.9);
  const mat = new THREE.MeshBasicMaterial({
    color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending,
    depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
  });
  const m = new THREE.Mesh(geo, mat);
  m.visible = false;
  m.update = (dt, dur = 0.24) => {
    if (dt < 0 || dt > dur) { m.visible = false; return; }
    const k = dt / dur;
    m.visible = true;
    m.rotation.z = -0.6 + k * 1.9;
    const s = 0.75 + k * 0.45;
    m.scale.setScalar(s);
    mat.opacity = Math.sin(k * Math.PI) * 0.9;
  };
  return m;
}

const JUICE_RGB = {
  apple: [0.95, 0.22, 0.18],
  lemon: [0.98, 0.85, 0.18],
  pear: [0.55, 0.84, 0.24],
  plum: [0.62, 0.22, 0.72],
};

// fruit-colored juice droplet burst: update(dt since impact)
export function juiceSplash(kind = 'apple', count = 80, { seed = 23, speed = 2.8, spread = 1.4, gravity = -7.5, life = 0.75, size = 0.045, dir = new THREE.Vector3(0, 0.6, 0.2) } = {}) {
  const rgb = JUICE_RGB[kind] || JUICE_RGB.apple;
  return sparks(count, { speed, spread, gravity, life, color: rgb, size, seed, dir, additive: false, brightness: 1.0 });
}

// Multi-layered colorful battle impact burst (golden steel sparks + faction juice + bright flash)
// Avoids circular ring overlays; call group.update(t - tImpact) every frame.
export function hitBurst(targetKind = 'apple', {
  sparkCount = 120,
  juiceCount = 90,
  emberCount = 45,
  flashColor = 0xffc857,
  flashSize = 0.85,
  speed = 3.1,
  spread = 1.55,
  seed = 17,
  dir = new THREE.Vector3(0.4, 0.65, 0.25),
} = {}) {
  const grp = new THREE.Group();
  grp.userData.ignoreSurface = true;
  grp.userData.ignoreBounds = true;

  const goldSparks = sparks(sparkCount, {
    speed: speed * 1.15, spread, gravity: -4.2, life: 0.78, size: 0.095,
    seed, color: [1.0, 0.76, 0.22], dir,
  });
  const juice = juiceSplash(targetKind, juiceCount, {
    speed: speed * 0.92, spread: spread * 0.95, gravity: -7.4, life: 0.82, size: 0.125,
    seed: seed + 31, dir,
  });
  const embers = sparks(emberCount, {
    speed: speed * 1.35, spread: spread * 1.2, gravity: -1.8, life: 0.95, size: 0.075,
    seed: seed + 67, color: [1.0, 0.95, 0.72], dir: new THREE.Vector3(0, 1, 0),
  });
  const flash = glowSprite(flashColor, flashSize);
  flash.material.opacity = 0;

  grp.add(goldSparks, juice, embers, flash);
  grp.update = (dt) => {
    goldSparks.update(dt);
    juice.update(dt);
    embers.update(dt);
    if (dt >= 0 && dt < 0.28) {
      const k = dt / 0.28;
      const env = Math.sin(k * Math.PI) * (1 - k * 0.35);
      flash.visible = true;
      flash.scale.setScalar(flashSize * (0.45 + k * 0.95));
      flash.material.opacity = env * 0.95;
    } else {
      flash.visible = false;
      flash.material.opacity = 0;
    }
  };
  grp.update(-1);
  return grp;
}

// Expressive 1v1 combat choreography: windup crouch -> leap/lunge -> heavy swing -> hit recoil/knockback
export function animateDuel(wt, attacker, defender, {
  terrain = null,
  tImpact = 1.0,
  attackerStart = [-1.4, 0],
  attackerEnd = [-0.45, 0],
  defenderPos = [0.65, 0],
  attackerYaw = Math.PI / 2,
  defenderYaw = -Math.PI / 2,
  leapHeight = 0.42,
  knockbackDist = 0.45,
} = {}) {
  const tWindup = Math.max(0.15, tImpact - 0.55);
  const atkDirX = Math.sin(attackerYaw), atkDirZ = Math.cos(attackerYaw);

  if (wt < tWindup) {
    const k = Math.min(1, wt / Math.max(1e-4, tWindup));
    const ax = attackerStart[0] + (attackerEnd[0] - attackerStart[0]) * k * 0.25;
    const az = attackerStart[1] + (attackerEnd[1] - attackerStart[1]) * k * 0.25;
    attacker.placeOn(terrain, ax, az, attackerYaw);
    attacker.setPose({ leanX: -0.18 * k, squash: 1 - 0.14 * k });
    attacker.animate('Walk', wt, { speed: 1.8, loop: true });
    attacker.updateFace(wt, { mood: 'fierce' });
  } else if (wt < tImpact) {
    const k = (wt - tWindup) / Math.max(1e-4, tImpact - tWindup);
    const ease = k * k * (3 - 2 * k);
    const ax = attackerStart[0] + (attackerEnd[0] - attackerStart[0]) * (0.25 + 0.75 * ease);
    const az = attackerStart[1] + (attackerEnd[1] - attackerStart[1]) * (0.25 + 0.75 * ease);
    const arc = Math.sin(k * Math.PI) * leapHeight;
    attacker.placeOn(terrain, ax, az, attackerYaw, arc);
    attacker.setPose({ leanX: 0.28 * ease, squash: 1 + Math.sin(k * Math.PI) * 0.14 });
    attacker.animate(k < 0.48 ? 'Jump' : 'SwingHeavy', wt - tWindup, { speed: 1.4, loop: false });
    attacker.updateFace(wt, { mood: k < 0.45 ? 'rally' : 'fierce' });
  } else {
    const dt = wt - tImpact;
    const follow = Math.exp(-dt * 4.5);
    attacker.placeOn(terrain, attackerEnd[0], attackerEnd[1], attackerYaw);
    attacker.setPose({ leanX: 0.26 * follow, squash: 1 - 0.10 * follow });
    attacker.animate('SwingHeavy', wt - tWindup, { speed: 1.15, loop: false });
    attacker.updateFace(wt, { mood: 'fierce' });
  }

  if (defender) {
    if (wt < tImpact) {
      defender.placeOn(terrain, defenderPos[0], defenderPos[1], defenderYaw);
      defender.setPose({ leanX: 0.08 * Math.sin(wt * 4.0) });
      defender.animate(wt > tImpact - 0.3 ? 'Shove' : 'Idle', wt, { speed: 1.25, loop: true });
      defender.updateFace(wt, { mood: wt > tImpact - 0.25 ? 'shock' : 'fierce' });
    } else {
      const dt = wt - tImpact;
      const kb = 1 - Math.exp(-dt * 6.5);
      const rec = Math.exp(-dt * 3.8);
      const dx = defenderPos[0] + atkDirX * knockbackDist * kb;
      const dz = defenderPos[1] + atkDirZ * knockbackDist * kb;
      defender.placeOn(terrain, dx, dz, defenderYaw);
      defender.setPose({ leanX: -0.34 * rec, leanZ: 0.14 * rec, squash: 1 - 0.16 * rec });
      defender.animate('Hit', dt, { speed: 1.2, loop: false });
      defender.updateFace(wt, { mood: 'shock' });
    }
  }
}

// expanding ground shockwave dust ring: update(dt since slam, maxRadius)
export function dustRing(color = 0xd8c8a8) {
  const geo = new THREE.RingGeometry(0.68, 1.0, 48);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    color, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide,
  });
  const m = new THREE.Mesh(geo, mat);
  m.visible = false;
  m.update = (dt, maxR = 2.4, dur = 0.65) => {
    if (dt < 0 || dt > dur) { m.visible = false; return; }
    const k = dt / dur;
    const ease = 1 - Math.pow(1 - k, 3);
    m.visible = true;
    m.scale.setScalar(0.25 + ease * maxR);
    mat.opacity = (1 - k) * 0.55;
  };
  return m;
}

// glowing tracer streak between two points
export function streak(color = 0xfff2dd) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 8, 1, true), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  const tmp = new THREE.Vector3();
  m.set = (a, b, r = 0.003, op = 0.7) => {
    m.position.copy(a).add(b).multiplyScalar(0.5);
    tmp.subVectors(b, a); const L = tmp.length();
    m.scale.set(r, Math.max(L, 1e-4), r);
    if (L > 1e-5) m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tmp.normalize());
    m.material.opacity = op; m.visible = op > 0.001 && L > 1e-4;
  };
  return m;
}

// ---------- red impact ripple overlay ----------
const NOISE = `
float h3(vec3 p){ p = fract(p*0.3183099+.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float n3(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f);
  return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }
`;
export function rippleOverlay(target) {
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uCenter: { value: new THREE.Vector3() }, uRadius: { value: 0 }, uAmp: { value: 0 },
      uTime: { value: 0 }, uRings: { value: 160 }, uSpot: { value: 0.04 }, uBlot: { value: 0 }, uSpotAmp: { value: 1 },
    },
    vertexShader: `varying vec3 vPos; void main(){ vPos = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: NOISE + `
      uniform vec3 uCenter; uniform float uRadius,uAmp,uTime,uRings,uSpot,uBlot,uSpotAmp; varying vec3 vPos;
      void main(){
        float d = distance(vPos,uCenter);
        float front = 1.0 - smoothstep(uRadius*0.75, uRadius, d);
        float wob = n3(vPos*30.0)*0.012;
        float rings = pow(0.5+0.5*sin((d+wob*0.4)*uRings - uTime*9.0), 7.0);
        float fall = mix(1.0, 0.45, clamp(d/max(uRadius,1e-3),0.,1.));
        float bl = smoothstep(0.55, 0.8, n3(vPos*22.0 + vec3(0.,uTime*0.3,0.))*0.7 + n3(vPos*60.0)*0.3);
        float core = exp(-d*d/(uSpot*uSpot));
        float a = (rings*0.85*fall)*front*uAmp + bl*uBlot*front + core*uSpotAmp*uAmp;
        a = clamp(a,0.,1.);
        vec3 c = mix(vec3(0.9,0.05,0.06), vec3(1.0,0.45,0.42), core*0.6 + rings*0.25);
        gl_FragColor = vec4(c*(1.0+core*0.8), a*0.88);
      }`,
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, side: THREE.FrontSide,
  });
  const m = new THREE.Mesh(target.geometry, mat);
  m.renderOrder = 5;
  target.add(m);
  return m;
}
