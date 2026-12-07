// The wind visualizer's data (step 10e). No WebGL here, so it can be tested on its own in Node.
// Both pictures show the "field": at any point, the velocity a leaf there heads toward, which is the
// wind (with its gusts) plus the void's pull. They use the physics' own functions, so what you see is
// exactly what moves the leaves.
//   Arrows (V key): one per 100 x 100 square, pointing along the field, longer where it is stronger.
//   Streaks (while the wind blows): short-lived light lines carried along by the field.

import { leafWind, suctionAt } from './physics.js';
import { createRandom } from './random.js';
import {
  WORLD_WIDTH, WORLD_HEIGHT, MAX_DT, WIND_MAX_SPEED, GUST_STRENGTH, ARROW_SPACING, ARROW_MAX,
  STREAK_LIFE_MIN, STREAK_LIFE_MAX, STREAK_LENGTH_MAX, STREAK_STRETCH,
} from './config.js';

export const ARROW_FLOATS = 4;    // per arrow: x, y, angle, length
export const STREAK_FLOATS = 5;   // per streak: x, y, angle, length, opacity

const HW = WORLD_WIDTH / 2;
const HH = WORLD_HEIGHT / 2;
// Arrow length per unit of speed: the fastest wind (a Gale at its strongest gust, 400 x 1.6 = 640
// units/s) gives exactly ARROW_MAX.
const ARROW_SCALE = ARROW_MAX / (WIND_MAX_SPEED * (1 + GUST_STRENGTH));
const MAX_STREAKS = 5000;

function isNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

// smoothstep(a, b, x): 0 below a, 1 above b, a smooth S-curve between (the same as GLSL's).
function smoothstep(a, b, x) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

// The field at (x, y): the wind a leaf there feels (gusts included) plus the void's pull.
export function windAt(wind, x, y) {
  if (!wind || typeof wind !== 'object') {
    return { vx: 0, vy: 0 };
  }
  const a = leafWind(wind, x, y);
  const b = suctionAt(wind, x, y);
  return { vx: a.vx + b.vx, vy: a.vy + b.vy };
}

// ---------- Arrows ----------

// Sample the field at the center of each spacing x spacing square of the world.
// Returns { data, count }: data holds ARROW_FLOATS numbers per arrow (x, y, angle, length).
// Where the air is still (below 1 unit/s) there is no arrow. `out` can be passed in to reuse an array.
export function sampleWindField(wind, spacing = ARROW_SPACING, out = null) {
  const step = isNumber(spacing) && spacing >= 10 ? spacing : ARROW_SPACING;
  const cols = Math.floor(WORLD_WIDTH / step);
  const rows = Math.floor(WORLD_HEIGHT / step);
  const size = cols * rows * ARROW_FLOATS;
  const data = out instanceof Float32Array && out.length >= size ? out : new Float32Array(size);
  let count = 0;
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const x = -HW + step * (i + 0.5);
      const y = -HH + step * (j + 0.5);
      const w = windAt(wind, x, y);
      const speed = Math.sqrt(w.vx * w.vx + w.vy * w.vy);
      if (!(speed >= 1)) continue;   // still air (or a broken value): no arrow
      const o = count * ARROW_FLOATS;
      data[o] = x;
      data[o + 1] = y;
      data[o + 2] = Math.atan2(w.vy, w.vx);   // direction, radians counterclockwise from +x
      data[o + 3] = Math.min(ARROW_MAX, speed * ARROW_SCALE);
      count++;
    }
  }
  return { data, count };
}

// ---------- Streaks ----------

// count streaks at seeded random places, each with its own life (STREAK_LIFE_MIN to MAX seconds) and a
// random age within it, so they do not all appear and fade together.
export function createStreaks(count, seed = 1) {
  const n = isNumber(count) ? Math.max(0, Math.min(MAX_STREAKS, Math.floor(count))) : 0;
  const s = {
    count: n,
    x: new Float64Array(n),
    y: new Float64Array(n),
    age: new Float64Array(n),
    life: new Float64Array(n),
    random: createRandom(seed),
  };
  for (let i = 0; i < n; i++) {
    respawn(s, i);
    s.age[i] = s.random() * s.life[i];
  }
  return s;
}

// Restart streak i at a new random spot in the world, age 0, with a new life.
function respawn(s, i) {
  s.x[i] = (2 * s.random() - 1) * HW;
  s.y[i] = (2 * s.random() - 1) * HH;
  s.life[i] = STREAK_LIFE_MIN + (STREAK_LIFE_MAX - STREAK_LIFE_MIN) * s.random();
  s.age[i] = 0;
}

// Move every streak with the field for dt seconds (clamped to 1/30 s, like the physics):
//   position += field(position) * dt          (a plain Euler step: streaks are only a picture)
// A streak that has lived its life, or has been blown out of the world, restarts somewhere new.
export function stepStreaks(s, wind, dt) {
  if (!s || !isNumber(dt) || dt <= 0) {
    return;
  }
  const step = Math.min(dt, MAX_DT);
  for (let i = 0; i < s.count; i++) {
    const w = windAt(wind, s.x[i], s.y[i]);
    s.x[i] += w.vx * step;
    s.y[i] += w.vy * step;
    s.age[i] += step;
    if (!(s.age[i] < s.life[i]) || !(Math.abs(s.x[i]) <= HW) || !(Math.abs(s.y[i]) <= HH)) {
      respawn(s, i);   // the !(a < b) form also catches NaN
    }
  }
}

// Write the streaks for the GPU: STREAK_FLOATS numbers each (x, y, angle, length, opacity).
//   angle, length  along the field at the streak: length = speed x STREAK_STRETCH seconds, at most
//                  STREAK_LENGTH_MAX (a faster spot gives a longer line)
//   opacity        fade x strength. fade rises over the first 20% of the life and falls over the last
//                  30%, so streaks never pop in or out. strength = windSpeed / (0.6 x topSpeed), at most 1,
//                  so streaks get bolder as the player blows harder and vanish in a calm.
// Returns how many were written (no more than fit in `out`).
export function packStreaks(s, wind, windSpeed, topSpeed, out) {
  if (!s || !(out instanceof Float32Array)) {
    return 0;
  }
  const top = isNumber(topSpeed) && topSpeed > 0 ? topSpeed : WIND_MAX_SPEED;
  const strength = isNumber(windSpeed) && windSpeed > 0 ? Math.min(1, windSpeed / (0.6 * top)) : 0;
  const count = Math.min(s.count, Math.floor(out.length / STREAK_FLOATS));
  for (let i = 0; i < count; i++) {
    const w = windAt(wind, s.x[i], s.y[i]);
    const speed = Math.sqrt(w.vx * w.vx + w.vy * w.vy);
    const p = s.life[i] > 0 ? s.age[i] / s.life[i] : 1;
    const fade = smoothstep(0, 0.2, p) * (1 - smoothstep(0.7, 1, p));
    const o = i * STREAK_FLOATS;
    out[o] = s.x[i];
    out[o + 1] = s.y[i];
    out[o + 2] = Math.atan2(w.vy, w.vx);
    out[o + 3] = Math.min(STREAK_LENGTH_MAX, speed * STREAK_STRETCH);
    out[o + 4] = isNumber(fade) ? fade * strength : 0;
  }
  return count;
}
