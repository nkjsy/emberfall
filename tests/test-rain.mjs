import { createWorld } from '../game/src/world.js';
import { createRandom } from '../game/src/random.js';
import { DAY_LENGTH, STEP } from '../game/src/config.js';

let fail = 0;
const check = (name, cond, extra = '') => { console.log(`${cond ? 'PASS' : 'FAIL'} ${name} ${extra}`); if (!cond) fail++; };
const idle = { mx: 0, my: 0, gather: false, attack: false, craft: null, eat: false };
const atTime = (w, day, tod) => {
  w.state.time = (day - 1) * DAY_LENGTH + tod * DAY_LENGTH;
  w.state.day = day;
  w.step(STEP, idle, false);
};

// 1. schedule is deterministic and day 1 storms at 0.38
{
  const a = createWorld(7, createRandom(7));
  const b = createWorld(7, createRandom(7));
  check('same seed = same storm schedule', JSON.stringify(a.state.storms) === JSON.stringify(b.state.storms), JSON.stringify(a.state.storms));
  check('day 1 storm at 0.38', a.state.storms[0].day === 1 && Math.abs(a.state.storms[0].start - 0.38) < 1e-9);
  check('all storms end before night', a.state.storms.every((s) => s.start + 30 / DAY_LENGTH < 0.64));
}
// 2. raining windows on day 1
{
  const w = createWorld(7, createRandom(7));
  atTime(w, 1, 0.30);
  check('dry before the storm (0.30)', w.state.raining === false);
  atTime(w, 1, 0.45);
  check('raining mid-storm (0.45)', w.state.raining === true);
  atTime(w, 1, 0.70);
  check('dry after the storm (0.70)', w.state.raining === false);
}
// 3. never rains at night (days 1-5)
{
  const w = createWorld(7, createRandom(7));
  let nightRain = false;
  for (let d = 1; d <= 5; d += 1) {
    for (let tod = 0.64; tod < 0.99; tod += 0.05) {
      atTime(w, d, tod);
      if (w.state.raining) nightRain = true;
    }
  }
  check('no rain at night, days 1-5', !nightRain);
}
// 4. fuel drains 2x in the rain
{
  const mk = () => {
    const w = createWorld(7, createRandom(7));
    const p = w.state.player;
    w.state.structures.push({ kind: 'campfire', x: p.x + 50, y: p.y, lit: true, fuel: 60, warned: false });
    return w;
  };
  const dry = mk();
  dry.state.time = 0.20 * DAY_LENGTH;
  for (let i = 0; i < 600; i++) dry.step(STEP, idle, false);
  const wet = mk();
  wet.state.time = 0.45 * DAY_LENGTH;
  for (let i = 0; i < 600; i++) wet.step(STEP, idle, false);
  check('dry fuel 60 -> 50 in 10s', Math.abs(dry.state.structures[0].fuel - 50) < 0.05, `fuel=${dry.state.structures[0].fuel}`);
  check('rain fuel 60 -> 40 in 10s', Math.abs(wet.state.structures[0].fuel - 40) < 0.05, `fuel=${wet.state.structures[0].fuel}`);
}
// 5. shot timings: play (45s) dry, build (60s) rainy
{
  const w = createWorld(7, createRandom(7));
  atTime(w, 1, 45 / DAY_LENGTH);
  check('play shot at 45s is dry', w.state.raining === false);
  atTime(w, 1, 60 / DAY_LENGTH);
  check('build shot at 60s is rainy', w.state.raining === true);
}
// 6. determinism across a storm
{
  const run = () => {
    const w = createWorld(7, createRandom(7));
    w.state.time = 0.30 * DAY_LENGTH;
    const p = w.state.player;
    w.state.structures.push({ kind: 'campfire', x: p.x + 50, y: p.y, lit: true, fuel: 90, warned: false });
    for (let i = 0; i < 3600; i++) w.step(STEP, idle, false);
    return JSON.stringify(w.state);
  };
  check('same seed + inputs = identical state across storm', run() === run());
}

console.log(fail === 0 ? 'ALL PASS' : `${fail} FAILURES`);
process.exit(fail === 0 ? 0 : 1);
