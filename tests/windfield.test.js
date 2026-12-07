// Step 10e tests: the wind visualizer's data (src/windfield.js): the arrow grid and the wind streaks.
// Both show the wind plus the void's pull, sampled from the physics' own functions.
// Run with:  node tests/windfield.test.js

import { test, assert, assertClose, report } from './harness.js';
import {
  windAt, sampleWindField, createStreaks, stepStreaks, packStreaks, ARROW_FLOATS, STREAK_FLOATS,
} from '../src/windfield.js';
import { createWind, leafWind, suctionAt, createGusts } from '../src/physics.js';
import { createNoise } from '../src/noise.js';
import {
  WORLD_WIDTH, WORLD_HEIGHT, ARROW_SPACING, ARROW_MAX, STREAK_COUNT, STREAK_LIFE_MIN, STREAK_LIFE_MAX,
  STREAK_LENGTH_MAX, SUCTION_MAX, VOID_RADIUS, GUST_STRENGTH, GUST_SIZE, WIND_MAX_SPEED,
} from '../src/config.js';

const HW = WORLD_WIDTH / 2;
const HH = WORLD_HEIGHT / 2;
const gusty = (speed, bearing = 90, suction = 0) => createWind({
  bearing, speed, gustStrength: GUST_STRENGTH, gustSize: GUST_SIZE, suction, voidRadius: VOID_RADIUS,
}, createGusts(createNoise(5)));

// Arrow i of a sampled field as { x, y, angle, length }.
function arrow(field, i) {
  const o = i * ARROW_FLOATS;
  return { x: field.data[o], y: field.data[o + 1], angle: field.data[o + 2], length: field.data[o + 3] };
}

// ---------- Config ----------

test('arrows every 100 units, at most 45 long; 300 streaks living 1.5 to 3 s', () => {
  assert(ARROW_SPACING === 100 && ARROW_MAX === 45, `${ARROW_SPACING}, ${ARROW_MAX}`);
  assert(STREAK_COUNT === 300 && STREAK_LIFE_MIN === 1.5 && STREAK_LIFE_MAX === 3, `${STREAK_COUNT}, ${STREAK_LIFE_MIN}, ${STREAK_LIFE_MAX}`);
  assert(ARROW_FLOATS === 4 && STREAK_FLOATS === 5, `${ARROW_FLOATS}, ${STREAK_FLOATS}`);
});

// ---------- The field ----------

test('windAt is the physics wind plus the void\'s pull at that point', () => {
  const wind = gusty(300, 60, SUCTION_MAX);
  for (const [x, y] of [[100, 50], [-500, 200], [0, 0], [700, -400]]) {
    const w = windAt(wind, x, y);
    const a = leafWind(wind, x, y);
    const b = suctionAt(wind, x, y);
    assertClose(w.vx, a.vx + b.vx, 1e-9, `vx at (${x}, ${y})`);
    assertClose(w.vy, a.vy + b.vy, 1e-9, `vy at (${x}, ${y})`);
  }
});

test('windAt with no wind object is still air, not NaN', () => {
  const w = windAt(null, 10, 10);
  assert(w.vx === 0 && w.vy === 0, `got (${w.vx}, ${w.vy})`);
});

// ---------- Arrows ----------

test('a blowing wind gives a full 16 x 9 grid of 144 arrows at the square centers', () => {
  const field = sampleWindField(gusty(400));
  assert(field.count === 144, `count ${field.count}`);
  const first = arrow(field, 0);
  const last = arrow(field, field.count - 1);
  assert(first.x === -HW + 50 && first.y === -HH + 50, `first at (${first.x}, ${first.y})`);
  assert(last.x === HW - 50 && last.y === HH - 50, `last at (${last.x}, ${last.y})`);
});

test('each arrow points along windAt at its spot, and its length grows with the speed up to ARROW_MAX', () => {
  const wind = gusty(250, 30, SUCTION_MAX);
  const field = sampleWindField(wind);
  for (let i = 0; i < field.count; i++) {
    const a = arrow(field, i);
    const w = windAt(wind, a.x, a.y);
    const speed = Math.hypot(w.vx, w.vy);
    assertClose(a.angle, Math.atan2(w.vy, w.vx), 1e-5, `arrow ${i} angle`);
    assertClose(a.length, Math.min(ARROW_MAX, speed * (ARROW_MAX / (WIND_MAX_SPEED * (1 + GUST_STRENGTH)))), 1e-3, `arrow ${i} length`);
  }
});

test('a stronger wind gives longer arrows, and none is longer than ARROW_MAX', () => {
  const mean = (f) => { let s = 0; for (let i = 0; i < f.count; i++) s += arrow(f, i).length; return s / f.count; };
  const breeze = sampleWindField(gusty(100));
  const gale = sampleWindField(gusty(400));
  assert(mean(gale) > 2 * mean(breeze), `breeze ${mean(breeze).toFixed(1)}, gale ${mean(gale).toFixed(1)}`);
  for (let i = 0; i < gale.count; i++) assert(arrow(gale, i).length <= ARROW_MAX + 1e-6, `arrow ${i} too long`);
});

test('calm with no void: no arrows at all', () => {
  assert(sampleWindField(gusty(0)).count === 0, 'arrows in still air');
});

test('calm with the void pulling: arrows only inside the pull radius, pointing inward (and a little sideways)', () => {
  const field = sampleWindField(gusty(0, 90, SUCTION_MAX));
  assert(field.count > 0, 'no arrows around the void');
  for (let i = 0; i < field.count; i++) {
    const a = arrow(field, i);
    assert(Math.hypot(a.x, a.y) < VOID_RADIUS, `arrow at (${a.x}, ${a.y}) is outside the pull`);
    const inward = -(Math.cos(a.angle) * a.x + Math.sin(a.angle) * a.y);   // > 0: toward the center
    assert(inward > 0, `arrow at (${a.x}, ${a.y}) does not point inward`);
  }
});

test('a broken wind gives no arrows and does not throw', () => {
  for (const bad of [null, undefined, 'wind', {}]) {
    assert(sampleWindField(bad).count === 0, `wind ${bad}`);
  }
});

// ---------- Streaks ----------

test('new streaks are inside the world, at different ages so they do not all appear at once', () => {
  const s = createStreaks(300, 7);
  assert(s.count === 300, `count ${s.count}`);
  const ages = new Set();
  for (let i = 0; i < s.count; i++) {
    assert(Math.abs(s.x[i]) <= HW && Math.abs(s.y[i]) <= HH, `streak ${i} outside`);
    assert(s.life[i] >= STREAK_LIFE_MIN && s.life[i] <= STREAK_LIFE_MAX, `streak ${i} life ${s.life[i]}`);
    assert(s.age[i] >= 0 && s.age[i] < s.life[i], `streak ${i} age ${s.age[i]}`);
    ages.add(s.age[i].toFixed(2));
  }
  assert(ages.size > 100, `only ${ages.size} different ages`);
});

test('the same seed gives the same streaks', () => {
  const a = createStreaks(50, 3);
  const b = createStreaks(50, 3);
  for (let i = 0; i < 50; i++) assert(a.x[i] === b.x[i] && a.y[i] === b.y[i] && a.life[i] === b.life[i], `streak ${i}`);
});

test('a streak moves with the local field: in an even wind, exactly velocity x time', () => {
  const wind = createWind({ bearing: 90, speed: 300 });   // no gusts, no void: 300 units/s to the right
  const s = createStreaks(10, 1);
  for (let i = 0; i < 10; i++) { s.x[i] = -500; s.y[i] = 100 + i; s.age[i] = 0; s.life[i] = 3; }
  stepStreaks(s, wind, 1 / 30);   // (steps are clamped to 1/30 s, like the physics)
  for (let i = 0; i < 10; i++) {
    assertClose(s.x[i], -500 + 10, 1e-9, `streak ${i} x`);
    assertClose(s.y[i], 100 + i, 1e-9, `streak ${i} y`);
  }
});

test('streaks near the void curl in: they get closer to the center', () => {
  const wind = createWind({ speed: 0, suction: SUCTION_MAX, voidRadius: VOID_RADIUS });
  const s = createStreaks(1, 1);
  s.x[0] = 150; s.y[0] = 0; s.age[0] = 0; s.life[0] = 3;
  for (let k = 0; k < 10; k++) stepStreaks(s, wind, 1 / 60);
  assert(Math.hypot(s.x[0], s.y[0]) < 150 - 5, `still ${Math.hypot(s.x[0], s.y[0]).toFixed(1)} from the center`);
  assert(s.y[0] > 0, 'did not swirl counterclockwise');
});

test('a streak that has lived its life restarts somewhere new with age 0', () => {
  const wind = createWind({ bearing: 90, speed: 100 });
  const s = createStreaks(1, 1);
  s.x[0] = 0; s.y[0] = 300; s.age[0] = 1.99; s.life[0] = 2;
  stepStreaks(s, wind, 1 / 30);
  assert(s.age[0] === 0, `age ${s.age[0]}`);
  assert(!(Math.abs(s.x[0] - 3.33) < 0.1 && s.y[0] === 300), 'did not move to a new spot');
  assert(s.life[0] >= STREAK_LIFE_MIN && s.life[0] <= STREAK_LIFE_MAX, `life ${s.life[0]}`);
});

test('a streak blown out of the world restarts inside it; streaks never leave the world', () => {
  const wind = createWind({ bearing: 90, speed: 400 });
  const s = createStreaks(200, 4);
  for (let k = 0; k < 600; k++) {
    stepStreaks(s, wind, 1 / 30);
    for (let i = 0; i < s.count; i++) {
      assert(Math.abs(s.x[i]) <= HW && Math.abs(s.y[i]) <= HH, `frame ${k}: streak ${i} at (${s.x[i]}, ${s.y[i]})`);
    }
  }
});

test('a bad dt moves nothing; a huge dt is clamped to 1/30 s; nothing becomes NaN', () => {
  const wind = createWind({ bearing: 90, speed: 300 });
  const s = createStreaks(5, 2);
  for (let i = 0; i < 5; i++) { s.x[i] = 0; s.y[i] = 0; s.age[i] = 0; s.life[i] = 3; }
  stepStreaks(s, wind, NaN);
  stepStreaks(s, wind, -1);
  assert(s.x[0] === 0 && s.age[0] === 0, 'a bad dt moved a streak');
  stepStreaks(s, wind, 10);
  assertClose(s.x[0], 300 / 30, 1e-9, 'huge dt not clamped');
  stepStreaks(s, null, 1 / 30);
  for (let i = 0; i < 5; i++) assert(Number.isFinite(s.x[i]) && Number.isFinite(s.y[i]), `streak ${i} NaN`);
});

// ---------- Packing streaks for the GPU ----------

test('packStreaks: 5 floats each (x, y, angle, length, opacity); opacity 0 when calm', () => {
  const s = createStreaks(20, 9);
  const out = new Float32Array(20 * STREAK_FLOATS);
  const calm = packStreaks(s, gusty(0), 0, WIND_MAX_SPEED, out);
  assert(calm === 20, `wrote ${calm}`);
  for (let i = 0; i < 20; i++) assert(out[i * STREAK_FLOATS + 4] === 0, `streak ${i} visible in a calm`);
});

test('packStreaks: opacity grows with the wind, stays in [0, 1], and fades in at birth and out at death', () => {
  const s = createStreaks(3, 9);
  const out = new Float32Array(3 * STREAK_FLOATS);
  s.life.fill(2);
  s.age[0] = 0;      // just born
  s.age[1] = 1;      // middle of its life
  s.age[2] = 1.999;  // about to die
  packStreaks(s, gusty(400), 400, WIND_MAX_SPEED, out);
  const mid = out[STREAK_FLOATS + 4];
  assert(mid > 0.5 && mid <= 1, `middle of life at a Gale: ${mid}`);
  assert(out[4] < 0.05 && out[2 * STREAK_FLOATS + 4] < 0.05, `birth ${out[4]}, death ${out[2 * STREAK_FLOATS + 4]}`);
  packStreaks(s, gusty(100), 100, WIND_MAX_SPEED, out);
  assert(out[STREAK_FLOATS + 4] < mid, `a breeze (${out[STREAK_FLOATS + 4]}) is not fainter than a Gale (${mid})`);
});

test('packStreaks: each streak is stretched along its local wind, never longer than STREAK_LENGTH_MAX', () => {
  const wind = gusty(400);
  const s = createStreaks(30, 11);
  const out = new Float32Array(30 * STREAK_FLOATS);
  packStreaks(s, wind, 400, WIND_MAX_SPEED, out);
  for (let i = 0; i < 30; i++) {
    const o = i * STREAK_FLOATS;
    const w = windAt(wind, s.x[i], s.y[i]);
    assertClose(out[o + 2], Math.atan2(w.vy, w.vx), 1e-5, `streak ${i} angle`);
    assert(out[o + 3] > 0 && out[o + 3] <= STREAK_LENGTH_MAX + 1e-6, `streak ${i} length ${out[o + 3]}`);
  }
});

if (typeof process !== 'undefined' && process.versions && process.versions.node) {
  process.exitCode = report() > 0 ? 1 : 0;
}
