// Emberfall's screenshot scenes behind ?shot=hero|play|build|start. Each one
// plays the real rules forward from a fresh world for a fixed stretch,
// steered by a simple autopilot (walk to the nearest needed resource,
// gather it, craft when the recipe is affordable, fight a wolf that gets
// close), so every frame is what a real game looks like and the same seed
// always gives the same frame.
import { CRAFT, DAY_LENGTH, PLAYER, STEP } from './config.js';
import { SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const SAMPLE_STEP = STEP;

/** Pick the nearest node of one of the given kinds that still has resources. */
function nearestKind(world, kinds) {
  const p = world.state.player;
  let best = null;
  let bestD = Infinity;
  for (const n of world.state.nodes) {
    if (!kinds.includes(n.kind) || n.amount <= 0) continue;
    const d = Math.hypot(n.x - p.x, n.y - p.y);
    if (d < bestD) { bestD = d; best = n; }
  }
  return best;
}

function moveToward(world, tx, ty) {
  const p = world.state.player;
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = Math.hypot(dx, dy) || 1;
  if (d < 24) return { mx: 0, my: 0 };
  return { mx: dx / d, my: dy / d };
}

/**
 * One autopilot step. `plan` is a list of steps worked through in order;
 * `cursor.i` is the step being worked on and advances once a step is done,
 * so resources spent on a build are never re-gathered. The pilot fights a
 * wolf or boar that gets close first, feeds a dying campfire, eats when
 * hungry, then works the plan.
 */
function autopilot(world, plan, cursor) {
  const s = world.state;
  const p = s.player;
  const input = { mx: 0, my: 0, gather: false, attack: false, craft: null, feed: false, eat: false };
  const wolf = world.nearestWolf(p.x, p.y, 110);
  const boar = world.nearestBoar(p.x, p.y, 110);
  const foe = [wolf, boar].filter(Boolean).sort((a, b) =>
    Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
  if (foe) {
    input.attack = true;
    input.attackX = foe.x;
    input.attackY = foe.y;
    return input;
  }
  // Collect a dropped dinner before it piles up: the nearest meat
  // pickup is worth the walk while the fire still burns.
  let pk = null;
  let pkD = 220;
  for (const q of s.pickups) {
    const d = Math.hypot(q.x - p.x, q.y - p.y);
    if (d < pkD) { pkD = d; pk = q; }
  }
  if (pk) return { ...input, ...moveToward(world, pk.x, pk.y) };
  // Keep the fire alive while there is wood to spare.
  const fire = s.structures.find((st) => st.kind === 'campfire'
    && Math.hypot(st.x - p.x, st.y - p.y) < 110);
  if (fire && fire.lit && fire.fuel < 70 && s.inv.wood >= 1) {
    input.feed = true;
    return input;
  }
  // The pilot eats whatever it has when hungry, so it can last to day 3.
  if (p.hunger < 50 && (s.inv.berry > 0 || s.inv.meat > 0)) input.eat = true;
  const step = plan[cursor.i];
  if (!step) return input;
  if (step.gather) {
    if (s.inv[step.gather.resource] >= step.gather.count) {
      cursor.i += 1;
      return autopilot(world, plan, cursor);
    }
    const node = nearestKind(world, step.gather.kinds);
    if (!node) {
      cursor.i += 1;
      return autopilot(world, plan, cursor);
    }
    const d = Math.hypot(node.x - p.x, node.y - p.y);
    if (d < PLAYER.gatherRange - 6) input.gather = true;
    else return { ...input, ...moveToward(world, node.x, node.y) };
    return input;
  }
  if (step.build) {
    let have = 0;
    if (step.build === 'torch') have = s.player.torch ? 1 : 0;
    else if (step.build === 'spear') have = s.player.spear ? 1 : 0;
    else have = s.structures.filter((st) => st.kind === step.build).length;
    if (have >= (step.count || 1)) {
      cursor.i += 1;
      return autopilot(world, plan, cursor);
    }
    const recipe = CRAFT[step.build];
    const affords = Object.entries(recipe)
      .filter(([k]) => k !== 'key' && k !== 'name')
      .every(([k, v]) => s.inv[k] >= v);
    if (affords) {
      input.craft = step.build;
      return input;
    }
    cursor.i += 1;
    return autopilot(world, plan, cursor);
  }
  if (step.waitAtFire) {
    const fire = s.structures.find((st) => st.kind === 'campfire');
    if (fire) return { ...input, ...moveToward(world, fire.x + 70, fire.y + 40) };
  }
  if (step.approachBoar) {
    const b = world.nearestBoar(p.x, p.y, Infinity);
    if (!b) {
      cursor.i += 1;
      return autopilot(world, plan, cursor);
    }
    if (Math.hypot(b.x - p.x, b.y - p.y) <= 230) {
      cursor.i += 1;
      return input;
    }
    return { ...input, ...moveToward(world, b.x, b.y) };
  }
  return input;
}

const PLAN_PLAY = [
  { gather: { kinds: ['tree'], resource: 'wood', count: 8 } },
  { gather: { kinds: ['bush'], resource: 'berry', count: 3 } },
  { gather: { kinds: ['rock'], resource: 'stone', count: 2 } },
  // End the day frame near a boar, so the second creature is on show.
  { approachBoar: true },
];

const PLAN_BUILD = [
  // Two spare wood ride along: the pilot feeds the fire while it works,
  // and the beacon must still be affordable after that.
  { gather: { kinds: ['tree'], resource: 'wood', count: 27 } },
  { gather: { kinds: ['rock'], resource: 'stone', count: 9 } },
  { gather: { kinds: ['grass'], resource: 'fiber', count: 8 } },
  { build: 'campfire', count: 1 },
  { build: 'wall', count: 1 },
  { build: 'beacon', count: 1 },
  { build: 'garden', count: 1 },
  { gather: { kinds: ['bush'], resource: 'berry', count: 2 } },
];

// The cover frame: everything in one shot — a day-3 night, campfire and
// walls, torch and spear, a full pack, and the Alpha wolf closing in on
// the firelight.
const PLAN_HERO = [
  // Twelve spare wood rides along: the fire burns ~300 fuel between
  // its building and the day-3 night, and F feeds it 30 a log.
  { gather: { kinds: ['tree'], resource: 'wood', count: 30 } },
  { gather: { kinds: ['rock'], resource: 'stone', count: 5 } },
  { gather: { kinds: ['grass'], resource: 'fiber', count: 2 } },
  { build: 'campfire', count: 1 },
  { build: 'wall', count: 2 },
  { build: 'torch', count: 1 },
  { build: 'spear', count: 1 },
  // Six berries buys the food to last until the day-3 night.
  { gather: { kinds: ['bush'], resource: 'berry', count: 6 } },
  { waitAtFire: true },
];

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * hero: early night by the campfire, walls up, torch and spear in hand,
 * a wolf closing in on the firelight. play: mid-day gathering. build:
 * dusk, campfire and walls up. start: dawn on day 1, title screen. Any
 * other name is start.
 */
export function stageShot(name, world) {
  world.reset();
  const cursor = { i: 0 };
  if (name === 'play') {
    for (let i = 0; i < 45 / SAMPLE_STEP; i += 1) {
      world.step(SAMPLE_STEP, autopilot(world, PLAN_PLAY, cursor), false);
      if (world.state.over) break;
    }
    return { screen: SCREEN_PLAY };
  }
  if (name === 'build') {
    // Play until the base is built, or late dusk if the bigger plan
    // runs long — still in the rain, still dusk.
    for (let i = 0; i < 115 / SAMPLE_STEP; i += 1) {
      world.step(SAMPLE_STEP, autopilot(world, PLAN_BUILD, cursor), false);
      if (world.state.over) break;
      if (world.timeOfDay() >= 0.55) break;
    }
    return { screen: SCREEN_PLAY };
  }
  if (name === 'hero') {
    // Play until a day-3 night with everything built, then wait for the
    // Alpha to close in on the firelight before taking the frame.
    for (let i = 0; i < 600 / SAMPLE_STEP; i += 1) {
      const input = autopilot(world, PLAN_HERO, cursor);
      world.step(SAMPLE_STEP, input, false);
      if (world.state.over) break;
      const s = world.state;
      const built = s.structures.some((st) => st.kind === 'campfire')
        && s.structures.filter((st) => st.kind === 'wall').length >= 2;
      if (world.phase() === 'night' && built && s.player.torch && s.player.spear && s.day >= 3) {
        const alpha = s.wolves.find((w) => w.alpha);
        if (alpha && Math.hypot(alpha.x - s.player.x, alpha.y - s.player.y) < 260) break;
      }
    }
    return { screen: SCREEN_PLAY };
  }
  for (let i = 0; i < 5 / SAMPLE_STEP; i += 1) {
    world.step(SAMPLE_STEP, { mx: 0, my: 0, gather: false, attack: false, craft: null, eat: false }, true);
  }
  return { screen: SCREEN_TITLE };
}
