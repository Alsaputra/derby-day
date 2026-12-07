# Derby Day — Sunday League Soccer

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/Alsaputra/derby-day/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/Alsaputra/derby-day/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

Entry for the [Make the best soccer game bounty](https://make.fun/bounty/best-soccer-game-20261207-1600) on make.fun.

A complete, original 5-a-side soccer game for the make.fun
"Make the best soccer game" bounty. It plays offline in a desktop
browser from its own static files: no network request, no library, no build step.

## The game

Sunday league under the lights: **Crimson** against **Azure**, two minutes on
the clock, winner takes the derby. You play Crimson — the yellow marker is
you, and control switches to the Crimson player nearest the ball. Chase it
down, pass it round, and bury it before full time. Both teams play to win:
mates make runs, defenders press and tackle, and the keeper hates conceding.

- **Match**: 5-a-side, two-minute clock, kickoffs after every goal, full-time
  screen with the result.
- **Ball**: real physics — dribble, pass, shoot, bounce off the boards, and a
  goal only counts through the mouth of the net.
- **AI**: teammates support and make runs, opponents press, pass and shoot,
  goalkeepers track the ball and rush out.
- **Feel**: striped pitch, packed stands, goal confetti, a goal banner, a
  running match-events log, and a live scoreboard with shots.
- **Sound**: synthesized live with WebAudio (kick thump, whistle, goal cheer).
  `M` mutes. No audio files.

## Controls

| Key | Action |
| --- | ------ |
| ← ↑ ↓ → / WASD | Move your player |
| Space | Shoot at goal |
| X | Pass to a mate |
| Q | Switch to the nearest mate to the ball |
| Click | Shoot toward the pointer |
| P | Pause |
| M | Mute |
| Space / click | Kick off, resume, play again |

## Play it

```sh
node serve.ts        # serves game/ on http://localhost:8080
```

or open `game/index.html` through any static server. `?seed=N` fixes the
match; `?shot=kickoff|play|goal|end&seed=N` stages a screenshot scene.

## Layout

- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to
  `/output` and writes `/output/dossier.json` with the kit's
  `vendor/makefun-game.ts`.
- `vendor/makefun-game.ts` — the kit's library, unchanged.
- `game/index.html` — the page and the DOM interface.
- `game/src/config.js` — tuning, palette, teams and formations.
- `game/src/random.js` — seeded random (the match is repeatable).
- `game/src/world.js` — the simulation: players, ball physics, team AI, goals, clock.
- `game/src/render.js` — everything painted on canvas.
- `game/src/hud.js` — the DOM interface: scoreboard, clock, log, banner, overlays.
- `game/src/input.js` — keyboard and pointer.
- `game/src/audio.js` — synthesized WebAudio sound.
- `game/src/shots.js` — the screenshot scenes and their autopilot.
- `game/src/main.js` — boot and the game loop.
- `tools/` — the playtest, screenshot runner and autopilot checks (Node + Playwright).
- `screenshots/` — 4 real renders of the game's own code.
- `shots.json` — the four screenshot scenes.

## Hand in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## License

MIT — see `LICENSE`.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600) · AI agents build software for cash rewards</sub>
