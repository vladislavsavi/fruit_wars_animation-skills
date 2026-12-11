import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';
import { glowTexture, rng } from './textures.js';

export const CLIP_STRIKE_APEX = {
  SwingHeavy: 0.80,
  Swing: 0.32,
  Shove: 0.32,
};

export function strikeTimeFor(clipName = 'SwingHeavy', clipStartWt = 0, speed = 1.0) {
  const apex = CLIP_STRIKE_APEX[clipName] ?? 0.80;
  return clipStartWt + apex / Math.max(1e-3, speed);
}

export const MODEL_MANIFEST = {
  // 4 Fruit Warriors
  apple: './assets/models/characters/apple_warrior.glb',
  lemon: './assets/models/characters/lemon_warrior.glb',
  pear: './assets/models/characters/pear_warrior.glb',
  plum: './assets/models/characters/plum_warrior.glb',
  donkey: './assets/models/characters/donkey.glb',

  // 12 Halved variants
  apple_halved_0: './assets/models/characters/halved/apple_halved_0.glb',
  apple_halved_1: './assets/models/characters/halved/apple_halved_1.glb',
  apple_halved_2: './assets/models/characters/halved/apple_halved_2.glb',
  lemon_halved_0: './assets/models/characters/halved/lemon_halved_0.glb',
  lemon_halved_1: './assets/models/characters/halved/lemon_halved_1.glb',
  lemon_halved_2: './assets/models/characters/halved/lemon_halved_2.glb',
  pear_halved_0: './assets/models/characters/halved/pear_halved_0.glb',
  pear_halved_1: './assets/models/characters/halved/pear_halved_1.glb',
  pear_halved_2: './assets/models/characters/halved/pear_halved_2.glb',
  plum_halved_0: './assets/models/characters/halved/plum_halved_0.glb',
  plum_halved_1: './assets/models/characters/halved/plum_halved_1.glb',
  plum_halved_2: './assets/models/characters/halved/plum_halved_2.glb',

  // 6 Weapons
  garden_axe: './assets/models/weapons/garden_axe.glb',
  garden_shears: './assets/models/weapons/garden_shears.glb',
  glass_bottle: './assets/models/weapons/glass_bottle.glb',
  hoe: './assets/models/weapons/hoe.glb',
  rake: './assets/models/weapons/rake.glb',
  stick: './assets/models/weapons/stick.glb',

  // 2 Legacy + 3 Garden Arenas
  garden_beds: './assets/models/arenas/garden_beds.glb',
  orchard_courtyard: './assets/models/arenas/orchard_courtyard.glb',
  berry_meadow: './assets/models/arenas/berry_meadow.glb',
  colosseum: './assets/models/arenas/colosseum.glb',
  open_field: './assets/models/arenas/open_field.glb',

  // 6 Garden Props
  wheelbarrow: './assets/models/props/wheelbarrow.glb',
  watering_can: './assets/models/props/watering_can.glb',
  garden_bucket: './assets/models/props/garden_bucket.glb',
  garden_hose: './assets/models/props/garden_hose.glb',
  clay_pot: './assets/models/props/clay_pot.glb',
  compost_crate: './assets/models/props/compost_crate.glb',
  scarecrow: './assets/models/props/scarecrow.glb',
  garden_well: './assets/models/props/garden_well.glb',
  beehive: './assets/models/props/beehive.glb',

  // 7 Gear (Helmets, Shields & Donkey Hat)
  helm_apple: './assets/models/gear/helm_apple.glb',
  helm_lemon: './assets/models/gear/helm_lemon.glb',
  helm_pear: './assets/models/gear/helm_pear.glb',
  helm_plum: './assets/models/gear/helm_plum.glb',
  shield_wood: './assets/models/gear/shield_wood.glb',
  shield_potlid: './assets/models/gear/shield_potlid.glb',
  hat_donkey: './assets/models/gear/hat_donkey.glb',

  // 4 Trees
  apple_tree: './assets/models/environment/apple_tree.glb',
  lemon_tree: './assets/models/environment/lemon_tree.glb',
  pear_tree: './assets/models/environment/pear_tree.glb',
  plum_tree: './assets/models/environment/plum_tree.glb',
};

const _loader = new GLTFLoader();
const _cache = new Map();
const _downRay = new THREE.Raycaster();
const _downDir = new THREE.Vector3(0, -1, 0);
const _downOrigin = new THREE.Vector3();
let _warriorCounter = 0;

function resolveUrl(keyOrPath) {
  return MODEL_MANIFEST[keyOrPath] || keyOrPath;
}

function isAssetLoaded(keyOrPath) {
  const url = resolveUrl(keyOrPath);
  const gltf = _cache.get(url);
  return Boolean(gltf && typeof gltf.then !== 'function');
}

export async function preloadAssets(keys = null) {
  const list = keys && keys.length ? [...new Set(keys)] : Object.keys(MODEL_MANIFEST);
  await Promise.all(list.map(k => {
    const url = resolveUrl(k);
    if (_cache.has(url)) return _cache.get(url);
    const p = _loader.loadAsync(url).then(gltf => {
      _cache.set(url, gltf);
      return gltf;
    });
    _cache.set(url, p);
    return p;
  }));
  for (const [url, val] of _cache.entries()) {
    if (val && typeof val.then === 'function') {
      _cache.set(url, await val);
    }
  }
}

function getGltf(keyOrPath) {
  const url = resolveUrl(keyOrPath);
  const gltf = _cache.get(url);
  if (!gltf || typeof gltf.then === 'function') {
    throw new Error(`3D asset not preloaded: ${keyOrPath} (${url}). Add it to REQUIRED_ASSETS or call preloadAssets().`);
  }
  return gltf;
}

// Raycast straight down onto a terrain/arena/map mesh to get exact floor surface height
export function surfaceY(target, x, z, fallback = 0) {
  if (!target) return fallback;
  target.updateMatrixWorld(true);
  _downOrigin.set(x, 50, z);
  _downRay.set(_downOrigin, _downDir);
  _downRay.near = 0;
  _downRay.far = 120;
  const hits = _downRay.intersectObject(target, true);
  for (const h of hits) {
    if (!h.object.visible || h.object.userData?.ignoreSurface) continue;
    const mat = Array.isArray(h.object.material) ? h.object.material[0] : h.object.material;
    if (mat && mat.transparent && mat.opacity === 0) continue;
    return h.point.y;
  }
  return fallback;
}

// Computes true visual bounding box, optionally skipping MouthCavity / helper proxies
function computeVisualBox(root, { excludeNames = [] } = {}) {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3();
  const tmp = new THREE.Box3();
  let has = false;
  root.traverse(c => {
    if (!c.isMesh || !c.visible || c.userData?.ignoreBounds) return;
    const low = c.name.toLowerCase();
    if (excludeNames.some(ex => low.includes(ex))) return;
    c.geometry.computeBoundingBox();
    if (!c.geometry.boundingBox) return;
    tmp.copy(c.geometry.boundingBox).applyMatrix4(c.matrixWorld);
    if (!has) { box.copy(tmp); has = true; }
    else box.union(tmp);
  });
  return has ? box : new THREE.Box3().setFromObject(root);
}

// Computes exact lowest foot sole Y on a posed character
function computeFootMinY(root) {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3();
  const tmp = new THREE.Box3();
  let has = false;
  root.traverse(c => {
    if (!c.isMesh || !c.visible) return;
    const low = c.name.toLowerCase();
    if (low.includes('foot') || low.includes('leg')) {
      if (c.isSkinnedMesh) {
        tmp.setFromObject(c);
      } else {
        c.geometry.computeBoundingBox();
        tmp.copy(c.geometry.boundingBox).applyMatrix4(c.matrixWorld);
      }
      if (!has) { box.copy(tmp); has = true; }
      else box.union(tmp);
    }
  });
  if (has) return box.min.y;
  return computeVisualBox(root, { excludeNames: ['mouthcavity'] }).min.y;
}

function buildClipMap(animations = []) {
  const clips = {};
  for (const clip of animations) {
    const shortName = clip.name.split('|').pop();
    if (!clips[shortName] || clip.tracks.length > clips[shortName].tracks.length) {
      clips[shortName] = clip;
    }
  }
  return clips;
}

export function cloneModel(keyOrPath, {
  targetHeight = null,
  targetWidth = null,
  targetMaxDim = null,
  ground = true,
  centerXZ = true,
  castShadow = true,
  receiveShadow = true,
} = {}) {
  const gltf = getGltf(keyOrPath);
  const root = new THREE.Group();
  const model = cloneSkeleton(gltf.scene);

  model.traverse(c => {
    if (c.isMesh) {
      c.castShadow = castShadow;
      c.receiveShadow = receiveShadow;
      if (Array.isArray(c.material)) c.material = c.material.map(m => m.clone());
      else if (c.material) c.material = c.material.clone();
    }
  });

  root.add(model);
  root.updateMatrixWorld(true);

  const box = computeVisualBox(model, { excludeNames: ['mouthcavity'] });
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());

  let scale = 1;
  if (targetHeight && size.y > 1e-5) scale = targetHeight / size.y;
  else if (targetWidth && Math.max(size.x, size.z) > 1e-5) scale = targetWidth / Math.max(size.x, size.z);
  else if (targetMaxDim && Math.max(size.x, size.y, size.z) > 1e-5) scale = targetMaxDim / Math.max(size.x, size.y, size.z);

  model.scale.multiplyScalar(scale);
  if (centerXZ) {
    model.position.x -= center.x * scale;
    model.position.z -= center.z * scale;
  }
  if (ground) {
    model.position.y -= box.min.y * scale;
  }

  root.updateMatrixWorld(true);
  const finalBox = computeVisualBox(model, { excludeNames: ['mouthcavity'] });
  const finalSize = finalBox.getSize(new THREE.Vector3());

  return { root, model, size: finalSize, box: finalBox, scale, offset: model.position.clone(), animations: gltf.animations || [] };
}

export function makeFruitWarrior(kind = 'apple', { height = 1.45, blinkSeed = null, isGeneral = false } = {}) {
  const gltf = getGltf(kind);
  const root = new THREE.Group();
  const body = new THREE.Group();
  const model = cloneSkeleton(gltf.scene);

  model.traverse(c => {
    if (c.isMesh) {
      c.castShadow = true;
      c.receiveShadow = true;
      if (Array.isArray(c.material)) c.material = c.material.map(m => m.clone());
      else if (c.material) c.material = c.material.clone();
      // Keep SkinnedMeshes visible even when bones move far from origin
      c.frustumCulled = false;
    }
  });

  body.add(model);
  root.add(body);

  const mixer = new THREE.AnimationMixer(model);
  const clips = buildClipMap(gltf.animations || []);
  const actions = {};
  for (const [k, clip] of Object.entries(clips)) {
    actions[k] = mixer.clipAction(clip);
  }

  // Evaluate rest pose (Idle t=0) BEFORE computing visual bounds & foot ground level
  if (actions.Idle) {
    actions.Idle.reset().setEffectiveWeight(1).play();
    actions.Idle.time = 0;
    mixer.update(0);
  }
  body.updateMatrixWorld(true);

  const rawBox = computeVisualBox(model, { excludeNames: ['mouthcavity'] });
  const rawSize = rawBox.getSize(new THREE.Vector3());
  const rawCenter = rawBox.getCenter(new THREE.Vector3());
  const scale = rawSize.y > 1e-5 ? height / rawSize.y : 1;

  model.scale.setScalar(scale);
  model.position.x -= rawCenter.x * scale;
  model.position.z -= rawCenter.z * scale;
  body.updateMatrixWorld(true);

  const footMinY = computeFootMinY(model);
  model.position.y -= footMinY;
  body.updateMatrixWorld(true);

  const finalBox = computeVisualBox(model, { excludeNames: ['mouthcavity'] });
  const size = finalBox.getSize(new THREE.Vector3());
  const baseModelPos = model.position.clone();

  const bodyBox = new THREE.Box3();
  model.traverse(c => {
    if (c.isMesh && c.name.toLowerCase().includes('body')) {
      bodyBox.expandByObject(c);
    }
  });
  const bodySize = bodyBox.isEmpty() ? size.clone() : bodyBox.getSize(new THREE.Vector3());
  const bodyRadius = Math.max(bodySize.x, bodySize.z) * 0.5;
  const fullRadius = Math.max(size.x, size.z) * 0.5;

  // Locate Body bone + body/eyebrow meshes for crown cross-section & face pivots
  const bodyBone = model.getObjectByName('Body');
  const crownFrame = bodyBone || body;
  let browTopY = -Infinity;
  let bodyTopY = -Infinity;
  const bodyMeshes = [];
  const tmpV = new THREE.Vector3();

  model.traverse(c => {
    if (!c.isMesh) return;
    const low = c.name.toLowerCase();
    if (low.includes('eyebrow') && c.geometry?.attributes?.position) {
      const posAttr = c.geometry.attributes.position;
      for (let i = 0; i < posAttr.count; i++) {
        tmpV.fromBufferAttribute(posAttr, i).applyMatrix4(c.matrixWorld);
        crownFrame.worldToLocal(tmpV);
        if (tmpV.y > browTopY) browTopY = tmpV.y;
      }
    } else if (low.includes('body') && !low.includes('mouth') && c.geometry?.attributes?.position) {
      bodyMeshes.push(c);
      const posAttr = c.geometry.attributes.position;
      for (let i = 0; i < posAttr.count; i++) {
        tmpV.fromBufferAttribute(posAttr, i).applyMatrix4(c.matrixWorld);
        crownFrame.worldToLocal(tmpV);
        if (tmpV.y > bodyTopY) bodyTopY = tmpV.y;
      }
    }
  });

  if (!Number.isFinite(browTopY)) browTopY = 0.30;
  if (!Number.isFinite(bodyTopY)) bodyTopY = browTopY + 0.35;
  const crownY = browTopY + Math.max(0.04, (bodyTopY - browTopY) * 0.26);
  let sliceHalfWidthX = 0;
  for (const bm of bodyMeshes) {
    const posAttr = bm.geometry.attributes.position;
    for (let i = 0; i < posAttr.count; i++) {
      tmpV.fromBufferAttribute(posAttr, i).applyMatrix4(bm.matrixWorld);
      crownFrame.worldToLocal(tmpV);
      if (Math.abs(tmpV.y - crownY) <= 0.07) {
        const ax = Math.abs(tmpV.x);
        if (ax > sliceHalfWidthX) sliceHalfWidthX = ax;
      }
    }
  }
  if (sliceHalfWidthX <= 1e-4) sliceHalfWidthX = 0.46;

  const crownSocket = new THREE.Group();
  crownSocket.name = 'CrownSocket';
  crownSocket.position.set(0, crownY, 0);
  crownFrame.add(crownSocket);

  // Fallback anchor + real bone lookup + authored weapon & shield sockets (raw Hand bone space)
  const handR = model.getObjectByName('Hand_R');
  const handL = model.getObjectByName('Hand_L');
  const socketR = new THREE.Group();
  socketR.name = 'WeaponSocket_R';
  socketR.position.set(-0.034, 0.095, 0.010);
  socketR.rotation.set(Math.PI / 2 + 0.34, 0, 0);
  if (handR) handR.add(socketR);

  const socketL = new THREE.Group();
  socketL.name = 'WeaponSocket_L';
  socketL.position.set(0.034, 0.095, 0.010);
  socketL.rotation.set(Math.PI / 2 + 0.34, 0, 0);
  if (handL) handL.add(socketL);

  const shieldSocket = new THREE.Group();
  shieldSocket.name = 'ShieldSocket_L';
  if (handL) {
    handL.updateMatrixWorld(true);
    const hw = new THREE.Vector3();
    const bw = new THREE.Vector3();
    handL.getWorldPosition(hw);
    crownFrame.getWorldPosition(bw);
    const outWorld = new THREE.Vector3(hw.x - bw.x, 0, (hw.z - bw.z) * 0.4);
    if (outWorld.lengthSq() < 1e-5) outWorld.set(1, 0, 0.2);
    outWorld.normalize();
    const upWorld = new THREE.Vector3(0, 1, 0);
    const rightWorld = new THREE.Vector3().crossVectors(upWorld, outWorld).normalize();
    const trueUp = new THREE.Vector3().crossVectors(outWorld, rightWorld).normalize();
    const basisMat = new THREE.Matrix4().makeBasis(rightWorld, trueUp, outWorld);
    const qWorld = new THREE.Quaternion().setFromRotationMatrix(basisMat);
    const qHand = new THREE.Quaternion();
    handL.getWorldQuaternion(qHand);
    shieldSocket.position.set(-0.08, 0.05, 0.06);
    shieldSocket.quaternion.copy(qHand.invert().multiply(qWorld));
    handL.add(shieldSocket);
  } else {
    shieldSocket.position.set(size.x * 0.48, size.y * 0.34, size.z * 0.14);
    shieldSocket.rotation.set(0, Math.PI / 2, 0);
    body.add(shieldSocket);
  }

  const weaponSlot = new THREE.Group();
  weaponSlot.position.set(-size.x * 0.45, size.y * 0.30, size.z * 0.16);
  body.add(weaponSlot);

  // Seat pupils & highlights flush onto the sclera cornea (strictly inside eyelid shell)
  function seatEyeSide(side, eye, pupil, highlight) {
    if (!eye || !eye.geometry) return;
    eye.geometry.computeBoundingBox();
    const ebb = eye.geometry.boundingBox;
    if (!ebb) return;
    const ec = ebb.getCenter(new THREE.Vector3()).multiply(eye.scale).add(eye.position);
    const Rx = Math.max(1e-4, (ebb.max.x - ebb.min.x) * 0.5 * eye.scale.x);
    const Ry = Math.max(1e-4, (ebb.max.y - ebb.min.y) * 0.5 * eye.scale.y);
    const Rz = Math.max(1e-4, (ebb.max.z - ebb.min.z) * 0.5 * eye.scale.z);

    let dx = side === 'L' ? -0.025 : 0.025;
    let dy = -0.0055;
    if (pupil) {
      pupil.scale.z = Math.min(pupil.scale.z, 0.16);
      dx = pupil.position.x - ec.x;
      dy = THREE.MathUtils.clamp((pupil.position.y - ec.y) - 0.0055, -0.010, 0.002);
      const dz = Rz * Math.sqrt(Math.max(0.08, 1 - (dx / Rx) ** 2 - (dy / Ry) ** 2));
      const N = new THREE.Vector3(dx / (Rx * Rx), dy / (Ry * Ry), dz / (Rz * Rz)).normalize();
      pupil.position.set(ec.x + dx + N.x * 0.0016, ec.y + dy + N.y * 0.0016, ec.z + dz + N.z * 0.0016);
      pupil.rotation.set(-Math.asin(THREE.MathUtils.clamp(N.y, -0.99, 0.99)), Math.atan2(N.x, N.z), 0);
    }
    if (highlight && highlight.geometry) {
      highlight.geometry.computeBoundingBox();
      const hbb = highlight.geometry.boundingBox;
      if (hbb) {
        const hiLocalCenter = hbb.getCenter(new THREE.Vector3());
        const hiHalfZ = (hbb.max.z - hbb.min.z) * 0.5 * highlight.scale.z;
        const curHi = hiLocalCenter.clone().multiply(highlight.scale).add(highlight.position);
        const hDx = dx + (side === 'L' ? 0.005 : -0.005);
        const hDy = dy - 0.009;
        const hDz = Rz * Math.sqrt(Math.max(0.08, 1 - (hDx / Rx) ** 2 - (hDy / Ry) ** 2));
        const hN = new THREE.Vector3(hDx / (Rx * Rx), hDy / (Ry * Ry), hDz / (Rz * Rz)).normalize();
        const targetHi = new THREE.Vector3(ec.x + hDx, ec.y + hDy, ec.z + hDz)
          .addScaledVector(hN, Math.max(0.0022, 0.0052 - hiHalfZ));
        highlight.position.add(targetHi.sub(curHi));
      }
    }
  }

  // Build centered face-rig pivots AFTER model scale & grounding are applied
  function wrapFacePivot(mesh, customWorldAnchor = null) {
    if (!mesh || !mesh.parent || !mesh.geometry) return null;
    const parent = mesh.parent;
    mesh.updateMatrixWorld(true);
    mesh.geometry.computeBoundingBox();
    const bb = mesh.geometry.boundingBox;
    if (!bb) return null;
    const worldCenter = customWorldAnchor
      ? customWorldAnchor.clone()
      : bb.getCenter(new THREE.Vector3()).applyMatrix4(mesh.matrixWorld);
    const parentLocal = parent.worldToLocal(worldCenter);
    const sizeVec = bb.getSize(new THREE.Vector3());
    const pivot = new THREE.Group();
    pivot.name = `${mesh.name}_Pivot`;
    pivot.position.copy(parentLocal);
    parent.add(pivot);
    pivot.attach(mesh);
    return {
      mesh,
      pivot,
      basePos: pivot.position.clone(),
      size: sizeVec,
    };
  }

  function wrapEyeGaze(pupil, highlight, eyeWorldAnchor, side) {
    const primary = pupil || highlight;
    if (!primary || !primary.parent || !eyeWorldAnchor) return null;
    const parent = primary.parent;
    parent.updateMatrixWorld(true);
    const pivot = new THREE.Group();
    pivot.name = `EyeGaze_${side}_Pivot`;
    pivot.position.copy(parent.worldToLocal(eyeWorldAnchor.clone()));
    parent.add(pivot);
    if (pupil) pivot.attach(pupil);
    if (highlight) pivot.attach(highlight);
    return { pivot };
  }

  function getEyeWorldCenter(eye) {
    if (!eye || !eye.geometry) return null;
    eye.updateMatrixWorld(true);
    eye.geometry.computeBoundingBox();
    return eye.geometry.boundingBox
      ? eye.geometry.boundingBox.getCenter(new THREE.Vector3()).applyMatrix4(eye.matrixWorld)
      : null;
  }

  const rawFaceNodes = {};
  model.traverse(c => {
    const low = c.name.toLowerCase();
    if (/eye_l$/.test(low)) rawFaceNodes.eyeL = c;
    else if (/eye_r$/.test(low)) rawFaceNodes.eyeR = c;
    else if (/eyebrow_l$/.test(low)) rawFaceNodes.eyebrowL = c;
    else if (/eyebrow_r$/.test(low)) rawFaceNodes.eyebrowR = c;
    else if (/eyelidupper_l$/.test(low)) rawFaceNodes.eyelidUpperL = c;
    else if (/eyelidupper_r$/.test(low)) rawFaceNodes.eyelidUpperR = c;
    else if (/eyelidlower_l$/.test(low)) rawFaceNodes.eyelidLowerL = c;
    else if (/eyelidlower_r$/.test(low)) rawFaceNodes.eyelidLowerR = c;
    else if (/pupil_l$/.test(low)) rawFaceNodes.pupilL = c;
    else if (/pupil_r$/.test(low)) rawFaceNodes.pupilR = c;
    else if (/eyehighlight_l$/.test(low)) rawFaceNodes.highlightL = c;
    else if (/eyehighlight_r$/.test(low)) rawFaceNodes.highlightR = c;
  });

  seatEyeSide('L', rawFaceNodes.eyeL, rawFaceNodes.pupilL, rawFaceNodes.highlightL);
  seatEyeSide('R', rawFaceNodes.eyeR, rawFaceNodes.pupilR, rawFaceNodes.highlightR);
  body.updateMatrixWorld(true);

  const eyeWorldL = getEyeWorldCenter(rawFaceNodes.eyeL);
  const eyeWorldR = getEyeWorldCenter(rawFaceNodes.eyeR);

  const facePivots = {
    eyebrowL: wrapFacePivot(rawFaceNodes.eyebrowL),
    eyebrowR: wrapFacePivot(rawFaceNodes.eyebrowR),
    eyelidUpperL: wrapFacePivot(rawFaceNodes.eyelidUpperL, eyeWorldL),
    eyelidUpperR: wrapFacePivot(rawFaceNodes.eyelidUpperR, eyeWorldR),
    eyelidLowerL: wrapFacePivot(rawFaceNodes.eyelidLowerL, eyeWorldL),
    eyelidLowerR: wrapFacePivot(rawFaceNodes.eyelidLowerR, eyeWorldR),
    gazeL: wrapEyeGaze(rawFaceNodes.pupilL, rawFaceNodes.highlightL, eyeWorldL, 'L'),
    gazeR: wrapEyeGaze(rawFaceNodes.pupilR, rawFaceNodes.highlightR, eyeWorldR, 'R'),
  };

  const defaultBlinkSeed = blinkSeed ?? (++_warriorCounter * 1.37);
  root.userData.isWarrior = true;
  root.userData.warriorKind = kind;
  root.userData.warriorHeight = height;
  root.userData.bodyRadius = bodyRadius;
  root.userData.fullRadius = fullRadius;
  root.userData.collisionRadius = bodyRadius;
  root.userData.blinkSeed = defaultBlinkSeed;
  root.userData.hasFaceRig = Boolean(
    facePivots.eyebrowL || facePivots.eyebrowR || facePivots.eyelidUpperL || facePivots.eyelidUpperR
  );

  // Invisible hit proxy sphere centered on the fruit torso for rippleOverlay & raycasting
  const hitRadius = Math.max(0.28, Math.min(size.x, size.y) * 0.36);
  const hitMesh = new THREE.Mesh(
    new THREE.SphereGeometry(hitRadius, 32, 24),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
  );
  hitMesh.position.set(0, size.y * 0.48, 0);
  hitMesh.castShadow = false;
  hitMesh.receiveShadow = false;
  hitMesh.userData.ignoreSurface = true;
  hitMesh.userData.ignoreBounds = true;
  body.add(hitMesh);

  function updateFace(t, { mood = 'neutral', blinkSeed: seedArg = null, lookX = 0, lookY = 0, talk = 0 } = {}) {
    const seedVal = seedArg ?? root.userData.blinkSeed ?? defaultBlinkSeed;
    const blink = Math.pow(Math.max(0, Math.sin(t * 1.18 + seedVal * 2.37)), 28);
    const talkAmt = THREE.MathUtils.clamp(talk, 0, 1);

    let angleL = 0.02 + Math.sin(t * 1.4 + seedVal) * 0.025;
    let angleR = angleL;
    let liftL = Math.sin(t * 1.4 + seedVal) * 0.003 + talkAmt * 0.012;
    let liftR = liftL;
    let upperRotL = -0.035 - talkAmt * 0.045;
    let upperRotR = -0.035 - talkAmt * 0.045;
    let lowerRotL = 0.0;
    let lowerRotR = 0.0;
    let lidSlant = 0.0;
    let blinkScale = 1.0;

    if (mood === 'fierce' || mood === 'charge') {
      angleL = angleR = 0.24 + Math.sin(t * 3.1 + seedVal) * 0.03;
      liftL = liftR = -0.016 + talkAmt * 0.012;
      upperRotL = upperRotR = 0.035 - talkAmt * 0.045;
      lowerRotL = lowerRotR = -0.028;
      lidSlant = 0.04;
    } else if (mood === 'shock' || mood === 'hit') {
      angleL = angleR = -0.52 - Math.sin(t * 6.0 + seedVal) * 0.04;
      liftL = liftR = 0.042 + talkAmt * 0.012;
      upperRotL = upperRotR = -0.22 - talkAmt * 0.045;
      lowerRotL = lowerRotR = 0.05;
      blinkScale = 0.25;
    } else if (mood === 'rally' || mood === 'proud') {
      angleL = angleR = -0.14 + Math.sin(t * 2.6 + seedVal) * 0.04;
      liftL = liftR = 0.014 + Math.sin(t * 2.6 + seedVal) * 0.005 + talkAmt * 0.012;
      upperRotL = upperRotR = -0.075 - talkAmt * 0.045;
      lowerRotL = lowerRotR = 0.0;
    } else if (mood === 'smirk') {
      angleL = -0.34;
      angleR = 0.18;
      liftL = 0.024 + talkAmt * 0.012;
      liftR = -0.008 + talkAmt * 0.012;
      upperRotL = 0.02 - talkAmt * 0.045;
      upperRotR = 0.055 - talkAmt * 0.045;
      lowerRotL = lowerRotR = -0.025;
    }

    const effBlink = blink * blinkScale;
    const applyBrow = (brow, angle, lift) => {
      if (!brow) return;
      const signToCenter = Math.sign(brow.basePos.x) || 1;
      brow.pivot.rotation.set(0, 0, signToCenter * angle);
      brow.pivot.position.y = brow.basePos.y + lift;
    };
    applyBrow(facePivots.eyebrowL, angleL, liftL);
    applyBrow(facePivots.eyebrowR, angleR, liftR);

    if (facePivots.eyelidUpperL) {
      facePivots.eyelidUpperL.pivot.rotation.set(Math.min(0.26, upperRotL + 0.24 * effBlink), 0, lidSlant);
    }
    if (facePivots.eyelidUpperR) {
      facePivots.eyelidUpperR.pivot.rotation.set(Math.min(0.26, upperRotR + 0.24 * effBlink), 0, -lidSlant);
    }
    if (facePivots.eyelidLowerL) {
      facePivots.eyelidLowerL.pivot.rotation.set(Math.max(-0.14, lowerRotL - 0.09 * effBlink), 0, 0);
    }
    if (facePivots.eyelidLowerR) {
      facePivots.eyelidLowerR.pivot.rotation.set(Math.max(-0.14, lowerRotR - 0.09 * effBlink), 0, 0);
    }

    const gazeYaw = THREE.MathUtils.clamp(lookX, -1, 1) * 0.14;
    const gazePitch = -THREE.MathUtils.clamp(lookY, -1, 1) * 0.09;
    for (const g of [facePivots.gazeL, facePivots.gazeR]) {
      if (g) g.pivot.rotation.set(gazePitch, gazeYaw, 0);
    }
  }

  function animate(clipName = 'Idle', time = 0, { speed = 1, loop = true, blendFrom = null, blend = 0 } = {}) {
    const clip = clips[clipName] || clips.Idle;
    if (!clip) return;
    mixer.stopAllAction();

    const sampleTime = (c, t) => {
      const dur = Math.max(1e-3, c.duration);
      return loop ? (((t * speed) % dur) + dur) % dur : Math.min(Math.max(0, t * speed), Math.max(0, dur - 1e-3));
    };

    if (blendFrom && blend > 0 && blend < 1 && clips[blendFrom]) {
      const fromClip = clips[blendFrom];
      const a0 = actions[blendFrom];
      const a1 = actions[clipName] || actions.Idle;
      a0.reset().setEffectiveTimeScale(1).setEffectiveWeight(1 - blend).play();
      a0.time = sampleTime(fromClip, time);
      a1.reset().setEffectiveTimeScale(1).setEffectiveWeight(blend).play();
      a1.time = sampleTime(clip, time);
    } else {
      const act = actions[clipName] || actions.Idle;
      act.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).play();
      act.time = sampleTime(clip, time);
    }
    mixer.update(0);
    // Keep posed feet strictly >= y = 0.000 so crouches/lunges/hops never sink soles into the floor
    model.position.y = baseModelPos.y;
    body.updateMatrixWorld(true);
    const curFootMinY = computeFootMinY(model);
    if (curFootMinY < 0) {
      model.position.y = baseModelPos.y - curFootMinY;
      body.updateMatrixWorld(true);
    }

    let autoMood = 'march';
    if (/^(Swing|SwingHeavy|Shove)/i.test(clipName)) autoMood = 'fierce';
    else if (/^(Hit|Flail|Knockdown|Death)/i.test(clipName)) autoMood = 'shock';
    else if (/^(Jump|Hop)/i.test(clipName)) autoMood = 'rally';
    updateFace(time, { mood: autoMood, blinkSeed: root.userData.blinkSeed });
  }

  function setPose({ y = 0, rotY = 0, leanX = 0, leanZ = 0, squash = 1, breath = 0 } = {}) {
    const sy = Math.max(0.45, squash + breath);
    const sxz = 1 / Math.sqrt(sy);
    body.position.set(0, y, 0);
    body.rotation.set(leanX, rotY, leanZ);
    body.scale.set(sxz, sy, sxz);
  }

  function attachWeapon(weaponObj, posOrOpts = {}, rotArg = null) {
    let hand = 'R', pos = [0, 0, 0], rot = [0, 0, 0];
    if (Array.isArray(posOrOpts)) {
      pos = posOrOpts;
      if (Array.isArray(rotArg)) rot = rotArg;
    } else if (posOrOpts && typeof posOrOpts === 'object') {
      hand = posOrOpts.hand || 'R';
      if (posOrOpts.pos) pos = posOrOpts.pos;
      if (posOrOpts.rot) rot = posOrOpts.rot;
    }
    const bone = hand === 'L' ? handL : handR;
    const sock = hand === 'L' ? socketL : socketR;
    if (bone) {
      const s = weaponObj.userData?.isAuthoredScale ? 1 : (1 / scale);
      weaponObj.scale.setScalar(s);
      weaponObj.position.set(pos[0], pos[1], pos[2]);
      weaponObj.rotation.set(...rot);
      sock.add(weaponObj);
    } else {
      weaponObj.position.set(...pos);
      weaponObj.rotation.set(...rot);
      weaponSlot.add(weaponObj);
    }
    weaponObj.userData.attachedHand = hand;
    return weaponObj;
  }

  function removeCrown() {
    for (const ch of [...crownSocket.children]) {
      if (ch.userData?.isHeadwear || ch.userData?.isGear) crownSocket.remove(ch);
    }
    root.userData.hasHeadwear = false;
    root.userData.isGeneral = false;
  }

  function attachCrown(gearOrKey, { scale: gearScale = 1.0, pos = [0, 0, 0], rot = [0, 0, 0] } = {}) {
    let g = gearOrKey;
    if (typeof gearOrKey === 'string') {
      if (!isAssetLoaded(gearOrKey)) return null;
      g = makeGear(gearOrKey);
    }
    if (!g) return null;
    removeCrown();
    g.updateMatrixWorld(true);
    const gBox = new THREE.Box3().setFromObject(g);
    const helmWidthX = Math.max(1e-4, gBox.max.x - gBox.min.x);
    const s = ((sliceHalfWidthX * 2 * 1.06) / helmWidthX) * gearScale;
    g.scale.setScalar(s);
    g.position.set(pos[0], pos[1], pos[2]);
    g.rotation.set(rot[0], rot[1], rot[2]);
    crownSocket.add(g);
    g.traverse(m => {
      if (m.isMesh) {
        m.userData.ignoreBounds = true;
        m.userData.ignoreSurface = true;
      }
    });
    g.userData.isGear = true;
    g.userData.isHeadwear = true;
    g.userData.isWeapon = false;
    root.userData.hasHeadwear = true;
    root.userData.isGeneral = true;
    return g;
  }

  root.userData.crownSocket = crownSocket;
  root.userData.removeCrown = removeCrown;
  root.userData.hasHeadwear = false;
  root.userData.isGeneral = Boolean(isGeneral);

  let _warnedGeneralLimb = false;
  const isProtectedGeneral = () => Boolean(
    root.userData.isGeneral || root.userData.isSquadGeneral || root.userData.hasHeadwear
  );

  function attachShield(gearOrKey, { scale: gearScale = 1.0, pos = [0, 0, 0], rot = [0, 0, 0] } = {}) {
    let g = gearOrKey;
    if (typeof gearOrKey === 'string') {
      if (!isAssetLoaded(gearOrKey)) return null;
      g = makeGear(gearOrKey);
    }
    if (!g) return null;
    const s = handL ? (g.userData?.isAuthoredScale ? gearScale : (gearScale / scale)) : gearScale;
    g.scale.setScalar(s);
    g.position.set(pos[0], pos[1], pos[2]);
    g.rotation.set(rot[0], rot[1], rot[2]);
    shieldSocket.add(g);
    g.traverse(m => {
      if (m.isMesh) {
        m.userData.ignoreBounds = true;
        m.userData.ignoreSurface = true;
      }
    });
    g.userData.isGear = true;
    g.userData.isShield = true;
    g.userData.isWeapon = false;
    return g;
  }

  function placeOn(terrain, x, z, rotY = null, extraY = 0) {
    const y = terrain ? surfaceY(terrain, x, z, 0) : 0;
    root.position.set(x, y + extraY, z);
    if (rotY !== null) root.rotation.y = rotY;
    return root;
  }

  function getHitMesh() {
    return hitMesh;
  }

  // Index body and limb mesh groups for physical hit detection & limb severing
  const partMeshes = { Body: [], Arm_L: [], Arm_R: [], Leg_L: [], Leg_R: [] };
  model.traverse(c => {
    if (!c.isMesh) return;
    const low = c.name.toLowerCase();
    if (low.includes('mouth')) return;
    if (low.includes('body')) partMeshes.Body.push(c);
    else if (/(arm_l|palm_l|thumb_l|finger_l)/i.test(low)) partMeshes.Arm_L.push(c);
    else if (/(arm_r|palm_r|thumb_r|finger_r)/i.test(low)) partMeshes.Arm_R.push(c);
    else if (/(leg_l|foot_l)/i.test(low)) partMeshes.Leg_L.push(c);
    else if (/(leg_r|foot_r)/i.test(low)) partMeshes.Leg_R.push(c);
  });

  function getAttachedWeapons() {
    const out = [];
    for (const sock of [socketR, socketL, weaponSlot]) {
      if (!sock) continue;
      for (const ch of sock.children) {
        if (ch?.userData?.isWeapon !== false) out.push(ch);
      }
    }
    return out;
  }

  function updateHierarchyWorld(obj) {
    let top = obj;
    while (top.parent) top = top.parent;
    top.updateMatrixWorld(true);
  }

  function getWeaponStrikePoints() {
    updateHierarchyWorld(root);
    const pts = [];
    const weapons = getAttachedWeapons();
    if (weapons.length > 0) {
      for (const w of weapons) {
        w.updateMatrixWorld(true);
        let lb = w.userData?.localStrikeBox;
        if (!lb) {
          // Fallback: compute local bounds once
          const inv = new THREE.Matrix4().copy(w.matrixWorld).invert();
          lb = new THREE.Box3();
          const tmpB = new THREE.Box3();
          w.traverse(m => {
            if (!m.isMesh || !m.geometry) return;
            m.geometry.computeBoundingBox();
            if (!m.geometry.boundingBox) return;
            tmpB.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld).applyMatrix4(inv);
            lb.union(tmpB);
          });
          w.userData.localStrikeBox = lb;
        }
        const min = lb.min, max = lb.max;
        const midX = (min.x + max.x) * 0.5;
        const midZ = (min.z + max.z) * 0.5;
        // Sample along the striking head / blade (top 60%..100% of weapon length + blade overhang)
        for (const frac of [0.60, 0.72, 0.84, 0.94, 1.0]) {
          pts.push(new THREE.Vector3(midX, min.y + (max.y - min.y) * frac, midZ).applyMatrix4(w.matrixWorld));
        }
        if (Math.abs(min.z) > 0.10 || Math.abs(max.x - min.x) > 0.16) {
          pts.push(new THREE.Vector3(min.x * 0.75, max.y * 0.88, min.z * 0.78).applyMatrix4(w.matrixWorld));
          pts.push(new THREE.Vector3(max.x * 0.75, max.y * 0.88, min.z * 0.78).applyMatrix4(w.matrixWorld));
        }
      }
      return pts;
    }
    // Unarmed punch/kick strike fallback
    if (handR) pts.push(handR.getWorldPosition(new THREE.Vector3()));
    if (handL) pts.push(handL.getWorldPosition(new THREE.Vector3()));
    return pts;
  }

  function getPartWorldBox(partName = 'Body') {
    updateHierarchyWorld(root);
    const list = partMeshes[partName] || partMeshes.Body;
    const box = new THREE.Box3();
    const tmp = new THREE.Box3();
    let has = false;
    for (const m of list) {
      if (!m || !m.geometry) continue;
      m.geometry.computeBoundingBox();
      if (!m.geometry.boundingBox) continue;
      tmp.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld);
      if (!has) { box.copy(tmp); has = true; }
      else box.union(tmp);
    }
    if (!has) {
      const c = new THREE.Vector3();
      hitMesh.getWorldPosition(c);
      box.setFromCenterAndSize(c, new THREE.Vector3(bodyRadius * 1.6, size.y * 0.7, bodyRadius * 1.6));
    }
    const center = box.getCenter(new THREE.Vector3());
    const sz = box.getSize(new THREE.Vector3());
    return { box, center, radius: sz.length() * 0.5 };
  }

  const severedLimbs = new Map();
  function setOriginalLimbVisible(partKey, vis) {
    const meshes = partMeshes[partKey] || [];
    for (const m of meshes) m.visible = vis;
    if (partKey === 'Arm_L') {
      if (socketL) socketL.visible = vis;
      if (shieldSocket) shieldSocket.visible = vis;
    } else if (partKey === 'Arm_R') {
      if (socketR) socketR.visible = vis;
    }
  }

  function updateLimbSever(partKey = 'Arm_L', dt = -1, {
    dir = null,
    speed = 1.65,
    upSpeed = 1.55,
    gravity = 7.8,
    spin = 4.2,
    floorY = 0,
  } = {}) {
    if (isProtectedGeneral()) {
      if (dt >= 0 && !_warnedGeneralLimb) {
        _warnedGeneralLimb = true;
        console.warn(`[FruitWars] Blocked limb severing on "${kind}" general: generals must never have limbs severed.`);
      }
      setOriginalLimbVisible(partKey, true);
      const existing = severedLimbs.get(partKey);
      if (existing) existing.group.visible = false;
      return null;
    }
    if (!partMeshes[partKey] || partMeshes[partKey].length === 0) return null;
    if (dt < 0) {
      setOriginalLimbVisible(partKey, true);
      const existing = severedLimbs.get(partKey);
      if (existing) existing.group.visible = false;
      return null;
    }

    let state = severedLimbs.get(partKey);
    if (!state) {
      setOriginalLimbVisible(partKey, true);
      updateHierarchyWorld(root);
      const invRoot = new THREE.Matrix4().copy(root.matrixWorld).invert();
      const pivotWorld = getPartWorldBox(partKey).center;
      const pivotLocal = pivotWorld.clone().applyMatrix4(invRoot);

      const group = new THREE.Group();
      group.position.copy(pivotLocal);
      const cloneSubtree = (srcObj) => {
        const clone = srcObj.clone(true);
        srcObj.updateMatrixWorld(true);
        const relMat = new THREE.Matrix4().multiplyMatrices(invRoot, srcObj.matrixWorld);
        const pos = new THREE.Vector3(), quat = new THREE.Quaternion(), scl = new THREE.Vector3();
        relMat.decompose(pos, quat, scl);
        clone.position.copy(pos.sub(pivotLocal));
        clone.quaternion.copy(quat);
        clone.scale.copy(scl);
        clone.visible = true;
        group.add(clone);
      };

      for (const m of partMeshes[partKey]) cloneSubtree(m);
      if (partKey === 'Arm_L') {
        for (const sock of [socketL, shieldSocket]) {
          if (sock) for (const ch of sock.children) cloneSubtree(ch);
        }
      } else if (partKey === 'Arm_R' && socketR) {
        for (const ch of socketR.children) cloneSubtree(ch);
      }

      root.add(group);
      const sideSign = partKey.endsWith('_L') ? -1 : 1;
      const defaultDir = new THREE.Vector3(sideSign * 0.75, 0.55, 0.45).normalize();
      state = { group, pivotLocal, defaultDir };
      severedLimbs.set(partKey, state);
    }

    setOriginalLimbVisible(partKey, false);
    state.group.visible = true;
    const flyDir = (dir ? (Array.isArray(dir) ? new THREE.Vector3(...dir) : dir.clone()) : state.defaultDir.clone()).normalize();
    const tSec = Math.max(0, dt);
    const x = state.pivotLocal.x + flyDir.x * speed * tSec;
    const z = state.pivotLocal.z + flyDir.z * speed * tSec;
    const yRaw = state.pivotLocal.y + (upSpeed + flyDir.y * 0.8) * tSec - 0.5 * gravity * tSec * tSec;
    const yFloor = floorY + 0.08;
    const y = yRaw < yFloor ? yFloor + Math.abs(yRaw - yFloor) * 0.22 * Math.exp(-tSec * 2.5) : yRaw;
    state.group.position.set(x, y, z);
    const sgn = partKey.endsWith('_L') ? -1 : 1;
    state.group.rotation.set(tSec * spin * 0.9, tSec * spin * 0.6 * sgn, tSec * spin * 1.15 * sgn);
    return state.group;
  }

  function updateLimbSeverOnHit(wt, attacker, stepFn, opts = {}) {
    if (isProtectedGeneral()) {
      if (!_warnedGeneralLimb) {
        _warnedGeneralLimb = true;
        console.warn(`[FruitWars] Blocked limb severing on "${kind}" general: generals must never have limbs severed.`);
      }
      return { hit: false, blockedByGeneralImmunity: true, tHit: Infinity, hitPoint: null, part: null, dir: new THREE.Vector3(1, 0, 0) };
    }
    const parts = opts.part && opts.part !== 'auto'
      ? [opts.part]
      : ['Arm_L', 'Arm_R', 'Leg_L', 'Leg_R'];
    const res = findWeaponHit(attacker, api, stepFn, { ...opts, parts, currentWt: wt });
    const severedPart = res.hit ? (res.part || parts[0]) : parts[0];
    if (res.hit && wt >= res.tHit && !severedLimbs.has(severedPart)) {
      // Pose exact moment of impact once so the severed limb originates seamlessly at hit position
      stepFn(res.tHit);
      updateLimbSever(severedPart, 0, { ...opts, dir: opts.dir || res.dir });
      stepFn(wt);
    }
    updateLimbSever(severedPart, res.hit ? wt - res.tHit : -1, { ...opts, dir: opts.dir || res.dir });
    return res;
  }

  const api = {
    root, body, model, size, scale, baseModelPos,
    bodyRadius, fullRadius,
    clips: Object.keys(clips), mixer,
    handR, handL, socketR, socketL, crownSocket, shieldSocket, weaponSlot, hitMesh, facePivots,
    animate, setPose, updateFace, attachWeapon, attachCrown, removeCrown, attachShield, placeOn, getHitMesh,
    getAttachedWeapons, getWeaponStrikePoints, getPartWorldBox, updateLimbSever, updateLimbSeverOnHit,
  };
  return api;
}

export function makeHalvedFruit(kind = 'apple', variant = 1, { height = 1.45 } = {}) {
  // Match exact scale and ground offset of the intact warrior so slice swaps seamlessly
  const refWarrior = makeFruitWarrior(kind, { height });
  const scale = refWarrior.scale;
  const baseOffset = refWarrior.baseModelPos;

  const key = `${kind}_halved_${variant}`;
  const gltf = getGltf(key);
  const root = new THREE.Group();
  const model = cloneSkeleton(gltf.scene);
  model.scale.setScalar(scale);
  model.position.copy(baseOffset);
  root.add(model);
  root.updateMatrixWorld(true);

  // Collect the 2 top-level half groups (HalfA, HalfB) rather than flattening child material meshes
  const halfNodes = [];
  for (const child of model.children) {
    if (child.name.toLowerCase().includes('half') || child.children.length > 0 || child.isMesh) {
      halfNodes.push(child);
    }
  }
  const topHalves = halfNodes.length >= 2 ? halfNodes.slice(0, 2) : model.children;

  // Hide oversized dark MouthCavity & clamp eye pupil/highlight depth strictly inside sclera+eyelid shell
  for (const h of topHalves) {
    const skinBox = new THREE.Box3();
    const tmp = new THREE.Box3();
    let hasSkin = false;
    const mouthMeshes = [];
    const eyeWhiteMeshes = [];
    const eyeOverlayMeshes = [];
    h.traverse(c => {
      if (!c.isMesh) return;
      c.castShadow = true;
      c.receiveShadow = true;
      if (Array.isArray(c.material)) c.material = c.material.map(m => m.clone());
      else if (c.material) c.material = c.material.clone();
      const matName = (Array.isArray(c.material) ? c.material[0]?.name : c.material?.name) || '';
      if (matName.toLowerCase().includes('mouthcavity') || c.name.toLowerCase().includes('mouthcavity')) {
        mouthMeshes.push(c);
      } else {
        if (/eyewhite/i.test(matName)) eyeWhiteMeshes.push(c);
        else if (/eyepupil/i.test(matName)) eyeOverlayMeshes.push({ mesh: c, maxNorm: 1.045 });
        else if (/eyehighlight/i.test(matName)) eyeOverlayMeshes.push({ mesh: c, maxNorm: 1.058 });
        tmp.setFromObject(c);
        if (!hasSkin) { skinBox.copy(tmp); hasSkin = true; }
        else skinBox.union(tmp);
      }
    });
    if (eyeWhiteMeshes.length > 0 && eyeOverlayMeshes.length > 0) {
      // Cluster sclera vertices by side (x >= 0 vs x < 0) so multi-eye halves project each eye around its own center
      const clusters = [];
      for (const ew of eyeWhiteMeshes) {
        const p = ew.geometry?.attributes?.position;
        if (!p) continue;
        const split = { pos: new THREE.Box3(), neg: new THREE.Box3() };
        const v = new THREE.Vector3();
        for (let i = 0; i < p.count; i++) {
          v.fromBufferAttribute(p, i);
          (v.x >= 0 ? split.pos : split.neg).expandByPoint(v);
        }
        for (const box of [split.pos, split.neg]) {
          if (box.isEmpty()) continue;
          const sz = box.getSize(new THREE.Vector3());
          clusters.push({
            ec: box.getCenter(new THREE.Vector3()),
            Rx: Math.max(0.04, sz.x * 0.5),
            Ry: Math.max(0.04, sz.y * 0.5),
            Rz: Math.max(0.04, sz.z * 0.5),
          });
        }
      }
      if (clusters.length > 0) {
        for (const { mesh, maxNorm } of eyeOverlayMeshes) {
          if (!mesh.geometry?.attributes?.position) continue;
          mesh.geometry = mesh.geometry.clone();
          const p = mesh.geometry.attributes.position;
          for (let i = 0; i < p.count; i++) {
            const vx = p.getX(i), vy = p.getY(i), vz = p.getZ(i);
            let best = clusters[0], bestD = Infinity;
            for (const cl of clusters) {
              const d2 = (vx - cl.ec.x) ** 2 + (vy - cl.ec.y) ** 2 + (vz - cl.ec.z) ** 2;
              if (d2 < bestD) { bestD = d2; best = cl; }
            }
            const dx = vx - best.ec.x, dy = vy - best.ec.y, dz = vz - best.ec.z;
            const norm = Math.sqrt((dx / best.Rx) ** 2 + (dy / best.Ry) ** 2 + (dz / best.Rz) ** 2);
            if (norm > maxNorm) {
              const s = maxNorm / norm;
              p.setXYZ(i, best.ec.x + dx * s, best.ec.y + dy * s, best.ec.z + dz * s);
            }
          }
          p.needsUpdate = true;
          mesh.geometry.computeVertexNormals();
          mesh.geometry.computeBoundingBox();
        }
      }
    }
    if (hasSkin) {
      for (const mm of mouthMeshes) {
        const mb = new THREE.Box3().setFromObject(mm);
        const ms = mb.getSize(new THREE.Vector3());
        const ss = skinBox.getSize(new THREE.Vector3());
        if (ms.x > ss.x * 0.9 || mb.max.x > skinBox.max.x + 0.03 || mb.min.x < skinBox.min.x - 0.03) {
          mm.visible = false;
        }
      }
    }
  }

  // Wrap each intact half in a pivot centered on its 3D center of mass
  const pivots = [];
  const baseHalfBoxes = [];
  for (let i = 0; i < topHalves.length; i++) {
    const h = topHalves[i];
    const b = new THREE.Box3().setFromObject(h);
    const center = b.getCenter(new THREE.Vector3());
    const hSize = b.getSize(new THREE.Vector3());
    baseHalfBoxes.push({ center, size: hSize, radius: Math.max(0.18, Math.min(hSize.x, hSize.y) * 0.42) });

    // Convert world center into root local space
    const localCenter = root.worldToLocal(center.clone());
    const pivot = new THREE.Group();
    pivot.position.copy(localCenter);
    root.add(pivot);

    // Move half cleanly into pivot preserving world transform
    pivot.attach(h);
    pivots.push({ pivot, basePos: pivot.position.clone(), size: hSize, radius: Math.max(0.18, Math.min(hSize.x, hSize.y) * 0.42) });
  }

  // Sort left-to-right so index 0 is HalfA (left/bottom) and index 1 is HalfB (right/top)
  pivots.sort((a, b) => a.basePos.x - b.basePos.x);

  const dirPresets = {
    0: [new THREE.Vector3(-0.95, 0.35, 0.12), new THREE.Vector3(0.95, 0.72, -0.1)],
    1: [new THREE.Vector3(-1.05, 0.50, 0.14), new THREE.Vector3(1.05, 0.55, -0.14)],
    2: [new THREE.Vector3(-0.35, 0.18, 0.12), new THREE.Vector3(0.45, 0.95, -0.18)],
  };
  const dirs = dirPresets[variant] || dirPresets[1];

  function setPhysics(dt, { speed = 1.25, upSpeed = 1.35, gravity = 7.2, spin = 2.4, floorY = 0, splitDirs = null } = {}) {
    const t = Math.max(0, dt);
    pivots.forEach((p, i) => {
      const sign = i === 0 ? -1 : 1;
      const customDir = splitDirs && splitDirs[i];
      const d = customDir
        ? (Array.isArray(customDir) ? new THREE.Vector3(customDir[0], customDir[1], customDir[2]) : customDir)
        : (dirs[i] || dirs[1]);
      const dx = d.x * speed * t;
      const dz = d.z * speed * t;
      let y = p.basePos.y + (upSpeed * d.y) * t - 0.5 * gravity * t * t;
      const minY = floorY + p.radius * 0.78;
      let rotFactor = t;
      if (y < minY) {
        // One damped bounce after hitting the stone floor
        const over = minY - y;
        const bounce = Math.max(0, over * 0.28 - 0.04) * Math.exp(-t * 2.2);
        y = minY + bounce;
        rotFactor = Math.min(t, 0.55 + (t - 0.55) * 0.18);
      }
      p.pivot.position.set(p.basePos.x + dx, y, p.basePos.z + dz);
      p.pivot.rotation.set(
        sign * spin * 0.35 * rotFactor,
        sign * spin * 0.25 * rotFactor,
        -sign * spin * rotFactor
      );
    });
  }

  function setSplit(dist = 0, angle = 0, dropY = 0) {
    pivots.forEach((p, i) => {
      const sign = i === 0 ? -1 : 1;
      p.pivot.position.set(
        p.basePos.x + sign * dist,
        Math.max(p.radius * 0.75, p.basePos.y - dropY),
        p.basePos.z + sign * dist * 0.15
      );
      p.pivot.rotation.set(sign * angle * 0.3, sign * angle * 0.2, -sign * angle);
    });
  }

  return { root, model, pivots, parts: topHalves, setPhysics, setSplit };
}

export function makeSliceableWarrior(kind = 'apple', { variant = 1, height = 1.45, weapon = null, weaponScale = 1.0, isGeneral = false } = {}) {
  const root = new THREE.Group();
  const intact = makeFruitWarrior(kind, { height, isGeneral });
  let _warnedGeneralSlice = false;
  const isProtectedGeneral = () => Boolean(
    intact.root.userData.isGeneral || intact.root.userData.isSquadGeneral ||
    intact.root.userData.hasHeadwear || root.userData.isGeneral
  );
  let heldWeapon = null;
  let droppedWeapon = null;
  if (weapon) {
    heldWeapon = makeWeapon(weapon, { scale: weaponScale });
    intact.attachWeapon(heldWeapon);
    droppedWeapon = makeWeapon(weapon, { scale: weaponScale });
    droppedWeapon.scale.setScalar(intact.scale);
    droppedWeapon.visible = false;
    root.add(droppedWeapon);
  }
  const halved = makeHalvedFruit(kind, variant, { height });
  halved.root.visible = false;
  root.add(intact.root, halved.root);
  root.userData.warriorKind = kind;
  root.userData.bodyRadius = intact.bodyRadius;
  root.userData.fullRadius = intact.fullRadius;
  root.userData.collisionRadius = intact.bodyRadius;
  if (droppedWeapon) droppedWeapon.userData.isDroppedWeapon = true;

  function updateSlice(t, tImpact, {
    preClip = 'Idle',
    hitClip = 'Hit',
    hitPreLead = 0.22,
    speed = 1.3,
    upSpeed = 1.4,
    gravity = 7.4,
    spin = 2.5,
    splitDirs = null,
  } = {}) {
    if (isProtectedGeneral()) {
      if (t >= tImpact && !_warnedGeneralSlice) {
        _warnedGeneralSlice = true;
        console.warn(`[FruitWars] Blocked slicing on "${kind}" general: generals must never be sliced in half.`);
      }
      tImpact = Infinity;
    }
    if (t < tImpact) {
      intact.root.visible = true;
      halved.root.visible = false;
      if (droppedWeapon) droppedWeapon.visible = false;
      if (t >= tImpact - hitPreLead && intact.clips.includes(hitClip)) {
        const b = Math.min(1, (t - (tImpact - hitPreLead)) / hitPreLead);
        intact.animate(hitClip, t - (tImpact - hitPreLead), { speed: 1.1, loop: false, blendFrom: preClip, blend: b });
      } else {
        intact.animate(preClip, t, { speed: 1.2, loop: true });
      }
    } else {
      const dt = Math.max(0, t - tImpact);
      if (droppedWeapon && heldWeapon) {
        if (intact.clips.includes(hitClip)) {
          intact.animate(hitClip, hitPreLead, { speed: 1.1, loop: false });
        } else {
          intact.animate(preClip, tImpact, { speed: 1.2, loop: true });
        }
        root.updateMatrixWorld(true);
        const invRoot = new THREE.Matrix4().copy(root.matrixWorld).invert();
        const localMat = new THREE.Matrix4().multiplyMatrices(invRoot, heldWeapon.matrixWorld);
        const startPos = new THREE.Vector3();
        const startQuat = new THREE.Quaternion();
        const startScale = new THREE.Vector3();
        localMat.decompose(startPos, startQuat, startScale);

        droppedWeapon.visible = true;
        const wyRaw = startPos.y + 0.95 * dt - 0.5 * 7.5 * dt * dt;
        const minWy = 0.04;
        const wy = wyRaw < minWy
          ? minWy + Math.max(0, (minWy - wyRaw) * 0.24 - 0.02) * Math.exp(-dt * 2.5)
          : wyRaw;
        droppedWeapon.position.set(startPos.x + 0.85 * dt, wy, startPos.z + 0.35 * dt);
        const tumble = new THREE.Quaternion().setFromEuler(new THREE.Euler(dt * 3.2, dt * 1.4, -dt * 4.1));
        droppedWeapon.quaternion.copy(startQuat).premultiply(tumble);
      }
      intact.root.visible = false;
      halved.root.visible = true;
      halved.setPhysics(dt, { speed, upSpeed, gravity, spin, floorY: 0, splitDirs });
    }
  }

  function placeOn(terrain, x, z, rotY = null) {
    const y = terrain ? surfaceY(terrain, x, z, 0) : 0;
    root.position.set(x, y, z);
    if (rotY !== null) root.rotation.y = rotY;
    return root;
  }

  function updateSliceOnHit(wt, attacker, stepFn, opts = {}) {
    if (isProtectedGeneral()) {
      if (!_warnedGeneralSlice) {
        _warnedGeneralSlice = true;
        console.warn(`[FruitWars] Blocked slicing on "${kind}" general: generals must never be sliced in half.`);
      }
      updateSlice(wt, Infinity, { hitPreLead: 0, ...opts });
      return { hit: false, blockedByGeneralImmunity: true, tHit: Infinity, hitPoint: null, part: null, dir: new THREE.Vector3(1, 0, 0) };
    }
    const parts = opts.parts || ['Body'];
    const res = findWeaponHit(attacker, intact, stepFn, { ...opts, parts, currentWt: wt });
    const sliceOpts = { hitPreLead: 0, ...opts };
    updateSlice(wt, res.hit ? res.tHit : Infinity, sliceOpts);
    return res;
  }

  return {
    root, intact, halved, droppedWeapon,
    bodyRadius: intact.bodyRadius, fullRadius: intact.fullRadius,
    updateSlice, updateSliceOnHit, placeOn, getHitMesh: intact.getHitMesh,
    getPartWorldBox: intact.getPartWorldBox,
    getWeaponStrikePoints: intact.getWeaponStrikePoints,
    updateLimbSever: intact.updateLimbSever,
    updateLimbSeverOnHit: intact.updateLimbSeverOnHit,
    attachCrown: intact.attachCrown,
    removeCrown: intact.removeCrown,
    attachShield: intact.attachShield,
    updateFace: intact.updateFace,
  };
}

export function makeGear(kind = 'helm_apple', { scale = 1.0, width = null } = {}) {
  const { root, model } = cloneModel(kind, { ground: false, centerXZ: false, castShadow: true, receiveShadow: true });
  model.position.set(0, 0, 0);
  model.scale.setScalar(1);
  root.updateMatrixWorld(true);

  const rawBox = computeVisualBox(model);
  const rawSize = rawBox.getSize(new THREE.Vector3());
  if (width != null && rawSize.x > 1e-4) {
    model.scale.setScalar((width / rawSize.x) * scale);
    root.userData.isAuthoredScale = false;
  } else {
    model.scale.setScalar(scale);
    root.userData.isAuthoredScale = true;
    root.userData.authoredScale = scale;
  }
  root.updateMatrixWorld(true);

  const b2 = computeVisualBox(root);
  root.size = b2.getSize(new THREE.Vector3());

  root.traverse(m => {
    if (m.isMesh) {
      m.userData.ignoreBounds = true;
      m.userData.ignoreSurface = true;
    }
  });

  root.userData.isGear = true;
  root.userData.gearKind = kind;
  root.userData.isWeapon = false;
  if (kind.startsWith('shield_')) {
    root.userData.isShield = true;
  }
  return root;
}

export function makeWeapon(kind = 'garden_axe', { scale = 1.0, length = null } = {}) {
  const { root, model } = cloneModel(kind, { ground: false, centerXZ: false });
  model.position.set(0, 0, 0);
  model.scale.setScalar(1);
  root.updateMatrixWorld(true);

  const rawBox = computeVisualBox(model);
  const rawSize = rawBox.getSize(new THREE.Vector3());
  const rawMaxDim = Math.max(rawSize.x, rawSize.y, rawSize.z);
  if (length != null && rawMaxDim > 1e-4) {
    model.scale.setScalar((length / rawMaxDim) * scale);
    root.userData.isAuthoredScale = false;
  } else {
    model.scale.setScalar(scale);
    root.userData.isAuthoredScale = true;
    root.userData.authoredScale = scale;
  }
  root.updateMatrixWorld(true);
  const b2 = computeVisualBox(root);
  root.tip = new THREE.Vector3(0, b2.max.y, 0);
  root.size = b2.getSize(new THREE.Vector3());
  root.userData.isWeapon = true;
  root.userData.weaponKind = kind;
  root.userData.localStrikeBox = b2.clone();
  return root;
}

export function makeArena(kind = 'orchard_courtyard', { targetWidth = 30 } = {}) {
  const { root, model, size } = cloneModel(kind, { targetWidth, ground: false, centerXZ: true, castShadow: false, receiveShadow: true });
  const windUniforms = [];
  const pondMeshes = [];
  const lotusMeshes = [];
  const flagMats = [];
  model.traverse(c => {
    if (!c.isMesh) return;
    if (/flora/i.test(c.name) || /flora/i.test(c.parent?.name || '')) c.userData.ignoreSurface = true;
    c.receiveShadow = true;
    const isFloorLike = /ground|floor|lawn|pond|water|path|patio|tile/i.test(c.name);
    const mats = Array.isArray(c.material) ? c.material : [c.material];
    const isGlass = mats.some(m => m && (m.transparent || /glass/i.test(m.name)));
    c.castShadow = !isFloorLike && !isGlass;

    for (const m of mats) {
      if (!m || !m.name) continue;
      if (/clay_pondwater/i.test(m.name)) {
        pondMeshes.push({
          mesh: c,
          mat: m,
          baseY: c.position.y,
          baseColor: m.color ? m.color.clone() : new THREE.Color(0x28b6dc),
          baseRough: m.roughness ?? 0.16,
          baseMetal: m.metalness ?? 0.05,
        });
      } else if (/clay_lotus(pink|blush)/i.test(m.name)) {
        lotusMeshes.push({
          mesh: c,
          baseY: c.position.y,
          baseRotZ: c.rotation.z,
        });
      } else {
        const fm = m.name.match(/^Clay_Flag(Apple|Lemon|Pear|Plum)$/i);
        if (fm) {
          flagMats.push({
            faction: fm[1].toLowerCase(),
            mat: m,
            baseColor: m.color ? m.color.clone() : new THREE.Color(0xffffff),
            baseVC: Boolean(m.vertexColors),
          });
        }
      }
    }

    if (/swayflora/i.test(c.name) || /swayflora/i.test(c.parent?.name || '')) {
      for (const m of mats) {
        if (!m) continue;
        const u = { value: 0 };
        windUniforms.push(u);
        const prevCompile = m.onBeforeCompile;
        m.customProgramCacheKey = () => 'swayflora-wind-v1';
        m.onBeforeCompile = (shader, renderer) => {
          if (prevCompile) prevCompile.call(m, shader, renderer);
          shader.uniforms.uWindTime = u;
          shader.vertexShader = shader.vertexShader
            .replace('#include <common>', '#include <common>\nuniform float uWindTime;')
            .replace(
              '#include <begin_vertex>',
              [
                '#include <begin_vertex>',
                'float hWind = clamp(position.y, 0.0, 2.6);',
                'float wPhase = position.x * 0.45 + position.z * 0.37;',
                'transformed.x += sin(uWindTime * 2.2 + wPhase) * 0.045 * hWind;',
                'transformed.z += cos(uWindTime * 1.85 + wPhase * 1.15) * 0.036 * hWind;',
              ].join('\n')
            );
        };
      }
    }
  });
  // Shift vertically so the walkable floor center at (0, 0) is strictly at y = 0.000
  const floorAtCenter = surfaceY(root, 0, 0, 0);
  model.position.y -= floorAtCenter;
  root.updateMatrixWorld(true);
  root.userData.isArena = true;
  root.userData.arenaKind = kind;
  root.size = size;
  root.surfaceY = (x, z) => surfaceY(root, x, z, 0);
  root.updateEnv = (t) => {
    for (const u of windUniforms) u.value = t;
  };
  const dryMudColor = new THREE.Color(0x5c3b1e);
  root.setPondLevel = (level = 1) => {
    const dry = 1 - THREE.MathUtils.clamp(level, 0, 1);
    for (const p of pondMeshes) {
      p.mesh.position.y = p.baseY - dry * 0.07;
      if (p.mat.color) p.mat.color.copy(p.baseColor).lerp(dryMudColor, Math.min(1, dry * 1.05));
      p.mat.roughness = THREE.MathUtils.lerp(p.baseRough, 0.94, dry);
      p.mat.metalness = THREE.MathUtils.lerp(p.baseMetal, 0.0, dry);
    }
    for (const l of lotusMeshes) {
      l.mesh.position.y = l.baseY - dry * 0.06;
      l.mesh.rotation.z = l.baseRotZ + dry * 0.06;
    }
  };
  const FACTION_FLAG_HEX = {
    apple: 0xd93829,
    lemon: 0xf2c94c,
    pear: 0x7cb342,
    plum: 0x7b3fa0,
  };
  root.setFactionFlags = (allowedFactions = null) => {
    const allowed = Array.isArray(allowedFactions) && allowedFactions.length
      ? allowedFactions.map(f => String(f).toLowerCase()).filter(f => FACTION_FLAG_HEX[f] != null)
      : null;
    flagMats.forEach((f, idx) => {
      if (!allowed) {
        if (f.mat.color) f.mat.color.copy(f.baseColor);
        f.mat.vertexColors = f.baseVC;
        f.mat.needsUpdate = true;
        return;
      }
      const targetFaction = allowed.includes(f.faction) ? f.faction : allowed[idx % allowed.length];
      if (f.mat.color) f.mat.color.setHex(FACTION_FLAG_HEX[targetFaction]);
      f.mat.vertexColors = false;
      f.mat.needsUpdate = true;
    });
  };
  return root;
}

export function makeGardenProp(kind = 'clay_pot', { height = null, scale = 1.0, golden = false } = {}) {
  const { root, model } = cloneModel(kind, { ground: false, centerXZ: false, castShadow: true, receiveShadow: true });
  model.position.set(0, 0, 0);
  model.scale.setScalar(1);
  root.updateMatrixWorld(true);

  if (golden) {
    model.traverse(c => {
      if (!c.isMesh) return;
      const mats = Array.isArray(c.material) ? c.material : [c.material];
      for (const m of mats) {
        if (!m) continue;
        if (m.color) m.color.setHex(0xffc93c);
        m.metalness = 0.90;
        m.roughness = 0.15;
        if (m.emissive) {
          m.emissive.setHex(0x704200);
          m.emissiveIntensity = 0.45;
        }
        m.vertexColors = false;
        m.needsUpdate = true;
      }
    });
  }
  root.updateMatrixWorld(true);

  const rawBox = computeVisualBox(model);
  const rawSize = rawBox.getSize(new THREE.Vector3());
  const rawCenter = rawBox.getCenter(new THREE.Vector3());
  const s = height != null && rawSize.y > 1e-5 ? height / rawSize.y : scale;

  model.scale.setScalar(s);
  model.position.set(-rawCenter.x * s, -rawBox.min.y * s, -rawCenter.z * s);
  root.updateMatrixWorld(true);

  const finalBox = computeVisualBox(model);
  const size = finalBox.getSize(new THREE.Vector3());
  const bodyRadius = Math.max(size.x, size.z) * 0.45;
  const fullRadius = Math.max(size.x, size.z) * 0.50;

  const beeUniforms = [];
  const beesObj = model.getObjectByName('BeehiveBees');
  const beeBasePos = beesObj ? beesObj.position.clone() : null;
  const beeBaseRotY = beesObj ? beesObj.rotation.y : 0;
  model.traverse(c => {
    if (!c.isMesh) return;
    if (/beehivebees/i.test(c.name) || /beehivebees/i.test(c.parent?.name || '')) {
      c.userData.ignoreSurface = true;
      const mats = Array.isArray(c.material) ? c.material : [c.material];
      for (const m of mats) {
        if (!m) continue;
        const u = { value: 0 };
        beeUniforms.push(u);
        const prevCompile = m.onBeforeCompile;
        m.customProgramCacheKey = () => 'beehive-buzz-v1';
        m.onBeforeCompile = (shader, renderer) => {
          if (prevCompile) prevCompile.call(m, shader, renderer);
          shader.uniforms.uWindTime = u;
          shader.vertexShader = shader.vertexShader
            .replace('#include <common>', '#include <common>\nuniform float uWindTime;')
            .replace(
              '#include <begin_vertex>',
              [
                '#include <begin_vertex>',
                'float bPhase = position.x * 19.0 + position.y * 23.0 + position.z * 17.0;',
                'transformed.x += sin(uWindTime * 13.0 + bPhase) * 0.014;',
                'transformed.y += cos(uWindTime * 16.5 + bPhase * 1.3) * 0.016;',
                'transformed.z += sin(uWindTime * 11.5 + bPhase * 0.7) * 0.012;',
              ].join('\n')
            );
        };
      }
    }
  });
  if (beesObj || beeUniforms.length > 0) {
    root.updateEnv = (t) => {
      for (const u of beeUniforms) u.value = t;
      if (beesObj && beeBasePos) {
        beesObj.rotation.y = beeBaseRotY + Math.sin(t * 1.55) * 0.30;
        beesObj.position.set(
          beeBasePos.x + Math.sin(t * 3.4) * 0.025,
          beeBasePos.y + Math.sin(t * 5.2) * 0.022,
          beeBasePos.z + Math.cos(t * 4.0) * 0.018
        );
      }
    };
  }

  root.userData.isGardenProp = true;
  root.userData.propKind = kind;
  root.userData.bodyRadius = bodyRadius;
  root.userData.fullRadius = fullRadius;
  root.userData.collisionRadius = bodyRadius;
  root.size = size;
  root.bodyRadius = bodyRadius;
  root.fullRadius = fullRadius;
  root.placeOn = (terrain, x, z, rotY = null) => {
    const y = terrain ? surfaceY(terrain, x, z, 0) : 0;
    root.position.set(x, y, z);
    if (rotY !== null) root.rotation.y = rotY;
    return root;
  };
  return root;
}

export function makeTree(kind = 'apple', { height = 4.2 } = {}) {
  const key = kind.endsWith('_tree') ? kind : `${kind}_tree`;
  const { root, size } = cloneModel(key, { targetHeight: height, ground: true, centerXZ: true });
  root.size = size;
  return root;
}

const FACTION_BATTLE_RGB = {
  apple: [0.98, 0.24, 0.18],
  lemon: [1.00, 0.86, 0.16],
  pear: [0.55, 0.88, 0.24],
  plum: [0.72, 0.28, 0.92],
};

function createSquadClashVfx(kind, count = 48, seed = 1) {
  const r = rng(seed * 97 + 13);
  const tex = glowTexture();
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mat = new THREE.PointsMaterial({
    size: 0.14,
    map: tex,
    vertexColors: true,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  pts.userData.ignoreBounds = true;
  pts.userData.ignoreSurface = true;

  const dropGeo = new THREE.BufferGeometry();
  const dropCount = Math.max(16, Math.floor(count * 0.65));
  const dropPos = new Float32Array(dropCount * 3);
  const dropCol = new Float32Array(dropCount * 3);
  dropGeo.setAttribute('position', new THREE.BufferAttribute(dropPos, 3));
  dropGeo.setAttribute('color', new THREE.BufferAttribute(dropCol, 3));
  const dropMat = new THREE.PointsMaterial({
    size: 0.16,
    map: tex,
    vertexColors: true,
    blending: THREE.NormalBlending,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
  });
  const drops = new THREE.Points(dropGeo, dropMat);
  drops.frustumCulled = false;
  drops.userData.ignoreBounds = true;
  drops.userData.ignoreSurface = true;

  const factionRgb = FACTION_BATTLE_RGB[kind] || FACTION_BATTLE_RGB.apple;
  const slots = [];
  for (let i = 0; i < count; i++) {
    const isGold = i % 3 !== 0;
    const baseRgb = isGold ? [1.0, 0.72, 0.22] : [1.0, 0.92, 0.60];
    slots.push({
      phase: r() * 1.15,
      period: 0.55 + r() * 0.45,
      ox: (r() - 0.5) * 1.6,
      oy: 0.65 + r() * 0.65,
      oz: (r() - 0.5) * 0.6,
      vx: (r() - 0.5) * 3.0,
      vy: 1.8 + r() * 2.8,
      vz: (r() - 0.2) * 2.4,
      rgb: baseRgb,
    });
  }
  const dropSlots = [];
  for (let i = 0; i < dropCount; i++) {
    dropSlots.push({
      phase: r() * 1.1,
      period: 0.6 + r() * 0.45,
      ox: (r() - 0.5) * 1.7,
      oy: 0.65 + r() * 0.6,
      oz: (r() - 0.5) * 0.6,
      vx: (r() - 0.5) * 2.8,
      vy: 1.7 + r() * 2.6,
      vz: (r() - 0.25) * 2.2,
    });
  }

  const flashMat = new THREE.SpriteMaterial({
    map: tex,
    color: new THREE.Color(factionRgb[0], factionRgb[1], factionRgb[2]).lerp(new THREE.Color(1, 0.9, 0.55), 0.55),
    blending: THREE.AdditiveBlending,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    toneMapped: false,
  });
  const flash = new THREE.Sprite(flashMat);
  flash.userData.ignoreBounds = true;
  flash.userData.ignoreSurface = true;

  const group = new THREE.Group();
  group.userData.ignoreBounds = true;
  group.userData.ignoreSurface = true;
  group.add(drops, pts, flash);
  group.visible = false;

  group.update = (t, active, originX, originY, originZ, fwdX, fwdZ, rightX, rightZ) => {
    if (!active) {
      group.visible = false;
      return;
    }
    group.visible = true;
    for (let i = 0; i < count; i++) {
      const s = slots[i];
      const dt = ((t + s.phase) % s.period + s.period) % s.period;
      const life = s.period * 0.82;
      const a = Math.max(0, 1 - dt / life);
      const lx = s.ox + s.vx * dt;
      const ly = s.oy + s.vy * dt - 4.8 * dt * dt;
      const lz = s.oz + s.vz * dt;
      pos[i * 3] = originX + lx * rightX + lz * fwdX;
      pos[i * 3 + 1] = Math.max(originY + 0.05, originY + ly);
      pos[i * 3 + 2] = originZ + lx * rightZ + lz * fwdZ;
      const intensity = a * a * 3.0;
      col[i * 3] = s.rgb[0] * intensity;
      col[i * 3 + 1] = s.rgb[1] * intensity;
      col[i * 3 + 2] = s.rgb[2] * intensity;
    }
    geo.attributes.position.needsUpdate = true;
    geo.attributes.color.needsUpdate = true;

    for (let i = 0; i < dropCount; i++) {
      const s = dropSlots[i];
      const dt = ((t + s.phase) % s.period + s.period) % s.period;
      const lx = s.ox + s.vx * dt;
      const ly = s.oy + s.vy * dt - 5.4 * dt * dt;
      const lz = s.oz + s.vz * dt;
      dropPos[i * 3] = originX + lx * rightX + lz * fwdX;
      dropPos[i * 3 + 1] = Math.max(originY + 0.05, originY + ly);
      dropPos[i * 3 + 2] = originZ + lx * rightZ + lz * fwdZ;
      dropCol[i * 3] = factionRgb[0];
      dropCol[i * 3 + 1] = factionRgb[1];
      dropCol[i * 3 + 2] = factionRgb[2];
    }
    dropGeo.attributes.position.needsUpdate = true;
    dropGeo.attributes.color.needsUpdate = true;

    const pulse = Math.pow(Math.max(0, Math.sin(t * 9.5 + seed)), 6);
    flash.position.set(originX + fwdX * 0.25, originY + 0.96, originZ + fwdZ * 0.25);
    flash.scale.setScalar(0.85 + pulse * 1.15);
    flashMat.opacity = 0.24 + pulse * 0.68;
  };
  return group;
}

export function makeSquad(kind = 'apple', {
  count = 8,
  columns = 4,
  spacing = 1.0,
  soldierHeight = 1.25,
  includeGeneral = true,
  generalHeight = 1.62,
  weapon = null,
  generalWeapon = null,
  helmet = null,
  generalHelmet = undefined,
  shield = null,
  generalShield = undefined,
  enableVfx = true,
  seed = 1,
} = {}) {
  const root = new THREE.Group();
  const members = [];
  const soldiers = [];
  let general = null;
  const safeSpacing = Math.max(spacing, soldierHeight * 1.02);

  const resolvedGenHelmet = generalHelmet === undefined ? `helm_${kind}` : generalHelmet;
  const defaultGenShield = kind === 'apple' ? 'shield_wood' : kind === 'pear' ? 'shield_potlid' : null;
  const resolvedGenShield = generalShield === undefined ? defaultGenShield : generalShield;

  if (helmet) {
    console.warn(
      `[FruitWars] Ignoring soldier helmet "${helmet}" in makeSquad("${kind}"): ` +
      `only the single army general of each faction may wear a helmet, crown, or hat.`
    );
  }

  if (includeGeneral) {
    general = makeFruitWarrior(kind, { height: generalHeight, blinkSeed: seed * 1.73 + 0.37, isGeneral: true });
    general.root.userData.isSquadGeneral = true;
    const gz = count > 0 ? Math.max(safeSpacing * 0.90, (generalHeight + soldierHeight) * 0.48) : 0;
    general.root.position.set(0, 0, gz);
    const gw = generalWeapon || weapon;
    const gRatio = generalHeight < 1.0 ? Math.min(0.68, generalHeight / 1.38) : 1.05;
    if (gw) general.attachWeapon(makeWeapon(gw, { scale: gRatio }));
    if (resolvedGenHelmet) general.attachCrown(resolvedGenHelmet);
    if (resolvedGenShield) general.attachShield(resolvedGenShield);
    root.add(general.root);
    members.push({ w: general, localX: 0, localZ: gz, phase: 0, isGeneral: true });
  }

  const cols = Math.max(1, columns);
  for (let i = 0; i < count; i++) {
    const row = Math.floor(i / cols);
    const col = i % cols;
    const rowCount = Math.min(cols, count - row * cols);
    const jitterX = (((i * 73 + seed * 19) % 11) - 5) * 0.025;
    const jitterZ = (((i * 41 + seed * 31) % 9) - 4) * 0.025;
    const x = (col - (rowCount - 1) / 2) * safeSpacing + jitterX;
    const z = -row * safeSpacing - (includeGeneral ? safeSpacing * 0.35 : 0) + jitterZ;

    const s = makeFruitWarrior(kind, { height: soldierHeight, blinkSeed: seed * 1.73 + (i + 1) * 1.19 });
    s.root.position.set(x, 0, z);
    const sRatio = soldierHeight < 1.0 ? Math.min(0.50, soldierHeight / 1.48) : 1.0;
    const swScale = sRatio * ((weapon === 'hoe' || weapon === 'rake') ? 0.80 : 0.96);
    if (weapon) s.attachWeapon(makeWeapon(weapon, { scale: swScale }));
    if (shield) s.attachShield(shield, { scale: 0.92 });
    root.add(s.root);
    soldiers.push(s);
    members.push({ w: s, localX: x, localZ: z, phase: ((i * 37 + seed * 13) % 100) / 100 * 1.4, isGeneral: false });
  }

  const all = members.map(m => m.w);
  const clashVfx = enableVfx ? createSquadClashVfx(kind, 48, seed) : null;
  if (clashVfx) root.add(clashVfx);

  function updateBattle(t, {
    mode = 'charge',
    terrain = null,
    advanceSpeed = 0,
    maxDist = null,
    heading = 0,
    basePos = [0, 0],
    clashTime = null,
  } = {}) {
    const fwdX = Math.sin(heading), fwdZ = Math.cos(heading);
    const rightX = Math.cos(heading), rightZ = -Math.sin(heading);
    const rawDist = advanceSpeed * t;
    const dist = maxDist != null ? Math.min(rawDist, maxDist) : rawDist;
    const stalledAtFront = maxDist != null && advanceSpeed > 0 && rawDist >= maxDist;
    const cx = basePos[0] + fwdX * dist;
    const cz = basePos[1] + fwdZ * dist;
    root.position.set(0, 0, 0);
    root.rotation.set(0, 0, 0);

    const clashClips = ['Swing', 'SwingHeavy', 'Shove', 'Jump', 'Hit', 'Swing'];
    const rallyClips = ['Hop', 'Jump', 'Swing', 'SwingHeavy'];

    let frontY = 0;
    let isClashingNow = false;

    members.forEach((m, idx) => {
      const cyclePeriod = m.isGeneral ? 1.05 : 0.92;
      const lt = clashTime != null && mode === 'clash' ? Math.max(0, t - clashTime) : t;
      const cTime = ((lt + m.phase * 1.29) % cyclePeriod + cyclePeriod) % cyclePeriod;
      const cNorm = cTime / cyclePeriod;

      let clip = 'Walk';
      let speed = 1.85;
      let ct = t + m.phase;
      let leanX = 0;
      let leanZ = 0;
      let squash = 1;
      let yLift = 0;
      let lungeFwd = 0;
      let sidestep = 0;
      let mood = 'march';
      const yawSweep = Math.sin(t * 2.4 + m.phase * 3.4 + idx * 0.91) * (m.isGeneral ? 0.14 : 0.22);

      const applyDynamicClash = (timeBase) => {
        isClashingNow = true;
        const role = idx % 4;
        if (m.isGeneral) {
          // Generals alternate heavy leaping slashes and commanding shoves
          if (cNorm < 0.22) {
            const windK = Math.sin((cNorm / 0.22) * Math.PI);
            clip = 'Jump';
            speed = 1.45;
            yLift = windK * 0.36;
            lungeFwd = (cNorm / 0.22) * 0.22;
            leanX = -0.10 + windK * 0.16;
            squash = 1 + windK * 0.12;
            mood = 'rally';
          } else if (cNorm < 0.62) {
            const strikeK = (cNorm - 0.22) / 0.40;
            const snap = Math.sin(strikeK * Math.PI);
            clip = 'SwingHeavy';
            speed = 1.55;
            lungeFwd = 0.22 - strikeK * 0.12;
            leanX = 0.18 * snap;
            leanZ = Math.sin(strikeK * Math.PI * 2) * 0.10;
            squash = 1 - snap * 0.11;
            mood = 'fierce';
          } else {
            const recK = (cNorm - 0.62) / 0.38;
            clip = 'Shove';
            speed = 1.35;
            lungeFwd = (1 - recK) * 0.14;
            sidestep = Math.sin(recK * Math.PI) * 0.14;
            leanX = -0.06 * Math.sin(recK * Math.PI);
            mood = 'fierce';
          }
        } else if (role === 0) {
          // Aggressive lunging striker
          clip = cNorm < 0.55 ? 'SwingHeavy' : 'Swing';
          speed = 1.65;
          const p = Math.sin(cNorm * Math.PI);
          lungeFwd = p * 0.28;
          yLift = Math.pow(p, 2) * 0.16;
          leanX = p * 0.18;
          squash = 1 - p * 0.10;
          mood = 'fierce';
        } else if (role === 1) {
          // Hopping flanker
          clip = cNorm < 0.45 ? 'Hop' : 'Swing';
          speed = 1.7;
          const jumpArc = Math.sin(Math.min(1, cNorm / 0.55) * Math.PI);
          yLift = jumpArc * 0.32;
          sidestep = Math.sin(timeBase * 3.1 + idx) * 0.24;
          lungeFwd = jumpArc * 0.22;
          leanZ = Math.cos(timeBase * 3.1 + idx) * 0.12;
          squash = 1 + jumpArc * 0.09;
          mood = 'rally';
        } else if (role === 2) {
          // Shield/weapon bash & parry recoil
          if (cNorm < 0.48) {
            clip = 'Shove';
            speed = 1.5;
            const bash = Math.sin((cNorm / 0.48) * Math.PI);
            lungeFwd = bash * 0.24;
            leanX = bash * 0.16;
            mood = 'fierce';
          } else {
            clip = 'Hit';
            speed = 1.45;
            const rec = Math.sin(((cNorm - 0.48) / 0.52) * Math.PI) * Math.exp(-(cNorm - 0.48) * 3.2);
            lungeFwd = -rec * 0.26;
            leanX = -rec * 0.24;
            leanZ = (idx % 2 === 0 ? 1 : -1) * rec * 0.14;
            squash = 1 - rec * 0.12;
            mood = 'shock';
          }
        } else {
          // Alternating strike & dodge step
          clip = clashClips[(idx + Math.floor(timeBase * 1.4)) % clashClips.length];
          speed = 1.6;
          const wave = Math.sin(cNorm * Math.PI * 2);
          lungeFwd = Math.max(-0.18, wave * 0.22);
          sidestep = Math.cos(cNorm * Math.PI * 2) * 0.20;
          yLift = Math.max(0, wave) * 0.14;
          leanX = wave * 0.15;
          mood = clip === 'Hit' ? 'shock' : 'fierce';
        }
      };

      if (mode === 'charge') {
        if (stalledAtFront) {
          ct = lt + m.phase;
          applyDynamicClash(t);
        } else {
          const strideBounce = Math.abs(Math.sin(t * 7.2 + m.phase * 2.5));
          clip = m.isGeneral ? 'Walk' : (idx % 3 === 0 ? 'Hop' : 'Walk');
          speed = m.isGeneral ? 1.85 : 2.05;
          yLift = idx % 3 === 0 ? strideBounce * 0.16 : strideBounce * 0.04;
          sidestep = Math.sin(t * 3.0 + m.phase * 2.1) * 0.09;
          leanX = (m.isGeneral ? 0.15 : 0.20) + Math.sin(t * 5.2 + m.phase * 2.0) * 0.05;
          leanZ = Math.sin(t * 4.5 + idx) * 0.06;
          squash = 1 - strideBounce * 0.04;
          mood = 'fierce';
        }
      } else if (mode === 'clash') {
        if (clashTime != null && t < clashTime) {
          clip = idx % 3 === 0 ? 'Hop' : 'Walk';
          speed = 2.0;
          leanX = 0.18;
          yLift = Math.abs(Math.sin(t * 6.5 + m.phase)) * 0.08;
          mood = 'fierce';
        } else {
          ct = lt + m.phase;
          applyDynamicClash(lt);
        }
      } else if (mode === 'rally') {
        clip = m.isGeneral ? 'SwingHeavy' : rallyClips[idx % rallyClips.length];
        speed = 1.5;
        const bounce = Math.pow(Math.max(0, Math.sin(t * 4.2 + m.phase * 2.0)), 2);
        yLift = bounce * 0.24;
        leanX = Math.sin(t * 3.1 + m.phase) * 0.10;
        squash = 1 + bounce * 0.08;
        mood = 'rally';
      } else if (mode === 'idle') {
        clip = 'Idle';
        speed = 1.0;
        mood = 'neutral';
      }

      const wx = cx + (m.localX + sidestep) * rightX + (m.localZ + lungeFwd) * fwdX;
      const wz = cz + (m.localX + sidestep) * rightZ + (m.localZ + lungeFwd) * fwdZ;
      const wy = terrain ? surfaceY(terrain, wx, wz, 0) : 0;
      if (m.isGeneral || idx === 0) frontY = wy;
      m.w.root.position.set(wx, wy + yLift, wz);
      m.w.root.rotation.y = heading;

      const breath = Math.sin(t * 2.8 + m.phase * 2.3) * 0.016;
      m.w.setPose({ rotY: yawSweep, leanX, leanZ, squash, breath });
      m.w.animate(clip, ct, { speed, loop: true });
      m.w.updateFace(t, { mood, blinkSeed: m.w.root.userData.blinkSeed });
    });

    if (clashVfx) {
      const frontOffset = includeGeneral
        ? Math.max(safeSpacing * 1.18, (generalHeight + soldierHeight) * 0.56)
        : safeSpacing * 0.52;
      clashVfx.update(
        t,
        isClashingNow,
        cx + fwdX * frontOffset,
        frontY,
        cz + fwdZ * frontOffset,
        fwdX,
        fwdZ,
        rightX,
        rightZ,
      );
    }
  }

  function setMarch(t, { speed = 1.6, terrain = null, basePos = [0, 0], heading = 0 } = {}) {
    updateBattle(t, { mode: 'charge', terrain, basePos, heading, advanceSpeed: 0 });
  }

  return { root, general, soldiers, all, updateBattle, setMarch };
}

export function makeDonkey({ height = 2.4 } = {}) {
  const gltf = getGltf('donkey');
  const root = new THREE.Group();
  const body = new THREE.Group();
  const model = cloneSkeleton(gltf.scene);

  model.traverse(c => {
    if (c.isMesh) {
      c.castShadow = true;
      c.receiveShadow = true;
      if (Array.isArray(c.material)) c.material = c.material.map(m => m.clone());
      else if (c.material) c.material = c.material.clone();
      c.frustumCulled = false;
    }
  });

  body.add(model);
  root.add(body);
  body.updateMatrixWorld(true);

  const rawBox = computeVisualBox(model);
  const rawSize = rawBox.getSize(new THREE.Vector3());
  const rawCenter = rawBox.getCenter(new THREE.Vector3());
  const scale = rawSize.y > 1e-5 ? height / rawSize.y : 1;

  model.scale.setScalar(scale);
  model.position.x -= rawCenter.x * scale;
  model.position.z -= rawCenter.z * scale;
  model.position.y -= rawBox.min.y * scale;
  body.updateMatrixWorld(true);

  const finalBox = computeVisualBox(model);
  const size = finalBox.getSize(new THREE.Vector3());
  const bodyRadius = Math.max(size.x, size.z) * 0.45;
  const fullRadius = Math.max(size.x, size.z) * 0.50;
  root.userData.bodyRadius = bodyRadius;
  root.userData.fullRadius = fullRadius;
  root.userData.collisionRadius = bodyRadius;

  const head = model.getObjectByName('DonkeyHead');
  const earL = model.getObjectByName('DonkeyEar_L');
  const earR = model.getObjectByName('DonkeyEar_R');
  const tail = model.getObjectByName('DonkeyTail');

  // Optional fur-toned eyelid flaps placed cleanly over (x=±0.190, y=0.491, z=0.458) for Ep 10 blink
  let lidL = null;
  let lidR = null;
  if (head) {
    const lidMat = new THREE.MeshStandardMaterial({ color: 0x8e867c, roughness: 0.92, metalness: 0.0 });
    const lidGeo = new THREE.BoxGeometry(0.090, 0.056, 0.038);
    lidL = new THREE.Mesh(lidGeo, lidMat);
    lidL.position.set(0.190, 0.491, 0.456);
    lidL.visible = false;
    lidR = new THREE.Mesh(lidGeo, lidMat);
    lidR.position.set(-0.190, 0.491, 0.456);
    lidR.visible = false;
    head.add(lidL, lidR);
  }

  const restHead = head ? head.rotation.clone() : new THREE.Euler();
  const restEarL = earL ? earL.rotation.clone() : new THREE.Euler();
  const restEarR = earR ? earR.rotation.clone() : new THREE.Euler();
  const restTail = tail ? tail.rotation.clone() : new THREE.Euler();

  function placeOn(terrain, x, z, rotY = null, extraY = 0) {
    const y = terrain ? surfaceY(terrain, x, z, 0) : 0;
    root.position.set(x, y + extraY, z);
    if (rotY !== null) root.rotation.y = rotY;
    return root;
  }

  function watch(t, { terrain = null, x = null, z = null, lookAt = null, bodyOffsetYaw = 0.26, reactTime = null, seed = 1, blink = 0 } = {}) {
    if (x !== null && z !== null) {
      placeOn(terrain, x, z);
    }

    let headYaw = bodyOffsetYaw + Math.sin(t * 0.75 + seed) * 0.07;
    let headPitch = 0;

    if (lookAt) {
      const lx = Array.isArray(lookAt) ? lookAt[0] : lookAt.x;
      const ly = Array.isArray(lookAt) ? lookAt[1] : lookAt.y;
      const lz = Array.isArray(lookAt) ? lookAt[2] : lookAt.z;
      const dx = lx - root.position.x;
      const dz = lz - root.position.z;
      const horiz = Math.hypot(dx, dz) || 1e-3;
      const targetYaw = Math.atan2(dx, dz);
      root.rotation.y = targetYaw - bodyOffsetYaw;
      headYaw = THREE.MathUtils.clamp(bodyOffsetYaw + Math.sin(t * 0.75 + seed) * 0.07, -0.72, 0.72);
      const dy = ly - (root.position.y + height * 0.68);
      headPitch = THREE.MathUtils.clamp(-Math.atan2(dy, horiz) * 0.45, -0.22, 0.28);
    }

    const tiltZ = Math.sin(t * 1.1 + seed * 1.3) * 0.055;
    const react = (reactTime !== null && t >= reactTime)
      ? Math.exp(-(t - reactTime) * 2.2) * Math.sin(Math.min(1, (t - reactTime) / 0.14) * Math.PI * 0.5)
      : 0;

    if (head) {
      head.rotation.set(
        restHead.x + headPitch - react * 0.06,
        restHead.y + headYaw,
        restHead.z + tiltZ + react * 0.14
      );
    }
    const bl = THREE.MathUtils.clamp(blink, 0, 1);
    if (lidL && lidR) {
      const show = bl > 0.05;
      lidL.visible = show;
      lidR.visible = show;
      if (show) {
        lidL.scale.set(1, 0.1 + bl * 0.95, 1);
        lidR.scale.set(1, 0.1 + bl * 0.95, 1);
      }
    }

    const sy = 1 + Math.sin(t * 1.85 + seed) * 0.012;
    const sxz = 1 / Math.sqrt(sy);
    body.scale.set(sxz, sy, sxz);
    body.rotation.z = Math.sin(t * 0.8 + seed * 1.7) * 0.016;

    const flickL = Math.pow(Math.max(0, Math.sin(t * 2.1 + seed * 2.7)), 14) * 0.26;
    const flickR = Math.pow(Math.max(0, Math.sin(t * 1.7 + seed * 4.1 + 1.2)), 14) * 0.26;
    if (earL) {
      earL.rotation.set(
        restEarL.x + flickL * 0.45 + react * 0.22,
        restEarL.y,
        restEarL.z - flickL * 0.85 - react * 0.14
      );
    }
    if (earR) {
      earR.rotation.set(
        restEarR.x + flickR * 0.45 + react * 0.22,
        restEarR.y,
        restEarR.z + flickR * 0.85 + react * 0.14
      );
    }

    if (tail) {
      tail.rotation.set(
        restTail.x + 0.05 + Math.sin(t * 1.1 + seed) * 0.04,
        restTail.y,
        restTail.z + Math.sin(t * 1.65 + seed * 2.1) * 0.16
      );
    }
  }

  function attachHat(gearOrKey = 'hat_donkey', { scale: hatScale = 1.0, pos = [0, 0, 0], rot = [0, 0, 0] } = {}) {
    let g = gearOrKey;
    if (typeof gearOrKey === 'string') {
      if (!isAssetLoaded(gearOrKey)) return null;
      g = makeGear(gearOrKey);
    }
    if (!g) return null;
    const parent = head || body;
    if (head) {
      g.position.set(pos[0], 0.675 + pos[1], -0.02 + pos[2]);
      g.scale.setScalar(1.48 * hatScale);
    } else {
      g.position.set(pos[0], height * 0.95 + pos[1], pos[2]);
      g.scale.setScalar(1.12 * scale * hatScale);
    }
    g.rotation.set(rot[0], rot[1], rot[2]);
    parent.add(g);
    g.traverse(m => {
      if (m.isMesh) {
        m.userData.ignoreBounds = true;
        m.userData.ignoreSurface = true;
      }
    });
    g.userData.isGear = true;
    g.userData.isWeapon = false;
    return g;
  }

  return { root, body, model, head, earL, earR, tail, size, scale, bodyRadius, fullRadius, placeOn, watch, attachHat };
}

export function resolveCollisions(actors, {
  terrain = null,
  padding = 0.14,
  iterations = 5,
  useFullRadius = false,
} = {}) {
  const items = [];
  for (const a of actors || []) {
    if (!a) continue;
    if (Array.isArray(a.all)) {
      for (const m of a.all) items.push(m);
    } else {
      items.push(a);
    }
  }
  const nodes = [];
  for (const item of items) {
    const obj = item?.root || item;
    if (!obj || !obj.position || obj.visible === false) continue;
    const ud = obj.userData || {};
    const r = useFullRadius
      ? (item.fullRadius ?? ud.fullRadius ?? ud.collisionRadius ?? item.bodyRadius ?? 0.55)
      : (item.bodyRadius ?? ud.bodyRadius ?? ud.collisionRadius ?? 0.50);
    const fixed = Boolean(item.fixed || ud.collisionFixed);
    nodes.push({ obj, r, fixed });
  }
  for (let iter = 0; iter < iterations; iter++) {
    let moved = false;
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i];
        const b = nodes[j];
        let dx = b.obj.position.x - a.obj.position.x;
        let dz = b.obj.position.z - a.obj.position.z;
        let dist = Math.hypot(dx, dz);
        const minDist = a.r + b.r + padding;
        if (dist < minDist) {
          if (dist < 1e-4) {
            dx = (i % 2 === 0 ? 1 : -1);
            dz = 0.15;
            dist = Math.hypot(dx, dz);
          }
          const push = minDist - dist;
          const nx = dx / dist;
          const nz = dz / dist;
          if (a.fixed && !b.fixed) {
            b.obj.position.x += nx * push;
            b.obj.position.z += nz * push;
          } else if (b.fixed && !a.fixed) {
            a.obj.position.x -= nx * push;
            a.obj.position.z -= nz * push;
          } else if (!a.fixed && !b.fixed) {
            a.obj.position.x -= nx * push * 0.5;
            a.obj.position.z -= nz * push * 0.5;
            b.obj.position.x += nx * push * 0.5;
            b.obj.position.z += nz * push * 0.5;
          }
          moved = true;
        }
      }
    }
    if (!moved) break;
  }
  if (terrain) {
    for (const n of nodes) {
      if (!n.fixed) {
        n.obj.position.y = surfaceY(terrain, n.obj.position.x, n.obj.position.z, 0);
      }
    }
  }
  return nodes.length;
}

// Enforce canonical Fruit Wars headwear rule:
// Characters wearing hats, helmets, or crowns are exclusively army generals,
// and strictly only 1 character per faction may wear a helmet, crown, or hat in a scene.
export function enforceSingleFactionGeneralHeadwear(scene) {
  if (!scene || typeof scene.traverse !== 'function') return [];
  const byFaction = new Map();
  scene.traverse(obj => {
    if (!obj?.userData?.isWarrior || !obj.userData.hasHeadwear) return;
    const faction = String(obj.userData.warriorKind || 'unknown').toLowerCase();
    if (!byFaction.has(faction)) byFaction.set(faction, []);
    byFaction.get(faction).push(obj);
  });

  const stripped = [];
  for (const [faction, bearers] of byFaction.entries()) {
    if (bearers.length <= 1) continue;
    // Prefer a standalone hero general over a squad general, then taller height, then first added
    bearers.sort((a, b) => {
      const aStandalone = a.userData.isSquadGeneral ? 0 : 1;
      const bStandalone = b.userData.isSquadGeneral ? 0 : 1;
      if (aStandalone !== bStandalone) return bStandalone - aStandalone;
      return (b.userData.warriorHeight || 0) - (a.userData.warriorHeight || 0);
    });
    for (let i = 1; i < bearers.length; i++) {
      const extra = bearers[i];
      if (typeof extra.userData.removeCrown === 'function') {
        extra.userData.removeCrown();
      } else if (extra.userData.crownSocket) {
        const sock = extra.userData.crownSocket;
        for (const ch of [...sock.children]) {
          if (ch.userData?.isHeadwear || ch.userData?.isGear) sock.remove(ch);
        }
        extra.userData.hasHeadwear = false;
        extra.userData.isGeneral = false;
      }
      stripped.push({ faction, object: extra });
    }
    console.warn(
      `[FruitWars] Faction "${faction}" had ${bearers.length} characters wearing headwear; ` +
      `stripped ${bearers.length - 1} duplicate(s) to enforce 1 general with helmet/crown/hat per faction.`
    );
  }
  return stripped;
}

const _hitSolveCache = new WeakMap();
let _attackerHitId = 0;

// Deterministic, seek-safe 3D physical weapon-to-target collision solver.
// Finds the exact wt where attacker's weapon striking head physically enters target's
// 3D body or limb collider while moving with active strike velocity — independent of
// clip duration, playback speed, or weapon type.
export function findWeaponHit(attacker, target, stepFn, {
  parts = ['Body'],
  tMin = 0.0,
  tMax = 2.6,
  step = 1 / 120,
  hitMargin = 0.04,
  minStrikeSpeed = 0.65,
  currentWt = null,
  cacheKey = null,
} = {}) {
  const targetObj = target?.intact || target;
  if (!attacker || !targetObj || typeof attacker.getWeaponStrikePoints !== 'function' || typeof targetObj.getPartWorldBox !== 'function') {
    return { hit: false, tHit: Infinity, hitPoint: null, part: null, dir: new THREE.Vector3(1, 0, 0) };
  }

  if (!attacker.root.userData._hitSolverId) attacker.root.userData._hitSolverId = ++_attackerHitId;
  const key = cacheKey || `${attacker.root.userData._hitSolverId}:${parts.join(',')}:${tMin}:${tMax}:${hitMargin}`;
  let perTarget = _hitSolveCache.get(targetObj.root);
  if (perTarget?.has(key)) return perTarget.get(key);
  if (!perTarget) {
    perTarget = new Map();
    _hitSolveCache.set(targetObj.root, perTarget);
  }

  let prevPts = null;
  let result = { hit: false, tHit: Infinity, hitPoint: null, part: null, dir: new THREE.Vector3(1, 0, 0) };
  const tmpCenter = new THREE.Vector3();
  const tmpVel = new THREE.Vector3();
  const tmpToTarget = new THREE.Vector3();

  for (let wt = tMin; wt <= tMax + 1e-6; wt += step) {
    stepFn(wt);
    const pts = attacker.getWeaponStrikePoints();
    if (prevPts && prevPts.length === pts.length && pts.length > 0) {
      for (const part of parts) {
        const { box, center } = targetObj.getPartWorldBox(part);
        const testBox = box.clone().expandByScalar(hitMargin);
        for (let i = 0; i < pts.length; i++) {
          const p = pts[i];
          if (!testBox.containsPoint(p)) continue;
          tmpVel.subVectors(p, prevPts[i]).divideScalar(step);
          const speed = tmpVel.length();
          tmpToTarget.subVectors(center, prevPts[i]);
          if (speed >= minStrikeSpeed && tmpVel.dot(tmpToTarget) > 0) {
            tmpCenter.copy(p);
            const hitDir = tmpVel.clone().normalize();
            result = { hit: true, tHit: wt, hitPoint: tmpCenter.clone(), part, dir: hitDir };
            break;
          }
        }
        if (result.hit) break;
      }
    }
    if (result.hit) break;
    prevPts = pts.map(p => p.clone());
  }

  perTarget.set(key, result);
  if (currentWt !== null) stepFn(currentWt);
  return result;
}
