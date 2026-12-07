// Derby Day — rendering.
// Draws the pitch, stands, boards, players, ball and effects on a canvas.
// Cosmetic randomness (crowd dots) comes from a fixed seed, so every frame
// of the same match state looks the same.

import { CONFIG, pitchCenter } from './config.js';
import { createRng, range } from './random.js';

/** The crowd: small dots in the stands on both long sides, fixed layout.
 *  Muted and thinned out on purpose: a dense rainbow reads as confetti,
 *  a sparse muted crowd reads as a crowd. */
function buildCrowd() {
  const rng = createRng(20261207);
  const dots = [];
  const p = CONFIG.pitch;
  // Top stand.
  for (let i = 0; i < 312; i++) {
    dots.push({
      x: range(rng, 40, CONFIG.canvasWidth - 40),
      y: range(rng, CONFIG.hudHeight + 4, p.top - 4),
      r: range(rng, 1.4, 2.6),
      hue: Math.floor(range(rng, 0, 360)),
      phase: range(rng, 0, Math.PI * 2),
      speed: range(rng, 6, 11),
    });
  }
  // Bottom stand (below the advertising boards).
  const standBottomTop = p.bottom + CONFIG.boardHeight + 3;
  for (let i = 0; i < 312; i++) {
    dots.push({
      x: range(rng, 40, CONFIG.canvasWidth - 40),
      y: range(rng, standBottomTop, standBottomTop + CONFIG.standBottomHeight - 4),
      r: range(rng, 1.4, 2.6),
      hue: Math.floor(range(rng, 0, 360)),
      phase: range(rng, 0, Math.PI * 2),
      speed: range(rng, 6, 11),
    });
  }
  return dots;
}

const CROWD = buildCrowd();
const BOARD_ADS = ['DERBY DAY', 'MAKE.FUN', 'CRIMSON COLA', 'AZURE AIR', 'TOP BIN FC', 'MAKE.FUN'];

function drawCrowd(ctx, world, time) {
  const excitement = world.crowdExcitement;
  for (const d of CROWD) {
    const bounce = excitement > 0.02 ? Math.abs(Math.sin(time * d.speed + d.phase)) * excitement * 4 : 0;
    ctx.fillStyle = `hsl(${d.hue} 45% ${excitement > 0.02 ? 52 : 40}%)`;
    ctx.beginPath();
    ctx.arc(d.x, d.y - bounce, d.r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawBoards(ctx) {
  const p = CONFIG.pitch;
  const y = p.bottom;
  const h = CONFIG.boardHeight;
  const cols = [CONFIG.colors.boardA, CONFIG.colors.boardB, CONFIG.colors.boardC];
  const segW = (p.right - p.left) / BOARD_ADS.length;
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < BOARD_ADS.length; i++) {
    ctx.fillStyle = cols[i % cols.length];
    ctx.fillRect(p.left + i * segW, y, segW, h);
    ctx.fillStyle = CONFIG.colors.boardText;
    ctx.fillText(BOARD_ADS[i], p.left + i * segW + segW / 2, y + h / 2 + 0.5);
  }
}

function drawPitch(ctx) {
  const p = CONFIG.pitch;
  const c = pitchCenter();
  // Mowed stripes.
  for (let i = 0; i < Math.ceil((p.right - p.left) / CONFIG.pitch.stripeWidth); i++) {
    ctx.fillStyle = i % 2 === 0 ? CONFIG.colors.pitchA : CONFIG.colors.pitchB;
    const x = p.left + i * CONFIG.pitch.stripeWidth;
    ctx.fillRect(x, p.top, Math.min(CONFIG.pitch.stripeWidth, p.right - x), p.bottom - p.top);
  }
  ctx.strokeStyle = CONFIG.colors.pitchLine;
  ctx.lineWidth = 2.5;
  // Boundary.
  ctx.strokeRect(p.left, p.top, p.right - p.left, p.bottom - p.top);
  // Halfway line and centre circle.
  ctx.beginPath();
  ctx.moveTo(c.x, p.top);
  ctx.lineTo(c.x, p.bottom);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(c.x, c.y, 62, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = CONFIG.colors.pitchLine;
  ctx.beginPath();
  ctx.arc(c.x, c.y, 4, 0, Math.PI * 2);
  ctx.fill();
  // Penalty areas.
  const boxW = 150;
  const boxH = 260;
  ctx.strokeRect(p.left, c.y - boxH / 2, boxW, boxH);
  ctx.strokeRect(p.right - boxW, c.y - boxH / 2, boxW, boxH);
  const sixW = 62;
  const sixH = 150;
  ctx.strokeRect(p.left, c.y - sixH / 2, sixW, sixH);
  ctx.strokeRect(p.right - sixW, c.y - sixH / 2, sixW, sixH);
  // Penalty spots.
  ctx.beginPath();
  ctx.arc(p.left + 108, c.y, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(p.right - 108, c.y, 3.5, 0, Math.PI * 2);
  ctx.fill();
  // Corner arcs.
  for (const [cx, cy, a0] of [
    [p.left, p.top, 0],
    [p.right, p.top, Math.PI / 2],
    [p.right, p.bottom, Math.PI],
    [p.left, p.bottom, Math.PI * 1.5],
  ]) {
    ctx.beginPath();
    ctx.arc(cx, cy, 14, a0, a0 + Math.PI / 2);
    ctx.stroke();
  }
  // A faint vignette so the green is not one flat slab.
  const vg = ctx.createRadialGradient(c.x, c.y, 240, c.x, c.y, 760);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(0,0,0,0.09)');
  ctx.fillStyle = vg;
  ctx.fillRect(p.left, p.top, p.right - p.left, p.bottom - p.top);
}

function drawGoal(ctx, side) {
  const p = CONFIG.pitch;
  const c = pitchCenter();
  const half = CONFIG.pitch.goalMouthHalf;
  const depth = CONFIG.pitch.goalDepth;
  const x0 = side === 'left' ? p.left - depth : p.right;
  const x1 = side === 'left' ? p.left : p.right + depth;
  // Net box.
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  ctx.fillRect(x0, c.y - half, x1 - x0, half * 2);
  ctx.strokeStyle = CONFIG.colors.netLine;
  ctx.lineWidth = 1;
  for (let gx = x0 + 7; gx < x1; gx += 9) {
    ctx.beginPath();
    ctx.moveTo(gx, c.y - half);
    ctx.lineTo(gx, c.y + half);
    ctx.stroke();
  }
  for (let gy = c.y - half + 9; gy < c.y + half; gy += 9) {
    ctx.beginPath();
    ctx.moveTo(x0, gy);
    ctx.lineTo(x1, gy);
    ctx.stroke();
  }
  // Posts.
  ctx.fillStyle = CONFIG.colors.goalPost;
  for (const py of [c.y - half, c.y + half]) {
    ctx.beginPath();
    ctx.arc(side === 'left' ? p.left : p.right, py, 5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function kitColors(player) {
  if (player.role === 'gk') {
    return { shirt: CONFIG.colors.keeperShirt, shorts: CONFIG.colors.keeperShorts };
  }
  if (player.team === 'crimson') {
    return { shirt: CONFIG.colors.crimsonShirt, shorts: CONFIG.colors.crimsonShorts };
  }
  return { shirt: CONFIG.colors.azureShirt, shorts: CONFIG.colors.azureShorts };
}

function drawPlayer(ctx, world, player, time) {
  const r = CONFIG.playerRadius;
  const kit = kitColors(player);
  let y = player.y;
  // The scoring team bounces a little during the celebration.
  if (world.phase === 'goal') {
    const lastGoal = [...world.events].reverse().find((e) => e.type === 'goal');
    if (lastGoal && player.team === lastGoal.team) {
      y -= Math.abs(Math.sin(time * 9 + player.number)) * 5;
    }
  }
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(player.x, player.y + r * 0.75, r * 0.95, r * 0.4, 0, 0, Math.PI * 2);
  ctx.fill();
  // Control ring for the human's player.
  if (player.id === world.controlledId && world.phase !== 'fulltime') {
    ctx.strokeStyle = CONFIG.colors.controlRing;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(player.x, y, r + 5, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Body: shirt circle, shorts arc at the back, number on top.
  ctx.fillStyle = kit.shirt;
  ctx.beginPath();
  ctx.arc(player.x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = kit.shorts;
  ctx.beginPath();
  ctx.arc(player.x, y, r, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(player.x, y, r, 0, Math.PI * 2);
  ctx.stroke();
  // Facing tick.
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(player.x + Math.cos(player.facing) * (r - 3), y + Math.sin(player.facing) * (r - 3));
  ctx.lineTo(player.x + Math.cos(player.facing) * (r + 2), y + Math.sin(player.facing) * (r + 2));
  ctx.stroke();
  // Shirt number.
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(player.number), player.x, y + 0.5);
  // Stamina bar under the controlled player.
  if (player.id === world.controlledId && world.phase !== 'fulltime') {
    const w = 30;
    const frac = player.stamina / CONFIG.staminaMax;
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(player.x - w / 2, y + r + 6, w, 4);
    ctx.fillStyle = frac > 0.5 ? '#37d67a' : frac > 0.25 ? '#ffd23e' : '#ff5252';
    ctx.fillRect(player.x - w / 2, y + r + 6, w * frac, 4);
  }
}

function drawBall(ctx, world) {
  const ball = world.ball;
  const r = CONFIG.ballRadius + ball.lift * 2;
  const liftY = ball.lift * 10;
  // Halo and shadow: the ball reads at a glance, even at speed.
  ctx.fillStyle = 'rgba(255,255,255,0.30)';
  ctx.beginPath();
  ctx.arc(ball.x, ball.y, r + 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  ctx.beginPath();
  ctx.ellipse(ball.x, ball.y + r * 0.7 + liftY * 0.4, r * 0.9, r * 0.35, 0, 0, Math.PI * 2);
  ctx.fill();
  // Ball body.
  ctx.fillStyle = CONFIG.colors.ballWhite;
  ctx.beginPath();
  ctx.arc(ball.x, ball.y - liftY, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = CONFIG.colors.ballOutline;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  // Dark patches, rotated by how far the ball has rolled.
  const rot = ball.x * 0.02 + ball.y * 0.013;
  ctx.fillStyle = CONFIG.colors.ballPatch;
  for (let i = 0; i < 3; i++) {
    const a = rot + (i * Math.PI * 2) / 3;
    ctx.beginPath();
    ctx.arc(ball.x + Math.cos(a) * r * 0.55, ball.y - liftY + Math.sin(a) * r * 0.55, r * 0.26, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawConfetti(ctx, world) {
  for (const c of world.confetti) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.rot);
    ctx.globalAlpha = Math.max(0, Math.min(1, c.life));
    ctx.fillStyle = c.color;
    ctx.fillRect(-c.size / 2, -c.size / 4, c.size, c.size / 2);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

/** Draw one full frame of the match (no HUD — hud.js owns that). */
export function drawScene(ctx, world, time) {
  const W = CONFIG.canvasWidth;
  const H = CONFIG.canvasHeight;
  // Surround: dark green apron.
  ctx.fillStyle = '#1d6b2a';
  ctx.fillRect(0, 0, W, H);
  drawCrowd(ctx, world, time);
  drawPitch(ctx);
  drawGoal(ctx, 'left');
  drawGoal(ctx, 'right');
  drawBoards(ctx);
  // Players sorted by y so nearer ones draw on top.
  const players = [...world.players].sort((a, b) => a.y - b.y);
  for (const p of players) drawPlayer(ctx, world, p, time);
  drawBall(ctx, world);
  drawConfetti(ctx, world);
}
