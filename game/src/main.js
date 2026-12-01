// Emberfall's boot and the one loop: input is read every frame, the world
// advances in fixed 1/60 s steps (several in a slow frame, none in a fast
// one), the camera follows the player, and the renderer paints what is
// there. The game moves between four screens: title, play, paused and
// game over.
//
// ?seed=N fixes the world. ?shot=hero|play|build|start (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, CRAFT, PLAYER, SPEAR, STEP, VIEW, WORLD } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_BOAR_HIT, EVENT_CRAFT, EVENT_EAT, EVENT_GATHER, EVENT_HIT, EVENT_OVER, EVENT_STRIKE, EVENT_WIN, EVENT_WOLF } from './world.js';
import { ACTION_CONFIRM, ACTION_EAT, ACTION_MUTE, ACTION_PAUSE, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createMusic } from './music.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(seed, createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();
const music = createMusic();

const camera = { x: 0, y: 0 };

function clampCamera() {
  camera.x = Math.max(0, Math.min(WORLD.width - VIEW.width, camera.x));
  camera.y = Math.max(0, Math.min(WORLD.height - VIEW.height, camera.y));
}

function snapCamera() {
  const p = world.state.player;
  camera.x = p.x - VIEW.width / 2;
  camera.y = p.y - VIEW.height / 2;
  clampCamera();
}

function followCamera(dt) {
  const p = world.state.player;
  const tx = p.x - VIEW.width / 2;
  const ty = p.y - VIEW.height / 2;
  const k = Math.min(1, dt * 5);
  camera.x += (tx - camera.x) * k;
  camera.y += (ty - camera.y) * k;
  clampCamera();
}

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  snapCamera();
  let painted = 0;
  function paint() {
    renderer.draw(world, scene.screen, readBest(), camera);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  const audioApi = audio;
  const musicApi = music;
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let muted = false;

  function announce(message) {
    status.textContent = message;
  }

  /** M mutes music and effects together. */
  function toggleMute() {
    muted = !muted;
    audioApi.setMuted(muted);
    musicApi.setMuted(muted);
    announce(muted ? 'Sound off — press M to turn it back on.' : 'Sound on.');
  }

  function startGame() {
    world.reset();
    snapCamera();
    accumulator = 0;
    screen = SCREEN_PLAY;
    audioApi.unlock();
    // A user gesture started the game, so the music may start too.
    musicApi.setPaused(false);
    musicApi.start();
    announce(`Day 1. Gather wood and stone — build a campfire before night.`);
  }

  function endGame() {
    screen = SCREEN_OVER;
    musicApi.setPaused(true);
    if (world.state.day > best) {
      best = world.state.day;
      saveBest(best);
    }
    announce(`The wild claims you. You survived ${world.state.day} days. Score ${world.score()}.`);
  }

  function endWin() {
    screen = SCREEN_WIN;
    musicApi.setPaused(true);
    if (world.state.day > best) {
      best = world.state.day;
      saveBest(best);
    }
    announce(`Rescued! You survived ${world.state.day} days. Score ${world.score()}.`);
  }

  function mouseWorld() {
    const m = input.mousePos();
    const rect = canvas.getBoundingClientRect();
    const scale = Math.min(rect.width / VIEW.width, rect.height / VIEW.height);
    const ox = (rect.width - VIEW.width * scale) / 2;
    const oy = (rect.height - VIEW.height * scale) / 2;
    return {
      x: camera.x + (m.x - ox) / scale,
      y: camera.y + (m.y - oy) / scale,
    };
  }

  function playInput(attackKey) {
    const mv = input.move();
    const mw = mouseWorld();
    const p = world.state.player;
    let gather = false;
    let attack = false;
    let attackX = mw.x;
    let attackY = mw.y;
    if (input.gatherHeld()) {
      if (input.mouseDown()) {
        const node = world.nearestNode(mw.x, mw.y, 70);
        if (node && Math.hypot(node.x - p.x, node.y - p.y) < PLAYER.gatherRange) {
          gather = true;
        } else {
          attack = true;
        }
      } else {
        gather = true;
      }
    }
    if (input.takeClick() && screen === SCREEN_PLAY) {
      const node = world.nearestNode(mw.x, mw.y, 70);
      if (!node || Math.hypot(node.x - p.x, node.y - p.y) >= PLAYER.gatherRange) {
        attack = true;
      }
    }
    // Space strikes toward where the player faces, so the game is fully
    // playable from the keyboard; a click already attacking wins, so one
    // press never strikes twice. Space strikes the nearest foe in range
    // when there is one: facing goes stale while gathering, so aiming at
    // facing alone misses the wolf that is already biting you. Holding
    // Space keeps swinging, gated by the attack cooldown.
    const keyAttack = attackKey || input.attackHeld();
    if (keyAttack && !attack) {
      attack = true;
      const range = p.spear ? SPEAR.range : PLAYER.attackRange;
      const wolf = world.nearestWolf(p.x, p.y, range + 22);
      const boar = world.nearestBoar(p.x, p.y, range + 22);
      const foe = [wolf, boar].filter(Boolean).sort((a, b) =>
        Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
      if (foe) {
        attackX = foe.x;
        attackY = foe.y;
      } else {
        attackX = p.x + p.fx * 120;
        attackY = p.y + p.fy * 120;
      }
    }
    return {
      mx: mv.mx, my: mv.my, gather, attack, attackX, attackY,
      craft: input.takeCraft(), feed: input.takeFeed(), eat: false,
    };
  }

  function stepGame() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) toggleMute();
    if (actions & ACTION_CONFIRM) {
      audioApi.unlock();
      audioApi.click();
    }
    if (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WIN) {
      if (actions & ACTION_CONFIRM) startGame();
      return;
    }
    if (screen === SCREEN_PAUSED) {
      if (actions & (ACTION_PAUSE | ACTION_CONFIRM)) screen = SCREEN_PLAY;
      return;
    }
    if (actions & ACTION_PAUSE) {
      screen = SCREEN_PAUSED;
      musicApi.setPaused(true);
      announce('Paused.');
      return;
    }
    const gameInput = playInput((actions & ACTION_CONFIRM) !== 0);
    if (actions & ACTION_EAT) gameInput.eat = true;
    // A swing is its own sound: it fires when the attack starts, before
    // the step decides whether it landed.
    const swung = gameInput.attack && world.state.player.attackCd <= 0;
    const events = world.step(STEP, gameInput, false);
    if (swung) audioApi.swing();
    if (events & EVENT_GATHER) audioApi.gatherTick(world.state.lastGather);
    if (events & EVENT_CRAFT) audioApi.craft();
    if (events & EVENT_EAT) audioApi.eat();
    if (events & EVENT_STRIKE) audioApi.thud();
    if (events & EVENT_HIT) {
      audioApi.hurt();
      announce(`A wolf bit you! Health ${Math.ceil(world.state.player.hp)}.`);
    }
    if (events & EVENT_BOAR_HIT) {
      audioApi.hurt();
      announce(`A boar charged you! Health ${Math.ceil(world.state.player.hp)}.`);
    }
    if (events & EVENT_WOLF) audioApi.kill();
    if (events & EVENT_OVER) endGame();
    if (events & EVENT_WIN) endWin();
    // Music follows the game, never the other way round: plain values in.
    const p = world.state.player;
    musicApi.update({
      phase: world.phase(),
      wolfNear: !!world.nearestWolf(p.x, p.y, 280),
    });
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    if (screen === SCREEN_PLAY || screen === SCREEN_TITLE) {
      while (accumulator >= STEP && (screen === SCREEN_PLAY || screen === SCREEN_TITLE)) {
        if (screen === SCREEN_TITLE) {
          // The title screen keeps the world turning over in the background,
          // and a confirm press starts the game: stepGame reads the queued
          // presses, so they must reach it, never be thrown away here.
          world.step(STEP, { mx: 0, my: 0, gather: false, attack: false, craft: null, eat: false }, true);
          stepGame();
          input.takeClick();
        } else {
          stepGame();
        }
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
      // Take the queued presses once and use them: taking them twice
      // throws the first take away and the pause and game-over screens
      // would never hear a press.
      const actions = input.takeActions();
      input.takeClick();
      if (actions & ACTION_MUTE) toggleMute();
      if (screen === SCREEN_PAUSED) {
        if (actions & (ACTION_PAUSE | ACTION_CONFIRM)) {
          screen = SCREEN_PLAY;
          musicApi.setPaused(false);
        }
      } else if (screen === SCREEN_OVER || screen === SCREEN_WIN) {
        if (actions & ACTION_CONFIRM) startGame();
      }
    }
    if (screen === SCREEN_PLAY) followCamera(1 / 60);
    else if (screen === SCREEN_TITLE) snapCamera();
    renderer.draw(world, screen, best, camera);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      musicApi.setPaused(true);
      announce('Paused.');
    }
  });

  announce('Emberfall. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
