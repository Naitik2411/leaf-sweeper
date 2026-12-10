import { test, assert, report } from './harness.js';
import { generateNormalMap } from '../src/material.js';

test('normal map contains the correct number of pixels', () => {
  const map = generateNormalMap(128);

  assert(map.width === 128);
  assert(map.height === 128);
  assert(map.data.length === 128 * 128 * 4);
});

test('decoded normals have approximately unit length', () => {
  const { data } = generateNormalMap(128);

  for (let i = 0; i < data.length; i += 4) {
    const x = data[i] / 255 * 2 - 1;
    const y = data[i + 1] / 255 * 2 - 1;
    const z = data[i + 2] / 255 * 2 - 1;

    const length = Math.hypot(x, y, z);

    assert(Math.abs(length - 1) < 0.015);
    assert(z > 0);
    assert(data[i + 3] === 255);
  }
});

test('normal map contains different surface normals', () => {
  const { data } = generateNormalMap(128);
  const normals = new Set();

  for (let i = 0; i < data.length; i += 4) {
    normals.add(`${data[i]},${data[i + 1]},${data[i + 2]}`);
  }

  assert(normals.size > 10);
});

test('normal map generation is deterministic', () => {
  const a = generateNormalMap(64).data;
  const b = generateNormalMap(64).data;

  assert(a.every((value, i) => value === b[i]));
});

if (typeof process !== 'undefined' &&
    process.versions && process.versions.node) {
  process.exitCode = report() > 0 ? 1 : 0;
}