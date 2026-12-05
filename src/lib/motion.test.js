/** Unit tests for motion settings. */

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import {
  DURATION,
  STAGGER,
  easeOutCubic,
  motionDistance,
  playVariant,
  prefersReducedMotion,
  staggerDelay,
  tweenValue,
  variants,
} from "./motion.js";
import { staggerProps } from "../components/motion/stagger.js";

test("durations follow the agreed ranges", () => {
  assert.ok(DURATION.micro >= 120 && DURATION.micro <= 180);
  assert.ok(DURATION.card >= 150 && DURATION.card <= 220);
  assert.ok(DURATION.overlay >= 180 && DURATION.overlay <= 280);
  assert.ok(DURATION.page >= 200 && DURATION.page <= 350);
});

test("every variant animates only opacity and transform", () => {
  for (const [name, variant] of Object.entries(variants)) {
    for (const frame of variant.keyframes(8))
      for (const property of Object.keys(frame))
        assert.ok(
          ["opacity", "transform"].includes(property),
          `${name} animates ${property}`,
        );
  }
  for (const name of [
    "fadeIn",
    "fadeOut",
    "slideUp",
    "slideDown",
    "scaleIn",
    "pageTransition",
    "staggerItem",
    "modalTransition",
  ])
    assert.ok(variants[name], name);
});

test("status emphasis ends exactly where it started", () => {
  const frames = variants.statusChange.keyframes(8);
  assert.deepEqual(frames[0], frames.at(-1));
});

test("movement is shorter on small screens", () => {
  assert.equal(motionDistance(375), 4);
  assert.equal(motionDistance(1280), 8);
  assert.equal(motionDistance(undefined), 8);
});

test("stagger is capped so long lists are never delayed", () => {
  assert.equal(staggerDelay(0), 0);
  assert.equal(staggerDelay(3), 3 * STAGGER.step);
  assert.equal(staggerDelay(STAGGER.maxItems), null);
  assert.equal(staggerDelay(-1), null);
  assert.deepEqual(staggerProps(50, "row"), { className: "row" });
  assert.deepEqual(staggerProps(1, "row"), {
    className: "row db-stagger-item",
    style: { "--db-stagger-delay": "40ms" },
  });
});

test("number tween always lands on the exact value and keeps its precision", () => {
  assert.equal(tweenValue(10, 20, 1), 20);
  assert.equal(tweenValue(10, 20, 0), 10);
  assert.equal(tweenValue(0, 7, 0.5), 6);
  assert.equal(tweenValue(0, 99.5, 0.5), 87.1);
  assert.equal(tweenValue("x", 5, 0.5), 5);
  assert.equal(easeOutCubic(2), 1);
});

test("without a browser, motion is treated as reduced and nothing plays", () => {
  assert.equal(prefersReducedMotion(), true);
  assert.equal(playVariant(null, "fadeIn"), null);
  assert.equal(playVariant({ animate() {} }, "missing"), null);
});

test("motion.css disables every animation it adds under reduced motion", async () => {
  const css = await readFile(
    new URL("../assets/css/motion.css", import.meta.url),
    "utf8",
  );
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
  // Only transform/opacity are animated by keyframes.
  for (const block of css.matchAll(/@keyframes[^{]+\{([\s\S]*?)\n\}/g))
    for (const property of block[1].matchAll(/^\s+([a-z-]+):/gm))
      assert.ok(
        ["opacity", "transform"].includes(property[1]),
        `keyframes animate ${property[1]}`,
      );
});
