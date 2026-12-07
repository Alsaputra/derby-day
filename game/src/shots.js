// The screenshot scenes behind ?shot=kickoff|play|goal|end. Each one plays
// the real rules forward from a fresh world for a fixed stretch, steered by
// the autopilot, so each frame is what a real match looks like and the same
// seed always gives the same frame.
import { EVENT_FULLTIME, EVENT_GOAL } from './world.js';
import { GOAL, MATCH_SECONDS, PITCH, STEP } from './config.js';

const PLAY_SECONDS = 50;
const LIMIT_SECONDS = 900;
const CENTRE_Y = PITCH.y + PITCH.height / 2;
const GOAL_LINE_RIGHT = PITCH.x + PITCH.width;

function stepAuto(world, seconds) {
  let events = 0;
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    events |= world.step(STEP, {}, true);
    if (events & (EVENT_FULLTIME | EVENT_GOAL)) break;
  }
  return events;
}

/** Step the match forward, playing through goals: the clock always reads the
 *  full stretch, so a play frame is open play at ~50 seconds, not a goal
 *  celebration frozen two seconds in. */
function stepSeconds(world, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) world.step(STEP, {}, true);
}

/** A goal, staged for the camera: try the autopilot first, then script one.
 *  A goal only counts once the match has had time to develop (at least 25
 *  match-seconds), so the frame's clock and shot count read true — a goal in
 *  the first three seconds with three shots already taken does not. */
function stageGoal(world) {
  let elapsed = 0;
  for (let t = 0; t < 60; t += 1) {
    const events = stepAuto(world, 1);
    elapsed += 1;
    if (events & EVENT_FULLTIME) break;
    if (events & EVENT_GOAL) {
      if (elapsed >= 25) {
        stepAuto(world, 0.7);
        return;
      }
      // Too early for the camera: wait out the celebration, then keep playing.
      for (let i = 0; i < 3.2 / STEP; i += 1) world.step(STEP, {}, true);
    }
  }
  // Still no goal: stage a finish in the live match — the keeper caught up
  // the wrong side after a cross, the home forward ten yards out, low into
  // the far corner. kickoff() first, not reset(): everyone goes back to
  // their formation spots (so nobody stands in the staged finish) while the
  // clock, the score and the shot count stay honest.
  const fw = world.players.find((p) => p.id === 'home-4');
  const gx = GOAL_LINE_RIGHT;
  world.kickoff('home');
  world.debugTeleport('away-0', gx - 30, CENTRE_Y - 45);
  world.debugTeleport('home-4', gx - 130, CENTRE_Y + 60);
  world.debugPlaceBall(gx - 112, CENTRE_Y + 60, 'home-4');
  fw.angle = 0;
  world.shots.home += 1;
  world.kick(fw, gx, CENTRE_Y + 65, 560);
  for (let i = 0; i < 2 / STEP; i += 1) {
    const events = world.step(STEP, {}, true);
    if (events & EVENT_GOAL) break;
  }
  // Hold the frame while the confetti is still in the air.
  for (let i = 0; i < 0.6 / STEP; i += 1) world.step(STEP, {}, true);
}

/**
 * Set `world` to the named scene (kickoff, play, goal or end; any other name
 * is kickoff) and return the screen to draw over it.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'goal') {
    stageGoal(world);
    return { screen: 'play' };
  }
  if (name === 'end') {
    // A lead first, then the clock runs out: a full-time screen that says something.
    stageGoal(world);
    if (world.phase === 'celebrate') {
      for (let i = 0; i < 3.2 / STEP; i += 1) world.step(STEP, {}, true);
    }
    world.debugSetClock(4);
    for (let i = 0; i < LIMIT_SECONDS / STEP; i += 1) {
      const events = world.step(STEP, {}, true);
      if (events & EVENT_FULLTIME) break;
    }
    return { screen: 'fulltime' };
  }
  if (name === 'play') {
    stepSeconds(world, PLAY_SECONDS);
    return { screen: 'play' };
  }
  // Kickoff: teams on their spots, the ball at the centre spot.
  return { screen: 'play' };
}
