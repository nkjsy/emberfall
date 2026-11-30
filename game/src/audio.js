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
    pickup() { tone(620, 0.09, 'sine', 0.1, 920); },
    craft() { tone(320, 0.12, 'triangle', 0.12, 520); tone(520, 0.14, 'triangle', 0.1, 780); },
    eat() { tone(440, 0.1, 'sine', 0.1, 330); },
    hurt() { tone(140, 0.25, 'sawtooth', 0.14, 70); },
    wolf() { tone(300, 0.5, 'sawtooth', 0.05, 520); },
    click() { tone(500, 0.05, 'sine', 0.08); },
  };
}
