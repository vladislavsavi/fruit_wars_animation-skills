import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';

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

  // 4 Trees + 2 WorldMap diorama parts
  apple_tree: './assets/models/environment/apple_tree.glb',
  lemon_tree: './assets/models/environment/lemon_tree.glb',
  pear_tree: './assets/models/environment/pear_tree.glb',
  plum_tree: './assets/models/environment/plum_tree.glb',
  world_map_base: './assets/models/environment/world_map_base.glb',
  world_map_regions: './assets/models/environment/world_map_regions.glb',
};

const _loader = new GLTFLoader();
const _cache = new Map();
const _downRay = new THREE.Raycaster();
const _downDir = new THREE.Vector3(0, -1, 0);
const _downOrigin = new THREE.Vector3();

function resolveUrl(keyOrPath) {
  return MODEL_MANIFEST[keyOrPath] || keyOrPath;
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

export function makeFruitWarrior(kind = 'apple', { height = 1.45 } = {}) {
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

  // Fallback anchor + real bone lookup + authored weapon sockets (raw Hand bone space)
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

  const weaponSlot = new THREE.Group();
  weaponSlot.position.set(-size.x * 0.45, size.y * 0.30, size.z * 0.16);
  body.add(weaponSlot);

  root.userData.isWarrior = true;
  root.userData.warriorKind = kind;
  root.userData.warriorHeight = height;
  root.userData.bodyRadius = bodyRadius;
  root.userData.fullRadius = fullRadius;
  root.userData.collisionRadius = bodyRadius;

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

  function placeOn(terrain, x, z, rotY = null, extraY = 0) {
    const y = terrain ? surfaceY(terrain, x, z, 0) : 0;
    root.position.set(x, y + extraY, z);
    if (rotY !== null) root.rotation.y = rotY;
    return root;
  }

  function getHitMesh() {
    return hitMesh;
  }

  return {
    root, body, model, size, scale, baseModelPos,
    bodyRadius, fullRadius,
    clips: Object.keys(clips), mixer,
    handR, handL, socketR, socketL, weaponSlot, hitMesh,
    animate, setPose, attachWeapon, placeOn, getHitMesh,
  };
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

  // Hide any oversized dark MouthCavity primitive that sticks outside the half's skin bounds
  for (const h of topHalves) {
    const skinBox = new THREE.Box3();
    const tmp = new THREE.Box3();
    let hasSkin = false;
    const mouthMeshes = [];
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
        tmp.setFromObject(c);
        if (!hasSkin) { skinBox.copy(tmp); hasSkin = true; }
        else skinBox.union(tmp);
      }
    });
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

export function makeSliceableWarrior(kind = 'apple', { variant = 1, height = 1.45, weapon = null, weaponScale = 1.0 } = {}) {
  const root = new THREE.Group();
  const intact = makeFruitWarrior(kind, { height });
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

  return {
    root, intact, halved, droppedWeapon,
    bodyRadius: intact.bodyRadius, fullRadius: intact.fullRadius,
    updateSlice, placeOn, getHitMesh: intact.getHitMesh,
  };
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
  return root;
}

export function makeArena(kind = 'orchard_courtyard', { targetWidth = 30 } = {}) {
  const { root, model, size } = cloneModel(kind, { targetWidth, ground: false, centerXZ: true, castShadow: false, receiveShadow: true });
  model.traverse(c => {
    if (!c.isMesh) return;
    c.receiveShadow = true;
    const isFloorLike = /ground|floor|lawn|pond|water|path|patio|tile/i.test(c.name);
    const mats = Array.isArray(c.material) ? c.material : [c.material];
    const isGlass = mats.some(m => m && (m.transparent || /glass/i.test(m.name)));
    c.castShadow = !isFloorLike && !isGlass;
  });
  // Shift vertically so the walkable floor center at (0, 0) is strictly at y = 0.000
  const floorAtCenter = surfaceY(root, 0, 0, 0);
  model.position.y -= floorAtCenter;
  root.updateMatrixWorld(true);
  root.userData.isArena = true;
  root.userData.arenaKind = kind;
  root.size = size;
  root.surfaceY = (x, z) => surfaceY(root, x, z, 0);
  return root;
}

export function makeGardenProp(kind = 'clay_pot', { height = null, scale = 1.0 } = {}) {
  const { root, model } = cloneModel(kind, { ground: false, centerXZ: false, castShadow: true, receiveShadow: true });
  model.position.set(0, 0, 0);
  model.scale.setScalar(1);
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

export function makeWorldMap({ withRegions = true, targetWidth = 11 } = {}) {
  const base = cloneModel('world_map_base', { targetWidth, ground: true, centerXZ: true, castShadow: false, receiveShadow: true });
  const g = new THREE.Group();
  g.add(base.root);
  if (withRegions) {
    const reg = cloneModel('world_map_regions', { ground: false, centerXZ: false, castShadow: true, receiveShadow: true });
    reg.model.scale.copy(base.model.scale);
    reg.model.position.copy(base.model.position);
    reg.root.updateMatrixWorld(true);
    const factionColors = {
      apple: new THREE.Color('#E25B4D'),
      lemon: new THREE.Color('#F3D15E'),
      pear: new THREE.Color('#8CC254'),
      plum: new THREE.Color('#935DB8'),
    };
    reg.model.traverse(c => {
      if (c.isMesh && c.material) {
        const b = new THREE.Box3().setFromObject(c);
        const ctr = b.getCenter(new THREE.Vector3());
        const key = Math.abs(ctr.x) >= Math.abs(ctr.z)
          ? (ctr.x < 0 ? 'apple' : 'lemon')
          : (ctr.z < 0 ? 'pear' : 'plum');
        const mats = Array.isArray(c.material) ? c.material : [c.material];
        mats.forEach(m => {
          if (m && m.color) m.color.lerp(factionColors[key], 0.72);
        });
      }
    });
    g.add(reg.root);
  }
  g.size = base.size;
  g.surfaceY = (x, z) => surfaceY(g, x, z, 0.72);
  return g;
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
  seed = 1,
} = {}) {
  const root = new THREE.Group();
  const members = [];
  const soldiers = [];
  let general = null;
  const safeSpacing = Math.max(spacing, soldierHeight * 1.02);

  if (includeGeneral) {
    general = makeFruitWarrior(kind, { height: generalHeight });
    const gz = count > 0 ? Math.max(safeSpacing * 0.90, (generalHeight + soldierHeight) * 0.48) : 0;
    general.root.position.set(0, 0, gz);
    const gw = generalWeapon || weapon;
    const gRatio = generalHeight < 1.0 ? Math.min(0.68, generalHeight / 1.38) : 1.05;
    if (gw) general.attachWeapon(makeWeapon(gw, { scale: gRatio }));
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

    const s = makeFruitWarrior(kind, { height: soldierHeight });
    s.root.position.set(x, 0, z);
    const sRatio = soldierHeight < 1.0 ? Math.min(0.50, soldierHeight / 1.48) : 1.0;
    const swScale = sRatio * ((weapon === 'hoe' || weapon === 'rake') ? 0.80 : 0.96);
    if (weapon) s.attachWeapon(makeWeapon(weapon, { scale: swScale }));
    root.add(s.root);
    soldiers.push(s);
    members.push({ w: s, localX: x, localZ: z, phase: ((i * 37 + seed * 13) % 100) / 100 * 1.4, isGeneral: false });
  }

  const all = members.map(m => m.w);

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

    const clashClips = ['Swing', 'SwingHeavy', 'Shove', 'Hit'];
    const rallyClips = ['Hop', 'Jump', 'Swing'];

    members.forEach((m, idx) => {
      const wx = cx + m.localX * rightX + m.localZ * fwdX;
      const wz = cz + m.localX * rightZ + m.localZ * fwdZ;
      const wy = terrain ? surfaceY(terrain, wx, wz, 0) : 0;
      m.w.root.position.set(wx, wy, wz);
      m.w.root.rotation.y = heading;

      let clip = 'Walk';
      let speed = 1.65;
      let ct = t + m.phase;
      if (mode === 'charge') {
        if (stalledAtFront) {
          clip = m.isGeneral ? 'SwingHeavy' : clashClips[idx % clashClips.length];
          speed = 1.35;
        } else {
          clip = m.isGeneral ? 'Walk' : (idx % 4 === 0 ? 'Hop' : 'Walk');
          speed = 1.65;
        }
      } else if (mode === 'clash') {
        if (clashTime != null && t < clashTime) {
          clip = 'Walk';
          speed = 1.7;
        } else {
          const lt = clashTime != null ? t - clashTime : t;
          clip = m.isGeneral ? 'SwingHeavy' : clashClips[idx % clashClips.length];
          ct = lt + m.phase;
          speed = 1.35;
        }
      } else if (mode === 'rally') {
        clip = m.isGeneral ? 'SwingHeavy' : rallyClips[idx % rallyClips.length];
        speed = 1.25;
      } else if (mode === 'idle') {
        clip = 'Idle';
        speed = 1.0;
      }
      m.w.animate(clip, ct, { speed, loop: true });
    });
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

  function watch(t, { terrain = null, x = null, z = null, lookAt = null, bodyOffsetYaw = 0.26, reactTime = null, seed = 1 } = {}) {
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

  return { root, body, model, head, earL, earR, tail, size, scale, bodyRadius, fullRadius, placeOn, watch };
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
