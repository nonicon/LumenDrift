[![Lumen Drift](https://make.fun/badge/best-arcade-game-20261201-2000.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000)
[![Rank](https://make.fun/badge/best-arcade-game-20261201-2000/nonicon/LumenDrift/rank.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000)
[![Reward](https://make.fun/badge/best-arcade-game-20261201-2000/nonicon/LumenDrift/reward.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000)

# Lumen Drift

A neon arena shooter for the make.fun best arcade game bounty. Fly your ship through
the void, blast the creatures that live there, and catch the lumen shards they drop —
each shard raises your combo multiplier, and a shard grabbed close to danger pays a
GRAZE bonus. Survive the escalating waves. The Sentinel comes every 5th wave.

## How to play

- **Move** — WASD or arrow keys.
- **Aim** — mouse. **Fire** — hold click or Space (fires toward the nearest enemy when
  the mouse is off the field).
- **Dash** — Shift: a short burst through danger, with a moment of invulnerability.
- **Pause** — P or Esc. **Mute** — M. **Restart instantly** — R, any time.
- **Goal** — clear each wave, keep the combo alive, and do not get hit: three lives,
  and the game over screen tells you exactly what destroyed your ship.

## The creatures

| Creature | Behaviour |
| --- | --- |
| Mote | Drifts straight at you. One hit to kill. |
| Weaver | Sines toward you in a weaving path. |
| Splitter | Slow and armoured — bursts into three Motes when destroyed. |
| Stinger | Keeps its distance and fires slow orbs at you. |
| Sentinel | Boss, every 5th wave. Huge, armoured, fires five-orb fans. |

## Scoring

- Kills pay their points times the current combo multiplier (up to x8).
- Shards are worth 25 points each, doubled to 50 on a graze.
- Clearing a wave pays a bonus of 250 + 100 per wave, plus 1,000 for a Sentinel kill.
- Power-ups fall from wrecks: Triple Shot, Rapid Fire, Shield, and a rare extra life.

## Sound

All sound is synthesised live with WebAudio — laser zaps, explosions, pickup chimes,
and a looping bass line. No audio files, no network requests. Sound starts after your
first click or key press (browsers require a gesture); M mutes.

## Running it

No build step, no dependencies. Serve `game/` with any static server and open
`game/index.html` in desktop Chrome:

```sh
node serve.ts
# open http://localhost:8080
```

The entry program `main.ts` copies `game/` and `screenshots/` to `/output` (or
`$MAKEFUN_OUTPUT_DIR` outside the grader) and writes `/output/dossier.json`:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Layout

- `game/index.html` — the page; loads the game from `game/src/`.
- `game/src/config.js` — every tuning number and colour.
- `game/src/random.js` — seeded random source, so a fixed seed replays the same game.
- `game/src/input.js` — keyboard and mouse.
- `game/src/audio.js` — synthesised sound effects and music.
- `game/src/entities.js` — pooled entities: bullets, orbs, enemies, shards, particles.
- `game/src/world.js` — the simulation: waves, spawning, collisions, scoring.
- `game/src/render.js` — all drawing: neon field, HUD, title, pause and game-over screens.
- `game/src/shots.js` — the screenshot scenes behind `?shot=start|play|boss|end&seed=N`.
- `game/src/main.js` — boot and the fixed-step game loop.
- `main.ts` — the entry program that hands the game in.
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.
- `screenshots/` — four real renders of the game: title, wave 3, the Sentinel boss
  fight, and game over.

## License

MIT — see `LICENSE`.
