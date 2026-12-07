// Derby Day — heads-up display and overlays.
// The scoreboard, clock, shots, event log, goal banner, title screen,
// pause overlay, full-time screen and the hint bar.

import { CONFIG, pitchCenter } from './config.js';
import { clockText, resultLine } from './world.js';

function roundedPanel(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** The always-on scoreboard: teams, goals, shots, clock. */
export function drawScoreboard(ctx, world) {
  const W = CONFIG.canvasWidth;
  const h = CONFIG.hudHeight;
  ctx.fillStyle = CONFIG.colors.hudBackground;
  ctx.fillRect(0, 0, W, h);
  ctx.fillStyle = CONFIG.colors.hudLine;
  ctx.fillRect(0, h - 2, W, 2);

  const cx = W / 2;
  ctx.textBaseline = 'middle';

  // Team chips.
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillStyle = CONFIG.colors.crimsonShirt;
  ctx.fillText('CRIMSON', cx - 118, h / 2 - 2);
  ctx.textAlign = 'left';
  ctx.fillStyle = CONFIG.colors.azureShirt;
  ctx.fillText('AZURE', cx + 118, h / 2 - 2);

  // Score.
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.fillText(`${world.score.crimson} - ${world.score.azure}`, cx, h / 2 - 1);

  // Clock.
  const danger = world.clock <= CONFIG.lastSecondsRed && world.phase === 'play';
  ctx.fillStyle = danger ? CONFIG.colors.clockDanger : CONFIG.colors.clockNormal;
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(clockText(world), 24, h / 2 - 1);

  // Shots.
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = '16px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`Shots ${world.shots.crimson} - ${world.shots.azure}`, W - 24, h / 2 - 1);
}

/** The last few match events, top-left just under the scoreboard. */
export function drawEventLog(ctx, world) {
  if (world.log.length === 0) return;
  const startY = CONFIG.hudHeight + 12;
  ctx.font = '13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  world.log.forEach((entry, i) => {
    const y = startY + i * 18;
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    const w = ctx.measureText(`${entry.clock}  ${entry.text}`).width + 14;
    roundedPanel(ctx, 12, y - 9, w, 18, 9);
    ctx.fill();
    ctx.fillStyle = CONFIG.colors.logText;
    ctx.fillText(`${entry.clock}  ${entry.text}`, 19, y + 0.5);
  });
}

/** The GOAL! banner, shown only while the celebration runs. */
export function drawGoalBanner(ctx, world) {
  if (world.phase !== 'goal') return;
  const lastGoal = [...world.events].reverse().find((e) => e.type === 'goal');
  if (!lastGoal) return;
  const W = CONFIG.canvasWidth;
  const c = pitchCenter();
  const pop = Math.min(1, world.phaseTime * 4);
  const scale = 0.8 + 0.2 * pop;
  ctx.save();
  ctx.translate(W / 2, c.y - 40);
  ctx.scale(scale, scale);
  ctx.globalAlpha = Math.min(1, pop * 1.4);
  ctx.font = '900 84px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 10;
  ctx.strokeStyle = 'rgba(0,0,0,0.55)';
  ctx.strokeText('GOAL!', 0, 0);
  ctx.fillStyle = CONFIG.colors.bannerText;
  ctx.fillText('GOAL!', 0, 0);
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.lineWidth = 6;
  ctx.strokeText(`${CONFIG.teams[lastGoal.team].name} ${world.score.crimson} - ${world.score.azure}`, 0, 58);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`${CONFIG.teams[lastGoal.team].name} ${world.score.crimson} - ${world.score.azure}`, 0, 58);
  ctx.restore();
}

/** The small controls hint, only while play is live. */
export function drawHintBar(ctx, world, screen) {
  if (screen !== 'game' || world.phase === 'fulltime') return;
  const W = CONFIG.canvasWidth;
  const H = CONFIG.canvasHeight;
  const y = H - CONFIG.hintBarHeight;
  ctx.fillStyle = 'rgba(13,27,46,0.85)';
  ctx.fillRect(0, y, W, CONFIG.hintBarHeight);
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = '13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('Arrows / WASD move   ·   Space shoot   ·   X pass   ·   Q switch   ·   Click shoot   ·   P pause   ·   M mute', W / 2, y + CONFIG.hintBarHeight / 2 + 0.5);
}

/** The title screen. */
export function drawTitle(ctx, world) {
  const W = CONFIG.canvasWidth;
  const H = CONFIG.canvasHeight;
  ctx.fillStyle = 'rgba(8,18,32,0.55)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 96px system-ui, sans-serif';
  ctx.lineWidth = 12;
  ctx.strokeStyle = 'rgba(0,0,0,0.5)';
  ctx.strokeText('DERBY DAY', W / 2, 210);
  ctx.fillText('DERBY DAY', W / 2, 210);
  ctx.fillStyle = CONFIG.colors.bannerText;
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText('5-a-side arcade soccer  ·  Crimson vs Azure', W / 2, 285);
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.font = '19px system-ui, sans-serif';
  ctx.fillText('Move with Arrows or WASD  ·  Space to shoot  ·  X to pass  ·  Q to switch player', W / 2, 350);
  ctx.fillText('Click to shoot at the pointer  ·  P pauses  ·  M mutes', W / 2, 382);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 24px system-ui, sans-serif';
  const blink = Math.sin(Date.now() / 350) > -0.2;
  if (blink) ctx.fillText('Press ENTER or click to kick off', W / 2, 452);
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillText('Two minutes on the clock. Most goals wins the derby.', W / 2, 505);
}

/** The pause overlay. */
export function drawPause(ctx) {
  const W = CONFIG.canvasWidth;
  const H = CONFIG.canvasHeight;
  ctx.fillStyle = 'rgba(8,18,32,0.55)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 64px system-ui, sans-serif';
  ctx.fillText('PAUSED', W / 2, H / 2 - 20);
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillText('Press P to resume', W / 2, H / 2 + 34);
}

/** The full-time screen. The scrim stays light so the pitch shows through. */
export function drawFullTime(ctx, world) {
  const W = CONFIG.canvasWidth;
  const H = CONFIG.canvasHeight;
  ctx.fillStyle = 'rgba(8,18,32,0.42)';
  ctx.fillRect(0, 0, W, H);
  const pw = 560;
  const ph = 300;
  const px = (W - pw) / 2;
  const py = (H - ph) / 2 - 10;
  ctx.fillStyle = 'rgba(13,27,46,0.92)';
  roundedPanel(ctx, px, py, pw, ph, 18);
  ctx.fill();
  ctx.strokeStyle = CONFIG.colors.hudLine;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = CONFIG.colors.bannerText;
  ctx.font = '900 54px system-ui, sans-serif';
  ctx.fillText('FULL TIME', W / 2, py + 58);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 44px system-ui, sans-serif';
  ctx.fillText(`Crimson ${world.score.crimson} - ${world.score.azure} Azure`, W / 2, py + 132);
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.font = '22px system-ui, sans-serif';
  ctx.fillText(resultLine(world), W / 2, py + 182);
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillText(`Shots ${world.shots.crimson} - ${world.shots.azure}`, W / 2, py + 216);
  const blink = Math.sin(Date.now() / 350) > -0.2;
  if (blink) {
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText('Press ENTER to play again', W / 2, py + 258);
  }
}

/** Draw every HUD layer for the current screen. */
export function drawHud(ctx, world, screen, paused) {
  drawScoreboard(ctx, world);
  if (screen === 'title') {
    drawTitle(ctx, world);
    return;
  }
  if (world.phase === 'fulltime') {
    drawEventLog(ctx, world);
    drawFullTime(ctx, world);
    return;
  }
  drawEventLog(ctx, world);
  drawGoalBanner(ctx, world);
  drawHintBar(ctx, world, screen);
  if (paused) drawPause(ctx);
}
