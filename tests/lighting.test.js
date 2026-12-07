// Step 10c tests: the sun, shadow offsets, leaf height, and the blur weights (src/lighting.js).
// Run with:  node tests/lighting.test.js   (lighting.js is pure math: no WebGL)

import { test, assert, assertClose, report } from './harness.js';
import { lightVector, shadowOffset, leafHeight, obstacleHeight, gaussianWeights } from '../src/lighting.js';
import {
  SUN_BEARING, SUN_ELEVATION, LEAF_LIFT_MAX, ROCK_HEIGHT, TRUNK_HEIGHT, SHADOW_STRENGTH, SHADOW_BLUR,
  SHADOW_TAPS, WIND_MAX_SPEED,
} from '../src/config.js';

const TOL = 1e-9;

// ---------- Config ----------

test('sun at compass bearing 315 (upper left), 45 degrees up; leaves lift up to 12; rocks 0.8 and stumps 0.6 of their radius', () => {
  assert(SUN_BEARING === 315 && SUN_ELEVATION === 45, `${SUN_BEARING}, ${SUN_ELEVATION}`);
  assert(LEAF_LIFT_MAX === 12, `LEAF_LIFT_MAX ${LEAF_LIFT_MAX}`);
  assert(ROCK_HEIGHT === 0.8 && TRUNK_HEIGHT === 0.6, `${ROCK_HEIGHT}, ${TRUNK_HEIGHT}`);
  assert(SHADOW_STRENGTH === 0.4, `SHADOW_STRENGTH ${SHADOW_STRENGTH}`);
  assert(SHADOW_BLUR > 0 && Number.isInteger(SHADOW_TAPS) && SHADOW_TAPS >= 2, `${SHADOW_BLUR}, ${SHADOW_TAPS}`);
});

// ---------- The sun ----------

test('lightVector has length 1', () => {
  for (const [b, e] of [[315, 45], [0, 30], [90, 80], [200, 10]]) {
    const [x, y, z] = lightVector(b, e);
    assertClose(Math.hypot(x, y, z), 1, 1e-12, `bearing ${b}, elevation ${e}`);
  }
});

test('the default sun points up-left and up: x < 0, y > 0, z = sin 45', () => {
  const [x, y, z] = lightVector(SUN_BEARING, SUN_ELEVATION);
  assert(x < 0 && y > 0, `(${x}, ${y})`);
  assertClose(x, -y, 1e-12, 'x = -y at bearing 315');
  assertClose(z, Math.sin(Math.PI / 4), 1e-12, 'z');
});

test('compass bearings: 0 points up (+y), 90 points right (+x)', () => {
  const up = lightVector(0, 30);
  const right = lightVector(90, 30);
  assert(Math.abs(up[0]) < 1e-12 && up[1] > 0, `bearing 0: (${up[0]}, ${up[1]})`);
  assert(right[0] > 0 && Math.abs(right[1]) < 1e-12, `bearing 90: (${right[0]}, ${right[1]})`);
});

test('elevation is kept between 5 and 90 degrees; bad input uses the defaults', () => {
  assertClose(lightVector(315, 0)[2], Math.sin((5 * Math.PI) / 180), 1e-12, 'elevation 0 -> 5');
  assertClose(lightVector(315, 120)[2], 1, 1e-12, 'elevation 120 -> 90');
  const d = lightVector(SUN_BEARING, SUN_ELEVATION);
  const bad = lightVector(NaN, 'high');
  assert(bad.every((v, i) => Math.abs(v - d[i]) < 1e-12), `got (${bad})`);
});

// ---------- Shadow offset ----------

test('shadowOffset points away from the sun, and at 45 degrees its length equals the height', () => {
  const sun = lightVector(315, 45);
  const [dx, dy] = shadowOffset(10, sun);
  assert(dx > 0 && dy < 0, `offset (${dx}, ${dy}) is not down-right`);
  assertClose(Math.hypot(dx, dy), 10, 1e-9, 'length');
});

test('a lower sun makes longer shadows: length = height / tan(elevation)', () => {
  const sun = lightVector(315, 30);
  const [dx, dy] = shadowOffset(10, sun);
  assertClose(Math.hypot(dx, dy), 10 / Math.tan(Math.PI / 6), 1e-9, 'length');
});

test('no shadow offset for height 0, a sun straight overhead, or bad input', () => {
  const sun = lightVector(315, 45);
  for (const h of [0, -5, NaN, undefined]) {
    const [dx, dy] = shadowOffset(h, sun);
    assert(dx === 0 && dy === 0, `height ${h}: (${dx}, ${dy})`);
  }
  const [ox, oy] = shadowOffset(10, lightVector(315, 90));
  assert(Math.abs(ox) < 1e-9 && Math.abs(oy) < 1e-9, `overhead sun: (${ox}, ${oy})`);
  const [bx, by] = shadowOffset(10, null);
  assert(Number.isFinite(bx) && Number.isFinite(by), 'a missing sun gave NaN');
});

// ---------- Heights ----------

test('leafHeight: 0 when still, LEAF_LIFT_MAX at a Gale, in a straight line between, never more', () => {
  assert(leafHeight(0) === 0, `still: ${leafHeight(0)}`);
  assertClose(leafHeight(WIND_MAX_SPEED), LEAF_LIFT_MAX, TOL, 'Gale');
  assertClose(leafHeight(WIND_MAX_SPEED / 4), LEAF_LIFT_MAX / 4, TOL, 'quarter');
  assertClose(leafHeight(5 * WIND_MAX_SPEED), LEAF_LIFT_MAX, TOL, 'faster than a Gale');
});

test('leafHeight of a negative or broken speed is 0, never NaN', () => {
  for (const s of [-10, NaN, Infinity, undefined, 'fast']) {
    assert(leafHeight(s) === 0, `speed ${s}: ${leafHeight(s)}`);
  }
});

test('obstacleHeight: rocks 0.8 x radius, stumps 0.6 x radius, broken radius 0', () => {
  assertClose(obstacleHeight(50, 'rock'), 40, TOL, 'rock');
  assertClose(obstacleHeight(50, 'trunk'), 30, TOL, 'trunk');
  assert(obstacleHeight(NaN, 'rock') === 0 && obstacleHeight(-5, 'trunk') === 0, 'broken radius');
});

// ---------- Blur weights ----------

test('gaussianWeights: center plus one side, all positive, shrinking away from the center', () => {
  const w = gaussianWeights(6, 2.5);
  assert(w.length === 7, `length ${w.length}`);
  for (let i = 1; i < w.length; i++) {
    assert(w[i] > 0 && w[i] < w[i - 1], `weight ${i}: ${w[i]} after ${w[i - 1]}`);
  }
});

test('gaussianWeights add up to 1 over both sides (the blur keeps the brightness)', () => {
  for (const [r, s] of [[6, 2.5], [3, 1], [8, 6]]) {
    const w = gaussianWeights(r, s);
    const total = w[0] + 2 * w.slice(1).reduce((a, b) => a + b, 0);
    assertClose(total, 1, 1e-6, `radius ${r}, sigma ${s}`);
  }
});

test('gaussianWeights: a tiny sigma keeps only the center; bad input uses the defaults', () => {
  const sharp = gaussianWeights(6, 0);
  assert(Math.abs(sharp[0] - 1) < 1e-9 && sharp.slice(1).every((v) => v === 0), `got ${Array.from(sharp)}`);
  const d = gaussianWeights(SHADOW_TAPS, SHADOW_BLUR);
  const bad = gaussianWeights(NaN, 'soft');
  assert(bad.length === d.length && bad.every((v, i) => Math.abs(v - d[i]) < 1e-9), 'bad input not defaulted');
});

if (typeof process !== 'undefined' && process.versions && process.versions.node) {
  process.exitCode = report() > 0 ? 1 : 0;
}
