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
  scarecrow,
  gardenWell,
  beehive,
  gardenAxe,
  gardenShears,
  glassBottle,
  glowSprite,
  sparks,
  juiceSplash,
} from './props.js';
import { lerp, easeOut, easeInOut, range, V, cam, place, orbitPos, shake, impactShake, timeWarp } from './anim.js';

export const REQUIRED_ASSETS = [
  'apple', 'lemon', 'pear', 'plum', 'donkey',
  'lemon_halved_1',
  'garden_axe', 'garden_shears', 'glass_bottle', 'hoe', 'rake', 'stick',
  'garden_beds', 'orchard_courtyard', 'berry_meadow',
  'wheelbarrow', 'watering_can', 'clay_pot', 'compost_crate', 'garden_hose',
  'scarecrow', 'garden_well', 'beehive',
  'helm_apple', 'helm_lemon', 'helm_pear', 'helm_plum',
  'shield_wood', 'shield_potlid', 'hat_donkey',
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

  const sc1 = scarecrow({ height: 2.05 }).placeOn(field, 2.3, -4.4, -0.35);
  const bh1 = beehive({ height: 1.05 }).placeOn(field, 4.3, -3.8, -0.45);
  const wb1 = wheelbarrow({ height: 0.95 }).placeOn(field, -4.9, 3.6, 0.5);
  const wc1 = wateringCan({ height: 0.65 }).placeOn(field, 4.9, 3.5, -0.7);
  const cp1 = clayPot({ height: 0.72 }).placeOn(field, -0.9, -4.6, 0.2);
  sc1.userData.collisionFixed = bh1.userData.collisionFixed = true;
  wb1.userData.collisionFixed = wc1.userData.collisionFixed = cp1.userData.collisionFixed = true;
  scene.add(sc1, bh1, wb1, wc1, cp1);

  const squads = [
    { sq: makeSquad('apple', { count: 3, columns: 3, spacing: 1.24, soldierHeight: 1.15, generalHeight: 1.50, weapon: 'stick', generalWeapon: 'garden_axe', seed: 1 }), base: [-3.4, 0.6], head: Math.PI / 2, lookX: 0.25 },
    { sq: makeSquad('lemon', { count: 3, columns: 3, spacing: 1.24, soldierHeight: 1.15, generalHeight: 1.50, weapon: 'glass_bottle', generalWeapon: 'garden_axe', seed: 2 }), base: [3.4, -0.4], head: -Math.PI / 2, lookX: -0.25 },
    { sq: makeSquad('pear',  { count: 3, columns: 3, spacing: 1.24, soldierHeight: 1.15, generalHeight: 1.50, weapon: 'hoe', generalWeapon: 'rake', seed: 3 }), base: [-0.9, -3.2], head: 0.14, lookX: 0.12 },
    { sq: makeSquad('plum',  { count: 3, columns: 3, spacing: 1.24, soldierHeight: 1.15, generalHeight: 1.50, weapon: 'garden_shears', generalWeapon: 'garden_shears', seed: 4 }), base: [0.9, 2.8], head: Math.PI - 0.14, lookX: -0.12 },
  ];
  squads.forEach(s => scene.add(s.sq.root));

  const c = cam(48);
  const heroTarget = new THREE.Vector3();
  return {
    scene, camera: c,
    update(t) {
      squads.forEach((s, i) => {
        const lt = t + i * 0.15;
        s.sq.updateBattle(lt, {
          mode: 'charge',
          terrain: field,
          basePos: s.base,
          heading: s.head,
          advanceSpeed: 0.35,
          maxDist: 0.75,
        });
        s.sq.general?.updateFace(lt, { mood: 'rally', lookX: s.lookX, lookY: 0.05 });
      });
      resolveCollisions([...squads.map(s => s.sq), sc1, bh1, wb1, wc1, cp1], { terrain: field, padding: 0.18 });
      const k = easeInOut(range(t, 0, 2.8));
      const s = shake(t, 0.55);
      const look = [0, lerp(0.85, 0.95, k), -1.1];
      const pos = orbitPos(look, lerp(12.9, 9.4, k), lerp(-0.24, 0.09, k), lerp(0.36, 0.19, k));
      place(c, [pos[0] + s[0], pos[1] + s[1], pos[2] + s[2]], look, lerp(-0.024, 0.022, k));
      heroTarget.set(0, 0.95, -0.6);
      return { dof: { focus: c.position.distanceTo(heroTarget), aperture: 0.0014, maxblur: 0.004 }, bloom: 0.35 };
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

  const well2 = gardenWell({ height: 1.55 }).placeOn(field, 2.5, -4.0, -0.35);
  const sc2 = scarecrow({ height: 2.0 }).placeOn(field, -4.1, -3.9, 0.42);
  const wb = wheelbarrow({ height: 0.95 }).placeOn(field, -4.45, 3.45, 0.55);
  const wc = wateringCan({ height: 0.65 }).placeOn(field, 4.35, -3.65, -0.8);
  const cp = clayPot({ height: 0.70 }).placeOn(field, 3.95, 3.35, 0.2);
  well2.userData.collisionFixed = sc2.userData.collisionFixed = true;
  wb.userData.collisionFixed = wc.userData.collisionFixed = cp.userData.collisionFixed = true;
  scene.add(well2, sc2, wb, wc, cp);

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
  donkey.attachHat('hat_donkey');
  scene.add(donkey.root);

  const c = cam(46);
  const heroTarget = new THREE.Vector3();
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
      appleArmy.general?.updateFace(t, { mood: 'fierce', lookX: 0.35 });
      lemonArmy.general?.updateFace(t, { mood: 'fierce', lookX: -0.35 });

      const k = easeInOut(range(t, 0, 3.2));
      donkey.watch(t, {
        terrain: field,
        x: 0.05,
        z: -4.25,
        lookAt: [lerp(-0.8, 0.4, k), 0.9, 0.0],
        bodyOffsetYaw: -0.22,
        seed: 2,
      });
      resolveCollisions([appleArmy, lemonArmy, donkey, well2, sc2, wb, wc, cp], { terrain: field, padding: 0.16 });
      const s = shake(t * 2.4, 1.2);
      const look = [lerp(-0.15, 0.15, k), lerp(0.85, 0.78, k), 0];
      const pos = orbitPos(look, lerp(11.0, 7.45, k), lerp(-0.23, 0.14, k), lerp(0.145, 0.08, k));
      place(c, [pos[0] + s[0], pos[1] + s[1], pos[2] + s[2]], look, lerp(-0.028, 0.036, k));
      heroTarget.copy(appleArmy.general.root.position).add(lemonArmy.general.root.position).multiplyScalar(0.5);
      heroTarget.y += 0.82;
      return { dof: { focus: c.position.distanceTo(heroTarget), aperture: 0.0016, maxblur: 0.005 }, bloom: 0.35 };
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
  const well3 = gardenWell({ height: 1.55 }).placeOn(arena, 0.0, -5.0, 0.0);
  const bh3 = beehive({ height: 1.0 }).placeOn(arena, -4.1, -4.2, 0.35);
  const cp3 = clayPot({ height: 0.72 }).placeOn(arena, -3.95, -3.65, 0.4);
  const cc3 = compostCrate({ height: 0.85 }).placeOn(arena, 4.05, -3.65, -0.35);
  well3.userData.collisionFixed = bh3.userData.collisionFixed = true;
  cp3.userData.collisionFixed = cc3.userData.collisionFixed = true;
  scene.add(well3, bh3, cp3, cc3);

  // Background clashing squads
  const bgApple = makeSquad('apple', { count: 5, columns: 3, spacing: 1.28, soldierHeight: 1.2, generalHeight: 1.45, weapon: 'stick', seed: 11 });
  const bgLemon = makeSquad('lemon', { count: 5, columns: 3, spacing: 1.28, soldierHeight: 1.2, generalHeight: 1.45, weapon: 'garden_shears', seed: 12 });
  scene.add(bgApple.root, bgLemon.root);

  // Foreground generals duel
  const appleGen = makeFruitWarrior('apple', { height: 1.62 });
  appleGen.placeOn(arena, 0.78, 0.35, -Math.PI / 2);
  appleGen.attachWeapon(gardenAxe({ scale: 1.06 }));
  appleGen.attachCrown('helm_apple');
  appleGen.attachShield('shield_wood');
  scene.add(appleGen.root);

  const lemonGen = makeFruitWarrior('lemon', { height: 1.62 });
  lemonGen.placeOn(arena, -1.55, 0.35, Math.PI / 2);
  lemonGen.attachWeapon(gardenAxe({ scale: 1.06 }));
  lemonGen.attachCrown('helm_lemon');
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
  const heroTarget = new THREE.Vector3();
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
        lemonGen.updateFace(wt, { mood: 'rally', lookX: 0.35 });
      } else {
        const b = range(wt, 0.62, 0.80);
        lemonGen.animate('SwingHeavy', wt - 0.62, { speed: 1.18, loop: false, blendFrom: 'Jump', blend: b });
        lemonGen.updateFace(wt, { mood: 'fierce', lookX: 0.35 });
      }

      // Apple General braces then takes Hit
      if (wt < TI - 0.1) {
        appleGen.animate('Idle', wt, { speed: 1.2, loop: true });
        appleGen.updateFace(wt, { mood: 'fierce', lookX: -0.35 });
        appleGen.placeOn(arena, 0.78, 0.35, -Math.PI / 2);
      } else {
        appleGen.animate('Hit', wt - (TI - 0.1), { speed: 1.0, loop: false });
        appleGen.updateFace(wt, { mood: 'shock', lookX: -0.35, lookY: 0.15 });
        const push = easeOut(range(wt, TI, TI + 0.4)) * 0.28;
        appleGen.placeOn(arena, 0.78 + push, 0.35, -Math.PI / 2);
      }

      resolveCollisions([appleGen, lemonGen, bgApple, bgLemon, well3, bh3, cp3, cc3], { terrain: arena, padding: 0.18 });

      const it = wt - TI;
      sp.update(it);
      juice.update(it);

      const f = it >= 0 && it < 0.28 ? Math.sin((it / 0.28) * Math.PI) : 0;
      flash.scale.setScalar(0.18 + f * 0.85);
      flash.material.opacity = f * 0.92;

      const k = easeInOut(range(t, 0, 3.2));
      const imp = impactShake(wt, TI, 3.2, 7.0);
      const drift = shake(t, 0.45);
      const look = [lerp(0.0, 0.22, k), 0.88, 0.25];
      const pos = orbitPos(look, lerp(7.05, 5.82, k), lerp(-0.09, 0.085, k), lerp(0.052, 0.028, k));
      const dutch = Math.sin(range(t, 0.65, 2.55) * Math.PI) * 0.036;
      place(c, [pos[0] + imp[0] + drift[0], pos[1] + imp[1] + drift[1], pos[2] + imp[2]], look, dutch);

      heroTarget.copy(appleGen.root.position).add(lemonGen.root.position).multiplyScalar(0.5);
      heroTarget.y += 0.88;
      return { dof: { focus: c.position.distanceTo(heroTarget), aperture: 0.002, maxblur: 0.006 }, bloom: 0.6 };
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
  const bh4 = beehive({ height: 1.05 }).placeOn(field, -1.1, -4.2, 0.35);
  const sc4 = scarecrow({ height: 2.0 }).placeOn(field, 3.9, -4.1, -0.45);
  const wc4 = wateringCan({ height: 0.65 }).placeOn(field, -5.2, 3.4, 0.6);
  const cc4 = compostCrate({ height: 0.85 }).placeOn(field, 5.4, 3.4, -0.45);
  const gh4 = gardenHose({ height: 0.55 }).placeOn(field, 4.9, 2.6, -0.3);
  bh4.userData.collisionFixed = sc4.userData.collisionFixed = true;
  wc4.userData.collisionFixed = cc4.userData.collisionFixed = gh4.userData.collisionFixed = true;
  scene.add(bh4, sc4, wc4, cc4, gh4);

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
  donkey.attachHat('hat_donkey');
  scene.add(donkey.root);

  const c = cam(44);
  const heroTarget = new THREE.Vector3();
  return {
    scene, camera: c,
    update(t) {
      pearSq.updateBattle(t, { mode: 'clash', terrain: field, basePos: [-2.45, -0.35], heading: 0.85, clashTime: 0.55 });
      plumSq.updateBattle(t, { mode: 'charge', terrain: field, basePos: [3.65, -0.65], heading: -0.95, advanceSpeed: 0.65, maxDist: 1.25 });
      pearSq.general?.updateFace(t, { mood: 'fierce', lookX: 0.25 });
      plumSq.general?.updateFace(t, { mood: 'smirk', lookX: -0.25 });

      if (t < 1.15) {
        lemonTarget.animate('Hit', t, { speed: 1.15, loop: false });
      } else {
        const b = range(t, 1.15, 1.35);
        lemonTarget.animate('Flail', t - 1.15, { speed: 1.3, loop: true, blendFrom: 'Hit', blend: b });
      }
      lemonTarget.updateFace(t, { mood: 'shock', lookX: -0.25, lookY: 0.14 });
      lemonTarget.placeOn(field, 0.0, 2.05, 0.35);

      const it = t - 1.25;
      sp.update(it);
      juice.update(it);
      const f = it >= 0 && it < 0.24 ? Math.sin((it / 0.24) * Math.PI) : 0;
      flash.scale.setScalar(0.14 + f * 0.65);
      flash.material.opacity = f * 0.85;

      donkey.watch(t, {
        terrain: field,
        x: 1.95,
        z: -4.45,
        lookAt: [0.0, 0.9, 2.05],
        bodyOffsetYaw: 0.30,
        reactTime: 1.25,
        seed: 4,
      });

      resolveCollisions([pearSq, plumSq, lemonTarget, donkey, bh4, sc4, wc4, cc4, gh4], { terrain: field, padding: 0.20 });

      const k = easeInOut(range(t, 0, 3.0));
      const imp = impactShake(t, 1.25, 2.2, 7.5);
      const s = shake(t, 0.5);
      const look = [0, 0.85, 0.45];
      const pos = orbitPos(look, lerp(10.05, 8.28, k), lerp(-0.135, 0.145, k), lerp(0.13, 0.088, k));
      place(c, [pos[0] + imp[0] + s[0], pos[1] + imp[1] + s[1], pos[2] + imp[2]], look, lerp(-0.026, 0.032, k));

      heroTarget.copy(lemonTarget.root.position).multiplyScalar(0.55).addScaledVector(pearSq.general.root.position, 0.45);
      heroTarget.y += 0.78;
      return { dof: { focus: c.position.distanceTo(heroTarget), aperture: 0.0018, maxblur: 0.005 }, bloom: 0.35 };
    },
  };
}

// ============ SHOT 5: Bullet-Time Warrior Slice in Orchard Courtyard (12.2 -> 15.2 s) ============
function shot5({ makeStage }) {
  const scene = makeStage({ shadowSize: 9, sunDir: [-3, 9, 5], sun: 2.5 });
  const arena = makeArena('orchard_courtyard', { targetWidth: 30 });
  scene.add(arena);

  const well5 = gardenWell({ height: 1.50 }).placeOn(arena, 3.95, -4.8, -0.4);
  const bh5 = beehive({ height: 1.0 }).placeOn(arena, -4.0, -4.6, 0.35);
  const cp5 = clayPot({ height: 0.72 }).placeOn(arena, -3.9, -3.8, 0.3);
  const wb5 = wheelbarrow({ height: 0.95 }).placeOn(arena, 3.9, -3.6, -0.65);
  well5.userData.collisionFixed = bh5.userData.collisionFixed = true;
  cp5.userData.collisionFixed = wb5.userData.collisionFixed = true;
  scene.add(well5, bh5, cp5, wb5);

  const donkey = makeDonkey({ height: 2.40 });
  donkey.attachHat('hat_donkey');
  scene.add(donkey.root);

  // Apple General strides in and cleaves Lemon Raider cleanly in two
  const attacker = makeFruitWarrior('apple', { height: 1.58 });
  attacker.placeOn(arena, -1.65, 0.0, Math.PI / 2);
  attacker.attachWeapon(gardenAxe({ scale: 1.08 }));
  attacker.attachCrown('helm_apple');
  attacker.attachShield('shield_wood');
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
  const heroTarget = new THREE.Vector3();
  return {
    scene, camera: c,
    update(t) {
      const wt = timeWarp(t, 0.85, 2.05, 0.22);

      // Attacker strides forward then delivers SwingHeavy landing cleanly at wt = TI
      const stepK = easeInOut(range(wt, 0.0, 0.88));
      attacker.placeOn(arena, lerp(-1.65, -0.66, stepK), 0.0, Math.PI / 2);
      if (wt < 0.25) {
        attacker.animate('Walk', wt, { speed: 1.8, loop: true });
        attacker.updateFace(wt, { mood: 'march', lookX: 0.35 });
      } else {
        const b = range(wt, 0.25, 0.42);
        attacker.animate('SwingHeavy', wt - 0.25, { speed: 1.0, loop: false, blendFrom: 'Walk', blend: b });
        attacker.updateFace(wt, { mood: 'fierce', lookX: 0.35 });
      }

      // Victim swaps seamlessly from animated warrior -> two solid tumbling halves flying +X away from attacker
      victim.placeOn(arena, 0.65, 0.0, -0.35);
      victim.updateSlice(wt, TI, {
        preClip: 'Idle', hitClip: 'Hit', hitPreLead: 0.2,
        speed: 1.15, upSpeed: 1.35, gravity: 7.2, spin: 2.4,
        splitDirs: [[0.75, 0.50, 0.35], [1.08, 0.82, -0.25]],
      });
      if (wt < TI) {
        victim.updateFace(wt, { mood: wt < TI - 0.22 ? 'march' : 'shock', lookX: -0.35, lookY: 0.12 });
      }

      donkey.watch(wt, {
        terrain: arena,
        x: -0.05,
        z: -4.8,
        lookAt: [0.65, 0.85, 0.0],
        bodyOffsetYaw: -0.20,
        reactTime: TI,
        seed: 5,
      });

      resolveCollisions([attacker, victim, donkey, well5, bh5, cp5, wb5], { terrain: arena, padding: 0.24 });

      const it = wt - TI;
      juice.update(it);
      sp.update(it);

      const f = it >= 0 && it < 0.25 ? Math.sin((it / 0.25) * Math.PI) : 0;
      flash.scale.setScalar(0.18 + f * 0.9);
      flash.material.opacity = f * 0.9;

      const k = easeInOut(range(t, 0, 3.0));
      const imp = impactShake(wt, TI, 3.4, 6.5);
      const s = shake(t * 2, 0.45);
      const look = [lerp(0.12, 0.28, k), 0.85, 0];
      const pos = orbitPos(look, lerp(6.88, 6.02, k), lerp(-0.13, 0.10, k), lerp(0.058, 0.052, k));
      const dutch = Math.sin(range(t, 0.65, 2.35) * Math.PI) * 0.038;
      place(c, [pos[0] + imp[0] + s[0], pos[1] + imp[1] + s[1], pos[2] + imp[2]], look, dutch);

      heroTarget.copy(attacker.root.position).add(victim.root.position).multiplyScalar(0.5);
      heroTarget.y += 0.82;
      return { dof: { focus: c.position.distanceTo(heroTarget), aperture: 0.0016, maxblur: 0.0042 }, bloom: 0.58 };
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
  const sc6 = scarecrow({ height: 2.05 }).placeOn(arena, -4.9, -5.5, 0.35);
  const well6 = gardenWell({ height: 1.55 }).placeOn(arena, 0.0, -5.65, 0.0);
  const bh6 = beehive({ height: 1.05 }).placeOn(arena, 4.9, -5.4, -0.4);
  const wb6 = wheelbarrow({ height: 0.95 }).placeOn(arena, -5.6, -3.2, 0.5);
  const wc6 = wateringCan({ height: 0.65 }).placeOn(arena, 5.4, -3.4, -0.7);
  const cp6 = clayPot({ height: 0.72 }).placeOn(arena, -5.3, 3.2, 0.2);
  const cc6 = compostCrate({ height: 0.85 }).placeOn(arena, 5.5, 3.0, -0.4);
  sc6.userData.collisionFixed = well6.userData.collisionFixed = bh6.userData.collisionFixed = true;
  wb6.userData.collisionFixed = wc6.userData.collisionFixed = cp6.userData.collisionFixed = cc6.userData.collisionFixed = true;
  scene.add(sc6, well6, bh6, wb6, wc6, cp6, cc6);

  const roster = [
    { kind: 'apple', base: [-1.85, 1.45], head: 0.18, w: 'stick', gw: 'garden_axe', seed: 21 },
    { kind: 'lemon', base: [1.85, 1.45], head: -0.18, w: 'glass_bottle', gw: 'garden_axe', seed: 22 },
    { kind: 'pear',  base: [-2.25, -2.85], head: 0.12, w: 'hoe', gw: 'rake', seed: 23 },
    { kind: 'plum',  base: [2.25, -2.85], head: -0.12, w: 'stick', gw: 'garden_shears', seed: 24 },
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
  const heroTarget = new THREE.Vector3();
  return {
    scene, camera: c,
    update(t) {
      squads.forEach((s, i) => {
        const lt = t + i * 0.25;
        s.sq.updateBattle(lt, { mode: 'rally', terrain: arena, basePos: s.base, heading: s.head });
        s.sq.general?.updateFace(lt, { mood: 'rally', lookY: 0.12 });
      });
      resolveCollisions([...squads.map(s => s.sq), sc6, well6, bh6, wb6, wc6, cp6, cc6], { terrain: arena, padding: 0.22 });
      const k = easeInOut(range(t, 0, 2.8));
      const s = shake(t, 0.55);
      const look = [0, 0.92, -0.35];
      const pos = orbitPos(look, lerp(12.6, 11.2, k), lerp(-0.09, 0.09, k), lerp(0.15, 0.19, k));
      place(c, [pos[0] + s[0], pos[1] + s[1], pos[2] + s[2]], look, lerp(-0.022, 0.024, k));

      heroTarget.copy(squads[0].sq.general.root.position).add(squads[1].sq.general.root.position).multiplyScalar(0.5);
      heroTarget.y += 0.92;
      return { dof: { focus: c.position.distanceTo(heroTarget), aperture: 0.0014, maxblur: 0.004 }, bloom: 0.4 };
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
