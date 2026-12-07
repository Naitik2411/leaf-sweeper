// Step 9c tests: smaller steps inside the void's pull (bug fix, Dec 7).
// The bug: after a big batch of leaves was blown into the void and the wind stopped, some leaves circled
// just outside the capture radius forever. Moving a leaf with the pull held fixed for a whole frame made a
// false stable orbit there. Inside the pull radius leaves now move in steps of at most VOID_STEP.
// Run with:  node tests/voidsteps.test.js

import { test, assert, report } from './harness.js';
import {
  stepLeaf, createWind, createGusts, advanceGusts, removeFinished, createLeaf,
} from '../src/physics.js';
import { createNoise } from '../src/noise.js';
import { createCrowd, countCells, shelterLeaves, spreadLeaves } from '../src/crowd.js';
import {
  VOID_STEP, LEAF_SEED, FRICTION, GUST_STRENGTH, GUST_SIZE, SPIN_AMOUNT, SUCTION_MAX, VOID_RADIUS,
  CAPTURE_RADIUS, OBSTACLES, PILE_CAP, SPREAD_SPEED, SHELTER,
} from '../src/config.js';

const voidOnly = () => createWind({ suction: SUCTION_MAX, voidRadius: VOID_RADIUS, captureRadius: CAPTURE_RADIUS, friction: FRICTION });

function same(a, b) {
  return a.x === b.x && a.y === b.y && a.vx === b.vx && a.vy === b.vy && a.angle === b.angle && a.spin === b.spin;
}

test('VOID_STEP is 1/240 s', () => {
  assert(VOID_STEP === 1 / 240, `VOID_STEP ${VOID_STEP}`);
});

// Tanishq's scenario: a tight block of 500 leaves blown at the void for 0.5 s, then no wind at all,
// with the pile rules on, at a given frame rate. Returns how many leaves are left after 12 s.
function blockIntoVoid(fps) {
  const dt = 1 / fps;
  const leaves = [];
  const n = 500;
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996;
    const r = 40 * Math.sqrt(i / n);
    leaves.push(createLeaf({
      x: 260 + r * Math.cos(a), y: r * Math.sin(a), vx: -400, vy: 0, angle: i,
      scale: 0.8 + 0.4 * ((i * 0.37) % 1), tint: (i * 0.618) % 1, spinFactor: 0.5, fade: 1,
    }));
  }
  const gusts = createGusts(createNoise(LEAF_SEED));
  const crowd = createCrowd();
  const settings = {
    bearing: 270, speed: 400, friction: FRICTION, gustStrength: GUST_STRENGTH, gustSize: GUST_SIZE,
    spinAmount: SPIN_AMOUNT, suction: SUCTION_MAX, voidRadius: VOID_RADIUS, captureRadius: CAPTURE_RADIUS,
    obstacles: OBSTACLES,
  };
  const rules = { cap: PILE_CAP, spreadSpeed: SPREAD_SPEED, shelter: SHELTER, obstacles: OBSTACLES };
  for (let f = 0; f < fps * 12; f++) {
    settings.speed = f * dt < 0.5 ? 400 : 0;
    const wind = createWind(settings, gusts);
    countCells(crowd, leaves);
    shelterLeaves(crowd, leaves, rules);
    for (const leaf of leaves) stepLeaf(leaf, dt, wind);
    countCells(crowd, leaves);
    spreadLeaves(crowd, leaves, dt, rules);
    advanceGusts(gusts, wind, dt);
    removeFinished(leaves);
  }
  return leaves.length;
}

test('the bug scenario: a 500-leaf block blown in, then no wind: every leaf is swallowed (60 FPS)', () => {
  const left = blockIntoVoid(60);
  assert(left === 0, `${left} leaves still circling after 12 s (44 before the fix)`);
});

test('the bug scenario at 30 FPS: every leaf is swallowed', () => {
  const left = blockIntoVoid(30);
  assert(left === 0, `${left} leaves still circling after 12 s (39 before the fix)`);
});

test('a single leaf moving sideways at 32.6 units from the center is caught within 3 s (30 and 60 FPS)', () => {
  for (const fps of [30, 60]) {
    const wind = voidOnly();
    const leaf = createLeaf({ x: 32.6, y: 0, vx: 0, vy: 143, angle: 0, scale: 1, fade: 1 });
    let t = 0;
    while (t < 3 && !leaf.captured) { stepLeaf(leaf, 1 / fps, wind); t += 1 / fps; }
    assert(leaf.captured, `${fps} FPS: still circling at r = ${Math.hypot(leaf.x, leaf.y).toFixed(1)} after 3 s`);
  }
});

test('inside the pull radius, a 1/30 s frame is exactly 8 steps of 1/240 s', () => {
  const wind = createWind({ suction: SUCTION_MAX, voidRadius: VOID_RADIUS, friction: FRICTION, spinAmount: 1 });
  const a = createLeaf({ x: 150, y: 40, vx: -50, vy: 80, angle: 0.3, scale: 1, spinFactor: 0.7, fade: 1 });
  const b = createLeaf({ x: 150, y: 40, vx: -50, vy: 80, angle: 0.3, scale: 1, spinFactor: 0.7, fade: 1 });
  stepLeaf(a, 1 / 30, wind);
  for (let i = 0; i < 8; i++) stepLeaf(b, 1 / 240, wind);
  assert(same(a, b), `one frame (${a.x}, ${a.y}) vs 8 small steps (${b.x}, ${b.y})`);
});

test('at 60 FPS a frame inside the pull radius is 4 steps of 1/240 s', () => {
  const wind = createWind({ suction: SUCTION_MAX, voidRadius: VOID_RADIUS, friction: FRICTION, spinAmount: 1 });
  const a = createLeaf({ x: 120, y: -60, vx: 30, vy: 20, angle: 1, scale: 1, spinFactor: -0.5, fade: 1 });
  const b = createLeaf({ x: 120, y: -60, vx: 30, vy: 20, angle: 1, scale: 1, spinFactor: -0.5, fade: 1 });
  stepLeaf(a, 1 / 60, wind);
  for (let i = 0; i < 4; i++) stepLeaf(b, 1 / 240, wind);
  assert(same(a, b), `one frame (${a.x}, ${a.y}) vs 4 small steps (${b.x}, ${b.y})`);
});

test('the same path at 30 and 60 FPS near the void (both use 1/240 s steps)', () => {
  const wind = voidOnly();
  const a = createLeaf({ x: 200, y: 50, vx: 0, vy: 0, angle: 0, scale: 1, fade: 1 });
  const b = createLeaf({ x: 200, y: 50, vx: 0, vy: 0, angle: 0, scale: 1, fade: 1 });
  for (let i = 0; i < 6; i++) stepLeaf(a, 1 / 30, wind);    // 0.2 s
  for (let i = 0; i < 12; i++) stepLeaf(b, 1 / 60, wind);   // 0.2 s
  const gap = Math.hypot(a.x - b.x, a.y - b.y);
  assert(gap < 1e-6, `positions differ by ${gap}`);
});

test('outside the pull radius nothing changes: same result with or without the void', () => {
  const withVoid = createWind({ bearing: 60, speed: 300, friction: FRICTION, spinAmount: 1, suction: SUCTION_MAX, voidRadius: VOID_RADIUS });
  const noVoid = createWind({ bearing: 60, speed: 300, friction: FRICTION, spinAmount: 1 });
  const a = createLeaf({ x: -500, y: 200, vx: 10, vy: 0, angle: 0.5, scale: 1, spinFactor: 0.8, fade: 1 });
  const b = createLeaf({ x: -500, y: 200, vx: 10, vy: 0, angle: 0.5, scale: 1, spinFactor: 0.8, fade: 1 });
  for (let i = 0; i < 30; i++) { stepLeaf(a, 1 / 30, withVoid); stepLeaf(b, 1 / 30, noVoid); }
  assert(same(a, b), `with the void (${a.x}, ${a.y}), without (${b.x}, ${b.y})`);
});

test('no suction means no extra steps, even inside the pull radius', () => {
  // Spin is updated once per step and is not exact, so splitting a frame changes it: a frame that is not
  // split differs from 8 small steps.
  const wind = createWind({ bearing: 90, speed: 200, friction: FRICTION, spinAmount: 1, suction: 0, voidRadius: VOID_RADIUS });
  const a = createLeaf({ x: 100, y: 0, vx: 150, vy: 0, angle: 0, scale: 1, spinFactor: 1, fade: 1 });
  const b = createLeaf({ x: 100, y: 0, vx: 150, vy: 0, angle: 0, scale: 1, spinFactor: 1, fade: 1 });
  stepLeaf(a, 1 / 30, wind);
  for (let i = 0; i < 8; i++) stepLeaf(b, 1 / 240, wind);
  assert(!same(a, b), 'the frame was split although the void does not pull');
});

test('never more than 8 steps: a huge frame is clamped to 1/30 s, which is exactly 8 small steps', () => {
  const wind = createWind({ suction: SUCTION_MAX, voidRadius: VOID_RADIUS, friction: FRICTION, spinAmount: 1 });
  const a = createLeaf({ x: 150, y: 40, vx: -50, vy: 80, angle: 0.3, scale: 1, spinFactor: 0.7, fade: 1 });
  const b = createLeaf({ x: 150, y: 40, vx: -50, vy: 80, angle: 0.3, scale: 1, spinFactor: 0.7, fade: 1 });
  stepLeaf(a, 5, wind);
  for (let i = 0; i < 8; i++) stepLeaf(b, 1 / 240, wind);
  assert(same(a, b), `huge frame (${a.x}, ${a.y}) vs 8 small steps (${b.x}, ${b.y})`);
});

test('a caught leaf still spirals in one step per frame (the capture animation is unchanged)', () => {
  const wind = voidOnly();
  const leaf = createLeaf({ x: 10, y: 0, vx: 0, vy: 0, angle: 0, scale: 1, fade: 1 });
  stepLeaf(leaf, 1 / 60, wind);   // caught on this step
  assert(leaf.captured, 'not caught');
  for (let i = 0; i < 36 && !leaf.done; i++) stepLeaf(leaf, 1 / 60, wind);
  assert(leaf.done, 'the 0.6 s spiral did not finish in 36 frames');
});

if (typeof process !== 'undefined' && process.versions && process.versions.node) {
  process.exitCode = report() > 0 ? 1 : 0;
}
