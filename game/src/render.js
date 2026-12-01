// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred. Neon vector art throughout — glowing
// shapes, a parallax starfield and nebula, particles and floating score text — so the game
// reads at a glance even shrunk to a contact sheet.
//
// HUD, always on screen during play: score big at the top centre, lives as hearts at the
// top left, wave number at the top right, combo meter under the score, dash cooldown and
// active power-ups at the bottom left, and a boss health bar under the wave when the
// Sentinel is out. The game-over panel names the final score, the best score, and exactly
// what destroyed the ship.

import { FIELD, FONT, LIVES, MAX_LIVES, PALETTE, PLAYER, POWERUP } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

function cachedLabel(prefix) {
  let value = -1;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0, ratio: 1 };
  const scoreLabel = cachedLabel('');
  const waveLabel = cachedLabel('WAVE ');
  const finalLabel = cachedLabel('');
  const bestLabel = cachedLabel('BEST ');

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.ratio = ratio;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function font(size, bold) {
    const key = `${size}:${bold ? 'b' : ''}`;
    if (!fonts.has(key)) fonts.set(key, `${bold ? '700 ' : ''}${size}px ${FONT}`);
    return fonts.get(key);
  }

  function text(value, x, y, size, color, align, bold, baseline) {
    context.font = font(size, bold);
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.textBaseline = baseline || 'alphabetic';
    context.fillText(value, x, y);
  }

  function glowCircle(x, y, radius, color, alpha) {
    const gradient = context.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, color);
    gradient.addColorStop(1, 'rgba(0,0,0,0)');
    context.globalAlpha = alpha;
    context.fillStyle = gradient;
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fill();
    context.globalAlpha = 1;
  }

  function drawBackground(state, time) {
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    glowCircle(260, 170, 340, PALETTE.nebulaA, 0.55);
    glowCircle(1050, 560, 380, PALETTE.nebulaB, 0.5);
    glowCircle(900, 120, 220, 'rgba(120, 60, 160, 0.25)', 0.5);
    for (const star of state.stars) {
      const twinkle = 0.45 + 0.55 * Math.abs(Math.sin(time * 1.4 + star.twinkle));
      context.globalAlpha = twinkle * star.depth;
      context.fillStyle = PALETTE.star;
      context.fillRect(star.x, star.y, star.size, star.size);
    }
    context.globalAlpha = 1;
    context.strokeStyle = PALETTE.grid;
    context.lineWidth = 1;
    for (let x = 0; x <= FIELD.width; x += 80) {
      context.beginPath();
      context.moveTo(x, 0);
      context.lineTo(x, FIELD.height);
      context.stroke();
    }
    for (let y = 0; y <= FIELD.height; y += 80) {
      context.beginPath();
      context.moveTo(0, y);
      context.lineTo(FIELD.width, y);
      context.stroke();
    }
  }

  function drawPlayer(state) {
    const player = state.player;
    if (!player.alive) return;
    // Blink while invulnerable after a hit: the ship ghosts to 50% opacity on every other
    // twelfth of a second, so it never vanishes from the frame entirely.
    const ghosted = player.invulnerable > 0 && Math.floor(player.invulnerable * 12) % 2 === 0;
    const { x, y, angle } = player;
    context.save();
    if (ghosted) context.globalAlpha = 0.5;
    context.translate(x, y);
    context.rotate(angle + Math.PI / 2);
    context.shadowColor = PALETTE.player;
    context.shadowBlur = 18;
    context.fillStyle = PALETTE.player;
    context.beginPath();
    context.moveTo(0, -20);
    context.lineTo(13, 14);
    context.lineTo(5, 9);
    context.lineTo(0, 13);
    context.lineTo(-5, 9);
    context.lineTo(-13, 14);
    context.closePath();
    context.fill();
    context.shadowBlur = 0;
    context.fillStyle = PALETTE.playerCore;
    context.beginPath();
    context.moveTo(0, -12);
    context.lineTo(6, 8);
    context.lineTo(-6, 8);
    context.closePath();
    context.fill();
    context.restore();
    if (player.shield) {
      context.strokeStyle = 'rgba(43, 203, 186, 0.9)';
      context.lineWidth = 2.5;
      context.beginPath();
      context.arc(x, y, PLAYER.radius + 10, 0, Math.PI * 2);
      context.stroke();
    }
    if (player.dashTimer > 0) {
      context.strokeStyle = 'rgba(75, 225, 255, 0.7)';
      context.lineWidth = 2;
      context.beginPath();
      context.arc(x, y, PLAYER.radius + 18, 0, Math.PI * 2);
      context.stroke();
    }
  }

  function drawEnemy(enemy) {
    const { x, y, radius, color, kind } = enemy;
    context.save();
    context.translate(x, y);
    context.shadowColor = color;
    context.shadowBlur = 14;
    context.fillStyle = color;
    context.strokeStyle = color;
    context.lineWidth = 2.5;
    if (kind === 'mote') {
      context.rotate(enemy.t * 0.8);
      context.beginPath();
      for (let i = 0; i < 6; i += 1) {
        const a = (i / 6) * Math.PI * 2;
        const px = Math.cos(a) * radius;
        const py = Math.sin(a) * radius;
        if (i === 0) context.moveTo(px, py);
        else context.lineTo(px, py);
      }
      context.closePath();
      context.fill();
      context.shadowBlur = 0;
      context.fillStyle = 'rgba(0,0,0,0.45)';
      context.beginPath();
      context.arc(0, 0, radius * 0.45, 0, Math.PI * 2);
      context.fill();
    } else if (kind === 'weaver') {
      context.rotate(Math.sin(enemy.t * 3 + enemy.phase) * 0.6);
      context.beginPath();
      context.moveTo(0, -radius - 4);
      context.lineTo(radius, 0);
      context.lineTo(0, radius + 4);
      context.lineTo(-radius, 0);
      context.closePath();
      context.fill();
      context.shadowBlur = 0;
      context.fillStyle = '#fff';
      context.beginPath();
      context.arc(0, 0, 4, 0, Math.PI * 2);
      context.fill();
    } else if (kind === 'splitter') {
      context.rotate(enemy.angle);
      context.beginPath();
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * Math.PI * 2;
        const r = i % 2 === 0 ? radius : radius * 0.55;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        if (i === 0) context.moveTo(px, py);
        else context.lineTo(px, py);
      }
      context.closePath();
      context.fill();
      context.shadowBlur = 0;
      context.fillStyle = '#fff';
      context.beginPath();
      context.arc(0, 0, 5, 0, Math.PI * 2);
      context.fill();
    } else if (kind === 'stinger') {
      context.rotate(enemy.t * 1.4);
      context.beginPath();
      context.moveTo(radius, 0);
      context.lineTo(0, radius * 0.7);
      context.lineTo(-radius, 0);
      context.lineTo(0, -radius * 0.7);
      context.closePath();
      context.fill();
      context.shadowBlur = 0;
      context.fillStyle = '#fff';
      context.beginPath();
      context.arc(0, 0, 5, 0, Math.PI * 2);
      context.fill();
    } else if (kind === 'sentinel') {
      context.rotate(enemy.angle);
      context.beginPath();
      for (let i = 0; i < 10; i += 1) {
        const a = (i / 10) * Math.PI * 2;
        const r = i % 2 === 0 ? radius : radius * 0.62;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        if (i === 0) context.moveTo(px, py);
        else context.lineTo(px, py);
      }
      context.closePath();
      context.fill();
      context.shadowBlur = 0;
      context.fillStyle = '#1a0b12';
      context.beginPath();
      context.arc(0, 0, radius * 0.5, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#fff';
      context.beginPath();
      context.arc(0, 0, 10, 0, Math.PI * 2);
      context.fill();
    }
    context.restore();
    if (enemy.flash > 0) {
      // A brief white blink on a hit: strong enough to read, light enough to keep the
      // sprite's shape and colour visible even under sustained fire.
      context.globalAlpha = Math.min(0.35, enemy.flash * 3);
      context.fillStyle = '#fff';
      context.beginPath();
      context.arc(x, y, radius, 0, Math.PI * 2);
      context.fill();
      context.globalAlpha = 1;
    }
    if (kind === 'sentinel') {
      const width = 120;
      const ratio = Math.max(0, enemy.hp / enemy.maxHp);
      context.fillStyle = 'rgba(255,255,255,0.2)';
      context.fillRect(x - width / 2, y - radius - 18, width, 7);
      context.fillStyle = '#ff3838';
      context.fillRect(x - width / 2, y - radius - 18, width * ratio, 7);
    }
  }

  function drawField(state) {
    for (const shard of state.entities.shards) {
      if (!shard.active) continue;
      const pulse = 0.7 + 0.3 * Math.sin(state.time * 6 + shard.x);
      glowCircle(shard.x, shard.y, 14, '#7dffb2', 0.35 * pulse);
      context.save();
      context.translate(shard.x, shard.y);
      context.rotate(Math.PI / 4);
      context.fillStyle = '#7dffb2';
      context.fillRect(-4.5, -4.5, 9, 9);
      context.restore();
    }
    for (const powerup of state.entities.powerups) {
      if (!powerup.active) continue;
      const color = POWERUP[powerup.kind].color;
      glowCircle(powerup.x, powerup.y, 26, color, 0.5);
      context.fillStyle = '#0a0e22';
      context.beginPath();
      context.arc(powerup.x, powerup.y, powerup.radius, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = color;
      context.lineWidth = 2.5;
      context.stroke();
      text(powerup.kind === 'spread' ? '3x' : powerup.kind === 'rapid' ? '>>' : powerup.kind === 'shield' ? 'S' : '+1',
        powerup.x, powerup.y + 5, 13, color, 'center', true);
    }
    for (const enemy of state.entities.enemies) {
      if (enemy.active) drawEnemy(enemy);
    }
    for (const orb of state.entities.orbs) {
      if (!orb.active) continue;
      glowCircle(orb.x, orb.y, 16, '#2bcbba', 0.6);
      context.fillStyle = '#a5fff3';
      context.beginPath();
      context.arc(orb.x, orb.y, orb.radius, 0, Math.PI * 2);
      context.fill();
    }
    for (const bullet of state.entities.bullets) {
      if (!bullet.active) continue;
      context.strokeStyle = PALETTE.bullet;
      context.lineWidth = 3.5;
      context.lineCap = 'round';
      context.beginPath();
      context.moveTo(bullet.x - bullet.vx * 0.016, bullet.y - bullet.vy * 0.016);
      context.lineTo(bullet.x, bullet.y);
      context.stroke();
    }
    drawPlayer(state);
    for (const p of state.entities.particles) {
      if (!p.active) continue;
      context.globalAlpha = Math.max(0, p.life / p.maxLife);
      context.fillStyle = p.color;
      context.beginPath();
      context.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
    for (const f of state.entities.floaters) {
      if (!f.active) continue;
      context.globalAlpha = Math.min(1, f.life);
      text(f.text, f.x, f.y, f.size, f.color, 'center', true);
    }
    context.globalAlpha = 1;
  }

  function drawHeart(x, y, size, filled) {
    context.fillStyle = filled ? '#fc5c7d' : 'rgba(255,255,255,0.16)';
    context.beginPath();
    context.moveTo(x, y + size * 0.32);
    context.bezierCurveTo(x - size * 0.55, y - size * 0.28, x - size * 0.18, y - size * 0.62, x, y - size * 0.18);
    context.bezierCurveTo(x + size * 0.18, y - size * 0.62, x + size * 0.55, y - size * 0.28, x, y + size * 0.32);
    context.fill();
  }

  function drawHud(state, muted) {
    // Lives, top left.
    text('LIVES', 24, 16, 14, PALETTE.muted, 'left', true, 'top');
    for (let i = 0; i < MAX_LIVES; i += 1) {
      drawHeart(40 + i * 30, 52, 22, i < state.lives);
    }
    // Score, top centre, big.
    text(scoreLabel(state.score), FIELD.width / 2, 14, 40, PALETTE.text, 'center', true, 'top');
    text('SCORE', FIELD.width / 2, 56, 13, PALETTE.muted, 'center', true, 'top');
    if (state.combo > 1) {
      const width = 140;
      const ratio = state.comboTimer / 4;
      context.fillStyle = 'rgba(255,255,255,0.14)';
      context.fillRect(FIELD.width / 2 - width / 2, 78, width, 6);
      context.fillStyle = '#7dffb2';
      context.fillRect(FIELD.width / 2 - width / 2, 78, width * ratio, 6);
      text(`COMBO x${state.combo}`, FIELD.width / 2, 92, 16, '#7dffb2', 'center', true, 'top');
    }
    // Wave, top right.
    text(waveLabel(state.wave), FIELD.width - 24, 16, 26, PALETTE.text, 'right', true, 'top');
    text(state.waveState === 'breather' ? 'NEXT WAVE SOON' : `${state.entities.enemies.filter((e) => e.active).length + state.spawnQueue.length} HOSTILES LEFT`,
      FIELD.width - 24, 50, 13, PALETTE.muted, 'right', true, 'top');
    if (muted) text('MUTED', FIELD.width - 24, 72, 12, PALETTE.muted, 'right', true, 'top');
    // Boss bar, on a dark backing so it stays readable when the boss flies under it.
    if (state.boss && state.boss.active) {
      const width = 420;
      const ratio = Math.max(0, state.boss.hp / state.boss.maxHp);
      context.fillStyle = 'rgba(7, 10, 24, 0.72)';
      context.fillRect(FIELD.width / 2 - width / 2 - 14, 132, width + 28, 46);
      text('THE SENTINEL', FIELD.width / 2, 140, 15, '#ff5d73', 'center', true, 'top');
      context.fillStyle = 'rgba(255,255,255,0.16)';
      context.fillRect(FIELD.width / 2 - width / 2, 160, width, 10);
      context.fillStyle = '#ff3838';
      context.fillRect(FIELD.width / 2 - width / 2, 160, width * ratio, 10);
    }
    // Dash cooldown and active power-ups, bottom left.
    const dashRatio = 1 - Math.max(0, state.player.dashCooldown) / 1.6;
    text('DASH [SHIFT]', 24, FIELD.height - 44, 12, PALETTE.muted, 'left', true);
    context.fillStyle = 'rgba(255,255,255,0.14)';
    context.fillRect(24, FIELD.height - 26, 110, 6);
    context.fillStyle = dashRatio >= 1 ? '#4be1ff' : '#3d5a99';
    context.fillRect(24, FIELD.height - 26, 110 * dashRatio, 6);
    let px = 150;
    if (state.player.spreadTimer > 0) {
      text(`TRIPLE ${Math.ceil(state.player.spreadTimer)}s`, px, FIELD.height - 40, 13, '#f7b731', 'left', true);
      px += 110;
    }
    if (state.player.rapidTimer > 0) {
      text(`RAPID ${Math.ceil(state.player.rapidTimer)}s`, px, FIELD.height - 40, 13, '#45aaf2', 'left', true);
      px += 100;
    }
    if (state.player.shield) text('SHIELD', px, FIELD.height - 40, 13, '#2bcbba', 'left', true);
    // Wave banner.
    if (state.bannerTimer > 0) {
      context.globalAlpha = Math.min(1, state.bannerTimer);
      text(state.banner, FIELD.width / 2, 250, 46, PALETTE.gold, 'center', true);
      context.globalAlpha = 1;
    }
  }

  function drawPanel(title, lines, prompt, accent) {
    const width = 640;
    const height = 150 + lines.length * 34 + 84;
    const x = (FIELD.width - width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(x, y, width, height);
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 74, 44, accent || PALETTE.text, 'center', true);
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + 128 + index * 34, 20, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 36, 21, PALETTE.gold, 'center', true);
  }

  /** Paint one frame: the field, then the HUD or a panel for the screen the game is on. */
  function draw(world, screen, best, muted) {
    const state = world.state;
    state.entities = world.entities;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    // Screen shake, deterministic in the world's clock so a staged frame is identical
    // every run: the same seed always gives the same frame.
    const shakeX = state.shake > 0 ? Math.sin(state.time * 91.7) * state.shake * 0.5 : 0;
    const shakeY = state.shake > 0 ? Math.cos(state.time * 113.3) * state.shake * 0.5 : 0;
    context.setTransform(view.scale, 0, 0, view.scale, view.x + shakeX * view.scale, view.y + shakeY * view.scale);
    drawBackground(state, state.time);
    if (screen !== SCREEN_TITLE) drawField(state);
    if (screen === SCREEN_TITLE) {
      drawPanel('LUMEN DRIFT', [
        'Blast the void creatures. Catch their lumen shards.',
        'Shards raise your combo — grab them close to danger for a GRAZE bonus.',
        'Move with WASD or arrows. Aim with the mouse, hold click or Space to fire.',
        'Shift dashes through danger. Survive the waves — the Sentinel comes every 5th.',
        '',
        best > 0 ? bestLabel(best) : 'No flights logged yet. Make this one count.',
      ], 'Press Space or click to launch', PALETTE.player);
      return;
    }
    drawHud(state, muted);
    if (screen === SCREEN_PAUSED) {
      drawPanel('PAUSED', ['The void waits for no one — except right now.'], 'Press P to resume', PALETTE.text);
    } else if (screen === SCREEN_OVER) {
      const lines = [
        `Final score  ${state.score}`,
        bestLabel(best),
        '',
        `Your ship was ${state.deathCause}.`,
        `Waves survived: ${state.wave}   •   Kills: ${state.kills}   •   Shards: ${state.shardsCollected}`,
      ];
      drawPanel('GAME OVER', lines, 'Press Space, click, or R to fly again', '#ff5d73');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, view };
}
