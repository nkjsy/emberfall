// Node logic tests for the Emberfall round-3 changes: boars, campfire
// fuel, and the music module (with a fake AudioContext).
import { createWorld, EVENT_BOAR_HIT, EVENT_WOLF } from '../game/src/world.js';
import { createRandom } from '../game/src/random.js';
import { BOAR, CAMPFIRE, DAY_LENGTH, STEP, campfireLightRadius } from '../game/src/config.js';
import { createMusic } from '../game/src/music.js';
import fs from 'node:fs';

let fail = 0;
const check = (name, cond, extra = '') => {
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name} ${extra}`);
  if (!cond) fail += 1;
};
const baseInput = () => ({ mx: 0, my: 0, gather: false, attack: false, craft: null, feed: false, eat: false });
const stepN = (world, n, input) => {
  let events = 0;
  for (let i = 0; i < n; i += 1) events |= world.step(STEP, input || baseInput(), false);
  return events;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- boars ----------
{
  const w = createWorld(7, createRandom(7));
  const s = w.state;
  const p = s.player;
  check('reset spawns one boar near the centre', s.boars.length === 1
    && Math.hypot(s.boars[0].x - p.x, s.boars[0].y - p.y) < 500,
    `n=${s.boars.length} d=${Math.hypot(s.boars[0].x - p.x, s.boars[0].y - p.y).toFixed(0)}`);
  stepN(w, 60 * 30);
  check('day spawner tops boars up to 2', s.boars.length === 2, `n=${s.boars.length}`);
}

// flee: boar moves away from a close player
{
  const w = createWorld(7, createRandom(7));
  const s = w.state;
  const p = s.player;
  const b = s.boars[0];
  b.x = p.x + 100; b.y = p.y; b.wx = b.x; b.wy = b.y;
  const d0 = Math.hypot(b.x - p.x, b.y - p.y);
  stepN(w, 60);
  const d1 = Math.hypot(b.x - p.x, b.y - p.y);
  check('boar flees a close player', d1 > d0 + 80, `d ${d0.toFixed(0)} -> ${d1.toFixed(0)}`);
}

// cornered: close range turns the boar angry and it bumps the player
{
  const w = createWorld(7, createRandom(7));
  const s = w.state;
  const p = s.player;
  const b = s.boars[0];
  b.x = p.x + 50; b.y = p.y;
  p.hunger = 50; // below 60, so no health regen muddies the bump damage
  let hit = false;
  for (let i = 0; i < 120; i += 1) {
    const ev = w.step(STEP, baseInput(), false);
    if (ev & EVENT_BOAR_HIT) hit = true;
  }
  // One bump (6 damage), then the boar backs off instead of charging again.
  check('cornered boar charges and bumps once (EVENT_BOAR_HIT)', hit && Math.abs(p.hp - (100 - BOAR.damage)) < 0.01, `hp=${p.hp}`);
  check('boar backs off after the bump', b.angry === false);
}

// struck boar turns angry
{
  const w = createWorld(7, createRandom(7));
  const s = w.state;
  const p = s.player;
  const b = s.boars[0];
  b.x = p.x + 60; b.y = p.y;
  w.step(STEP, { ...baseInput(), attack: true, attackX: b.x, attackY: b.y }, false);
  check('struck boar turns angry and loses hp', b.angry === true && b.hp < BOAR.hp, `hp=${b.hp}`);
}

// killed boar drops 3 meat
{
  const w = createWorld(7, createRandom(7));
  const s = w.state;
  const p = s.player;
  const b = s.boars[0];
  b.x = p.x + 60; b.y = p.y;
  for (let round = 0; round < 10 && s.boars.length > 0; round += 1) {
    w.step(STEP, { ...baseInput(), attack: true, attackX: b.x, attackY: b.y }, false);
    stepN(w, 30);
  }
  check('boar dies from attacks', s.boars.length === 0, `left=${s.boars.length}`);
  // The boar charged to point-blank, so its meat may already be collected.
  check('boar drops 3 meat (on the ground or already picked up)',
    s.pickups.some((pk) => pk.kind === 'meat' && pk.n === 3) || s.inv.meat === 3,
    `pickups=${JSON.stringify(s.pickups)} inv.meat=${s.inv.meat}`);
  check('boar kill message says walk over it', s.messages.some((m) => m.text.includes('Boar down')));
  check('boarsSlain counts and scores', s.boarsSlain === 1 && w.score() >= 15, `score=${w.score()}`);
}

// boars bed down at night
{
  const w = createWorld(7, createRandom(7));
  const s = w.state;
  s.time = 0.60 * DAY_LENGTH; // dusk
  stepN(w, 60 * 10); // into the night
  check('boars despawn at night', s.boars.length === 0 && w.phase() === 'night', `n=${s.boars.length} phase=${w.phase()}`);
}

// boar hint
{
  const w = createWorld(7, createRandom(7));
  const s = w.state;
  const p = s.player;
  const b = s.boars[0];
  b.x = p.x + 200; b.y = p.y;
  stepN(w, 5);
  check('first boar nearby shows the hint once', s.messages.some((m) => m.text.includes('wild boar')), JSON.stringify(s.messages.map((m) => m.text)));
}

// creatures walk around the pond, not through it
{
  const w = createWorld(7, createRandom(7));
  const s = w.state;
  // Day, not dawn: wolves are cleared at dawn, so test them by day.
  s.time = 0.3 * DAY_LENGTH;
  const pond = s.pond;
  const inPond = (x, y) => {
    const qx = (x - pond.x) / (pond.rx - 10), qy = (y - pond.y) / (pond.ry - 10);
    return qx * qx + qy * qy < 1;
  };
  const wolf = { x: pond.x, y: pond.y, hp: 30, damage: 10, radius: 15, speed: 0, alpha: false, attackCd: 0, flash: 0, hpT: 0, wx: 0, wy: 0 };
  s.wolves.push(wolf);
  w.step(STEP, baseInput(), false);
  check('wolf is pushed out of the pond', !inPond(wolf.x, wolf.y), `at (${wolf.x.toFixed(0)}, ${wolf.y.toFixed(0)})`);
  const boar = { x: pond.x, y: pond.y, hp: 40, flash: 0, hpT: 0, attackCd: 0, wx: pond.x, wy: pond.y, retarget: 5, angry: false, angryT: 0, calmT: 0, fx: 1, fy: 0 };
  s.boars.push(boar);
  w.step(STEP, baseInput(), false);
  check('boar is pushed out of the pond', !inPond(boar.x, boar.y), `at (${boar.x.toFixed(0)}, ${boar.y.toFixed(0)})`);
}

// ---------- campfire fuel ----------
{
  const w = createWorld(7, createRandom(7));
  const s = w.state;
  const p = s.player;
  s.inv.wood = 10; s.inv.stone = 10;
  w.step(STEP, { ...baseInput(), craft: 'campfire' }, false);
  const fire = s.structures.find((st) => st.kind === 'campfire');
  // Same-step drain takes a hair off 60, so compare with tolerance.
  check('crafted campfire starts lit at ~60 fuel', !!fire && fire.lit === true && fire.fuel > 59 && fire.fuel <= 60, `fuel=${fire && fire.fuel}`);
  stepN(w, 60 * 46); // fuel 60 -> 14
  check('fuel drains ~1/s and warns below 15', fire.fuel < 15 && fire.fuel > 10 && fire.warned === true, `fuel=${fire.fuel.toFixed(1)}`);
  check('low-fuel warning shown', s.messages.some((m) => m.text.includes('dying')));
  // feed: stand by the fire, press F
  p.x = fire.x + 50; p.y = fire.y;
  const woodBefore = s.inv.wood;
  w.step(STEP, { ...baseInput(), feed: true }, false);
  check('F feeds +30 fuel for 1 wood', s.inv.wood === woodBefore - 1 && Math.abs(fire.fuel - 44) < 1.5, `fuel=${fire.fuel.toFixed(1)} wood=${s.inv.wood}`);
  // drain to empty, watching for the out message (messages expire in 4s)
  let sawOut = false;
  for (let i = 0; i < 60 * 60 && fire.lit; i += 1) {
    w.step(STEP, baseInput(), false);
    if (s.messages.some((m) => m.text.includes('went out'))) sawOut = true;
  }
  check('fire goes out at 0 fuel', fire.fuel === 0 && fire.lit === false, `fuel=${fire.fuel}`);
  check('out message shown', sawOut);
  w.step(STEP, { ...baseInput(), feed: true }, false);
  check('F relights an empty fire at ~30 fuel', fire.lit === true && fire.fuel > 29 && fire.fuel <= 30, `fuel=${fire.fuel}`);
  // no wood, no feed (same-step drain takes a hair, so use tolerance)
  s.inv.wood = 0;
  const fuelBefore = fire.fuel;
  w.step(STEP, { ...baseInput(), feed: true }, false);
  check('feeding with no wood changes nothing', Math.abs(fire.fuel - fuelBefore) < 0.05 && s.messages.some((m) => m.text.includes('Need wood')));
  // feeding a full fire spends no wood
  fire.fuel = CAMPFIRE.fuelMax;
  s.inv.wood = 3;
  w.step(STEP, { ...baseInput(), feed: true }, false);
  check('feeding a full fire spends no wood', s.inv.wood === 3, `wood=${s.inv.wood}`);
  check('feeding a full fire says so', s.messages.some((m) => m.text.includes('already full')));
}

// light radius scales with fuel
check('light radius 280 at full fuel', campfireLightRadius(100) === 280, `r=${campfireLightRadius(100)}`);
check('light radius 204 at 60 fuel', campfireLightRadius(60) === 204, `r=${campfireLightRadius(60)}`);
check('light radius 0 when out', campfireLightRadius(0) === 0);

// cooking needs a lit fire
{
  const mk = () => {
    const w = createWorld(7, createRandom(7));
    const s = w.state;
    s.inv.wood = 10; s.inv.stone = 10;
    w.step(STEP, { ...baseInput(), craft: 'campfire' }, false);
    return w;
  };
  const wLit = mk();
  const fireLit = wLit.state.structures[0];
  wLit.state.player.x = fireLit.x + 50; wLit.state.player.y = fireLit.y;
  wLit.state.player.hunger = 50; wLit.state.inv.meat = 1;
  wLit.step(STEP, { ...baseInput(), eat: true }, false);
  check('meat by a lit fire cooks (+35)', Math.abs(wLit.state.player.hunger - 85) < 0.01, `hunger=${wLit.state.player.hunger}`);
  const wOut = mk();
  const fireOut = wOut.state.structures[0];
  fireOut.fuel = 0; fireOut.lit = false;
  wOut.state.player.x = fireOut.x + 50; wOut.state.player.y = fireOut.y;
  wOut.state.player.hunger = 50; wOut.state.inv.meat = 1;
  wOut.step(STEP, { ...baseInput(), eat: true }, false);
  check('meat by an unlit fire is raw (+15)', Math.abs(wOut.state.player.hunger - 65) < 0.01, `hunger=${wOut.state.player.hunger}`);
}

// ---------- determinism ----------
{
  const script = [];
  for (let i = 0; i < 1200; i += 1) {
    script.push({
      ...baseInput(),
      mx: i % 3 === 0 ? 1 : 0,
      my: i % 5 === 0 ? -1 : 0,
      gather: i % 7 === 0,
      attack: i % 11 === 0,
      attackX: 1300, attackY: 700,
      craft: i === 100 ? 'campfire' : null,
      feed: i === 400,
      eat: i === 800,
    });
  }
  const run = () => {
    const w = createWorld(7, createRandom(7));
    for (const inp of script) w.step(STEP, inp, false);
    const s = w.state;
    return JSON.stringify({ p: s.player, boars: s.boars, wolves: s.wolves, st: s.structures, inv: s.inv, time: s.time, day: s.day });
  };
  check('same seed + same inputs = identical world (boars, fuel, all)', run() === run());
}

// ---------- music (fake AudioContext) ----------
{
  const oscInstances = [];
  const gainInstances = [];
  class FakeOsc {
    constructor() {
      this.type = '';
      this.frequency = { setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {} };
      this.started = false;
      oscInstances.push(this);
    }
    connect() {}
    start() { this.started = true; }
    stop() {}
  }
  class FakeGain {
    constructor() {
      this.gain = {
        value: 0,
        setValueAtTime(v) { this.value = v; },
        linearRampToValueAtTime() {},
        exponentialRampToValueAtTime() {},
      };
      gainInstances.push(this);
    }
    connect() {}
  }
  class FakeAC {
    constructor() {
      this.currentTime = 0;
      this.state = 'running';
      this.destination = {};
      this.suspended = false;
      this.resumed = false;
      FakeAC.instance = this;
    }
    createOscillator() { return new FakeOsc(); }
    createGain() { return new FakeGain(); }
    resume() { this.resumed = true; return Promise.resolve(); }
    suspend() { this.suspended = true; return Promise.resolve(); }
  }
  globalThis.window = { AudioContext: FakeAC };
  const music = createMusic();
  music.start();
  music.start(); // idempotent
  check('music start creates one AudioContext', !!FakeAC.instance);
  const master = gainInstances[gainInstances.length - 1];
  check('music master gain is quiet (0.05)', Math.abs(master.gain.value - 0.05) < 1e-9, `v=${master.gain.value}`);
  await sleep(1300);
  check('pad chords schedule oscillators', oscInstances.filter((o) => o.started).length >= 3, `started=${oscInstances.filter((o) => o.started).length}`);
  const before = oscInstances.length;
  music.update({ phase: 'night', wolfNear: true });
  check('wolf-near rising edge plays the motif', oscInstances.length === before + 2, `+${oscInstances.length - before}`);
  music.update({ phase: 'night', wolfNear: true });
  check('motif does not retrigger while the wolf stays near', oscInstances.length === before + 2);
  music.setMuted(true);
  check('mute silences the master gain', master.gain.value === 0);
  music.setMuted(false);
  check('unmute restores the master gain', Math.abs(master.gain.value - 0.05) < 1e-9);
  music.setPaused(true);
  check('pause suspends the context', FakeAC.instance.suspended === true);
  music.setPaused(false);
  check('resume resumes the context', FakeAC.instance.resumed === true);
  music.stop();
  const src = fs.readFileSync(new URL('../game/src/music.js', import.meta.url), 'utf8');
  check('music module never imports world/config', !/from '\.\/(world|config)/.test(src));
}

console.log(fail === 0 ? 'ALL PASS' : `${fail} FAILURES`);
process.exit(fail === 0 ? 0 : 1);
