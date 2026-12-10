import * as THREE from 'three';
import {
  makeFruitWarrior,
  makeSliceableWarrior,
  makeSquad,
  makeArena,
  makeTree,
  makeDonkey,
  resolveCollisions,
  wheelbarrow,
  wateringCan,
  clayPot,
  compostCrate,
  gardenHose,
  gardenAxe,
  gardenShears,
  glassBottle,
  glowSprite,
  sparks,
  juiceSplash,
} from './props.js';
import { lerp, easeOut, easeInOut, range, V, cam, place, shake, impactShake, timeWarp } from './anim.js';

export const REQUIRED_ASSETS = [
  'apple', 'lemon', 'pear', 'plum', 'donkey',
  'lemon_halved_1',
  'garden_axe', 'garden_shears', 'glass_bottle', 'hoe', 'rake', 'stick',
  'garden_beds', 'orchard_courtyard', 'berry_meadow',
  'wheelbarrow', 'watering_can', 'clay_pot', 'compost_crate', 'garden_hose',
  'apple_tree', 'lemon_tree', 'pear_tree', 'plum_tree',
];

export const DURATION = 18.0;

// [start, text, end?]
export const CAPTIONS = [
  [0.0, 'Across the'], [0.65, 'Garden'], [1.3, 'four fruit armies'], [2.1, 'march to war'],
  [2.9, 'Twenty two warriors'], [3.9, 'charge the'], [4.8, 'Open Field'],
  [6.1, 'But when'], [6.8, 'Lemon General'], [7.6, 'leaps in'], [8.4, 'heavy steel hits'],
  [9.3, 'Pear and Plum'], [10.3, 'spring a flank'], [11.2, 'ambush'],
  [12.3, 'One clean'], [13.1, 'slow-mo axe'], [14.0, 'splits the raider'],
  [15.3, 'Four legions'], [16.2, 'one Garden'], [17.0, 'Fruit Wars', 17.85],
];

// [fadeInStart, fullStart, fullEnd, fadeOutEnd] to black
export const FADES = [[5.85, 5.98, 6.04, 6.18]];

// ============ SHOT 1: Four-Faction Garden Establishing March (0.0 -> 2.8 s) — 16 warriors on Berry Meadow ============
function shot1({ makeStage }) {
  const scene = makeStage({ shadowSize: 13, sunDir: [-5, 11, 6], sun: 2.45 });
  const field = makeArena('berry_meadow', { targetWidth: 30 });
  scene.add(field);

  for (const [kind, x, z, h] of [
    ['apple', -10.5, -5.2, 4.6],
    ['lemon', 10.2, -5.0, 4.5],
    ['pear', -9.2, 4.5, 4.4],
    ['plum', 9.2, 4.5, 4.4],
  ]) {
    const tr = makeTree(kind, { height: h });
    tr.position.set(x, field.surfaceY(x, z), z);
    scene.add(tr);
  }

  const wb1 = wheelbarrow({ height: 0.95 }).placeOn(field, -4.9, 3.6, 0.5);
  const wc1 = wateringCan({ height: 0.65 }).placeOn(field, 4.9, 3.5, -0.7);
  const cp1 = clayPot({ height: 0.72 }).placeOn(field, 4.6, -3.9, 0.2);
  wb1.userData.collisionFixed = wc1.userData.collisionFixed = cp1.userData.collisionFixed = true;
  scene.add(wb1, wc1, cp1);

  const squads = [
    { sq: makeSquad('apple', { count: 3, columns: 3, spacing: 1.24, soldierHeight: 1.15, generalHeight: 1.50, weapon: 'stick', generalWeapon: 'garden_axe', seed: 1 }), base: [-3.4, 0.6], head: Math.PI / 2 },
    { sq: makeSquad('lemon', { count: 3, columns: 3, spacing: 1.24, soldierHeight: 1.15, generalHeight: 1.50, weapon: 'glass_bottle', generalWeapon: 'garden_axe', seed: 2 }), base: [3.4, -0.4], head: -Math.PI / 2 },
    { sq: makeSquad('pear',  { count: 3, columns: 3, spacing: 1.24, soldierHeight: 1.15, generalHeight: 1.50, weapon: 'hoe', generalWeapon: 'rake', seed: 3 }), base: [-0.9, -3.2], head: 0.14 },
    { sq: makeSquad('plum',  { count: 3, columns: 3, spacing: 1.24, soldierHeight: 1.15, generalHeight: 1.50, weapon: 'garden_shears', generalWeapon: 'garden_shears', seed: 4 }), base: [0.9, 2.8], head: Math.PI - 0.14 },
  ];
  squads.forEach(s => scene.add(s.sq.root));

  const c = cam(48);
  return {
    scene, camera: c,
    update(t) {
      squads.forEach((s, i) => {
        s.sq.updateBattle(t + i * 0.15, {
          mode: 'charge',
          terrain: field,
          basePos: s.base,
          heading: s.head,
          advanceSpeed: 0.35,
          maxDist: 0.75,
        });
      });
      resolveCollisions([...squads.map(s => s.sq), wb1, wc1, cp1], { terrain: field, padding: 0.18 });
      const k = easeInOut(range(t, 0, 2.8));
      const s = shake(t, 0.55);
      place(
        c,
        [lerp(-2.8, 0.5, k) + s[0], lerp(5.4, 2.9, k) + s[1], lerp(10.8, 8.2, k)],
        [0, lerp(0.85, 0.95, k), -1.2]
      );
      return { dof: { focus: c.position.distanceTo(V(0, 0.9, -0.8)), aperture: 0.0014, maxblur: 0.004 }, bloom: 0.35 };
    },
  };
}

// ============ SHOT 2: Massive Sunny Garden Beds Charge (2.8 -> 6.0 s) — 22 warriors charging ============
function shot2({ makeStage }) {
  const scene = makeStage({ shadowSize: 14, sunDir: [-6, 12, 7], sun: 2.4 });
  const field = makeArena('garden_beds', { targetWidth: 30 });
  scene.add(field);

  const treeSpecs = [
    ['apple', -7.4, -10.0, 4.6],
    ['lemon', 7.4, -10.0, 4.5],
    ['pear', -10.8, 4.6, 4.4],
    ['plum', 10.8, 4.6, 4.4],
  ];
  for (const [kind, x, z, h] of treeSpecs) {
    const tr = makeTree(kind, { height: h });
    tr.position.set(x, field.surfaceY(x, z), z);
    scene.add(tr);
  }

  const wb = wheelbarrow({ height: 0.95 }).placeOn(field, -4.45, -3.75, 0.55);
  const wc = wateringCan({ height: 0.65 }).placeOn(field, 4.35, -3.65, -0.8);
  const cp = clayPot({ height: 0.70 }).placeOn(field, 2.45, -4.65, 0.2);
  wb.userData.collisionFixed = wc.userData.collisionFixed = cp.userData.collisionFixed = true;
  scene.add(wb, wc, cp);

  const appleArmy = makeSquad('apple', {
    count: 8, columns: 4, spacing: 1.26,
    soldierHeight: 1.20, generalHeight: 1.56,
    weapon: 'stick', generalWeapon: 'garden_axe', seed: 5,
  });
  const lemonArmy = makeSquad('lemon', {
    count: 8, columns: 4, spacing: 1.26,
    soldierHeight: 1.20, generalHeight: 1.56,
    weapon: 'garden_shears', generalWeapon: 'garden_axe', seed: 9,
  });
  scene.add(appleArmy.root, lemonArmy.root);

  const donkey = makeDonkey({ height: 2.45 });
  scene.add(donkey.root);

  const c = cam(46);
  return {
    scene, camera: c,
    update(t) {
      appleArmy.updateBattle(t, {
        mode: 'charge', terrain: field,
        basePos: [-3.75, 0.25], heading: Math.PI / 2, advanceSpeed: 0.95, maxDist: 1.60,
      });
      lemonArmy.updateBattle(t, {
        mode: 'charge', terrain: field,
        basePos: [3.75, -0.25], heading: -Math.PI / 2, advanceSpeed: 0.95, maxDist: 1.60,
      });

      const k = easeInOut(range(t, 0, 3.2));
      donkey.watch(t, {
        terrain: field,
        x: -1.45,
        z: -5.0,
        lookAt: [lerp(-0.8, 0.4, k), 0.9, 0.0],
        bodyOffsetYaw: -0.25,
        seed: 2,
      });
      resolveCollisions([appleArmy, lemonArmy, donkey, wb, wc, cp], { terrain: field, padding: 0.16 });
      const s = shake(t * 2.4, 1.2);
      place(
        c,
        [lerp(-2.4, 0.8, k) + s[0], lerp(2.35, 1.45, k) + s[1], lerp(10.4, 7.6, k)],
        [0, lerp(0.85, 0.78, k), 0]
      );
      return { dof: { focus: c.position.distanceTo(V(0, 0.85, 0)), aperture: 0.0016, maxblur: 0.005 }, bloom: 0.35 };
    },
  };
}

// ============ SHOT 3: Frontline Clash in Orchard Courtyard (6.0 -> 9.2 s) ============
function shot3({ makeStage }) {
  const scene = makeStage({ shadowSize: 10, sunDir: [-4, 10, 6], sun: 2.5 });
  const arena = makeArena('orchard_courtyard', { targetWidth: 30 });
  scene.add(arena);

  for (const [kind, x, z, h] of [['apple', -6.8, -10.4, 4.5], ['lemon', 6.8, -10.4, 4.4]]) {
    const tr = makeTree(kind, { height: h });
    tr.position.set(x, arena.surfaceY(x, z), z);
    scene.add(tr);
  }
  scene.add(clayPot({ height: 0.72 }).placeOn(arena, -3.8, -3.8, 0.4));
  scene.add(compostCrate({ height: 0.85 }).placeOn(arena, 3.9, -3.6, -0.35));

  // Background clashing squads
  const bgApple = makeSquad('apple', { count: 5, columns: 3, spacing: 1.28, soldierHeight: 1.2, generalHeight: 1.45, weapon: 'stick', seed: 11 });
  const bgLemon = makeSquad('lemon', { count: 5, columns: 3, spacing: 1.28, soldierHeight: 1.2, generalHeight: 1.45, weapon: 'garden_shears', seed: 12 });
  scene.add(bgApple.root, bgLemon.root);

  // Foreground generals duel
  const appleGen = makeFruitWarrior('apple', { height: 1.62 });
  appleGen.placeOn(arena, 0.78, 0.35, -Math.PI / 2);
  appleGen.attachWeapon(gardenAxe({ scale: 1.06 }));
  scene.add(appleGen.root);

  const lemonGen = makeFruitWarrior('lemon', { height: 1.62 });
  lemonGen.placeOn(arena, -1.55, 0.35, Math.PI / 2);
  lemonGen.attachWeapon(gardenAxe({ scale: 1.06 }));
  scene.add(lemonGen.root);

  const sp = sparks(130, { speed: 2.5, spread: 1.5, gravity: -4.0, life: 0.85, size: 0.032, seed: 7, color: [1, 0.6, 0.2], dir: V(1, 0.5, 0.2) });
  sp.position.set(0.18, 0.95, 0.38);
  scene.add(sp);

  const juice = juiceSplash('apple', 75, { speed: 2.3, spread: 1.4, gravity: -6.8, life: 0.78, size: 0.044, seed: 17 });
  juice.position.set(0.18, 0.95, 0.35);
  scene.add(juice);

  const flash = glowSprite(0xff9a44, 0.55);
  flash.position.set(0.18, 0.95, 0.42);
  scene.add(flash);

  const TI = 1.28;
  const c = cam(44);
  return {
    scene, camera: c,
    update(t) {
      const wt = timeWarp(t, 1.12, 2.25, 0.24);

      bgApple.updateBattle(wt, { mode: 'clash', terrain: arena, basePos: [-2.15, -2.65], heading: Math.PI / 2 });
      bgLemon.updateBattle(wt, { mode: 'clash', terrain: arena, basePos: [2.15, -2.65], heading: -Math.PI / 2 });

      // Lemon General leaps then unleashes SwingHeavy hitting around wt = TI
      const leapK = easeInOut(range(wt, 0.0, 0.82));
      const lx = lerp(-1.55, -0.58, leapK);
      lemonGen.placeOn(arena, lx, 0.35, Math.PI / 2);
      if (wt < 0.62) {
        lemonGen.animate('Jump', wt, { speed: 1.0, loop: false });
      } else {
        const b = range(wt, 0.62, 0.80);
        lemonGen.animate('SwingHeavy', wt - 0.62, { speed: 1.18, loop: false, blendFrom: 'Jump', blend: b });
      }

      // Apple General braces then takes Hit
      if (wt < TI - 0.1) {
        appleGen.animate('Idle', wt, { speed: 1.2, loop: true });
        appleGen.placeOn(arena, 0.78, 0.35, -Math.PI / 2);
      } else {
        appleGen.animate('Hit', wt - (TI - 0.1), { speed: 1.0, loop: false });
        const push = easeOut(range(wt, TI, TI + 0.4)) * 0.28;
        appleGen.placeOn(arena, 0.78 + push, 0.35, -Math.PI / 2);
      }

      resolveCollisions([appleGen, lemonGen, bgApple, bgLemon], { terrain: arena, padding: 0.18 });

      const it = wt - TI;
      sp.update(it);
      juice.update(it);

      const f = it >= 0 && it < 0.28 ? Math.sin((it / 0.28) * Math.PI) : 0;
      flash.scale.setScalar(0.18 + f * 0.85);
      flash.material.opacity = f * 0.92;

      const k = easeInOut(range(t, 0, 3.2));
      const imp = impactShake(wt, TI, 3.2, 7.0);
      const drift = shake(t, 0.45);
      place(
        c,
        [lerp(-0.25, 0.25, k) + imp[0] + drift[0], lerp(1.22, 1.05, k) + imp[1] + drift[1], lerp(7.3, 6.4, k) + imp[2]],
        [lerp(0.0, 0.22, k), 0.88, 0.25]
      );
      return { dof: { focus: c.position.distanceTo(V(0.15, 0.9, 0.35)), aperture: 0.002, maxblur: 0.006 }, bloom: 0.6 };
    },
  };
}

// ============ SHOT 4: Pear & Plum Flank Ambush in Berry Meadow (9.2 -> 12.2 s) — 16 warriors ============
function shot4({ makeStage }) {
  const scene = makeStage({ shadowSize: 12, sunDir: [-5, 11, 6], sun: 2.4 });
  const field = makeArena('berry_meadow', { targetWidth: 30 });
  scene.add(field);

  for (const [kind, x, z, h] of [['pear', -10.4, -4.5, 4.4], ['plum', 9.2, -4.5, 4.3], ['apple', -8.8, 4.4, 4.2]]) {
    const tr = makeTree(kind, { height: h });
    tr.position.set(x, field.surfaceY(x, z), z);
    scene.add(tr);
  }
  const wc4 = wateringCan({ height: 0.65 }).placeOn(field, -5.2, 3.4, 0.6);
  const cc4 = compostCrate({ height: 0.85 }).placeOn(field, 5.4, 3.4, -0.45);
  const gh4 = gardenHose({ height: 0.55 }).placeOn(field, -4.2, -3.8, 0.3);
  wc4.userData.collisionFixed = cc4.userData.collisionFixed = gh4.userData.collisionFixed = true;
  scene.add(wc4, cc4, gh4);

  const pearSq = makeSquad('pear', { count: 6, columns: 3, spacing: 1.46, soldierHeight: 1.24, generalHeight: 1.58, weapon: 'hoe', generalWeapon: 'rake', seed: 14 });
  const plumSq = makeSquad('plum', { count: 6, columns: 3, spacing: 1.46, soldierHeight: 1.24, generalHeight: 1.58, weapon: 'garden_shears', generalWeapon: 'garden_shears', seed: 15 });
  scene.add(pearSq.root, plumSq.root);

  // Foreground Lemon raider armed with a bottle, knocked down by Pear's Rake
  const lemonTarget = makeFruitWarrior('lemon', { height: 1.4 });
  lemonTarget.placeOn(field, 0.0, 2.05, 0.35);
  lemonTarget.attachWeapon(glassBottle());
  scene.add(lemonTarget.root);

  const sp = sparks(90, { speed: 2.1, spread: 1.4, gravity: -4.2, life: 0.72, size: 0.028, seed: 13, color: [1, 0.85, 0.35], dir: V(0, 0.5, 0.4) });
  sp.position.set(0.0, 0.78, 2.05);
  scene.add(sp);

  const juice = juiceSplash('lemon', 65, { speed: 2.0, spread: 1.3, gravity: -6.5, life: 0.75, size: 0.04, seed: 23 });
  juice.position.set(0.0, 0.78, 2.05);
  scene.add(juice);

  const flash = glowSprite(0xfff099, 0.45);
  flash.position.set(0.0, 0.78, 2.1);
  scene.add(flash);

  const donkey = makeDonkey({ height: 2.45 });
  scene.add(donkey.root);

  const c = cam(44);
  return {
    scene, camera: c,
    update(t) {
      pearSq.updateBattle(t, { mode: 'clash', terrain: field, basePos: [-2.45, -0.35], heading: 0.85, clashTime: 0.55 });
      plumSq.updateBattle(t, { mode: 'charge', terrain: field, basePos: [3.65, -0.65], heading: -0.95, advanceSpeed: 0.65, maxDist: 1.25 });

      if (t < 1.15) {
        lemonTarget.animate('Hit', t, { speed: 1.15, loop: false });
      } else {
        const b = range(t, 1.15, 1.35);
        lemonTarget.animate('Flail', t - 1.15, { speed: 1.3, loop: true, blendFrom: 'Hit', blend: b });
      }
      lemonTarget.placeOn(field, 0.0, 2.05, 0.35);

      const it = t - 1.25;
      sp.update(it);
      juice.update(it);
      const f = it >= 0 && it < 0.24 ? Math.sin((it / 0.24) * Math.PI) : 0;
      flash.scale.setScalar(0.14 + f * 0.65);
      flash.material.opacity = f * 0.85;

      donkey.watch(t, {
        terrain: field,
        x: 1.15,
        z: -4.6,
        lookAt: [0.0, 0.9, 2.05],
        bodyOffsetYaw: 0.30,
        reactTime: 1.25,
        seed: 4,
      });

      resolveCollisions([pearSq, plumSq, lemonTarget, donkey, wc4, cc4, gh4], { terrain: field, padding: 0.20 });

      const k = easeInOut(range(t, 0, 3.0));
      const imp = impactShake(t, 1.25, 2.2, 7.5);
      const s = shake(t, 0.5);
      place(
        c,
        [lerp(-1.05, 1.05, k) + imp[0] + s[0], lerp(2.05, 1.65, k) + imp[1] + s[1], lerp(10.3, 8.9, k)],
        [0, 0.85, 0.35]
      );
      return { dof: { focus: c.position.distanceTo(V(0, 0.85, 0.3)), aperture: 0.0018, maxblur: 0.005 }, bloom: 0.35 };
    },
  };
}

// ============ SHOT 5: Bullet-Time Warrior Slice in Orchard Courtyard (12.2 -> 15.2 s) ============
function shot5({ makeStage }) {
  const scene = makeStage({ shadowSize: 9, sunDir: [-3, 9, 5], sun: 2.5 });
  const arena = makeArena('orchard_courtyard', { targetWidth: 30 });
  scene.add(arena);

  scene.add(clayPot({ height: 0.72 }).placeOn(arena, -3.4, -2.8, 0.3));
  scene.add(wheelbarrow({ height: 0.95 }).placeOn(arena, 3.6, -2.5, -0.65));

  const donkey = makeDonkey({ height: 2.40 });
  scene.add(donkey.root);

  // Apple General strides in and cleaves Lemon Raider cleanly in two
  const attacker = makeFruitWarrior('apple', { height: 1.58 });
  attacker.placeOn(arena, -1.65, 0.0, Math.PI / 2);
  attacker.attachWeapon(gardenAxe({ scale: 1.08 }));
  scene.add(attacker.root);

  const victim = makeSliceableWarrior('lemon', { variant: 1, height: 1.45, weapon: 'garden_shears', weaponScale: 1.0 });
  victim.placeOn(arena, 0.65, 0.0, -0.35);
  scene.add(victim.root);

  const juice = juiceSplash('lemon', 100, { speed: 2.9, spread: 1.5, gravity: -7.2, life: 0.9, size: 0.052, seed: 29 });
  juice.position.set(0.65, 0.85, 0.0);
  scene.add(juice);

  const sp = sparks(110, { speed: 2.4, spread: 1.6, gravity: -4.0, life: 0.85, size: 0.032, seed: 19, color: [1, 0.85, 0.35], dir: V(0.5, 0.7, 0.3) });
  sp.position.set(0.65, 0.85, 0.05);
  scene.add(sp);

  const flash = glowSprite(0xfff4b0, 0.65);
  flash.position.set(0.65, 0.85, 0.2);
  scene.add(flash);

  const TI = 1.05;
  const c = cam(44);
  return {
    scene, camera: c,
    update(t) {
      const wt = timeWarp(t, 0.85, 2.05, 0.22);

      // Attacker strides forward then delivers SwingHeavy landing cleanly at wt = TI
      const stepK = easeInOut(range(wt, 0.0, 0.88));
      attacker.placeOn(arena, lerp(-1.65, -0.66, stepK), 0.0, Math.PI / 2);
      if (wt < 0.25) {
        attacker.animate('Walk', wt, { speed: 1.8, loop: true });
      } else {
        const b = range(wt, 0.25, 0.42);
        attacker.animate('SwingHeavy', wt - 0.25, { speed: 1.0, loop: false, blendFrom: 'Walk', blend: b });
      }

      // Victim swaps seamlessly from animated warrior -> two solid tumbling halves flying +X away from attacker
      victim.placeOn(arena, 0.65, 0.0, -0.35);
      victim.updateSlice(wt, TI, {
        preClip: 'Idle', hitClip: 'Hit', hitPreLead: 0.2,
        speed: 1.15, upSpeed: 1.35, gravity: 7.2, spin: 2.4,
        splitDirs: [[0.75, 0.50, 0.35], [1.08, 0.82, -0.25]],
      });

      donkey.watch(wt, {
        terrain: arena,
        x: -0.05,
        z: -4.8,
        lookAt: [0.65, 0.85, 0.0],
        bodyOffsetYaw: -0.20,
        reactTime: TI,
        seed: 5,
      });

      resolveCollisions([attacker, victim, donkey], { terrain: arena, padding: 0.24 });

      const it = wt - TI;
      juice.update(it);
      sp.update(it);

      const f = it >= 0 && it < 0.25 ? Math.sin((it / 0.25) * Math.PI) : 0;
      flash.scale.setScalar(0.18 + f * 0.9);
      flash.material.opacity = f * 0.9;

      const k = easeInOut(range(t, 0, 3.0));
      const imp = impactShake(wt, TI, 3.4, 6.5);
      const s = shake(t * 2, 0.45);
      place(
        c,
        [lerp(-0.55, 0.65, k) + imp[0] + s[0], lerp(1.22, 1.18, k) + imp[1] + s[1], lerp(6.8, 6.3, k)],
        [0.22, 0.85, 0]
      );
      return { dof: { focus: c.position.distanceTo(V(0.12, 0.8, 0)), aperture: 0.0016, maxblur: 0.0042 }, bloom: 0.58 };
    },
  };
}

// ============ SHOT 6: Grand 4-Legion Orchard Courtyard Rally (15.2 -> 18.0 s) — 28 warriors ============
function shot6({ makeStage }) {
  const scene = makeStage({ shadowSize: 14, sunDir: [-6, 12, 7], sun: 2.45 });
  const arena = makeArena('orchard_courtyard', { targetWidth: 30 });
  scene.add(arena);

  for (const [kind, x, z, h] of [
    ['apple', -7.2, -9.8, 4.6],
    ['lemon', 7.2, -9.8, 4.5],
    ['pear', -7.2, 4.2, 4.4],
    ['plum', 7.2, 4.2, 4.4],
  ]) {
    const tr = makeTree(kind, { height: h });
    tr.position.set(x, arena.surfaceY(x, z), z);
    scene.add(tr);
  }
  scene.add(wheelbarrow({ height: 0.95 }).placeOn(arena, -5.6, -3.2, 0.5));
  scene.add(wateringCan({ height: 0.65 }).placeOn(arena, 5.4, -3.4, -0.7));
  scene.add(clayPot({ height: 0.72 }).placeOn(arena, -5.3, 3.2, 0.2));
  scene.add(compostCrate({ height: 0.85 }).placeOn(arena, 5.5, 3.0, -0.4));

  const roster = [
    { kind: 'apple', base: [-2.25, 1.65], head: 0.18, w: 'stick', gw: 'garden_axe', seed: 21 },
    { kind: 'lemon', base: [2.25, 1.65], head: -0.18, w: 'glass_bottle', gw: 'garden_axe', seed: 22 },
    { kind: 'pear',  base: [-2.45, -2.85], head: 0.12, w: 'hoe', gw: 'rake', seed: 23 },
    { kind: 'plum',  base: [2.45, -2.85], head: -0.12, w: 'stick', gw: 'garden_shears', seed: 24 },
  ];
  const squads = roster.map(r => {
    const sq = makeSquad(r.kind, {
      count: 6, columns: 3, spacing: 1.25,
      soldierHeight: 1.14, generalHeight: 1.54,
      weapon: r.w, generalWeapon: r.gw, seed: r.seed,
    });
    scene.add(sq.root);
    return { ...r, sq };
  });

  const c = cam(50);
  return {
    scene, camera: c,
    update(t) {
      squads.forEach((s, i) => {
        s.sq.updateBattle(t + i * 0.25, { mode: 'rally', terrain: arena, basePos: s.base, heading: s.head });
      });
      resolveCollisions(squads.map(s => s.sq), { terrain: arena, padding: 0.22 });
      const k = easeInOut(range(t, 0, 2.8));
      const s = shake(t, 0.55);
      place(
        c,
        [lerp(-0.85, 0.85, k) + s[0], lerp(2.55, 2.85, k) + s[1], lerp(10.8, 9.8, k)],
        [0, 0.92, -0.35]
      );
      return { dof: { focus: c.position.distanceTo(V(0, 0.95, -0.2)), aperture: 0.0014, maxblur: 0.004 }, bloom: 0.4 };
    },
  };
}

export const SHOTS = [
  { start: 0.0, end: 2.8, build: shot1 },
  { start: 2.8, end: 6.0, build: shot2 },
  { start: 6.0, end: 9.2, build: shot3 },
  { start: 9.2, end: 12.2, build: shot4 },
  { start: 12.2, end: 15.2, build: shot5 },
  { start: 15.2, end: 18.0, build: shot6 },
];
