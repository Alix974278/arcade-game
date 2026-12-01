[![make.fun · best-arcade-game-20261201-2000](https://make.fun/badge/best-arcade-game-20261201-2000.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![rank](https://make.fun/badge/best-arcade-game-20261201-2000/Alix974278/arcade-game/rank.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![reward](https://make.fun/badge/best-arcade-game-20261201-2000/Alix974278/arcade-game/reward.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)

# Starfall Defender

A fast arcade space shooter about one ship, an endless starfall of hostiles,
and the combo you refuse to drop.

Hostile ships rain down in waves — straight-diving **Darts**, sine-weaving
**Weavers**, and **Divers** that lock onto your position and plunge at you.
Every kill feeds your combo: chain 8 hits and the score multiplier climbs,
up to x5 — but one hit on your hull resets it to zero. **Shield cells** and
rare **spare ships** drift down from destroyed enemies; grab them before they
fall past. Each wave is faster and thicker than the last, and when your last
ship goes down the game tells you exactly what killed you.

## How to play

Open `game/index.html` in a desktop browser (double-click it, or serve the
folder with any static server). There is no build step and the game makes
zero network requests: all art is drawn on a canvas at runtime and all sound
is synthesized with Web Audio.

| Input | Action |
| --- | --- |
| Mouse | Steer — the ship follows in the same frame |
| Arrow keys / WASD | Steer |
| Auto-fire | Always on (hold Space too) |
| `P` | Pause |
| `R` | Instant restart, from anywhere |
| `M` | Mute |

## What's inside

- `game/index.html` — page, HUD (score at the top, ships in the top-left
  corner, wave number top-right), start, pause and game-over screens.
- `game/src/game.js` — the rules: three enemy flight patterns, wave
  composition that escalates with depth, combo multiplier, shield and
  extra-life drops, particle explosions, collisions, and the cause of death.
- `game/src/render.js` — all canvas drawing: starfield and nebula backdrop,
  the defender ship, three distinct enemy sprites, bullets, drops and
  explosion flashes. No image assets.
- `game/src/audio.js` — synthesized Web Audio effects (laser, explosions,
  pickups, combo chime, wave fanfare, game over). No audio files.
- `game/src/main.js` — bootstrap, input, game loop, HUD sync, overlays, and
  the deterministic `?shot=start|play|action|end` demo states used for the
  screenshots.

Everything — name, art, sounds, code — is original and was written for this
bounty. MIT licensed.
