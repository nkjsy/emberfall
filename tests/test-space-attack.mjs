// Space attacks must work in combat: a wolf on top of the player is hit,
// a zero-distance attack never zeroes the facing, and the facing check
// still applies at real distance (a wolf behind the player is missed).
import { createWorld } from '../game/src/world.js';
import { createRandom } from '../game/src/random.js';
import { DAY_LENGTH, PLAYER, STEP, WOLF } from '../game/src/config.js';

let fail = 0;
const check = (name, cond, extra = '') => { console.log(`${cond ? 'PASS' : 'FAIL'} ${name} ${extra}`); if (!cond) fail++; };
const idle = { mx: 0, my: 0, gather: false, attack: false, craft: null, eat: false };
const makeWolf = (x, y) => ({
  x, y, hp: WOLF.hp, damage: WOLF.damage, radius: WOLF.radius, speed: WOLF.speed,
  alpha: false, attackCd: 0, flash: 0, hpT: 0, wx: 0, wy: 0,
});
const attackAt = (w, ax, ay) => {
  const p = w.state.player;
  w.step(STEP, { ...idle, attack: true, attackX: ax, attackY: ay }, false);
  return p;
};

// 1. Point-blank: a wolf exactly on the player is hit, facing survives
{
  const w = createWorld(7, createRandom(7));
  w.state.time = 0.70 * DAY_LENGTH;
  const p = w.state.player;
  p.fx = 1; p.fy = 0;
  const wolf = makeWolf(p.x, p.y);
  w.state.wolves.push(wolf);
  attackAt(w, p.x, p.y);
  check('wolf on top of player is hit', wolf.hp === WOLF.hp - PLAYER.attackDamage, `hp=${wolf.hp}`);
  check('facing not zeroed by a zero-distance attack', p.fx === 1 && p.fy === 0, `fx=${p.fx} fy=${p.fy}`);
}
// 2. Facing still matters at real distance: wolf behind the player is missed
{
  const w = createWorld(7, createRandom(7));
  w.state.time = 0.70 * DAY_LENGTH;
  const p = w.state.player;
  p.fx = 1; p.fy = 0;
  const wolf = makeWolf(p.x - 60, p.y);
  w.state.wolves.push(wolf);
  attackAt(w, p.x + 120, p.y);
  check('wolf behind the player is missed at range', wolf.hp === WOLF.hp, `hp=${wolf.hp}`);
}
// 3. A wolf just inside range, straight ahead, is hit (no regression)
{
  const w = createWorld(7, createRandom(7));
  w.state.time = 0.70 * DAY_LENGTH;
  const p = w.state.player;
  p.fx = 1; p.fy = 0;
  const wolf = makeWolf(p.x + 60, p.y);
  w.state.wolves.push(wolf);
  attackAt(w, p.x + 120, p.y);
  check('wolf ahead in range is hit', wolf.hp === WOLF.hp - PLAYER.attackDamage, `hp=${wolf.hp}`);
}
// 5. A drop is never collected in the very step it falls
{
  const w = createWorld(7, createRandom(7));
  w.state.time = 0.70 * DAY_LENGTH;
  const p = w.state.player;
  p.fx = 1; p.fy = 0;
  w.state.wolves.push(makeWolf(p.x, p.y));
  for (let i = 0; i < 200 && w.state.wolves.length > 0; i++) {
    w.step(STEP, { ...idle, attack: true, attackX: p.x, attackY: p.y }, false);
  }
  check('wolf on top of player dies', w.state.wolves.length === 0);
  check('drop exists right after the kill, not instantly collected', w.state.pickups.length === 1 && w.state.inv.meat === 0, `pickups=${w.state.pickups.length} meat=${w.state.inv.meat}`);
  w.step(STEP, idle, false);
  check('drop collected on the next step without moving', w.state.pickups.length === 0 && w.state.inv.meat === 2, `pickups=${w.state.pickups.length} meat=${w.state.inv.meat}`);
}
// 7. Gathering a node the player stands exactly on must not zero the facing
{
  const w = createWorld(7, createRandom(7));
  const p = w.state.player;
  const bush = w.state.nodes.find((n) => n.kind === 'bush');
  p.x = bush.x; p.y = bush.y;
  p.fx = 1; p.fy = 0;
  w.step(STEP, { ...idle, gather: true }, false);
  check('facing survives gathering a node underfoot', p.fx === 1 && p.fy === 0, `fx=${p.fx} fy=${p.fy}`);
  check('the node underfoot is still the gather target', p.gatherTarget === bush, `target=${p.gatherTarget && p.gatherTarget.kind}`);
}
// 6. Determinism: point-blank combat replays identically
{
  const run = () => {
    const w = createWorld(7, createRandom(7));
    w.state.time = 0.70 * DAY_LENGTH;
    const p = w.state.player;
    p.fx = 1; p.fy = 0;
    w.state.wolves.push(makeWolf(p.x, p.y));
    for (let i = 0; i < 120; i++) w.step(STEP, { ...idle, attack: true, attackX: p.x, attackY: p.y }, false);
    return JSON.stringify(w.state);
  };
  check('same seed + inputs = identical state in point-blank combat', run() === run());
}

console.log(fail === 0 ? 'ALL PASS' : `${fail} FAILURES`);
process.exit(fail === 0 ? 0 : 1);
