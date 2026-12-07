import assert from "node:assert/strict";
import {
  circlesOverlap,
  demonHp,
  dropFor,
  planWave,
  segmentHit,
  wrapAngle,
} from "../src/game/logic.ts";

const wave1 = planWave(1);
assert.equal(wave1.length, 5);
assert.equal(wave1.every((k) => k === "imp"), true);

const wave2 = planWave(2);
assert.equal(wave2.filter((k) => k === "brute").length, 1);

const wave5 = planWave(5);
assert.equal(wave5[0], "boss");
assert.equal(wave5.length, 4);
assert.equal(planWave(5).includes("boss"), true);
assert.equal(planWave(4).includes("boss"), false);

assert.equal(demonHp("imp", 1), 1);
assert.equal(demonHp("imp", 2), 1);
assert.equal(demonHp("imp", 3), 2);
assert.equal(demonHp("boss", 1), 18);

assert.equal(circlesOverlap(0, 0, 10, 15, 0, 10), true);
assert.equal(circlesOverlap(0, 0, 10, 21, 0, 10), false);

const through = segmentHit(-20, 0, 20, 0, 0, 0, 5);
assert.ok(through !== null && Math.abs(through - 0.5) < 1e-6);
assert.equal(segmentHit(-30, 0, -10, 0, 0, 0, 5), null);
assert.ok(segmentHit(-20, 4, 20, 4, 0, 0, 5) !== null);

assert.equal(dropFor("imp", 0.01), "heart");
assert.equal(dropFor("imp", 0.1), "haste");
assert.equal(dropFor("imp", 0.5), null);
assert.equal(dropFor("boss", 0.1), "heart");
assert.equal(dropFor("boss", 0.8), "haste");

const wrapped = wrapAngle(Math.PI * 3);
assert.ok(Math.abs(Math.abs(wrapped) - Math.PI) < 1e-6);

console.log("logic ok");
