// Fake WebAudio: records every oscillator created and its base frequency.
const created = [];
class FakeOsc {
  constructor() {
    this.type = '';
    this.frequency = {
      setValueAtTime: (f) => { this.freq = f; created.push(f); },
      exponentialRampToValueAtTime: () => {},
    };
  }
  connect() {}
  start() {}
  stop() {}
}
class FakeGain {
  constructor() { this.gain = { setValueAtTime: () => {}, exponentialRampToValueAtTime: () => {} }; }
  connect() {}
}
class FakeAC {
  constructor() { this.state = 'running'; this.currentTime = 0; this.destination = {}; }
  createOscillator() { return new FakeOsc(); }
  createGain() { return new FakeGain(); }
  resume() {}
}
globalThis.window = { AudioContext: FakeAC };

const { createAudio } = await import('../game/src/audio.js');
const { createWorld, EVENT_STRIKE, EVENT_WOLF } = await import('../game/src/world.js');
import { createRandom } from '../game/src/random.js';
import { STEP, DAY_LENGTH } from '../game/src/config.js';

let fail = 0;
const check = (name, cond, extra = '') => { console.log(`${cond ? 'PASS' : 'FAIL'} ${name} ${extra}`); if (!cond) fail++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const audio = createAudio();
audio.setMuted(false);

// 1. All new methods exist
for (const m of ['gatherTick', 'swing', 'thud', 'kill', 'chop']) {
  check(`audio.${m} exists`, typeof audio[m] === 'function');
}
// 2. Gather ticks differ by resource (distinct base frequencies)
{
  const freqs = {};
  for (const r of ['wood', 'stone', 'berry', 'fiber', 'embercap']) {
    created.length = 0;
    audio.gatherTick(r);
    freqs[r] = created[0];
  }
  check('wood tick is the chop (180)', freqs.wood === 180, `wood=${freqs.wood}`);
  check('stone lower than wood', freqs.stone === 110, `stone=${freqs.stone}`);
  check('berry higher than fiber', freqs.berry > freqs.fiber, `berry=${freqs.berry} fiber=${freqs.fiber}`);
  check('embercap is a high chime', freqs.embercap === 880, `embercap=${freqs.embercap}`);
  check('all five ticks distinct', new Set(Object.values(freqs)).size === 5, JSON.stringify(freqs));
}
// 3. Swing, thud, kill each make sound; kill makes two notes
{
  created.length = 0; audio.swing();
  check('swing makes one sound', created.length === 1, `n=${created.length}`);
  created.length = 0; audio.thud();
  check('thud is low (100)', created.length === 1 && created[0] === 100, `freq=${created[0]}`);
  created.length = 0; audio.kill();
  await sleep(200);
  check('kill makes two notes', created.length === 2, `n=${created.length} freqs=${created}`);
  check('kill descends', created[0] === 220 && created[1] === 130, `freqs=${created}`);
}
// 4. Mute silences everything (the M key path)
{
  audio.setMuted(true);
  created.length = 0;
  audio.gatherTick('wood'); audio.swing(); audio.thud(); audio.kill();
  await sleep(200);
  check('muted: no sounds at all', created.length === 0, `n=${created.length}`);
  audio.setMuted(false);
}
// 5. World: a strike sets EVENT_STRIKE; a kill sets EVENT_WOLF
{
  const w = createWorld(7, createRandom(7));
  const p = w.state.player;
  p.spear = true;
  w.state.time = 0.75 * DAY_LENGTH;
  w.state.day = 1;
  w.state.wolves.push({ x: p.x + 60, y: p.y, hp: 30, damage: 8, radius: 14, speed: 165, alpha: false, attackCd: 0, flash: 0, hpT: 0, wx: 0, wy: 0 });
  const ev1 = w.step(STEP, { mx: 0, my: 0, gather: false, attack: true, attackX: p.x + 60, attackY: p.y, craft: null, eat: false }, false);
  check('EVENT_STRIKE fires on a hit', (ev1 & EVENT_STRIKE) !== 0);
  check('no EVENT_WOLF on a non-killing hit', (ev1 & EVENT_WOLF) === 0);
  let ev2 = 0;
  for (let i = 0; i < 600 && w.state.wolves.length > 0; i++) {
    ev2 = w.step(STEP, { mx: 0, my: 0, gather: false, attack: true, attackX: p.x + 60, attackY: p.y, craft: null, eat: false }, false);
    if (ev2 & EVENT_WOLF) break;
  }
  check('EVENT_WOLF fires on the killing hit', (ev2 & EVENT_WOLF) !== 0);
}
// 6. World: lastGather records the resource
{
  const w = createWorld(7, createRandom(7));
  const tree = w.state.nodes.find((n) => n.kind === 'tree');
  const p = w.state.player;
  p.x = tree.x - 20; p.y = tree.y;
  for (let i = 0; i < 200 && w.state.inv.wood === 0; i++) w.step(STEP, { mx: 0, my: 0, gather: true, attack: false, craft: null, eat: false }, false);
  check('lastGather is wood after gathering a tree', w.state.lastGather === 'wood', `lastGather=${w.state.lastGather}`);
}
// 7. Determinism with the new event/state fields
{
  const run = () => {
    const w = createWorld(7, createRandom(7));
    const tree = w.state.nodes.find((n) => n.kind === 'tree');
    const p = w.state.player;
    p.x = tree.x - 20; p.y = tree.y;
    for (let i = 0; i < 300; i++) w.step(STEP, { mx: 0, my: 0, gather: true, attack: false, craft: null, eat: false }, false);
    return JSON.stringify(w.state);
  };
  check('same seed + inputs = identical state with SFX fields', run() === run());
}

console.log(fail === 0 ? 'ALL PASS' : `${fail} FAILURES`);
process.exit(fail === 0 ? 0 : 1);
