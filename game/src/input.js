// Emberfall's keyboard and mouse input. Held keys give a steering vector;
// one-shot presses (confirm, pause, eat, craft) are queued as flags and
// taken once by the loop, so a press between two frames is never lost and
// never counted twice. The mouse position is reported in canvas pixels; the
// caller converts it to world coordinates with the camera.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_EAT = 4;
/** M toggles all sound (music and effects) on and off. */
export const ACTION_MUTE = 8;

const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const EAT = new Set(['KeyQ']);
/** F feeds the nearest campfire (1 wood); no clash with other keys. */
const FEED = new Set(['KeyF']);
const MUTE = new Set(['KeyM']);
const GATHER = new Set(['KeyE']);
const CRAFT_KEYS = { Digit1: 'campfire', Digit2: 'torch', Digit3: 'wall', Digit4: 'spear', Digit5: 'beacon', Digit6: 'garden' };

export function createInput(canvas) {
  const keys = new Set();
  let actions = 0;
  let craft = null;
  let feed = false;
  let mouseDown = false;
  let mouseClicked = false;
  const mouse = { x: 0, y: 0, inside: false };

  window.addEventListener('keydown', (event) => {
    if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
      // The attack key is held too: holding Space must keep swinging
      // (gated by the attack cooldown), not fire once and go quiet.
      keys.add(event.code);
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (EAT.has(event.code)) {
      if (!event.repeat) actions |= ACTION_EAT;
    } else if (MUTE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_MUTE;
    } else if (FEED.has(event.code)) {
      if (!event.repeat) feed = true;
    } else if (CRAFT_KEYS[event.code] && !event.repeat) {
      craft = CRAFT_KEYS[event.code];
    } else if (LEFT.has(event.code) || RIGHT.has(event.code) || UP.has(event.code) || DOWN.has(event.code) || GATHER.has(event.code)) {
      keys.add(event.code);
    } else {
      return;
    }
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    keys.delete(event.code);
  });
  window.addEventListener('blur', () => {
    keys.clear();
    mouseDown = false;
  });
  canvas.addEventListener('pointermove', (event) => {
    const rect = canvas.getBoundingClientRect();
    mouse.x = event.clientX - rect.left;
    mouse.y = event.clientY - rect.top;
    mouse.inside = true;
  });
  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    mouse.x = event.clientX - rect.left;
    mouse.y = event.clientY - rect.top;
    mouse.inside = true;
    mouseDown = true;
    mouseClicked = true;
    actions |= ACTION_CONFIRM;
  });
  window.addEventListener('pointerup', () => {
    mouseDown = false;
  });

  return {
    /** Steering vector from held movement keys, each component -1, 0 or 1. */
    move() {
      let mx = 0;
      let my = 0;
      for (const code of keys) {
        if (LEFT.has(code)) mx -= 1;
        else if (RIGHT.has(code)) mx += 1;
        else if (UP.has(code)) my -= 1;
        else if (DOWN.has(code)) my += 1;
      }
      return { mx, my };
    },
    gatherHeld() {
      return keys.has('KeyE') || mouseDown;
    },
    /** Space/Enter held down: the attack key repeats while held. */
    attackHeld() {
      return keys.has('Space') || keys.has('Enter');
    },
    mousePos() {
      return mouse;
    },
    mouseDown() {
      return mouseDown;
    },
    /** True once per click; the loop takes it. */
    takeClick() {
      const c = mouseClicked;
      mouseClicked = false;
      return c;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** The craft key pressed since the last call, or null. */
    takeCraft() {
      const c = craft;
      craft = null;
      return c;
    },
    /** True once per F press; the loop takes it. */
    takeFeed() {
      const f = feed;
      feed = false;
      return f;
    },
  };
}
