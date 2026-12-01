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
// 4. Determinism with caps in play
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

console.log(fail === 0 ? 'ALL PASS' : `${fail} FAILURES`);
process.exit(fail === 0 ? 0 : 1);
