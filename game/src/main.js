// Derby Day — the game loop and glue.
// Owns the screen state (title / game), the pause flag, the fixed-step
// loop, sound triggers and the small test handle the playtest uses.

import { CONFIG } from './config.js';
import { createMatch, stepMatch } from './world.js';
import { drawScene } from './render.js';
import { drawHud } from './hud.js';
import { Input } from './input.js';
import { SoundFX } from './audio.js';
import { stageShot, parseShotQuery } from './shots.js';

const DT = 1 / 60;

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = parseShotQuery(window.location.search);

let world;
let screen = 'game';
let paused = false;
let lastEventIndex = 0;
let staged = false;

if (params.shot) {
  // Screenshot staging: a fixed moment, rendered once.
  const stagedState = stageShot(params.shot, params.seed);
  world = stagedState.world;
  screen = stagedState.screen;
  staged = true;
  lastEventIndex = world.events.length;
} else {
  world = createMatch(params.seed, params.clock ? { matchLength: params.clock } : {});
  screen = 'title';
}

const input = new Input(canvas);
const sfx = new SoundFX();

function playEventSounds() {
  for (; lastEventIndex < world.events.length; lastEventIndex++) {
    const e = world.events[lastEventIndex];
    if (e.type === 'shot') sfx.kick();
    else if (e.type === 'pass') sfx.pass();
    else if (e.type === 'goal') sfx.goal();
    else if (e.type === 'save') sfx.kick();
    else if (e.type === 'fulltime') sfx.whistle(true);
  }
}

function startMatch() {
  sfx.ensure();
  sfx.click();
  sfx.whistle(false);
  screen = 'game';
  paused = false;
  lastEventIndex = world.events.length;
}

function playAgain() {
  world = createMatch(world.seed + 1);
  screen = 'game';
  paused = false;
  lastEventIndex = world.events.length;
  sfx.ensure();
  sfx.click();
  sfx.whistle(false);
}

function frame(now) {
  const time = now / 1000;
  if (!staged) {
    input.pollMove();
    const edges = input.consumeEdges();
    const ui = input.consumeUi();
    if (ui.mute) sfx.toggleMute();
    if (ui.start) sfx.ensure();

    if (screen === 'title') {
      if (ui.start) startMatch();
    } else if (world.phase === 'fulltime') {
      if (ui.start) playAgain();
    } else {
      if (ui.pause) paused = !paused;
      if (!paused) {
        const stepInput = {
          move: input.move,
          shoot: edges.shoot,
          shootAt: edges.shootAt,
          pass: edges.pass,
          switchPlayer: edges.switchPlayer,
        };
        stepMatch(world, stepInput, DT);
        playEventSounds();
      }
    }
    drawScene(ctx, world, time);
    drawHud(ctx, world, screen, paused);
  }
  requestAnimationFrame(frame);
}

// A small handle for the automated playtest (read state, drive the match).
window.__derby = {
  get world() {
    return world;
  },
  get screen() {
    return screen;
  },
  get paused() {
    return paused;
  },
  get staged() {
    return staged;
  },
  version: 'derby-day-v3',
  start: () => startMatch(),
  playAgain: () => playAgain(),
  setClock: (seconds) => {
    world.clock = seconds;
  },
  setPaused: (value) => {
    paused = value;
  },
};

if (staged) {
  drawScene(ctx, world, 1.0);
  drawHud(ctx, world, screen, false);
  // Keep rendering so crowd and confetti settle the same way every run.
  requestAnimationFrame(function stagedFrame(now) {
    drawScene(ctx, world, 1.0);
    drawHud(ctx, world, screen, false);
    requestAnimationFrame(stagedFrame);
  });
} else {
  requestAnimationFrame(frame);
}
