// Derby Day — the match simulation: players, ball physics, team AI, goals,
// the match clock and kickoffs. No drawing here; render.js paints this state.
import {
  AI, BALL, BALL_RADIUS, FORMATION, GOAL, MATCH_SECONDS, CELEBRATION_SECONDS,
  PITCH, PLAYER, PLAYER_RADIUS, STEP, TEAMS,
} from './config.js';
import { mulberry32, range } from './random.js';

export const EVENT_NONE = 0;
export const EVENT_GOAL = 1;
export const EVENT_FULLTIME = 2;

const LEFT_LINE = PITCH.x;
const RIGHT_LINE = PITCH.x + PITCH.width;
const MID_Y = PITCH.y + PITCH.height / 2;
const MOUTH_HALF = GOAL.mouth / 2;

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** Shortest distance from a point to a segment — the passing-lane check. */
function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  let t = len2 === 0 ? 0 : ((px - x1) * dx + (py - y1) * dy) / len2;
  t = clamp(t, 0, 1);
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

/** Where a team member stands at kickoff, from the formation table. */
function formationSpot(team, slot) {
  const f = FORMATION[slot];
  const fromOwnGoal = team.attackX === 1 ? f.fx : 1 - f.fx;
  return {
    x: PITCH.x + fromOwnGoal * PITCH.width,
    y: PITCH.y + f.fy * PITCH.height,
  };
}

export class World {
  constructor(seed = 1) {
    this.seed = seed;
    this.reset();
  }

  reset() {
    this.random = mulberry32(this.seed);
    this.clock = MATCH_SECONDS;
    this.score = { home: 0, away: 0 };
    this.phase = 'play';
    this.celebrateTimer = 0;
    this.celebrateTeam = null;
    this.kickoffTeam = 'home';
    this.kickoffTimer = 0.8;
    this.log = [];
    this.banner = null;
    this.particles = [];
    this.stealTimer = 0;
    this.pickupLock = null;
    this.shootTimers = { home: 0, away: 0 };
    this.passTimers = { home: 0, away: 0 };
    this.switchCooldown = 0;
    this.manualSwitchTimer = 0;
    this.shots = { home: 0, away: 0 };
    this.kicked = false;
    this.passTarget = null;
    this.passTargetTimer = 0;
    this.players = [];
    for (const teamId of ['home', 'away']) {
      const team = TEAMS[teamId];
      for (let slot = 0; slot < FORMATION.length; slot += 1) {
        const spot = formationSpot(team, slot);
        this.players.push({
          id: `${teamId}-${slot}`,
          team: teamId,
          role: FORMATION[slot].role,
          number: slot + 1,
          x: spot.x,
          y: spot.y,
          vx: 0,
          vy: 0,
          angle: team.attackX === 1 ? 0 : Math.PI,
          targetX: spot.x,
          targetY: spot.y,
          aiWait: range(this.random, 0, 0.4),
          gkHold: 0,
        });
      }
    }
    this.ball = { x: PITCH.x + PITCH.width / 2, y: MID_Y, vx: 0, vy: 0, owner: null, lastTouch: null };
    this.controlledId = 'home-4';
    this.kickoff('home');
    this.say('Kick-off! Crimson vs Azure — 2 minutes, winner takes the derby.', 'info');
  }

  say(text, kind = 'info') {
    this.log.unshift({ text, kind });
    if (this.log.length > 6) this.log.pop();
  }

  showBanner(title, sub, seconds = 2.2) {
    this.banner = { title, sub, ttl: seconds, age: 0 };
  }

  goalX(team) {
    return TEAMS[team].attackX === 1 ? RIGHT_LINE : LEFT_LINE;
  }

  ownGoalX(team) {
    return TEAMS[team].attackX === 1 ? LEFT_LINE : RIGHT_LINE;
  }

  /** Put everyone on their kickoff spots and give the ball to `team`'s forward. */
  kickoff(team) {
    this.kickoffTeam = team;
    for (const p of this.players) {
      const slot = Number(p.id.split('-')[1]);
      const spot = formationSpot(TEAMS[p.team], slot);
      p.x = spot.x;
      p.y = spot.y;
      p.vx = 0;
      p.vy = 0;
      p.angle = TEAMS[p.team].attackX === 1 ? 0 : Math.PI;
    }
    const forward = this.players.find((p) => p.team === team && p.role === 'FW');
    const mid = this.players.find((p) => p.team === team && p.role === 'MF');
    // Kickoff shape: the forward on the ball at the centre spot, the
    // midfielder just behind, everyone else on their formation spots.
    forward.x = PITCH.x + PITCH.width / 2;
    forward.y = MID_Y;
    mid.x = PITCH.x + PITCH.width / 2 - TEAMS[team].attackX * 48;
    mid.y = MID_Y;
    this.ball.x = PITCH.x + PITCH.width / 2;
    this.ball.y = MID_Y;
    this.ball.vx = 0;
    this.ball.vy = 0;
    this.ball.owner = forward;
    this.ball.lastTouch = forward;
    this.phase = 'play';
    // The other team holds its shape for a beat after the kickoff — the
    // kickoff team gets the first touch, as in real football.
    this.kickoffTimer = 0.8;
  }

  controlled() {
    return this.players.find((p) => p.id === this.controlledId) ?? this.players[4];
  }

  owner() {
    return this.ball.owner;
  }

  /** Nearest outfield player of `team` to the ball. */
  nearestToBall(team, outfieldOnly = true) {
    let best = null;
    let bestD = Infinity;
    for (const p of this.players) {
      if (p.team !== team) continue;
      if (outfieldOnly && p.role === 'GK') continue;
      const d = dist(p.x, p.y, this.ball.x, this.ball.y);
      if (d < bestD) { bestD = d; best = p; }
    }
    return best;
  }

  /** Pick the controlled player: the ball owner when we have it, else the nearest outfielder.
   *  A manual Q switch holds for a beat, so the game does not snatch control straight back. */
  updateControlled() {
    if (this.manualSwitchTimer > 0) return;
    const owner = this.ball.owner;
    if (owner && owner.team === 'home' && owner.role !== 'GK') {
      this.controlledId = owner.id;
      return;
    }
    const near = this.nearestToBall('home');
    if (near) this.controlledId = near.id;
  }

  cycleControlled() {
    const mates = this.players.filter((p) => p.team === 'home' && p.role !== 'GK');
    mates.sort((a, b) => dist(a.x, a.y, this.ball.x, this.ball.y) - dist(b.x, b.y, this.ball.x, this.ball.y));
    const idx = mates.findIndex((p) => p.id === this.controlledId);
    const next = mates[(idx + 1) % mates.length];
    if (next) {
      this.controlledId = next.id;
      this.manualSwitchTimer = 1.2;
    }
  }

  /** Kick the ball from `player` toward (tx, ty) with `power`. */
  kick(player, tx, ty, power) {
    const dx = tx - this.ball.x;
    const dy = ty - this.ball.y;
    const d = Math.hypot(dx, dy) || 1;
    this.ball.vx = (dx / d) * power;
    this.ball.vy = (dy / d) * power;
    this.ball.owner = null;
    this.ball.lastTouch = player;
    this.stealTimer = BALL.stealCooldown;
    // Only the kicker is locked out of the next pickup, for a beat — the
    // receiver and the keeper must be able to collect it at once.
    this.pickupLock = { id: player.id, t: BALL.stealCooldown };
    this.kicked = true;
    player.angle = Math.atan2(dy, dx);
    this.spawnDust(this.ball.x, this.ball.y, 6);
  }

  shoot(player) {
    const gx = this.goalX(player.team);
    // Aim across the mouth, corners included — a keeper who covers the
    // middle cannot cover everything.
    const gy = MID_Y + range(this.random, -MOUTH_HALF * 0.85, MOUTH_HALF * 0.85);
    this.shots[player.team] += 1;
    this.kick(player, gx, gy, PLAYER.shootPower);
  }

  pass(player) {
    // Best mate: the most open one ahead of the ball, weighted forward — and
    // only through a lane no opponent stands in, or the pass is intercepted.
    const mates = this.players.filter((p) => p.team === player.team && p.id !== player.id && p.role !== 'GK');
    let best = null;
    let bestScore = -Infinity;
    for (const m of mates) {
      const forward = (m.x - this.ball.x) * TEAMS[player.team].attackX;
      let nearestFoe = Infinity;
      let laneClear = Infinity;
      for (const f of this.players) {
        if (f.team === player.team) continue;
        nearestFoe = Math.min(nearestFoe, dist(m.x, m.y, f.x, f.y));
        laneClear = Math.min(laneClear, distToSegment(f.x, f.y, player.x, player.y, m.x, m.y));
      }
      const score = forward * 0.9 + nearestFoe * 1.4 - dist(player.x, player.y, m.x, m.y) * 0.35
        - Math.max(0, 60 - laneClear) * 3;
      if (score > bestScore) { bestScore = score; best = m; }
    }
    if (best) {
      // Lead the pass slightly along the mate's motion, and tell the mate to
      // come and meet it — a pass nobody runs onto is a lost ball.
      this.kick(player, best.x + best.vx * 0.25, best.y + best.vy * 0.25, PLAYER.passPower);
      this.passTarget = best;
      this.passTargetTimer = 1.2;
      return true;
    }
    return false;
  }

  /** A goal was scored by `team`: count it, celebrate, then kick off again. */
  goal(team) {
    this.score[team] += 1;
    this.phase = 'celebrate';
    this.celebrateTimer = CELEBRATION_SECONDS;
    this.celebrateTeam = team;
    const name = TEAMS[team].name;
    this.say(`GOAL! ${name} score — ${this.score.home}–${this.score.away}.`, 'goal');
    this.showBanner('GOAL!', `${name} find the net — ${this.score.home} – ${this.score.away}`, 2.6);
    const gx = this.goalX(team);
    this.spawnConfetti(gx, MID_Y, 90);
    this.ball.vx = 0;
    this.ball.vy = 0;
  }

  spawnDust(x, y, n) {
    for (let i = 0; i < n; i += 1) {
      const a = this.random() * Math.PI * 2;
      const sp = range(this.random, 20, 90);
      this.particles.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        color: 'rgba(255,255,255,0.7)', life: range(this.random, 0.25, 0.5), max: 0.5, size: range(this.random, 2, 4), gravity: 0,
      });
    }
  }

  spawnConfetti(x, y, n) {
    const colors = ['#ffd166', '#ef476f', '#06d6a0', '#118ab2', '#ffffff', '#ffea00'];
    for (let i = 0; i < n; i += 1) {
      const a = -Math.PI / 2 + range(this.random, -1.1, 1.1);
      const sp = range(this.random, 120, 420);
      this.particles.push({
        x: x + range(this.random, -30, 30), y: y + range(this.random, -20, 20),
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        color: colors[Math.floor(this.random() * colors.length)],
        life: range(this.random, 0.9, 1.6), max: 1.6, size: range(this.random, 3, 6), gravity: 520,
      });
    }
  }

  updateParticles(dt) {
    for (const pt of this.particles) {
      pt.life -= dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += pt.gravity * dt;
      pt.vx *= 1 - 1.4 * dt;
    }
    this.particles = this.particles.filter((pt) => pt.life > 0);
  }

  /** Steer `p` toward (tx, ty) at up to maxSpeed, with an arrival slowdown. */
  moveToward(p, tx, ty, speed, dt) {
    const dx = tx - p.x;
    const dy = ty - p.y;
    const d = Math.hypot(dx, dy);
    if (d < 4) {
      this.applyFriction(p, dt);
      return;
    }
    const slow = clamp(d / 60, 0.35, 1);
    const wantX = (dx / d) * speed * slow;
    const wantY = (dy / d) * speed * slow;
    this.approachVelocity(p, wantX, wantY, dt);
    p.angle = Math.atan2(dy, dx);
  }

  approachVelocity(p, wantX, wantY, dt) {
    const maxDelta = PLAYER.accel * dt;
    p.vx += clamp(wantX - p.vx, -maxDelta, maxDelta);
    p.vy += clamp(wantY - p.vy, -maxDelta, maxDelta);
  }

  applyFriction(p, dt) {
    const f = Math.max(0, 1 - PLAYER.friction * dt);
    p.vx *= f;
    p.vy *= f;
  }

  clampToPitch(p, margin = PLAYER_RADIUS) {
    p.x = clamp(p.x, PITCH.x + margin, PITCH.x + PITCH.width - margin);
    p.y = clamp(p.y, PITCH.y + margin, PITCH.y + PITCH.height - margin);
  }

  /** One AI brain for a non-controlled player. */
  think(p, dt) {
    p.aiWait -= dt;
    const owner = this.ball.owner;
    const myGoalX = this.ownGoalX(p.team);
    const theirGoalX = this.goalX(p.team);
    const ballX = this.ball.x;
    const ballY = this.ball.y;

    // The pass is coming to me: run onto it instead of holding shape.
    if (p === this.passTarget && !owner) {
      this.moveToward(p, ballX + this.ball.vx * 0.15, ballY + this.ball.vy * 0.15, PLAYER.maxSpeed, dt);
      return;
    }

    // Just after a kickoff, the other team holds its shape and lets the
    // kickoff team take the first touch.
    if (this.kickoffTimer > 0 && p.team !== this.kickoffTeam) {
      this.moveToward(p, p.targetX, p.targetY, PLAYER.maxSpeed * 0.7, dt);
      return;
    }

    // Goalkeeper: hold the line, track the ball, rush out when it gets close.
    // With the ball at his feet, distribute after a beat — never hold it.
    if (p.role === 'GK') {
      if (owner === p) {
        p.gkHold += dt;
        if (p.gkHold > 0.7) {
          p.gkHold = 0;
          this.pass(p);
        }
        return;
      }
      p.gkHold = 0;
      const guardX = myGoalX + (TEAMS[p.team].attackX === 1 ? 26 : -26);
      const rush = dist(ballX, ballY, myGoalX, MID_Y) < AI.keeperRush;
      if ((owner && owner.team !== p.team && rush) || (!owner && dist(ballX, ballY, myGoalX, MID_Y) < AI.keeperRush)) {
        this.moveToward(p, ballX, ballY, PLAYER.maxSpeed * 0.95, dt);
      } else {
        const ty = MID_Y + (ballY - MID_Y) * 0.42;
        this.moveToward(p, guardX, ty, PLAYER.maxSpeed * 0.8, dt);
      }
      return;
    }

    const slot = Number(p.id.split('-')[1]);
    const spot = formationSpot(TEAMS[p.team], slot);
    // Formation spots lean toward the ball so the team shifts as a unit.
    const lean = 0.22;
    const homeX = spot.x + (ballX - (PITCH.x + PITCH.width / 2)) * lean;
    const homeY = spot.y + (ballY - MID_Y) * lean;
    p.targetX = homeX;
    p.targetY = homeY;

    if (owner === p) {
      // I have the ball: drive at their goal, shoot in range, pass when pressed.
      // (Shoot/pass cooldowns tick once per step in step(), not here.)
      const goalDist = dist(p.x, p.y, theirGoalX, MID_Y);
      const nearestFoe = Math.min(...this.players.filter((f) => f.team !== p.team).map((f) => dist(p.x, p.y, f.x, f.y)));
      if (goalDist < AI.shootRange && this.shootTimers[p.team] <= 0) {
        // Pick the moment: close in, or shoot from range only with space.
        if (goalDist < 220 || nearestFoe > 80) {
          this.shootTimers[p.team] = AI.shootCooldown;
          this.shoot(p);
          return;
        }
      }
      if (nearestFoe < 70 && this.passTimers[p.team] <= 0) {
        this.passTimers[p.team] = AI.passCooldown;
        if (this.pass(p)) return;
      }
      // Dribble: push toward goal, cutting hard to the open side when a
      // defender commits to our line — at full pace, so a chaser from behind
      // cannot catch us.
      let tx = theirGoalX;
      let ty = MID_Y + (p.y - MID_Y) * 0.35;
      const foe = this.players.filter((f) => f.team !== p.team).sort((a, b) => dist(p.x, p.y, a.x, a.y) - dist(p.x, p.y, b.x, b.y))[0];
      if (foe && dist(p.x, p.y, foe.x, foe.y) < 150) {
        ty += p.y < foe.y ? -130 : 130;
      }
      this.moveToward(p, tx, ty, PLAYER.maxSpeed, dt);
      return;
    }

    if (owner && owner.team === p.team) {
      // A mate has it: make a forward run past the ball, so the carrier
      // always has someone ahead to pass to — the attack must be able to
      // progress, not just recycle backwards.
      const runAhead = p.role === 'FW' ? 130 : p.role === 'MF' ? 80 : 30;
      const tx = clamp(ballX + TEAMS[p.team].attackX * runAhead, PITCH.x + 40, PITCH.x + PITCH.width - 40);
      const ty = clamp(p.targetY + (ballY - MID_Y) * 0.15, PITCH.y + 30, PITCH.y + PITCH.height - 30);
      this.moveToward(p, tx, ty, PLAYER.maxSpeed * 0.9, dt);
      return;
    }

    // They have it, or it is loose: the nearest outfielder presses, the rest hold shape.
    // A presser runs just under full pace — a dribbler at full pace can escape one.
    const chaser = this.nearestToBall(p.team);
    if (chaser === p) {
      const target = owner ?? this.ball;
      this.moveToward(p, target.x, target.y, PLAYER.maxSpeed * 0.94, dt);
    } else {
      // Goalside shape: stay between the ball and our goal.
      const gx = clamp(p.targetX, Math.min(ballX, myGoalX) + 10, Math.max(ballX, myGoalX) - 10);
      this.moveToward(p, gx, p.targetY, PLAYER.maxSpeed * 0.8, dt);
    }
  }

  /** The human's input drives the controlled player. */
  applyInput(input, dt) {
    const p = this.controlled();
    if (!p || this.phase !== 'play') return;
    if (this.switchCooldown > 0) this.switchCooldown -= dt;
    if (input.switch && this.switchCooldown <= 0) {
      this.switchCooldown = 0.4;
      this.cycleControlled();
      return;
    }
    const mx = input.moveX || 0;
    const my = input.moveY || 0;
    const mag = Math.hypot(mx, my);
    if (mag > 0.01) {
      const nx = mx / Math.max(1, mag);
      const ny = my / Math.max(1, mag);
      this.approachVelocity(p, nx * PLAYER.maxSpeed, ny * PLAYER.maxSpeed, dt);
      p.angle = Math.atan2(ny, nx);
    } else {
      this.applyFriction(p, dt);
    }
    if (this.ball.owner === p) {
      if (input.shoot) this.shoot(p);
      else if (input.pass) this.pass(p);
    }
  }

  /** Try to steal: a defender touching the carrier wins the ball. */
  trySteals() {
    if (this.stealTimer > 0 || !this.ball.owner) return;
    const owner = this.ball.owner;
    for (const f of this.players) {
      if (f.team === owner.team) continue;
      if (dist(f.x, f.y, this.ball.x, this.ball.y) < PLAYER_RADIUS + BALL_RADIUS + 2) {
        this.ball.owner = f;
        this.ball.lastTouch = f;
        this.stealTimer = BALL.stealCooldown;
        this.spawnDust(this.ball.x, this.ball.y, 4);
        return;
      }
    }
  }

  /** A loose ball is picked up by the first player close enough. */
  tryPickup() {
    if (this.ball.owner) return;
    for (const p of this.players) {
      if (this.pickupLock && p.id === this.pickupLock.id && this.pickupLock.t > 0) continue;
      if (dist(p.x, p.y, this.ball.x, this.ball.y) < PLAYER.kickReach) {
        this.ball.owner = p;
        this.ball.lastTouch = p;
        this.passTarget = null;
        return;
      }
    }
  }

  stepBall(dt) {
    const b = this.ball;
    if (b.owner) {
      const o = b.owner;
      // The ball rides just ahead of its owner's feet.
      const bx = o.x + Math.cos(o.angle) * 18;
      const by = o.y + Math.sin(o.angle) * 18;
      b.vx = (bx - b.x) / Math.max(dt, 1e-6);
      b.vy = (by - b.y) / Math.max(dt, 1e-6);
      b.x = bx;
      b.y = by;
      return;
    }
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    const f = Math.max(0, 1 - BALL.friction * dt);
    b.vx *= f;
    b.vy *= f;
    if (Math.hypot(b.vx, b.vy) > BALL.maxSpeed) {
      const s = BALL.maxSpeed / Math.hypot(b.vx, b.vy);
      b.vx *= s;
      b.vy *= s;
    }
    // Goal mouths are open; everywhere else the ball bounces off the boards.
    const inMouth = Math.abs(b.y - MID_Y) < MOUTH_HALF;
    if (b.x - BALL_RADIUS < LEFT_LINE) {
      if (inMouth && b.x < LEFT_LINE - 4) return; // over the line: goal() catches it below
      if (!(inMouth && b.vx < 0)) {
        b.x = LEFT_LINE + BALL_RADIUS;
        b.vx = Math.abs(b.vx) * BALL.bounce;
      }
    }
    if (b.x + BALL_RADIUS > RIGHT_LINE) {
      if (inMouth && b.x > RIGHT_LINE + 4) return;
      if (!(inMouth && b.vx > 0)) {
        b.x = RIGHT_LINE - BALL_RADIUS;
        b.vx = -Math.abs(b.vx) * BALL.bounce;
      }
    }
    if (b.y - BALL_RADIUS < PITCH.y) {
      b.y = PITCH.y + BALL_RADIUS;
      b.vy = Math.abs(b.vy) * BALL.bounce;
    }
    if (b.y + BALL_RADIUS > PITCH.y + PITCH.height) {
      b.y = PITCH.y + PITCH.height - BALL_RADIUS;
      b.vy = -Math.abs(b.vy) * BALL.bounce;
    }
  }

  checkGoal() {
    const b = this.ball;
    if (b.owner) return null;
    if (Math.abs(b.y - MID_Y) >= MOUTH_HALF) return null;
    if (b.x < LEFT_LINE - 2) return 'away'; // into the left goal: Azure scores
    if (b.x > RIGHT_LINE + 2) return 'home'; // into the right goal: Crimson scores
    return null;
  }

  step(dt, input = {}, auto = false) {
    let events = EVENT_NONE;
    if (this.phase === 'fulltime') {
      this.updateParticles(dt);
      return events;
    }
    if (this.phase === 'celebrate') {
      this.celebrateTimer -= dt;
      this.updateParticles(dt);
      if (this.banner) this.banner.age += dt;
      // Players drift back toward their spots while the crowd celebrates.
      for (const p of this.players) {
        const slot = Number(p.id.split('-')[1]);
        const spot = formationSpot(TEAMS[p.team], slot);
        this.moveToward(p, spot.x, spot.y, PLAYER.maxSpeed * 0.4, dt);
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        this.clampToPitch(p);
      }
      if (this.celebrateTimer <= 0) {
        this.banner = null;
        this.kickoff(this.celebrateTeam === 'home' ? 'away' : 'home');
      }
      return events;
    }

    // Play: the clock runs, the teams think, the ball moves.
    this.clock -= dt;
    if (this.kickoffTimer > 0) this.kickoffTimer -= dt;
    if (this.clock <= 0) {
      this.clock = 0;
      this.phase = 'fulltime';
      const result = this.score.home > this.score.away
        ? 'Crimson take the derby!'
        : this.score.home < this.score.away
          ? 'Azure steal the derby!'
          : 'Dead level — honours shared.';
      this.say(`Full time: Crimson ${this.score.home}–${this.score.away} Azure. ${result}`, 'info');
      this.showBanner('FULL TIME', result, 999);
      return EVENT_FULLTIME;
    }
    if (this.banner) {
      this.banner.age += dt;
      if (this.banner.age > this.banner.ttl) this.banner = null;
    }
    if (this.stealTimer > 0) this.stealTimer -= dt;
    if (this.pickupLock) {
      this.pickupLock.t -= dt;
      if (this.pickupLock.t <= 0) this.pickupLock = null;
    }
    if (this.passTargetTimer > 0) {
      this.passTargetTimer -= dt;
      if (this.passTargetTimer <= 0) this.passTarget = null;
    }
    if (this.manualSwitchTimer > 0) this.manualSwitchTimer -= dt;
    this.shootTimers.home -= dt;
    this.shootTimers.away -= dt;
    this.passTimers.home -= dt;
    this.passTimers.away -= dt;

    if (auto) {
      this.autoplay(dt);
      for (const p of this.players) {
        if (p.id === this.controlledId) continue;
        this.think(p, dt);
      }
    } else {
      this.applyInput(input, dt);
      for (const p of this.players) {
        if (p.id === this.controlledId) continue;
        this.think(p, dt);
      }
    }
    this.updateControlled();

    for (const p of this.players) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      this.clampToPitch(p);
      // Keep players out of each other's space a little.
      for (const q of this.players) {
        if (q === p) continue;
        const d = dist(p.x, p.y, q.x, q.y);
        if (d > 0.01 && d < PLAYER_RADIUS * 2 - 2) {
          const push = (PLAYER_RADIUS * 2 - 2 - d) / 2;
          const nx = (p.x - q.x) / d;
          const ny = (p.y - q.y) / d;
          p.x += nx * push;
          p.y += ny * push;
        }
      }
    }

    this.trySteals();
    this.tryPickup();
    this.stepBall(dt);
    this.updateParticles(dt);

    const scorer = this.checkGoal();
    if (scorer) {
      this.goal(scorer);
      events |= EVENT_GOAL;
    }
    return events;
  }

  /** Autopilot: drive the controlled player like a decent Sunday-leaguer. */
  autoplay(dt) {
    const p = this.controlled();
    if (!p) return;
    const owner = this.ball.owner;
    const theirGoalX = this.goalX('home');
    if (owner === p) {
      const goalDist = dist(p.x, p.y, theirGoalX, MID_Y);
      const nearestFoe = Math.min(...this.players.filter((f) => f.team !== 'home').map((f) => dist(p.x, p.y, f.x, f.y)));
      // Same discipline as the AI: hold the ball through pressure instead of
      // passing at the first defender, or the attack never reaches the box.
      if (goalDist < AI.shootRange && this.shootTimers.home <= 0) {
        if (goalDist < 220 || nearestFoe > 80) {
          this.shootTimers.home = AI.shootCooldown;
          this.shoot(p);
          return;
        }
      }
      if (nearestFoe < 70 && this.passTimers.home <= 0) {
        this.passTimers.home = AI.passCooldown;
        if (this.pass(p)) return;
      }
      // Cut hard to the open side when a defender commits to our line.
      let ty = MID_Y + (p.y - MID_Y) * 0.3;
      const foe = this.players.filter((f) => f.team !== 'home').sort((a, b) => dist(p.x, p.y, a.x, a.y) - dist(p.x, p.y, b.x, b.y))[0];
      if (foe && dist(p.x, p.y, foe.x, foe.y) < 150) ty += p.y < foe.y ? -130 : 130;
      this.moveToward(p, theirGoalX, ty, PLAYER.maxSpeed, dt);
      return;
    }
    // Chase the ball; if a mate has it, push into space ahead of it.
    if (owner && owner.team === 'home') {
      this.moveToward(p, clamp(this.ball.x + TEAMS.home.attackX * 110, PITCH.x + 40, PITCH.x + PITCH.width - 40), clamp(p.y + (this.ball.y - p.y) * 0.2, PITCH.y + 30, PITCH.y + PITCH.height - 30), PLAYER.maxSpeed * 0.9, dt);
    } else {
      this.moveToward(p, this.ball.x, this.ball.y, PLAYER.maxSpeed, dt);
    }
  }

  // ---- debug hooks for the playtest and the screenshot scenes ----
  debugSetClock(seconds) {
    this.clock = seconds;
  }

  debugPlaceBall(x, y, ownerId = null) {
    this.ball.x = x;
    this.ball.y = y;
    this.ball.vx = 0;
    this.ball.vy = 0;
    this.ball.owner = ownerId ? this.players.find((p) => p.id === ownerId) ?? null : null;
    this.stealTimer = 0;
    this.pickupLock = null;
  }

  debugTeleport(playerId, x, y) {
    const p = this.players.find((q) => q.id === playerId);
    if (p) {
      p.x = x;
      p.y = y;
      p.vx = 0;
      p.vy = 0;
    }
  }

  get state() {
    return {
      clock: this.clock,
      score: { ...this.score },
      phase: this.phase,
      ball: { x: this.ball.x, y: this.ball.y, owner: this.ball.owner?.id ?? null },
      controlledId: this.controlledId,
      shots: { ...this.shots },
      log: this.log.slice(),
      banner: this.banner ? { title: this.banner.title, sub: this.banner.sub } : null,
      players: this.players.map((p) => ({ id: p.id, team: p.team, role: p.role, x: p.x, y: p.y })),
      particles: this.particles.length,
    };
  }
}
