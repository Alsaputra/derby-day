// Derby Day — the match world.
// Players, ball, physics, goals, AI and the match clock. Pure simulation:
// no DOM, no canvas, no Math.random — every random draw comes from the
// seeded generator, so a seed replays the same match. Node can import this
// file directly to run headless matches.

import { CONFIG, pitchCenter, attackGoal, defendGoal } from './config.js';
import { createRng, range, chance, spread } from './random.js';

const TAU = Math.PI * 2;

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function dist(ax, ay, bx, by) {
  return Math.hypot(bx - ax, by - ay);
}

function angleTo(ax, ay, bx, by) {
  return Math.atan2(by - ay, bx - ax);
}

function moveTowards(p, tx, ty, speed, dt) {
  const d = dist(p.x, p.y, tx, ty);
  if (d < 1) return;
  const s = Math.min(speed, d / Math.max(dt, 0.0001));
  p.vx = ((tx - p.x) / d) * s;
  p.vy = ((ty - p.y) / d) * s;
  p.facing = Math.atan2(p.vy, p.vx);
}

/** Formation anchors for a team: [goalkeeper, defender, defender, midfielder, forward]. */
function formationFor(team) {
  const p = CONFIG.pitch;
  const cy = (p.top + p.bottom) / 2;
  if (team === 'crimson') {
    return [
      { role: 'gk', number: 1, x: p.left + 36, y: cy },
      { role: 'df', number: 2, x: p.left + 330, y: cy - 127 },
      { role: 'df', number: 3, x: p.left + 330, y: cy + 127 },
      { role: 'mf', number: 8, x: p.left + 480, y: cy - 62 },
      { role: 'fw', number: 9, x: (p.left + p.right) / 2 - 22, y: cy },
    ];
  }
  return [
    { role: 'gk', number: 1, x: p.right - 36, y: cy },
    { role: 'df', number: 4, x: p.right - 330, y: cy - 127 },
    { role: 'df', number: 5, x: p.right - 330, y: cy + 127 },
    { role: 'mf', number: 7, x: p.right - 480, y: cy + 62 },
    { role: 'fw', number: 10, x: (p.left + p.right) / 2 + 22, y: cy },
  ];
}

function makePlayer(team, slot, index) {
  const goal = defendGoal(team);
  return {
    id: `${team}-${index}`,
    team,
    role: slot.role,
    number: slot.number,
    x: slot.x,
    y: slot.y,
    homeX: slot.x,
    homeY: slot.y,
    vx: 0,
    vy: 0,
    facing: team === 'crimson' ? 0 : Math.PI,
    stamina: CONFIG.staminaMax,
    tackleTimer: 0,
    tackleCooldown: 0,
    stumbleTimer: 0,
    shotCooldown: 0,
    decisionTimer: 0,
    holdTimer: 0,
    gkHoldTimer: 0,
    diveTimer: 0,
    defendGoalX: goal.x,
    defendGoalY: goal.y,
  };
}

/** Create a fresh match. Options: matchLength (seconds), kickoffTeam. */
export function createMatch(seed, opts = {}) {
  const rng = createRng(seed);
  const world = {
    seed,
    rng,
    time: 0,
    clock: opts.matchLength ?? CONFIG.matchLengthSeconds,
    matchLength: opts.matchLength ?? CONFIG.matchLengthSeconds,
    phase: 'play',
    phaseTime: 0,
    score: { crimson: 0, azure: 0 },
    shots: { crimson: 0, azure: 0 },
    saves: { crimson: 0, azure: 0 },
    players: [],
    ball: {
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      owner: null,
      lift: 0,
      lastTouch: null,
    },
    controlledId: null,
    manualControlUntil: 0,
    kickoffTeam: opts.kickoffTeam ?? 'crimson',
    log: [],
    events: [],
    confetti: [],
    crowdExcitement: 0,
    matchesPlayed: 0,
  };
  for (const team of ['crimson', 'azure']) {
    formationFor(team).forEach((slot, i) => world.players.push(makePlayer(team, slot, i)));
  }
  resetKickoff(world, world.kickoffTeam);
  addLog(world, 'Kick off — Crimson vs Azure');
  return world;
}

function addLog(world, text) {
  world.log.push({ clock: clockText(world), text });
  if (world.log.length > 4) world.log.shift();
}

export function clockText(world) {
  const s = Math.max(0, Math.ceil(world.clock));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

function otherTeam(team) {
  return team === 'crimson' ? 'azure' : 'crimson';
}

function playerById(world, id) {
  return world.players.find((p) => p.id === id) ?? null;
}

function teamPlayers(world, team) {
  return world.players.filter((p) => p.team === team);
}

function nearestPlayer(world, team, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const p of teamPlayers(world, team)) {
    const d = dist(p.x, p.y, x, y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

/** Put everyone back in formation for a kickoff by the given team. */
export function resetKickoff(world, kickoffTeam) {
  const c = pitchCenter();
  for (const p of world.players) {
    p.x = p.homeX;
    p.y = p.homeY;
    p.vx = 0;
    p.vy = 0;
    p.facing = p.team === 'crimson' ? 0 : Math.PI;
    p.tackleTimer = 0;
    p.tackleCooldown = 0;
    p.shotCooldown = 0;
    p.holdTimer = 0;
    p.gkHoldTimer = 0;
    p.diveTimer = 0;
  }
  const taker = teamPlayers(world, kickoffTeam).find((p) => p.role === 'fw');
  // Opponents wait outside the centre circle at a kickoff.
  const otherFw = teamPlayers(world, otherTeam(kickoffTeam)).find((p) => p.role === 'fw');
  if (otherFw) {
    otherFw.x = c.x + (kickoffTeam === 'crimson' ? 85 : -85);
    otherFw.y = c.y;
  }
  world.ball.x = c.x;
  world.ball.y = c.y;
  world.ball.vx = 0;
  world.ball.vy = 0;
  world.ball.owner = taker;
  world.ball.lift = 0;
  world.ball.lastTouch = kickoffTeam;
  taker.holdTimer = 0.5;
  world.kickoffTeam = kickoffTeam;
  // Control stays with Crimson: the taker when Crimson kicks off, the
  // Crimson player nearest the ball when Azure does.
  if (taker.team === 'crimson') {
    world.controlledId = taker.id;
  } else {
    const nearest = nearestPlayer(world, 'crimson', world.ball.x, world.ball.y);
    if (nearest) world.controlledId = nearest.id;
  }
  world.manualControlUntil = 0;
  world.phase = 'play';
  world.phaseTime = 0;
}

/** Score a goal for a team: banner, confetti, crowd, log, then kick off again. */
function scoreGoal(world, team) {
  world.score[team]++;
  world.phase = 'goal';
  world.phaseTime = 0;
  world.crowdExcitement = 1;
  const goal = attackGoal(team);
  const p = CONFIG.pitch;
  const cy = (p.top + p.bottom) / 2;
  world.confetti = [];
  for (let i = 0; i < CONFIG.confettiPieces; i++) {
    const gx = team === 'crimson' ? p.right : p.left;
    world.confetti.push({
      x: gx + range(world.rng, -30, 30),
      y: cy + range(world.rng, -70, 70),
      vx: range(world.rng, -160, 160) + (team === 'crimson' ? -120 : 120),
      vy: range(world.rng, -260, -40),
      color: ['#ffd23e', '#ffffff', '#d8232a', '#1f6fe5', '#37d67a'][i % 5],
      size: range(world.rng, 4, 8),
      life: range(world.rng, 1.2, 2.2),
      spin: range(world.rng, -6, 6),
      rot: range(world.rng, 0, TAU),
    });
  }
  const scorer = CONFIG.teams[team].name;
  addLog(world, `GOAL! ${scorer} ${world.score.crimson}-${world.score.azure}`);
  world.events.push({ type: 'goal', team, clock: world.clock, score: { ...world.score } });
  world.ball.vx *= 0.15;
  world.ball.vy *= 0.15;
  world.ball.owner = null;
}

function kickBall(world, player, tx, ty, speed) {
  const a = angleTo(player.x, player.y, tx, ty);
  world.ball.owner = null;
  world.ball.vx = Math.cos(a) * speed;
  world.ball.vy = Math.sin(a) * speed;
  world.ball.lastTouch = player.team;
  world.ball.lift = speed > 650 ? 1 : 0.35;
  player.facing = a;
}

function shootBall(world, player, tx, ty, speed) {
  kickBall(world, player, tx, ty, speed);
  world.shots[player.team]++;
  world.events.push({ type: 'shot', team: player.team, clock: world.clock });
}

/** A shot loses a tenth of its pace from the edge of shooting range: a
 * long shot is saveable, a close one is deadly. */
function scaledShotPower(maxPower, shooter, goal) {
  const d = dist(shooter.x, shooter.y, goal.x, goal.y);
  const frac = clamp(d / CONFIG.aiShotRange, 0, 1);
  return maxPower * (1 - 0.1 * frac);
}

function passBall(world, player, mate) {
  // Lead the receiver: aim where they will be when the ball arrives.
  const flight = dist(player.x, player.y, mate.x, mate.y) / CONFIG.passSpeed;
  const tx = mate.x + mate.vx * flight * 0.85;
  const ty = mate.y + mate.vy * flight * 0.85;
  kickBall(world, player, tx, ty, CONFIG.passSpeed);
  world.events.push({ type: 'pass', team: player.team, clock: world.clock });
}

/** Pick the teammate in the best lane: forward progress plus openness. */
function bestPassTarget(world, player) {
  const sign = CONFIG.teams[player.team].attackSign;
  let best = null;
  let bestScore = -Infinity;
  for (const mate of teamPlayers(world, player.team)) {
    if (mate === player) continue;
    const forward = (mate.x - player.x) * sign;
    let nearestOpp = Infinity;
    for (const opp of teamPlayers(world, otherTeam(player.team))) {
      nearestOpp = Math.min(nearestOpp, dist(mate.x, mate.y, opp.x, opp.y));
    }
    const d = dist(player.x, player.y, mate.x, mate.y);
    // Forward progress matters most; a backwards pass is a last resort.
    let score = forward * 1.6 + Math.min(nearestOpp, 260) * 0.9 - d * 0.35;
    if (forward < -20) score -= 120;
    // Never pass to a teammate trapped in a corner: they have nowhere to go.
    const p = CONFIG.pitch;
    const cornerDist =
      Math.min(mate.x - p.left, p.right - mate.x) + Math.min(mate.y - p.top, p.bottom - mate.y);
    if (cornerDist < 150) score -= (150 - cornerDist) * 1.5;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return { mate: best, score: bestScore };
}

function staminaFactor(player) {
  if (player.stamina < 25) {
    return CONFIG.staminaLowSpeedFactor + (player.stamina / 25) * (1 - CONFIG.staminaLowSpeedFactor);
  }
  return 1;
}

/**
 * A team two or more goals behind plays a touch sharper, a team two or
 * more ahead a touch looser — the arcade nudge that keeps a two-minute
 * match lively instead of letting it run away.
 */
function momentumFactor(world, team) {
  const diff = world.score[team] - world.score[otherTeam(team)];
  if (diff <= -2) return 1.1;
  if (diff >= 2) return 0.9;
  return 1;
}

function drainStamina(player, moving, dt) {
  if (moving) player.stamina = Math.max(0, player.stamina - CONFIG.staminaDrainPerSecond * dt);
  else player.stamina = Math.min(CONFIG.staminaMax, player.stamina + CONFIG.staminaRecoverPerSecond * dt);
}

// ---------------------------------------------------------------- human input

function humanControl(world, input, dt) {
  const controlled = playerById(world, world.controlledId);
  if (!controlled) return;
  const mag = Math.hypot(input.move.x, input.move.y);
  const moving = mag > 0.05;
  if (moving) {
    const nx = input.move.x / Math.max(mag, 0.001);
    const ny = input.move.y / Math.max(mag, 0.001);
    const speed = CONFIG.playerSpeed * staminaFactor(controlled) * (input.speedFactor ?? 1);
    controlled.vx = nx * speed;
    controlled.vy = ny * speed;
    controlled.facing = Math.atan2(ny, nx);
  } else {
    controlled.vx = 0;
    controlled.vy = 0;
  }
  drainStamina(controlled, moving, dt);

  if (input.switchPlayer) {
    const sorted = teamPlayers(world, 'crimson')
      .slice()
      .sort((a, b) => dist(a.x, a.y, world.ball.x, world.ball.y) - dist(b.x, b.y, world.ball.x, world.ball.y));
    const idx = sorted.findIndex((p) => p.id === controlled.id);
    const next = sorted[(idx + 1) % sorted.length];
    world.controlledId = next.id;
    world.manualControlUntil = world.time + 2;
  }

  if (world.ball.owner === controlled) {
    if (input.shoot) {
      const goal = attackGoal('crimson');
      const aimY = goal.y + spread(world.rng, 62);
      const stamina = controlled.stamina < 25 ? CONFIG.staminaLowShotFactor : 1;
      shootBall(world, controlled, goal.x, aimY, scaledShotPower(CONFIG.shotSpeed, controlled, goal) * stamina);
    } else if (input.shootAt) {
      const goal = attackGoal('crimson');
      const stamina = controlled.stamina < 25 ? CONFIG.staminaLowShotFactor : 1;
      shootBall(world, controlled, input.shootAt.x, input.shootAt.y, scaledShotPower(CONFIG.shotSpeed, controlled, goal) * stamina);
    } else if (input.pass) {
      const { mate } = bestPassTarget(world, controlled);
      if (mate) passBall(world, controlled, mate);
    }
  }
}

/** Keep control with the Crimson player nearest the ball (with hysteresis). */
function autoSwitchControl(world) {
  if (world.time < world.manualControlUntil) return;
  const ballOwner = world.ball.owner;
  if (ballOwner && ballOwner.team === 'crimson') {
    world.controlledId = ballOwner.id;
    return;
  }
  const controlled = playerById(world, world.controlledId);
  const nearest = nearestPlayer(world, 'crimson', world.ball.x, world.ball.y);
  if (!nearest || !controlled) return;
  if (nearest.id === controlled.id) return;
  const dNear = dist(nearest.x, nearest.y, world.ball.x, world.ball.y);
  const dCur = dist(controlled.x, controlled.y, world.ball.x, world.ball.y);
  if (dNear + 30 < dCur) world.controlledId = nearest.id;
}

// ---------------------------------------------------------------- AI

function aiKeeper(world, keeper, dt) {
  const form = momentumFactor(world, keeper.team);
  const p = CONFIG.pitch;
  const cy = (p.top + p.bottom) / 2;
  const goal = defendGoal(keeper.team);
  const ball = world.ball;

  if (ball.owner === keeper) {
    keeper.vx = 0;
    keeper.vy = 0;
    keeper.gkHoldTimer += dt;
    if (keeper.gkHoldTimer >= CONFIG.keeperHoldSeconds) {
      const { mate } = bestPassTarget(world, keeper);
      if (mate) passBall(world, keeper, mate);
      keeper.gkHoldTimer = 0;
    }
    return;
  }
  keeper.gkHoldTimer = 0;

  // A fast ball heading for our goal: dive for the intercept point.
  const headingToGoal =
    ball.owner === null &&
    Math.abs(ball.vx) > 380 &&
    ((keeper.team === 'crimson' && ball.vx < 0) || (keeper.team === 'azure' && ball.vx > 0));
  if (headingToGoal && Math.abs(ball.x - goal.x) < 400) {
    const t = Math.abs((goal.x - ball.x) / Math.max(Math.abs(ball.vx), 1));
    const interceptY = clamp(ball.y + ball.vy * t, p.top + 20, p.bottom - 20);
    const diveX = goal.x + (keeper.team === 'crimson' ? CONFIG.keeperLineOffset : -CONFIG.keeperLineOffset);
    moveTowards(keeper, diveX, interceptY, CONFIG.keeperDiveSpeed * form, dt);
    return;
  }

  // A slow ball rolling toward our goal: come out and collect it.
  const rollingIn =
    ball.owner === null &&
    Math.hypot(ball.vx, ball.vy) < 380 &&
    Math.hypot(ball.vx, ball.vy) > 30 &&
    ((keeper.team === 'crimson' && ball.vx < 0) || (keeper.team === 'azure' && ball.vx > 0)) &&
    Math.abs(ball.x - goal.x) < 220;
  if (rollingIn) {
    moveTowards(keeper, ball.x, ball.y, (CONFIG.keeperSpeed + 40) * form, dt);
    return;
  }

  // Hold the line, track the ball sideways, edge out when it comes close.
  // Stand on the angle: between the ball and the centre of the goal, so a
  // corner shot has less of the mouth to aim at.
  const ballClose = dist(ball.x, ball.y, goal.x, goal.y) < CONFIG.keeperRushDistance;
  const lineX = goal.x + (keeper.team === 'crimson' ? CONFIG.keeperLineOffset : -CONFIG.keeperLineOffset);
  const outX = lineX + (keeper.team === 'crimson' ? (ballClose ? 34 : 0) : ballClose ? -34 : 0);
  const trackY = clamp(ball.y * 0.55 + cy * 0.45, cy - 70, cy + 70);
  moveTowards(keeper, outX, trackY, CONFIG.keeperSpeed * form, dt);
}

function aiOutfield(world, player, dt) {
  const form = momentumFactor(world, player.team);
  const ball = world.ball;
  const goal = attackGoal(player.team);
  const c = pitchCenter();
  const sign = CONFIG.teams[player.team].attackSign;

  // I have the ball: dribble up the pitch, pass to a better lane, shoot in range.
  if (ball.owner === player) {
    player.decisionTimer -= dt;
    const goalDist = dist(player.x, player.y, goal.x, goal.y);
    const inRange = goalDist < CONFIG.aiShotRange;
    if (inRange && player.shotCooldown <= 0) {
      // Aim at a corner, not down the keeper's throat.
      const side = world.rng() < 0.5 ? -1 : 1;
      const aimY = goal.y + side * range(world.rng, 45, 65);
      shootBall(world, player, goal.x, aimY, scaledShotPower(CONFIG.aiShotSpeed, player, goal) * form);
      player.shotCooldown = CONFIG.aiShotCooldownSeconds;
      return;
    }
    if (player.decisionTimer <= 0) {
      player.decisionTimer = 0.25;
      const { mate, score } = bestPassTarget(world, player);
      const pressed = nearestPlayer(world, otherTeam(player.team), player.x, player.y);
      const pressDist = pressed ? dist(pressed.x, pressed.y, player.x, player.y) : Infinity;
      // A fresh first touch is for carrying the ball, not for passing it
      // straight on: hold it briefly, then release it when pressed or when
      // a teammate is clearly further up the pitch.
      const settled = player.holdTimer <= 0;
      if (mate && settled && ((pressDist < 60 && chance(world.rng, 0.55)) || (score > 60 && chance(world.rng, 0.75)))) {
        passBall(world, player, mate);
        return;
      }
    }
    // Dribble toward goal, steering around the nearest defender, with a
    // little change of direction so the keeper is never quite set. The
    // dodge goes toward the centre of the pitch, never into a corner wall.
    const opp = nearestPlayer(world, otherTeam(player.team), player.x, player.y);
    let tx = goal.x;
    let ty = goal.y;
    if (opp && dist(opp.x, opp.y, player.x, player.y) < 90) {
      const cy = (CONFIG.pitch.top + CONFIG.pitch.bottom) / 2;
      const side = player.y < cy ? 1 : -1;
      ty = player.y + side * 70;
      tx = player.x + sign * 60;
    } else {
      const wobble = Math.sin(world.time * 1.7 + player.number) * 0.2;
      const a = angleTo(player.x, player.y, goal.x, goal.y) + wobble;
      tx = player.x + Math.cos(a) * 100;
      ty = player.y + Math.sin(a) * 100;
    }
    moveTowards(player, tx, ty, CONFIG.aiDribbleSpeed * staminaFactor(player) * form, dt);
    drainStamina(player, true, dt);
    return;
  }

  // A teammate has the ball: make a forward run into space.
  if (ball.owner && ball.owner.team === player.team) {
    const laneY = player.homeY + (ball.y - c.y) * 0.3;
    const aheadX = clamp(player.homeX + sign * 130 + (ball.x - c.x) * 0.35, CONFIG.pitch.left + 40, CONFIG.pitch.right - 40);
    // Drift to the open side, away from the nearest opponent.
    const opp = nearestPlayer(world, otherTeam(player.team), player.x, player.y);
    let targetY = laneY;
    if (opp && dist(opp.x, opp.y, player.x, player.y) < 70) {
      targetY = player.y + (player.y < opp.y ? -55 : 55);
    }
    moveTowards(player, aheadX, clamp(targetY, CONFIG.pitch.top + 30, CONFIG.pitch.bottom - 30), CONFIG.aiSpeed * 0.9 * form, dt);
    drainStamina(player, true, dt);
    return;
  }

  // The ball is loose: the nearest of us chases where it will be, not
  // where it is, so passes get met instead of watched.
  if (ball.owner === null) {
    const nearest = nearestPlayer(world, player.team, ball.x, ball.y);
    if (nearest === player) {
      const leadX = ball.x + ball.vx * 0.12;
      const leadY = ball.y + ball.vy * 0.12;
      moveTowards(player, leadX, leadY, CONFIG.aiSpeed * form, dt);
      drainStamina(player, true, dt);
      return;
    }
    const hx = clamp(player.homeX + (ball.x - c.x) * 0.3, CONFIG.pitch.left + 30, CONFIG.pitch.right - 30);
    const hy = clamp(player.homeY + (ball.y - c.y) * 0.3, CONFIG.pitch.top + 30, CONFIG.pitch.bottom - 30);
    moveTowards(player, hx, hy, CONFIG.aiSpeed * 0.8 * form, dt);
    drainStamina(player, true, dt);
    return;
  }

  // The opponents have it: press the carrier, cut the lane, hold shape.
  const carrier = ball.owner;
  const nearest = nearestPlayer(world, player.team, carrier.x, carrier.y);
  if (nearest === player) {
    // Contain: hold a goal-side spot just off the ball, blocking the direct
    // route to goal. Close enough that a carrier running into the spot gets
    // tackled; the carrier has to beat the presser by going around, or pass.
    const goal = defendGoal(player.team);
    const gx = goal.x - player.x;
    const gy = goal.y - player.y;
    const gl = Math.hypot(gx, gy) || 1;
    const px = carrier.x + (gx / gl) * 28;
    const py = carrier.y + (gy / gl) * 28;
    moveTowards(player, px, py, CONFIG.aiSpeed * form, dt);
    drainStamina(player, true, dt);
    return;
  }
  const second = teamPlayers(world, player.team)
    .filter((p) => p.role !== 'gk')
    .sort((a, b) => dist(a.x, a.y, carrier.x, carrier.y) - dist(b.x, b.y, carrier.x, carrier.y))[1];
  if (second === player) {
    // Drop deep, goal-side of the ball, ready for the next phase rather
    // than sitting on the attack's path.
    const goal = defendGoal(player.team);
    const gx = goal.x - carrier.x;
    const gy = goal.y - carrier.y;
    const gl = Math.hypot(gx, gy) || 1;
    const px = carrier.x + (gx / gl) * 140;
    const py = carrier.y + (gy / gl) * 140;
    moveTowards(player, px, py, CONFIG.aiSpeed * 0.85 * form, dt);
    drainStamina(player, true, dt);
    return;
  }
  const hx = clamp(player.homeX + (ball.x - c.x) * 0.35, CONFIG.pitch.left + 30, CONFIG.pitch.right - 30);
  const hy = clamp(player.homeY + (ball.y - c.y) * 0.35, CONFIG.pitch.top + 30, CONFIG.pitch.bottom - 30);
  moveTowards(player, hx, hy, CONFIG.aiSpeed * 0.8 * form, dt);
  drainStamina(player, true, dt);
}

function updateAI(world, dt) {
  for (const p of world.players) {
    if (p.role === 'gk') {
      aiKeeper(world, p, dt);
      continue;
    }
    if (p.team === 'crimson' && p.id === world.controlledId) continue;
    aiOutfield(world, p, dt);
  }
}

// ---------------------------------------------------------------- ball and collisions

/** The ball's y where its centre crossed a goal line. A steep shot's y
 * drifts after crossing, so the mouth is judged at the crossing, not
 * where the ball happens to be once it is fully across. */
function yAtLineCrossing(ball, lineX, right) {
  const overshoot = right ? ball.x - lineX : lineX - ball.x;
  if (overshoot <= 0 || ball.vx === 0) return ball.y;
  const t = overshoot / Math.abs(ball.vx);
  return ball.y - ball.vy * t;
}

function updateBall(world, dt) {
  const ball = world.ball;
  const p = CONFIG.pitch;
  const cy = (p.top + p.bottom) / 2;

  if (ball.owner) {
    const o = ball.owner;
    ball.x = o.x + Math.cos(o.facing) * CONFIG.dribbleDistance;
    ball.y = o.y + Math.sin(o.facing) * CONFIG.dribbleDistance;
    ball.vx = o.vx;
    ball.vy = o.vy;
    ball.lift = Math.max(0, ball.lift - dt * 1.4);
    // A dribbled ball that fully crosses the line inside the mouth is a
    // goal too: nobody walks it in for free.
    const r = CONFIG.ballRadius;
    if (ball.x - r >= p.right && Math.abs(yAtLineCrossing(ball, p.right, true) - cy) < CONFIG.pitch.goalMouthHalf - 3) {
      scoreGoal(world, 'crimson');
      return;
    }
    if (ball.x + r <= p.left && Math.abs(yAtLineCrossing(ball, p.left, false) - cy) < CONFIG.pitch.goalMouthHalf - 3) {
      scoreGoal(world, 'azure');
      return;
    }
    return;
  }

  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  const damp = Math.exp(-CONFIG.ballFriction * dt);
  ball.vx *= damp;
  ball.vy *= damp;
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed < CONFIG.ballStopSpeed) {
    ball.vx = 0;
    ball.vy = 0;
  }
  ball.lift = Math.max(0, ball.lift - dt * 1.8);

  const r = CONFIG.ballRadius;

  // Left / right ends: goal mouth, posts, or the boards. The mouth and the
  // posts are judged where the ball crossed the line, not where it has
  // drifted to by the time it is fully across.
  if (ball.x - r < p.left) {
    const dyLine = Math.abs(yAtLineCrossing(ball, p.left, false) - cy);
    const inMouthLine = dyLine < CONFIG.pitch.goalMouthHalf - 3;
    if (inMouthLine && ball.vx < 0) {
      if (ball.x + r <= p.left) {
        scoreGoal(world, 'azure');
        return;
      }
    } else if (dyLine >= CONFIG.pitch.goalMouthHalf - 3 && dyLine < CONFIG.pitch.goalMouthHalf + 8 && ball.vx < 0) {
      // Off the post.
      ball.x = p.left + r;
      ball.vx = Math.abs(ball.vx) * 0.62;
      ball.vy += spread(world.rng, 60);
      world.events.push({ type: 'post', team: null, clock: world.clock });
    } else if (ball.vx < 0) {
      ball.x = p.left + r;
      ball.vx = Math.abs(ball.vx) * 0.72;
    }
  }
  if (ball.x + r > p.right) {
    const dyLine = Math.abs(yAtLineCrossing(ball, p.right, true) - cy);
    const inMouthLine = dyLine < CONFIG.pitch.goalMouthHalf - 3;
    if (inMouthLine && ball.vx > 0) {
      if (ball.x - r >= p.right) {
        scoreGoal(world, 'crimson');
        return;
      }
    } else if (dyLine >= CONFIG.pitch.goalMouthHalf - 3 && dyLine < CONFIG.pitch.goalMouthHalf + 8 && ball.vx > 0) {
      ball.x = p.right - r;
      ball.vx = -Math.abs(ball.vx) * 0.62;
      ball.vy += spread(world.rng, 60);
      world.events.push({ type: 'post', team: null, clock: world.clock });
    } else if (ball.vx > 0) {
      ball.x = p.right - r;
      ball.vx = -Math.abs(ball.vx) * 0.72;
    }
  }
  // Top / bottom boards.
  if (ball.y - r < p.top) {
    ball.y = p.top + r;
    ball.vy = Math.abs(ball.vy) * 0.72;
  }
  if (ball.y + r > p.bottom) {
    ball.y = p.bottom - r;
    ball.vy = -Math.abs(ball.vy) * 0.72;
  }
  // Inside the net: the back of the net stops the ball.
  if (ball.x < p.left - CONFIG.pitch.goalDepth) {
    ball.x = p.left - CONFIG.pitch.goalDepth;
    ball.vx = Math.abs(ball.vx) * 0.2;
  }
  if (ball.x > p.right + CONFIG.pitch.goalDepth) {
    ball.x = p.right + CONFIG.pitch.goalDepth;
    ball.vx = -Math.abs(ball.vx) * 0.2;
  }

  // Pickups: anyone can trap a slow ball; only keepers can catch a rocket.
  const speedNow = Math.hypot(ball.vx, ball.vy);
  const candidates = world.players
    .slice()
    .sort((a, b) => dist(a.x, a.y, ball.x, ball.y) - dist(b.x, b.y, ball.x, ball.y));
  for (const pl of candidates) {
    if (pl.tackleCooldown > 0) continue;
    const d = dist(pl.x, pl.y, ball.x, ball.y);
    if (d > CONFIG.pickupDistance) continue;
    if (speedNow > CONFIG.fastBallTrapSpeed) {
      if (pl.role === 'gk') {
        ball.owner = pl;
        ball.vx = 0;
        ball.vy = 0;
        pl.gkHoldTimer = 0;
        pl.holdTimer = 0;
        world.saves[pl.team]++;
        addLog(world, `Save! ${CONFIG.teams[pl.team].name} keeper denies a shot`);
        world.events.push({ type: 'save', team: pl.team, clock: world.clock });
        return;
      }
      // An outfield player deflects a rocket: it skids away, slower.
      const a = angleTo(pl.x, pl.y, ball.x, ball.y);
      ball.vx = Math.cos(a) * speedNow * 0.45;
      ball.vy = Math.sin(a) * speedNow * 0.45;
      pl.tackleCooldown = 0.3;
      return;
    }
    ball.owner = pl;
    ball.vx = 0;
    ball.vy = 0;
    pl.holdTimer = 0.5;
    return;
  }
}

function updateTackles(world, dt) {
  const ball = world.ball;
  if (!ball.owner) return;
  const carrier = ball.owner;
  for (const opp of teamPlayers(world, otherTeam(carrier.team))) {
    if (opp.tackleCooldown > 0) continue;
    if (opp.role === 'gk' && carrier.role === 'gk') continue;
    // A tackle is about reaching the ball, which rides ahead of the carrier.
    const d = dist(opp.x, opp.y, ball.x, ball.y);
    if (d < CONFIG.tackleDistance) {
      opp.tackleTimer += dt;
      if (opp.tackleTimer >= CONFIG.tackleSeconds) {
        opp.tackleTimer = 0;
        opp.tackleCooldown = CONFIG.tackleCooldownSeconds;
        carrier.tackleCooldown = CONFIG.tackleCooldownSeconds;
        // A tackle is a contest, not a certainty.
        const roll = world.rng();
        if (roll < 0.65) {
          // Clean steal.
          ball.owner = opp;
          ball.x = opp.x + Math.cos(opp.facing) * CONFIG.dribbleDistance;
          ball.y = opp.y + Math.sin(opp.facing) * CONFIG.dribbleDistance;
          opp.holdTimer = 0.5;
          world.events.push({ type: 'tackle', team: opp.team, clock: world.clock });
        } else if (roll < 0.85) {
          // Poked loose.
          const a = angleTo(carrier.x, carrier.y, opp.x, opp.y);
          ball.owner = null;
          ball.x = carrier.x + Math.cos(a) * 30;
          ball.y = carrier.y + Math.sin(a) * 30;
          ball.vx = Math.cos(a) * 260;
          ball.vy = Math.sin(a) * 260;
          ball.lastTouch = opp.team;
          world.events.push({ type: 'tackle-loose', team: opp.team, clock: world.clock });
        } else {
          // The carrier slips past; the tackler stumbles.
          opp.stumbleTimer = 0.6;
          world.events.push({ type: 'tackle-beaten', team: carrier.team, clock: world.clock });
        }
        return;
      }
    } else {
      opp.tackleTimer = 0;
    }
  }
}

function resolvePlayerCollisions(world) {
  const ps = world.players;
  for (let i = 0; i < ps.length; i++) {
    for (let j = i + 1; j < ps.length; j++) {
      const a = ps[i];
      const b = ps[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = CONFIG.playerRadius * 2;
      if (d > 0 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
      }
    }
  }
}

function clampPlayersToPitch(world) {
  const p = CONFIG.pitch;
  for (const pl of world.players) {
    pl.x = clamp(pl.x, p.left + CONFIG.playerRadius, p.right - CONFIG.playerRadius);
    pl.y = clamp(pl.y, p.top + CONFIG.playerRadius, p.bottom - CONFIG.playerRadius);
  }
}

function updateConfetti(world, dt) {
  for (const c of world.confetti) {
    c.life -= dt;
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.vy += 420 * dt;
    c.rot += c.spin * dt;
  }
  world.confetti = world.confetti.filter((c) => c.life > 0);
}

// ---------------------------------------------------------------- step

/** Advance the match by dt seconds. Input: {move:{x,y}, shoot, shootAt, pass, switchPlayer} (edge pulses). */
export function stepMatch(world, input, dt) {
  dt = Math.min(dt, 0.05);
  world.crowdExcitement = Math.max(0, world.crowdExcitement - CONFIG.crowdExcitementDecay * dt);
  updateConfetti(world, dt);
  if (world.phase === 'fulltime') return;

  if (world.phase === 'goal') {
    world.phaseTime += dt;
    if (world.phaseTime >= CONFIG.celebrationSeconds) {
      const scorer = world.events.filter((e) => e.type === 'goal').pop()?.team ?? 'crimson';
      resetKickoff(world, otherTeam(scorer));
      addLog(world, 'Kick off');
    }
    return;
  }

  // Live play.
  world.time += dt;
  world.clock -= dt;
  if (world.clock <= 0) {
    world.clock = 0;
    world.phase = 'fulltime';
    world.phaseTime = 0;
    addLog(world, `The final whistle — Crimson ${world.score.crimson}, Azure ${world.score.azure}`);
    world.events.push({ type: 'fulltime', clock: 0, score: { ...world.score } });
    return;
  }

  for (const p of world.players) {
    if (p.tackleCooldown > 0) p.tackleCooldown -= dt;
    if (p.shotCooldown > 0) p.shotCooldown -= dt;
    if (p.holdTimer > 0) p.holdTimer -= dt;
    if (p.stumbleTimer > 0) p.stumbleTimer -= dt;
  }

  autoSwitchControl(world);
  if (input) humanControl(world, input, dt);
  updateAI(world, dt);

  for (const p of world.players) {
    const slow = p.stumbleTimer > 0 ? 0.5 : 1;
    p.x += p.vx * slow * dt;
    p.y += p.vy * slow * dt;
  }
  resolvePlayerCollisions(world);
  clampPlayersToPitch(world);
  updateTackles(world, dt);
  updateBall(world, dt);
}

/** The result line for the full-time screen, from Crimson's point of view. */
export function resultLine(world) {
  const { crimson, azure } = world.score;
  if (crimson > azure) return 'Crimson win the derby!';
  if (azure > crimson) return 'Azure take the derby.';
  return 'Honours even — a draw.';
}
