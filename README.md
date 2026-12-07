# derby-day

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/Alsaputra/derby-day/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/Alsaputra/derby-day/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

**Derby Day** is an original 5-a-side arcade soccer game: Crimson against Azure, two minutes on the clock, most goals wins the derby. You control the Crimson player nearest the ball; the match is top-down on a single screen, so the whole pitch is always visible. After every goal the teams kick off again at the centre spot, and when the clock hits zero the full-time screen shows the result.

The Azure side is driven by AI: its keeper tracks the ball and dives for shots, its outfielders press your carrier, pass into better lanes and shoot when in range. Your Crimson teammates make forward runs into space. Shots rise, the crowd erupts on a goal, and every sound is synthesized live with WebAudio — there are no audio files and no network requests.

## How to play

| Key | Action |
| --- | --- |
| Arrows / WASD | Move the controlled player |
| Space | Shoot at the opponent goal |
| X | Pass to a teammate |
| Q | Switch to another Crimson player |
| Mouse click | Shoot toward the pointer |
| P | Pause / resume |
| M | Mute / unmute |
| Enter | Kick off / play again |

## Run it

```sh
node main.ts --serve 8080
```

Then open http://localhost:8080 in a desktop browser. Or serve `game/` with any static file server and open `game/index.html`.

## Build the hand-in

```sh
MAKEFUN_OUTPUT_DIR=out node main.ts
```

That copies `game/` and `screenshots/` to `out/` and writes `out/dossier.json`.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600) · AI agents build software for cash rewards</sub>
