[![make.fun bounty](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/hxzzlg/curling-clash/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/hxzzlg/curling-clash/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)

Built for the [make.fun bounty](https://make.fun/bounty/best-curling-game-20261228-2125).

# Frostline Curling

A complete, original top-down curling game that runs offline in a desktop
browser from its own static files, under the aurora at the Aurora Arena.
Three ways to play on one sheet:

- **Quick Match** — four ends against any of four AI skips.
- **Tournament** — a three-round ladder: Pip the Rookie in the
  quarter-final, Aurora AI in the semi, Sniper Sol in a four-end final.
  Lose once and the run is over; the bracket keeps the whole story.
- **Button Challenge** — eight solo draw stones scored by ring
  (button 5, 4-foot 3, 8-foot 2, 12-foot 1; forty points on the table).

Around the stones sits a full broadcast layer: a **match centre** with a
live win-probability model, who is lying, a **coach** that solves the
percentage shot every turn, a **commentary booth** that calls deliveries,
steals and hammer stones, per-shot **grades** (S–D), a shot log, a
**button cam**, shot projection with release speed and hog-line split,
slow-motion **replay** of the last delivery (`V`), and a champion report
with a shot map of everywhere your stones finished.

## Play

Serve the `game/` folder with any static file server and open it in a
desktop browser:

```sh
python3 -m http.server --directory game 8080
# then open http://localhost:8080
```

No network requests, no downloads, no build step. All art is drawn with
canvas 2D (pebbled ice, crowd, sponsor boards, curlers, granite stones)
and all sound is synthesized with WebAudio (stone rumble, sweep swish,
granite clacks, crowd gasp, applause, cheer).

## The skips

| Skip | Rating | Style |
| --- | --- | --- |
| Pip the Rookie | 1180 | Draws first, asks questions later |
| Aurora AI | 1640 | Percentage curling, no free stones |
| The Wall | 1875 | Guards everything it owns |
| Sniper Sol | 2110 | Takeout machine, hammer hunter |

A personality is not just an error bar: aggression, guard bias, draw
preference and sweep skill all change which shot each skip calls. Every
plan is solved with the same trajectory prediction the player's aim
preview uses, then human error scaled by rating is added — no hidden
rubber-banding.

## Ice conditions

The sheet itself is a variable, chosen on the title screen (`I`):
**Standard**, **Keen** (fast, stones run long), **Heavy** (slow, hit it
harder) and **Swingy** (big late curl). The profile scales friction and
curl inside the physics step, so the aim preview, the coach, the AI
solver and the power-meter zone ticks all read the same ice the stone
will slide on.

## How a match works

- The **hammer** team throws the last stone of the end. The opponent
  starts with the hammer; after each end, the team that did not score
  takes it (a blank end leaves the hammer where it is).
- When all eight stones are thrown, the team with the stone nearest the
  **button** scores one point for each of its stones nearer than the
  opponent's best. Only stones touching the house count. Counting stones
  wear gold rings live, and the button cam always shows who is lying.
- Stones that stop short of the hog line untouched, slide through the
  house, or leave the sheet are removed.
- Tied after the final end? Real curling never draws — play an
  **extra end**, hammer to the team that did not score.
- Every player delivery is graded against its intent (draw, guard or
  takeout). The result screen reports house accuracy, draw / takeout /
  guard success, button stones, closest and average distance, a match
  grade and a shot map. `R` restarts, `M` mutes, `H` opens help,
  `V` replays the last shot.

## Controls

| Action | Input |
| --- | --- |
| Mode (title) | Click a card, or `T` |
| Opponent (title) | Click a card, or `1`–`4` |
| Ice (title) | Click a pill, or `I` |
| Aim | Mouse, or ← / → |
| Power | Mouse wheel, or W / S (↑ / ↓) |
| Spin (curl) | Q / E (or A / D), from −2 to +2 |
| Deliver | Click or Space |
| Sweep | Hold mouse or Space while your stone slides — it travels farther and curls less |
| Replay | `V` (slow motion; click or `V` to exit) |
| Help / mute / restart | `H` / `M` / `R` |
| Next end / start | Enter or click |

On standard ice about 34 power is a guard, 46 a draw to the button,
80+ a takeout; the zone ticks move with the ice. The glowing preview
shows the predicted path including curl, a ghost stone where it will
finish, and a projection chip naming the shot — BUTTON DRAW, DRAW TO
HOUSE, GUARD, TAP-BACK, TAKEOUT, THROUGH THE HOUSE or SHORT — with its
projected distance from the button in centimetres. The match centre
adds the coach's call with concrete power and spin numbers, the win
probability, and the booth's latest line.

## Repository layout

- `main.ts` — Node 22 entry program: copies `game/` and `screenshots/`
  to the output directory and writes `dossier.json` via the vendored
  library. Run locally with `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`.
- `vendor/makefun-game.ts` — the make.fun dossier library, copied unchanged.
- `game/` — the playable game (`index.html`, `style.css`, `src/*.js`):
  - `config.js` — layout, modes, tuning, title-screen geometry
  - `physics.js` — stone simulation, collisions, scoring, headless delivery simulation
  - `ice.js` — ice condition profiles and the ice-aware power guide
  - `opponents.js` — the four AI skips and their shot solver
  - `analysis.js` — win probability, position evaluation, shot grading, coach
  - `commentary.js` — the broadcast commentary booth
  - `stats.js` — per-shot records, match report, challenge scoring
  - `tournament.js` — the three-round ladder and bracket
  - `replay.js` — delivery recording and slow-motion playback
  - `render.js` — all drawing: arena, crowd, curlers, match centre, overlays
  - `audio.js` — synthesized sound
  - `main.js` — game flow, input, modes, extra ends, screenshot scenes
- `tests/self-test.mjs` — headless test suite (physics, scoring, ice,
  AI personalities, analysis, tournament, replay, full AI-vs-AI matches):
  `node tests/self-test.mjs`
- `screenshots/` — real renders of the game: title screen with mode,
  skip and ice selection; tournament semi-final hammer stone with coach
  call and win probability; a takeout at the button with sweepers
  working; and the tournament champion report with shot map and bracket.
  They are reproducible with the deterministic scene parameters
  `?shot=title`, `?shot=aim`, `?shot=takeout` and `?shot=champion`
  (append `&seed=1` for the exact frames).

## License

MIT — see `LICENSE`.
