// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical
// area; the renderer scales it to the window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const PLAYER = {
  radius: 14,
  speed: 340,
  accel: 2600,
  friction: 5.2,
  fireInterval: 0.16,
  bulletSpeed: 720,
  invulnerable: 2.0,
  dashSpeed: 950,
  dashTime: 0.16,
  dashCooldown: 1.6,
  dashInvulnerable: 0.35,
};

export const LIVES = 3;
export const MAX_LIVES = 5;

/** Combo multiplier: each shard collected within the window raises it, up to x8. */
export const COMBO = { window: 4.0, max: 8, shardPoints: 25 };

export const ENEMY = {
  mote: { radius: 16, hp: 1, speed: 95, points: 100, color: '#ff5d73', shards: 1 },
  weaver: { radius: 15, hp: 2, speed: 150, points: 150, color: '#ff9f43', shards: 2 },
  splitter: { radius: 22, hp: 3, speed: 70, points: 200, color: '#a55eea', shards: 2 },
  stinger: { radius: 17, hp: 2, speed: 85, points: 250, color: '#2bcbba', shards: 2 },
  sentinel: { radius: 52, hp: 90, speed: 46, points: 5000, color: '#ff3838', shards: 12 },
};

export const POWERUP = {
  spread: { seconds: 12, color: '#f7b731' },
  rapid: { seconds: 10, color: '#45aaf2' },
  shield: { color: '#2bcbba' },
  life: { color: '#fc5c7d' },
};

export const WAVE = {
  /** Seconds of calm between waves, with the wave bonus ticking up. */
  breather: 3.0,
  /** Spawn budget grows with the wave: points buy enemies from the table below. */
  baseBudget: 8,
  budgetPerWave: 5,
  spawnInterval: 0.55,
  spawnIntervalMin: 0.2,
  /** Every 5th wave is a Sentinel boss wave. */
  bossEvery: 5,
};

export const PALETTE = {
  backdrop: '#070a18',
  nebulaA: '#1b1340',
  nebulaB: '#0a2a3d',
  star: '#dfe9ff',
  grid: 'rgba(120, 160, 255, 0.07)',
  player: '#4be1ff',
  playerCore: '#eafcff',
  bullet: '#ffe66d',
  shard: '#7dffb2',
  text: '#eef2ff',
  muted: '#9aa7c7',
  gold: '#ffd166',
  danger: '#ff5d73',
  panel: 'rgba(10, 14, 34, 0.88)',
  panelEdge: '#3d5a99',
};

export const FONT = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'lumen-drift.best';
