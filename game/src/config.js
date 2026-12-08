// Gol Senja — every tuning number and colour in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to the
// window, so no rule below depends on the screen size.
export const FIELD = { width: 1280, height: 720 };

export const PITCH = { x: 60, y: 100, w: 1160, h: 560 };
export const GOAL = { half: 70, depth: 26, bar: 24 };
export const PITCH_CENTER_Y = PITCH.y + PITCH.h / 2;

export const STEP = 1 / 60;

export const PLAYER_R = 13;
export const BALL_R = 7;

export const SPEED = {
  run: 235,
  sprint: 325,
  dribble: 225,
  gk: 265,
};

export const BALL = {
  friction: 1.9,
  pass: 430,
  shoot: 780,
  shootUp: 240,
  gravity: 900,
  controlZ: 12,
  catchZ: 22,
};

export const STAMINA = { max: 100, drain: 22, regen: 12 };

export const MATCH = { halfSeconds: 90, halves: 2 };

export const TEAMS = {
  home: { code: 'GAR', name: 'Garuda Senja', shirt: '#ff8c42', trim: '#7a3c00', shorts: '#ffffff' },
  away: { code: 'ELA', name: 'Elang Malam', shirt: '#4fc3f7', trim: '#0d3b52', shorts: '#10233a' },
};

export const PALETTE = {
  duskTop: '#2b1e4f',
  duskMid: '#7a3b5e',
  duskLow: '#e08a4c',
  stand: '#1c1433',
  pitchA: '#2e8b47',
  pitchB: '#2a7d40',
  line: '#f4f6f0',
  panel: '#14101f',
  text: '#f4f1e8',
  muted: '#b9b2c9',
  gold: '#f2c94c',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

export const BEST_KEY = 'gol-senja.best';
