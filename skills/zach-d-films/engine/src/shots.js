import * as THREE from 'three';
import {
  makeFruitWarrior,
  makeHalvedFruit,
  makeSquad,
  makeArena,
  makeTree,
  makeWorldMap,
  gardenAxe,
  gardenShears,
  glassBottle,
  hoe,
  rake,
  stick,
  glowSprite,
  sparks,
  rippleOverlay,
} from './props.js';
import { kf, lerp, easeOut, easeInOut, range, V, cam, place, shake } from './anim.js';

// Preload only the GLB assets used by this reel (or omit REQUIRED_ASSETS to preload all 30)
export const REQUIRED_ASSETS = [
  'apple', 'lemon', 'pear', 'plum',
  'apple_halved_0',
  'garden_axe', 'garden_shears', 'glass_bottle', 'hoe', 'rake', 'stick',
  'colosseum', 'open_field',
  'apple_tree', 'lemon_tree', 'pear_tree', 'plum_tree',
  'world_map_base', 'world_map_regions',
];

export const DURATION = 15.0;

// [start, text, end?]
export const CAPTIONS = [
  [0.0, 'Across the'], [0.7, 'Garden'],
  [1.4, 'four fruit armies'], [2.2, 'clash for territory'],
  [3.1, 'But if'], [3.7, 'Lemon Syndicate'], [4.4, 'swings the Axe'],
  [5.2, 'can Apple hold'],
  [6.1, 'Each faction'], [7.0, 'brings its own'], [7.9, 'garden arsenal'],
  [9.1, 'One clean strike'], [10.0, 'in the dust'], [10.9, 'splits a warrior'],
  [12.1, 'Four legions'], [13.0, 'one Garden'], [13.9, 'Fruit Wars', 14.8],
];

// [fadeInStart, fullStart, fullEnd, fadeOutEnd] to black
export const FADES = [[2.85, 2.98, 3.06, 3.18]];

function bob(t, freq = 2.8, amp = 0.03) {
  return Math.abs(Math.sin(t * freq)) * amp;
}

// ============ SHOT 1: WorldMap diorama sweep (0.0 -> 3.0 s) ============
function shot1({ makeStage }) {
  const scene = makeStage({ shadowSize: 8, sunDir: [-5, 10, 6], sun: 2.4 });
  const map = makeWorldMap({ withRegions: true, targetWidth: 11 });
  scene.add(map);

  const apple = makeFruitWarrior('apple', { height: 0.78 });
  apple.root.position.set(-0.68, 0.72, 0.25);
  apple.root.rotation.y = 0.45;
  apple.attachWeapon(stick({ length: 0.55 }), [0, 0.04, 0], [0.35, 0, -0.55]);
  scene.add(apple.root);

  const lemon = makeFruitWarrior('lemon', { height: 0.78 });
  lemon.root.position.set(0.72, 0.72, -0.15);
  lemon.root.rotation.y = -0.85;
  lemon.attachWeapon(gardenAxe({ length: 0.65 }), [0, 0.04, 0], [0.35, 0, -0.55]);
  scene.add(lemon.root);

  const c = cam(38);
  return {
    scene, camera: c,
    update(t) {
      apple.setPose({ y: bob(t, 2.8, 0.025), breath: Math.sin(t * 3.1) * 0.025 });
      lemon.setPose({ y: bob(t + 0.5, 2.8, 0.025), breath: Math.cos(t * 3.1) * 0.025 });
      const k = easeInOut(range(t, 0, 3.0));
      const s = shake(t, 0.45);
      place(
        c,
        [lerp(-3.4, 0.15, k) + s[0], lerp(5.4, 2.8, k) + s[1], lerp(7.6, 4.9, k)],
        [0.0, lerp(0.55, 0.95, k), 0.0]
      );
      return { dof: { focus: c.position.distanceTo(V(0, 0.9, 0)), aperture: 0.002, maxblur: 0.006 }, bloom: 0.35 };
    },
  };
}

// ============ SHOT 2: Slow-mo Garden Axe strike on AppleWarrior in Colosseum (3.0 -> 6.0 s) ============
function shot2({ makeStage }) {
  const scene = makeStage({ shadowSize: 6, sunDir: [-4, 9, 5], sun: 2.5 });
  const arena = makeArena('colosseum', { targetWidth: 24 });
  scene.add(arena);

  const apple = makeFruitWarrior('apple', { height: 1.45 });
  apple.root.position.set(0.72, 0.15, 0);
  apple.root.rotation.y = -Math.PI / 2;
  scene.add(apple.root);

  const lemon = makeFruitWarrior('lemon', { height: 1.45 });
  lemon.root.position.set(-0.78, 0.15, 0.05);
  lemon.root.rotation.y = Math.PI / 2;
  const axe = lemon.attachWeapon(gardenAxe({ length: 1.1 }), [0, 0.06, 0], [0.3, 0, -0.5]);
  scene.add(lemon.root);

  const hitMesh = apple.getHitMesh();
  const ripple = rippleOverlay(hitMesh);
  const sp = sparks(110, { speed: 1.9, spread: 1.3, gravity: -3.2, life: 0.85, size: 0.028, seed: 7, color: [1, 0.55, 0.18], dir: V(1, 0.4, 0.2) });
  sp.position.set(0.42, 0.85, 0.05);
  scene.add(sp);
  const flash = glowSprite(0xff8040, 0.45);
  flash.position.set(0.42, 0.85, 0.05);
  scene.add(flash);

  const TI = 1.65; // impact moment inside shot
  const c = cam(38);
  return {
    scene, camera: c,
    update(t) {
      const windup = easeInOut(range(t, 0.2, 1.1));
      const swing = easeOut(range(t, 1.1, TI));
      const follow = easeOut(range(t, TI, 2.9));

      lemon.setPose({
        y: bob(t, 3.0, 0.04) * (1 - swing),
        leanX: lerp(0, -0.22, windup) + lerp(0, 0.52, swing) - lerp(0, 0.22, follow),
        squash: 1 - 0.08 * swing + 0.06 * follow,
      });
      axe.rotation.set(0.15 + lerp(-0.55, 0.55, swing), 0, -0.85);

      const recoil = easeOut(range(t, TI, TI + 0.45));
      apple.setPose({
        y: recoil * 0.08,
        leanZ: -recoil * 0.26,
        squash: 1 - 0.18 * Math.sin(recoil * Math.PI),
        breath: Math.sin(t * 2.5) * 0.015,
      });

      const it = t - TI;
      sp.update(it);
      const rip = range(t, TI, TI + 1.1);
      ripple.material.uniforms.uCenter.value.set(-0.22, 0.0, 0.05);
      ripple.material.uniforms.uRadius.value = rip * 1.1;
      ripple.material.uniforms.uAmp.value = it >= 0 ? Math.max(0, 1 - rip) * 1.25 : 0;
      ripple.material.uniforms.uTime.value = Math.max(0, it);

      const f = it >= 0 && it < 0.3 ? Math.sin((it / 0.3) * Math.PI) : 0;
      flash.scale.setScalar(0.15 + f * 0.75);
      flash.material.opacity = f * 0.85;

      const k = easeInOut(range(t, 0, 3.0));
      const impShake = it >= 0 && it < 0.4 ? shake(t * 14, 2.6 * (1 - it / 0.4)) : shake(t, 0.4);
      place(
        c,
        [lerp(-0.35, 0.25, k) + impShake[0], lerp(1.35, 1.2, k) + impShake[1], lerp(6.2, 5.0, k)],
        [lerp(0.0, 0.15, k), 0.9, 0]
      );
      return { dof: { focus: c.position.distanceTo(V(0.1, 0.9, 0)), aperture: 0.0022, maxblur: 0.006 }, bloom: 0.55 };
    },
  };
}

// ============ SHOT 3: OpenField Orchard — Pear & Plum with Garden Arsenal (6.0 -> 9.0 s) ============
function shot3({ makeStage }) {
  const scene = makeStage({ shadowSize: 9, sunDir: [-5, 11, 6], sun: 2.3 });
  const field = makeArena('open_field', { targetWidth: 26 });
  scene.add(field);

  const treeSpecs = [
    ['apple', -3.8, -3.5, 4.0],
    ['lemon', 4.0, -3.2, 3.9],
    ['pear', -3.4, 2.8, 4.2],
    ['plum', 3.6, 2.6, 4.1],
  ];
  for (const [kind, x, z, h] of treeSpecs) {
    const tr = makeTree(kind, { height: h });
    tr.position.set(x, 0.12, z);
    scene.add(tr);
  }

  const pear = makeFruitWarrior('pear', { height: 1.5 });
  pear.root.position.set(-0.78, 0.14, 0.15);
  pear.root.rotation.y = 0.6;
  pear.attachWeapon(gardenShears({ length: 0.9 }), [0, 0.06, 0], [0.4, 0, -0.45]);
  scene.add(pear.root);

  const plum = makeFruitWarrior('plum', { height: 1.45 });
  plum.root.position.set(0.80, 0.14, -0.1);
  plum.root.rotation.y = -0.65;
  plum.attachWeapon(rake({ length: 1.15 }), [0, 0.04, 0], [0.3, 0, -0.4]);
  scene.add(plum.root);

  const wHoe = hoe({ length: 1.05 }); wHoe.position.set(-0.2, 0.16, 1.2); wHoe.rotation.set(Math.PI / 2, 0.4, 0.3); scene.add(wHoe);
  const wBottle = glassBottle({ length: 0.5 }); wBottle.position.set(0.32, 0.15, 1.05); scene.add(wBottle);

  const c = cam(38);
  return {
    scene, camera: c,
    update(t) {
      pear.setPose({ y: bob(t, 3.2, 0.05), leanZ: Math.sin(t * 2.2) * 0.08, breath: Math.sin(t * 3.0) * 0.02 });
      plum.setPose({ y: bob(t + 0.6, 3.2, 0.05), leanZ: -Math.sin(t * 2.2) * 0.08, breath: Math.cos(t * 3.0) * 0.02 });
      const k = easeInOut(range(t, 0, 3.0));
      const s = shake(t, 0.45);
      place(
        c,
        [lerp(-1.6, 1.5, k) + s[0], lerp(1.85, 1.55, k) + s[1], lerp(6.6, 5.8, k)],
        [0, 0.95, 0.1]
      );
      return { dof: { focus: c.position.distanceTo(V(0, 0.95, 0.1)), aperture: 0.0018, maxblur: 0.006 }, bloom: 0.35 };
    },
  };
}

// ============ SHOT 4: Slow-mo slice — Apple splits into Halved_0 (9.0 -> 12.0 s) ============
function shot4({ makeStage }) {
  const scene = makeStage({ shadowSize: 4, sunDir: [-3, 8, 5], sun: 2.5 });
  const arena = makeArena('colosseum', { targetWidth: 24 });
  scene.add(arena);

  const halved = makeHalvedFruit('apple', 0, { height: 1.45 });
  halved.root.position.set(0, 0.15, 0);
  scene.add(halved.root);

  const axe = gardenAxe({ length: 1.15 });
  scene.add(axe);

  const sp = sparks(140, { speed: 2.4, spread: 1.6, gravity: -2.8, life: 0.95, size: 0.032, seed: 19, color: [1, 0.85, 0.4], dir: V(0, 0.7, 0.4) });
  sp.position.set(0, 0.95, 0);
  scene.add(sp);

  const flash = glowSprite(0xfff0b0, 0.65);
  flash.position.set(0, 0.95, 0.15);
  scene.add(flash);

  const c = cam(36);
  return {
    scene, camera: c,
    update(t) {
      const slice = easeOut(range(t, 0.35, 2.4));
      halved.setSplit(slice * 0.28, slice * 0.18, 0);

      const pass = easeInOut(range(t, 0.0, 1.15));
      axe.position.set(lerp(-1.5, 1.7, pass), lerp(1.55, 0.55, pass), lerp(0.5, -0.35, pass));
      axe.rotation.set(0.3, 0.4, lerp(1.2, -1.5, pass));

      const it = t - 0.45;
      sp.update(it);
      const f = it >= 0 && it < 0.3 ? Math.sin((it / 0.3) * Math.PI) : 0;
      flash.scale.setScalar(0.2 + f * 0.9);
      flash.material.opacity = f * 0.9;

      const k = easeInOut(range(t, 0, 3.0));
      const s = shake(t * 3, it >= 0 && it < 0.45 ? 1.8 : 0.4);
      place(
        c,
        [lerp(-0.85, 0.85, k) + s[0], lerp(1.3, 1.4, k) + s[1], lerp(5.2, 5.5, k)],
        [0, 0.85, 0]
      );
      return { dof: { focus: c.position.distanceTo(V(0, 0.85, 0)), aperture: 0.0022, maxblur: 0.006 }, bloom: 0.6 };
    },
  };
}

// ============ SHOT 5: Payoff — All 4 Faction Generals & Squads in Staggered 2x2 Formation (12.0 -> 15.0 s) ============
function shot5({ makeStage }) {
  const scene = makeStage({ shadowSize: 10, sunDir: [-5, 10, 6], sun: 2.4 });
  const arena = makeArena('colosseum', { targetWidth: 24 });
  scene.add(arena);

  const roster = [
    ['apple', -1.25, 1.2, 0.25, 'stick', 'garden_axe'],
    ['lemon', 1.25, 1.2, -0.25, 'glass_bottle', 'garden_axe'],
    ['pear', -1.4, -1.5, 0.15, 'hoe', 'rake'],
    ['plum', 1.4, -1.5, -0.15, 'stick', 'garden_shears'],
  ];
  const squads = roster.map(([kind, x, z, ry, w, gw]) => {
    const sq = makeSquad(kind, {
      count: 2, columns: 2, spacing: 0.82,
      soldierHeight: 1.12, generalHeight: 1.48,
      weapon: w, generalWeapon: gw,
    });
    sq.root.position.set(x, 0.15, z);
    sq.root.rotation.y = ry;
    scene.add(sq.root);
    return sq;
  });

  const c = cam(40);
  return {
    scene, camera: c,
    update(t) {
      squads.forEach((sq, i) => {
        sq.setMarch(t + i * 0.4, { speed: 2.8, amp: 0.04, lean: 0.05 });
      });
      const k = easeInOut(range(t, 0, 3.0));
      const s = shake(t, 0.4);
      place(
        c,
        [lerp(-0.9, 0.9, k) + s[0], lerp(3.3, 2.9, k) + s[1], lerp(11.8, 10.6, k)],
        [0, 0.95, -0.15]
      );
      return { dof: { focus: c.position.distanceTo(V(0, 0.95, -0.15)), aperture: 0.0014, maxblur: 0.004 }, bloom: 0.4 };
    },
  };
}

export const SHOTS = [
  { start: 0.0, end: 3.0, build: shot1 },
  { start: 3.0, end: 6.0, build: shot2 },
  { start: 6.0, end: 9.0, build: shot3 },
  { start: 9.0, end: 12.0, build: shot4 },
  { start: 12.0, end: 15.0, build: shot5 },
];
