// Emberfall — tuning numbers and colours in one place.
// The game is a top-down survival world 2560x1440, seen through a 1280x720
// camera that follows the player. All simulation runs in fixed 1/60 s steps.

export const VIEW = { width: 1280, height: 720 };
export const WORLD = { width: 2560, height: 1440 };

/** The simulation's fixed step, in seconds. */
export const STEP = 1 / 60;

/** Seconds in one full day/night cycle. */
export const DAY_LENGTH = 120;

/** Time-of-day fractions: dawn, day, dusk, night. */
export const PHASE = { dawnEnd: 0.08, dayEnd: 0.5, duskEnd: 0.64, nightEnd: 0.96 };

export const PLAYER = {
  radius: 18,
  speed: 235,
  hpMax: 100,
  hungerMax: 100,
  /** Hunger lost per second. */
  hungerDrain: 0.42,
  /** Health lost per second while starving. */
  starveDamage: 2,
  /** Health regained per second while well fed. */
  regen: 1.5,
  attackRange: 78,
  attackDamage: 8,
  attackCooldown: 0.45,
  invulnerable: 0.8,
  gatherRange: 96,
  /** Seconds of work per gathered unit. */
  gatherTime: 0.55,
};

export const SPEAR = { range: 108, damage: 16 };
export const TORCH_LIGHT = 175;
export const PLAYER_LIGHT = 90;

/** Warmth: a third survival bar. It drains at night away from firelight
 * (slower with a torch), refills fast by a lit campfire and slowly by
 * day. At zero the cold drains health like starving does. */
export const WARMTH = {
  max: 100,
  /** Lost per second at night, away from firelight. A full night out
   * (about 38s) drains about 134, so a wanderer freezes near dawn. */
  nightDrain: 3.5,
  /** Lost per second at night while carrying a lit torch. */
  torchDrain: 1.2,
  /** Regained per second near a lit campfire. */
  fireRegen: 6,
  /** Regained per second by day. */
  dayRegen: 2,
  /** Health lost per second while frozen (warmth 0). */
  freezeDamage: 3,
  /** Warn once below this warmth. */
  warnAt: 25,
};

export const WOLF = {
  radius: 15,
  speed: 165,
  hp: 30,
  damage: 10,
  attackCooldown: 1.1,
  /** Wolves will not step inside a lit campfire's ward radius. */
  fireWard: 150,
  meatDrop: 2,
};

/** The Alpha wolf: bigger, darker, faster, from day 3. One per night. */
export const ALPHA = {
  radius: 22,
  hp: 90,
  damage: 16,
  speedBonus: 15,
  meatDrop: 4,
};

/** Nights escalate: wolf speed rises with the day (capped), and more
 * wolves hunt each night (capped). */
export const NIGHT = {
  speedPerDay: 8,
  speedCap: 32,
  maxWolves: 7,
};

/** Wild boars graze by day. They flee from the player, but a boar that is
 * attacked or cornered charges and bumps the player; boars bed down and
 * vanish at night, so night stays wolves-only. */
export const BOAR = {
  radius: 20,
  /** Flee speed: slower than the player, so a boar can be caught. */
  speed: 130,
  chargeSpeed: 200,
  grazeSpeed: 26,
  hp: 40,
  /** Damage of one charge bump. */
  damage: 6,
  attackCooldown: 1.4,
  meatDrop: 3,
  /** Closer than this, a boar flees; closer still, it turns and charges. */
  fleeRange: 190,
  chargeRange: 70,
  /** At most this many boars by day. */
  maxDay: 2,
};

/** Campfire fuel: a fire starts with fuelStart, burns drainPerSec, and a
 * press of F near it spends 1 wood for feedFuel (or relights an empty fire
 * at relightFuel). The wolf ward holds while the fire is lit; the light
 * radius shrinks as the fuel runs down. */
export const CAMPFIRE = {
  fuelStart: 60,
  fuelMax: 100,
  drainPerSec: 1,
  feedFuel: 30,
  relightFuel: 30,
  /** Below this fuel, the game warns once to feed the fire. */
  warnAt: 15,
  /** Standing this close, F feeds or relights the fire. */
  feedRange: 110,
  /** Light radius at full fuel is CAMPFIRE_LIGHT; at fuel 0 there is none. */
  lightMin: 90,
};

/** Light radius of a campfire with the given fuel (0 when it is out). */
export function campfireLightRadius(fuel) {
  if (fuel <= 0) return 0;
  return CAMPFIRE.lightMin + (CAMPFIRE_LIGHT - CAMPFIRE.lightMin) * (fuel / CAMPFIRE.fuelMax);
}

/** Rain: seeded storm schedule. A storm lasts RAIN.duration seconds;
 * campfire fuel drains RAIN.fuelMultiplier times faster in the rain. */
export const RAIN = {
  duration: 30,
  fuelMultiplier: 2,
};

export const CRAFT = {
  campfire: { wood: 5, stone: 3, key: '1', name: 'Campfire' },
  torch: { wood: 2, fiber: 1, key: '2', name: 'Torch' },
  wall: { wood: 4, key: '3', name: 'Wall' },
  spear: { wood: 3, stone: 2, key: '4', name: 'Spear' },
  beacon: { wood: 10, stone: 6, fiber: 4, key: '5', name: 'Beacon' },
  garden: { wood: 6, fiber: 4, key: '6', name: 'Garden' },
};

/** A planted garden plot: berries regrow in daylight, one at a time. */
export const GARDEN = {
  /** Berries a plot holds at most. */
  maxBerries: 4,
  /** Berries already planted when the plot is built. */
  startBerries: 2,
  /** Seconds of daylight to grow one berry back. */
  regrowTime: 25,
};

/** The rescue beacon: once lit, survive until the rescue dawn to win. */
export const BEACON = {
  /** Light radius of a lit beacon at night. */
  lightRadius: 320,
};

export const CAMPFIRE_LIGHT = 280;
export const EAT_BERRY = 18;
export const EAT_MEAT = 15;
export const EAT_MEAT_COOKED = 35;

export const SCORE = { perDay: 100, perGather: 2, perBuild: 10, perWolf: 15, perBoar: 15, perAlpha: 25, perEmbercap: 5 };

export const PALETTE = {
  backdrop: '#0b0e14',
  grass: '#4a7c3a',
  grassDark: '#3d6a31',
  grassLight: '#598a48',
  dirt: '#7a5c38',
  water: '#3f7fa8',
  waterDeep: '#2f6488',
  treeTrunk: '#6b4a2b',
  treeLeaf: '#2f6b2a',
  treeLeafLight: '#3f8540',
  rock: '#8d8d94',
  rockDark: '#6f6f77',
  berryBush: '#2c5c2a',
  berry: '#d9394d',
  grassTuft: '#c9d66b',
  player: '#e8b64c',
  playerCloak: '#2e6f8e',
  playerHat: '#7a4a21',
  wolf: '#5a5f6b',
  wolfDark: '#43474f',
  wolfEye: '#ff5340',
  boar: '#7a5230',
  boarDark: '#5d3d24',
  boarSnout: '#9a7a52',
  fire: '#ff9a2a',
  fireCore: '#ffd94c',
  wall: '#8a6a42',
  wallDark: '#6b4f30',
  meat: '#b0583a',
  panel: 'rgba(16, 20, 28, 0.82)',
  panelEdge: '#3a4356',
  text: '#f2f0e4',
  muted: '#b9bfae',
  hp: '#e5484d',
  hunger: '#f2a33c',
  night: 'rgba(8, 12, 42, 0.78)',
  dusk: 'rgba(214, 116, 44, 0.20)',
  dawn: 'rgba(255, 190, 110, 0.12)',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best result is kept between visits (this browser only). */
export const BEST_KEY = 'emberfall.best';
