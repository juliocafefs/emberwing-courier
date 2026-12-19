# Emberwing Courier

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/juliocafefs/emberwing-courier/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/juliocafefs/emberwing-courier/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

A valley flight game for the browser. You fly the Emberwing, a lantern-lit
mail plane, over a river valley of pine slopes, villages and snow-capped
ridges: thread the glowing target rings in order, mind throttle, stall,
crosswind, fuel and hull, drop the medicine crate where the mission asks,
then bring her home and land on runway 36.

## Sorties

1. **Dawn Mail Run** — five dawn rings over the river.
2. **Canyon Cargo** — low gates and a cargo drop on the amber cross.
3. **Night Lanterns** — six dusk rings in a crosswind on tight fuel.

## Controls

- Arrow keys: pitch and roll (stick style) · A/D rudder · mouse drag steers
- W/S throttle · Space brake · F flaps · G gear · X drop cargo
- C chase/cockpit camera · M mute · P pause · R restart · 1–3 choose sortie

The HUD carries a compass tape, airspeed and altitude tapes, vertical speed,
an artificial horizon, throttle/fuel/hull gauges, a valley minimap and an
objective marker with range. Stall, sink-rate, terrain, fuel and gear
warnings call out trouble before it becomes wreckage, and every sortie ends
with a landing debrief and score.

## Play

Static files, no build step and no network: serve `game/` with any static
server, or run `node serve.ts` and open http://localhost:8080.

## Layout

- `game/src/config.js` — missions, palette, skies
- `game/src/world.js` — deterministic valley terrain, river, rings
- `game/src/flight.js` — flight model, stall, fuel, damage, landings
- `game/src/render.js` — projected terrain, runway, rings, aircraft
- `game/src/hud.js` — instruments, minimap, objective marker, warnings
- `game/src/input.js` / `game/src/audio.js` — controls and procedural sound
- `game/src/main.js` — sorties, scoring, screens

MIT licensed.
