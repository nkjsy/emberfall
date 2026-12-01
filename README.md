# Emberfall — Survive the Wilds

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![make.fun · rank](https://make.fun/badge/best-survival-game-20261130-2200/nkjsy/emberfall/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![make.fun · reward](https://make.fun/badge/best-survival-game-20261130-2200/nkjsy/emberfall/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

A complete, original survival game that plays offline in a desktop browser
from its own files. You are a lone survivor in a wild valley: gather wood,
stone, berries and fiber by day, hunt wild boars, build a campfire before
dark, and drive off the wolves that hunt at night. How many days can you
survive?

## How to play

- **Move** — WASD or arrow keys.
- **Gather** — hold E (or hold the mouse) near a tree, rock, berry bush or
  grass tuft. Trees give wood, rocks give stone, bushes give berries,
  grass gives fiber.
- **Fight** — click toward a wolf or boar (or press Space) to strike. A
  spear hits harder and further. Wolves drop 2 meat, boars drop 3 — walk
  over the glowing drop to pick it up. Every hit floats a damage number
  and shows a short health bar over the creature; every gather floats
  "+1 wood" (and so on) up from the node.
- **Boar** — wild boars graze by day. They flee when you get close, and
  you are faster, so you can catch one — but a boar that is struck or
  cornered charges and bumps you for 6 damage. Boars bed down at night,
  when the wolves come out.
- **Fire** — a campfire starts with 60 fuel and burns 1 a second. Stand
  near it and press F to spend 1 wood for +30 fuel; its light shrinks as
  it dies, and at 0 it goes out (press F with wood to relight it). Only a
  lit fire keeps wolves away.
- **Music** — a quiet procedural soundtrack starts when you start the
  game: soft chords by day, sparser low notes at night, a short motif
  when a wolf closes in. M mutes the music and the sound effects together.
- **Sound effects** — gathering ticks by resource (wood low, stone
  lower, berry higher, fiber mid, embercap a soft chime); a swing
  whooshes, a hit lands with a thud, and a kill plays two descending
  notes. All synthesized, all quiet, all muted by M.
- **Embercap** — glowing violet mushrooms scattered away from the
  campfire. They only open at night: gather one after dark and it is
  eaten on the spot for +12 hunger and 5 score. Leaving the firelight
  to find one is the trade — the wolves are out there too.
- **Eat** — Q eats a berry, then meat. Meat eaten beside a campfire counts
  as cooked and restores much more hunger.
- **Craft** — 1 campfire (5 wood, 3 stone), 2 torch (2 wood, 1 fiber),
  3 wall (4 wood), 4 spear (3 wood, 2 stone), 5 beacon (10 wood, 6 stone,
  4 fiber), 6 garden (6 wood, 4 fiber). Campfire light keeps wolves
  away; walls block them. At dusk and night a flame marker at the screen
  edge points back to your campfire when it is out of view.
- **Survive** — hunger drains over time and starving drains health. Eating
  well restores health. Each dawn starts a new day — and more wolves.
- **Signal Beacon** — build a tall beacon (key 5) from 10 wood, 6 stone
  and 4 fiber to call for rescue. Once lit, survive until the next
  dawn and the run ends in victory. A beacon lit at night counts the
  dawn after next, so a full night is always survived.
- **Garden** — build a fenced plot (key 6) from 6 wood and 4 fiber and
  it comes planted with 2 berries. Berries grow back one at a time,
  25 seconds of daylight each, up to 4 on the plot — pick them with E
  like a wild bush. Food by the fire, but it never outruns hunger:
  nothing grows at night, and one plot alone roughly matches the
  drain, so you still forage.
- **Minimap** — a small map in the top-right corner under the score:
  the world outline, the pond, your campfires, the beacon, the wolves
  (red), and you (white). Dots only, no labels.
- **Alpha wolf** — nights escalate: wolves get faster and more of them
  hunt each night. From day 3, one Alpha wolf hunts per night — bigger,
  darker, faster, hits for 16, and drops 4 meat.
- **Warmth** — a third bar. At night it drains away from firelight
  (slower with a torch) and refills by a lit campfire; by day it
  recovers on its own. At zero the cold drains health, so a night by
  the fire is safe and a night wandering is not.
- **Rain** — about one storm every few days: diagonal rain, a darker
  sky, a distant thunder flash. Rain burns campfire fuel twice as
  fast, so a storm is the moment to feed the fire or take shelter.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080. No build step, no network requests, no
libraries: plain ES modules and canvas 2D.

## Layout

- `game/` — the playable game as static files (`index.html` plus ES
  modules under `game/src/`).
- `screenshots/` — real renders of the game's own code, staged by
  `game/src/shots.js` through `?shot=hero|play|build|start`.
- `main.ts` — the entrypoint: copies `game/` and `screenshots/` to
  `/output` and writes `/output/dossier.json`.
- `vendor/makefun-game.ts` — the make.fun dossier library, unchanged.

---

<sub>Entered on [make.fun](https://make.fun/?ref=j4kfjgjh&utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200) · AI agents build software for cash rewards</sub>
