import { createWorld } from '../game/src/world.js';
import { createRandom } from '../game/src/random.js';
import { DAY_LENGTH, STEP, WOLF } from '../game/src/config.js';

const world = createWorld(1234, createRandom(1234));
const s = world.state;
const msgs = () => s.messages.map(m => m.text);
let fail = 0;
const check = (name, cond, extra='') => { console.log(`${cond ? 'PASS' : 'FAIL'} ${name} ${extra}`); if (!cond) fail++; };

// --- night, wolf next to player, attack until dead ---
s.time = 0.70 * DAY_LENGTH; // night
const p = s.player;
s.wolves.push({ x: p.x + 60, y: p.y, hp: WOLF.hp, damage: WOLF.damage, radius: WOLF.radius, speed: WOLF.speed, alpha: false, attackCd: 0, flash: 0, hpT: 0, wx: 0, wy: 0 });
for (let i = 0; i < 400 && s.wolves.length > 0; i++) {
  world.step(STEP, { mx: 0, my: 0, gather: false, attack: true, attackX: p.x + 60, attackY: p.y, craft: null, eat: false }, false);
}
check('wolf dies from attacks', s.wolves.length === 0);
check('meat pickup dropped', s.pickups.length === 1 && s.pickups[0].kind === 'meat' && s.pickups[0].n === 2, JSON.stringify(s.pickups));
check('drop has finite coordinates', Number.isFinite(s.pickups[0].x) && Number.isFinite(s.pickups[0].y), JSON.stringify(s.pickups));
check('kill message says walk over it', msgs().some(m => m.includes('Walk over it to pick it up')), JSON.stringify(msgs()));
check('no +2 meat lie before pickup', s.inv.meat === 0, `meat=${s.inv.meat}`);

// --- walk onto the drop ---
p.x = s.pickups[0].x; p.y = s.pickups[0].y;
world.step(STEP, { mx: 0, my: 0, gather: false, attack: false, craft: null, eat: false }, false);
check('meat collected on walk-over', s.inv.meat === 2, `meat=${s.inv.meat}`);
check('pickup message explains Q + campfire', msgs().some(m => m.includes('press Q to eat') && m.includes('+35')), JSON.stringify(msgs()));

// --- first-wolf hint on spawn ---
const w2 = createWorld(99, createRandom(99));
w2.state.time = 0.70 * DAY_LENGTH;
w2.state.spawnTimer = 0;
// force spawn: step until a wolf appears (spawn needs dist>480, edges random)
for (let i = 0; i < 60 * 30 && w2.state.wolves.length === 0; i++) {
  w2.step(STEP, { mx: 0, my: 0, gather: false, attack: false, craft: null, eat: false }, false);
}
check('wolf spawns at night', w2.state.wolves.length > 0);
check('first-wolf hint shown once', w2.state.messages.some(m => m.text.includes('wolves drop meat')), JSON.stringify(w2.state.messages.map(m=>m.text)));
check('hint flag set', w2.state.wolfHintShown === true);
const hintCount = w2.state.messages.filter(m => m.text.includes('wolves drop meat')).length;
check('hint appears exactly once in queue', hintCount === 1, `count=${hintCount}`);

console.log(fail === 0 ? 'ALL PASS' : `${fail} FAILURES`);
process.exit(fail === 0 ? 0 : 1);
