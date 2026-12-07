// Derby Day — boot and the game loop: a fixed-step simulation, the screens,
// the sound cues and the ?shot= scenes. Exposes window.__game for the
// playtest and window.__shotReady for the screenshot runner.
import { SCREEN_FULLTIME, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, STEP, VIEW, PLAYER } from './config.js';
import { World, EVENT_FULLTIME, EVENT_GOAL } from './world.js';
import { render } from './render.js';
import { Hud } from './hud.js';
import { Input } from './input.js';
import { Audio } from './audio.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') ?? 1) || 1;
const shotName = params.get('shot');

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const world = new World(seed);
const hud = new Hud();
const input = new Input();
const audio = new Audio();

let screen = SCREEN_TITLE;
let last = performance.now();
let acc = 0;
let frames = 0;
let shotReady = false;

// The game draws at 1280x720 and scales to fit the window, letterboxed.
function viewTransform() {
  const scale = Math.min(window.innerWidth / VIEW.width, window.innerHeight / VIEW.height);
  return { scale, ox: (window.innerWidth - VIEW.width * scale) / 2, oy: (window.innerHeight - VIEW.height * scale) / 2 };
}

function resize() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
window.addEventListener('resize', resize);
resize();

function startMatch() {
  audio.ensure();
  // The Space that starts the match must not also shoot the kickoff away.
  input.takeActions();
  if (screen === SCREEN_TITLE || screen === SCREEN_FULLTIME) {
    world.reset();
    screen = SCREEN_PLAY;
    audio.whistle(1);
  } else if (screen === SCREEN_PAUSED) {
    screen = SCREEN_PLAY;
  }
}

input.onStart = () => {
  if (screen === SCREEN_TITLE || screen === SCREEN_FULLTIME || screen === SCREEN_PAUSED) startMatch();
};
input.onPause = () => {
  if (screen === SCREEN_PLAY) screen = SCREEN_PAUSED;
  else if (screen === SCREEN_PAUSED) screen = SCREEN_PLAY;
};
input.onMute = () => {
  audio.ensure();
  audio.toggleMute();
};

function stepOnce(dt) {
  const actions = input.takeActions();
  let events = 0;
  if (screen === SCREEN_PAUSED) {
    // Frozen: the clock and the players hold while paused.
    return;
  }
  if (screen === SCREEN_PLAY) {
    // A click shoots toward the pointer when our player has the ball.
    if (actions.clickShoot && world.ball.owner && world.ball.owner.id === world.controlledId) {
      const t = viewTransform();
      const rect = canvas.getBoundingClientRect();
      const wx = (actions.clickShoot.x - rect.left - t.ox) / t.scale;
      const wy = (actions.clickShoot.y - rect.top - t.oy) / t.scale;
      world.kick(world.controlled(), wx, wy, PLAYER.shootPower);
    }
    const inputState = {
      moveX: input.moveX,
      moveY: input.moveY,
      shoot: actions.shoot,
      pass: actions.pass,
      switch: actions.switch,
    };
    events = world.step(dt, inputState, Boolean(shotName));
  } else {
    world.step(dt, {}, Boolean(shotName));
  }
  if (events & EVENT_GOAL) audio.goalCheer();
  if (events & EVENT_FULLTIME) {
    audio.fullTime();
    screen = SCREEN_FULLTIME;
  }
  if (world.kicked) {
    world.kicked = false;
    audio.kick();
  }
  if (world.phase === 'fulltime' && screen === SCREEN_PLAY) screen = SCREEN_FULLTIME;
}

function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  acc += dt;
  let steps = 0;
  while (acc >= STEP && steps < 8) {
    stepOnce(STEP);
    acc -= STEP;
    steps += 1;
  }
  if (steps === 8) acc = 0;

  const t = viewTransform();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#0e1526';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(t.scale, 0, 0, t.scale, t.ox, t.oy);
  render(ctx, world, screen, now / 1000);
  hud.update(world, screen);

  frames += 1;
  if (shotName && !shotReady && frames >= 2) {
    shotReady = true;
    window.__shotReady = true;
  }
  requestAnimationFrame(frame);
}

if (shotName) {
  const staged = stageShot(shotName, world);
  screen = staged.screen;
  if (screen === 'fulltime') audio.fullTime();
}

window.__game = {
  get screen() { return screen; },
  set screen(v) { screen = v; },
  world,
  get state() { return world.state; },
  startMatch,
};

requestAnimationFrame(frame);
