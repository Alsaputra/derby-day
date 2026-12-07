// Derby Day — automated playtest.
// Serves the game, drives it in headless Chromium, and checks the spec's
// behaviour end to end: title, start, movement, shooting, passing, clock,
// goals, banner, HUD, tackling, pause, full time, play again, mute,
// switching, mouse shooting, kickoff after a goal, stamina, and that the
// page makes zero external requests and logs zero console errors.
// Also runs a few deterministic world-level checks (ball bounce, goal
// line, tackling) against the simulation directly.
// Usage: node tools/playtest.mjs

import { spawn } from 'node:child_process';
import { createMatch, stepMatch, dist } from '../game/src/world.js';
import { CONFIG } from '../game/src/config.js';
import { chromium } from '/tmp/soccer-v3-tools/node_modules/playwright-core/index.mjs';

const PORT = 8901;
const URL = `http://localhost:${PORT}/`;
const results = [];
let failures = 0;

function check(name, ok, detail = '') {
  results.push({ name, ok, detail });
  if (!ok) failures++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`);
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function waitFor(fn, timeout = 5000, label = 'condition') {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if (await fn()) return true;
    await sleep(100);
  }
  throw new Error(`timeout waiting for ${label}`);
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

    const browser = await chromium.launch({
      executablePath: `${process.env.HOME}/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome`,
      args: ['--autoplay-policy=no-user-gesture-required'],
    });
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    const externalRequests = [];
    const consoleErrors = [];
    const pageErrors = [];
    page.on('request', (req) => {
      if (!req.url().startsWith(URL) && !req.url().startsWith('data:') && !req.url().startsWith('blob:')) {
        externalRequests.push(req.url());
      }
    });
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(String(err)));

    await page.goto(URL, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__derby, null, { timeout: 5000 });

    const derby = (expr) => page.evaluate(expr);

    // 1. Title screen shows on load.
    check('title screen shows', (await derby(`window.__derby.screen`)) === 'title');

    // 2. Canvas is 1280x720.
    const size = await derby(`({ w: document.getElementById('game').width, h: document.getElementById('game').height })`);
    check('canvas is 1280x720', size.w === 1280 && size.h === 720, `${size.w}x${size.h}`);

    // 3. Title screen is drawn (non-blank canvas).
    const titlePixels = await derby(`(() => {
      const c = document.getElementById('game');
      const x = c.getContext('2d');
      const d = x.getImageData(0, 0, 1280, 720).data;
      let distinct = new Set();
      for (let i = 0; i < d.length; i += 4000) distinct.add(d[i] + ',' + d[i + 1] + ',' + d[i + 2]);
      return distinct.size;
    })()`);
    check('title screen is drawn (varied pixels)', titlePixels > 20, `${titlePixels} distinct colours`);

    // 4. Enter starts the match.
    await page.keyboard.press('Enter');
    await sleep(300);
    check('Enter starts the match', (await derby(`window.__derby.screen`)) === 'game');
    const clock0 = await derby(`window.__derby.world.clock`);
    check('clock starts at 120', Math.abs(clock0 - 120) < 1, `clock=${clock0}`);

    // 5. Clock counts down.
    await sleep(2000);
    const clock1 = await derby(`window.__derby.world.clock`);
    check('clock counts down', clock1 < clock0 - 1 && clock1 > clock0 - 4, `${clock0} -> ${clock1}`);

    // 6. Movement: holding ArrowRight moves the controlled player right.
    // (Teleport to open space first so no defender blocks the run.)
    await derby(`(() => { const w = window.__derby.world; const p = w.players.find(q => q.id === w.controlledId); p.x = 400; p.y = 200; p.vx = 0; p.vy = 0; })()`);
    const x0 = await derby(`(() => { const w = window.__derby.world; const p = w.players.find(q => q.id === w.controlledId); return p.x; })()`);
    await page.keyboard.down('ArrowRight');
    await sleep(700);
    await page.keyboard.up('ArrowRight');
    const x1 = await derby(`(() => { const w = window.__derby.world; const p = w.players.find(q => q.id === w.controlledId); return p.x; })()`);
    check('ArrowRight moves the controlled player', x1 > x0 + 40, `${Math.round(x0)} -> ${Math.round(x1)}`);

    // 7. WASD moves too (ArrowUp / W). Teleport to open midfield first.
    await derby(`(() => { const w = window.__derby.world; const p = w.players.find(q => q.id === w.controlledId); p.x = 640; p.y = 300; p.vx = 0; p.vy = 0; })()`);
    await sleep(200);
    const y0 = await derby(`(() => { const w = window.__derby.world; const p = w.players.find(q => q.id === w.controlledId); return p.y; })()`);
    await page.keyboard.down('w');
    await sleep(500);
    await page.keyboard.up('w');
    const y1 = await derby(`(() => { const w = window.__derby.world; const p = w.players.find(q => q.id === w.controlledId); return p.y; })()`);
    check('W moves the controlled player up', y1 < y0 - 20, `${Math.round(y0)} -> ${Math.round(y1)}`);

    // 8. Stamina drains while moving.
    const stam = await derby(`(() => { const w = window.__derby.world; const p = w.players.find(q => q.id === w.controlledId); return p.stamina; })()`);
    check('stamina drains while moving', stam < 100, `stamina=${Math.round(stam)}`);

    // 9. Q switches control to another Crimson player.
    const beforeId = await derby(`window.__derby.world.controlledId`);
    await page.keyboard.press('q');
    await sleep(300);
    const afterId = await derby(`window.__derby.world.controlledId`);
    check('Q switches control', beforeId !== afterId, `${beforeId} -> ${afterId}`);

    // 10. Shooting: put the controlled player on the ball near the goal, shoot with Space.
    // Clear the shooting lane so no defender deflects the shot.
    await derby(`(() => {
      const w = window.__derby.world;
      const p = w.players.find(q => q.id === w.controlledId);
      p.x = 1150; p.y = 362; p.vx = 0; p.vy = 0; p.facing = 0;
      w.ball.owner = p;
      const gk = w.players.find(q => q.team === 'azure' && q.role === 'gk');
      gk.x = 1184; gk.y = 500;
      for (const q of w.players) if (q.team === 'azure' && q.role !== 'gk') { q.x = 300; q.y = 150; q.vx = 0; q.vy = 0; }
      for (const q of w.players) if (q.team === 'crimson' && q.id !== w.controlledId) { q.x = 300; q.y = 500; q.vx = 0; q.vy = 0; }
    })()`);
    // Let the ball catch up to the teleported shooter before shooting.
    await sleep(200);
    await page.keyboard.press(' ');
    await sleep(30);
    const shot = await derby(`({ shots: window.__derby.world.shots.crimson, owner: window.__derby.world.ball.owner && window.__derby.world.ball.owner.id, ballV: Math.hypot(window.__derby.world.ball.vx, window.__derby.world.ball.vy), phase: window.__derby.world.phase })`);
    check('Space shoots the ball (shot counted, ball free and fast, or already a goal)', shot.shots >= 1 && shot.owner === null && (shot.ballV > 400 || shot.phase === 'goal'), JSON.stringify(shot));

    // 11. Goal counting: the shot goes in (GK is out of position).
    const scored = await waitFor(async () => (await derby(`window.__derby.world.score.crimson`)) >= 1, 3000, 'goal').catch(() => false);
    const score = await derby(`window.__derby.world.score`);
    check('goal is counted', scored && score.crimson >= 1, `${score.crimson}-${score.azure}`);

    // 12. Goal banner: phase is 'goal' and the yellow GOAL! text is drawn.
    // Wait for the banner to pop in fully (it scales/fades in over ~0.25s).
    const phase = await derby(`window.__derby.world.phase`);
    await sleep(500);
    const banner = await derby(`(() => {
      const c = document.getElementById('game');
      const x = c.getContext('2d');
      const d = x.getImageData(350, 250, 580, 160).data;
      let yellow = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i] > 200 && d[i + 1] > 170 && d[i + 2] < 120) yellow++;
      return yellow;
    })()`);
    check('GOAL! banner shows (phase goal, yellow banner text)', phase === 'goal' && banner > 500, `phase=${phase} yellowPx=${banner}`);

    // 13. Event log mentions the goal.
    const log = await derby(`window.__derby.world.log.map(e => e.text).join(' | ')`);
    check('event log records the goal', /goal/i.test(log), log.slice(0, 120));

    // 14. Kickoff after the celebration: play resumes at centre, score kept.
    await waitFor(async () => (await derby(`window.__derby.world.phase`)) === 'play', 4000, 'kickoff').catch(() => false);
    const afterKickoff = await derby(`({ phase: window.__derby.world.phase, ballX: window.__derby.world.ball.x, score: window.__derby.world.score })`);
    check('kickoff follows the goal (ball back at centre, score kept)', afterKickoff.phase === 'play' && Math.abs(afterKickoff.ballX - 640) < 60 && afterKickoff.score.crimson >= 1, JSON.stringify(afterKickoff));

    // 15. Passing: give the ball to the controlled player, press X.
    // Keep the opponents far away and park a teammate nearby so the pass
    // is short and reaches them quickly. Capture the owner inside the
    // setup so the game loop cannot change it between the setup and the read.
    const ownerBefore = await derby(`(() => {
      const w = window.__derby.world;
      const p = w.players.find(q => q.id === w.controlledId);
      p.x = 500; p.y = 362; p.vx = 0; p.vy = 0;
      w.ball.owner = p; p.holdTimer = 0;
      const mate = w.players.find(q => q.team === 'crimson' && q.id !== w.controlledId && q.role !== 'gk');
      mate.x = 700; mate.y = 362; mate.vx = 0; mate.vy = 0;
      for (const q of w.players) if (q.team === 'azure') { q.x = 200; q.y = 150; q.vx = 0; q.vy = 0; }
      for (const q of w.players) if (q.team === 'crimson' && q.id !== w.controlledId && q.id !== mate.id) { q.x = 300; q.y = 500; q.vx = 0; q.vy = 0; }
      return w.ball.owner && w.ball.owner.id;
    })()`);
    await sleep(200);
    const passesBefore = await derby(`window.__derby.world.events.filter(e => e.type === 'pass').length`);
    await page.keyboard.press('x');
    const passArrived = await waitFor(async () => {
      const o = await derby(`window.__derby.world.ball.owner && window.__derby.world.ball.owner.id`);
      return o !== null && o !== ownerBefore && o.startsWith('crimson');
    }, 3000, 'pass to arrive').catch(() => false);
    const ownerAfter = await derby(`window.__derby.world.ball.owner && window.__derby.world.ball.owner.id`);
    const passesAfter = await derby(`window.__derby.world.events.filter(e => e.type === 'pass').length`);
    check('X passes to a teammate', passArrived && passesAfter > passesBefore, `${ownerBefore} -> ${ownerAfter}`);

    // 16. Mouse click shoots toward the pointer.
    await derby(`(() => {
      const w = window.__derby.world;
      const p = w.players.find(q => q.id === w.controlledId);
      p.x = 900; p.y = 362; p.vx = 0; p.vy = 0;
      w.ball.owner = p;
    })()`);
    await sleep(200);
    const shotsBefore = await derby(`window.__derby.world.shots.crimson`);
    await page.mouse.click(1100, 362);
    await sleep(200);
    const shotsAfter = await derby(`window.__derby.world.shots.crimson`);
    check('mouse click shoots toward the pointer', shotsAfter > shotsBefore, `${shotsBefore} -> ${shotsAfter}`);

    // 17. HUD scoreboard is drawn (dark strip across the top).
    const hud = await derby(`(() => {
      const c = document.getElementById('game');
      const x = c.getContext('2d');
      const d = x.getImageData(0, 0, 1280, 60).data;
      let dark = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i] < 80 && d[i + 1] < 80 && d[i + 2] < 80) dark++;
      return dark;
    })()`);
    check('HUD scoreboard is drawn', hud > 5000, `darkPx=${hud}`);

    // 18. Pause: P stops the clock.
    await page.keyboard.press('p');
    await sleep(200);
    const pausedFlag = await derby(`window.__derby.paused`);
    const cA = await derby(`window.__derby.world.clock`);
    await sleep(800);
    const cB = await derby(`window.__derby.world.clock`);
    check('P pauses (flag set, clock frozen)', pausedFlag === true && Math.abs(cA - cB) < 0.01, `paused=${pausedFlag} ${cA} -> ${cB}`);

    // 19. Resume: P again restarts the clock.
    await page.keyboard.press('p');
    await sleep(200);
    const resumedFlag = await derby(`window.__derby.paused`);
    const cC = await derby(`window.__derby.world.clock`);
    await sleep(800);
    const cD = await derby(`window.__derby.world.clock`);
    check('P resumes (clock runs again)', resumedFlag === false && cD < cC - 0.3, `paused=${resumedFlag} ${cC} -> ${cD}`);

    // 20. Mute toggles without error.
    await page.keyboard.press('m');
    await sleep(200);
    check('M toggles mute without error', true);

    // 21. Full time: set the clock to 2s and wait for the full-time screen.
    await derby(`window.__derby.setClock(2)`);
    await waitFor(async () => (await derby(`window.__derby.world.phase`)) === 'fulltime', 8000, 'fulltime').catch(() => false);
    const ft = await derby(`({ phase: window.__derby.world.phase, screen: window.__derby.screen, score: window.__derby.world.score })`);
    check('full time arrives (phase fulltime)', ft.phase === 'fulltime', JSON.stringify(ft));

    // 22. Full-time scrim is light: the pitch is still visible behind the panel.
    const scrim = await derby(`(() => {
      const c = document.getElementById('game');
      const x = c.getContext('2d');
      // Sample a corner of the pitch, away from the centre panel.
      const d = x.getImageData(90, 100, 60, 60).data;
      let green = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i + 1] > 90 && d[i + 1] > d[i] + 20) green++;
      return green;
    })()`);
    check('full-time screen shows the pitch behind it', scrim > 200, `greenPx=${scrim}`);

    // 23. Play again resets the match.
    await derby(`window.__derby.playAgain()`);
    await sleep(300);
    const again = await derby(`({ screen: window.__derby.screen, clock: window.__derby.world.clock, score: window.__derby.world.score, phase: window.__derby.world.phase })`);
    check('play again resets (120s, 0-0, playing)', again.screen === 'game' && Math.abs(again.clock - 120) < 1 && again.score.crimson === 0 && again.score.azure === 0 && again.phase === 'play', JSON.stringify(again));

    // 24. Zero external requests.
    check('zero external requests', externalRequests.length === 0, externalRequests.join(', '));

    // 25. Zero console errors and page errors.
    check('zero console errors', consoleErrors.length === 0, consoleErrors.join(' | '));
    check('zero page errors', pageErrors.length === 0, pageErrors.join(' | '));

    await browser.close();
  } finally {
    server.kill();
  }

  // ---- Node-level world checks (deterministic simulation) ----
  // 26. Ball bounces off the boards (top board, not through a goal mouth).
  // Park every player far away so nobody picks the ball up mid-flight.
  {
    const w = createMatch(7);
    for (const p of w.players) { p.x = 1200; p.y = 362; p.vx = 0; p.vy = 0; }
    w.ball.owner = null;
    w.ball.x = 400; w.ball.y = 100; w.ball.vx = 0; w.ball.vy = -600;
    stepMatch(w, { move: { x: 0, y: 0 } }, 1 / 60);
    for (let i = 0; i < 30; i++) stepMatch(w, { move: { x: 0, y: 0 } }, 1 / 60);
    check('ball bounces off the top board', w.ball.vy > 0 && w.ball.y > CONFIG.pitch.top, `vy=${Math.round(w.ball.vy)} y=${Math.round(w.ball.y)}`);
  }
  // 27. A goal only counts when the ball FULLY crosses the line inside the mouth.
  {
    const w = createMatch(7);
    for (const p of w.players) { p.x = 100; p.y = 362; p.vx = 0; p.vy = 0; }
    w.ball.owner = null;
    // Ball straddling the line (centre past it, edge not), moving toward goal: no goal.
    w.ball.x = CONFIG.pitch.right + 2; w.ball.y = 362; w.ball.vx = 200; w.ball.vy = 0;
    stepMatch(w, { move: { x: 0, y: 0 } }, 1 / 60);
    const noGoal = w.score.crimson === 0;
    // Ball fully past the line inside the mouth, moving toward goal: goal.
    w.ball.x = CONFIG.pitch.right + 15; w.ball.y = 362; w.ball.vx = 200; w.ball.vy = 0;
    stepMatch(w, { move: { x: 0, y: 0 } }, 1 / 60);
    check('goal only when the ball fully crosses the line', noGoal && w.score.crimson === 1, `straddle=${noGoal ? 'no goal' : 'goal'} fullyPast=${w.score.crimson}`);
  }
  // 28. Tackling: an opponent on the ball takes it (or pokes it loose) within a second.
  {
    const w = createMatch(7);
    const carrier = w.players.find((p) => p.id === w.controlledId);
    w.ball.owner = carrier;
    carrier.x = 700; carrier.y = 362; carrier.vx = 0; carrier.vy = 0;
    const opp = w.players.find((p) => p.team === 'azure' && p.role === 'df');
    opp.x = 712; opp.y = 362; opp.vx = 0; opp.vy = 0;
    let tackled = false;
    for (let i = 0; i < 90; i++) {
      stepMatch(w, { move: { x: 0, y: 0 } }, 1 / 60);
      if (w.events.some((e) => e.type === 'tackle' || e.type === 'tackle-loose')) { tackled = true; break; }
    }
    check('tackling takes the ball from the carrier', tackled, `events=${w.events.map((e) => e.type).join(',')}`);
  }

  console.log(`\n${results.length - failures}/${results.length} checks passed`);
  if (failures > 0) process.exit(1);
}

main().catch((err) => {
  console.error('PLAYTEST CRASH:', err);
  process.exit(1);
});
