// Derby Day — headless autopilot (my own verification script).
// Plays full matches in Node with the demo bot driving Crimson and the
// in-game AI driving Azure, then reports the scoreline distribution.
// Usage: node tools/autopilot.mjs [firstSeed] [count]

import { simulateMatch } from '../game/src/shots.js';

const firstSeed = Number(process.argv[2] ?? 1);
const count = Number(process.argv[3] ?? 20);

let fulltime = 0;
let scoreless = 0;
let blowouts = 0;
const totals = [];
console.log('seed  score  shots  saves  goals@clock');
for (let s = firstSeed; s < firstSeed + count; s++) {
  const r = simulateMatch(s);
  if (r.fulltime) fulltime++;
  if (r.score.crimson === 0 && r.score.azure === 0) scoreless++;
  if (Math.abs(r.score.crimson - r.score.azure) > 3) blowouts++;
  totals.push(r.score.crimson + r.score.azure);
  console.log(
    `${String(s).padStart(4)}  ${r.score.crimson}-${r.score.azure}   ${r.shots.crimson}-${r.shots.azure}   ${r.saves.crimson}-${r.saves.azure}   ${r.goalTimes.map((c) => Math.round(c)).join(',') || '-'}`,
  );
}
const avg = totals.reduce((a, b) => a + b, 0) / totals.length;
const perSide =
  totals.length === 0
    ? 0
    : totals.reduce((a, b) => a + b, 0) / totals.length / 2;
console.log(`\nfulltime ${fulltime}/${count}  scoreless ${scoreless}  blowouts(diff>3) ${blowouts}`);
console.log(`avg total goals ${avg.toFixed(2)} (per side ~${perSide.toFixed(2)})`);
console.log(`target: typically 2-3 goals per side, never 0-0, never a blowout`);
