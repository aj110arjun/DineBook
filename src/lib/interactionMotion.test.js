import test from "node:test";
import assert from "node:assert/strict";
import {
  dragTilt,
  rubberBand,
  simulatedProgress,
} from "./interactionMotion.js";

test("rubberBand resists more the further it is pulled and keeps the sign", () => {
  const small = rubberBand(20, 300);
  const large = rubberBand(200, 300);
  assert.ok(small > 0 && small < 20);
  assert.ok(large > small && large < 200);
  assert.equal(rubberBand(-20, 300), -small);
  assert.ok(rubberBand(1e9, 300) <= 300);
});

test("rubberBand returns 0 for invalid input", () => {
  assert.equal(rubberBand(0, 300), 0);
  assert.equal(rubberBand(20, 0), 0);
  assert.equal(rubberBand("x", 300), 0);
});

test("dragTilt follows velocity and is clamped", () => {
  assert.equal(dragTilt(0), 0);
  assert.equal(dragTilt(0.25), 1.5);
  assert.equal(dragTilt(-0.25), -1.5);
  assert.equal(dragTilt(10), 4);
  assert.equal(dragTilt(-10), -4);
  assert.equal(dragTilt(Number.NaN), 0);
});

test("simulatedProgress rises but never reaches the cap", () => {
  assert.equal(simulatedProgress(0), 0);
  const early = simulatedProgress(500);
  const late = simulatedProgress(10000);
  assert.ok(early > 0 && early < late);
  assert.ok(late < 0.92);
  assert.ok(simulatedProgress(1e7) <= 0.92);
});
