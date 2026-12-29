[![make.fun bounty](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/hxzzlg/curling-clash/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/hxzzlg/curling-clash/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)

Built for the [make.fun bounty](https://make.fun/bounty/best-curling-game-20261228-2125).

# Frostline Curling

A complete, original top-down curling game that runs offline in a desktop
browser from its own static files. You (red) face **Aurora AI** (blue) over
four ends, four stones per team per end, under a northern-lights arena.

## Play

Serve the `game/` folder with any static file server and open it in a
desktop browser:

```sh
python3 -m http.server --directory game 8080
# then open http://localhost:8080
```

No network requests, no downloads, no build step. All art is drawn with
canvas 2D and all sound is synthesized with WebAudio.

## How a match works

- The **hammer** team throws the last stone of the end. Aurora AI starts
  with the hammer; after each end, the team that did not score takes it
  (a blank end leaves the hammer where it is).
- When all eight stones are thrown, the team with the stone nearest the
  **button** scores one point for each of its stones nearer than the
  opponent's best. Only stones touching the house count.
- Stones that stop short of the hog line untouched, slide through the
  house, or leave the sheet are removed.
- Highest total after four ends wins. `R` restarts, `M` mutes.

## Controls

| Action | Input |
| --- | --- |
| Aim | Mouse, or ← / → |
| Power | Mouse wheel, or W / S (↑ / ↓) |
| Spin (curl) | Q / E (or A / D), from −2 to +2 |
| Deliver | Click or Space |
| Sweep | Hold mouse or Space while your stone slides — it travels farther and curls less |
| Next end / start | Enter or click |

Power guide: about 34 is a guard, 46 a draw to the button, 80+ a takeout.
The dotted preview shows the predicted path including curl, stopping at
first contact.

## The AI

Aurora AI reads the house each turn: it attempts a takeout when you sit
shot stone, guards a two-point lead, and otherwise draws to the emptiest
part of the house. It solves angle and power with the same trajectory
prediction shown to the player, adds a little human error, and sweeps its
own draws that look short.

## Repository layout

- `main.ts` — Node 22 entry program: copies `game/` and `screenshots/` to
  the output directory and writes `dossier.json` via the vendored library.
  Run locally with `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`.
- `vendor/makefun-game.ts` — the make.fun dossier library, copied unchanged.
- `game/` — the playable game (`index.html`, `style.css`, `src/*.js`).
  `game/src/config.js` holds layout/tuning, `physics.js` the stone
  simulation and scoring, `render.js` all drawing, `audio.js` synthesized
  sound, `main.js` game flow, input and the AI.
- `screenshots/` — real renders of the game. They are reproducible with
  the deterministic scene parameters `?shot=start`, `?shot=play`,
  `?shot=end` and `?shot=match` (append `&seed=1` for the exact frames).

## License

MIT — see `LICENSE`.
