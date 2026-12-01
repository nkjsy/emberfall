import { createWorld } from '../game/src/world.js';
import { createRandom } from '../game/src/random.js';
import { DAY_LENGTH, STEP } from '../game/src/config.js';

let fail = 0;
const check = (name, cond, extra = '') => { console.log(`${cond ? 'PASS' : 'FAIL'} ${name} ${extra}`); if (!cond) fail++; };
const stepFor = (w, secs, input = { mx: 0, my: 0, gather: false, attack: false, craft: null, eat: false }) => {
  for (let i = 0; i < Math.round(secs / STEP); i++) w.step(STEP, input, false);
};
const close = (a, b, tol = 0.05) => Math.abs(a - b) <= tol;

// 1. starts full
{
  const w = createWorld(7, createRandom(7));
  check('warmth starts at 100', w.state.player.warmth === 100);
}
// 2. night drain away from fire
{
  const w = createWorld(7, createRandom(7));
  w.state.time = 0.70 * DAY_LENGTH;
  stepFor(w, 10);
  check('night drain 3.5/s away from fire', close(w.state.player.warmth, 65), `warmth=${w.state.player.warmth}`);
}
// 3. torch slows the drain
{
  const w = createWorld(7, createRandom(7));
  w.state.time = 0.70 * DAY_LENGTH;
  w.state.player.torch = true;
  stepFor(w, 10);
  check('torch drain 1.2/s', close(w.state.player.warmth, 88), `warmth=${w.state.player.warmth}`);
}
// 4. refill near a lit campfire
{
  const w = createWorld(7, createRandom(7));
  const p = w.state.player;
  w.state.time = 0.70 * DAY_LENGTH;
  w.state.player.warmth = 50;
  w.state.structures.push({ kind: 'campfire', x: p.x + 50, y: p.y, lit: true, fuel: 90, warned: false });
  stepFor(w, 5);
  check('refill 6/s near lit fire', close(w.state.player.warmth, 80), `warmth=${w.state.player.warmth}`);
}
// 5. day regen
{
  const w = createWorld(7, createRandom(7));
  w.state.time = 0.30 * DAY_LENGTH;
  w.state.player.warmth = 50;
  stepFor(w, 5);
  check('day regen 2/s', close(w.state.player.warmth, 60), `warmth=${w.state.player.warmth}`);
}
// 6. freezing drains health and can kill
{
  const w = createWorld(7, createRandom(7));
  w.state.time = 0.70 * DAY_LENGTH;
  w.state.player.warmth = 1;
  w.state.player.hp = 5;
  stepFor(w, 3);
  check('frozen at 0 drains hp to death', w.state.over === true && w.state.player.hp === 0, `over=${w.state.over} hp=${w.state.player.hp}`);
}
// 7. warning fires once below 25
{
  const w = createWorld(7, createRandom(7));
  w.state.time = 0.70 * DAY_LENGTH;
  w.state.player.warmth = 24;
  stepFor(w, 1);
  const n1 = w.state.messages.filter((m) => m.text.includes('freezing')).length;
  check('freeze warning shown', n1 === 1, `count=${n1}`);
  stepFor(w, 2);
  const n2 = w.state.messages.filter((m) => m.text.includes('freezing')).length;
  check('warning does not repeat', n2 === 1, `count=${n2}`);
}
// 8. harmless (title screen) stepping does not drain warmth
{
  const w = createWorld(7, createRandom(7));
  w.state.time = 0.70 * DAY_LENGTH;
  for (let i = 0; i < Math.round(10 / STEP); i++) w.step(STEP, { mx: 0, my: 0, gather: false, attack: false, craft: null, eat: false }, true);
  check('harmless mode leaves warmth alone', w.state.player.warmth === 100, `warmth=${w.state.player.warmth}`);
}
// 9. determinism with warmth on
{
  const run = () => {
    const w = createWorld(7, createRandom(7));
    w.state.time = 0.70 * DAY_LENGTH;
    const p = w.state.player;
    w.state.structures.push({ kind: 'campfire', x: p.x + 50, y: p.y, lit: true, fuel: 90, warned: false });
    const input = { mx: 0.3, my: -0.2, gather: false, attack: false, craft: null, eat: false };
    for (let i = 0; i < 600; i++) w.step(STEP, input, false);
    return JSON.stringify(w.state);
  };
  check('same seed + inputs = identical state', run() === run());
}

console.log(fail === 0 ? 'ALL PASS' : `${fail} FAILURES`);
process.exit(fail === 0 ? 0 : 1);
