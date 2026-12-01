import { createWorld } from '../game/src/world.js';
import { createRandom } from '../game/src/random.js';
import { STEP, DAY_LENGTH } from '../game/src/config.js';

let fail = 0;
const check = (name, cond, extra = '') => { console.log(`${cond ? 'PASS' : 'FAIL'} ${name} ${extra}`); if (!cond) fail++; };
const idle = { mx: 0, my: 0, gather: false, attack: false, craft: null, eat: false };
const gatherAt = (w, node) => {
  const p = w.state.player;
  p.x = node.x - 20; p.y = node.y;
  for (let i = 0; i < 200 && node.amount > 0; i++) w.step(STEP, { ...idle, gather: true }, false);
};

// 1. Embercaps exist, sparse, one unit each, away from spawn
{
  const w = createWorld(7, createRandom(7));
  const caps = w.state.nodes.filter((n) => n.kind === 'embercap');
  check('10 embercaps scattered', caps.length === 10, `n=${caps.length}`);
  check('each cap holds 1', caps.every((c) => c.amount === 1 && c.max === 1));
  const spawnD = caps.map((c) => Math.hypot(c.x - 1280, c.y - 720));
  check('all caps at least 220 from spawn', Math.min(...spawnD) >= 220, `min=${Math.min(...spawnD).toFixed(0)}`);
}
// 2. Day gather is refused, once-only hint
{
  const w = createWorld(7, createRandom(7));
  const cap = w.state.nodes.find((n) => n.kind === 'embercap');
  const before = w.state.player.hunger;
  gatherAt(w, cap);
  check('cap untouched by day', cap.amount === 1);
  check('no hunger gained by day', w.state.player.hunger <= before, `hunger=${w.state.player.hunger}`);
  check('day hint shown once', w.state.messages.some((m) => m.text.includes('after dark')) && w.state.messages.filter((m) => m.text.includes('after dark')).length === 1);
  gatherAt(w, cap);
  check('hint flag stays set, no duplicate hint', w.state.embercapHintShown === true && w.state.messages.filter((m) => m.text.includes('after dark')).length <= 1);
}
// 3. Night gather eats it: +12 hunger, +5 score, no inventory stock
{
  const w = createWorld(7, createRandom(7));
  const cap = w.state.nodes.find((n) => n.kind === 'embercap');
  w.state.time = 0.75 * DAY_LENGTH;
  w.state.day = 1;
  const p = w.state.player;
  p.hunger = 50;
  const scoreBefore = w.score();
  gatherAt(w, cap);
  check('cap picked at night', cap.amount === 0);
  check('hunger +12 (minus passive drain while gathering)', p.hunger > 61 && p.hunger <= 62, `hunger=${p.hunger}`);
  check('embercapsEaten 1', w.state.embercapsEaten === 1);
  check('score +5 for the cap (+2 gather)', w.score() === scoreBefore + 7, `before=${scoreBefore} after=${w.score()}`);
  check('no embercap stocked in inventory', w.state.inv.embercap === undefined);
  check('floater says +12 hunger', w.state.floaters.some((f) => f.text === '+12 hunger'));
}
// 5. A nearer bush must not steal the gather from a cap at night
{
  const w = createWorld(7, createRandom(7));
  const cap = w.state.nodes.find((n) => n.kind === 'embercap');
  w.state.time = 0.75 * DAY_LENGTH;
  w.state.day = 1;
  const p = w.state.player;
  p.hunger = 50;
  // A bush nearer to the player than the cap is: without the night
  // preference E would gather the bush and the cap would sit there.
  const bush = { kind: 'bush', x: cap.x - 55, y: cap.y, amount: 3, max: 3, radius: 22, regrow: 0, sway: 0 };
  w.state.nodes.push(bush);
  p.x = cap.x - 80; p.y = cap.y;
  for (let i = 0; i < 45; i++) w.step(STEP, { ...idle, gather: true }, false);
  check('cap gathered first at night despite nearer bush', cap.amount === 0 && w.state.embercapsEaten === 1, `cap=${cap.amount} eaten=${w.state.embercapsEaten}`);
  check('bush untouched while the cap was there', bush.amount === 3, `bush=${bush.amount}`);
}
// 6. Determinism with caps in play
{
  const run = () => {
    const w = createWorld(7, createRandom(7));
    w.state.time = 0.75 * DAY_LENGTH;
    w.state.day = 1;
    const cap = w.state.nodes.find((n) => n.kind === 'embercap');
    gatherAt(w, cap);
    for (let i = 0; i < 300; i++) w.step(STEP, idle, false);
    return JSON.stringify(w.state);
  };
  check('same seed + inputs = identical state with embercaps', run() === run());
}

// 7. By day a cap in front must not stall E: the node behind it gathers
{
  const w = createWorld(7, createRandom(7));
  const cap = w.state.nodes.find((n) => n.kind === 'embercap');
  w.state.nodes = w.state.nodes.filter((n) => n === cap);
  const tree = { kind: 'tree', x: cap.x + 40, y: cap.y, amount: 4, max: 4, radius: 26, regrow: 0, sway: 0 };
  w.state.nodes.push(tree);
  const p = w.state.player;
  p.x = cap.x - 20; p.y = cap.y;
  for (let i = 0; i < 100; i++) w.step(STEP, { ...idle, gather: true }, false);
  check('tree behind a day-blocked cap still gathers', w.state.inv.wood > 0 && tree.amount < 4, `wood=${w.state.inv.wood} tree=${tree.amount}`);
  check('cap untouched by day', cap.amount === 1);
  check('day hint still shown once', w.state.messages.filter((m) => m.text.includes('after dark')).length === 1);
}

console.log(fail === 0 ? 'ALL PASS' : `${fail} FAILURES`);
process.exit(fail === 0 ? 0 : 1);
