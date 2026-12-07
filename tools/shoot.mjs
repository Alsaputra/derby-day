// Derby Day — screenshot capture.
// Serves the game, opens each staged shot (?shot=...&seed=...), and saves
// a 1280x720 JPEG under screenshots/. Each file must stay under 256 KiB;
// the quality is lowered and the shot retaken if it does not.
// Usage: node tools/shoot.mjs

import { spawn } from 'node:child_process';
import { writeFileSync, statSync, mkdirSync, existsSync } from 'node:fs';
import { chromium } from '/tmp/soccer-v3-tools/node_modules/playwright-core/index.mjs';

const PORT = 8902;
const URL = `http://localhost:${PORT}/`;
const SHOTS = [
  { name: '1-cover.jpg', shot: 'cover', seed: 4 },
  { name: '2-play.jpg', shot: 'play', seed: 3 },
  { name: '3-goal.jpg', shot: 'goal', seed: 23 },
  { name: '4-fulltime.jpg', shot: 'fulltime', seed: 22 },
];
const MAX_BYTES = 262144;

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function waitServer() {
  const start = Date.now();
  while (Date.now() - start < 10000) {
    try {
      const res = await fetch(URL);
      if (res.ok) return;
    } catch {
      // not up yet
    }
    await sleep(200);
  }
  throw new Error('server did not come up');
}

async function main() {
  const server = spawn('node', ['main.ts', '--serve', String(PORT)], {
    cwd: process.cwd(),
    stdio: 'ignore',
  });
  try {
    await waitServer();
    mkdirSync('screenshots', { recursive: true });
    const browser = await chromium.launch({
      executablePath: `${process.env.HOME}/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome`,
    });
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    for (const s of SHOTS) {
      await page.goto(`${URL}?shot=${s.shot}&seed=${s.seed}`, { waitUntil: 'load' });
      await page.waitForFunction(() => window.__derby && window.__derby.staged, null, { timeout: 5000 });
      // Let the crowd and confetti settle so the frame is stable.
      await sleep(600);
      let quality = 88;
      for (;;) {
        const buf = await page.locator('#game').screenshot({ type: 'jpeg', quality });
        const path = `screenshots/${s.name}`;
        writeFileSync(path, buf);
        const size = statSync(path).size;
        console.log(`${s.name} (${s.shot}, seed ${s.seed}): ${size} bytes, quality ${quality}`);
        if (size <= MAX_BYTES || quality <= 50) break;
        quality -= 12;
      }
      const state = await page.evaluate(() => {
        const w = window.__derby.world;
        return { phase: w.phase, clock: Math.round(w.clock), score: w.score, shots: w.shots };
      });
      console.log(`  state: ${JSON.stringify(state)}`);
    }
    await browser.close();
    console.log('done. shots.json queries:');
    for (const s of SHOTS) console.log(`  ${s.name} -> ?shot=${s.shot}&seed=${s.seed}`);
  } finally {
    server.kill();
  }
}

main().catch((err) => {
  console.error('SHOOT CRASH:', err);
  process.exit(1);
});
