import { createWorld } from '../game/src/world.js';
import { createRandom } from '../game/src/random.js';
import { DAY_LENGTH, STEP } from '../game/src/config.js';

let fail = 0;
const check = (name, cond, extra = '') => { console.log(`${cond ? 'PASS' : 'FAIL'} ${name} ${extra}`); if (!cond) fail++; };
const idle = { mx: 0, my: 0, gather: false, attack: false, craft: null, eat: false };
// Step at night with an unkillable player (huge hp) so spawns can be observed.
const nightRun = (day, secs) => {
  const w = createWorld(7, createRandom(7));
  w.state.time = (day - 1) * DAY_LENGTH + 0.70 * DAY_LENGTH;
  w.state.day = day;
  w.state.player.hp = 100000;
  w.state.spawnTimer = 0;
  for (let i = 0; i < Math.round(secs / STEP); i++) w.step(STEP, idle, false);
  return w;
};

// 1. wolf speed scales with the day
{
  const d1 = nightRun(1, 8);
  const d4 = nightRun(4, 8);
  const s1 = d1.state.wolves[0]?.speed;
  const s4 = d4.state.wolves.find((x) => !x.alpha)?.speed;
  check('day 1 wolf speed 165', s1 === 165, `speed=${s1}`);
  check('day 4 wolf speed 189', s4 === 189, `speed=${s4}`);
}
// 2. no Alpha before day 3
{
  const w = nightRun(2, 30);
  check('no Alpha on night 2', !w.state.wolves.some((x) => x.alpha), `wolves=${w.state.wolves.length}`);
}
// 3. Alpha spawns on night 3, exactly one, with Alpha stats
{
  const w = nightRun(3, 3);
  const alphas = w.state.wolves.filter((x) => x.alpha);
  check('exactly one Alpha on night 3', alphas.length === 1, `alphas=${alphas.length}`);
  const a = alphas[0];
  check('Alpha hp 90', a?.hp === 90, `hp=${a?.hp}`);
  check('Alpha radius 22', a?.radius === 22, `radius=${a?.radius}`);
  check('Alpha damage 16', a?.damage === 16, `damage=${a?.damage}`);
  check('Alpha faster than normal wolves', a?.speed === 165 + 16 + 15, `speed=${a?.speed}`);
  check('Alpha hint message shown', w.state.messages.some((m) => m.text.includes('Alpha wolf')));
}
// 4. only one Alpha even over a whole night
{
  const w = nightRun(3, 30);
  check('still one Alpha after a full night', w.state.wolves.filter((x) => x.alpha).length === 1);
}
// 5. wolf count escalates (cap 7)
{
  const w = nightRun(6, 30);
  check('night 6 hunts up to 7 wolves', w.state.wolves.length === 7, `wolves=${w.state.wolves.length}`);
}
// 6. Alpha drops 4 meat
{
  const w = createWorld(7, createRandom(7));
  const p = w.state.player;
  p.spear = true;
  p.hp = 100000;
  w.state.time = 2 * DAY_LENGTH + 0.70 * DAY_LENGTH;
  w.state.day = 3;
  w.state.alphaSpawnedDay = 3;
  w.state.wolves.push({ x: p.x + 60, y: p.y, hp: 90, damage: 16, radius: 22, speed: 196, alpha: true, attackCd: 0, flash: 0, wx: 0, wy: 0 });
  for (let i = 0; i < 600 && w.state.wolves.length > 0; i++) {
    w.step(STEP, { mx: 0, my: 0, gather: false, attack: true, attackX: p.x + 60, attackY: p.y, craft: null, eat: false }, false);
  }
  check('Alpha dies to spear attacks', !w.state.wolves.some((x) => x.alpha));
  check('Alpha drops 4 meat', w.state.inv.meat === 4 || w.state.pickups.some((pk) => pk.n === 4), `inv.meat=${w.state.inv.meat} pickups=${JSON.stringify(w.state.pickups)}`);
  check('Alpha kill scores 25', w.state.alphasSlain === 1 && w.score() >= 25);
}
// 7. determinism across Alpha spawn
{
  const run = () => {
    const w = createWorld(7, createRandom(7));
    w.state.time = 2 * DAY_LENGTH + 0.65 * DAY_LENGTH;
    w.state.day = 3;
    w.state.player.hp = 100000;
    for (let i = 0; i < 1200; i++) w.step(STEP, idle, false);
    return JSON.stringify(w.state);
  };
  check('same seed + inputs = identical state across Alpha night', run() === run());
}

console.log(fail === 0 ? 'ALL PASS' : `${fail} FAILURES`);
process.exit(fail === 0 ? 0 : 1);
