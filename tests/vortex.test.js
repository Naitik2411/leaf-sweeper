// Step 10d tests: the void's spiral and its capture glow (src/vortex.js). The void shader uses the same
// formula and the same constants. Run with:  node tests/vortex.test.js

import { test, assert, assertClose, report } from './harness.js';
import { armBrightness, updateGlow } from '../src/vortex.js';
import {
  VORTEX_ARMS, VORTEX_ARM_TWIST, VORTEX_SPIN, VORTEX_RADIUS, GLOW_DECAY, GLOW_PER_LEAF,
} from '../src/config.js';

const TOL = 1e-9;

// ---------- Config ----------

test('3 arms, twist 1.2, half a turn per second, vortex 70 units, glow 0.5 s and 0.08 per leaf', () => {
  assert(VORTEX_ARMS === 3 && VORTEX_ARM_TWIST === 1.2, `${VORTEX_ARMS}, ${VORTEX_ARM_TWIST}`);
  assertClose(VORTEX_SPIN, Math.PI, TOL, 'VORTEX_SPIN (radians per second)');
  assert(VORTEX_RADIUS === 70, `${VORTEX_RADIUS}`);
  assert(GLOW_DECAY === 0.5 && GLOW_PER_LEAF === 0.08, `${GLOW_DECAY}, ${GLOW_PER_LEAF}`);
});

// ---------- The arms ----------

test('armBrightness stays between 0 and 1', () => {
  for (let i = 0; i < 500; i++) {
    const b = armBrightness(1 + (i * 7.3) % 220, (i * 0.37) % (2 * Math.PI) - Math.PI, (i * 0.11) % 9);
    assert(b >= 0 && b <= 1, `got ${b}`);
  }
});

test('there are 3 arms: the pattern repeats every third of a turn', () => {
  for (const r of [20, 50, 120]) {
    for (const th of [0, 1, 2.5]) {
      assertClose(armBrightness(r, th + (2 * Math.PI) / 3, 0.7), armBrightness(r, th, 0.7), 1e-9, `r ${r}, angle ${th}`);
    }
  }
});

test('the arms turn counterclockwise as one piece: at time t, angle a looks like angle a - SPIN * t did at time 0', () => {
  for (const r of [20, 50, 150]) {
    const t = 0.4;
    for (const th of [0.3, 1.7, -2]) {
      assertClose(armBrightness(r, th, t), armBrightness(r, th - VORTEX_SPIN * t, 0), 1e-9, `r ${r}, angle ${th}`);
    }
  }
});

test('no winding: after 10 minutes the pattern is still the start pattern, only turned (every distance turns the same)', () => {
  const t = 600;
  for (const r of [5, 20, 50, 100, 200]) {
    for (const th of [0, 2.1, -1.3]) {
      assertClose(armBrightness(r, th, t), armBrightness(r, th - VORTEX_SPIN * t, 0), 1e-6, `r ${r}, angle ${th}`);
    }
  }
});

test('the arms curve: going outward at a fixed angle moves along the spiral (brightness changes)', () => {
  const values = new Set();
  for (let r = 10; r <= 70; r += 10) values.add(armBrightness(r, 0, 0).toFixed(3));
  assert(values.size >= 4, `only ${values.size} different values going outward`);
});

test('armBrightness is finite at the center and gives 0.5 (no arm) for broken input', () => {
  assert(Number.isFinite(armBrightness(0, 1, 1)), 'center gave NaN');
  for (const bad of [[NaN, 0, 0], [10, NaN, 0], [10, 0, NaN]]) {
    assert(armBrightness(...bad) === 0.5, `input (${bad}) gave ${armBrightness(...bad)}`);
  }
});

// ---------- The capture glow ----------

test('updateGlow: one swallowed leaf adds 0.08, and a quiet second fades it by e^(-1 / 0.5)', () => {
  assertClose(updateGlow(0, 1, 0), GLOW_PER_LEAF, TOL, 'one leaf');
  assertClose(updateGlow(0.5, 0, 1), 0.5 * Math.exp(-1 / GLOW_DECAY), TOL, 'one second');
});

test('updateGlow is capped at 1, never negative, and broken input does no harm', () => {
  assert(updateGlow(0.9, 50, 1 / 60) === 1, `capped: ${updateGlow(0.9, 50, 1 / 60)}`);
  assert(updateGlow(0, -5, 0) === 0, `negative count: ${updateGlow(0, -5, 0)}`);
  assert(updateGlow(NaN, 0, 0) === 0, `NaN glow: ${updateGlow(NaN, 0, 0)}`);
  assertClose(updateGlow(0.4, 0, NaN), 0.4, TOL, 'NaN dt: no fading');
  assertClose(updateGlow(0.4, 0, -1), 0.4, TOL, 'negative dt: no fading');
  assertClose(updateGlow(0.4, NaN, 0), 0.4, TOL, 'NaN count: nothing added');
});

test('updateGlow fades the same at 30 and 60 frames per second', () => {
  let a = 1;
  let b = 1;
  for (let i = 0; i < 30; i++) a = updateGlow(a, 0, 1 / 30);
  for (let i = 0; i < 60; i++) b = updateGlow(b, 0, 1 / 60);
  assertClose(a, b, 1e-9, '1 s of fading');
});

if (typeof process !== 'undefined' && process.versions && process.versions.node) {
  process.exitCode = report() > 0 ? 1 : 0;
}
