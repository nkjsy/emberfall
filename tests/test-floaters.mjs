import { createWorld } from '../game/src/world.js';
import { createRandom } from '../game/src/random.js';
import { STEP, DAY_LENGTH } from '../game/src/config.js';

let fail = 0;
const check = (name, cond, extra = '') => { console.log(`${cond ? 'PASS' : 'FAIL'} ${name} ${extra}`); if (!cond) fail++; };
const idle = { mx: 0, my: 0, gather: false, attack: false, craft: null, eat: false };

// 1. Gathering floats "+1 wood" over the node
{
  const w = createWorld(7, createRandom(7));
  const tree = w.state.nodes.find((n) => n.kind === 'tree');
  const p = w.state.player;
  p.x = tree.x - 20; p.y = tree.y;
  for (let i = 0; i < 200 && w.state.inv.wood === 0; i++) w.step(STEP, { ...idle, gather: true }, false);
  check('wood gathered', w.state.inv.wood === 1, `wood=${w.state.inv.wood}`);
  const f = w.state.floaters.find((x) => x.text === '+1 wood');
  check('gather floater "+1 wood" exists', !!f, JSON.stringify(w.state.floaters));
  check('floater sits over the node', f && Math.abs(f.x - tree.x) < 1 && f.y < tree.y, `x=${f?.x} y=${f?.y}`);
  check('floater fades over time', f && f.ttl <= 0.9 && f.ttl > 0, `ttl=${f?.ttl}`);
}
// 2. Floaters expire
{
  const w = createWorld(7, createRandom(7));
  const tree = w.state.nodes.find((n) => n.kind === 'tree');
  const p = w.state.player;
  p.x = tree.x - 20; p.y = tree.y;
  for (let i = 0; i < 200 && w.state.inv.wood === 0; i++) w.step(STEP, { ...idle, gather: true }, false);
  for (let i = 0; i < 120; i++) w.step(STEP, idle, false);
  check('floaters expire after ~1s', w.state.floaters.length === 0, `n=${w.state.floaters.length}`);
}
// 3. Hitting a wolf floats damage and starts its health-bar timer
{
  const w = createWorld(7, createRandom(7));
  const p = w.state.player;
  p.spear = true;
  w.state.time = 0.75 * DAY_LENGTH;
  w.state.day = 1;
  w.state.wolves.push({ x: p.x + 60, y: p.y, hp: 30, damage: 8, radius: 14, speed: 165, alpha: false, attackCd: 0, flash: 0, hpT: 0, wx: 0, wy: 0 });
  w.step(STEP, { ...idle, attack: true, attackX: p.x + 60, attackY: p.y }, false);
  const wolf = w.state.wolves[0];
  check('wolf took spear damage', wolf?.hp === 14, `hp=${wolf?.hp}`);
  check('damage floater "-16" exists', w.state.floaters.some((x) => x.text === '-16'), JSON.stringify(w.state.floaters));
  check('wolf hpT set (bar shows)', wolf?.hpT > 0, `hpT=${wolf?.hpT}`);
}
// 4. hpT decays so the bar hides again
{
  const w = createWorld(7, createRandom(7));
  const p = w.state.player;
  p.spear = true;
  w.state.time = 0.75 * DAY_LENGTH;
  w.state.day = 1;
  w.state.wolves.push({ x: p.x + 60, y: p.y, hp: 30, damage: 8, radius: 14, speed: 165, alpha: false, attackCd: 0, flash: 0, hpT: 0, wx: 0, wy: 0 });
  w.step(STEP, { ...idle, attack: true, attackX: p.x + 60, attackY: p.y }, false);
  for (let i = 0; i < 120; i++) w.step(STEP, idle, false);
  check('wolf hpT decays to zero', w.state.wolves[0]?.hpT <= 0, `hpT=${w.state.wolves[0]?.hpT}`);
}
// 5. Determinism with floaters on
{
  const run = () => {
    const w = createWorld(7, createRandom(7));
    const tree = w.state.nodes.find((n) => n.kind === 'tree');
    const p = w.state.player;
    p.x = tree.x - 20; p.y = tree.y;
    for (let i = 0; i < 300; i++) w.step(STEP, { ...idle, gather: true }, false);
    return JSON.stringify(w.state);
  };
  check('same seed + inputs = identical state with floaters', run() === run());
}

console.log(fail === 0 ? 'ALL PASS' : `${fail} FAILURES`);
process.exit(fail === 0 ? 0 : 1);
