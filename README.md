# Sirocco Survey — Charting the Glass Dunes

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/zik31795-bot/sirocco-survey/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/zik31795-bot/sirocco-survey/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

You are the survey pilot of a brass-and-canvas biplane charting a desert of
glass dunes, oasis pools, mesas and ruins. Three sorties — calm dawn, a
crosswind canyon, and a dusk meridian flown by ring-light — each ask the
same discipline: take off from the salt-flat runway, thread every glowing
survey ring in order, mind your fuel and the fading daylight, then land
home gently and roll to a stop.

![Cover](screenshots/1-cover.jpg)

## How to play

1. Pick a sortie on the title screen (click a card, or keys 1–3) and press
   **TAKE OFF** (or Enter).
2. Throttle up with **Shift**, rotate with **↑** at about 55 kt.
3. Fly through the numbered gold ring — the HUD objective, diamond marker,
   edge arrow and survey chart all point at it. Dead-centre passes and
   quick combos pay extra; each ring adds daylight.
4. Watch the stall: below ~51 kt with the nose up, lift quits. Nose down,
   throttle up. Gusts push you off course — correct for the wind.
5. After the last ring, land on the runway: aligned with the strip, gentle
   sink, under ~113 kt, wings level. Four white PAPI lamps mean too high,
   four red too low. Roll to a stop for the settlement.

Crash into the dunes, slam the strip, run dry, or let daylight run out and
the sortie is lost.

## Controls

| Input | Action |
| --- | --- |
| ↑ / W, ↓ / S | Pitch up / down |
| ← → / A D | Bank and turn (rudder steer on the ground) |
| Shift / Ctrl (or C) | Throttle up / down |
| Mouse drag | Steer (pitch + roll) |
| Mouse wheel | Throttle |
| Drag brass lever | Throttle |
| Space | Air-brake |
| P / H / M / R | Pause / help / mute / restart |
| Enter | Start / confirm · 1–3 pick sortie |

## Running it

Static files, no build step, no network: serve `game/` with any static
server (or open `game/index.html` in desktop Chrome) and play.

```
python3 -m http.server --directory game 8080
```

## Layout

```
main.ts                  hand-in program (writes dossier.json)
vendor/makefun-game.ts   make.fun dossier library, unchanged from the kit
game/index.html          page shell
game/style.css           letterboxing
game/src/world.js        sorties, ring courses, terrain, runway
game/src/flight.js       physics, stall, wind, scoring, landing judgement
game/src/render.js       pseudo-3D chase view, procedural desert + plane
game/src/hud.js          HUD, lit instruments, title/help/settlement
game/src/input.js        keyboard + mouse
game/src/audio.js        WebAudio-synthesized engine and effects
game/src/shots.js        deterministic ?shot= staging for screenshots
game/src/main.js         state machine and main loop
screenshots/             cover, title, victory, defeat (real renders)
```

All art and sound are procedural: Canvas 2D drawing and WebAudio synthesis,
no image, font or audio files, and no external requests. MIT licensed.
