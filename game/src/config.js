// Derby Day — configuration and tuning values.
// One place for every number the match runs on, so the feel of the game
// can be tuned without touching the simulation or the renderer.

export const CONFIG = {
  // Canvas and layout (fixed 1280x720 stage).
  canvasWidth: 1280,
  canvasHeight: 720,
  hudHeight: 60,
  standTopHeight: 24,
  boardHeight: 24,
  standBottomHeight: 30,
  hintBarHeight: 26,

  // Pitch (top-down, whole pitch always visible, no scrolling).
  pitch: {
    left: 70,
    top: 84,
    right: 1210,
    bottom: 640,
    goalMouthHalf: 75,
    goalDepth: 26,
    stripeWidth: 95,
  },

  // Match.
  matchLengthSeconds: 120,
  celebrationSeconds: 2.2,
  kickoffSettleSeconds: 0.9,
  lastSecondsRed: 10,

  // Players.
  playerRadius: 13,
  playerSpeed: 235,
  aiSpeed: 225,
  aiDribbleSpeed: 238,
  keeperSpeed: 205,
  keeperDiveSpeed: 370,
  keeperRushDistance: 190,
  keeperLineOffset: 26,

  // Ball.
  ballRadius: 12,
  ballFriction: 0.85,
  ballStopSpeed: 12,
  passSpeed: 540,
  shotSpeed: 780,
  aiShotSpeed: 700,
  aiShotRange: 260,
  aiShotCooldownSeconds: 2.5,
  aiShotSpread: 34,

  // Possession and tackling.
  dribbleDistance: 22,
  pickupDistance: 25,
  fastBallTrapSpeed: 550,
  tackleDistance: 27,
  tackleSeconds: 0.45,
  tackleCooldownSeconds: 0.8,
  keeperHoldSeconds: 0.7,

  // Stamina: sprinting (moving at full speed) drains it, standing still or
  // walking recovers it; empty stamina trims top speed and shot power.
  staminaMax: 100,
  staminaDrainPerSecond: 7,
  staminaRecoverPerSecond: 14,
  staminaLowSpeedFactor: 0.82,
  staminaLowShotFactor: 0.88,

  // Crowd and effects.
  crowdExcitementDecay: 0.45,
  confettiPieces: 90,

  // Colours.
  colors: {
    hudBackground: '#0d1b2e',
    hudLine: '#1d3a5f',
    pitchA: '#37a647',
    pitchB: '#2f9a3e',
    pitchLine: 'rgba(255,255,255,0.85)',
    boardA: '#e63b4e',
    boardB: '#1f6fe5',
    boardC: '#f2b705',
    boardText: '#ffffff',
    crimsonShirt: '#d8232a',
    crimsonShorts: '#8f1218',
    azureShirt: '#1f6fe5',
    azureShorts: '#124a9e',
    keeperShirt: '#f2b705',
    keeperShorts: '#6b5200',
    skinTone: '#f0c08a',
    controlRing: '#ffffff',
    ballWhite: '#ffffff',
    ballOutline: '#1a1a1a',
    ballPatch: '#222222',
    goalPost: '#f5f5f5',
    netLine: 'rgba(255,255,255,0.55)',
    bannerText: '#ffd23e',
    clockNormal: '#ffffff',
    clockDanger: '#ff5252',
    logText: 'rgba(255,255,255,0.92)',
  },

  teams: {
    crimson: { name: 'Crimson', short: 'CRI', attackSign: 1 },
    azure: { name: 'Azure', short: 'AZU', attackSign: -1 },
  },
};

/** Centre of the pitch. */
export function pitchCenter() {
  const p = CONFIG.pitch;
  return { x: (p.left + p.right) / 2, y: (p.top + p.bottom) / 2 };
}

/** The goal the given team attacks (the opposite end from its own keeper). */
export function attackGoal(team) {
  const p = CONFIG.pitch;
  const c = pitchCenter();
  if (team === 'crimson') return { x: p.right, y: c.y };
  return { x: p.left, y: c.y };
}

/** The goal the given team defends. */
export function defendGoal(team) {
  const p = CONFIG.pitch;
  const c = pitchCenter();
  if (team === 'crimson') return { x: p.left, y: c.y };
  return { x: p.right, y: c.y };
}
