// Emberfall's sound: a tiny WebAudio synth, no audio files. Every call is
// guarded, so a browser with audio off or unavailable simply stays silent.

export function createAudio() {
  let ctx = null;
  let muted = false;

  function ensure() {
    try {
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        ctx = new AC();
      }
      if (ctx.state === 'suspended') void ctx.resume();
      return ctx;
    } catch {
      return null;
    }
  }

  function tone(freq, dur, type, vol, slideTo) {
    if (muted) return;
    const ac = ensure();
    if (!ac) return;
    try {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, ac.currentTime);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ac.currentTime + dur);
      gain.gain.setValueAtTime(vol || 0.12, ac.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start();
      osc.stop(ac.currentTime + dur + 0.02);
    } catch {
      // Silence is fine.
    }
  }

  return {
    unlock() { ensure(); },
    /** Mute or unmute every effect; the music module has its own switch. */
    setMuted(m) { muted = !!m; },
    isMuted() { return muted; },
    chop() { tone(180, 0.08, 'square', 0.08, 90); },
    /** One gather tick, pitched by resource: wood low, stone lower,
     * berry higher, fiber mid, embercap a soft chime. */
    gatherTick(resource) {
      if (resource === 'wood') { this.chop(); return; }
      const pitch = {
        stone: [110, 'square'], berry: [520, 'sine'],
        fiber: [300, 'triangle'], embercap: [880, 'sine'],
      }[resource] || [300, 'sine'];
      tone(pitch[0], 0.07, pitch[1], 0.09, pitch[0] * 0.6);
    },
    /** A swing whoosh: a fast downward slide, quiet. */
    swing() { tone(700, 0.12, 'sawtooth', 0.05, 180); },
    /** A hit landing: a low thump. */
    thud() { tone(100, 0.12, 'sine', 0.15, 45); },
    /** A kill: two descending notes, a little heavier than a thud. */
    kill() {
      tone(220, 0.12, 'triangle', 0.12, 130);
      setTimeout(() => tone(130, 0.2, 'triangle', 0.12, 70), 90);
    },
    pickup() { tone(620, 0.09, 'sine', 0.1, 920); },
    craft() { tone(320, 0.12, 'triangle', 0.12, 520); tone(520, 0.14, 'triangle', 0.1, 780); },
    eat() { tone(440, 0.1, 'sine', 0.1, 330); },
    hurt() { tone(140, 0.25, 'sawtooth', 0.14, 70); },
    wolf() { tone(300, 0.5, 'sawtooth', 0.05, 520); },
    click() { tone(500, 0.05, 'sine', 0.08); },
  };
}
