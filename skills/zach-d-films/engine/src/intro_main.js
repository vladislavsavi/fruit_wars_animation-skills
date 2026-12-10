import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { MODEL_MANIFEST, preloadAssets, makeFruitWarrior, cloneModel } from './assets.js';

const W = 1080;
const H = 1920;
const ASPECT = W / H;
const FOV = 26;
const DURATION = 2.8;

const HELM_FALLBACK_PATHS = {
  helm_lemon: './assets/models/gear/helm_lemon.glb',
  helm_apple: './assets/models/gear/helm_apple.glb',
  helm_pear: './assets/models/gear/helm_pear.glb',
  helm_plum: './assets/models/gear/helm_plum.glb',
};

const resolveAssetKey = (key) =>
  MODEL_MANIFEST && MODEL_MANIFEST[key] ? key : (HELM_FALLBACK_PATHS[key] || key);

const PRELOAD_KEYS = [
  'lemon', 'apple', 'pear', 'plum',
  'helm_lemon', 'helm_apple', 'helm_pear', 'helm_plum',
];

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const easeOut = (t) => 1 - (1 - clamp(t)) ** 3;
const easeOutBack = (t) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  const u = clamp(t) - 1;
  return 1 + c3 * u * u * u + c1 * u * u;
};

// ---------- Renderer & Composer ----------
const renderer = new THREE.WebGLRenderer({
  antialias: false,
  preserveDrawingBuffer: true,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(1);
renderer.setSize(W, H);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.04;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.getElementById('stage').prepend(renderer.domElement);

const blackEl = document.getElementById('black');

// Studio PMREM reflections so metallic helmets gleam cleanly
const pmrem = new THREE.PMREMGenerator(renderer);
const envScene = new THREE.Scene();
{
  const hemiDome = new THREE.Mesh(
    new THREE.SphereGeometry(20, 48, 24),
    new THREE.MeshBasicMaterial({ color: 0x3b4454, side: THREE.BackSide })
  );
  envScene.add(hemiDome);
  const addPanel = (w, h, pos, inten, col = 0xffffff) => {
    const c = new THREE.Color(col).multiplyScalar(inten);
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide })
    );
    m.position.set(...pos);
    m.lookAt(0, 0, 0);
    envScene.add(m);
  };
  addPanel(9, 5, [-5, 7, 7], 3.4, 0xfff8ea);
  addPanel(5, 11, [8, 4, 2], 2.2, 0xe8f3ff);
  addPanel(11, 4, [0, 6, -8], 1.8, 0xffffff);
  addPanel(10, 3, [0, -6, 5], 1.1, 0xd8dce6);
}
const envTex = pmrem.fromScene(envScene, 0.025).texture;
pmrem.dispose();

const rt = new THREE.WebGLRenderTarget(W, H, {
  samples: 4,
  type: THREE.HalfFloatType,
});
const composer = new EffectComposer(renderer, rt);
const dummyScene = new THREE.Scene();
const dummyCam = new THREE.PerspectiveCamera(FOV, ASPECT, 0.05, 50);
const renderPass = new RenderPass(dummyScene, dummyCam);
const outputPass = new OutputPass();
composer.addPass(renderPass);
composer.addPass(outputPass);

// ---------- Radial Studio Backdrop ----------
function createRadialBackdrop(outerHex, innerHex) {
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uOuter: { value: new THREE.Color(outerHex) },
      uInner: { value: new THREE.Color(innerHex) },
      uAspect: { value: ASPECT },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.9999, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uOuter;
      uniform vec3 uInner;
      uniform float uAspect;
      varying vec2 vUv;
      void main() {
        vec2 q = vUv - vec2(0.5, 0.54);
        q.x *= uAspect;
        float r = length(q);
        float halo = smoothstep(0.03, 0.50, r);
        vec3 col = mix(uInner * 1.18, uOuter * 0.92, halo);
        float rim = smoothstep(0.42, 0.92, r);
        col *= mix(1.0, 0.72, rim);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -100;
  return mesh;
}

// ---------- Resilient Helmet Mounting ----------
function mountHelmetFallback(warrior, kind, helmRef) {
  warrior.root.updateMatrixWorld(true);
  const bodyNode = warrior.model.getObjectByName('Body') || warrior.body;
  bodyNode.updateMatrixWorld(true);

  const cap = kind[0].toUpperCase() + kind.slice(1);
  let bodyMesh = warrior.model.getObjectByName(`${cap}Body`);
  if (!bodyMesh) {
    warrior.model.traverse((c) => {
      if (!bodyMesh && c.isMesh && /body/i.test(c.name) && !/mouth/i.test(c.name)) {
        bodyMesh = c;
      }
    });
  }

  const bodyInv = new THREE.Matrix4().copy(bodyNode.matrixWorld).invert();
  const mMat = new THREE.Matrix4();
  const v = new THREE.Vector3();

  let browTopY = -Infinity;
  for (const side of ['L', 'R']) {
    const brow = warrior.model.getObjectByName(`${cap}Eyebrow_${side}`);
    if (!brow) continue;
    brow.traverse((c) => {
      if (!c.isMesh || !c.geometry?.attributes?.position) return;
      mMat.multiplyMatrices(bodyInv, c.matrixWorld);
      const pos = c.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(mMat);
        if (v.y > browTopY) browTopY = v.y;
      }
    });
  }

  // Fallback if eyebrow mesh wasn't found
  if (!Number.isFinite(browTopY) && bodyMesh?.geometry) {
    bodyMesh.geometry.computeBoundingBox();
    const bb = bodyMesh.geometry.boundingBox.clone().applyMatrix4(
      mMat.multiplyMatrices(bodyInv, bodyMesh.matrixWorld)
    );
    browTopY = bb.min.y + (bb.max.y - bb.min.y) * 0.68;
  }

  const targetY = browTopY + 0.06;

  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  if (bodyMesh?.geometry?.attributes?.position) {
    mMat.multiplyMatrices(bodyInv, bodyMesh.matrixWorld);
    const pos = bodyMesh.geometry.attributes.position;
    for (const band of [0.055, 0.12, 0.25]) {
      minX = Infinity; maxX = -Infinity; minZ = Infinity; maxZ = -Infinity;
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(mMat);
        if (Math.abs(v.y - targetY) <= band) {
          if (v.x < minX) minX = v.x;
          if (v.x > maxX) maxX = v.x;
          if (v.z < minZ) minZ = v.z;
          if (v.z > maxZ) maxZ = v.z;
        }
      }
      if (Number.isFinite(minX) && maxX - minX > 0.1) break;
    }
  }

  const sliceHalfWidthX = Number.isFinite(minX) ? (maxX - minX) * 0.5 : 0.45;
  const sliceCenterX = Number.isFinite(minX) ? (minX + maxX) * 0.5 : 0;
  const sliceCenterZ = Number.isFinite(minZ) ? (minZ + maxZ) * 0.5 : 0;

  const helm = cloneModel(helmRef, { ground: false, centerXZ: false });
  const helmWidthX = Math.max(1e-4, helm.box.max.x - helm.box.min.x);
  const helmScale = (sliceHalfWidthX * 2 * 1.06) / helmWidthX;
  helm.root.scale.setScalar(helmScale);
  helm.root.position.set(
    sliceCenterX,
    targetY - helm.box.min.y * helmScale,
    sliceCenterZ
  );
  bodyNode.add(helm.root);

  // Prevent fruit stem/leaf from poking through closed crown helmets
  const stemNode = warrior.model.getObjectByName('Stem');
  if (stemNode) stemNode.visible = false;

  return {
    helm,
    getMaxY() {
      helm.root.updateMatrixWorld(true);
      return new THREE.Box3().setFromObject(helm.root).max.y;
    },
  };
}

// ---------- Resilient Facial Pivot Rig ----------
function wrapInWorldPivot(node, anchorWorld = null) {
  if (!node || !node.parent) return null;
  const parent = node.parent;
  parent.updateMatrixWorld(true);
  node.updateMatrixWorld(true);
  const worldPos = anchorWorld
    ? anchorWorld.clone()
    : new THREE.Box3().setFromObject(node).getCenter(new THREE.Vector3());
  const localPos = parent.worldToLocal(worldPos);
  const pivot = new THREE.Group();
  pivot.name = `${node.name}_Pivot`;
  pivot.position.copy(localPos);
  parent.add(pivot);
  pivot.attach(node);
  return {
    pivot,
    basePos: pivot.position.clone(),
    baseRot: pivot.rotation.clone(),
    baseScale: pivot.scale.clone(),
  };
}

function createFaceRig(warrior, kind) {
  warrior.root.updateMatrixWorld(true);
  const cap = kind[0].toUpperCase() + kind.slice(1);
  const get = (suffix) => warrior.model.getObjectByName(`${cap}${suffix}`);

  const eyeL = get('Eye_L');
  const eyeR = get('Eye_R');
  const eyeCenterL = eyeL ? new THREE.Box3().setFromObject(eyeL).getCenter(new THREE.Vector3()) : null;
  const eyeCenterR = eyeR ? new THREE.Box3().setFromObject(eyeR).getCenter(new THREE.Vector3()) : null;

  const browL = wrapInWorldPivot(get('Eyebrow_L'));
  const browR = wrapInWorldPivot(get('Eyebrow_R'));
  const lidUpperL = wrapInWorldPivot(get('EyelidUpper_L'), eyeCenterL);
  const lidUpperR = wrapInWorldPivot(get('EyelidUpper_R'), eyeCenterR);
  const lidLowerL = wrapInWorldPivot(get('EyelidLower_L'), eyeCenterL);
  const lidLowerR = wrapInWorldPivot(get('EyelidLower_R'), eyeCenterR);

  // Orbit pupil + highlight around eyeball center so gaze slides flush on sclera
  const gazeL = wrapInWorldPivot(get('Pupil_L'), eyeCenterL);
  const hiL = get('EyeHighlight_L');
  if (gazeL && hiL) gazeL.pivot.attach(hiL);

  const gazeR = wrapInWorldPivot(get('Pupil_R'), eyeCenterR);
  const hiR = get('EyeHighlight_R');
  if (gazeR && hiR) gazeR.pivot.attach(hiR);

  // Mouth pivot (wraps cavity + teeth so Plum smirk tilts cleanly without separation)
  const mouthCavity = get('MouthCavity');
  const mouthPivot = wrapInWorldPivot(mouthCavity);
  const cornerTeethL = [];
  const cornerTeethR = [];
  if (mouthPivot) {
    for (let i = 0; i < 8; i++) {
      for (const row of ['Top', 'Bot']) {
        const tooth = get(`Tooth_${row}_${i}`);
        if (!tooth) continue;
        mouthPivot.pivot.attach(tooth);
        if (i >= 5) cornerTeethL.push({ node: tooth, baseY: tooth.position.y, weight: (i - 4) / 3 });
        if (i <= 2) cornerTeethR.push({ node: tooth, baseY: tooth.position.y, weight: (3 - i) / 3 });
      }
    }
  }

  return function applyFace({
    browTiltL = 0,
    browTiltR = 0,
    browLiftL = 0,
    browLiftR = 0,
    lidUpperL: ul = 0,
    lidUpperR: ur = 0,
    lidSlantL = 0,
    lidSlantR = 0,
    lidLowerL: ll = 0,
    lidLowerR: lr = 0,
    gazeYaw = 0,
    gazePitch = 0,
    smirk = 0,
    mouthScaleX = 1,
    mouthScaleY = 1,
  } = {}) {
    if (browL) {
      browL.pivot.position.set(browL.basePos.x, browL.basePos.y + browLiftL, browL.basePos.z);
      browL.pivot.rotation.set(browL.baseRot.x, browL.baseRot.y, browL.baseRot.z + browTiltL);
    }
    if (browR) {
      browR.pivot.position.set(browR.basePos.x, browR.basePos.y + browLiftR, browR.basePos.z);
      browR.pivot.rotation.set(browR.baseRot.x, browR.baseRot.y, browR.baseRot.z + browTiltR);
    }
    if (lidUpperL) {
      lidUpperL.pivot.rotation.set(lidUpperL.baseRot.x + ul, lidUpperL.baseRot.y, lidUpperL.baseRot.z + lidSlantL);
    }
    if (lidUpperR) {
      lidUpperR.pivot.rotation.set(lidUpperR.baseRot.x + ur, lidUpperR.baseRot.y, lidUpperR.baseRot.z + lidSlantR);
    }
    if (lidLowerL) {
      lidLowerL.pivot.rotation.set(lidLowerL.baseRot.x - ll, lidLowerL.baseRot.y, lidLowerL.baseRot.z);
    }
    if (lidLowerR) {
      lidLowerR.pivot.rotation.set(lidLowerR.baseRot.x - lr, lidLowerR.baseRot.y, lidLowerR.baseRot.z);
    }
    if (gazeL) {
      gazeL.pivot.rotation.set(gazeL.baseRot.x + gazePitch, gazeL.baseRot.y + gazeYaw, gazeL.baseRot.z);
    }
    if (gazeR) {
      gazeR.pivot.rotation.set(gazeR.baseRot.x + gazePitch, gazeR.baseRot.y + gazeYaw, gazeR.baseRot.z);
    }
    if (mouthPivot) {
      mouthPivot.pivot.rotation.set(
        mouthPivot.baseRot.x,
        mouthPivot.baseRot.y,
        mouthPivot.baseRot.z + smirk * 0.085
      );
      mouthPivot.pivot.scale.set(
        mouthPivot.baseScale.x * mouthScaleX,
        mouthPivot.baseScale.y * mouthScaleY,
        mouthPivot.baseScale.z
      );
      for (const ct of cornerTeethL) {
        ct.node.position.y = ct.baseY + smirk * 0.007 * ct.weight;
      }
      for (const ct of cornerTeethR) {
        ct.node.position.y = ct.baseY + smirk * 0.002 * ct.weight;
      }
    }
  };
}

// ---------- Macro Portrait Framing Measurement ----------
function measurePortraitBounds(warrior, kind, helmMaxY = null) {
  warrior.root.updateMatrixWorld(true);
  const cap = kind[0].toUpperCase() + kind.slice(1);

  // Measure only the main fruit body mesh (excluding arms, legs, mouthcavity)
  const bodyBox = new THREE.Box3();
  warrior.model.traverse((c) => {
    if (!c.isMesh || !c.visible) return;
    const low = c.name.toLowerCase();
    if (low === `${kind}body` || (low.endsWith('body') && !low.includes('mouth'))) {
      c.geometry.computeBoundingBox();
      if (c.geometry.boundingBox) {
        bodyBox.union(c.geometry.boundingBox.clone().applyMatrix4(c.matrixWorld));
      }
    }
  });
  if (bodyBox.isEmpty()) bodyBox.setFromObject(warrior.model);

  const bodySize = bodyBox.getSize(new THREE.Vector3());
  const bodyCenter = bodyBox.getCenter(new THREE.Vector3());

  // Measure exact face landmarks (*Eye_L, *Eye_R, *MouthCavity if visible)
  const eyeL = warrior.model.getObjectByName(`${cap}Eye_L`);
  const eyeR = warrior.model.getObjectByName(`${cap}Eye_R`);
  const mouth = warrior.model.getObjectByName(`${cap}MouthCavity`);

  const faceBox = new THREE.Box3();
  let hasFace = false;
  for (const node of [eyeL, eyeR]) {
    if (node && node.visible) {
      faceBox.expandByObject(node);
      hasFace = true;
    }
  }
  if (mouth && mouth.visible) {
    const mb = new THREE.Box3().setFromObject(mouth);
    // Guard against unscaled placeholder MouthCavity bounds
    if (mb.getSize(new THREE.Vector3()).x < bodySize.x * 0.85) {
      faceBox.union(mb);
      hasFace = true;
    }
  }

  const eyeMidY = eyeL && eyeR
    ? (new THREE.Box3().setFromObject(eyeL).getCenter(new THREE.Vector3()).y +
       new THREE.Box3().setFromObject(eyeR).getCenter(new THREE.Vector3()).y) * 0.5
    : bodyBox.min.y + bodySize.y * 0.62;

  const baseFaceY = hasFace
    ? lerp(faceBox.getCenter(new THREE.Vector3()).y, eyeMidY, 0.35)
    : bodyBox.min.y + bodySize.y * 0.56;

  const frontZ = hasFace
    ? Math.max(faceBox.max.z, bodyBox.max.z)
    : bodyBox.max.z;

  const tanHalfVFov = Math.tan(THREE.MathUtils.degToRad(FOV * 0.5));
  const tanHalfHFov = tanHalfVFov * ASPECT; // ~0.1299
  const baseDist = bodySize.x / (2 * tanHalfHFov * 0.88);
  const minClearanceDist = (frontZ - bodyCenter.z) + 0.35;
  const dist = Math.max(baseDist, minClearanceDist);

  // Ensure tall helmets/crests fit inside the upper frame while keeping macro face hero-centered
  const minZoomHalfVisH = dist * 0.93 * tanHalfVFov;
  const minHeadroomY = Number.isFinite(helmMaxY) ? (helmMaxY - minZoomHalfVisH * 0.90) : -Infinity;
  const faceY = Math.max(baseFaceY + 0.04, minHeadroomY);

  return {
    cx: bodyCenter.x,
    faceY,
    cz: bodyCenter.z,
    frontZ,
    bodyWidth: bodySize.x,
    bodyHeight: bodySize.y,
    dist,
  };
}

// ---------- Build 4 Macro Portrait Scenes ----------
const BEAT_DEFS = [
  {
    kind: 'lemon',
    start: 0.00,
    end: 0.45,
    outerHex: '#d99b0e',
    innerHex: '#ffcf33',
    rimHex: 0xffe066,
    update(w, rig, frame, lt, dur) {
      const u = clamp(lt / dur);
      const snap = easeOutBack(clamp(lt / 0.14));
      const zoom = 1.0 - 0.065 * easeOut(u);

      // Fierce determined V-brow snap
      const pose = {
        browTiltL: 0.24 * snap,
        browTiltR: -0.24 * snap,
        browLiftL: -0.010 * snap,
        browLiftR: -0.010 * snap,
        lidUpperL: 0.22 * snap,
        lidUpperR: 0.22 * snap,
        lidSlantL: 0.06 * snap,
        lidSlantR: -0.06 * snap,
        lidLowerL: 0.08 * snap,
        lidLowerR: 0.08 * snap,
        gazeYaw: -0.03 * snap,
        gazePitch: 0.02,
        mouthScaleX: 1.04,
        mouthScaleY: 0.92,
      };
      if (typeof w.updateFace === 'function') {
        w.updateFace(lt, { mood: 'fierce', blinkSeed: 0, lookX: -0.25 * (1 - u), lookY: 0.08 });
      } else {
        rig(pose);
      }

      w.setPose({
        rotY: lerp(-0.07, 0.02, easeOut(u)),
        leanX: 0.04 * snap,
        squash: 1 - 0.018 * Math.sin(clamp(lt / 0.18) * Math.PI),
      });

      const d = Math.max(frame.dist * zoom, (frame.frontZ - frame.cz) + 0.35);
      const shakeAmp = Math.exp(-lt * 14) * 0.008;
      return {
        camPos: [
          frame.cx + Math.sin(lt * 55) * shakeAmp,
          frame.faceY + Math.cos(lt * 48) * shakeAmp * 0.7,
          frame.cz + d,
        ],
        lookAt: [frame.cx, frame.faceY, frame.cz + 0.25],
        roll: 0.012 * (1 - u),
      };
    },
  },
  {
    kind: 'apple',
    start: 0.45,
    end: 0.90,
    outerHex: '#b81818',
    innerHex: '#ff4538',
    rimHex: 0xff6b52,
    update(w, rig, frame, lt, dur) {
      const u = clamp(lt / dur);
      const snap = easeOut(clamp(lt / 0.11));
      const zoom = 1.0 - 0.060 * easeOut(u);

      // Aggressive battle glare
      const pose = {
        browTiltL: 0.26 * snap,
        browTiltR: -0.26 * snap,
        browLiftL: -0.008 * snap,
        browLiftR: -0.008 * snap,
        lidUpperL: 0.26 * snap,
        lidUpperR: 0.26 * snap,
        lidSlantL: 0.08 * snap,
        lidSlantR: -0.08 * snap,
        lidLowerL: 0.14 * snap,
        lidLowerR: 0.14 * snap,
        gazeYaw: 0.03 * (1 - u),
        gazePitch: 0.02 * snap,
        mouthScaleX: 1.06,
        mouthScaleY: 1.08,
      };
      if (typeof w.updateFace === 'function') {
        w.updateFace(lt, { mood: 'charge', blinkSeed: 0, lookX: 0.22 * (1 - u), lookY: 0.12 });
      } else {
        rig(pose);
      }

      w.setPose({
        rotY: lerp(0.08, -0.02, easeOut(u)),
        leanX: 0.045 * snap,
        leanZ: -0.02,
      });

      // Subtle ±0.035 Dutch roll snap
      const roll = lerp(0.035, -0.035, easeOut(clamp(lt / 0.24)));
      const d = Math.max(frame.dist * zoom, (frame.frontZ - frame.cz) + 0.35);
      return {
        camPos: [frame.cx, frame.faceY, frame.cz + d],
        lookAt: [frame.cx, frame.faceY, frame.cz + 0.28],
        roll,
      };
    },
  },
  {
    kind: 'pear',
    start: 0.90,
    end: 1.35,
    outerHex: '#2f8f24',
    innerHex: '#7be042',
    rimHex: 0x9bff66,
    update(w, rig, frame, lt, dur, mouthSmirkRig) {
      const u = clamp(lt / dur);
      const snap = easeOutBack(clamp(lt / 0.15));
      const zoom = 1.0 - 0.062 * easeOut(u);

      // Confident tactical brow arch & keen pupil lock on camera
      const pose = {
        browTiltL: -0.20 * snap,
        browTiltR: 0.22 * snap,
        browLiftL: 0.034 * snap,
        browLiftR: 0.014 * snap,
        lidUpperL: 0.04 * snap,
        lidUpperR: 0.16 * snap,
        lidSlantL: 0,
        lidSlantR: 0,
        lidLowerL: 0.06 * snap,
        lidLowerR: 0.10 * snap,
        gazeYaw: -0.02 * (1 - snap),
        gazePitch: -0.01,
        smirk: 0.25 * snap,
        mouthScaleX: 0.94,
        mouthScaleY: 0.80,
      };
      if (typeof w.updateFace === 'function') {
        w.updateFace(lt, { mood: 'proud', blinkSeed: 0, lookX: 0, lookY: 0 });
        if (w.facePivots?.eyebrowL) {
          w.facePivots.eyebrowL.pivot.rotation.z = -0.16 * snap;
          w.facePivots.eyebrowL.pivot.position.y = w.facePivots.eyebrowL.basePos.y + 0.024 * snap;
        }
        if (w.facePivots?.eyebrowR) {
          w.facePivots.eyebrowR.pivot.rotation.z = -0.10 * snap;
          w.facePivots.eyebrowR.pivot.position.y = w.facePivots.eyebrowR.basePos.y + 0.006 * snap;
        }
        if (mouthSmirkRig) {
          mouthSmirkRig.pivot.rotation.z = mouthSmirkRig.baseRot.z + 0.03 * snap;
          mouthSmirkRig.pivot.scale.set(0.94, 0.82, 1);
        }
      } else {
        rig(pose);
      }

      w.setPose({
        rotY: lerp(-0.10, -0.03, easeOut(u)),
        leanX: 0.02 * snap,
        leanZ: 0.025 * snap,
      });

      const d = Math.max(frame.dist * zoom, (frame.frontZ - frame.cz) + 0.35);
      return {
        camPos: [frame.cx - 0.02 * (1 - u), frame.faceY + 0.02, frame.cz + d],
        lookAt: [frame.cx, frame.faceY + 0.02, frame.cz + 0.26],
        roll: lerp(-0.024, 0.014, easeOut(u)),
      };
    },
  },
  {
    kind: 'plum',
    start: 1.35,
    end: 1.80,
    outerHex: '#581c87',
    innerHex: '#a845e8',
    rimHex: 0xd07bff,
    update(w, rig, frame, lt, dur, mouthSmirkRig) {
      const u = clamp(lt / dur);
      const snap = easeOutBack(clamp(lt / 0.14));
      const zoom = 1.0 - 0.070 * easeOut(u);

      // Asymmetric shadow-marshal smirk!
      const pose = {
        browTiltL: -0.18 * snap,
        browTiltR: 0.05 * snap,
        browLiftL: 0.036 * snap,
        browLiftR: 0.012 * snap,
        lidUpperL: 0.22 * snap,
        lidUpperR: 0.30 * snap,
        lidSlantL: 0,
        lidSlantR: 0,
        lidLowerL: 0.14 * snap,
        lidLowerR: 0.12 * snap,
        gazeYaw: -0.065 * snap,
        gazePitch: 0.015,
        smirk: 1.0 * snap,
        mouthScaleX: 0.86,
        mouthScaleY: 0.68,
      };
      if (typeof w.updateFace === 'function') {
        w.updateFace(lt, { mood: 'smirk', blinkSeed: 0, lookX: -0.42 * snap, lookY: 0.08 });
        if (mouthSmirkRig) {
          mouthSmirkRig.pivot.rotation.z = mouthSmirkRig.baseRot.z + 0.075 * snap;
          mouthSmirkRig.pivot.scale.set(0.88, 0.72, 1);
        }
      } else {
        rig(pose);
      }

      w.setPose({
        rotY: lerp(0.11, 0.06, easeOut(u)),
        leanX: -0.02 * snap,
        leanZ: 0.018 * snap,
      });

      const d = Math.max(frame.dist * zoom, (frame.frontZ - frame.cz) + 0.35);
      return {
        camPos: [frame.cx + 0.015 * (1 - u), frame.faceY, frame.cz + d],
        lookAt: [frame.cx, frame.faceY, frame.cz + 0.26],
        roll: lerp(0.022, -0.018, easeOut(u)),
      };
    },
  },
];

let beats = [];

function buildBeat(def) {
  const scene = new THREE.Scene();
  scene.environment = envTex;
  scene.environmentIntensity = 1.15;

  const backdrop = createRadialBackdrop(def.outerHex, def.innerHex);
  scene.add(backdrop);

  const hemi = new THREE.HemisphereLight(0xf6f8ff, 0x3b3545, 0.95);
  scene.add(hemi);

  const key = new THREE.DirectionalLight(0xfff4e0, 2.35);
  key.position.set(-2.4, 3.8, 4.2);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  const sc = key.shadow.camera;
  sc.left = sc.bottom = -1.2;
  sc.right = sc.top = 1.2;
  sc.near = 0.5;
  sc.far = 12;
  key.shadow.bias = -0.0005;
  key.shadow.normalBias = 0.018;
  scene.add(key, key.target);

  const fill = new THREE.DirectionalLight(0xeef6ff, 0.85);
  fill.position.set(2.8, 1.2, 3.2);
  scene.add(fill);

  const rim = new THREE.DirectionalLight(def.rimHex, 1.65);
  rim.position.set(2.4, 2.4, -3.5);
  scene.add(rim);

  const warrior = makeFruitWarrior(def.kind, { height: 1.45 });
  warrior.animate('Idle', 0);
  warrior.root.updateMatrixWorld(true);

  const helmRef = resolveAssetKey(`helm_${def.kind}`);
  let helmMaxY = null;
  if (typeof warrior.attachCrown === 'function') {
    const attached = warrior.attachCrown(helmRef);
    const helmRoot = attached?.root || attached;
    if (helmRoot?.isObject3D) {
      helmRoot.updateMatrixWorld(true);
      helmMaxY = new THREE.Box3().setFromObject(helmRoot).max.y;
    }
  } else {
    const mounted = mountHelmetFallback(warrior, def.kind, helmRef);
    helmMaxY = mounted.getMaxY();
  }

  const faceRig = typeof warrior.updateFace === 'function'
    ? null
    : createFaceRig(warrior, def.kind);

  // For fallback mouth smirk when warrior.updateFace is provided without mouth pivot
  const cap = def.kind[0].toUpperCase() + def.kind.slice(1);
  let mouthSmirkRig = null;
  if (typeof warrior.updateFace === 'function' && (def.kind === 'pear' || def.kind === 'plum')) {
    const mc = warrior.model.getObjectByName(`${cap}MouthCavity`);
    const mp = wrapInWorldPivot(mc);
    if (mp) {
      for (let i = 0; i < 8; i++) {
        for (const row of ['Top', 'Bot']) {
          const t = warrior.model.getObjectByName(`${cap}Tooth_${row}_${i}`);
          if (t) mp.pivot.attach(t);
        }
      }
      mouthSmirkRig = mp;
    }
  }

  scene.add(warrior.root);
  key.target.position.set(0, 0.85, 0);

  const frame = measurePortraitBounds(warrior, def.kind, helmMaxY);
  const camera = new THREE.PerspectiveCamera(FOV, ASPECT, 0.05, 50);

  return { def, scene, camera, warrior, faceRig, mouthSmirkRig, frame };
}

window.DURATION = DURATION;

window.renderAt = (t) => {
  const time = Number(t) || 0;
  // Pure dark screen segment: 1.80 <= t < 2.80 (1.00 full second of #000000)
  if (time >= 1.80) {
    blackEl.style.opacity = '1';
    renderer.setRenderTarget(null);
    renderer.setClearColor(0x000000, 1);
    renderer.clear(true, true, true);
    return -1;
  }

  blackEl.style.opacity = '0';
  let idx = beats.findIndex((b) => time >= b.def.start && time < b.def.end);
  if (idx < 0) idx = 0;

  const beat = beats[idx];
  const lt = Math.max(0, time - beat.def.start);
  const dur = beat.def.end - beat.def.start;

  beat.warrior.animate('Idle', lt);
  const camState = beat.def.update(beat.warrior, beat.faceRig, beat.frame, lt, dur, beat.mouthSmirkRig);

  const cam = beat.camera;
  cam.aspect = ASPECT;
  cam.position.set(...camState.camPos);
  const roll = camState.roll || 0;
  cam.up.set(Math.sin(roll), Math.cos(roll), 0);
  cam.lookAt(...camState.lookAt);
  cam.updateProjectionMatrix();

  renderPass.scene = beat.scene;
  renderPass.camera = cam;
  composer.render();
  return idx;
};

window.ready = preloadAssets(PRELOAD_KEYS.map(resolveAssetKey)).then(() => {
  beats = BEAT_DEFS.map(buildBeat);
  return true;
});

const qs = new URLSearchParams(location.search);
if (qs.has('t')) {
  window.ready.then(() => window.renderAt(parseFloat(qs.get('t'))));
} else if (!qs.has('render')) {
  let t0 = performance.now();
  const loop = () => {
    const t = ((performance.now() - t0) / 1000) % DURATION;
    window.renderAt(t);
    requestAnimationFrame(loop);
  };
  window.ready.then(loop);
}
