// Seeded random (mulberry32): the same seed always deals the same crowd,
// the same kickoff wobble and the same AI jitter, so a screenshot scene is
// repeatable and a match can be replayed exactly.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function random() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A random number in [min, max). */
export function range(random, min, max) {
  return min + random() * (max - min);
}

/** Pick one item from an array. */
export function pick(random, items) {
  return items[Math.floor(random() * items.length)];
}
