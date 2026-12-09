import * as THREE from 'three';
import {
  makeFruitWarrior,
  makeHalvedFruit,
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

export const DURATION = 24.0;

// [start, text, end?]
export const CAPTIONS = [
  [0.0, 'Across the'], [0.9, 'Fruit Kingdom'],
  [2.1, 'four warriors'], [3.2, 'battle for'], [4.0, 'the orchard'],
  [5.3, 'But if'], [6.0, 'Lemon swings'], [7.0, 'the Garden Axe'],
  [8.4, 'could Apple'], [9.3, 'survive'], [10.1, 'a direct hit'],
  [11.4, 'Each fighter'], [12.5, 'brings their own'], [13.5, 'garden weapon'],
  [14.8, 'With enough'], [15.7, 'momentum'], [16.5, 'even tough skin'], [17.6, 'splits in half'],
  [19.2, 'Four heroes'], [20.4, 'one arena'], [21.6, 'Fruit Wars', 23.6],
];

// [fadeInStart, fullStart, fullEnd, fadeOutEnd] to black
export const FADES = [[5.05, 5.22, 5.32, 5.48]];

function bob(t, freq = 2.6, amp = 0.03) {
  return Math.abs(Math.sin(t * freq)) * amp;
}

// ============ SHOT 1: WorldMap diorama sweep into the Colosseum ============
function shot1({ makeStage }) {
  const scene = makeStage({ shadowSize: 8, sunDir: [-5, 10, 6], sun: 2.4 });
  const map = makeWorldMap({ withRegions: true, targetWidth: 11 });
  scene.add(map);

  const apple = makeFruitWarrior('apple', { height: 0.75 });
  apple.root.position.set(-0.6, 0.72, 0.3);
  apple.root.rotation.y = 0.4;
  apple.attachWeapon(stick({ length: 0.55 }), [0, 0.1, 0], [0.2, 0, -0.3]);
  scene.add(apple.root);

  const lemon = makeFruitWarrior('lemon', { height: 0.75 });
  lemon.root.position.set(0.65, 0.72, -0.2);
  lemon.root.rotation.y = -2.4;
  lemon.attachWeapon(gardenAxe({ length: 0.65 }), [0, 0.1, 0], [0.2, 0, -0.3]);
  scene.add(lemon.root);

  const c = cam(36);
  return {
    scene, camera: c,
    update(t) {
      apple.setPose({ y: bob(t, 2.5, 0.025), breath: Math.sin(t * 3.1) * 0.025 });
      lemon.setPose({ y: bob(t + 0.5, 2.5, 0.025), breath: Math.cos(t * 3.1) * 0.025 });
      const k = easeInOut(range(t, 0, 5.2));
      const s = shake(t, 0.45);
      place(
        c,
        [lerp(-3.8, 0.1, k) + s[0], lerp(5.4, 2.5, k) + s[1], lerp(7.2, 4.1, k)],
        [lerp(0.0, 0.0, k), lerp(0.5, 1.0, k), lerp(0.0, 0.05, k)]
      );
      return { dof: { focus: c.position.distanceTo(V(0, 0.9, 0)), aperture: 0.0022, maxblur: 0.007 }, bloom: 0.35 };
    },
  };
}

// ============ SHOT 2: Slow-mo Garden Axe strike on AppleWarrior in Colosseum ============
function shot2({ makeStage }) {
  const scene = makeStage({ shadowSize: 6, sunDir: [-4, 9, 5], sun: 2.5 });
  const arena = makeArena('colosseum', { targetWidth: 24 });
  scene.add(arena);

  const apple = makeFruitWarrior('apple', { height: 1.45 });
  apple.root.position.set(0.85, 0.15, 0);
  apple.root.rotation.y = -Math.PI / 2;
  scene.add(apple.root);

  const lemon = makeFruitWarrior('lemon', { height: 1.45 });
  lemon.root.position.set(-0.95, 0.15, 0.1);
  lemon.root.rotation.y = Math.PI / 2;
  const axe = lemon.attachWeapon(gardenAxe({ length: 1.15 }), [0, 0.1, 0], [0.25, 0, -0.35]);
  scene.add(lemon.root);

  const hitMesh = apple.getHitMesh();
  const ripple = rippleOverlay(hitMesh);
  const sp = sparks(110, { speed: 1.9, spread: 1.3, gravity: -3.2, life: 0.85, size: 0.028, seed: 7, color: [1, 0.55, 0.18], dir: V(1, 0.4, 0.2) });
  sp.position.set(0.55, 0.85, 0.05);
  scene.add(sp);
  const flash = glowSprite(0xff8040, 0.45);
  flash.position.set(0.55, 0.85, 0.05);
  scene.add(flash);

  const TI = 3.2; // impact moment inside shot
  const c = cam(32);
  return {
    scene, camera: c,
    update(t) {
      const windup = easeInOut(range(t, 0.4, 2.2));
      const swing = easeOut(range(t, 2.2, TI));
      const follow = easeOut(range(t, TI, 5.6));

      lemon.setPose({
        y: bob(t, 3.0, 0.04) * (1 - swing),
        leanX: lerp(0, -0.22, windup) + lerp(0, 0.55, swing) - lerp(0, 0.25, follow),
        squash: 1 - 0.08 * swing + 0.06 * follow,
      });
      axe.rotation.set(0.25 + lerp(-0.8, 1.35, swing), 0, -0.35);

      const recoil = easeOut(range(t, TI, TI + 0.5));
      apple.setPose({
        y: recoil * 0.08,
        leanZ: -recoil * 0.28,
        squash: 1 - 0.18 * Math.sin(recoil * Math.PI),
        breath: Math.sin(t * 2.5) * 0.015,
      });

      const it = t - TI;
      sp.update(it);
      const rip = range(t, TI, TI + 1.4);
      ripple.material.uniforms.uCenter.value.set(-0.22, 0.0, 0.05);
      ripple.material.uniforms.uRadius.value = rip * 1.1;
      ripple.material.uniforms.uAmp.value = it >= 0 ? Math.max(0, 1 - rip) * 1.25 : 0;
      ripple.material.uniforms.uTime.value = Math.max(0, it);

      const f = it >= 0 && it < 0.35 ? Math.sin((it / 0.35) * Math.PI) : 0;
      flash.scale.setScalar(0.15 + f * 0.75);
      flash.material.opacity = f * 0.85;

      const k = easeInOut(range(t, 0, 5.8));
      const impShake = it >= 0 && it < 0.45 ? shake(t * 14, 2.8 * (1 - it / 0.45)) : shake(t, 0.4);
      place(
        c,
        [lerp(-0.4, 0.35, k) + impShake[0], lerp(1.25, 1.1, k) + impShake[1], lerp(4.8, 3.6, k)],
        [lerp(0.0, 0.3, k), lerp(0.95, 0.9, k), 0]
      );
      return { dof: { focus: c.position.distanceTo(V(0.3, 0.9, 0)), aperture: 0.0025, maxblur: 0.007 }, bloom: 0.55 };
    },
  };
}

// ============ SHOT 3: OpenField Orchard — Pear & Plum with Garden Arsenal ============
function shot3({ makeStage }) {
  const scene = makeStage({ shadowSize: 9, sunDir: [-5, 11, 6], sun: 2.3 });
  const field = makeArena('open_field', { targetWidth: 26 });
  scene.add(field);

  const treeSpecs = [
    ['apple', -4.2, -3.5, 4.0],
    ['lemon', 4.4, -3.2, 3.9],
    ['pear', -3.6, 2.8, 4.2],
    ['plum', 3.8, 2.6, 4.1],
  ];
  for (const [kind, x, z, h] of treeSpecs) {
    const tr = makeTree(kind, { height: h });
    tr.position.set(x, 0.12, z);
    scene.add(tr);
  }

  const pear = makeFruitWarrior('pear', { height: 1.5 });
  pear.root.position.set(-1.1, 0.14, 0.2);
  pear.root.rotation.y = 0.75;
  pear.attachWeapon(gardenShears({ length: 0.95 }), [0, 0.15, 0], [0.4, 0, -0.25]);
  scene.add(pear.root);

  const plum = makeFruitWarrior('plum', { height: 1.45 });
  plum.root.position.set(1.15, 0.14, -0.15);
  plum.root.rotation.y = -0.85;
  plum.attachWeapon(rake({ length: 1.25 }), [0, 0.12, 0], [0.25, 0, -0.2]);
  scene.add(plum.root);

  // Additional weapons showcased on the orchard grass
  const wHoe = hoe({ length: 1.1 }); wHoe.position.set(-0.2, 0.16, 1.3); wHoe.rotation.set(Math.PI / 2, 0.4, 0.3); scene.add(wHoe);
  const wBottle = glassBottle({ length: 0.5 }); wBottle.position.set(0.35, 0.15, 1.15); scene.add(wBottle);

  const c = cam(38);
  return {
    scene, camera: c,
    update(t) {
      pear.setPose({ y: bob(t, 3.2, 0.05), leanZ: Math.sin(t * 2.2) * 0.08, breath: Math.sin(t * 3.0) * 0.02 });
      plum.setPose({ y: bob(t + 0.6, 3.2, 0.05), leanZ: -Math.sin(t * 2.2) * 0.08, breath: Math.cos(t * 3.0) * 0.02 });
      const k = easeInOut(range(t, 0, 3.6));
      const s = shake(t, 0.5);
      place(
        c,
        [lerp(-2.2, 2.1, k) + s[0], lerp(1.75, 1.45, k) + s[1], lerp(5.4, 4.7, k)],
        [0, 0.95, 0.15]
      );
      return { dof: { focus: c.position.distanceTo(V(0, 0.95, 0.1)), aperture: 0.002, maxblur: 0.006 }, bloom: 0.35 };
    },
  };
}

// ============ SHOT 4: Slow-mo slice — Apple splits into Halved_0 ============
function shot4({ makeStage }) {
  const scene = makeStage({ shadowSize: 4, sunDir: [-3, 8, 5], sun: 2.5 });
  const arena = makeArena('colosseum', { targetWidth: 24 });
  scene.add(arena);

  const halved = makeHalvedFruit('apple', 0, { height: 1.45 });
  halved.root.position.set(0, 0.15, 0);
  scene.add(halved.root);

  const axe = gardenAxe({ length: 1.2 });
  scene.add(axe);

  const sp = sparks(140, { speed: 2.4, spread: 1.6, gravity: -2.8, life: 0.95, size: 0.032, seed: 19, color: [1, 0.85, 0.4], dir: V(0, 0.7, 0.4) });
  sp.position.set(0, 0.95, 0);
  scene.add(sp);

  const flash = glowSprite(0xfff0b0, 0.65);
  flash.position.set(0, 0.95, 0.15);
  scene.add(flash);

  const c = cam(32);
  return {
    scene, camera: c,
    update(t) {
      const slice = easeOut(range(t, 0.45, 3.4));
      halved.setSplit(slice * 0.42, slice * 0.35, slice * 0.06);

      const pass = easeInOut(range(t, 0.0, 1.5));
      axe.position.set(lerp(-1.4, 1.6, pass), lerp(1.5, 0.55, pass), lerp(0.5, -0.35, pass));
      axe.rotation.set(0.3, 0.4, lerp(1.2, -1.5, pass));

      const it = t - 0.55;
      sp.update(it);
      const f = it >= 0 && it < 0.3 ? Math.sin((it / 0.3) * Math.PI) : 0;
      flash.scale.setScalar(0.2 + f * 0.9);
      flash.material.opacity = f * 0.9;

      const k = easeInOut(range(t, 0, 4.2));
      const s = shake(t * 3, it >= 0 && it < 0.5 ? 2.0 : 0.45);
      place(
        c,
        [lerp(-0.9, 0.9, k) + s[0], lerp(1.15, 1.25, k) + s[1], lerp(3.4, 3.8, k)],
        [0, 0.85, 0]
      );
      return { dof: { focus: c.position.distanceTo(V(0, 0.85, 0)), aperture: 0.0028, maxblur: 0.008 }, bloom: 0.6 };
    },
  };
}

// ============ SHOT 5: Payoff — All 4 Fruit Warriors in the Colosseum ============
function shot5({ makeStage }) {
  const scene = makeStage({ shadowSize: 8, sunDir: [-5, 10, 6], sun: 2.4 });
  const arena = makeArena('colosseum', { targetWidth: 24 });
  scene.add(arena);

  const roster = [
    ['apple', -1.65, 0.25, 0.25, stick({ length: 1.0 })],
    ['lemon', -0.55, -0.15, 0.08, gardenAxe({ length: 1.1 })],
    ['pear', 0.55, -0.15, -0.08, gardenShears({ length: 0.95 })],
    ['plum', 1.65, 0.25, -0.25, rake({ length: 1.15 })],
  ];
  const heroes = roster.map(([kind, x, z, ry, w]) => {
    const h = makeFruitWarrior(kind, { height: 1.4 });
    h.root.position.set(x, 0.15, z);
    h.root.rotation.y = ry;
    h.attachWeapon(w, [0, 0.1, 0], [0.2, 0, -0.25]);
    scene.add(h.root);
    return h;
  });

  const c = cam(38);
  return {
    scene, camera: c,
    update(t) {
      heroes.forEach((h, i) => {
        h.setPose({
          y: bob(t + i * 0.45, 3.0, 0.045),
          breath: Math.sin(t * 3.2 + i) * 0.025,
          leanZ: Math.sin(t * 1.8 + i) * 0.05,
        });
      });
      const k = easeInOut(range(t, 0, 5.2));
      const s = shake(t, 0.4);
      place(
        c,
        [lerp(-1.4, 1.4, k) + s[0], lerp(1.55, 1.8, k) + s[1], lerp(6.8, 7.6, k)],
        [0, 0.95, 0]
      );
      return { dof: { focus: c.position.distanceTo(V(0, 0.95, 0)), aperture: 0.0018, maxblur: 0.005 }, bloom: 0.4 };
    },
  };
}

export const SHOTS = [
  { start: 0.0, end: 5.25, build: shot1 },
  { start: 5.25, end: 11.2, build: shot2 },
  { start: 11.2, end: 14.9, build: shot3 },
  { start: 14.9, end: 19.1, build: shot4 },
  { start: 19.1, end: 24.0, build: shot5 },
];
