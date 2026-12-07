// Static server + screenshot runner for Derby Day (entry-v2). Serves
// entry-v2/game on localhost, loads each scene from shots.json, waits for
// window.__shotReady, and saves a real render of the game's own code as
// screenshots/<name>.jpg. Also records every network request and console
// error to prove the game is offline.
import { createServer } from 'node:http';
import { createReadStream, statSync } from 'node:fs';
import { readFileSync } from 'node:fs';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '../../shot-tools/node_modules/playwright-core/index.mjs';

const entry = resolve(fileURLToPath(new URL('..', import.meta.url)));
const gameRoot = join(entry, 'game');
const shots = JSON.parse(readFileSync(join(entry, 'shots.json'), 'utf8'));

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
};

const server = createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost');
  let pathname = decodeURIComponent(url.pathname);
  if (pathname.endsWith('/')) pathname += 'index.html';
  const file = resolve(join(gameRoot, normalize(pathname)));
  if (file !== gameRoot && !file.startsWith(gameRoot + sep)) { res.writeHead(403).end('forbidden'); return; }
  try {
    if (!statSync(file).isFile()) throw new Error('not a file');
  } catch { res.writeHead(404).end('not found'); return; }
  res.writeHead(200, { 'content-type': MIME[extname(file).toLowerCase()] ?? 'application/octet-stream', 'cache-control': 'no-store' });
  createReadStream(file).pipe(res);
});

await new Promise((resolveListen) => server.listen(0, '127.0.0.1', resolveListen));
const port = server.address().port;
console.log(`serving game/ on http://127.0.0.1:${port}`);

const browser = await chromium.launch({
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required'],
});

for (const shot of shots) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const requests = [];
  const errors = [];
  page.on('request', (r) => requests.push(r.url()));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`http://127.0.0.1:${port}/${shot.query}`, { waitUntil: 'load' });
  try {
    await page.waitForFunction(() => window.__shotReady === true, { timeout: 30000 });
  } catch {
    console.log(`SHOT ${shot.name}: __shotReady never fired`);
  }
  await page.waitForTimeout(300);
  const state = await page.evaluate(() => {
    const g = window.__game;
    return g ? { screen: g.screen, score: g.state.score, clock: Math.round(g.state.clock), phase: g.state.phase, banner: g.state.banner, shots: g.state.shots, log: g.state.log.slice(0, 2).map((e) => e.text) } : null;
  });
  await page.screenshot({ path: join(entry, 'screenshots', shot.name), type: 'jpeg', quality: 80 });
  const external = requests.filter((u) => !u.startsWith('http://127.0.0.1'));
  console.log(`SHOT ${shot.name}: requests=${requests.length} external=${external.length} consoleErrors=${errors.length} state=${JSON.stringify(state)}`);
  if (errors.length) console.log('  errors:', errors.slice(0, 3));
  await page.close();
}

await browser.close();
server.close();
console.log('done');
