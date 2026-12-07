// Derby Day — tuning, palette, teams and formations. Every number the
// simulation and the renderer share lives here, so one tweak moves the
// whole game.
export const STEP = 1 / 60;
export const MATCH_SECONDS = 120;
export const CELEBRATION_SECONDS = 2.2;

export const VIEW = { width: 1280, height: 720 };
// The pitch sits inside the stands; the crowd ring frames it.
export const PITCH = { x: 150, y: 86, width: 980, height: 548 };
export const GOAL = { depth: 26, mouth: 150 };
export const BALL_RADIUS = 12;
export const PLAYER_RADIUS = 14;

export const PLAYER = {
  maxSpeed: 248,
  accel: 1500,
  friction: 5.2,
  kickReach: 30,
  shootPower: 700,
  passPower: 440,
};

export const BALL = {
  friction: 0.55,
  maxSpeed: 900,
  bounce: 0.62,
  stealCooldown: 0.45,
};

export const AI = {
  shootRange: 260,
  shootCooldown: 2.5,
  passCooldown: 1.6,
  keeperRush: 130,
};

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_FULLTIME = 'fulltime';

export const TEAMS = {
  home: {
    id: 'home',
    name: 'CRIMSON',
    short: 'CRI',
    shirt: '#e63946',
    shirtDark: '#a51f2a',
    shorts: '#ffffff',
    socks: '#e63946',
    attackX: 1, // attacks the right-hand goal
  },
  away: {
    id: 'away',
    name: 'AZURE',
    short: 'AZU',
    shirt: '#2277dd',
    shirtDark: '#144d94',
    shorts: '#ffffff',
    socks: '#2277dd',
    attackX: -1, // attacks the left-hand goal
  },
};

// 5-a-side: goalkeeper, two defenders, a midfielder, a forward.
// Fractions of the pitch, measured from the team's own goal.
export const FORMATION = [
  { role: 'GK', fx: 0.04, fy: 0.5 },
  { role: 'DF', fx: 0.28, fy: 0.24 },
  { role: 'DF', fx: 0.28, fy: 0.76 },
  { role: 'MF', fx: 0.38, fy: 0.5 },
  { role: 'FW', fx: 0.74, fy: 0.5 },
];

export const PALETTE = {
  pitchA: '#3fae4e',
  pitchB: '#38a047',
  pitchLine: 'rgba(255,255,255,0.92)',
  stand: '#2b3a55',
  standEdge: '#1d2940',
  boardA: '#ffd166',
  boardB: '#ef476f',
  boardC: '#06d6a0',
  crowd: ['#ffd166', '#ef476f', '#06d6a0', '#118ab2', '#f78c6b', '#ffffff', '#ffea00', '#ff9f1c'],
  ball: '#ffffff',
  ballMark: '#1d3557',
  shadow: 'rgba(0,0,0,0.28)',
  controlled: '#ffe600',
  net: 'rgba(255,255,255,0.75)',
  post: '#f8f9fa',
};
