// Emberfall's rules and state, with no drawing and no browser in it: the
// survivor, the seeded world (trees, rocks, berry bushes, grass), the
// structures they build, the wolves that hunt at night, hunger and health,
// the day/night clock and the score. step() advances one fixed step and
// returns what happened as bit flags, so the caller can react (sounds,
// announcements) without the world knowing about screens or sound. Every
// random choice goes through the seeded generator, so the same seed always
// plays the same world — that is what makes the screenshot scenes repeatable.

import {
  CAMPFIRE_LIGHT, CRAFT, DAY_LENGTH, EAT_BERRY, EAT_MEAT, EAT_MEAT_COOKED,
  PHASE, PLAYER, SCORE, SPEAR, TORCH_LIGHT, WOLF, WORLD,
} from './config.js';
import { createRandom } from './random.js';

export const KIND_TREE = 'tree';
export const KIND_ROCK = 'rock';
export const KIND_BUSH = 'bush';
export const KIND_GRASS = 'grass';

export const EVENT_HIT = 1;
export const EVENT_GATHER = 2;
export const EVENT_OVER = 4;
export const EVENT_CRAFT = 8;
export const EVENT_WOLF = 16;
export const EVENT_EAT = 32;

const NODE_DEFS = {
  [KIND_TREE]: { amount: 4, radius: 26, resource: 'wood', name: 'tree' },
  [KIND_ROCK]: { amount: 3, radius: 24, resource: 'stone', name: 'rock' },
  [KIND_BUSH]: { amount: 3, radius: 22, resource: 'berry', name: 'berry bush' },
  [KIND_GRASS]: { amount: 2, radius: 16, resource: 'fiber', name: 'grass' },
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
    pickups: [],
    decor: [],
    pond: null,
    time: 0,
    day: 1,
    gathered: 0,
    built: 0,
    wolvesSlain: 0,
    over: false,
    messages: [],
    spawnTimer: 0,
    lastPhase: 'dawn',
    wolfHintShown: false,
  };

  function say(text) {
    state.messages.push({ text, ttl: 4 });
    if (state.messages.length > 4) state.messages.shift();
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
      hp: PLAYER.hpMax, hunger: PLAYER.hungerMax, invuln: 0,
      torch: false, spear: false, attackCd: 0, swing: 0,
      gatherTarget: null, gatherProgress: 0, craftCd: 0,
    };
    state.inv = { wood: 0, stone: 0, berry: 0, fiber: 0, meat: 0 };
    state.nodes = [];
    const kinds = [
      [KIND_TREE, 30, 110], [KIND_ROCK, 16, 130],
      [KIND_BUSH, 14, 150], [KIND_GRASS, 22, 90],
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
    state.over = false;
    state.messages = [];
    state.spawnTimer = 6;
    state.lastPhase = 'dawn';
    state.wolfHintShown = false;
    say('Day 1 — gather wood and stone, build a campfire before dark.');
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
      + state.built * SCORE.perBuild + state.wolvesSlain * SCORE.perWolf;
  }

  function nearestNode(x, y, maxDist) {
    let best = null;
    let bestD = maxDist;
    for (const n of state.nodes) {
      if (n.amount <= 0) continue;
      const d = dist(x, y, n.x, n.y);
      if (d < bestD) { bestD = d; best = n; }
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

  function nearCampfire(x, y, radius) {
    for (const s of state.structures) {
      if (s.kind === 'campfire' && dist(x, y, s.x, s.y) < radius) return true;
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

  function step(dt, input, harmless) {
    let events = 0;
    const p = state.player;
    if (state.over) return events;
    state.time += dt;
    const day = Math.floor(state.time / DAY_LENGTH) + 1;
    if (day !== state.day) {
      state.day = day;
      say(`Day ${day} — you survived the night.`);
    }
    const ph = phase();
    if (ph !== state.lastPhase) {
      state.lastPhase = ph;
      if (ph === 'dusk') say('Dusk — night is coming. Get to your campfire.');
      if (ph === 'night') say('Night — wolves are hunting.');
    }
    for (const m of state.messages) m.ttl -= dt;
    state.messages = state.messages.filter((m) => m.ttl > 0);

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
      } else if (p.hunger > 60 && p.hp < PLAYER.hpMax) {
        p.hp = Math.min(PLAYER.hpMax, p.hp + PLAYER.regen * dt);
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
      if (s.kind === 'campfire') pushOutCircle(p, s.x, s.y, 20);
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
      const target = nearestNode(p.x, p.y, PLAYER.gatherRange);
      if (target) {
        if (p.gatherTarget !== target) {
          p.gatherTarget = target;
          p.gatherProgress = 0;
        }
        p.gatherProgress += dt / PLAYER.gatherTime;
        p.fx = (target.x - p.x) / (dist(p.x, p.y, target.x, target.y) || 1);
        p.fy = (target.y - p.y) / (dist(p.x, p.y, target.x, target.y) || 1);
        if (p.gatherProgress >= 1) {
          p.gatherProgress = 0;
          target.amount -= 1;
          state.inv[NODE_DEFS[target.kind].resource] += 1;
          state.gathered += 1;
          events |= EVENT_GATHER;
          if (target.amount <= 0) target.regrow = 45;
        }
      } else {
        p.gatherTarget = null;
        p.gatherProgress = 0;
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

    // --- attack ---
    if (input.attack && p.attackCd <= 0 && !harmless) {
      p.attackCd = PLAYER.attackCooldown;
      p.swing = 1;
      const range = p.spear ? SPEAR.range : PLAYER.attackRange;
      const damage = p.spear ? SPEAR.damage : PLAYER.attackDamage;
      const ax = input.attackX ?? p.x + p.fx * range;
      const ay = input.attackY ?? p.y + p.fy * range;
      const ad = dist(p.x, p.y, ax, ay) || 1;
      p.fx = (ax - p.x) / ad;
      p.fy = (ay - p.y) / ad;
      for (const w of state.wolves) {
        const d = dist(p.x, p.y, w.x, w.y);
        if (d > range + WOLF.radius) continue;
        const dot = ((w.x - p.x) * p.fx + (w.y - p.y) * p.fy) / (d || 1);
        if (dot < 0.2) continue;
        w.hp -= damage;
        w.flash = 0.15;
        w.x += p.fx * 26;
        w.y += p.fy * 26;
        if (w.hp <= 0) {
          w.dead = true;
          state.wolvesSlain += 1;
          state.pickups.push({ kind: 'meat', x: w.x, y: w.y, n: WOLF.meatDrop });
          say('Wolf driven off — meat dropped! Walk over it to pick it up.');
          events |= EVENT_WOLF;
        }
      }
    }
    state.wolves = state.wolves.filter((w) => !w.dead);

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
            state.structures.push({ kind: 'campfire', x: p.x + p.fx * 56, y: p.y + p.fy * 56, lit: true });
            say('Campfire built — its light keeps wolves away.');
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
          }
        } else {
          say(`Need ${Object.entries(recipe).filter(([k]) => k !== 'key' && k !== 'name').map(([k, v]) => `${v} ${k}`).join(', ')} for a ${recipe.name}.`);
          p.craftCd = 0.5;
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
    for (const pk of state.pickups) {
      if (dist(p.x, p.y, pk.x, pk.y) < 30) {
        state.inv[pk.kind] += pk.n;
        pk.taken = true;
        if (pk.kind === 'meat') say('Meat picked up — press Q to eat; by a campfire it restores +35 hunger.');
        events |= EVENT_GATHER;
      }
    }
    state.pickups = state.pickups.filter((pk) => !pk.taken);

    // --- wolves ---
    if (!harmless) {
      const isNight = ph === 'night';
      const want = isNight ? Math.min(2 + state.day, 6) : 0;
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
            state.wolves.push({ x, y, hp: WOLF.hp, attackCd: 0, flash: 0, wx: 0, wy: 0 });
            if (!state.wolfHintShown) {
              state.wolfHintShown = true;
              say('A wolf! Click on it to attack — wolves drop meat.');
            }
          }
        }
      } else if (state.wolves.length > 0 && ph === 'dawn') {
        state.wolves = [];
        say('Dawn breaks — the wolves retreat.');
      }
      for (const w of state.wolves) {
        if (w.flash > 0) w.flash -= dt;
        if (w.attackCd > 0) w.attackCd -= dt;
        const d = dist(w.x, w.y, p.x, p.y);
        const inWard = nearCampfire(w.x, w.y, WOLF.fireWard);
        let tx = p.x;
        let ty = p.y;
        if (inWard) {
          const fire = state.structures.find((s) => s.kind === 'campfire' && dist(w.x, w.y, s.x, s.y) < WOLF.fireWard);
          const a = Math.atan2(w.y - fire.y, w.x - fire.x);
          tx = fire.x + Math.cos(a) * (WOLF.fireWard + 60);
          ty = fire.y + Math.sin(a) * (WOLF.fireWard + 60);
        }
        const td = dist(w.x, w.y, tx, ty) || 1;
        const speed = inWard ? WOLF.speed * 0.8 : WOLF.speed;
        w.x += ((tx - w.x) / td) * speed * dt;
        w.y += ((ty - w.y) / td) * speed * dt;
        w.x = clamp(w.x, 20, WORLD.width - 20);
        w.y = clamp(w.y, 20, WORLD.height - 20);
        for (const n of state.nodes) {
          if (n.kind === KIND_TREE || n.kind === KIND_ROCK) {
            const nd = dist(w.x, w.y, n.x, n.y);
            const min = n.radius * 0.8 + WOLF.radius;
            if (nd > 0.001 && nd < min) {
              w.x += ((w.x - n.x) / nd) * (min - nd);
              w.y += ((w.y - n.y) / nd) * (min - nd);
            }
          }
        }
        if (!inWard && d < WOLF.radius + PLAYER.radius + 6 && w.attackCd <= 0 && p.invuln <= 0) {
          w.attackCd = WOLF.attackCooldown;
          p.hp -= WOLF.damage;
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
          const min = WOLF.radius * 2;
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
    return events;
  }

  reset();
  return {
    state, reset, step, timeOfDay, phase, lightLevel, score,
    nearestNode, nearestWolf, nearCampfire,
  };
}
