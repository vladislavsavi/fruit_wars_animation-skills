import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';

export const MODEL_MANIFEST = {
  // 4 Fruit Warriors
  apple: './assets/models/characters/apple_warrior.glb',
  lemon: './assets/models/characters/lemon_warrior.glb',
  pear: './assets/models/characters/pear_warrior.glb',
  plum: './assets/models/characters/plum_warrior.glb',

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

  // 2 Arenas
  colosseum: './assets/models/arenas/colosseum.glb',
  open_field: './assets/models/arenas/open_field.glb',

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
  // Resolve any in-flight promises stored in _cache to raw gltf objects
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

  const box = new THREE.Box3().setFromObject(model);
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
  const finalBox = new THREE.Box3().setFromObject(model);
  const finalSize = finalBox.getSize(new THREE.Vector3());

  return { root, model, size: finalSize, box: finalBox, scale, offset: model.position.clone(), animations: gltf.animations || [] };
}

export function makeFruitWarrior(kind = 'apple', { height = 1.45 } = {}) {
  const { root, model, size } = cloneModel(kind, { targetHeight: height, ground: true, centerXZ: true });
  const body = new THREE.Group();
  root.remove(model);
  body.add(model);
  root.add(body);

  // Right-hand anchor for weapons
  const weaponSlot = new THREE.Group();
  weaponSlot.position.set(-size.x * 0.46, size.y * 0.24, size.z * 0.22);
  body.add(weaponSlot);

  // Invisible hit proxy sphere centered on the fruit torso for rippleOverlay & raycasting
  const hitRadius = Math.max(0.28, Math.min(size.x, size.y) * 0.36);
  const hitMesh = new THREE.Mesh(
    new THREE.SphereGeometry(hitRadius, 32, 24),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
  );
  hitMesh.position.set(0, size.y * 0.46, 0);
  hitMesh.castShadow = false;
  hitMesh.receiveShadow = false;
  body.add(hitMesh);

  function setPose({ y = 0, rotY = 0, leanX = 0, leanZ = 0, squash = 1, breath = 0 } = {}) {
    const sy = Math.max(0.45, squash + breath);
    const sxz = 1 / Math.sqrt(sy);
    body.position.set(0, y, 0);
    body.rotation.set(leanX, rotY, leanZ);
    body.scale.set(sxz, sy, sxz);
  }

  function attachWeapon(weaponObj, pos = [0, 0, 0], rot = [0, 0, 0]) {
    weaponSlot.add(weaponObj);
    weaponObj.position.set(...pos);
    weaponObj.rotation.set(...rot);
    return weaponObj;
  }

  function getHitMesh() {
    return hitMesh;
  }

  return { root, body, model, size, weaponSlot, hitMesh, setPose, attachWeapon, getHitMesh };
}

export function makeHalvedFruit(kind = 'apple', variant = 0, { height = 1.45 } = {}) {
  const key = `${kind}_halved_${variant}`;
  const { root, model, size } = cloneModel(key, { targetHeight: height, ground: true, centerXZ: true });

  const parts = [];
  model.traverse(c => {
    if (c.isMesh) parts.push(c);
  });

  // Sort parts left-to-right so part 0 goes left/back and part 1 goes right/front
  const partData = parts.map((m, i) => {
    const b = new THREE.Box3().setFromObject(m);
    const c = b.getCenter(new THREE.Vector3());
    return { mesh: m, basePos: m.position.clone(), baseRot: m.rotation.clone(), center: c, idx: i };
  }).sort((a, b) => a.center.x - b.center.x);

  function setSplit(dist = 0, angle = 0, dropY = 0) {
    partData.forEach((p, i) => {
      const sign = i % 2 === 0 ? -1 : 1;
      p.mesh.position.set(
        p.basePos.x + sign * dist,
        Math.max(-p.basePos.y, p.basePos.y - dropY),
        p.basePos.z + sign * dist * 0.2
      );
      p.mesh.rotation.set(
        p.baseRot.x + sign * angle * 0.35,
        p.baseRot.y + sign * angle * 0.25,
        p.baseRot.z - sign * angle
      );
    });
  }

  return { root, model, size, parts: partData.map(p => p.mesh), setSplit };
}

export function makeWeapon(kind = 'garden_axe', { length = 1.0 } = {}) {
  const { root, size } = cloneModel(kind, { targetMaxDim: length, ground: false, centerXZ: true });
  // Shift so grip/base starts near y = 0 along +Y
  const b = new THREE.Box3().setFromObject(root);
  root.children[0].position.y -= b.min.y;
  root.updateMatrixWorld(true);
  const b2 = new THREE.Box3().setFromObject(root);
  root.tip = new THREE.Vector3(0, b2.max.y, 0);
  root.size = size;
  return root;
}

export function makeArena(kind = 'colosseum', { targetWidth = 24 } = {}) {
  const { root, size } = cloneModel(kind, { targetWidth, ground: true, centerXZ: true, castShadow: false, receiveShadow: true });
  root.size = size;
  return root;
}

export function makeTree(kind = 'apple', { height = 4.2 } = {}) {
  const key = kind.endsWith('_tree') ? kind : `${kind}_tree`;
  const { root, size } = cloneModel(key, { targetHeight: height, ground: true, centerXZ: true });
  root.size = size;
  return root;
}

export function makeWorldMap({ withRegions = true, targetWidth = 10 } = {}) {
  const base = cloneModel('world_map_base', { targetWidth, ground: true, centerXZ: true, castShadow: false, receiveShadow: true });
  const g = new THREE.Group();
  g.add(base.root);
  if (withRegions) {
    const reg = cloneModel('world_map_regions', { ground: false, centerXZ: false, castShadow: true, receiveShadow: true });
    // Apply exact transform computed for world_map_base so region tiles align seamlessly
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
  return g;
}

export function makeSquad(kind = 'apple', {
  count = 5,
  columns = 3,
  spacing = 1.15,
  soldierHeight = 1.3,
  includeGeneral = true,
  generalHeight = 1.65,
  weapon = null,
  generalWeapon = null,
} = {}) {
  const root = new THREE.Group();
  const soldiers = [];
  const all = [];
  let general = null;

  if (includeGeneral) {
    general = makeFruitWarrior(kind, { height: generalHeight });
    general.root.position.set(0, 0, count > 0 ? spacing * 0.75 : 0);
    const gw = generalWeapon || weapon;
    if (gw) {
      general.attachWeapon(makeWeapon(gw, { length: generalHeight * 0.75 }), [0, 0.1, 0], [0.22, 0, -0.28]);
    }
    root.add(general.root);
    all.push(general);
  }

  const cols = Math.max(1, columns);
  for (let i = 0; i < count; i++) {
    const row = Math.floor(i / cols);
    const col = i % cols;
    const rowCount = Math.min(cols, count - row * cols);
    const x = (col - (rowCount - 1) / 2) * spacing;
    const z = -row * spacing - (includeGeneral ? spacing * 0.45 : 0);

    const s = makeFruitWarrior(kind, { height: soldierHeight });
    s.root.position.set(x, 0, z);
    if (weapon) {
      s.attachWeapon(makeWeapon(weapon, { length: soldierHeight * 0.72 }), [0, 0.08, 0], [0.2, 0, -0.25]);
    }
    root.add(s.root);
    soldiers.push(s);
    all.push(s);
  }

  function setMarch(t, { speed = 3.0, amp = 0.045, lean = 0.06 } = {}) {
    if (general) {
      general.setPose({
        y: Math.abs(Math.sin(t * speed)) * amp * 1.15,
        leanX: Math.sin(t * speed) * lean * 0.7,
        breath: Math.sin(t * 2.8) * 0.02,
      });
    }
    soldiers.forEach((s, i) => {
      const ph = t * speed + i * 0.35;
      s.setPose({
        y: Math.abs(Math.sin(ph)) * amp,
        leanX: Math.sin(ph) * lean,
        leanZ: Math.cos(ph * 0.5) * lean * 0.45,
        breath: Math.sin(t * 3.1 + i) * 0.018,
      });
    });
  }

  return { root, general, soldiers, all, setMarch };
}
