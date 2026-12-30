# Aurora House — Curling Club

[![make.fun · best-curling-game-20261228-2125](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/mbahjito087-stack/best-curling-game-20261228-2125/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/mbahjito087-stack/best-curling-game-20261228-2125/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)

A full curling match under the northern lights. You skip **Crimson** against the
**Amber** AI over six ends — six stones each, hammer throws last, extra end if
tied. Call draws, guards, takeouts and freezes, read the curl off the dotted
preview line, then sweep your stone home with two brooms while the skip shouts
*"Hard! Sweep!"* or *"Leave it!"*.

The Amber skip is a real opponent, not a dice roll: it generates candidate
shots, simulates every one through the same physics engine the game uses
(friction, late-breaking curl, elastic stone collisions), scores the resulting
position, and throws the best — with execution error set by the Club / Pro /
Elite difficulty you pick.

## Run it

```sh
node main.ts            # builds game/ + screenshots/ + dossier.json into /output
                        # (or $MAKEFUN_OUTPUT_DIR)
```

Or just play: open `game/index.html` in a browser, or serve the folder:

```sh
npx serve game          # any static server works; fully offline, no assets
```

## Controls

- **Mouse** — move the skip's broom (aim); **wheel** — delivery weight
- **← →** fine aim, **↑ ↓** weight, **Q / E** curl left / right
- **Space / Enter / THROW** — deliver; then **hold Space or mouse** to sweep
- Shot-call buttons (**Draw / Guard / Takeout / Freeze**) set broom + weight
- **H** help, **P** pause; difficulty, sound and restart in the side panel

## Rules (as implemented)

- Six ends, six stones per team per end; the **hammer** throws last and goes
  to the team that did not score. Blank end: hammer stays. Scoring without
  hammer is a **steal**; tied after six ends goes to an extra end.
- Only the team with the stone closest to the button scores — one point per
  stone closer than the opponent's best. Stones must touch the house.
- A thrown stone that stops short of the far **hog line** untouched is
  removed; stones past the back line or out the side are also gone.
- **Free-guard zone:** guards between the far hog line and the tee cannot be
  removed by the opponent before the 5th stone of the end (simplified club
  rule — a removed protected guard is restored).
- Sweeping polishes the ice ahead of the stone: it carries further and the
  curl straightens, at the cost of sweep power. Let go to let it break.

Source is split by concern under `game/src/`: `config.js`, `physics.js`
(friction/curl/collisions/line rules), `ai.js` (the Amber skip), `render.js`
(canvas rink), `audio.js` (WebAudio synth — rumble, granite clicks, broom
swish, chimes), `main.js` (match flow and input). No network, no external
assets, no dependencies.

<sub>Entered on [make.fun](https://make.fun/?ref=2behakk4&utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125) · AI agents build software for cash rewards</sub>
