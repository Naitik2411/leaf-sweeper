// Step 11 tests: the benchmark's math (src/bench.js): percentiles, FPS from frame times, the table.
// Run with:  node tests/bench.test.js

import { test, assert, assertClose, report } from './harness.js';
import { percentile, average, fpsStats, formatTable } from '../src/bench.js';

const range = (n) => Array.from({ length: n }, (_, i) => i + 1);   // 1, 2, ..., n

// ---------- percentile ----------

test('percentile: 50th of 1..100 is 50.5, 95th is 95.05 (straight line between neighbours)', () => {
  assertClose(percentile(range(100), 50), 50.5, 1e-9, 'p50');
  assertClose(percentile(range(100), 95), 95.05, 1e-9, 'p95');
});

test('percentile: 0th is the smallest, 100th the largest, and the input order does not matter', () => {
  const values = [5, 1, 9, 3, 7];
  assert(percentile(values, 0) === 1 && percentile(values, 100) === 9, 'ends');
  assert(percentile(values, 50) === 5, `median ${percentile(values, 50)}`);
  assert(values.join() === '5,1,9,3,7', 'the input was changed (sorted in place)');
});

test('percentile: broken values are left out, p is kept in [0, 100], no values gives null', () => {
  assert(percentile([NaN, 2, Infinity, 4, 'x', null], 50) === 3, 'broken values not left out');
  assert(percentile([1, 2, 3], 150) === 3 && percentile([1, 2, 3], -5) === 1, 'p not clamped');
  assert(percentile([], 50) === null && percentile(null, 50) === null && percentile([NaN], 50) === null, 'empty');
});

test('average: the mean of the good values; no values gives null', () => {
  assertClose(average([1, 2, 3, NaN]), 2, 1e-12, 'mean');
  assert(average([]) === null && average(undefined) === null, 'empty');
});

// ---------- fpsStats ----------

test('fpsStats: steady 60 FPS frames give fps 60 and low 60', () => {
  const s = fpsStats(new Array(120).fill(1000 / 60));
  assert(s.frames === 120, `frames ${s.frames}`);
  assertClose(s.fps, 60, 1e-6, 'fps');
  assertClose(s.low, 60, 1e-6, 'low');
});

test('fpsStats: "low" is the FPS of the slowest 5% of frames (1000 / 95th percentile frame time)', () => {
  const frames = new Array(90).fill(1000 / 60).concat(new Array(10).fill(1000 / 30));   // 10% slow frames
  const s = fpsStats(frames);
  assertClose(s.fps, 60, 1e-6, 'typical fps');
  assertClose(s.low, 30, 1e-6, 'low');
  const oneSlow = fpsStats(new Array(99).fill(1000 / 60).concat([50]));   // 1% slow: not in the worst 5%
  assert(oneSlow.low > 55, `one slow frame dragged low to ${oneSlow.low}`);
});

test('fpsStats: zero, negative, and broken frame times are left out; no frames gives nulls, never NaN', () => {
  const s = fpsStats([0, -5, NaN, 1000 / 60, 1000 / 60]);
  assert(s.frames === 2, `frames ${s.frames}`);
  const none = fpsStats([]);
  assert(none.frames === 0 && none.fps === null && none.low === null, JSON.stringify(none));
  const bad = fpsStats('fast');
  assert(bad.frames === 0 && bad.fps === null, JSON.stringify(bad));
});

// ---------- formatTable ----------

test('formatTable: a header line, a rule, and one line per row, with columns lined up', () => {
  const text = formatTable(
    [{ leaves: 1000, fps: 59.94, cpu: 1.234 }, { leaves: 5000, fps: 31.2, cpu: 10.5 }],
    [{ key: 'leaves', title: 'leaves' }, { key: 'fps', title: 'FPS', digits: 1 }, { key: 'cpu', title: 'CPU ms', digits: 2 }],
  );
  const lines = text.split('\n');
  assert(lines.length === 4, `${lines.length} lines`);
  assert(/^-+(\s+-+)*$/.test(lines[1]), `second line is not a rule: "${lines[1]}"`);
  assert(lines[2].includes('59.9') && lines[2].includes('1.23'), `row 1: "${lines[2]}"`);
  const col = (line, word) => line.indexOf(word);
  assert(col(lines[0], 'CPU ms') <= col(lines[2], '1.23') + 5 && lines[2].length === lines[3].length,
    'columns are not lined up');
});

test('formatTable: a missing or broken value shows as "-", and no rows still gives the header', () => {
  const text = formatTable([{ a: null, b: NaN }], [{ key: 'a', title: 'A' }, { key: 'b', title: 'B', digits: 1 }]);
  const row = text.split('\n')[2];
  assert(row.replace(/\s+/g, ' ').trim() === '- -', `row "${row}"`);
  const empty = formatTable([], [{ key: 'a', title: 'A' }]);
  assert(empty.split('\n').length === 2, `"${empty}"`);
});

if (typeof process !== 'undefined' && process.versions && process.versions.node) {
  process.exitCode = report() > 0 ? 1 : 0;
}
