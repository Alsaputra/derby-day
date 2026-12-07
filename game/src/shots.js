// Derby Day — screenshot staging and the demo bot.
// The demo bot plays Crimson the way a casual player would: chase the
// ball, dribble up the pitch, pass now and then, shoot at a corner in
// range. It is used to stage the screenshots and to play headless matches
// for tuning; it is not part of the match itself.

import { CONFIG, attackGoal, pitchCenter } from './config.js';
import { createMatch, stepMatch, dist } from './world.js';

const DT = 1 / 60;

function angleTo(ax, ay, bx, by) {
  return Math.atan2(by - ay, bx - ax);
}

function botState(world) {
  if (!world.demo) {
    world.demo = { passTimer: 0, shootSide: 1, lastShotAt: -10, aimTimer: 0, aimAngle: 0 };
  }
  return world.demo;
}

/** One frame of input for the Crimson side, from the demo bot's policy. */
export function demoBotInput(world) {
  const state = botState(world);
  const controlled = world.players.find((p) => p.id === world.controlledId);
  const input = { move: { x: 0, y: 0 }, shoot: false, shootAt: null, pass: false, switchPlayer: false, speedFactor: 0.9 };
  if (!controlled) return input;
  const ball = world.ball;

  if (ball.owner === controlled) {
    const goal = attackGoal('crimson');
    const d = dist(controlled.x, controlled.y, goal.x, goal.y);
    // A casual player's cadence: shoot in range, measured, not frantic,
    // and aim at a corner with a human's spread, not a sniper's.
    if (d < 220 && world.time - state.lastShotAt > 2.5) {
      state.shootSide *= -1;
      state.lastShotAt = world.time;
      const aim = 50 + world.rng() * 30;
      input.shootAt = { x: goal.x, y: goal.y + state.shootSide * aim };
      return input;
    }
    state.passTimer -= DT;
    if (state.passTimer <= 0) {
      state.passTimer = 1.4;
      // Pass when a teammate is clearly further up the pitch.
      const mates = world.players.filter((p) => p.team === 'crimson' && p !== controlled);
      const forward = mates.some((m) => m.x > controlled.x + 160);
      if (forward && world.rng() < 0.55) {
        input.pass = true;
        return input;
      }
    }
    // Dribble toward goal with a gentle sidestep.
    const a = angleTo(controlled.x, controlled.y, goal.x, goal.y) + Math.sin(world.time * 1.3) * 0.22;
    input.move = { x: Math.cos(a), y: Math.sin(a) };
    return input;
  }

  // No ball: chase it, but with a casual player's imperfect line — the
  // aim drifts a little and is only corrected every half second or so.
  state.aimTimer -= DT;
  if (state.aimTimer <= 0) {
    state.aimTimer = 0.5;
    state.aimAngle = (world.rng() - 0.5) * 0.5;
  }
  const a = angleTo(controlled.x, controlled.y, ball.x, ball.y) + state.aimAngle;
  input.move = { x: Math.cos(a), y: Math.sin(a) };
  return input;
}

/** Step the match once with the demo bot driving Crimson. */
export function stepDemo(world) {
  stepMatch(world, demoBotInput(world), DT);
}

/** Run a whole match headlessly and return its summary. */
export function simulateMatch(seed, opts = {}) {
  const world = createMatch(seed, opts);
  const maxSteps = Math.ceil(((opts.matchLength ?? CONFIG.matchLengthSeconds) + 30) * 60);
  for (let i = 0; i < maxSteps; i++) {
    if (world.phase === 'fulltime') break;
    stepDemo(world);
  }
  return {
    seed,
    score: { ...world.score },
    shots: { ...world.shots },
    saves: { ...world.saves },
    goals: world.events.filter((e) => e.type === 'goal').length,
    goalTimes: world.events.filter((e) => e.type === 'goal').map((e) => e.clock),
    fulltime: world.phase === 'fulltime',
    clock: world.clock,
  };
}

/**
 * Build a staged world for a screenshot.
 *  cover    — a few seconds into play, clock near 02:00, 0-0, ball upfield.
 *  play     — genuine open play, clock near 01:00, ball well upfield after
 *             a pass or shot since the last goal (never a kickoff frame).
 *  goal     — the celebration just after a goal (banner + confetti).
 *  fulltime — the full-time screen after a whole match.
 */
export function stageShot(shot, seed) {
  if (shot === 'cover') {
    const world = createMatch(seed);
    // Two seconds in: the kickoff has broken, the ball is moving upfield,
    // the score is still 0-0 and the clock still reads near 02:00.
    for (let i = 0; i < 120; i++) stepMatch(world, demoBotInput(world), DT);
    return { world, screen: 'game' };
  }
  if (shot === 'play') {
    const world = createMatch(seed);
    const c = pitchCenter();
    // The latest pass or shot must come after the latest goal, so the
    // frame is open play rather than the kickoff that follows a goal
    // (clocks count down, so a later event has a smaller clock).
    const actionAfterLastGoal = () => {
      const acts = world.events.filter((e) => e.type === 'pass' || e.type === 'shot');
      if (acts.length === 0) return false;
      const lastGoal = [...world.events].reverse().find((e) => e.type === 'goal');
      return !lastGoal || acts[acts.length - 1].clock < lastGoal.clock;
    };
    while (world.clock > 60 && world.phase !== 'fulltime') stepDemo(world);
    // Keep stepping until the ball is well away from the centre circle
    // and a pass or shot has happened since the last goal — a genuine
    // attack with the players spread, not the kickoff formation.
    let guard = 0;
    while (world.phase !== 'fulltime' && world.clock > 30 && guard < 3600) {
      if (
        world.phase === 'play' &&
        dist(world.ball.x, world.ball.y, c.x, c.y) > 250 &&
        actionAfterLastGoal()
      ) break;
      stepDemo(world);
      guard++;
    }
    return { world, screen: 'game' };
  }
  if (shot === 'goal') {
    const world = createMatch(seed);
    let steps = 0;
    while (world.phase !== 'goal' && steps < 60 * 115) {
      stepDemo(world);
      steps++;
    }
    // Step 0.8s into the celebration so the banner and confetti are up.
    for (let i = 0; i < 48; i++) stepMatch(world, demoBotInput(world), DT);
    return { world, screen: 'game' };
  }
  if (shot === 'fulltime') {
    const world = createMatch(seed);
    let steps = 0;
    while (world.phase !== 'fulltime' && steps < 60 * 160) {
      stepDemo(world);
      steps++;
    }
    return { world, screen: 'game' };
  }
  return { world: createMatch(seed), screen: 'game' };
}

/** Parse ?shot=…&seed=…&clock=… from a location search string. */
export function parseShotQuery(search) {
  const params = new URLSearchParams(search);
  return {
    shot: params.get('shot') || null,
    seed: Number(params.get('seed') || 7),
    clock: params.get('clock') ? Number(params.get('clock')) : null,
  };
}
