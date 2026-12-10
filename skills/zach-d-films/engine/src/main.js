import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import * as shotsMod from './shots.js';
import { preloadAssets } from './assets.js';
import { glowTexture, rng } from './textures.js';
const { SHOTS, CAPTIONS, DURATION, FADES } = shotsMod;
const REQUIRED_ASSETS = shotsMod.REQUIRED_ASSETS ?? null;

const W = 720, H = 1280;
const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(1);
renderer.setSize(W, H);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.getElementById('stage').prepend(renderer.domElement);

// ---------- shared environment (reflections for the metal) ----------
const SKY_FRAG = `
  uniform vec3 top, mid, horizon, floorC; varying vec3 vDir;
  void main(){
    vec3 d = normalize(vDir);
    float y = d.y;
    vec3 c = y > 0.0 ? mix(mix(horizon, mid, smoothstep(0.0,0.12,y)), top, smoothstep(0.1,0.8,y))
                     : mix(horizon, floorC, smoothstep(0.0,-0.08,y));
    gl_FragColor = vec4(c,1.0);
    #include <colorspace_fragment>
  }`;
export function skyMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      top: { value: new THREE.Color(0x1c86ee) }, mid: { value: new THREE.Color(0x5eb8ff) },
      horizon: { value: new THREE.Color(0xbde8ff) }, floorC: { value: new THREE.Color(0x99d6f7) },
    },
    vertexShader: `varying vec3 vDir; void main(){ vDir = (modelMatrix*vec4(position,1.)).xyz - cameraPosition; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position.z = gl_Position.w; }`,
    fragmentShader: SKY_FRAG, side: THREE.BackSide, depthWrite: false, toneMapped: false,
  });
}
const pmrem = new THREE.PMREMGenerator(renderer);
const envScene = new THREE.Scene();
{
  const s = new THREE.Mesh(new THREE.SphereGeometry(20, 64, 32), skyMaterial());
  s.material.toneMapped = true; envScene.add(s);
  const u = s.material.uniforms;
  u.top.value.set(0x9aa6b6); u.mid.value.set(0xb7c2cf); u.horizon.value.set(0xe2e6ea); u.floorC.value.set(0x5c6066);
  const panel = (w, h, pos, inten) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(inten, inten, inten), side: THREE.DoubleSide }));
    m.position.set(...pos); m.lookAt(0, 0, 0); envScene.add(m);
  };
  panel(8, 4, [-6, 8, 6], 3.2);   // key softbox
  panel(4, 10, [9, 3, -2], 1.6); // rim strip
  panel(10, 3, [0, 4, -9], 1.0);
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshBasicMaterial({ color: 0x7d8fa6 }));
  fl.rotation.x = -Math.PI / 2; fl.position.y = -1.2; fl.material.color.set(0x55595f); envScene.add(fl);
}
const envTex = pmrem.fromScene(envScene, 0.02).texture;

function buildSkyClouds() {
  const clouds = new THREE.Group();
  const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0.0 });
  const sphere = new THREE.SphereGeometry(1, 14, 10);
  const clusters = [
    [-16, 15.5, -34, 1.3], [-7.5, 18.2, -38, 1.5], [1.2, 16.0, -32, 1.25],
    [10.5, 19.5, -40, 1.55], [18.5, 15.0, -35, 1.25], [-11.5, 14.5, -28, 1.05], [7.0, 14.8, -28, 1.1],
  ];
  const puffs = [[-1.1, -0.1, 0, 1.15], [-0.35, 0.35, 0.2, 1.45], [0.55, 0.25, -0.1, 1.35], [1.3, -0.15, 0.1, 1.05]];
  for (const [cx, cy, cz, sc] of clusters) {
    const cg = new THREE.Group();
    cg.position.set(cx, cy, cz);
    cg.scale.setScalar(sc);
    for (const [px, py, pz, pr] of puffs) {
      const m = new THREE.Mesh(sphere, cloudMat);
      m.position.set(px * 1.4, py * 1.1, pz);
      m.scale.set(pr * 1.35, pr * 0.85, pr * 1.1);
      m.castShadow = false;
      m.receiveShadow = false;
      m.userData.ignoreSurface = true;
      m.userData.ignoreBounds = true;
      cg.add(m);
    }
    clouds.add(cg);
  }
  return clouds;
}

function buildGoldenPollen() {
  const count = 50;
  const r = rng(407);
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(count * 3);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const motes = [];
  for (let i = 0; i < count; i++) {
    motes.push({
      bx: -9 + r() * 18,
      by: 0.35 + r() * 3.85,
      bz: -9 + r() * 15,
      vx: (r() - 0.5) * 0.28,
      vy: (r() - 0.5) * 0.14,
      vz: (r() - 0.5) * 0.22,
      ph: r() * Math.PI * 2,
      sp: 0.4 + r() * 0.7,
    });
  }
  const mat = new THREE.PointsMaterial({
    size: 0.075,
    map: glowTexture(),
    color: 0xffe899,
    blending: THREE.AdditiveBlending,
    transparent: true,
    opacity: 0.54,
    depthWrite: false,
    toneMapped: false,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  pts.userData.ignoreSurface = true;
  pts.userData.ignoreBounds = true;
  pts.update = (t) => {
    for (let i = 0; i < count; i++) {
      const m = motes[i];
      const rx = ((m.bx + m.vx * t + Math.sin(t * m.sp + m.ph) * 0.45 + 9) % 18 + 18) % 18 - 9;
      const ry = 0.35 + (((m.by - 0.35 + m.vy * t + Math.sin(t * m.sp * 1.3 + m.ph) * 0.28) % 3.85 + 3.85) % 3.85);
      const rz = ((m.bz + m.vz * t + Math.cos(t * m.sp * 0.9 + m.ph) * 0.45 + 9) % 15 + 15) % 15 - 9;
      pos[i * 3] = rx;
      pos[i * 3 + 1] = ry;
      pos[i * 3 + 2] = rz;
    }
    geo.attributes.position.needsUpdate = true;
  };
  pts.update(0);
  return pts;
}

export function makeStage({ shadowSize = 3, sunDir = [-3, 6, 4], sun = 2.4, clouds = true, pollen = true } = {}) {
  const scene = new THREE.Scene();
  scene.environment = envTex;
  scene.environmentIntensity = 1.05;
  const sky = new THREE.Mesh(new THREE.SphereGeometry(80, 48, 24), skyMaterial());
  sky.frustumCulled = false; sky.renderOrder = -10;
  scene.add(sky); scene.userData.sky = sky;
  if (clouds) {
    const cloudGrp = buildSkyClouds();
    scene.add(cloudGrp);
    scene.userData.clouds = cloudGrp;
  }
  if (pollen) {
    const pollenPts = buildGoldenPollen();
    scene.add(pollenPts);
    scene.userData.pollen = pollenPts;
  }
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.ShadowMaterial({ color: 0x1a3a66, opacity: 0.26 }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.025; ground.receiveShadow = true; scene.add(ground);
  const hemi = new THREE.HemisphereLight(0xe6f6ff, 0x7db343, 0.92); scene.add(hemi);
  const key = new THREE.DirectionalLight(0xfff5dc, sun);
  key.position.set(...sunDir); key.castShadow = true;
  key.shadow.mapSize.set(1536, 1536);
  const c = key.shadow.camera; c.left = c.bottom = -shadowSize; c.right = c.top = shadowSize; c.near = 0.5; c.far = 30;
  key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02; key.shadow.radius = 4;
  scene.add(key, key.target);
  const rim = new THREE.DirectionalLight(0xfff0d4, 1.0); rim.position.set(4, 3, -5); scene.add(rim);
  scene.userData.key = key;
  return scene;
}

// ---------- post ----------
const rt = new THREE.WebGLRenderTarget(W, H, { samples: 4, type: THREE.HalfFloatType });
const composer = new EffectComposer(renderer, rt);
const dummyScene = new THREE.Scene(), dummyCam = new THREE.PerspectiveCamera();
const renderPass = new RenderPass(dummyScene, dummyCam);
const bokeh = new BokehPass(dummyScene, dummyCam, { focus: 2, aperture: 0.002, maxblur: 0.01 });
const bloom = new UnrealBloomPass(new THREE.Vector2(W, H), 0.25, 0.4, 1.6);
const grade = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uVig: { value: 0.16 }, uSat: { value: 1.12 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime, uVig, uSat; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)) + uTime*7.13) * 43758.5453); }
    void main(){ vec4 c = texture2D(tDiffuse, vUv);
      float lum = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
      c.rgb = mix(vec3(lum), c.rgb, uSat);
      vec2 q = vUv - 0.5; q.x *= 0.5625;
      c.rgb *= 1.0 - uVig * smoothstep(0.22, 0.68, length(q));
      c.rgb += (h(vUv*1280.0) - 0.5) * 0.014;
      gl_FragColor = c; }`,
});
composer.addPass(renderPass);
composer.addPass(bokeh);
composer.addPass(bloom);
composer.addPass(new OutputPass());
composer.addPass(grade);

// ---------- timeline ----------
const capEl = document.getElementById('cap');
const fadeEl = document.getElementById('fade');
const hud = document.getElementById('hud');
const built = new Map();
function getShot(i) {
  if (!built.has(i)) built.set(i, SHOTS[i].build({ makeStage, W, H }));
  return built.get(i);
}

window.DURATION = DURATION;
window.__debugShotAt = (t) => {
  let idx = SHOTS.findIndex(s => t >= s.start && t < s.end);
  if (idx < 0) idx = SHOTS.length - 1;
  window.renderAt(t);
  return getShot(idx);
};
window.renderAt = (t) => {
  let idx = SHOTS.findIndex(s => t >= s.start && t < s.end);
  if (idx < 0) idx = SHOTS.length - 1;
  const def = SHOTS[idx];
  const shot = getShot(idx);
  const lt = t - def.start;
  const r = shot.update(lt, t) || {};
  if (shot.scene.userData.clouds) {
    shot.scene.userData.clouds.position.x = Math.sin(t * 0.12) * 0.8 + t * 0.10;
  }
  shot.scene.userData.pollen?.update(t);
  for (const ch of shot.scene.children) {
    ch.updateEnv?.(t);
  }
  const cam = shot.camera;
  cam.aspect = W / H; cam.updateProjectionMatrix();
  shot.scene.userData.sky.position.copy(cam.position);
  renderPass.scene = bokeh.scene = shot.scene;
  renderPass.camera = bokeh.camera = cam;
  const dof = r.dof || { focus: 3, aperture: 0, maxblur: 0 };
  bokeh.enabled = dof.aperture > 0;
  bokeh.uniforms.focus.value = dof.focus;
  bokeh.uniforms.aperture.value = dof.aperture;
  bokeh.uniforms.maxblur.value = dof.maxblur ?? 0.012;
  bokeh.uniforms.nearClip.value = cam.near; bokeh.uniforms.farClip.value = cam.far;
  bloom.strength = (r.bloom ?? 0.35) * 0.6;
  renderer.toneMappingExposure = r.exposure ?? 1.0;
  grade.uniforms.uTime.value = t;
  composer.render();
  // captions + fades
  const c = CAPTIONS.filter(c => t >= c[0]).pop();
  capEl.textContent = c && (c[2] == null || t < c[2]) ? c[1] : '';
  let f = 0;
  for (const [a, b, c2, d] of FADES) if (t >= a && t < d) f = Math.max(f, t < b ? (t - a) / (b - a) : t < c2 ? 1 : (d - t) / (d - c2));
  fadeEl.style.opacity = f;
  hud.textContent = `t=${t.toFixed(2)} shot ${idx}`;
  return idx;
};

// interactive preview: ?t=12.3 for a still, otherwise realtime playback
const qs = new URLSearchParams(location.search);
window.ready = Promise.all([
  document.fonts.ready,
  preloadAssets(REQUIRED_ASSETS),
]).then(() => true);
if (qs.has('t')) window.ready.then(() => window.renderAt(parseFloat(qs.get('t'))));
else if (!qs.has('render')) {
  const audio = new Audio('./audio.m4a');
  let t0 = null;
  document.body.addEventListener('click', () => { audio.currentTime = 0; audio.play(); t0 = performance.now(); });
  const loop = () => { const t = t0 ? ((performance.now() - t0) / 1000) % DURATION : 0; window.renderAt(t); requestAnimationFrame(loop); };
  window.ready.then(loop);
}
