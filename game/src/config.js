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

export const CRAFT = {
  campfire: { wood: 5, stone: 3, key: '1', name: 'Campfire' },
  torch: { wood: 2, fiber: 1, key: '2', name: 'Torch' },
  wall: { wood: 4, key: '3', name: 'Wall' },
  spear: { wood: 3, stone: 2, key: '4', name: 'Spear' },
};

export const CAMPFIRE_LIGHT = 280;
export const EAT_BERRY = 18;
export const EAT_MEAT = 15;
export const EAT_MEAT_COOKED = 35;

export const SCORE = { perDay: 100, perGather: 2, perBuild: 10, perWolf: 15 };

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
