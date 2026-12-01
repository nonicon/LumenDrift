// Entity factories and pools. Everything the world moves is a plain object taken from a
// pool allocated once at boot, so a frame allocates nothing: bullets, enemy orbs, shards,
// particles, floating score text and power-ups are all recycled, never new'd mid-game.

import { FIELD } from './config.js';

export const KIND_MOTE = 'mote';
export const KIND_WEAVER = 'weaver';
export const KIND_SPLITTER = 'splitter';
export const KIND_STINGER = 'stinger';
export const KIND_SENTINEL = 'sentinel';

const POOLS = { bullet: 96, orb: 96, enemy: 48, shard: 160, particle: 320, floater: 24, powerup: 8 };

function makePool(size, factory) {
  const items = [];
  for (let i = 0; i < size; i += 1) items.push(factory());
  return items;
}

/** Take an inactive item from the pool, or null when it is exhausted. */
function take(pool) {
  for (let i = 0; i < pool.length; i += 1) {
    if (!pool[i].active) return pool[i];
  }
  return null;
}

export function createEntities(random) {
  const bullets = makePool(POOLS.bullet, () => ({ active: false, x: 0, y: 0, vx: 0, vy: 0, radius: 4, damage: 1 }));
  const orbs = makePool(POOLS.orb, () => ({ active: false, x: 0, y: 0, vx: 0, vy: 0, radius: 7, life: 6 }));
  const enemies = makePool(POOLS.enemy, () => ({
    active: false, kind: KIND_MOTE, x: 0, y: 0, vx: 0, vy: 0, radius: 16, hp: 1, maxHp: 1,
    speed: 0, points: 0, shards: 0, color: '#fff', angle: 0, spin: 0, t: 0, shootTimer: 0,
    flash: 0, phase: 0, baseY: 0,
  }));
  const shards = makePool(POOLS.shard, () => ({ active: false, x: 0, y: 0, vx: 0, vy: 0, radius: 6, life: 9, magnet: false }));
  const particles = makePool(POOLS.particle, () => ({
    active: false, x: 0, y: 0, vx: 0, vy: 0, radius: 3, life: 0, maxLife: 1, color: '#fff',
  }));
  const floaters = makePool(POOLS.floater, () => ({ active: false, x: 0, y: 0, text: '', life: 0, color: '#fff', size: 18 }));
  const powerups = makePool(POOLS.powerup, () => ({ active: false, x: 0, y: 0, vy: 40, radius: 13, kind: 'spread', life: 12 }));

  function spawnBullet(x, y, angle, speed) {
    const b = take(bullets);
    if (!b) return;
    b.active = true;
    b.x = x;
    b.y = y;
    b.vx = Math.cos(angle) * speed;
    b.vy = Math.sin(angle) * speed;
  }

  function spawnOrb(x, y, angle, speed) {
    const o = take(orbs);
    if (!o) return;
    o.active = true;
    o.x = x;
    o.y = y;
    o.vx = Math.cos(angle) * speed;
    o.vy = Math.sin(angle) * speed;
    o.life = 6;
  }

  function spawnEnemy(kind, x, y, def) {
    const e = take(enemies);
    if (!e) return null;
    e.active = true;
    e.kind = kind;
    e.x = x;
    e.y = y;
    e.vx = 0;
    e.vy = 0;
    e.radius = def.radius;
    e.hp = def.hp;
    e.maxHp = def.hp;
    e.speed = def.speed;
    e.points = def.points;
    e.shards = def.shards;
    e.color = def.color;
    e.angle = 0;
    e.spin = 0;
    e.t = 0;
    e.shootTimer = 2;
    e.flash = 0;
    e.phase = random.next() * Math.PI * 2;
    e.baseY = y;
    return e;
  }

  function spawnShard(x, y, vx, vy) {
    const s = take(shards);
    if (!s) return;
    s.active = true;
    s.x = x;
    s.y = y;
    s.vx = vx;
    s.vy = vy;
    s.life = 9;
    s.magnet = false;
  }

  function spawnParticles(x, y, color, count, speed) {
    let made = 0;
    for (let i = 0; i < particles.length && made < count; i += 1) {
      const p = particles[i];
      if (p.active) continue;
      const angle = (i / count) * Math.PI * 2 + random.next() * 0.6;
      const v = speed * (0.3 + random.next() * 0.9);
      p.active = true;
      p.x = x;
      p.y = y;
      p.vx = Math.cos(angle) * v;
      p.vy = Math.sin(angle) * v;
      p.radius = 2 + random.next() * 3;
      p.maxLife = 0.4 + random.next() * 0.5;
      p.life = p.maxLife;
      p.color = color;
      made += 1;
    }
  }

  function spawnFloater(x, y, text, color, size) {
    const f = take(floaters);
    if (!f) return;
    f.active = true;
    f.x = x;
    f.y = y;
    f.text = text;
    f.life = 1.1;
    f.color = color;
    f.size = size || 18;
  }

  function spawnPowerup(x, y, kind) {
    const p = take(powerups);
    if (!p) return;
    p.active = true;
    p.x = x;
    p.y = y;
    p.vy = 42;
    p.kind = kind;
    p.life = 12;
  }

  /** Deactivate everything: a fresh game starts from a clean field. */
  function clearAll() {
    for (const list of [bullets, orbs, enemies, shards, particles, floaters, powerups]) {
      for (const item of list) item.active = false;
    }
  }

  return {
    bullets, orbs, enemies, shards, particles, floaters, powerups,
    spawnBullet, spawnOrb, spawnEnemy, spawnShard, spawnParticles, spawnFloater, spawnPowerup,
    clearAll,
  };
}

/** A point inside the field, away from the player's ship, for spawning enemies. */
export function spawnEdge(random, playerX, playerY, margin) {
  const side = random.int(0, 3);
  let x;
  let y;
  if (side === 0) { x = random.range(margin, FIELD.width - margin); y = -30; }
  else if (side === 1) { x = random.range(margin, FIELD.width - margin); y = FIELD.height + 30; }
  else if (side === 2) { x = -30; y = random.range(margin, FIELD.height - margin); }
  else { x = FIELD.width + 30; y = random.range(margin, FIELD.height - margin); }
  const dx = x - playerX;
  const dy = y - playerY;
  if (dx * dx + dy * dy < 260 * 260) {
    x = FIELD.width - x;
    y = FIELD.height - y;
  }
  return { x, y };
}
