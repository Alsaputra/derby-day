// Derby Day — the entry program.
//   node main.ts                 build the hand-in: copy game/ and
//                                screenshots/ to the output directory and
//                                write dossier.json there.
//   node main.ts --serve [port]  serve game/ over HTTP for play-testing.
// Node standard library only; the build is deterministic — two runs write
// the same bytes.

import { buildDossier } from './vendor/makefun-game.ts';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname);
const OUTPUT = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

function copyTree(src: string, dst: string): void {
  mkdirSync(dst, { recursive: true });
  const entries = readdirSync(src, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1));
  for (const entry of entries) {
    const from = join(src, entry.name);
    const to = join(dst, entry.name);
    if (entry.isDirectory()) copyTree(from, to);
    else if (entry.isFile()) copyFileSync(from, to);
  }
}

function build(): void {
  const outDir = resolve(OUTPUT);
  for (const name of ['game', 'screenshots', 'dossier.json']) {
    const target = join(outDir, name);
    if (existsSync(target)) rmSync(target, { recursive: true, force: true });
  }
  mkdirSync(outDir, { recursive: true });
  copyTree(join(ROOT, 'game'), join(outDir, 'game'));
  copyTree(join(ROOT, 'screenshots'), join(outDir, 'screenshots'));
  const dossier = buildDossier(outDir, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
  });
  writeFileSync(join(outDir, 'dossier.json'), dossier);
  const gameBytes = readdirSync(join(outDir, 'game'), { recursive: true }).length;
  console.log(`wrote ${outDir} (dossier.json ${dossier.length} bytes, game/ ${gameBytes} entries)`);
}

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
};

function serve(port: number): void {
  const gameDir = join(ROOT, 'game');
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    let path = decodeURIComponent(url.pathname);
    if (path === '/') path = '/index.html';
    const file = resolve(join(gameDir, path));
    if (!file.startsWith(gameDir) || !existsSync(file) || !statSync(file).isFile()) {
      res.writeHead(404, { 'content-type': 'text/plain' });
      res.end('not found');
      return;
    }
    res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' });
    res.end(readFileSync(file));
  });
  server.listen(port, () => {
    console.log(`Derby Day at http://localhost:${port}/`);
  });
}

const args = process.argv.slice(2);
if (args[0] === '--serve') {
  const port = Number(args[1] ?? 8080);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    console.error('usage: node main.ts --serve [port]');
    process.exit(1);
  }
  serve(port);
} else if (args.length === 0) {
  build();
} else {
  console.error('usage: node main.ts [--serve [port]]');
  process.exit(1);
}
