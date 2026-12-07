// The void's swirl (step 10d). No WebGL here, so it can be tested on its own in Node.
// The void shader (voidFragment in shaders.js) uses the same formulas and the same constants.

import { VORTEX_ARMS, VORTEX_ARM_TWIST, VORTEX_SPIN, GLOW_DECAY, GLOW_PER_LEAF } from './config.js';

function isNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

// How bright the spiral arms are at distance r and angle theta (radians, counterclockwise from +x)
// at time t: 1 in the middle of an arm, 0 between arms.
//   phase = ARMS * (theta + TWIST * ln(r) - VORTEX_SPIN * t)
//   brightness = 0.5 + 0.5 * cos(phase)
// - ARMS * theta: the pattern repeats ARMS times around the circle (3 arms).
// - TWIST * ln(r): going outward shifts the angle, so each arm curls into a logarithmic spiral,
//   the shape of whirlpools and spiral galaxies (each turn is the same shape, only bigger).
// - VORTEX_SPIN * t: the whole pattern turns counterclockwise with time, as one piece. Because the arms
//   are spirals, a turning spiral looks like it flows inward.
//   (The first version turned the inside faster than the outside, like water in a drain. Then the arms
//   wind tighter every second, and after about a minute they are rings finer than a pixel: the "winding
//   problem" known from spiral galaxies. Tanishq chose turning as one piece, on Dec 7.)
// Broken input gives 0.5 (no arm), never NaN.
export function armBrightness(r, theta, t) {
  if (!isNumber(r) || !isNumber(theta) || !isNumber(t)) {
    return 0.5;
  }
  const radius = Math.max(r, 0.5);   // ln(0) is minus infinity: stay a little away from the center
  const phase = VORTEX_ARMS * (theta + VORTEX_ARM_TWIST * Math.log(radius) - VORTEX_SPIN * t);
  return 0.5 + 0.5 * Math.cos(phase);
}

// The capture glow, 0 to 1: it fades by e^(-dt / GLOW_DECAY) each frame (63% of the way to dark after
// GLOW_DECAY seconds, the same at any frame rate) and jumps by GLOW_PER_LEAF for each leaf swallowed.
// It is capped at 1, so a huge sweep cannot make it blinding. Broken input adds or fades nothing.
export function updateGlow(glow, removed, dt) {
  const current = isNumber(glow) ? Math.min(1, Math.max(0, glow)) : 0;
  const time = isNumber(dt) && dt > 0 ? dt : 0;
  const added = isNumber(removed) && removed > 0 ? removed * GLOW_PER_LEAF : 0;
  return Math.min(1, current * Math.exp(-time / GLOW_DECAY) + added);
}
