// Emberfall's rules and state, with no drawing and no browser in it: the
// survivor, the seeded world (trees, rocks, berry bushes, grass), the
// structures they build, the wolves that hunt at night, hunger and health,
// the day/night clock and the score. step() advances one fixed step and
// returns what happened as bit flags, so the caller can react (sounds,
// announcements) without the world knowing about screens or sound. Every
// random choice goes through the seeded generator, so the same seed always
// plays the same world — that is what makes the screenshot scenes repeatable.

import {
  ALPHA, BOAR, CAMPFIRE, CAMPFIRE_LIGHT, CRAFT, DAY_LENGTH, EAT_BERRY, EAT_MEAT, EAT_MEAT_COOKED,
  GARDEN, NIGHT, PHASE, PLAYER, RAIN, SCORE, SPEAR, TORCH_LIGHT, WARMTH, WOLF, WORLD,
} from './config.js';
import { createRandom } from './random.js';

export const KIND_TREE = 'tree';
export const KIND_ROCK = 'rock';
export const KIND_BUSH = 'bush';
export const KIND_GRASS = 'grass';
export const KIND_EMBERCAP = 'embercap';

export const EVENT_HIT = 1;
export const EVENT_GATHER = 2;
export const EVENT_OVER = 4;
export const EVENT_CRAFT = 8;
export const EVENT_WOLF = 16;
export const EVENT_EAT = 32;
/** A boar's charge bumped the player. */
export const EVENT_BOAR_HIT = 64;
/** The rescue dawn arrived with the beacon lit: the run is won. */
export const EVENT_WIN = 128;
/** The player's strike connected with a wolf or boar. */
export const EVENT_STRIKE = 256;

const NODE_DEFS = {
  [KIND_TREE]: { amount: 4, radius: 26, resource: 'wood', name: 'tree' },
  [KIND_ROCK]: { amount: 3, radius: 24, resource: 'stone', name: 'rock' },
  [KIND_BUSH]: { amount: 3, radius: 22, resource: 'berry', name: 'berry bush' },
  [KIND_GRASS]: { amount: 2, radius: 16, resource: 'fiber', name: 'grass' },
  // One cap per node, eaten on the spot — never stocked, never trivial.
  [KIND_EMBERCAP]: { amount: 1, radius: 14, resource: 'embercap', name: 'embercap' },
};

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function createWorld(seed, random) {
  let rng = random;
  const state = {
    player: null,
    inv: null,
    nodes: [],
    structures: [],
    wolves: [],
    boars: [],
    pickups: [],
    decor: [],
    pond: null,
    time: 0,
    day: 1,
    gathered: 0,
    built: 0,
    wolvesSlain: 0,
    boarsSlain: 0,
    alphasSlain: 0,
    embercapsEaten: 0,
    embercapHintShown: false,
    over: false,
    /** True once the rescue dawn has been survived with the beacon lit. */
    won: false,
    /** The beacon is lit and rescue is coming. */
    beaconLit: false,
    /** The day whose dawn brings the rescue. */
    rescueDay: 0,
    messages: [],
    /** Transient floating texts (+1 wood, -16, ...). Visual only. */
    floaters: [],
    /** Resource of the most recent gather, for the gather-tick sound. */
    lastGather: '',
    spawnTimer: 0,
    boarTimer: 0,
    /** The day an Alpha already spawned for (one Alpha per night). */
    alphaSpawnedDay: 0,
    lastPhase: 'dawn',
    wolfHintShown: false,
    boarHintShown: false,
    warmHintShown: false,
    /** Seeded storm schedule: { day, start } with start as a time-of-day
     * fraction. Day 1 always storms at 0.38, so the dusk frame is rainy. */
    storms: [],
    raining: false,
  };

  function say(text) {
    state.messages.push({ text, ttl: 4 });
    if (state.messages.length > 4) state.messages.shift();
  }

  /** Floating combat/gather text: bright, short-lived, no gameplay effect. */
  const FLOAT_COLOR = {
    wood: '#e8b07a', stone: '#e8ecf2', berry: '#ff7a8a', fiber: '#e6e86a', meat: '#e8b64c', embercap: '#c9a2ff',
  };

  /** Push a transient floating text at a world position. */
  function floatText(x, y, text, color, ttl = 0.9) {
    state.floaters.push({ x, y, text, color, ttl, maxTtl: ttl });
  }

  function scatter(count, minGap, avoidPond, avoidSpawn) {
    const placed = [];
    let guard = 0;
    while (placed.length < count && guard < count * 40) {
      guard += 1;
      const x = 90 + rng() * (WORLD.width - 180);
      const y = 90 + rng() * (WORLD.height - 180);
      if (avoidSpawn && dist(x, y, WORLD.width / 2, WORLD.height / 2) < 220) continue;
      if (avoidPond && state.pond) {
        const px = (x - state.pond.x) / (state.pond.rx + 60);
        const py = (y - state.pond.y) / (state.pond.ry + 60);
        if (px * px + py * py < 1) continue;
      }
      let ok = true;
      for (const p of placed) {
        if (dist(x, y, p.x, p.y) < minGap) { ok = false; break; }
      }
      if (ok) placed.push({ x, y });
    }
    return placed;
  }

  function reset() {
    rng = createRandom(seed);
    state.pond = { x: WORLD.width * 0.24, y: WORLD.height * 0.3, rx: 250, ry: 140 };
    state.player = {
      x: WORLD.width / 2, y: WORLD.height / 2, fx: 0, fy: -1,
      hp: PLAYER.hpMax, hunger: PLAYER.hungerMax, warmth: WARMTH.max, invuln: 0,
      torch: false, spear: false, attackCd: 0, swing: 0,
      gatherTarget: null, gatherProgress: 0, craftCd: 0,
    };
    state.inv = { wood: 0, stone: 0, berry: 0, fiber: 0, meat: 0 };
    state.nodes = [];
    const kinds = [
      [KIND_TREE, 30, 110], [KIND_ROCK, 16, 130],
      [KIND_BUSH, 14, 150], [KIND_GRASS, 22, 90],
      // Sparse and kept away from the spawn — leaving the fire for one
      // at night is meant to feel like a small expedition.
      [KIND_EMBERCAP, 10, 220],
    ];
    for (const [kind, count, gap] of kinds) {
      for (const p of scatter(count, gap, true, true)) {
        const def = NODE_DEFS[kind];
        state.nodes.push({
          kind, x: p.x, y: p.y, amount: def.amount, max: def.amount,
          radius: def.radius, regrow: 0, sway: rng() * Math.PI * 2,
        });
      }
    }
    state.structures = [];
    state.wolves = [];
    state.boars = [];
    state.pickups = [];
    state.decor = [];
    for (const p of scatter(190, 60, true, false)) {
      state.decor.push({ kind: 'tuft', x: p.x, y: p.y, s: 0.6 + rng() * 0.8 });
    }
    for (const p of scatter(80, 90, true, false)) {
      state.decor.push({ kind: 'flower', x: p.x, y: p.y, c: ['#e8e06a', '#d96a8a', '#f2f0e4'][Math.floor(rng() * 3)] });
    }
    for (const p of scatter(36, 200, true, false)) {
      state.decor.push({ kind: 'patch', x: p.x, y: p.y, r: 42 + rng() * 68, light: rng() < 0.5 });
    }
    for (const p of scatter(18, 160, true, true)) {
      state.decor.push({ kind: 'dirt', x: p.x, y: p.y, r: 26 + rng() * 42 });
    }
    state.time = 0;
    state.day = 1;
    state.gathered = 0;
    state.built = 0;
    state.wolvesSlain = 0;
    state.boarsSlain = 0;
    state.alphasSlain = 0;
    state.embercapsEaten = 0;
    state.embercapHintShown = false;
    state.over = false;
    state.won = false;
    state.beaconLit = false;
    state.rescueDay = 0;
    state.messages = [];
    state.floaters = [];
    state.lastGather = '';
    state.spawnTimer = 6;
    state.boarTimer = 8;
    state.alphaSpawnedDay = 0;
    state.lastPhase = 'dawn';
    state.wolfHintShown = false;
    state.boarHintShown = false;
    state.warmHintShown = false;
    // Storms on a seeded schedule of their own, so the main rng stream —
    // and the world's layout — never shifts. Day 1 always storms at
    // timeOfDay 0.38; later days roll 50%, always ending before night.
    const stormRng = createRandom((seed ^ 0x9e3779b9) >>> 0);
    state.storms = [{ day: 1, start: 0.38 }];
    for (let d = 2; d <= 10; d += 1) {
      if (stormRng() < 0.5) state.storms.push({ day: d, start: 0.15 + stormRng() * 0.23 });
    }
    state.raining = false;
    // One boar starts in the central meadow, a fixed offset from the
    // player, so the daytime valley is never empty of them.
    state.boars.push(makeBoar(
      clamp(state.player.x + 300, 60, WORLD.width - 60),
      clamp(state.player.y + 180, 60, WORLD.height - 60),
    ));
    say('Day 1 — gather wood and stone, build a campfire before dark.');
  }

  function makeBoar(x, y) {
    return {
      x, y, hp: BOAR.hp, flash: 0, hpT: 0, attackCd: 0,
      wx: x, wy: y, retarget: 2 + rng() * 3,
      angry: false, angryT: 0, calmT: 0, fx: 1, fy: 0,
    };
  }

  /** One more daytime boar, a few hundred paces from the player, never in
   * the pond. All randomness comes from the seeded generator. */
  function spawnBoar(px, py) {
    for (let tries = 0; tries < 5; tries += 1) {
      const a = rng() * Math.PI * 2;
      const r = 380 + rng() * 300;
      const x = clamp(px + Math.cos(a) * r, 60, WORLD.width - 60);
      const y = clamp(py + Math.sin(a) * r, 60, WORLD.height - 60);
      if (state.pond) {
        const qx = (x - state.pond.x) / (state.pond.rx + 40);
        const qy = (y - state.pond.y) / (state.pond.ry + 40);
        if (qx * qx + qy * qy < 1) continue;
      }
      state.boars.push(makeBoar(x, y));
      return;
    }
  }

  function timeOfDay() {
    return (state.time % DAY_LENGTH) / DAY_LENGTH;
  }

  function phase() {
    const t = timeOfDay();
    if (t < PHASE.dawnEnd) return 'dawn';
    if (t < PHASE.dayEnd) return 'day';
    if (t < PHASE.duskEnd) return 'dusk';
    if (t < PHASE.nightEnd) return 'night';
    return 'dawn';
  }

  /** 1 in full daylight, 0 in the deep of night. */
  function lightLevel() {
    const t = timeOfDay();
    if (t < PHASE.dawnEnd) return 0.45 + 0.55 * (t / PHASE.dawnEnd);
    if (t < PHASE.dayEnd) return 1;
    if (t < PHASE.duskEnd) return 1 - 0.85 * ((t - PHASE.dayEnd) / (PHASE.duskEnd - PHASE.dayEnd));
    if (t < PHASE.nightEnd) return 0.15;
    return 0.15 + 0.85 * ((t - PHASE.nightEnd) / (1 - PHASE.nightEnd)) * 0.5;
  }

  function score() {
    return (state.day - 1) * SCORE.perDay + state.gathered * SCORE.perGather
      + state.built * SCORE.perBuild + state.wolvesSlain * SCORE.perWolf
      + state.boarsSlain * SCORE.perBoar + state.alphasSlain * SCORE.perAlpha
      + state.embercapsEaten * SCORE.perEmbercap;
  }

  function nearestNode(x, y, maxDist, accept = null) {
    let best = null;
    let bestD = maxDist;
    for (const n of state.nodes) {
      if (n.amount <= 0) continue;
      if (accept && !accept(n)) continue;
      const d = dist(x, y, n.x, n.y);
      if (d < bestD) { bestD = d; best = n; }
    }
    return best;
  }

  /** The nearest garden plot that still has berries to pick. */
  function nearestGarden(x, y, maxDist) {
    let best = null;
    let bestD = maxDist;
    for (const s of state.structures) {
      if (s.kind !== 'garden' || s.berries <= 0) continue;
      const d = dist(x, y, s.x, s.y);
      if (d < bestD) { bestD = d; best = s; }
    }
    return best;
  }

  function nearestWolf(x, y, maxDist) {
    let best = null;
    let bestD = maxDist;
    for (const w of state.wolves) {
      const d = dist(x, y, w.x, w.y);
      if (d < bestD) { bestD = d; best = w; }
    }
    return best;
  }

  function nearestBoar(x, y, maxDist) {
    let best = null;
    let bestD = maxDist;
    for (const b of state.boars) {
      const d = dist(x, y, b.x, b.y);
      if (d < bestD) { bestD = d; best = b; }
    }
    return best;
  }

  /** Only a lit campfire counts: an unlit ring of stones gives no light,
   * no ward and no cooking. */
  function nearCampfire(x, y, radius) {
    for (const s of state.structures) {
      if (s.kind === 'campfire' && s.lit && dist(x, y, s.x, s.y) < radius) return true;
    }
    return false;
  }

  function pushOutCircle(obj, cx, cy, radius) {
    const d = dist(obj.x, obj.y, cx, cy);
    const min = radius + PLAYER.radius;
    if (d > 0.001 && d < min) {
      const push = (min - d) / d;
      obj.x += (obj.x - cx) * push;
      obj.y += (obj.y - cy) * push;
    }
  }

  /** Keep a creature out of the pond, the way the player is kept out:
   * wolves and boars must walk around the water, not through it. */
  function pushOutPond(obj) {
    if (!state.pond) return;
    const px = (obj.x - state.pond.x) / (state.pond.rx - 10);
    const py = (obj.y - state.pond.y) / (state.pond.ry - 10);
    if (px * px + py * py < 1) {
      const a = Math.atan2(obj.y - state.pond.y, obj.x - state.pond.x);
      obj.x = state.pond.x + Math.cos(a) * (state.pond.rx - 8);
      obj.y = state.pond.y + Math.sin(a) * (state.pond.ry - 8);
    }
  }

  /** Face a point, unless it is exactly here: a zero facing would make
   * every later keyboard strike miss, and would plant structures on
   * top of the player. */
  function faceToward(tx, ty) {
    const p = state.player;
    const d = dist(p.x, p.y, tx, ty);
    if (d > 0.01) {
      p.fx = (tx - p.x) / d;
      p.fy = (ty - p.y) / d;
    }
  }

  function step(dt, input, harmless) {
    let events = 0;
    const p = state.player;
    if (state.over) return events;
    state.time += dt;
    const day = Math.floor(state.time / DAY_LENGTH) + 1;
    if (day !== state.day) {
      state.day = day;
      if (state.beaconLit && day >= state.rescueDay) {
        // The rescue dawn: the run is won, not lost.
        state.won = true;
        state.over = true;
        say('Rescue! You survived until dawn — you win!');
        return events | EVENT_WIN;
      }
      say(`Day ${day} — you survived the night.`);
    }
    const ph = phase();
    if (ph !== state.lastPhase) {
      state.lastPhase = ph;
      if (ph === 'dusk') say('Dusk — night is coming. Get to your campfire.');
      if (ph === 'night') {
        say('Night — wolves are hunting.');
        // Boars bed down at night: the dark belongs to the wolves.
        state.boars = [];
      }
    }
    // --- rain ---
    // Storms run on the seeded schedule; rain doubles how fast a fire
    // burns its fuel. Announced once when a storm rolls in.
    const tod = timeOfDay();
    const inStorm = state.storms.some((st) => st.day === state.day
      && tod >= st.start && tod < st.start + RAIN.duration / DAY_LENGTH);
    if (inStorm && !state.raining) say('Rain — a storm! It burns your firewood twice as fast.');
    state.raining = inStorm;
    for (const m of state.messages) m.ttl -= dt;
    state.messages = state.messages.filter((m) => m.ttl > 0);
    for (const f of state.floaters) f.ttl -= dt;
    state.floaters = state.floaters.filter((f) => f.ttl > 0);

    // --- hunger, health ---
    if (!harmless) {
      p.hunger = Math.max(0, p.hunger - PLAYER.hungerDrain * dt);
      if (p.hunger <= 0) {
        p.hp -= PLAYER.starveDamage * dt;
        if (p.hp <= 0) {
          p.hp = 0;
          state.over = true;
          return events | EVENT_OVER;
        }
      } else if (p.hunger > 60 && p.hp < PLAYER.hpMax && p.warmth > 0) {
        // No recovering while frozen: the cold comes first.
        p.hp = Math.min(PLAYER.hpMax, p.hp + PLAYER.regen * dt);
      }
    }
    // --- warmth ---
    // Night cold: drains away from firelight, slower with a torch,
    // refills fast by a lit campfire and slowly by day. At zero the
    // cold drains health like starving does.
    if (!harmless) {
      if (ph === 'night') {
        if (nearCampfire(p.x, p.y, CAMPFIRE_LIGHT)) {
          p.warmth = Math.min(WARMTH.max, p.warmth + WARMTH.fireRegen * dt);
        } else if (p.torch) {
          p.warmth = Math.max(0, p.warmth - WARMTH.torchDrain * dt);
        } else {
          p.warmth = Math.max(0, p.warmth - WARMTH.nightDrain * dt);
        }
      } else {
        p.warmth = Math.min(WARMTH.max, p.warmth + WARMTH.dayRegen * dt);
      }
      if (p.warmth < WARMTH.warnAt && !state.warmHintShown) {
        state.warmHintShown = true;
        say('You are freezing — get to your campfire!');
      }
      if (p.warmth > 50) state.warmHintShown = false;
      if (p.warmth <= 0) {
        p.hp -= WARMTH.freezeDamage * dt;
        if (p.hp <= 0) {
          p.hp = 0;
          state.over = true;
          return events | EVENT_OVER;
        }
      }
    }
    if (p.invuln > 0) p.invuln = Math.max(0, p.invuln - dt);
    if (p.attackCd > 0) p.attackCd = Math.max(0, p.attackCd - dt);
    if (p.swing > 0) p.swing = Math.max(0, p.swing - dt * 3);
    if (p.craftCd > 0) p.craftCd = Math.max(0, p.craftCd - dt);

    // --- movement ---
    const mx = input.mx || 0;
    const my = input.my || 0;
    const len = Math.hypot(mx, my);
    if (len > 0.01) {
      const nx = mx / (len > 1 ? len : 1);
      const ny = my / (len > 1 ? len : 1);
      p.x += nx * PLAYER.speed * dt;
      p.y += ny * PLAYER.speed * dt;
      p.fx = nx;
      p.fy = ny;
    }
    p.x = clamp(p.x, 24, WORLD.width - 24);
    p.y = clamp(p.y, 24, WORLD.height - 24);
    for (const n of state.nodes) {
      if (n.kind === KIND_TREE || n.kind === KIND_ROCK) {
        pushOutCircle(p, n.x, n.y, n.radius * 0.8);
      }
    }
    for (const s of state.structures) {
      if (s.kind === 'campfire' || s.kind === 'beacon') pushOutCircle(p, s.x, s.y, 20);
    }
    if (state.pond) {
      const px = (p.x - state.pond.x) / (state.pond.rx - 10);
      const py = (p.y - state.pond.y) / (state.pond.ry - 10);
      if (px * px + py * py < 1) {
        const a = Math.atan2(p.y - state.pond.y, p.x - state.pond.x);
        p.x = state.pond.x + Math.cos(a) * (state.pond.rx - 8);
        p.y = state.pond.y + Math.sin(a) * (state.pond.ry - 8);
      }
    }

    // --- gathering ---
    if (input.gather && !harmless) {
      // At night a glowing cap in range is what the player is out for:
      // it is tiny, and the nearest-node rule would hand E to a nearer
      // bush instead, so a cap wins the gather at night.
      let target = null;
      if (phase() === 'night') target = nearestNode(p.x, p.y, PLAYER.gatherRange, (n) => n.kind === KIND_EMBERCAP);
      if (!target) target = nearestNode(p.x, p.y, PLAYER.gatherRange);
      if (target && target.kind === KIND_EMBERCAP && phase() !== 'night') {
        // A cap cannot be gathered by day — say so once, then gather
        // the node behind it instead of standing idle.
        if (!state.embercapHintShown) {
          state.embercapHintShown = true;
          say('Embercaps glow at night — gather them after dark.');
        }
        target = nearestNode(p.x, p.y, PLAYER.gatherRange, (n) => n.kind !== KIND_EMBERCAP);
      }
      if (target) {
        if (p.gatherTarget !== target) {
          p.gatherTarget = target;
          p.gatherProgress = 0;
        }
        p.gatherProgress += dt / PLAYER.gatherTime;
        faceToward(target.x, target.y);
        if (p.gatherProgress >= 1) {
          p.gatherProgress = 0;
          target.amount -= 1;
          const resource = NODE_DEFS[target.kind].resource;
          state.lastGather = resource;
          if (resource === 'embercap') {
            // Eaten on the spot: a little hunger now, a little score.
            p.hunger = Math.min(PLAYER.hungerMax, p.hunger + 12);
            state.embercapsEaten += 1;
            floatText(target.x, target.y - 22, '+12 hunger', FLOAT_COLOR.embercap);
          } else {
            state.inv[resource] += 1;
            floatText(target.x, target.y - 22, `+1 ${resource}`, FLOAT_COLOR[resource]);
          }
          state.gathered += 1;
          events |= EVENT_GATHER;
          if (target.amount <= 0) target.regrow = 45;
        }
      } else {
        // A planted garden is gathered the same way as a wild bush, one
        // berry at a time — but only while it still has berries.
        const garden = nearestGarden(p.x, p.y, PLAYER.gatherRange);
        if (garden) {
          if (p.gatherTarget !== garden) {
            p.gatherTarget = garden;
            p.gatherProgress = 0;
          }
          p.gatherProgress += dt / PLAYER.gatherTime;
          faceToward(garden.x, garden.y);
          if (p.gatherProgress >= 1) {
            p.gatherProgress = 0;
            garden.berries -= 1;
            if (garden.berries < GARDEN.maxBerries && garden.regrow <= 0) garden.regrow = GARDEN.regrowTime;
            state.inv.berry += 1;
            state.lastGather = 'berry';
            state.gathered += 1;
            floatText(garden.x, garden.y - 22, '+1 berry', FLOAT_COLOR.berry);
            events |= EVENT_GATHER;
          }
        } else {
          p.gatherTarget = null;
          p.gatherProgress = 0;
        }
      }
    } else {
      p.gatherTarget = null;
      p.gatherProgress = 0;
    }
    for (const n of state.nodes) {
      if (n.amount <= 0 && n.regrow > 0) {
        n.regrow -= dt;
        if (n.regrow <= 0) n.amount = n.max;
      }
    }
    // Garden berries grow back one at a time, in daylight only — plants
    // need sun, and the night stays hungry.
    for (const st of state.structures) {
      if (st.kind === 'garden' && st.berries < GARDEN.maxBerries && ph !== 'night') {
        st.regrow -= dt;
        if (st.regrow <= 0) {
          st.berries += 1;
          st.regrow = GARDEN.regrowTime;
        }
      }
    }

    // --- attack ---
    if (input.attack && p.attackCd <= 0 && !harmless) {
      p.attackCd = PLAYER.attackCooldown;
      p.swing = 1;
      const range = p.spear ? SPEAR.range : PLAYER.attackRange;
      const damage = p.spear ? SPEAR.damage : PLAYER.attackDamage;
      const ax = input.attackX ?? p.x + p.fx * range;
      const ay = input.attackY ?? p.y + p.fy * range;
      faceToward(ax, ay);
      const targets = [];
      for (const w of state.wolves) targets.push({ c: w, kind: 'wolf' });
      for (const b of state.boars) targets.push({ c: b, kind: 'boar' });
      for (const { c, kind } of targets) {
        const radius = kind === 'wolf' ? (c.alpha ? ALPHA.radius : WOLF.radius) : BOAR.radius;
        const d = dist(p.x, p.y, c.x, c.y);
        if (d > range + radius) continue;
        // At point-blank range the direction to the foe is meaningless
        // (it is on top of the player), so the facing check must not
        // fail the strike there — that is exactly when the player
        // needs it most.
        const dot = d < 1 ? 1 : ((c.x - p.x) * p.fx + (c.y - p.y) * p.fy) / d;
        if (dot < 0.2) continue;
        c.hp -= damage;
        c.flash = 0.15;
        c.hpT = 0.9;
        events |= EVENT_STRIKE;
        floatText(c.x, c.y - 34, `-${damage}`, '#ffd34d', 0.7);
        c.x += p.fx * 26;
        c.y += p.fy * 26;
        // A struck boar turns and charges.
        if (kind === 'boar') { c.angry = true; c.angryT = 3; }
        if (c.hp <= 0) {
          c.dead = true;
          if (kind === 'wolf') {
            if (c.alpha) {
              state.alphasSlain += 1;
              state.pickups.push({ kind: 'meat', x: c.x, y: c.y, n: ALPHA.meatDrop, fresh: true });
              say('Alpha down — 4 meat dropped! Walk over it to pick it up.');
            } else {
              state.wolvesSlain += 1;
              state.pickups.push({ kind: 'meat', x: c.x, y: c.y, n: WOLF.meatDrop, fresh: true });
              say('Wolf driven off — meat dropped! Walk over it to pick it up.');
            }
          } else {
            state.boarsSlain += 1;
            state.pickups.push({ kind: 'meat', x: c.x, y: c.y, n: BOAR.meatDrop, fresh: true });
            say('Boar down — meat dropped! Walk over it to pick it up.');
          }
          events |= EVENT_WOLF;
        }
      }
    }
    state.wolves = state.wolves.filter((w) => !w.dead);
    state.boars = state.boars.filter((b) => !b.dead);

    // --- crafting ---
    if (input.craft && p.craftCd <= 0 && !harmless) {
      const recipe = CRAFT[input.craft];
      if (recipe) {
        const affords = Object.entries(recipe)
          .filter(([k]) => k !== 'key' && k !== 'name')
          .every(([k, v]) => state.inv[k] >= v);
        if (affords) {
          for (const [k, v] of Object.entries(recipe)) {
            if (k !== 'key' && k !== 'name') state.inv[k] -= v;
          }
          p.craftCd = 0.5;
          state.built += 1;
          events |= EVENT_CRAFT;
          if (input.craft === 'campfire') {
            state.structures.push({
              kind: 'campfire', x: p.x + p.fx * 56, y: p.y + p.fy * 56,
              lit: true, fuel: CAMPFIRE.fuelStart, warned: false,
            });
            say('Campfire built — its light keeps wolves away. Feed it wood (F).');
          } else if (input.craft === 'wall') {
            // Walls go to the player's side (perpendicular to facing), so
            // they never land on top of the campfire in front of them.
            const count = state.structures.filter((st) => st.kind === 'wall').length;
            const side = count % 2 === 0 ? 1 : -1;
            const wx = p.x + -p.fy * side * 64;
            const wy = p.y + p.fx * side * 64;
            state.structures.push({ kind: 'wall', x: wx, y: wy });
            say('Wooden wall raised.');
          } else if (input.craft === 'torch') {
            p.torch = true;
            say('Torch lit — you carry light now.');
          } else if (input.craft === 'spear') {
            p.spear = true;
            say('Spear crafted — your strikes hit harder and further.');
          } else if (input.craft === 'beacon') {
            // A rescue beacon: tall, bright, and a promise. Lit before
            // nightfall, rescue comes at the next dawn; lit at night,
            // it comes at the dawn after that — a full night must be
            // survived either way. The first beacon starts the rescue
            // clock; a second one must not push the rescue back a day.
            state.structures.push({ kind: 'beacon', x: p.x + p.fx * 56, y: p.y + p.fy * 56, lit: true });
            if (!state.beaconLit) {
              state.beaconLit = true;
              state.rescueDay = timeOfDay() < PHASE.duskEnd ? state.day + 1 : state.day + 2;
              say(state.rescueDay === state.day + 1
                ? 'Beacon lit — rescue comes at dawn. Survive the night!'
                : 'Beacon lit — rescue comes at the dawn after next. Hold out!');
            } else {
              say('Another beacon — rescue is already coming. Hold out!');
            }
          } else if (input.craft === 'garden') {
            // A planted plot: two berries to start, more growing back in
            // daylight. Food by the fire — but it never outruns hunger.
            state.structures.push({
              kind: 'garden', x: p.x + p.fx * 56, y: p.y + p.fy * 56,
              berries: GARDEN.startBerries, regrow: GARDEN.regrowTime,
            });
            say('Garden planted — berries regrow here in daylight.');
          }
        } else {
          say(`Need ${Object.entries(recipe).filter(([k]) => k !== 'key' && k !== 'name').map(([k, v]) => `${v} ${k}`).join(', ')} for a ${recipe.name}.`);
          p.craftCd = 0.5;
        }
      }
    }

    // --- feeding the campfire ---
    // F near a fire spends 1 wood for +30 fuel; near an unlit fire it
    // relights it at 30 fuel. No fire nearby, nothing happens.
    if (input.feed && !harmless) {
      let fire = null;
      let bestD = CAMPFIRE.feedRange;
      for (const s of state.structures) {
        if (s.kind !== 'campfire') continue;
        const d = dist(p.x, p.y, s.x, s.y);
        if (d < bestD) { bestD = d; fire = s; }
      }
      if (fire) {
        if (fire.lit && fire.fuel >= CAMPFIRE.fuelMax) {
          // A full fire eats the wood for nothing: say so, spend nothing.
          say('The campfire is already full of fuel.');
        } else if (state.inv.wood >= 1) {
          state.inv.wood -= 1;
          if (fire.lit) {
            fire.fuel = Math.min(CAMPFIRE.fuelMax, fire.fuel + CAMPFIRE.feedFuel);
            say('Fed the campfire (+30 fuel).');
          } else {
            fire.fuel = CAMPFIRE.relightFuel;
            fire.lit = true;
            fire.warned = false;
            say('Campfire relit — its light keeps wolves away.');
          }
          events |= EVENT_CRAFT;
        } else {
          say(fire.lit ? 'Need wood to feed the campfire.' : 'Need wood to relight the campfire.');
        }
      }
    }

    // --- eating ---
    if (input.eat && !harmless) {
      if (state.inv.berry > 0) {
        state.inv.berry -= 1;
        p.hunger = Math.min(PLAYER.hungerMax, p.hunger + EAT_BERRY);
        events |= EVENT_EAT;
      } else if (state.inv.meat > 0) {
        state.inv.meat -= 1;
        const cooked = nearCampfire(p.x, p.y, CAMPFIRE_LIGHT * 0.7);
        p.hunger = Math.min(PLAYER.hungerMax, p.hunger + (cooked ? EAT_MEAT_COOKED : EAT_MEAT));
        say(cooked ? 'Ate cooked meat (+35).' : 'Ate raw meat (+15) — cook it by a campfire.');
        events |= EVENT_EAT;
      } else {
        say('Nothing to eat — gather berries from bushes.');
      }
    }

    // --- pickups ---
    // A drop is never collected in the very step it falls: it must be
    // seen (and its beacon drawn) first, even when the kill happened on
    // top of the player — otherwise the "walk over it" message lies.
    for (const pk of state.pickups) {
      if (pk.fresh) continue;
      if (dist(p.x, p.y, pk.x, pk.y) < 30) {
        state.inv[pk.kind] += pk.n;
        pk.taken = true;
        if (pk.kind === 'meat') say('Meat picked up — press Q to eat; by a campfire it restores +35 hunger.');
        events |= EVENT_GATHER;
      }
    }
    for (const pk of state.pickups) pk.fresh = false;
    state.pickups = state.pickups.filter((pk) => !pk.taken);

    // --- campfire fuel ---
    if (!harmless) {
      for (const s of state.structures) {
        if (s.kind !== 'campfire' || !s.lit) continue;
        // Rain burns firewood twice as fast.
        s.fuel -= CAMPFIRE.drainPerSec * (state.raining ? RAIN.fuelMultiplier : 1) * dt;
        if (s.fuel > CAMPFIRE.warnAt) s.warned = false;
        else if (!s.warned) {
          s.warned = true;
          say('Your campfire is dying — feed it wood (F).');
        }
        if (s.fuel <= 0) {
          s.fuel = 0;
          s.lit = false;
          say('Your campfire went out — press F near it with wood to relight.');
        }
      }
    }

    // --- wolves ---
    // Nights escalate: wolves get faster with the day and more of them
    // hunt each night. From day 3 the first wolf of the night is an
    // Alpha — bigger, darker, faster, worth 4 meat.
    if (!harmless) {
      const isNight = ph === 'night';
      const wolfSpeed = WOLF.speed + Math.min(NIGHT.speedPerDay * (state.day - 1), NIGHT.speedCap);
      const want = isNight ? Math.min(2 + state.day, NIGHT.maxWolves) : 0;
      if (isNight) {
        state.spawnTimer -= dt;
        if (state.spawnTimer <= 0 && state.wolves.length < want) {
          state.spawnTimer = 4;
          const edge = Math.floor(rng() * 4);
          let x = 60;
          let y = 60;
          if (edge === 0) { x = rng() * WORLD.width; y = 50; }
          if (edge === 1) { x = rng() * WORLD.width; y = WORLD.height - 50; }
          if (edge === 2) { x = 50; y = rng() * WORLD.height; }
          if (edge === 3) { x = WORLD.width - 50; y = rng() * WORLD.height; }
          if (dist(x, y, p.x, p.y) > 480) {
            if (state.day >= 3 && state.alphaSpawnedDay !== state.day) {
              state.alphaSpawnedDay = state.day;
              state.wolves.push({
                x, y, hp: ALPHA.hp, damage: ALPHA.damage, radius: ALPHA.radius,
                speed: wolfSpeed + ALPHA.speedBonus, alpha: true,
                attackCd: 0, flash: 0, hpT: 0, wx: 0, wy: 0,
              });
              say('An Alpha wolf! Bigger, faster — and it drops 4 meat.');
            } else {
              state.wolves.push({
                x, y, hp: WOLF.hp, damage: WOLF.damage, radius: WOLF.radius,
                speed: wolfSpeed, alpha: false,
                attackCd: 0, flash: 0, hpT: 0, wx: 0, wy: 0,
              });
              if (!state.wolfHintShown) {
                state.wolfHintShown = true;
                say('A wolf! Click on it to attack — wolves drop meat.');
              }
            }
          }
        }
      } else if (state.wolves.length > 0 && ph === 'dawn') {
        state.wolves = [];
        say('Dawn breaks — the wolves retreat.');
      }
      for (const w of state.wolves) {
        if (w.flash > 0) w.flash -= dt;
        if (w.hpT > 0) w.hpT -= dt;
        if (w.attackCd > 0) w.attackCd -= dt;
        const d = dist(w.x, w.y, p.x, p.y);
        const inWard = nearCampfire(w.x, w.y, WOLF.fireWard);
        let tx = p.x;
        let ty = p.y;
        if (inWard) {
          const fire = state.structures.find((s) => s.kind === 'campfire' && s.lit && dist(w.x, w.y, s.x, s.y) < WOLF.fireWard);
          const a = Math.atan2(w.y - fire.y, w.x - fire.x);
          tx = fire.x + Math.cos(a) * (WOLF.fireWard + 60);
          ty = fire.y + Math.sin(a) * (WOLF.fireWard + 60);
        }
        const td = dist(w.x, w.y, tx, ty) || 1;
        const speed = inWard ? w.speed * 0.8 : w.speed;
        w.x += ((tx - w.x) / td) * speed * dt;
        w.y += ((ty - w.y) / td) * speed * dt;
        w.x = clamp(w.x, 20, WORLD.width - 20);
        w.y = clamp(w.y, 20, WORLD.height - 20);
        pushOutPond(w);
        for (const n of state.nodes) {
          if (n.kind === KIND_TREE || n.kind === KIND_ROCK) {
            const nd = dist(w.x, w.y, n.x, n.y);
            const min = n.radius * 0.8 + w.radius;
            if (nd > 0.001 && nd < min) {
              w.x += ((w.x - n.x) / nd) * (min - nd);
              w.y += ((w.y - n.y) / nd) * (min - nd);
            }
          }
        }
        if (!inWard && d < w.radius + PLAYER.radius + 6 && w.attackCd <= 0 && p.invuln <= 0) {
          w.attackCd = WOLF.attackCooldown;
          p.hp -= w.damage;
          p.invuln = PLAYER.invulnerable;
          p.x += ((p.x - w.x) / (d || 1)) * 26;
          p.y += ((p.y - w.y) / (d || 1)) * 26;
          events |= EVENT_HIT;
          if (p.hp <= 0) {
            p.hp = 0;
            state.over = true;
            return events | EVENT_OVER;
          }
        }
      }
      for (let i = 0; i < state.wolves.length; i += 1) {
        for (let j = i + 1; j < state.wolves.length; j += 1) {
          const a = state.wolves[i];
          const b = state.wolves[j];
          const d = dist(a.x, a.y, b.x, b.y);
          const min = a.radius + b.radius;
          if (d > 0.001 && d < min) {
            const push = (min - d) / 2 / d;
            a.x += (a.x - b.x) * push;
            a.y += (a.y - b.y) * push;
            b.x += (b.x - a.x) * push;
            b.y += (b.y - a.y) * push;
          }
        }
      }
    }

    // --- boars ---
    // Daytime only: boars bed down at night (cleared on the phase
    // change). Grazers wander slowly, flee the player at a walkable
    // speed, and charge when struck or cornered.
    if (!harmless && ph !== 'night') {
      if (state.boars.length < BOAR.maxDay) {
        state.boarTimer -= dt;
        if (state.boarTimer <= 0) {
          state.boarTimer = 5;
          spawnBoar(p.x, p.y);
        }
      }
      if (!state.boarHintShown && state.boars.some((b) => dist(b.x, b.y, p.x, p.y) < 260)) {
        state.boarHintShown = true;
        say('A wild boar! It flees — but corner it and it charges. Boars drop meat.');
      }
      for (const b of state.boars) {
        if (b.flash > 0) b.flash -= dt;
        if (b.hpT > 0) b.hpT -= dt;
        if (b.attackCd > 0) b.attackCd -= dt;
        if (b.calmT > 0) b.calmT -= dt;
        if (b.angryT > 0) {
          b.angryT -= dt;
          if (b.angryT <= 0) b.angry = false;
        }
        const d = dist(b.x, b.y, p.x, p.y);
        let tx;
        let ty;
        let speed;
        if (b.angry) {
          tx = p.x;
          ty = p.y;
          speed = BOAR.chargeSpeed;
        } else if (d < BOAR.fleeRange) {
          if (d < BOAR.chargeRange && b.calmT <= 0) {
            // Cornered: turn and charge instead of fleeing.
            b.angry = true;
            b.angryT = 3;
            tx = p.x;
            ty = p.y;
            speed = BOAR.chargeSpeed;
          } else {
            const a = Math.atan2(b.y - p.y, b.x - p.x);
            tx = b.x + Math.cos(a) * 100;
            ty = b.y + Math.sin(a) * 100;
            speed = BOAR.speed;
          }
        } else {
          b.retarget -= dt;
          if (b.retarget <= 0 || dist(b.x, b.y, b.wx, b.wy) < 24) {
            b.retarget = 4 + rng() * 4;
            const a = rng() * Math.PI * 2;
            const r = 60 + rng() * 120;
            b.wx = clamp(b.x + Math.cos(a) * r, 40, WORLD.width - 40);
            b.wy = clamp(b.y + Math.sin(a) * r, 40, WORLD.height - 40);
          }
          tx = b.wx;
          ty = b.wy;
          speed = BOAR.grazeSpeed;
        }
        const td = dist(b.x, b.y, tx, ty) || 1;
        const vx = ((tx - b.x) / td) * speed * dt;
        const vy = ((ty - b.y) / td) * speed * dt;
        b.x += vx;
        b.y += vy;
        if (Math.hypot(vx, vy) > 0.001) {
          const l = Math.hypot(vx, vy);
          b.fx = vx / l;
          b.fy = vy / l;
        }
        b.x = clamp(b.x, 20, WORLD.width - 20);
        b.y = clamp(b.y, 20, WORLD.height - 20);
        pushOutPond(b);
        for (const n of state.nodes) {
          if (n.kind === KIND_TREE || n.kind === KIND_ROCK) {
            const nd = dist(b.x, b.y, n.x, n.y);
            const min = n.radius * 0.8 + BOAR.radius;
            if (nd > 0.001 && nd < min) {
              b.x += ((b.x - n.x) / nd) * (min - nd);
              b.y += ((b.y - n.y) / nd) * (min - nd);
            }
          }
        }
        if (b.angry && d < BOAR.radius + PLAYER.radius + 4 && b.attackCd <= 0 && p.invuln <= 0) {
          b.attackCd = BOAR.attackCooldown;
          b.angry = false;
          b.angryT = 0;
          // One bump, then it backs off for a moment instead of
          // charging again at once.
          b.calmT = 1.5;
          p.hp -= BOAR.damage;
          p.invuln = PLAYER.invulnerable;
          p.x += ((p.x - b.x) / (d || 1)) * 20;
          p.y += ((p.y - b.y) / (d || 1)) * 20;
          events |= EVENT_BOAR_HIT;
          if (p.hp <= 0) {
            p.hp = 0;
            state.over = true;
            return events | EVENT_OVER;
          }
        }
      }
      state.boars = state.boars.filter((b) => !b.dead);
    }
    return events;
  }

  reset();
  return {
    state, reset, step, timeOfDay, phase, lightLevel, score,
    nearestNode, nearestWolf, nearestBoar, nearCampfire,
  };
}
