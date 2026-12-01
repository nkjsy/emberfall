import { createWorld, EVENT_WIN } from '../game/src/world.js';
import { createRandom } from '../game/src/random.js';
import { STEP, DAY_LENGTH } from '../game/src/config.js';

let fail = 0;
const check = (name, cond, extra = '') => { console.log(`${cond ? 'PASS' : 'FAIL'} ${name} ${extra}`); if (!cond) fail++; };
const idle = { mx: 0, my: 0, gather: false, attack: false, craft: null, eat: false };
const craft = (kind) => ({ ...idle, craft: kind });
const stock = (w, wood = 20, stone = 20, fiber = 20) => {
  w.state.inv.wood = wood; w.state.inv.stone = stone; w.state.inv.fiber = fiber;
};

// 1. Beacon crafts: structure, beaconLit, rescueDay = day + 1 when built by day
{
  const w = createWorld(7, createRandom(7));
  stock(w);
  w.step(STEP, craft('beacon'), false);
  const b = w.state.structures.find((s) => s.kind === 'beacon');
  check('beacon structure built', !!b);
  check('beacon costs 10 wood 6 stone 4 fiber', w.state.inv.wood === 10 && w.state.inv.stone === 14 && w.state.inv.fiber === 16, JSON.stringify(w.state.inv));
  check('beaconLit set', w.state.beaconLit === true);
  check('rescueDay = day + 1 when built by day', w.state.rescueDay === 2, `rescueDay=${w.state.rescueDay}`);
  check('beacon lit message', w.state.messages.some((m) => m.text.includes('Beacon lit')));
}
// 2. Built at night -> rescueDay = day + 2
{
  const w = createWorld(7, createRandom(7));
  w.state.time = 0.75 * DAY_LENGTH;
  w.state.day = 1;
  stock(w);
  w.step(STEP, craft('beacon'), false);
  check('rescueDay = day + 2 when built at night', w.state.rescueDay === 3, `rescueDay=${w.state.rescueDay}`);
}
// 3. Not affordable -> no beacon
{
  const w = createWorld(7, createRandom(7));
  stock(w, 9, 6, 4);
  w.step(STEP, craft('beacon'), false);
  check('no beacon when wood is short', !w.state.structures.some((s) => s.kind === 'beacon') && !w.state.beaconLit);
}
// 4. Win at the rescue dawn
{
  const w = createWorld(7, createRandom(7));
  w.state.player.hp = 100000;
  stock(w);
  w.step(STEP, craft('beacon'), false);
  let win = false;
  for (let i = 0; i < Math.round(DAY_LENGTH / STEP); i++) {
    const ev = w.step(STEP, idle, false);
    if (ev & EVENT_WIN) win = true;
    if (w.state.over) break;
  }
  check('EVENT_WIN fired at the rescue dawn', win);
  check('won flag set', w.state.won === true);
  check('run over on win', w.state.over === true);
  check('win on day 2', w.state.day === 2, `day=${w.state.day}`);
}
// 5. No win before dawn
{
  const w = createWorld(7, createRandom(7));
  w.state.player.hp = 100000;
  stock(w);
  w.step(STEP, craft('beacon'), false);
  for (let i = 0; i < Math.round(30 / STEP); i++) w.step(STEP, idle, false);
  check('no win 30s after lighting', !w.state.won && !w.state.over);
}
// 6. A night-built beacon needs the dawn after next
{
  const w = createWorld(7, createRandom(7));
  w.state.player.hp = 100000;
  w.state.time = 0.75 * DAY_LENGTH;
  w.state.day = 1;
  stock(w);
  w.step(STEP, craft('beacon'), false);
  for (let i = 0; i < Math.round(0.30 * DAY_LENGTH / STEP); i++) w.step(STEP, idle, false);
  check('night-built beacon does not win at the first dawn', !w.state.won, `day=${w.state.day} over=${w.state.over}`);
}
// 7. A second beacon must not push the rescue back
{
  const w = createWorld(7, createRandom(7));
  stock(w, 30, 20, 20);
  w.step(STEP, craft('beacon'), false);
  check('first beacon sets rescueDay 2', w.state.rescueDay === 2, `rescueDay=${w.state.rescueDay}`);
  w.state.time = 0.75 * DAY_LENGTH;
  for (let i = 0; i < 31; i++) w.step(STEP, idle, false);
  w.step(STEP, craft('beacon'), false);
  check('second beacon at night keeps rescueDay 2', w.state.rescueDay === 2, `rescueDay=${w.state.rescueDay}`);
  check('second beacon structure still built', w.state.structures.filter((s) => s.kind === 'beacon').length === 2);
  check('second beacon says rescue is already coming', w.state.messages.some((m) => m.text.includes('already coming')));
}
// 8. Determinism with a beacon
{
  const run = () => {
    const w = createWorld(7, createRandom(7));
    w.state.player.hp = 100000;
    stock(w);
    w.step(STEP, craft('beacon'), false);
    for (let i = 0; i < 3000; i++) w.step(STEP, idle, false);
    return JSON.stringify(w.state);
  };
  check('same seed + inputs = identical state with beacon', run() === run());
}

console.log(fail === 0 ? 'ALL PASS' : `${fail} FAILURES`);
process.exit(fail === 0 ? 0 : 1);
