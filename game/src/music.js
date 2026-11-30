// Emberfall's background music: a quiet procedural WebAudio loop, no audio
// files and no network. Slow soft pad chords by day, sparser lower chords
// at night, and a short low motif when a wolf closes in. It only ever
// starts after the player starts the game (a user gesture), so the
// ?shot= screenshot staging stays silent, and it never touches world
// state: main.js passes it nothing but the phase and whether a wolf is
// near. M mutes music and sound effects together (see input.js/audio.js).

export function createMusic() {
  let ac = null;
  let master = null;
  let timer = null;
  let started = false;
  let muted = false;
  let paused = false;
  let phase = 'day';
  let wolfNear = false;
  let lastMotif = -Infinity;
  let nextChord = 0;
  let chordIdx = 0;

  /** Warm daytime chords (C – G – Am – F), one every few seconds. */
  const DAY_CHORDS = [
    [130.81, 164.81, 196.00, 261.63],
    [98.00, 146.83, 196.00, 246.94],
    [110.00, 164.81, 220.00, 261.63],
    [87.31, 174.61, 220.00, 261.63],
  ];
  /** Sparse low chords for the night (Am – Em – Dm). */
  const NIGHT_CHORDS = [
    [110.00, 130.81, 164.81],
    [82.41, 123.47, 164.81],
    [73.42, 110.00, 146.83],
  ];
  const DAY_GAP = 4.5;
  const NIGHT_GAP = 7;
  const OTHER_GAP = 5.5;
  /** Quiet: the pads sit under the game, never over it. */
  const MASTER_VOL = 0.05;

  function ensure() {
    try {
      if (!ac) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        ac = new AC();
      }
      if (ac.state === 'suspended') void ac.resume();
      return ac;
    } catch {
      return null;
    }
  }

  /** One slow pad note: fades in over a second, holds, fades out. */
  function padNote(freq, when, dur, vol) {
    if (!ac || !master) return;
    try {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, when);
      gain.gain.setValueAtTime(0.0001, when);
      gain.gain.linearRampToValueAtTime(vol, when + 1.2);
      gain.gain.setValueAtTime(vol, when + Math.max(1.3, dur - 1.5));
      gain.gain.exponentialRampToValueAtTime(0.001, when + dur);
      osc.connect(gain);
      gain.connect(master);
      osc.start(when);
      osc.stop(when + dur + 0.05);
    } catch {
      // Silence is fine.
    }
  }

  /** One short motif note: quick attack, short decay. */
  function blip(freq, when, dur, vol) {
    if (!ac || !master) return;
    try {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, when);
      gain.gain.setValueAtTime(0.0001, when);
      gain.gain.linearRampToValueAtTime(vol, when + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, when + dur);
      osc.connect(gain);
      gain.connect(master);
      osc.start(when);
      osc.stop(when + dur + 0.05);
    } catch {
      // Silence is fine.
    }
  }

  function chord(freqs, when, dur) {
    freqs.forEach((f, i) => padNote(f, when, dur, i === 0 ? 0.05 : 0.032));
  }

  /** Two low notes a semitone apart: something is hunting. */
  function motif(when) {
    blip(98.00, when, 0.5, 0.05);
    blip(92.50, when + 0.55, 0.6, 0.05);
  }

  function schedule() {
    if (!ac || paused) return;
    const now = ac.currentTime;
    if (nextChord > now + 1.2) return;
    const night = phase === 'night';
    const chords = night ? NIGHT_CHORDS : DAY_CHORDS;
    const gap = night ? NIGHT_GAP : (phase === 'day' ? DAY_GAP : OTHER_GAP);
    const when = Math.max(nextChord, now + 0.05);
    chord(chords[chordIdx % chords.length], when, gap + 2);
    chordIdx += 1;
    nextChord = when + gap;
  }

  return {
    /** Start the loop. Call only from a user gesture (game start). */
    start() {
      if (started) return;
      const ctx = ensure();
      if (!ctx) return;
      started = true;
      master = ctx.createGain();
      master.gain.value = muted ? 0 : MASTER_VOL;
      master.connect(ctx.destination);
      nextChord = ctx.currentTime + 0.1;
      timer = setInterval(() => {
        try { schedule(); } catch { /* silence is fine */ }
      }, 400);
    },
    /** Plain values only: the phase and whether a wolf is close. */
    update(state) {
      phase = state.phase || 'day';
      const near = !!state.wolfNear;
      if (near && !wolfNear && ac && !paused && ac.currentTime - lastMotif > 8) {
        motif(ac.currentTime + 0.05);
        lastMotif = ac.currentTime;
      }
      wolfNear = near;
    },
    setMuted(m) {
      muted = !!m;
      if (master) master.gain.value = muted ? 0 : MASTER_VOL;
    },
    isMuted() { return muted; },
    /** Suspend the context while paused or on the game-over screen. */
    setPaused(p) {
      paused = !!p;
      if (!ac) return;
      try {
        if (paused) void ac.suspend();
        else void ac.resume();
      } catch {
        // Silence is fine.
      }
    },
    /** Stop the scheduler (tests; the game never calls this). */
    stop() {
      if (timer) {
        clearInterval(timer);
        timer = null;
      }
    },
  };
}
