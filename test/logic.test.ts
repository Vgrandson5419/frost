import assert from "node:assert/strict";
import {
  BOSS_WAVE,
  demonHp,
  dropFor,
  flatWish,
  planWave,
  stepLocomotion,
  wrapAngle,
} from "../src/game/logic.ts";
import { animateShadowwing, disposeShadowwing, makeShadowwing } from "../src/game/shadowwing.ts";
import { buildHunterArm, buildNightArm, buildSandArm } from "../src/game/arms.ts";
import { buildHunterCast } from "../src/game/cast.ts";
import { arenaIndex } from "../src/game/maps.ts";
import { demonHue } from "../src/game/shadowwing.ts";
import { buildFrostRig } from "../src/game/frost-rig.ts";
import { HERO_IDS } from "../src/game/heroes.ts";
import { Mesh, MeshStandardMaterial, Object3D, Vector3 } from "three";

const wave1 = planWave(1);
assert.equal(wave1.length, 5);
assert.equal(wave1.every((k) => k === "imp"), true);

const wave2 = planWave(2);
assert.equal(wave2.filter((k) => k === "brute").length, 1);

assert.equal(planWave(5).includes("boss"), false);
assert.equal(planWave(4).includes("boss"), false);
const bossRound = planWave(BOSS_WAVE);
assert.equal(bossRound[0], "boss");
assert.equal(bossRound.includes("imp"), true);
assert.ok(planWave(1, 3).length > planWave(1, 1).length);
assert.equal(planWave(BOSS_WAVE, 2)[0], "boss");

assert.equal(demonHp("imp", 1), 1);
assert.equal(demonHp("imp", 2), 1);
assert.equal(demonHp("imp", 3), 2);
assert.equal(demonHp("boss", 1), 18);
assert.equal(arenaIndex(1), 0);
assert.equal(arenaIndex(2), 1);
assert.equal(arenaIndex(3), 2);
assert.equal(arenaIndex(4), 0);
assert.notEqual(demonHue(1), demonHue(2));
assert.equal(demonHue(1), demonHue(7));

assert.equal(dropFor("imp", 0.01), "heart");
assert.equal(dropFor("imp", 0.1), "haste");
assert.equal(dropFor("imp", 0.5), null);
assert.equal(dropFor("boss", 0.1), "heart");
assert.equal(dropFor("boss", 0.8), "haste");

const right = flatWish(0, 0, 1);
assert.ok(Math.abs(right.x - 1) < 1e-6 && Math.abs(right.z) < 1e-6);
const ahead = flatWish(0, 1, 0);
assert.ok(Math.abs(ahead.x) < 1e-6 && Math.abs(ahead.z + 1) < 1e-6);
assert.equal(stepLocomotion("ground", true, false), "fly");
assert.equal(stepLocomotion("fly", true, false), "ground");
assert.equal(stepLocomotion("fly", false, true), "ground");
assert.equal(stepLocomotion("fly", false, false), "fly");
assert.equal(stepLocomotion("ground", false, true), "ground");

const wrapped = wrapAngle(Math.PI * 3);
assert.ok(Math.abs(Math.abs(wrapped) - Math.PI) < 1e-6);

for (const kind of ["imp", "brute", "wraith", "boss"] as const) {
  const demon = makeShadowwing(kind);
  const [left, right] = demon.userData.wings;
  const l = left!.surface.getAttribute("position");
  const r = right!.surface.getAttribute("position");
  const tip = l.count - 1;
  const restY = l.getY(tip);
  assert.ok(l.getX(tip) < -1 && r.getX(tip) > 1, `${kind} has two outstretched wings`);
  assert.ok(Math.abs(l.getX(tip) + r.getX(tip)) < 1e-5);
  animateShadowwing(demon, Math.PI / 2, 1, .2, .5);
  assert.ok(Math.abs(l.getY(tip) - restY) > .2, `${kind} wing deforms on the wingbeat`);
  assert.ok(l.array.every(Number.isFinite));
  assert.equal(demon.userData.body.rotation.z, .2);
  disposeShadowwing(demon);
}

const frost = buildFrostRig();
const muzzle = frost.muzzle.getWorldPosition(new Vector3());
assert.ok(muzzle.z < -.9 && muzzle.x / -muzzle.z > .1, "staff fires from right of the reticle");
const crystal = frost.root.getObjectByName("Faceted cyan snowglass");
assert.ok(crystal instanceof Mesh && crystal.material instanceof MeshStandardMaterial);
const rest = crystal.material.emissiveIntensity;
frost.animate(0, 0, 0, 1);
assert.ok(crystal.material.emissiveIntensity > rest, "the crystal lights up on release");

for (const build of [buildSandArm, buildNightArm, buildHunterArm]) {
  const arm = build();
  const muzzle = arm.muzzle.getWorldPosition(new Vector3());
  assert.ok(muzzle.z < -0.9 && muzzle.x / -muzzle.z > 0.1, "the shot leaves to the right of the reticle");
  arm.animate(0.4, 0.1, -0.1, 1);
  assert.ok(arm.root.rotation.x !== 0 || arm.root.rotation.z !== 0);
}

const cast = buildHunterCast();
let meshes = 0;
const walk = (node: Object3D): void => {
  if (node instanceof Mesh) meshes += 1;
  for (const child of node.children) walk(child);
};
walk(cast.root);
assert.ok(meshes > 40, "the hunters are built from many posed parts");
for (const id of HERO_IDS) {
  cast.animate(0.05, id, 1.6);
  const before = cast.members[id].motion();
  cast.animate(0.62, id, 1.6);
  const after = cast.members[id].motion();
  assert.notEqual(Number(before.toFixed(3)), Number(after.toFixed(3)), `${id} keeps moving`);
}

console.log("logic, creature animation and staff rig ok");
