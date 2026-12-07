// Headless balance check: run autopilot matches for several seeds directly
// against the World class (no browser), and report scorelines and shots.
// Also checks determinism: the same seed stepped twice gives the same score.
import { World } from '../game/src/world.js';

const STEP = 1 / 60;

function runMatch(seed) {
  const w = new World(seed);
  let steps = 0;
  let goals = 0;
  while (w.phase !== 'fulltime' && steps < 60 * 200) {
    w.step(STEP, {}, true);
    steps += 1;
  }
  return { score: `${w.score.home}-${w.score.away}`, shots: `${w.shots.home}-${w.shots.away}`, sim: (steps / 60).toFixed(1), phase: w.phase, goals: w.score.home + w.score.away };
}

for (const seed of [1, 2, 3, 7, 18, 42, 73, 90, 123, 2026]) {
  const r = runMatch(seed);
  console.log(`seed=${seed} score=${r.score} shots=${r.shots} sim=${r.sim}s phase=${r.phase}`);
}

// Determinism: two runs of seed 7 must agree exactly.
const a = runMatch(7);
const b = runMatch(7);
console.log(`determinism seed=7: ${a.score === b.score && a.shots === b.shots ? 'PASS' : 'FAIL'} (${a.score} / ${b.score}, shots ${a.shots} / ${b.shots})`);
