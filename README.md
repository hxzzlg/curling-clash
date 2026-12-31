[![make.fun bounty](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/hxzzlg/curling-clash/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/hxzzlg/curling-clash/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)

Built for the [make.fun bounty](https://make.fun/bounty/best-curling-game-20261228-2125).

# Frostline Curling

A complete, original top-down curling game that runs offline in a desktop
browser from its own static files. You (red) face **Aurora AI** (blue) over
four ends, four stones per team per end, under a northern-lights arena —
with a broadcast-style presentation: a live **button cam**, a **shot
projection** that calls your delivery before you throw it, shot-call
banners ("TAKEOUT!", "ON THE BUTTON!"), live lying-score rings, three AI
difficulties and a full match-stats trophy screen.

## Play

Serve the `game/` folder with any static file server and open it in a
desktop browser:

```sh
python3 -m http.server --directory game 8080
# then open http://localhost:8080
```

No network requests, no downloads, no build step. All art is drawn with
canvas 2D and all sound is synthesized with WebAudio (stone rumble, sweep
swish, granite clacks, crowd cheer).

## How a match works

- Pick a difficulty on the title screen: **Rookie**, **Club** or
  **Champion** (click, or press `1` / `2` / `3`). It scales Aurora AI's
  execution error.
- The **hammer** team throws the last stone of the end. Aurora AI starts
  with the hammer; after each end, the team that did not score takes it
  (a blank end leaves the hammer where it is).
- When all eight stones are thrown, the team with the stone nearest the
  **button** scores one point for each of its stones nearer than the
  opponent's best. Only stones touching the house count. Counting stones
  wear gold rings live, and the button cam always shows who is lying.
- Stones that stop short of the hog line untouched, slide through the
  house, or leave the sheet are removed.
- Highest total after four ends wins. The result screen reports your
  house accuracy, takeouts, button stones and closest stone. `R`
  restarts, `M` mutes, `H` opens the help overlay.

## Controls

| Action | Input |
| --- | --- |
| Aim | Mouse, or ← / → |
| Power | Mouse wheel, or W / S (↑ / ↓) |
| Spin (curl) | Q / E (or A / D), from −2 to +2 |
| Deliver | Click or Space |
| Sweep | Hold mouse or Space while your stone slides — it travels farther and curls less |
| Difficulty | `1` / `2` / `3` on the title screen |
| Help / mute / restart | `H` / `M` / `R` |
| Next end / start | Enter or click |

Power guide: about 34 is a guard, 46 a draw to the button, 80+ a takeout.
The glowing preview shows the predicted path including curl, a ghost stone
where it will finish, and a projection chip naming the shot — BUTTON DRAW,
DRAW TO HOUSE, GUARD, TAP-BACK, TAKEOUT, THROUGH THE HOUSE or SHORT —
with its projected distance from the button in centimetres. Your power
and spin settings are remembered between your turns. While a stone
slides, the bottom bar shows its live speed, and a pair of sweepers works
the ice in front of it.

## The AI

Aurora AI reads the house each turn: it attempts a takeout when you sit
shot stone, guards a two-point lead, and otherwise draws to the emptiest
part of the house. It solves angle and power with the same trajectory
prediction shown to the player, adds human error scaled by the chosen
difficulty, and sweeps its own draws that look short.

## Repository layout

- `main.ts` — Node 22 entry program: copies `game/` and `screenshots/` to
  the output directory and writes `dossier.json` via the vendored library.
  Run locally with `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`.
- `vendor/makefun-game.ts` — the make.fun dossier library, copied unchanged.
- `game/` — the playable game (`index.html`, `style.css`, `src/*.js`).
  `game/src/config.js` holds layout/tuning, `physics.js` the stone
  simulation and scoring, `render.js` all drawing (arena, button cam,
  banners, overlays), `audio.js` synthesized sound, `main.js` game flow,
  input, shot tracking and the AI.
- `screenshots/` — real renders of the game: title screen, hammer-stone
  aim with shot projection, a takeout at the button, and the champion
  screen. They are reproducible with the deterministic scene parameters
  `?shot=title`, `?shot=aim`, `?shot=takeout` and `?shot=champion`
  (append `&seed=1` for the exact frames).

## License

MIT — see `LICENSE`.
