import { LEAF_WIDTH, LEAF_HEIGHT } from './config.js';

// 1. Generate small bumps and veins on the leaf.
// 2. Calculate the height difference in x and y directions.
// 3. Use the gradients to calculate the surface normal.
// 4. Convert the normal from [-1, 1] to RGB values.

export function leafHeightAt(u, v) {
  const y = v - 0.5;

  // Raised center vein
  const midrib = 0.4 * Math.exp(-1800 * y * y);

  // Smaller veins on both sides
  const phase = 2 * Math.PI * (6 * u - 3 * Math.abs(y));
  const veins = 0.2 * Math.pow(
    0.5 + 0.5 * Math.cos(phase), 8
  );

  // Small surface wrinkles
  const wrinkles = 0.08 *
    Math.sin(u * 40) *
    Math.cos(v * 35);

  return midrib + veins + wrinkles;
}

export function generateNormalMap(size = 128) {
  const data = new Uint8Array(size * size * 4);
  const step = 1 / size;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) / size;
      const v = (y + 0.5) / size;

      const dx = (
        leafHeightAt(u + step, v) -
        leafHeightAt(u - step, v)
      ) / (2 * step * LEAF_WIDTH);

      const dy = (
        leafHeightAt(u, v + step) -
        leafHeightAt(u, v - step)
      ) / (2 * step * LEAF_HEIGHT);

      // Calculate and normalize the surface normal
      const length = Math.hypot(dx, dy, 1);

      const nx = -dx / length;
      const ny = -dy / length;
      const nz = 1 / length;

      const i = (y * size + x) * 4;

      // Encode the normal into RGB
      data[i] = Math.round((nx * 0.5 + 0.5) * 255);
      data[i + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      data[i + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      data[i + 3] = 255;
    }
  }

  return { width: size, height: size, data };
}