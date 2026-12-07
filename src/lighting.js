// Lighting math (step 10c). No WebGL here, so it can be tested on its own in Node.
// The renderer turns these numbers into shader uniforms.

import {
  SUN_BEARING, SUN_ELEVATION, LEAF_LIFT_MAX, ROCK_HEIGHT, TRUNK_HEIGHT, SHADOW_BLUR, SHADOW_TAPS,
  WIND_MAX_SPEED,
} from './config.js';

function isNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

// The direction toward the sun, as a unit vector [x, y, z] (z points up, out of the ground).
//   bearing    compass degrees of where the sun is: 0 = up the screen, 90 = right, 315 = upper left
//   elevation  degrees above the ground, kept between 5 (low, long shadows) and 90 (straight overhead)
// A compass bearing measures from "up", clockwise, so x uses sin and y uses cos (as for the wind).
// The ground part has length cos(elevation) and the up part sin(elevation), so the total length is 1.
export function lightVector(bearing = SUN_BEARING, elevation = SUN_ELEVATION) {
  const b = (isNumber(bearing) ? bearing : SUN_BEARING) * (Math.PI / 180);
  const e = Math.min(90, Math.max(5, isNumber(elevation) ? elevation : SUN_ELEVATION)) * (Math.PI / 180);
  const ground = Math.cos(e);
  return [Math.sin(b) * ground, Math.cos(b) * ground, Math.sin(e)];
}

// Where the shadow of a point `height` units above the ground lands, relative to the point below it,
// as [dx, dy] in world units. A light ray going down through the point travels -light, so it drops
// `height` while moving sideways by height * (horizontal part / up part):
//   offset = -(light.x, light.y) * height / light.z
// That is height / tan(elevation), pointing away from the sun. Bad input gives no offset.
export function shadowOffset(height, light) {
  const L = Array.isArray(light) && light.length >= 3 && light.every(isNumber) ? light : lightVector();
  if (!isNumber(height) || height <= 0 || L[2] <= 1e-6) {
    return [0, 0];
  }
  const k = height / L[2];
  const dx = -L[0] * k;
  const dy = -L[1] * k;
  // A sun straight overhead has a horizontal part that is only rounding error: no offset.
  return Math.abs(dx) < 1e-9 && Math.abs(dy) < 1e-9 ? [0, 0] : [dx, dy];
}

// How high a leaf flies, from its speed: 0 when still, LEAF_LIFT_MAX at a Gale (WIND_MAX_SPEED) or
// faster, in a straight line between. A leaf blown hard is lifted off the ground, so its shadow
// moves away from it. A negative or broken speed counts as still.
export function leafHeight(speed) {
  if (!isNumber(speed) || speed <= 0) {
    return 0;
  }
  return LEAF_LIFT_MAX * Math.min(1, speed / WIND_MAX_SPEED);
}

// How tall an obstacle is: rocks ROCK_HEIGHT x radius (low domes), stumps TRUNK_HEIGHT x radius.
export function obstacleHeight(radius, kind) {
  if (!isNumber(radius) || radius <= 0) {
    return 0;
  }
  return radius * (kind === 'trunk' ? TRUNK_HEIGHT : ROCK_HEIGHT);
}

// Weights for a Gaussian blur, the center and one side: w[0] for the middle texel, w[i] for the texels
// i steps away on each side. The bell curve e^(-i^2 / (2 sigma^2)) gives near texels more weight than
// far ones; the weights are then divided by their total (both sides counted) so they add up to 1 and
// the blur does not make the shadow lighter or darker overall.
//   radius  how many texels on each side (the shader reads 2 * radius + 1 texels in a line)
//   sigma   how wide the bell is, in texels. Below 0.001 there is no blur: all weight on the center.
export function gaussianWeights(radius = SHADOW_TAPS, sigma = SHADOW_BLUR) {
  const r = isNumber(radius) && radius >= 0 ? Math.min(16, Math.floor(radius)) : SHADOW_TAPS;
  const s = isNumber(sigma) && sigma >= 0 ? sigma : SHADOW_BLUR;
  const w = new Float32Array(r + 1);
  if (s < 1e-3) {
    w[0] = 1;
    return w;
  }
  let total = 0;
  for (let i = 0; i <= r; i++) {
    w[i] = Math.exp(-(i * i) / (2 * s * s));
    total += i === 0 ? w[i] : 2 * w[i];
  }
  for (let i = 0; i <= r; i++) w[i] /= total;
  return w;
}
