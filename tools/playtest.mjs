// Live play-test for Derby Day (entry-v2): loads the game with no ?shot,
// starts it with Space, plays with the keyboard, and checks the rules really
// work — the player moves, shooting and passing work, a goal counts, the
// keeper tracks the ball, tackles steal it, the clock runs out to full time,
// and the HUD follows. Then an autopilot plays a whole match headlessly to
// prove a match can be completed. Prints PASS/FAIL per check plus the requests
// made (all must be local).
import { createServer } from 'node:http';
import { createReadStream, statSync } from 'node:fs';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '../../shot-tools/node_modules/playwright-core/index.mjs';

const entry = resolve(fileURLToPath(new URL('..', import.meta.url)));
const gameRoot = join(entry, 'game');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8' };

const server = createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost');
  let pathname = decodeURIComponent(url.pathname);
  if (pathname.endsWith('/')) pathname += 'index.html';
  const file = resolve(join(gameRoot, normalize(pathname)));
  if (file !== gameRoot && !file.startsWith(gameRoot + sep)) { res.writeHead(403).end('forbidden'); return; }
  try { if (!statSync(file).isFile()) throw new Error('not a file'); } catch { res.writeHead(404).end('not found'); return; }
  res.writeHead(200, { 'content-type': MIME[extname(file).toLowerCase()] ?? 'application/octet-stream', 'cache-control': 'no-store' });
  createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;

const browser = await chromium.launch({
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const requests = [];
const errors = [];
page.on('request', (r) => requests.push(r.url()));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));

const results = [];
function check(name, ok, detail = '') {
  results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
}
const state = () => page.evaluate(() => window.__game.state);
const resetMatch = () => page.evaluate(() => {
  window.__game.world.reset();
  window.__game.screen = 'play';
});

await page.goto(`http://127.0.0.1:${port}/?seed=7`, { waitUntil: 'load' });
await page.waitForTimeout(800);
check('title screen shows', (await page.evaluate(() => window.__game.screen)) === 'title', `screen=${await page.evaluate(() => window.__game.screen)}`);

// Frame rate probe: the match clock must run in real time, so the page has to paint fast.
const fps = await page.evaluate(() => new Promise((resolve) => {
  let frames = 0;
  const start = performance.now();
  const tick = () => {
    frames += 1;
    if (performance.now() - start < 2000) requestAnimationFrame(tick);
    else resolve(Math.round(frames / 2));
  };
  requestAnimationFrame(tick);
}));
console.log(`fps probe: ${fps} fps`);
check('frame rate is playable (>=30fps)', fps >= 30, `${fps} fps`);

// Start with Space, and sample the kickoff at once — the press arrives within
// a third of a second, so the owner must still be the home forward.
await page.keyboard.press('Space');
await page.waitForTimeout(120);
const kickoff = await page.evaluate(() => ({ screen: window.__game.screen, owner: window.__game.world.ball.owner?.id ?? null }));
check('Space starts the game', kickoff.screen === 'play', `screen=${kickoff.screen}`);
check('controlled player starts with the ball', kickoff.owner === 'home-4', `owner=${kickoff.owner}`);
await page.waitForTimeout(300);

// Move: hold right + up for 1.5s; the controlled player must travel.
const before = await page.evaluate(() => {
  const g = window.__game;
  const p = g.world.players.find((q) => q.id === g.world.controlledId);
  return { x: p.x, y: p.y };
});
await page.keyboard.down('ArrowRight');
await page.keyboard.down('ArrowUp');
await page.waitForTimeout(1500);
await page.keyboard.up('ArrowUp');
await page.keyboard.up('ArrowRight');
const afterMove = await page.evaluate(() => {
  const g = window.__game;
  const p = g.world.players.find((q) => q.id === g.world.controlledId);
  return { x: p.x, y: p.y };
});
check('player moves with arrow keys', Math.hypot(afterMove.x - before.x, afterMove.y - before.y) > 60, `moved=${Math.round(Math.hypot(afterMove.x - before.x, afterMove.y - before.y))}px`);

// WASD moves too.
await resetMatch();
const wasdBefore = await page.evaluate(() => {
  const g = window.__game;
  const p = g.world.players.find((q) => q.id === g.world.controlledId);
  return { x: p.x, y: p.y };
});
await page.keyboard.down('KeyD');
await page.keyboard.down('KeyW');
await page.waitForTimeout(1000);
await page.keyboard.up('KeyW');
await page.keyboard.up('KeyD');
const wasdAfter = await page.evaluate(() => {
  const g = window.__game;
  const p = g.world.players.find((q) => q.id === g.world.controlledId);
  return { x: p.x, y: p.y };
});
check('player moves with WASD', Math.hypot(wasdAfter.x - wasdBefore.x, wasdAfter.y - wasdBefore.y) > 40, `moved=${Math.round(Math.hypot(wasdAfter.x - wasdBefore.x, wasdAfter.y - wasdBefore.y))}px`);

// Shoot: Space with the ball must send it flying toward goal. Sample
// promptly in a tight loop: the shot fires on the next frame, but a
// midfielder standing in the lane can pick it up within ~150ms, so a single
// late sample is a race, not a game failure.
await resetMatch();
await page.keyboard.press('Space');
let afterShoot = null;
for (let i = 0; i < 8; i++) {
  await page.waitForTimeout(16);
  afterShoot = await page.evaluate(() => {
    const b = window.__game.world.ball;
    return { owner: b.owner?.id ?? null, speed: Math.round(Math.hypot(b.vx, b.vy)), vx: Math.round(b.vx) };
  });
  if (afterShoot.owner === null && afterShoot.speed > 300 && afterShoot.vx > 0) break;
}
check('shoot sends the ball toward goal', afterShoot.owner === null && afterShoot.speed > 300 && afterShoot.vx > 0, `speed=${afterShoot.speed} vx=${afterShoot.vx} owner=${afterShoot.owner}`);

// Click to shoot toward the pointer. Sample promptly in a tight loop: the
// shot fires on the next frame, but an opponent can intercept it within
// ~150ms, so a single late sample is a race, not a game failure.
await resetMatch();
await page.mouse.click(1100, 360);
let afterClick = null;
for (let i = 0; i < 8; i++) {
  await page.waitForTimeout(16);
  afterClick = await page.evaluate(() => {
    const b = window.__game.world.ball;
    return { owner: b.owner?.id ?? null, speed: Math.round(Math.hypot(b.vx, b.vy)), vx: Math.round(b.vx) };
  });
  if (afterClick.owner === null && afterClick.speed > 300 && afterClick.vx > 0) break;
}
check('click shoots toward the pointer', afterClick.owner === null && afterClick.speed > 300 && afterClick.vx > 0, `speed=${afterClick.speed} vx=${afterClick.vx} owner=${afterClick.owner}`);

// The clock runs down: measure right after a fresh kickoff, before an
// attack can develop into a goal (a goal freezes the clock for 2.2s).
await resetMatch();
const clockBefore = (await state()).clock;
await page.waitForTimeout(2500);
const clockAfter = (await state()).clock;
check('match clock counts down', clockAfter < clockBefore - 1.0, `${clockBefore.toFixed(1)}s -> ${clockAfter.toFixed(1)}s`);

// Pass: X with the ball must find a mate (check quickly — the ball changes
// feet often in a derby, so sample while the receiver should still have it).
await resetMatch();
await page.keyboard.press('KeyX');
await page.waitForTimeout(700);
const afterPass = await page.evaluate(() => ({ owner: window.__game.world.ball.owner?.id ?? null }));
check('pass finds a teammate', afterPass.owner !== null && afterPass.owner !== 'home-4' && afterPass.owner.startsWith('home-'), `owner=${afterPass.owner}`);

// Q switches control to another mate.
await resetMatch();
const beforeSwitch = (await state()).controlledId;
await page.keyboard.press('KeyQ');
await page.waitForTimeout(200);
const afterSwitch = (await state()).controlledId;
check('Q switches controlled player', afterSwitch !== beforeSwitch, `${beforeSwitch} -> ${afterSwitch}`);

// Goalkeeper tracks the ball: put the ball high up the pitch and watch the keeper climb.
await resetMatch();
await page.evaluate(() => window.__game.world.debugPlaceBall(850, 120, null));
await page.waitForTimeout(1500);
const gk = await page.evaluate(() => {
  const g = window.__game.world.players.find((q) => q.id === 'away-0');
  return { y: Math.round(g.y) };
});
check('goalkeeper tracks the ball', gk.y < 330, `keeper y=${gk.y} (was ~360, ball at y=120)`);

// The away AI moves without any input from us.
const awayBefore = await page.evaluate(() => {
  const p = window.__game.world.players.find((q) => q.id === 'away-4');
  return { x: Math.round(p.x), y: Math.round(p.y) };
});
await page.waitForTimeout(2000);
const awayAfter = await page.evaluate(() => {
  const p = window.__game.world.players.find((q) => q.id === 'away-4');
  return { x: Math.round(p.x), y: Math.round(p.y) };
});
check('opponent AI moves on its own', Math.hypot(awayAfter.x - awayBefore.x, awayAfter.y - awayBefore.y) > 20, `moved=${Math.round(Math.hypot(awayAfter.x - awayBefore.x, awayAfter.y - awayBefore.y))}px`);

// Goal: stage a finish (keeper caught up the wrong side) and shoot low far-corner.
await resetMatch();
await page.evaluate(() => {
  const w = window.__game.world;
  w.debugTeleport('away-0', 1104, 315);
  w.debugTeleport('home-4', 990, 420);
  w.debugPlaceBall(1008, 420, 'home-4');
  w.kick(w.players.find((p) => p.id === 'home-4'), 1130, 425, 560);
});
await page.waitForTimeout(1200);
const afterGoal = await page.evaluate(() => ({
  score: window.__game.state.score,
  banner: window.__game.state.banner,
  phase: window.__game.state.phase,
  hudScore: document.getElementById('score-home').textContent,
  logTop: window.__game.state.log[0]?.text ?? '',
  particles: window.__game.state.particles,
}));
check('goal counts on the scoreboard', afterGoal.score.home === 1, `score=${afterGoal.score.home}-${afterGoal.score.away}`);
check('goal banner shows', afterGoal.banner && afterGoal.banner.title === 'GOAL!', JSON.stringify(afterGoal.banner));
check('HUD score updates', afterGoal.hudScore === '1', `HUD=${afterGoal.hudScore}`);
check('goal is logged in the match log', /GOAL/.test(afterGoal.logTop), afterGoal.logTop);
check('goal spawns confetti particles', afterGoal.particles > 20, `${afterGoal.particles} particles`);

// After the celebration the match kicks off again for the other team.
await page.waitForTimeout(2500);
const afterCelebration = await page.evaluate(() => ({
  phase: window.__game.state.phase,
  kickoffTeam: window.__game.world.kickoffTeam,
}));
check('kickoff follows a goal', afterCelebration.phase === 'play' && afterCelebration.kickoffTeam === 'away', `phase=${afterCelebration.phase} kickoffTeam=${afterCelebration.kickoffTeam}`);

// Tackle: put an Azure defender on the ball carrier and the ball must change feet.
await resetMatch();
await page.evaluate(() => {
  const w = window.__game.world;
  const b = w.ball;
  w.debugTeleport('away-1', b.x + 10, b.y);
});
await page.waitForTimeout(600);
const afterSteal = await page.evaluate(() => ({ owner: window.__game.world.ball.owner?.id ?? null }));
check('tackle steals the ball', afterSteal.owner !== null && afterSteal.owner.startsWith('away-'), `owner=${afterSteal.owner}`);

// Auto-switch: when Azure win the ball, control moves to the Crimson player nearest it.
await page.waitForTimeout(800);
const autoSwitch = await page.evaluate(() => {
  const g = window.__game;
  const c = g.world.players.find((p) => p.id === g.world.controlledId);
  const dists = g.world.players.filter((p) => p.team === 'home' && p.role !== 'GK')
    .map((p) => Math.hypot(p.x - g.world.ball.x, p.y - g.world.ball.y));
  const myD = Math.hypot(c.x - g.world.ball.x, c.y - g.world.ball.y);
  return { controlled: c.id, myD: Math.round(myD), nearest: Math.round(Math.min(...dists)) };
});
check('control auto-switches to nearest to the ball', autoSwitch.myD <= autoSwitch.nearest + 30, `controlled=${autoSwitch.controlled} dist=${autoSwitch.myD} nearest=${autoSwitch.nearest}`);

// Pause and resume.
await page.keyboard.press('KeyP');
await page.waitForTimeout(300);
check('P pauses', (await page.evaluate(() => window.__game.screen)) === 'paused', `screen=${await page.evaluate(() => window.__game.screen)}`);
await page.keyboard.press('KeyP');
await page.waitForTimeout(300);
check('P resumes', (await page.evaluate(() => window.__game.screen)) === 'play', `screen=${await page.evaluate(() => window.__game.screen)}`);

// Full time: wind the clock down and the match must end (a late goal adds a
// 2.2s celebration first, so poll for a while).
await page.evaluate(() => window.__game.world.debugSetClock(1.2));
let ft = null;
for (let i = 0; i < 16; i += 1) {
  await page.waitForTimeout(500);
  ft = await page.evaluate(() => ({
    screen: window.__game.screen,
    phase: window.__game.state.phase,
    ftScore: document.getElementById('ft-score').textContent,
  }));
  if (ft.screen === 'fulltime') break;
}
check('clock runs out to full time', ft.screen === 'fulltime' && ft.phase === 'fulltime', `screen=${ft.screen} phase=${ft.phase} score=${ft.ftScore}`);

// Play again from the full-time screen.
await page.keyboard.press('Space');
await page.waitForTimeout(300);
check('Space restarts after full time', (await page.evaluate(() => window.__game.screen)) === 'play', `screen=${await page.evaluate(() => window.__game.screen)}`);

const external = requests.filter((u) => !u.startsWith('http://127.0.0.1'));
check('zero external network requests', external.length === 0, `${requests.length} requests, external=${external.length}`);
check('zero console errors', errors.length === 0, errors.slice(0, 2).join(' | '));

console.log(results.join('\n'));
const passed = results.filter((r) => r.startsWith('PASS')).length;
console.log(`playtest: ${passed}/${results.length} passed`);

// ---- Autopilot: a whole match, headless, to prove it can be completed ----
const auto = await page.evaluate(() => {
  const g = window.__game;
  g.screen = 'paused'; // freeze the live loop while we step synchronously
  const w = g.world;
  w.reset();
  const STEP = 1 / 60;
  let steps = 0;
  let goals = 0;
  let lastScore = 0;
  while (w.phase !== 'fulltime' && steps < 60 * 200) {
    w.step(STEP, {}, true);
    steps += 1;
    const total = w.score.home + w.score.away;
    if (total > lastScore) {
      goals += 1;
      lastScore = total;
    }
  }
  return {
    phase: w.phase,
    seconds: +(steps / 60).toFixed(1),
    score: `${w.score.home}-${w.score.away}`,
    goals,
    shots: `${w.shots.home}-${w.shots.away}`,
  };
});
console.log(`autopilot full match: phase=${auto.phase} sim=${auto.seconds}s score=${auto.score} goals=${auto.goals} shots=${auto.shots}`);
console.log(`autopilot: ${auto.phase === 'fulltime' && auto.goals >= 1 ? 'PASS' : 'FAIL'} — match completes with goals`);

await browser.close();
server.close();
if (passed < results.length) process.exitCode = 1;
