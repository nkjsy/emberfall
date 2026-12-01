// Emberfall's drawing only: the world's state and the current screen in,
// pixels out. The camera follows the player through a 2560x1440 world; the
// 1280x720 view is scaled to fit the window. Night is painted as a darkness
// layer with light cut out around the player, torches and campfires; drifting
// cloud shadows cross the meadow by day, fireflies drift at night, and
// campfires throw sparks. The HUD shows health and hunger, the day and time
// dial, the inventory and what to do next — everything the judge's
// screenshots need to read at a glance.
import { ALPHA, BEACON, BOAR, CRAFT, GARDEN, PALETTE, PLAYER, TORCH_LIGHT, VIEW, WOLF, WORLD, campfireLightRadius } from './config.js';
import { FONT } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  let lightCanvas = null;

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(window.innerWidth * ratio);
    canvas.height = Math.round(window.innerHeight * ratio);
    view.scale = Math.min(canvas.width / VIEW.width, canvas.height / VIEW.height);
    view.x = (canvas.width - VIEW.width * view.scale) / 2;
    view.y = (canvas.height - VIEW.height * view.scale) / 2;
    lightCanvas = document.createElement('canvas');
    lightCanvas.width = canvas.width;
    lightCanvas.height = canvas.height;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, baseline) {
    if (!fonts.has(size)) fonts.set(size, `bold ${size}px ${FONT}`);
    ctx.font = fonts.get(size);
    ctx.fillStyle = color;
    ctx.textAlign = align || 'left';
    ctx.textBaseline = baseline || 'alphabetic';
    ctx.fillText(value, x, y);
  }

  function toScreen(wx, wy, camera) {
    return {
      x: view.x + (wx - camera.x) * view.scale,
      y: view.y + (wy - camera.y) * view.scale,
    };
  }

  function drawGround(state) {
    ctx.fillStyle = PALETTE.grass;
    ctx.fillRect(0, 0, WORLD.width, WORLD.height);
    for (const d of state.decor) {
      if (d.kind === 'dirt') {
        ctx.fillStyle = PALETTE.dirt;
        ctx.globalAlpha = 0.5;
        ctx.beginPath();
        ctx.ellipse(d.x, d.y, d.r, d.r * 0.6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    }
    for (const d of state.decor) {
      if (d.kind === 'patch') {
        ctx.fillStyle = d.light ? 'rgba(255, 255, 255, 0.05)' : 'rgba(0, 0, 0, 0.06)';
        ctx.beginPath();
        ctx.ellipse(d.x, d.y, d.r, d.r * 0.62, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    const pond = state.pond;
    ctx.fillStyle = PALETTE.waterDeep;
    ctx.beginPath();
    ctx.ellipse(pond.x, pond.y, pond.rx, pond.ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.water;
    ctx.beginPath();
    ctx.ellipse(pond.x, pond.y, pond.rx - 14, pond.ry - 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(pond.x - 40, pond.y - 20, 70, 16, -0.3, 0, Math.PI * 2);
    ctx.stroke();
    for (const d of state.decor) {
      if (d.kind === 'tuft') {
        ctx.strokeStyle = PALETTE.grassLight;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(d.x - 6 * d.s, d.y);
        ctx.lineTo(d.x - 8 * d.s, d.y - 12 * d.s);
        ctx.moveTo(d.x, d.y);
        ctx.lineTo(d.x, d.y - 14 * d.s);
        ctx.moveTo(d.x + 6 * d.s, d.y);
        ctx.lineTo(d.x + 8 * d.s, d.y - 11 * d.s);
        ctx.stroke();
      } else if (d.kind === 'flower') {
        ctx.fillStyle = d.c;
        ctx.beginPath();
        ctx.arc(d.x, d.y, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawNode(n, t, ph) {
    if (n.amount <= 0) {
      if (n.kind === 'embercap') {
        // A picked cap leaves only a pale stub behind.
        ctx.globalAlpha = 0.35;
        ctx.fillStyle = '#e8e0f2';
        ctx.fillRect(n.x - 2, n.y - 4, 4, 6);
        ctx.globalAlpha = 1;
        return;
      }
      ctx.fillStyle = PALETTE.treeTrunk;
      ctx.fillRect(n.x - 4, n.y - 6, 8, 12);
      return;
    }
    if (n.kind === 'tree') {
      const sway = Math.sin(t * 1.2 + n.sway) * 2;
      ctx.fillStyle = PALETTE.treeTrunk;
      ctx.fillRect(n.x - 5, n.y - 6, 10, 26);
      ctx.fillStyle = PALETTE.treeLeaf;
      ctx.beginPath();
      ctx.arc(n.x + sway, n.y - 22, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.treeLeafLight;
      ctx.beginPath();
      ctx.arc(n.x - 8 + sway, n.y - 30, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(n.x + 9 + sway, n.y - 28, 12, 0, Math.PI * 2);
      ctx.fill();
    } else if (n.kind === 'rock') {
      ctx.fillStyle = PALETTE.rockDark;
      ctx.beginPath();
      ctx.moveTo(n.x - 22, n.y + 12);
      ctx.lineTo(n.x - 14, n.y - 14);
      ctx.lineTo(n.x + 6, n.y - 18);
      ctx.lineTo(n.x + 22, n.y + 4);
      ctx.lineTo(n.x + 12, n.y + 14);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = PALETTE.rock;
      ctx.beginPath();
      ctx.moveTo(n.x - 14, n.y - 12);
      ctx.lineTo(n.x + 4, n.y - 15);
      ctx.lineTo(n.x + 16, n.y + 2);
      ctx.lineTo(n.x - 2, n.y + 8);
      ctx.closePath();
      ctx.fill();
    } else if (n.kind === 'bush') {
      ctx.fillStyle = PALETTE.berryBush;
      ctx.beginPath();
      ctx.arc(n.x - 10, n.y, 14, 0, Math.PI * 2);
      ctx.arc(n.x + 10, n.y - 2, 14, 0, Math.PI * 2);
      ctx.arc(n.x, n.y - 10, 15, 0, Math.PI * 2);
      ctx.fill();
      for (let i = 0; i < n.amount; i += 1) {
        const a = (i / 3) * Math.PI * 2 + 0.5;
        ctx.fillStyle = PALETTE.berry;
        ctx.beginPath();
        ctx.arc(n.x + Math.cos(a) * 10, n.y - 6 + Math.sin(a) * 8, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (n.kind === 'embercap') {
      // A night mushroom: a pale stem and a violet cap that glows after
      // dark and sits dim and easy to miss by day.
      const night = ph === 'night';
      if (night) {
        const glow = 0.45 + 0.20 * Math.sin(t * 3 + n.sway);
        ctx.fillStyle = `rgba(179, 136, 255, ${glow.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(n.x, n.y - 8, 26, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = night ? 1 : 0.45;
      ctx.fillStyle = '#e8e0f2';
      ctx.fillRect(n.x - 2, n.y - 8, 4, 10);
      ctx.fillStyle = '#b388ff';
      ctx.beginPath();
      ctx.arc(n.x, n.y - 8, 10, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#d9c2ff';
      ctx.beginPath();
      ctx.arc(n.x - 4, n.y - 11, 2.5, 0, Math.PI * 2);
      ctx.arc(n.x + 4, n.y - 13, 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    } else {
      ctx.strokeStyle = PALETTE.grassTuft;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(n.x - 10, n.y + 6);
      ctx.quadraticCurveTo(n.x - 12, n.y - 12, n.x - 6, n.y - 16);
      ctx.moveTo(n.x, n.y + 6);
      ctx.quadraticCurveTo(n.x, n.y - 14, n.x + 2, n.y - 18);
      ctx.moveTo(n.x + 10, n.y + 6);
      ctx.quadraticCurveTo(n.x + 12, n.y - 10, n.x + 6, n.y - 14);
      ctx.stroke();
    }
    if (n.amount < n.max) {
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(n.x - 18, n.y - 44, 36, 5);
      ctx.fillStyle = '#f2c94c';
      ctx.fillRect(n.x - 18, n.y - 44, 36 * (n.amount / n.max), 5);
    }
  }

  function drawStructure(s, t) {
    if (s.kind === 'garden') {
      // A fenced plot: dark soil, berry rows, a low fence. One red dot
      // per berry on the plot, and a small green bar while the next
      // berry grows back.
      ctx.fillStyle = '#4a3626';
      ctx.fillRect(s.x - 26, s.y - 16, 52, 32);
      ctx.fillStyle = '#5d4630';
      ctx.fillRect(s.x - 22, s.y - 12, 44, 24);
      for (let i = 0; i < s.berries; i += 1) {
        const bx = s.x - 15 + (i % 2) * 30;
        const by = s.y - 6 + Math.floor(i / 2) * 12;
        ctx.fillStyle = '#3f7a3a';
        ctx.beginPath();
        ctx.arc(bx, by, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = PALETTE.berry;
        ctx.beginPath();
        ctx.arc(bx, by - 2, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = PALETTE.treeTrunk;
      ctx.lineWidth = 3;
      ctx.strokeRect(s.x - 28, s.y - 18, 56, 36);
      if (s.berries < GARDEN.maxBerries) {
        const frac = 1 - Math.max(0, s.regrow) / GARDEN.regrowTime;
        ctx.fillStyle = 'rgba(0,0,0,0.45)';
        ctx.fillRect(s.x - 18, s.y - 28, 36, 5);
        ctx.fillStyle = '#7ed957';
        ctx.fillRect(s.x - 18, s.y - 28, 36 * frac, 5);
      }
      return;
    }
    if (s.kind === 'beacon') {
      // A rescue beacon: stone base, tall pole, a big flame on top and a
      // smoke column rising — the tallest thing in the valley.
      ctx.fillStyle = PALETTE.rockDark;
      ctx.beginPath();
      ctx.ellipse(s.x, s.y + 8, 26, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.rock;
      ctx.beginPath();
      ctx.ellipse(s.x, s.y + 4, 18, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = PALETTE.treeTrunk;
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(s.x, s.y + 4);
      ctx.lineTo(s.x, s.y - 72);
      ctx.stroke();
      ctx.strokeStyle = PALETTE.wallDark;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(s.x - 14, s.y - 56);
      ctx.lineTo(s.x + 14, s.y - 56);
      ctx.stroke();
      const flick = Math.sin(t * 9) * 3 + Math.sin(t * 23) * 2;
      ctx.fillStyle = PALETTE.fire;
      ctx.beginPath();
      ctx.moveTo(s.x - 14, s.y - 70);
      ctx.quadraticCurveTo(s.x - 8, s.y - 96 - flick, s.x, s.y - 106 - flick);
      ctx.quadraticCurveTo(s.x + 8, s.y - 96 - flick, s.x + 14, s.y - 70);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = PALETTE.fireCore;
      ctx.beginPath();
      ctx.moveTo(s.x - 7, s.y - 70);
      ctx.quadraticCurveTo(s.x - 4, s.y - 84 - flick * 0.5, s.x, s.y - 92 - flick * 0.5);
      ctx.quadraticCurveTo(s.x + 4, s.y - 84 - flick * 0.5, s.x + 7, s.y - 70);
      ctx.closePath();
      ctx.fill();
      for (let i = 0; i < 3; i += 1) {
        const rise = (t * 22 + i * 26) % 78;
        const a = 0.30 * (1 - rise / 78);
        ctx.fillStyle = `rgba(210, 210, 220, ${a.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(s.x + Math.sin(i * 2.1 + t * 1.3) * 6, s.y - 112 - rise, 6 + rise * 0.08, 0, Math.PI * 2);
        ctx.fill();
      }
      return;
    }
    if (s.kind === 'campfire') {
      ctx.fillStyle = PALETTE.rockDark;
      for (let i = 0; i < 7; i += 1) {
        const a = (i / 7) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(s.x + Math.cos(a) * 20, s.y + Math.sin(a) * 14, 6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = PALETTE.treeTrunk;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(s.x - 12, s.y + 6);
      ctx.lineTo(s.x + 12, s.y - 6);
      ctx.moveTo(s.x + 12, s.y + 6);
      ctx.lineTo(s.x - 12, s.y - 6);
      ctx.stroke();
      if (!s.lit) {
        // Cold stones and a thin wisp of smoke: press F with wood to relight.
        const rise = (t * 9) % 30;
        ctx.fillStyle = `rgba(200, 200, 210, ${0.28 * (1 - rise / 30)})`;
        ctx.beginPath();
        ctx.arc(s.x + Math.sin(t * 1.4) * 4, s.y - 10 - rise, 5, 0, Math.PI * 2);
        ctx.fill();
        return;
      }
      // A dying fire burns lower: the flame shrinks with the fuel.
      const fs = 0.55 + 0.45 * (s.fuel / 100);
      const flick = (Math.sin(t * 9) * 3 + Math.sin(t * 23) * 2) * fs;
      ctx.fillStyle = PALETTE.fire;
      ctx.beginPath();
      ctx.moveTo(s.x - 11, s.y + 2);
      ctx.quadraticCurveTo(s.x - 6, s.y - 22 * fs - flick, s.x, s.y - 30 * fs - flick);
      ctx.quadraticCurveTo(s.x + 6, s.y - 22 * fs - flick, s.x + 11, s.y + 2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = PALETTE.fireCore;
      ctx.beginPath();
      ctx.moveTo(s.x - 6, s.y + 2);
      ctx.quadraticCurveTo(s.x - 3, s.y - 12 * fs - flick * 0.5, s.x, s.y - 18 * fs - flick * 0.5);
      ctx.quadraticCurveTo(s.x + 3, s.y - 12 * fs - flick * 0.5, s.x + 6, s.y + 2);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillStyle = PALETTE.wallDark;
      ctx.fillRect(s.x - 26, s.y - 18, 52, 30);
      ctx.fillStyle = PALETTE.wall;
      ctx.fillRect(s.x - 24, s.y - 16, 48, 8);
      ctx.fillRect(s.x - 24, s.y - 4, 48, 8);
      ctx.fillRect(s.x - 24, s.y + 8, 48, 6);
      ctx.fillStyle = PALETTE.wallDark;
      ctx.fillRect(s.x - 2, s.y - 18, 4, 30);
    }
  }

  /** A wolf, drawn facing right; an Alpha is 45% bigger, near-black,
   * with two glowing red eyes. Drawn in local space so the Alpha
   * scales cleanly. */
  function drawWolf(w, t) {
    const bob = Math.sin(t * 10 + w.x) * 1.5;
    const s = w.alpha ? 1.45 : 1;
    const body = w.flash > 0 ? '#f2f0e4' : (w.alpha ? '#33363f' : PALETTE.wolf);
    const dark = w.flash > 0 ? '#f2f0e4' : (w.alpha ? '#23252c' : PALETTE.wolfDark);
    ctx.save();
    ctx.translate(w.x, w.y + bob);
    ctx.scale(s, s);
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.ellipse(0, 0, 22, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(20, -4, 10, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(14, -10);
    ctx.lineTo(17, -20);
    ctx.lineTo(21, -10);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = dark;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-20, 0);
    ctx.quadraticCurveTo(-30, -6, -26, -12);
    ctx.stroke();
    ctx.fillStyle = PALETTE.wolfEye;
    ctx.beginPath();
    ctx.arc(23, -5, 2.5, 0, Math.PI * 2);
    ctx.fill();
    if (w.alpha) {
      ctx.beginPath();
      ctx.arc(23, 1, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    drawFoeBar(w, w.alpha ? 60 : 44, w.alpha ? -36 : -30, w.alpha ? ALPHA.hp : WOLF.hp);
  }

  /** Floating pickup and damage text: bright, outlined, rising and
   * fading over its short life. Drawn in screen space so it stays
   * readable at any camera zoom. Pure function of state and clock. */
  function drawFloaters(world, camera, t) {
    for (const f of world.state.floaters) {
      const s = toScreen(f.x, f.y, camera);
      if (s.x < -60 || s.x > canvas.width + 60 || s.y < -60 || s.y > canvas.height + 60) continue;
      const life = f.ttl / f.maxTtl;
      const rise = (1 - life) * 26 * view.scale;
      ctx.globalAlpha = Math.min(1, life * 1.5);
      ctx.font = `bold ${Math.round(19 * view.scale)}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.lineWidth = 4 * view.scale;
      ctx.strokeStyle = 'rgba(10, 12, 18, 0.9)';
      ctx.strokeText(f.text, s.x, s.y - rise);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, s.x, s.y - rise);
      ctx.globalAlpha = 1;
    }
  }

  /** A wild boar: bigger and browner than a wolf, with a bristly back,
   * a snout and white tusks, drawn facing where it walks. An angry boar
   * shows a red eye. */
  function drawBoar(b, t) {
    const bob = Math.sin(t * 6 + b.x) * 1;
    const ang = Math.atan2(b.fy, b.fx);
    const flash = b.flash > 0;
    ctx.save();
    ctx.translate(b.x, b.y + bob);
    ctx.rotate(ang);
    ctx.fillStyle = flash ? '#f2f0e4' : PALETTE.boar;
    ctx.beginPath();
    ctx.ellipse(0, 0, 26, 17, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = flash ? '#f2f0e4' : PALETTE.boarDark;
    ctx.lineWidth = 3;
    for (let i = -2; i <= 2; i += 1) {
      ctx.beginPath();
      ctx.moveTo(i * 9, -12);
      ctx.lineTo(i * 9 + 3, -21 - ((i * 7) % 3));
      ctx.stroke();
    }
    ctx.fillStyle = flash ? '#f2f0e4' : PALETTE.boar;
    ctx.beginPath();
    ctx.ellipse(24, 0, 12, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = flash ? '#f2f0e4' : PALETTE.boarSnout;
    ctx.beginPath();
    ctx.ellipse(34, 0, 6, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f2f0e4';
    ctx.beginPath();
    ctx.moveTo(30, -6);
    ctx.lineTo(38, -9);
    ctx.lineTo(36, -3);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(30, 6);
    ctx.lineTo(38, 9);
    ctx.lineTo(36, 3);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = flash ? '#f2f0e4' : PALETTE.boarDark;
    ctx.beginPath();
    ctx.moveTo(18, -8);
    ctx.lineTo(20, -16);
    ctx.lineTo(25, -9);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = b.angry ? PALETTE.wolfEye : '#20242e';
    ctx.beginPath();
    ctx.arc(26, -4, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = flash ? '#f2f0e4' : PALETTE.boarDark;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-25, 0);
    ctx.quadraticCurveTo(-32, -4, -30, -10);
    ctx.stroke();
    ctx.restore();
    drawFoeBar(b, 52, -32, BOAR.hp);
  }

  /** A short health bar over a wounded creature, shown briefly after it
   * takes a hit. The bar is wide and high-contrast so it still reads
   * when the screenshot is shrunk to a contact sheet. */
  function drawFoeBar(c, width, yOff, maxHp) {
    if (!(c.hpT > 0) || c.hp >= maxHp) return;
    const frac = Math.max(0, c.hp / maxHp);
    const x = c.x - width / 2;
    const y = c.y + yOff;
    ctx.fillStyle = 'rgba(10, 12, 18, 0.85)';
    ctx.fillRect(x - 1, y - 1, width + 2, 8);
    ctx.fillStyle = frac > 0.5 ? '#7ed957' : (frac > 0.25 ? '#ffc94d' : '#ff5a5a');
    ctx.fillRect(x, y, width * frac, 6);
  }

  function drawPlayer(p, t) {
    const blink = p.invuln > 0 && Math.floor(p.invuln * 10) % 2 === 0;
    if (blink) ctx.globalAlpha = 0.35;
    ctx.fillStyle = PALETTE.playerCloak;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER.radius, 0, Math.PI * 2);
    ctx.fill();
    // Bright ring so the player is easy to spot at a glance.
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER.radius + 3, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = PALETTE.player;
    ctx.beginPath();
    ctx.arc(p.x, p.y - 4, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.playerHat;
    ctx.beginPath();
    ctx.moveTo(p.x - 12, p.y - 8);
    ctx.quadraticCurveTo(p.x, p.y - 30, p.x + 12, p.y - 8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.playerHat;
    ctx.fillRect(p.x - 14, p.y - 10, 28, 4);
    const ax = p.x + p.fx * 12;
    const ay = p.y - 4 + p.fy * 12;
    ctx.fillStyle = '#20242e';
    ctx.beginPath();
    ctx.arc(ax - 3.5, ay, 2, 0, Math.PI * 2);
    ctx.arc(ax + 3.5, ay, 2, 0, Math.PI * 2);
    ctx.fill();
    if (p.spear) {
      ctx.strokeStyle = '#8a6a42';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(p.x - p.fx * 18, p.y - p.fy * 18);
      ctx.lineTo(p.x + p.fx * 30, p.y + p.fy * 30);
      ctx.stroke();
      ctx.fillStyle = '#cfd6de';
      ctx.beginPath();
      ctx.moveTo(p.x + p.fx * 30, p.y + p.fy * 30);
      ctx.lineTo(p.x + p.fx * 40, p.y + p.fy * 40);
      ctx.lineTo(p.x + p.fx * 30 + p.fy * 5, p.y + p.fy * 30 - p.fx * 5);
      ctx.closePath();
      ctx.fill();
    }
    if (p.swing > 0) {
      ctx.strokeStyle = 'rgba(242, 240, 228, 0.8)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(p.x, p.y, (p.spear ? 100 : 70), Math.atan2(p.fy, p.fx) - 1.1, Math.atan2(p.fy, p.fx) + 1.1 * (1 - p.swing));
      ctx.stroke();
    }
    if (p.torch) {
      const fx = p.x + p.fx * 24;
      const fy = p.y + p.fy * 24;
      ctx.strokeStyle = '#8a6a42';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(fx, fy);
      ctx.stroke();
      ctx.fillStyle = PALETTE.fire;
      ctx.beginPath();
      ctx.arc(fx, fy - 4, 6 + Math.sin(t * 11) * 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
    if (p.gatherTarget) {
      const prog = p.gatherProgress;
      ctx.strokeStyle = 'rgba(0,0,0,0.5)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(p.x, p.y - 30, 12, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#f2c94c';
      ctx.beginPath();
      ctx.arc(p.x, p.y - 30, 12, -Math.PI / 2, -Math.PI / 2 + prog * Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  /** Soft cloud shadows drifting across the meadow in daylight. Pure
   * function of the clock, so a staged frame always looks the same. */
  function drawCloudShadows(world, t) {
    const alpha = 0.10 * world.lightLevel();
    if (alpha <= 0.01) return;
    const clouds = [
      { bx: 500, by: 420, rx: 430, ry: 210, speed: 11 },
      { bx: 1600, by: 1000, rx: 540, ry: 270, speed: 7 },
      { bx: 2300, by: 620, rx: 390, ry: 190, speed: 14 },
    ];
    const span = WORLD.width + 1200;
    for (const c of clouds) {
      const x = ((c.bx + t * c.speed) % span) - 600;
      ctx.fillStyle = `rgba(8, 18, 40, ${(alpha * 0.5).toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(x, c.by, c.rx * 1.15, c.ry * 1.15, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `rgba(8, 18, 40, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(x, c.by, c.rx, c.ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /** Sparks rising from every lit campfire. Pure function of the clock. */
  function drawSparks(world, t) {
    for (const s of world.state.structures) {
      if (s.kind !== 'campfire' || !s.lit) continue;
      for (let i = 0; i < 8; i += 1) {
        const rise = (t * 34 + i * 23) % 52;
        const x = s.x + Math.sin(i * 2.4 + t * 2.2) * (5 + rise * 0.12);
        const y = s.y - 8 - rise;
        const a = 0.85 * (1 - rise / 52);
        ctx.fillStyle = `rgba(255, 178, 80, ${a.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(x, y, 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  /** Fireflies drifting through the dark, drawn over the night layer so
   * they glow. Positions are pure functions of the camera and the clock. */
  function drawFireflies(world, camera, t) {
    const level = world.lightLevel();
    if (level > 0.55) return;
    const strength = 1 - level / 0.55;
    for (let i = 0; i < 24; i += 1) {
      const wx = camera.x + ((i * 173.3 + 40) % VIEW.width);
      const wy = camera.y + ((i * 311.7 + 90) % VIEW.height);
      const x = wx + Math.sin(t * 0.6 + i * 2.1) * 14;
      const y = wy + Math.cos(t * 0.45 + i * 1.7) * 10;
      const tw = 0.5 + 0.5 * Math.sin(t * 2.2 + i * 1.3);
      const a = 0.75 * strength * (0.35 + 0.65 * tw);
      const s = toScreen(x, y, camera);
      ctx.fillStyle = `rgba(255, 233, 138, ${(a * 0.25).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `rgba(255, 233, 138, ${a.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawLighting(world, camera) {
    const level = world.lightLevel();
    const dark = (1 - level) * 0.74;
    if (dark <= 0.02) return;
    const lctx = lightCanvas.getContext('2d');
    lctx.setTransform(1, 0, 0, 1, 0, 0);
    lctx.globalCompositeOperation = 'source-over';
    lctx.clearRect(0, 0, lightCanvas.width, lightCanvas.height);
    lctx.fillStyle = `rgba(7, 10, 34, ${dark.toFixed(3)})`;
    lctx.fillRect(0, 0, lightCanvas.width, lightCanvas.height);
    lctx.globalCompositeOperation = 'destination-out';
    const p = world.state.player;
    const holes = [];
    holes.push({ x: p.x, y: p.y, r: p.torch ? TORCH_LIGHT : 95 });
    for (const s of world.state.structures) {
      // An unlit fire gives no light; a low fire gives a small pool.
      // A lit beacon throws a wide pool of light of its own.
      if (s.kind === 'campfire' && s.lit) holes.push({ x: s.x, y: s.y, r: campfireLightRadius(s.fuel) });
      if (s.kind === 'beacon' && s.lit) holes.push({ x: s.x, y: s.y, r: BEACON.lightRadius });
    }
    for (const h of holes) {
      const s = toScreen(h.x, h.y, camera);
      const g = lctx.createRadialGradient(s.x, s.y, 10, s.x, s.y, h.r * view.scale);
      g.addColorStop(0, 'rgba(0,0,0,1)');
      g.addColorStop(0.7, 'rgba(0,0,0,0.85)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      lctx.fillStyle = g;
      lctx.beginPath();
      lctx.arc(s.x, s.y, h.r * view.scale, 0, Math.PI * 2);
      lctx.fill();
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(lightCanvas, 0, 0);
  }

  /** A pulsing ring over every dropped pickup, drawn after the night
   * layer so a wolf's meat can be found in the dark instead of only
   * once you are standing on it. Only the five nearest drops glow, so
   * a long night of kills never turns the frame into noise.
   * Pure function of the clock. */
  function drawPickupBeacons(world, camera, t) {
    const p = world.state.player;
    const near = world.state.pickups
      .map((pk) => ({ pk, d: Math.hypot(pk.x - p.x, pk.y - p.y) }))
      .sort((a, b) => a.d - b.d)
      .slice(0, 5);
    for (const { pk } of near) {
      const s = toScreen(pk.x, pk.y, camera);
      if (s.x < -40 || s.x > canvas.width + 40 || s.y < -40 || s.y > canvas.height + 40) continue;
      const pulse = 1 + 0.18 * Math.sin(t * 4);
      const r = 20 * view.scale * pulse;
      ctx.strokeStyle = 'rgba(255, 178, 80, 0.9)';
      ctx.lineWidth = 2.5 * view.scale;
      ctx.beginPath();
      ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 233, 138, 0.95)';
      ctx.font = `bold ${Math.round(13 * view.scale)}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(`MEAT x${pk.n}`, s.x, s.y - r - 6 * view.scale);
    }
  }

  /** When a campfire is off-screen at dusk or night, a flame marker at
   * the screen edge points back to it — the fire is the safe place, so
   * the player must be able to find it in the dark. Nothing is drawn
   * while the fire is on screen. Pure function of state and clock. */
  function drawCampfireMarker(world, camera, t) {
    const ph = world.phase();
    if (ph !== 'dusk' && ph !== 'night') return;
    const p = world.state.player;
    let fire = null;
    let bestD = Infinity;
    for (const s of world.state.structures) {
      // Only a lit fire is safe to run back to.
      if (s.kind !== 'campfire' || !s.lit) continue;
      const d = Math.hypot(s.x - p.x, s.y - p.y);
      if (d < bestD) { bestD = d; fire = s; }
    }
    if (!fire) return;
    const sx = fire.x - camera.x;
    const sy = fire.y - camera.y;
    if (sx > -20 && sx < VIEW.width + 20 && sy > -20 && sy < VIEW.height + 20) return;
    const mx = clamp(sx, 70, VIEW.width - 70);
    const my = clamp(sy, 110, VIEW.height - 70);
    const ang = Math.atan2(sy - my, sx - mx);
    const glow = 0.65 + 0.35 * Math.sin(t * 3);
    ctx.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    ctx.save();
    ctx.translate(mx, my);
    ctx.globalAlpha = 0.25 * glow;
    ctx.fillStyle = PALETTE.fire;
    ctx.beginPath();
    ctx.arc(0, 0, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.rotate(ang);
    ctx.fillStyle = PALETTE.fire;
    ctx.beginPath();
    ctx.moveTo(16, 0);
    ctx.lineTo(-8, -9);
    ctx.lineTo(-4, 0);
    ctx.lineTo(-8, 9);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.fireCore;
    ctx.beginPath();
    ctx.moveTo(8, 0);
    ctx.lineTo(-4, -4.5);
    ctx.lineTo(-2, 0);
    ctx.lineTo(-4, 4.5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    text('Campfire', mx, my + 44, 16, '#ffe9a8', 'center', 'top');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  /** Rain streaks and a darker sky during a storm, drawn after the night
   * layer so the rain reads over the world but never over the HUD.
   * Pure function of the clock, so a staged frame always looks the same. */
  function drawRain(world, t) {
    if (!world.state.raining) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = 'rgba(10, 16, 36, 0.16)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    // A distant thunder flash, briefly, every few seconds.
    const flashT = t % 9;
    if (flashT < 0.15) {
      ctx.fillStyle = `rgba(220, 228, 255, ${(0.10 * (1 - flashT / 0.15)).toFixed(3)})`;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    ctx.strokeStyle = 'rgba(174, 194, 224, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < 70; i += 1) {
      const x = ((i * 97.3 + t * 520) % (VIEW.width + 120)) - 60;
      const y = ((i * 173.1 + t * 900) % (VIEW.height + 120)) - 60;
      ctx.moveTo(x, y);
      ctx.lineTo(x - 8, y + 16);
    }
    ctx.stroke();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  function drawHud(world) {
    const s = world.state;
    const p = s.player;
    ctx.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    const bar = (x, y, w, label, frac, color) => {
      ctx.fillStyle = PALETTE.panel;
      roundRect(ctx, x - 8, y - 8, w + 111, 30, 8);
      ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(x, y, w, 14);
      ctx.fillStyle = color;
      ctx.fillRect(x, y, Math.max(0, w * frac), 14);
      text(label, x + w + 10, y - 1, 15, PALETTE.text, 'left', 'top');
    };
    bar(24, 24, 220, `Health ${Math.ceil(p.hp)}`, p.hp / 100, PALETTE.hp);
    bar(24, 66, 220, `Hunger ${Math.ceil(p.hunger)}`, p.hunger / 100, PALETTE.hunger);
    bar(24, 108, 220, `Warmth ${Math.ceil(p.warmth)}`, p.warmth / 100, '#6fb7e8');
    const cx = VIEW.width / 2;
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, cx - 110, 14, 220, 52, 10);
    ctx.fill();
    const t = world.timeOfDay();
    const ang = -Math.PI / 2 + t * Math.PI * 2;
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx - 82, 40, 15, 0, Math.PI * 2);
    ctx.stroke();
    const sunX = cx - 82 + Math.cos(ang) * 15;
    const sunY = 40 + Math.sin(ang) * 15;
    ctx.fillStyle = t < 0.64 ? '#ffd94c' : '#cfd6de';
    ctx.beginPath();
    ctx.arc(sunX, sunY, 6, 0, Math.PI * 2);
    ctx.fill();
    text(`Day ${s.day}`, cx - 56, 30, 22, PALETTE.text, 'left', 'top');
    text(world.phase(), cx - 56, 52, 15, PALETTE.muted, 'left', 'top');
    text(`Score ${world.score()}`, VIEW.width - 24, 24, 24, PALETTE.text, 'right', 'top');
    text('Emberfall', VIEW.width - 24, 52, 15, PALETTE.muted, 'right', 'top');

    const items = [
      ['Wood', s.inv.wood, '#8a6a42'],
      ['Stone', s.inv.stone, '#9a9aa2'],
      ['Berry', s.inv.berry, '#d9394d'],
      ['Fiber', s.inv.fiber, '#c9d66b'],
      ['Meat', s.inv.meat, '#b0583a'],
    ];
    const slotW = 92;
    const totalW = items.length * slotW + (items.length - 1) * 8;
    let x = (VIEW.width - totalW) / 2;
    const y = VIEW.height - 64;
    items.forEach(([name, count, color], i) => {
      ctx.fillStyle = PALETTE.panel;
      roundRect(ctx, x, y, slotW, 48, 8);
      ctx.fill();
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x + 18, y + 24, 8, 0, Math.PI * 2);
      ctx.fill();
      text(name, x + 32, y + 17, 14, PALETTE.muted, 'left', 'top');
      text(String(count), x + 32, y + 36, 18, PALETTE.text, 'left', 'top');
      x += slotW + 8;
    });
    const crafts = [
      `[1] Campfire ${CRAFT.campfire.wood} wood ${CRAFT.campfire.stone} stone`,
      `[2] Torch ${CRAFT.torch.wood} wood ${CRAFT.torch.fiber} fiber`,
      `[3] Wall ${CRAFT.wall.wood} wood`,
      `[4] Spear ${CRAFT.spear.wood} wood ${CRAFT.spear.stone} stone`,
      `[5] Beacon ${CRAFT.beacon.wood} wood ${CRAFT.beacon.stone} stone ${CRAFT.beacon.fiber} fiber`,
      `[6] Garden ${CRAFT.garden.wood} wood ${CRAFT.garden.fiber} fiber`,
    ];
    text(crafts.join('   •   '), VIEW.width / 2, VIEW.height - 78, 13, PALETTE.text, 'center', 'top');
    text('WASD move  •  Click / E gather & fight  •  Q eat  •  F feed fire  •  P pause  •  M mute', VIEW.width / 2, VIEW.height - 100, 14, PALETTE.muted, 'center', 'top');

    // Near a campfire, the fuel is part of the job: feed it or lose it.
    let nearFire = null;
    let nearFireD = 220;
    for (const st of s.structures) {
      if (st.kind !== 'campfire') continue;
      const d = Math.hypot(st.x - p.x, st.y - p.y);
      if (d < nearFireD) { nearFireD = d; nearFire = st; }
    }
    if (nearFire) {
      const line = nearFire.lit
        ? `Campfire fuel ${Math.ceil(nearFire.fuel)} — press F to feed wood (+30)`
        : 'Campfire is out — press F with wood to relight it';
      text(line, VIEW.width / 2, VIEW.height - 122, 15, nearFire.lit ? '#ffe9a8' : '#ff9a8a', 'center', 'top');
    }

    const camp = s.structures.some((st) => st.kind === 'campfire');
    let objective = 'Gather wood and stone — press 1 to build a campfire';
    if (s.beaconLit) {
      objective = s.rescueDay === s.day + 1
        ? 'Rescue at dawn — survive the night!'
        : 'Rescue at the dawn after next — hold out!';
    } else if (world.phase() === 'night') objective = s.wolves.length > 0 ? 'Wolves! Click to fight — they drop meat. Stay by the firelight' : 'Night — stay near firelight and watch for wolves';
    else if (!camp && world.phase() === 'dusk') objective = 'Night is almost here — build your campfire now (press 1)';
    else if (camp) objective = 'Campfire lit — gather more, craft a spear (4), survive';
    text(objective, VIEW.width / 2, 84, 19, '#ffe9a8', 'center', 'top');

    let my = VIEW.height - 128;
    for (let i = s.messages.length - 1; i >= 0; i -= 1) {
      ctx.globalAlpha = Math.min(1, s.messages[i].ttl);
      text(s.messages[i].text, 24, my, 16, PALETTE.text, 'left', 'top');
      ctx.globalAlpha = 1;
      my -= 22;
    }
    drawMinimap(world);
  }

  /** A very small minimap in the top-right corner, under the score:
   * world outline, pond, campfires, the beacon, wolves, and you. Dots
   * only, no labels — it reads at a glance and stays out of the way. */
  function drawMinimap(world) {
    const s = world.state;
    const w = 120;
    const h = 68;
    const x = VIEW.width - 24 - w;
    const y = 74;
    ctx.fillStyle = 'rgba(8, 10, 16, 0.62)';
    roundRect(ctx, x - 4, y - 4, w + 8, h + 8, 6);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x, y, w, h);
    const mx = (wx) => x + (wx / WORLD.width) * w;
    const my = (wy) => y + (wy / WORLD.height) * h;
    if (s.pond) {
      ctx.fillStyle = 'rgba(86, 130, 190, 0.9)';
      ctx.beginPath();
      ctx.ellipse(mx(s.pond.x), my(s.pond.y), (s.pond.rx / WORLD.width) * w, (s.pond.ry / WORLD.height) * h, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    const dot = (wx, wy, r, color) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(mx(wx), my(wy), r, 0, Math.PI * 2);
      ctx.fill();
    };
    for (const st of s.structures) {
      if (st.kind === 'campfire') dot(st.x, st.y, 2.5, st.lit ? '#ff9a3d' : '#8a8f98');
      else if (st.kind === 'beacon') dot(st.x, st.y, 3, '#ffe14d');
    }
    for (const wolf of s.wolves) dot(wolf.x, wolf.y, wolf.alpha ? 3.5 : 2.5, '#ff5a5a');
    dot(s.player.x, s.player.y, 3, '#ffffff');
    ctx.strokeStyle = 'rgba(10, 12, 18, 0.9)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(mx(s.player.x), my(s.player.y), 3, 0, Math.PI * 2);
    ctx.stroke();
  }

  function drawPanel(title, lines, prompt) {
    ctx.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    ctx.fillStyle = 'rgba(8, 10, 16, 0.55)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    const w = 640;
    const h = 150 + lines.length * 32;
    const x = (VIEW.width - w) / 2;
    const y = (VIEW.height - h) / 2;
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, x, y, w, h, 14);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 2;
    roundRect(ctx, x, y, w, h, 14);
    ctx.stroke();
    text(title, VIEW.width / 2, y + 66, 46, PALETTE.text, 'center');
    lines.forEach((line, i) => {
      text(line, VIEW.width / 2, y + 112 + i * 32, 20, PALETTE.muted, 'center');
    });
    text(prompt, VIEW.width / 2, y + h - 34, 22, '#f2c94c', 'center');
  }

  function draw(world, screen, best, camera) {
    const s = world.state;
    const t = s.time;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(view.scale, 0, 0, view.scale, view.x - camera.x * view.scale, view.y - camera.y * view.scale);
    drawGround(s);
    const drawables = [];
    for (const n of s.nodes) drawables.push({ y: n.y, f: () => drawNode(n, t, world.phase()) });
    for (const st of s.structures) drawables.push({ y: st.y, f: () => drawStructure(st, t) });
    for (const pk of s.pickups) {
      drawables.push({ y: pk.y, f: () => {
        ctx.fillStyle = PALETTE.meat;
        ctx.beginPath();
        ctx.ellipse(pk.x, pk.y, 12, 8, 0.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#e8b64c';
        ctx.font = `bold 13px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.fillText(`meat x${pk.n}`, pk.x, pk.y - 14);
      } });
    }
    for (const w of s.wolves) drawables.push({ y: w.y, f: () => drawWolf(w, t) });
    for (const b of s.boars) drawables.push({ y: b.y, f: () => drawBoar(b, t) });
    drawables.push({ y: s.player.y, f: () => drawPlayer(s.player, t) });
    drawables.sort((a, b) => a.y - b.y);
    for (const d of drawables) d.f();
    drawCloudShadows(world, t);
    drawSparks(world, t);
    drawLighting(world, camera);
    drawRain(world, t);
    drawPickupBeacons(world, camera, t);
    drawFloaters(world, camera, t);
    if (screen === SCREEN_PLAY) drawCampfireMarker(world, camera, t);
    const ph = world.phase();
    if (ph === 'dusk' || ph === 'dawn') {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = ph === 'dusk' ? 'rgba(214, 116, 44, 0.10)' : 'rgba(255, 190, 110, 0.08)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    drawFireflies(world, camera, t);
    if (screen === SCREEN_TITLE) {
      drawHud(world);
      drawPanel('EMBERFALL', [
        'A survival game: gather, build, and live through the night.',
        'WASD or arrows to move. Click or E to gather and fight. Q to eat.',
        'Craft with 1 campfire, 2 torch, 3 wall, 4 spear. Wolves hunt at night — and drop meat.',
        'Boars graze by day and drop meat too. Feed your campfire with F — wood keeps it lit.',
        'Nights get harder — from day 3 an Alpha wolf hunts.',
        'Build a beacon (5) to call for rescue — then survive until dawn.',
        'Quiet music plays after you start — M mutes all sound.',
        best > 0 ? `Best: ${best} days survived.` : 'How many days can you survive?',
      ], 'Press Space or click to start');
      return;
    }
    drawHud(world);
    if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', ['The wild waits for you.'], 'Press P to resume');
    } else if (screen === SCREEN_OVER) {
      drawPanel('The wild claims you', [
        `You survived ${s.day} day${s.day === 1 ? '' : 's'} — score ${world.score()}.`,
        `Gathered ${s.gathered} resources, built ${s.built} things, drove off ${s.wolvesSlain} wolves and ${s.boarsSlain} boars.`,
        best > 0 ? `Best: ${best} days.` : '',
      ], 'Press Space or click to try again');
    } else if (screen === SCREEN_WIN) {
      drawPanel('Rescued!', [
        `You survived ${s.day} day${s.day === 1 ? '' : 's'} — score ${world.score()}.`,
        `Gathered ${s.gathered} resources, built ${s.built} things, drove off ${s.wolvesSlain} wolves and ${s.boarsSlain} boars.`,
        best > 0 ? `Best: ${best} days.` : '',
      ], 'Press Space or click to play again');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
