// Benchmark math (step 11). No WebGL and no page elements here, so it is tested in Node.
// main.js runs the benchmark (leafDebug.bench()) and uses these to turn frame times into a table.

function isNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

function goodValues(values) {
  return Array.isArray(values) ? values.filter(isNumber) : [];
}

// The p-th percentile (0 to 100) of the good numbers in `values`: the value below which p% of them lie.
// Between two neighbours it takes the straight-line value: with the values sorted, the "rank" is
// p / 100 * (n - 1), and a rank of 4.5 lies halfway between the 5th and 6th values.
// Broken values are left out; no good values gives null. The input array is not changed.
export function percentile(values, p) {
  const sorted = goodValues(values).sort((a, b) => a - b);
  if (sorted.length === 0) {
    return null;
  }
  const q = Math.min(100, Math.max(0, isNumber(p) ? p : 50)) / 100;
  const rank = q * (sorted.length - 1);
  const low = Math.floor(rank);
  const high = Math.min(sorted.length - 1, low + 1);
  return sorted[low] + (rank - low) * (sorted[high] - sorted[low]);
}

// The mean of the good numbers, or null if there are none.
export function average(values) {
  const good = goodValues(values);
  return good.length === 0 ? null : good.reduce((a, b) => a + b, 0) / good.length;
}

// FPS from frame times in milliseconds (the time from one frame to the next).
//   fps  1000 / median frame time: the usual speed (the median ignores the odd slow frame)
//   low  1000 / 95th-percentile frame time: the speed of the slowest 5% of frames, which is what
//        a player notices as stutter
// Zero, negative, and broken frame times are left out. No frames gives nulls, never NaN.
export function fpsStats(frameTimes) {
  const good = goodValues(frameTimes).filter((t) => t > 0);
  if (good.length === 0) {
    return { frames: 0, fps: null, low: null };
  }
  return {
    frames: good.length,
    fps: 1000 / percentile(good, 50),
    low: 1000 / percentile(good, 95),
  };
}

// Plain-text table, easy to paste: a header line, a rule of dashes, one line per row.
//   rows     [{ key: value, ... }, ...]
//   columns  [{ key, title, digits }]: digits = decimal places for numbers (none = shown as is)
// Every cell is padded on the left to its column's width, so the columns line up. A missing or
// broken value shows as "-".
export function formatTable(rows, columns) {
  const cols = Array.isArray(columns) ? columns : [];
  const cell = (row, col) => {
    const v = row ? row[col.key] : undefined;
    if (typeof v === 'number') {
      if (!Number.isFinite(v)) return '-';
      return isNumber(col.digits) ? v.toFixed(col.digits) : String(v);
    }
    return v === null || v === undefined || v === '' ? '-' : String(v);
  };
  const body = (Array.isArray(rows) ? rows : []).map((row) => cols.map((col) => cell(row, col)));
  const widths = cols.map((col, i) => Math.max(String(col.title).length, ...body.map((r) => r[i].length)));
  const line = (cells) => cells.map((c, i) => c.padStart(widths[i])).join('  ');
  return [
    line(cols.map((c) => String(c.title))),
    widths.map((w) => '-'.repeat(w)).join('  '),
    ...body.map(line),
  ].join('\n');
}
