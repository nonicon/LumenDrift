// The screenshot scenes behind ?shot=start|play|end. Each one plays the real rules forward
// from a fresh world for a fixed number of steps, steered by a simple autopilot, so the frame
// is what a real game looks like and the same seed always gives the same frame.
//
// The autopilot flies toward the nearest shard when it is safe, otherwise keeps its distance
// from the nearest enemy, and always fires at the nearest enemy. The play pilot dashes out of
// trouble; the end pilot never dashes and never retreats, so the void catches it — as a
// hurried player is caught — and the frame shows the game-over panel with the final score.

import { FIELD, STEP } from './config.js';
import { EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 4;
const PLAY_SECONDS = 34;
const END_LIMIT_SECONDS = 900;
const SAMPLE_SECONDS = 1 / 30;

function nearestEnemy(world) {
  let best = null;
  let bestDistance = Infinity;
  for (const enemy of world.entities.enemies) {
    if (!enemy.active) continue;
    const dx = enemy.x - world.state.player.x;
    const dy = enemy.y - world.state.player.y;
    const d = dx * dx + dy * dy;
    if (d < bestDistance) {
      bestDistance = d;
      best = enemy;
    }
  }
  return best;
}

function nearestShard(world) {
  let best = null;
  let bestDistance = Infinity;
  for (const shard of world.entities.shards) {
    if (!shard.active) continue;
    const dx = shard.x - world.state.player.x;
    const dy = shard.y - world.state.player.y;
    const d = dx * dx + dy * dy;
    if (d < bestDistance) {
      bestDistance = d;
      best = shard;
    }
  }
  return best;
}

/** A move for one step: toward `target` unless an enemy is too close, then away from it. */
function steer(world, target, fleeDistance) {
  const player = world.state.player;
  let mx = 0;
  let my = 0;
  const enemy = nearestEnemy(world);
  if (enemy) {
    const dx = player.x - enemy.x;
    const dy = player.y - enemy.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d < fleeDistance) {
      mx = dx / d;
      my = dy / d;
      return { x: mx, y: my };
    }
  }
  if (target) {
    const dx = target.x - player.x;
    const dy = target.y - player.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d > 12) {
      mx = dx / d;
      my = dy / d;
    }
  }
  return { x: mx, y: my };
}

/** Aim at the nearest enemy, else at the nearest shard, else straight up. */
function aimAngle(world) {
  const enemy = nearestEnemy(world);
  if (enemy) return Math.atan2(enemy.y - world.state.player.y, enemy.x - world.state.player.x);
  const shard = nearestShard(world);
  if (shard) return Math.atan2(shard.y - world.state.player.y, shard.x - world.state.player.x);
  return -Math.PI / 2;
}

/**
 * Set `world` to the named scene (start, play or end; any other name is start) and return the
 * screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  const { state } = world;
  world.reset();
  if (name === 'boss') {
    // Play forward until the wave-5 Sentinel is on screen, then fight it for a couple of
    // seconds so the frame shows the boss, its health bar and its orb spread.
    let bossTime = 0;
    for (let i = 0; i < 600 / STEP; i += 1) {
      const shard = nearestShard(world);
      const move = steer(world, shard, 200);
      const enemy = nearestEnemy(world);
      const dash = enemy !== null
        && Math.hypot(enemy.x - state.player.x, enemy.y - state.player.y) < 110;
      const events = world.step(STEP, move, aimAngle(world), true, dash, false);
      if (events & EVENT_OVER) break;
      if (!state.player.alive) break;
      const boss = state.boss;
      if (boss && boss.active && boss.x > 90 && boss.x < 1190 && boss.y > 110 && boss.y < 610) {
        bossTime += STEP;
        if (bossTime > 2) break;
      }
    }
    const over = !state.player.alive;
    return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: state.score };
  }
  if (name !== 'play' && name !== 'end') {
    for (let i = 0; i < START_SECONDS / STEP; i += 1) {
      world.step(STEP, { x: 0, y: 0 }, -Math.PI / 2, false, false, true);
    }
    return { screen: SCREEN_TITLE, best: 0 };
  }
  const reckless = name === 'end';
  const limit = reckless ? END_LIMIT_SECONDS : PLAY_SECONDS;
  const fleeDistance = reckless ? 0 : 150;
  // The play scene is staged in two phases so the frame is busy: first the autopilot flies
  // without firing while wave 3's hostiles pile in, then it opens fire for a short burst, so
  // the captured frame has enemies, bullets, shards and floating score text at once.
  let fireSteps = 0;
  let wave3Steps = 0;
  let firing = reckless;
  let lastWave = 0;
  for (let i = 0; i < limit / STEP; i += 1) {
    const shard = nearestShard(world);
    // Keep the ship off the field's edges while staging: a ship hugging the top edge is
    // half-clipped out of the frame, so near an edge the pilot heads for the centre instead.
    const player = state.player;
    const nearEdge = player.x < 90 || player.x > FIELD.width - 90 || player.y < 90 || player.y > FIELD.height - 90;
    const target = !reckless && nearEdge ? { x: FIELD.width / 2, y: FIELD.height / 2 } : (reckless ? null : shard);
    const move = steer(world, target, fleeDistance);
    const enemy = nearestEnemy(world);
    const dash = !reckless && enemy !== null
      && Math.hypot(enemy.x - state.player.x, enemy.y - state.player.y) < 90;
    const events = world.step(STEP, move, aimAngle(world), firing, dash, false);
    if (events & EVENT_OVER) break;
    if (!state.player.alive) break;
    if (!reckless) {
      if (state.wave === 3 && lastWave !== 3) {
        // Wave 3 begins: hold fire so its hostiles pile in.
        firing = false;
        wave3Steps = 0;
        fireSteps = 0;
      }
      lastWave = state.wave;
      if (state.wave === 3) {
        wave3Steps += 1;
        const onScreen = world.entities.enemies.filter((e) => e.active
          && e.x > 40 && e.x < FIELD.width - 40 && e.y > 40 && e.y < FIELD.height - 40).length;
        if (!firing && (onScreen >= 8 || wave3Steps > 10 / STEP)) firing = true;
        if (firing) {
          fireSteps += 1;
          if (fireSteps > 1.2 / STEP) break;
        }
      } else {
        firing = true;
      }
    }
  }
  // The play scene must be mid-fight, not a lull: keep playing (up to 25 more seconds) until
  // at least 7 hostiles are on screen, so the frame shows the game at its busiest.
  if (!reckless && state.player.alive) {
    for (let i = 0; i < 25 / STEP; i += 1) {
      const onScreen = world.entities.enemies.filter((e) => e.active
        && e.x > 40 && e.x < FIELD.width - 40 && e.y > 40 && e.y < FIELD.height - 40).length;
      if (onScreen >= 7) break;
      const shard = nearestShard(world);
      const move = steer(world, shard, fleeDistance);
      const enemy = nearestEnemy(world);
      const dash = enemy !== null
        && Math.hypot(enemy.x - state.player.x, enemy.y - state.player.y) < 90;
      const events = world.step(STEP, move, aimAngle(world), true, dash, false);
      if (events & EVENT_OVER) break;
      if (!state.player.alive) break;
    }
  }
  // The play scene must still be alive and mid-fight; the end scene must be over.
  const over = !state.player.alive;
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: state.score };
}
