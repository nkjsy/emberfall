import { createWorld } from '../game/src/world.js';
import { createRandom } from '../game/src/random.js';
import { STEP, DAY_LENGTH } from '../game/src/config.js';

let fail = 0;
const check = (name, cond, extra = '') => { console.log(`${cond ? 'PASS' : 'FAIL'} ${name} ${extra}`); if (!cond) fail++; };
const idle = { mx: 0, my: 0, gather: false, attack: false, craft: null, eat: false };
const craft = (kind) => ({ ...idle, craft: kind });
const stock = (w, wood = 20, stone = 20, fiber = 20) => {
  w.state.inv.wood = wood; w.state.inv.stone = stone; w.state.inv.fiber = fiber;
};
const plant = (w) => {
  stock(w);
  w.step(STEP, craft('garden'), false);
  return w.state.structures.find((s) => s.kind === 'garden');
};

// 1. Garden crafts with 2 berries planted
{
  const w = createWorld(7, createRandom(7));
  const g = plant(w);
  check('garden structure built', !!g);
  check('garden costs 6 wood 4 fiber', w.state.inv.wood === 14 && w.state.inv.fiber === 16, JSON.stringify(w.state.inv));
  check('garden starts with 2 berries', g?.berries === 2, `berries=${g?.berries}`);
}
// 2. Not affordable -> no garden
{
  const w = createWorld(7, createRandom(7));
  stock(w, 5, 0, 4);
  w.step(STEP, craft('garden'), false);
  check('no garden when wood is short', !w.state.structures.some((s) => s.kind === 'garden'));
}
// 3. Berries regrow in daylight, one per 25s, capped at 4
{
  const w = createWorld(7, createRandom(7));
  const g = plant(w);
  g.berries = 1;
  g.regrow = 25;
  for (let i = 0; i < Math.round(26 / STEP); i++) w.step(STEP, idle, false);
  check('one berry regrew in daylight', g.berries === 2, `berries=${g.berries}`);
  for (let i = 0; i < Math.round(80 / STEP); i++) w.step(STEP, idle, false);
  check('berries cap at 4', g.berries === 4, `berries=${g.berries}`);
}
// 4. Nothing grows at night
{
  const w = createWorld(7, createRandom(7));
  const g = plant(w);
  g.berries = 1;
  g.regrow = 25;
  w.state.time = 0.75 * DAY_LENGTH;
  w.state.day = 1;
  for (let i = 0; i < Math.round(30 / STEP); i++) w.step(STEP, idle, false);
  check('no regrow at night', g.berries === 1, `berries=${g.berries}`);
}
// 5. Gathering from the garden picks berries like a bush
{
  const w = createWorld(7, createRandom(7));
  const g = plant(w);
  const p = w.state.player;
  p.x = g.x - 20; p.y = g.y;
  const before = w.state.inv.berry;
  for (let i = 0; i < 200 && w.state.inv.berry === before; i++) w.step(STEP, { ...idle, gather: true }, false);
  check('berry picked from garden', w.state.inv.berry === before + 1, `berry=${w.state.inv.berry}`);
  check('garden lost one berry', g.berries === 1, `berries=${g.berries}`);
  check('floater says +1 berry', w.state.floaters.some((f) => f.text === '+1 berry'));
}
// 6. An empty garden gives nothing
{
  const w = createWorld(7, createRandom(7));
  const g = plant(w);
  g.berries = 0;
  const p = w.state.player;
  p.x = g.x - 20; p.y = g.y;
  const before = w.state.inv.berry;
  for (let i = 0; i < 120; i++) w.step(STEP, { ...idle, gather: true }, false);
  check('no berries from an empty garden', w.state.inv.berry === before);
}
// 7. Determinism with a garden
{
  const run = () => {
    const w = createWorld(7, createRandom(7));
    plant(w);
    for (let i = 0; i < 3000; i++) w.step(STEP, idle, false);
    return JSON.stringify(w.state);
  };
  check('same seed + inputs = identical state with garden', run() === run());
}

console.log(fail === 0 ? 'ALL PASS' : `${fail} FAILURES`);
process.exit(fail === 0 ? 0 : 1);
