// Derby Day — seeded random generator.
// Every bit of randomness in a match comes from here, so a given seed
// replays the same match. No Math.random anywhere in the simulation.

/** mulberry32: a small, fast, deterministic generator. */
export function createRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A float in [min, max). */
export function range(rng, min, max) {
  return min + rng() * (max - min);
}

/** An integer in [min, max]. */
export function intRange(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

/** Pick one item from an array. */
export function pick(rng, items) {
  return items[Math.floor(rng() * items.length)];
}

/** True with the given probability (0..1). */
export function chance(rng, p) {
  return rng() < p;
}

/** A value in [-spread, +spread]. */
export function spread(rng, amount) {
  return (rng() * 2 - 1) * amount;
}
