// The simulation: one world, stepped in fixed 1/60 s slices. It owns the player, the wave
// schedule, spawning, movement, collisions and scoring, and reports what happened through
// events so main.js can play sounds and announce them. Nothing here touches the DOM or the
// canvas; render.js paints this state.
//
// The game in one sentence: fly, shoot the void creatures, catch the lumen shards they drop
// to raise your combo multiplier, and survive the escalating waves. Risk pays: shards are
// worth more the closer you grab them to danger, and a graze — a shard collected while an
// enemy is near — is worth double.

import {
  COMBO, ENEMY, FIELD, LIVES, MAX_LIVES, PLAYER, POWERUP, STEP, WAVE,
} from './config.js';
import { createEntities, KIND_MOTE, KIND_SENTINEL, KIND_SPLITTER, KIND_STINGER, KIND_WEAVER, spawnEdge } from './entities.js';

export const EVENT_HIT = 1;
export const EVENT_OVER = 2;
export const EVENT_WAVE = 4;
export const EVENT_BOSS = 8;

const WAVE_COST = { mote: 1, weaver: 2, splitter: 3, stinger: 3 };
const DEATH_WORDS = {
  mote: 'rammed by a Mote',
  weaver: 'caught by a Weaver',
  splitter: 'crushed by a Splitter',
  stinger: 'struck by a Stinger orb',
  sentinel: 'shattered by the Sentinel',
};

function dist2(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

export function createWorld(random, audio) {
  const entities = createEntities(random);
  const player = {
    x: FIELD.width / 2, y: FIELD.height / 2, vx: 0, vy: 0, angle: -Math.PI / 2,
    fireTimer: 0, invulnerable: 0, dashTimer: 0, dashCooldown: 0, dashX: 0, dashY: 0,
    spreadTimer: 0, rapidTimer: 0, shield: false, alive: true,
  };
  const state = {
    player,
    score: 0,
    lives: LIVES,
    wave: 0,
    combo: 1,
    comboTimer: 0,
    shardsCollected: 0,
    kills: 0,
    waveState: 'breather',
    waveTimer: WAVE.breather,
    spawnQueue: [],
    spawnTimer: 0,
    shake: 0,
    banner: '',
    bannerTimer: 0,
    deathCause: '',
    boss: null,
    time: 0,
  };
  const stars = [];
  for (let i = 0; i < 110; i += 1) {
    stars.push({
      x: random.range(0, FIELD.width), y: random.range(0, FIELD.height),
      depth: random.range(0.2, 1), size: random.range(0.6, 2.2), twinkle: random.range(0, Math.PI * 2),
    });
  }
  state.stars = stars;

  function reset() {
    entities.clearAll();
    player.x = FIELD.width / 2;
    player.y = FIELD.height / 2;
    player.vx = 0;
    player.vy = 0;
    player.angle = -Math.PI / 2;
    player.fireTimer = 0;
    player.invulnerable = 0;
    player.dashTimer = 0;
    player.dashCooldown = 0;
    player.spreadTimer = 0;
    player.rapidTimer = 0;
    player.shield = false;
    player.alive = true;
    state.score = 0;
    state.lives = LIVES;
    state.wave = 0;
    state.combo = 1;
    state.comboTimer = 0;
    state.shardsCollected = 0;
    state.kills = 0;
    state.waveState = 'breather';
    state.waveTimer = WAVE.breather;
    state.spawnQueue = [];
    state.spawnTimer = 0;
    state.shake = 0;
    state.banner = 'WAVE 1';
    state.bannerTimer = 2.2;
    state.deathCause = '';
    state.boss = null;
    state.time = 0;
  }

  /** Build the next wave's spawn list from its budget, then start it. */
  function startWave() {
    state.wave += 1;
    const wave = state.wave;
    const bossWave = wave % WAVE.bossEvery === 0;
    let budget = WAVE.baseBudget + wave * WAVE.budgetPerWave;
    const queue = [];
    if (bossWave) {
      queue.push(KIND_SENTINEL);
      budget = Math.floor(budget * 0.4);
    }
    const table = ['mote', 'mote', 'mote', 'weaver', 'weaver', 'splitter', 'stinger'];
    if (wave < 2) table.length = 3;
    else if (wave < 3) table.length = 5;
    while (budget > 0) {
      const kind = random.pick(table);
      queue.push(kind);
      budget -= WAVE_COST[kind];
    }
    // Shuffle so the wave never arrives in one clump of the same kind.
    for (let i = queue.length - 1; i > 0; i -= 1) {
      const j = random.int(0, i);
      const tmp = queue[i];
      queue[i] = queue[j];
      queue[j] = tmp;
    }
    state.spawnQueue = queue;
    state.waveState = 'spawning';
    state.spawnTimer = 0.4;
    state.banner = bossWave ? `WAVE ${wave} — THE SENTINEL` : `WAVE ${wave}`;
    state.bannerTimer = 2.4;
    if (bossWave) audio.bossAlarm();
    else audio.waveHorn();
  }

  function spawnOne(kind) {
    const at = spawnEdge(random, player.x, player.y, 40);
    const def = ENEMY[kind];
    const enemy = entities.spawnEnemy(kind, at.x, at.y, def);
    if (!enemy) return;
    if (kind === KIND_SENTINEL) {
      enemy.hp = def.hp + state.wave * 8;
      enemy.maxHp = enemy.hp;
      state.boss = enemy;
    }
  }

  function award(points, x, y, label) {
    const gained = points * state.combo;
    state.score += gained;
    entities.spawnFloater(x, y, `+${gained}`, '#ffe66d', 18);
    if (label) entities.spawnFloater(x, y - 22, label, '#9aa7c7', 14);
  }

  function dropShards(x, y, count) {
    for (let i = 0; i < count; i += 1) {
      const angle = random.range(0, Math.PI * 2);
      const speed = random.range(40, 160);
      entities.spawnShard(x, y, Math.cos(angle) * speed, Math.sin(angle) * speed);
    }
  }

  function killEnemy(enemy, silent) {
    enemy.active = false;
    state.kills += 1;
    entities.spawnParticles(enemy.x, enemy.y, enemy.color, enemy.kind === KIND_SENTINEL ? 60 : 16, 260);
    dropShards(enemy.x, enemy.y, enemy.shards);
    award(enemy.points, enemy.x, enemy.y);
    if (enemy.kind === KIND_SPLITTER) {
      for (let i = 0; i < 3; i += 1) {
        const mote = entities.spawnEnemy(KIND_MOTE, enemy.x + random.range(-24, 24), enemy.y + random.range(-24, 24), ENEMY.mote);
        if (mote) mote.speed = ENEMY.mote.speed * 1.4;
      }
    }
    if (enemy.kind === KIND_SENTINEL) {
      state.boss = null;
      state.score += 1000;
      entities.spawnFloater(enemy.x, enemy.y - 40, 'SENTINEL DOWN  +1000', '#ffd166', 22);
      state.shake = 14;
    }
    if (!silent) audio.explode();
    // A rare power-up falls from the wreckage.
    if (random.next() < 0.09) {
      const roll = random.next();
      const kind = roll < 0.35 ? 'spread' : roll < 0.65 ? 'rapid' : roll < 0.9 ? 'shield' : 'life';
      entities.spawnPowerup(enemy.x, enemy.y, kind);
    }
  }

  function hurtPlayer(causeKind, x, y) {
    if (player.invulnerable > 0 || player.dashTimer > 0 || !player.alive) return false;
    if (player.shield) {
      player.shield = false;
      player.invulnerable = 1.2;
      entities.spawnParticles(x, y, '#2bcbba', 24, 300);
      entities.spawnFloater(player.x, player.y - 30, 'SHIELD DOWN', '#2bcbba', 18);
      audio.hit();
      return true;
    }
    state.lives -= 1;
    state.combo = 1;
    state.comboTimer = 0;
    state.shake = 10;
    player.invulnerable = PLAYER.invulnerable;
    entities.spawnParticles(player.x, player.y, '#ff5d73', 36, 340);
    audio.hurt();
    if (state.lives <= 0) {
      player.alive = false;
      state.deathCause = DEATH_WORDS[causeKind] || 'lost in the void';
      entities.spawnParticles(player.x, player.y, '#4be1ff', 60, 420);
      audio.gameOver();
      return true;
    }
    return true;
  }

  function updatePlayer(step, move, aimAngle, firing, dash) {
    if (!player.alive) return;
    if (dash && player.dashCooldown <= 0 && player.dashTimer <= 0 && (move.x !== 0 || move.y !== 0)) {
      player.dashTimer = PLAYER.dashTime;
      player.dashCooldown = PLAYER.dashCooldown;
      player.dashX = move.x;
      player.dashY = move.y;
      player.invulnerable = Math.max(player.invulnerable, PLAYER.dashInvulnerable);
    }
    if (player.dashTimer > 0) {
      player.dashTimer -= step;
      player.vx = player.dashX * PLAYER.dashSpeed;
      player.vy = player.dashY * PLAYER.dashSpeed;
      entities.spawnParticles(player.x, player.y, '#4be1ff', 1, 20);
    } else {
      player.vx += move.x * PLAYER.accel * step;
      player.vy += move.y * PLAYER.accel * step;
      const drag = Math.exp(-PLAYER.friction * step);
      player.vx *= drag;
      player.vy *= drag;
      const speed = Math.hypot(player.vx, player.vy);
      if (speed > PLAYER.speed) {
        player.vx = (player.vx / speed) * PLAYER.speed;
        player.vy = (player.vy / speed) * PLAYER.speed;
      }
    }
    player.x = Math.max(PLAYER.radius, Math.min(FIELD.width - PLAYER.radius, player.x + player.vx * step));
    player.y = Math.max(PLAYER.radius, Math.min(FIELD.height - PLAYER.radius, player.y + player.vy * step));
    player.angle = aimAngle;
    if (player.invulnerable > 0) player.invulnerable -= step;
    if (player.dashCooldown > 0) player.dashCooldown -= step;
    if (player.spreadTimer > 0) player.spreadTimer -= step;
    if (player.rapidTimer > 0) player.rapidTimer -= step;

    player.fireTimer -= step;
    if (firing && player.fireTimer <= 0) {
      const interval = player.rapidTimer > 0 ? PLAYER.fireInterval * 0.55 : PLAYER.fireInterval;
      player.fireTimer = interval;
      const spread = player.spreadTimer > 0 ? [-0.16, 0, 0.16] : [0];
      for (const offset of spread) {
        const nx = player.x + Math.cos(player.angle) * (PLAYER.radius + 6);
        const ny = player.y + Math.sin(player.angle) * (PLAYER.radius + 6);
        entities.spawnBullet(nx, ny, player.angle + offset, PLAYER.bulletSpeed);
      }
      audio.shoot();
    }
  }

  function updateEnemies(step) {
    for (const enemy of entities.enemies) {
      if (!enemy.active) continue;
      enemy.t += step;
      if (enemy.flash > 0) enemy.flash -= step;
      const dx = player.x - enemy.x;
      const dy = player.y - enemy.y;
      const distance = Math.hypot(dx, dy) || 1;
      if (enemy.kind === KIND_MOTE) {
        enemy.vx = (dx / distance) * enemy.speed;
        enemy.vy = (dy / distance) * enemy.speed;
      } else if (enemy.kind === KIND_WEAVER) {
        const along = (dx / distance) * enemy.speed;
        const perp = Math.sin(enemy.t * 4 + enemy.phase) * enemy.speed * 0.9;
        enemy.vx = along + (-dy / distance) * perp;
        enemy.vy = (dy / distance) * enemy.speed + (dx / distance) * perp;
      } else if (enemy.kind === KIND_SPLITTER) {
        enemy.vx = (dx / distance) * enemy.speed;
        enemy.vy = (dy / distance) * enemy.speed;
        enemy.angle += step * 1.5;
      } else if (enemy.kind === KIND_STINGER) {
        const want = 260;
        const toward = distance > want ? 1 : -0.6;
        enemy.vx = (dx / distance) * enemy.speed * toward;
        enemy.vy = (dy / distance) * enemy.speed * toward;
        enemy.shootTimer -= step;
        if (enemy.shootTimer <= 0 && distance < 520 && player.alive) {
          enemy.shootTimer = random.range(1.8, 2.6);
          entities.spawnOrb(enemy.x, enemy.y, Math.atan2(dy, dx), 190);
          audio.hit();
        }
      } else if (enemy.kind === KIND_SENTINEL) {
        enemy.vx = (dx / distance) * enemy.speed;
        enemy.vy = (dy / distance) * enemy.speed;
        enemy.angle += step * 0.6;
        enemy.shootTimer -= step;
        if (enemy.shootTimer <= 0 && player.alive) {
          enemy.shootTimer = 1.5;
          const base = Math.atan2(dy, dx);
          for (let i = -2; i <= 2; i += 1) {
            entities.spawnOrb(enemy.x, enemy.y, base + i * 0.22, 210);
          }
          audio.bossAlarm();
        }
      }
      enemy.x += enemy.vx * step;
      enemy.y += enemy.vy * step;
      enemy.x = Math.max(-60, Math.min(FIELD.width + 60, enemy.x));
      enemy.y = Math.max(-60, Math.min(FIELD.height + 60, enemy.y));
    }
  }

  function updateProjectiles(step) {
    for (const bullet of entities.bullets) {
      if (!bullet.active) continue;
      bullet.x += bullet.vx * step;
      bullet.y += bullet.vy * step;
      if (bullet.x < -20 || bullet.x > FIELD.width + 20 || bullet.y < -20 || bullet.y > FIELD.height + 20) bullet.active = false;
    }
    for (const orb of entities.orbs) {
      if (!orb.active) continue;
      orb.x += orb.vx * step;
      orb.y += orb.vy * step;
      orb.life -= step;
      if (orb.life <= 0 || orb.x < -20 || orb.x > FIELD.width + 20 || orb.y < -20 || orb.y > FIELD.height + 20) orb.active = false;
    }
  }

  function updateShards(step) {
    for (const shard of entities.shards) {
      if (!shard.active) continue;
      shard.life -= step;
      if (shard.life <= 0) {
        shard.active = false;
        continue;
      }
      const d2 = dist2(shard.x, shard.y, player.x, player.y);
      if (player.alive && d2 < 130 * 130) shard.magnet = true;
      if (shard.magnet && player.alive) {
        const d = Math.sqrt(d2) || 1;
        const pull = 620;
        shard.vx += ((player.x - shard.x) / d) * pull * step * 4;
        shard.vy += ((player.y - shard.y) / d) * pull * step * 4;
      } else {
        shard.vx *= Math.exp(-1.5 * step);
        shard.vy *= Math.exp(-1.5 * step);
      }
      shard.x += shard.vx * step;
      shard.y += shard.vy * step;
      if (player.alive && d2 < (PLAYER.radius + shard.radius + 4) * (PLAYER.radius + shard.radius + 4)) {
        shard.active = false;
        state.shardsCollected += 1;
        state.comboTimer = COMBO.window;
        if (state.combo < COMBO.max) state.combo += 1;
        // Graze: a shard grabbed while an enemy is close is worth double.
        let graze = false;
        for (const enemy of entities.enemies) {
          if (enemy.active && dist2(enemy.x, enemy.y, player.x, player.y) < 120 * 120) {
            graze = true;
            break;
          }
        }
        const value = COMBO.shardPoints * (graze ? 2 : 1);
        state.score += value;
        entities.spawnFloater(shard.x, shard.y - 12, graze ? `GRAZE +${value}` : `+${value}`, '#7dffb2', graze ? 20 : 15);
        audio.shard();
      }
    }
    if (state.comboTimer > 0) {
      state.comboTimer -= step;
      if (state.comboTimer <= 0) state.combo = 1;
    }
  }

  function updatePowerups(step) {
    for (const p of entities.powerups) {
      if (!p.active) continue;
      p.y += p.vy * step;
      p.life -= step;
      if (p.life <= 0 || p.y > FIELD.height + 20) {
        p.active = false;
        continue;
      }
      if (player.alive && dist2(p.x, p.y, player.x, player.y) < (PLAYER.radius + p.radius + 6) * (PLAYER.radius + p.radius + 6)) {
        p.active = false;
        if (p.kind === 'spread') {
          player.spreadTimer = POWERUP.spread.seconds;
          entities.spawnFloater(player.x, player.y - 30, 'TRIPLE SHOT!', '#f7b731', 20);
        } else if (p.kind === 'rapid') {
          player.rapidTimer = POWERUP.rapid.seconds;
          entities.spawnFloater(player.x, player.y - 30, 'RAPID FIRE!', '#45aaf2', 20);
        } else if (p.kind === 'shield') {
          player.shield = true;
          entities.spawnFloater(player.x, player.y - 30, 'SHIELD UP', '#2bcbba', 20);
        } else if (p.kind === 'life') {
          if (state.lives < MAX_LIVES) {
            state.lives += 1;
            entities.spawnFloater(player.x, player.y - 30, '+1 LIFE', '#fc5c7d', 20);
          } else {
            state.score += 1000;
            entities.spawnFloater(player.x, player.y - 30, '+1000', '#fc5c7d', 20);
          }
        }
        audio.powerup();
      }
    }
  }

  function updateParticles(step) {
    for (const p of entities.particles) {
      if (!p.active) continue;
      p.life -= step;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.x += p.vx * step;
      p.y += p.vy * step;
      p.vx *= Math.exp(-2 * step);
      p.vy *= Math.exp(-2 * step);
    }
    for (const f of entities.floaters) {
      if (!f.active) continue;
      f.life -= step;
      f.y -= 34 * step;
      if (f.life <= 0) f.active = false;
    }
  }

  function collide() {
    let events = 0;
    // Bullets against enemies.
    for (const bullet of entities.bullets) {
      if (!bullet.active) continue;
      for (const enemy of entities.enemies) {
        if (!enemy.active) continue;
        const r = enemy.radius + bullet.radius;
        if (dist2(bullet.x, bullet.y, enemy.x, enemy.y) < r * r) {
          bullet.active = false;
          enemy.hp -= bullet.damage;
          enemy.flash = 0.12;
          entities.spawnParticles(bullet.x, bullet.y, enemy.color, 3, 140);
          if (enemy.hp <= 0) killEnemy(enemy);
          else audio.hit();
          break;
        }
      }
    }
    if (!player.alive) return events;
    // Enemies ramming the player.
    for (const enemy of entities.enemies) {
      if (!enemy.active) continue;
      const r = enemy.radius + PLAYER.radius - 2;
      if (dist2(enemy.x, enemy.y, player.x, player.y) < r * r) {
        const died = hurtPlayer(enemy.kind, enemy.x, enemy.y);
        if (enemy.kind !== KIND_SENTINEL) {
          enemy.hp -= 1;
          if (enemy.hp <= 0) killEnemy(enemy, true);
        }
        if (died && !player.alive) events |= EVENT_OVER;
        else if (died) events |= EVENT_HIT;
        break;
      }
    }
    if (!player.alive) return events;
    // Enemy orbs against the player.
    for (const orb of entities.orbs) {
      if (!orb.active) continue;
      const r = orb.radius + PLAYER.radius - 4;
      if (dist2(orb.x, orb.y, player.x, player.y) < r * r) {
        orb.active = false;
        const died = hurtPlayer(KIND_STINGER, orb.x, orb.y);
        if (died && !player.alive) events |= EVENT_OVER;
        else if (died) events |= EVENT_HIT;
        break;
      }
    }
    return events;
  }

  /** Advance the world one fixed step. Returns event flags (EVENT_HIT, EVENT_OVER, ...). */
  function step(stepSeconds, move, aimAngle, firing, dash, attract) {
    state.time += stepSeconds;
    if (state.shake > 0) state.shake = Math.max(0, state.shake - stepSeconds * 26);
    if (state.bannerTimer > 0) state.bannerTimer -= stepSeconds;
    let events = 0;

    if (state.waveState === 'breather') {
      state.waveTimer -= stepSeconds;
      if (state.waveTimer <= 0) startWave();
    } else if (state.waveState === 'spawning') {
      state.spawnTimer -= stepSeconds;
      const interval = Math.max(WAVE.spawnIntervalMin, WAVE.spawnInterval - state.wave * 0.04);
      if (state.spawnTimer <= 0 && state.spawnQueue.length > 0) {
        state.spawnTimer = interval;
        spawnOne(state.spawnQueue.shift());
      }
      if (state.spawnQueue.length === 0 && !entities.enemies.some((e) => e.active)) {
        state.waveState = 'breather';
        state.waveTimer = WAVE.breather;
        const bonus = 250 + state.wave * 100;
        state.score += bonus;
        entities.spawnFloater(FIELD.width / 2, FIELD.height / 2 - 60, `WAVE ${state.wave} CLEAR  +${bonus}`, '#ffd166', 24);
        events |= EVENT_WAVE;
      }
    }

    updatePlayer(stepSeconds, move, aimAngle, firing, dash);
    updateEnemies(stepSeconds);
    updateProjectiles(stepSeconds);
    updateShards(stepSeconds);
    updatePowerups(stepSeconds);
    updateParticles(stepSeconds);
    events |= collide();
    if (attract) {
      // Title-screen drift: the field lives behind the title panel.
      player.x = FIELD.width / 2 + Math.sin(state.time * 0.5) * 120;
      player.y = FIELD.height / 2 + Math.cos(state.time * 0.35) * 60;
    }
    return events;
  }

  reset();
  return { state, entities, reset, step };
}
