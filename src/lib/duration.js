const UNITS = { s: 1_000, m: 60_000, h: 3_600_000, d: 86_400_000, w: 604_800_000 };

/** Parses "10m", "2h30m", "1d 12h" etc. into milliseconds. Returns null if invalid. */
export function parseDuration(input) {
  const str = input.toLowerCase().replace(/\s+/g, '');
  const re = /(\d+)([smhdw])/g;
  let total = 0;
  let consumed = 0;
  let match;
  while ((match = re.exec(str))) {
    total += Number(match[1]) * UNITS[match[2]];
    consumed += match[0].length;
  }
  if (consumed !== str.length || total <= 0) return null;
  return total;
}

/** 5400000 -> "1h 30m" */
export function formatDuration(ms) {
  const parts = [];
  for (const [unit, size] of [['d', UNITS.d], ['h', UNITS.h], ['m', UNITS.m], ['s', UNITS.s]]) {
    const n = Math.floor(ms / size);
    if (n > 0) {
      parts.push(`${n}${unit}`);
      ms -= n * size;
    }
  }
  return parts.join(' ') || '0s';
}
