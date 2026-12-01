// Synthesized sound only — Web Audio oscillators and noise, no audio files, no network.
// The audio context is created lazily on the first user gesture, so the page stays silent
// until the player starts.

export function createAudio() {
  let context = null;
  let master = null;
  let muted = false;

  function ensure() {
    if (context !== null) return true;
    try {
      const AudioContext = window.AudioContext ?? window.webkitAudioContext;
      if (!AudioContext) return false;
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = 0.16;
      master.connect(context.destination);
      return true;
    } catch {
      return false;
    }
  }

  function tone(freq, duration, type, slideTo, volume) {
    if (!ensure() || muted) return;
    try {
      if (context.state === 'suspended') void context.resume();
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      const now = context.currentTime;
      oscillator.type = type;
      oscillator.frequency.setValueAtTime(freq, now);
      if (slideTo) oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + duration);
      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
      oscillator.connect(gain);
      gain.connect(master);
      oscillator.start(now);
      oscillator.stop(now + duration + 0.02);
    } catch {
      // Sound is garnish: a failure here must never break the game.
    }
  }

  function noise(duration, volume) {
    if (!ensure() || muted) return;
    try {
      if (context.state === 'suspended') void context.resume();
      const length = Math.floor(context.sampleRate * duration);
      const buffer = context.createBuffer(1, length, context.sampleRate);
      const data = buffer.getChannelData(0);
      for (let index = 0; index < length; index += 1) {
        data[index] = (Math.random() * 2 - 1) * (1 - index / length);
      }
      const source = context.createBufferSource();
      const gain = context.createGain();
      gain.gain.value = volume;
      source.buffer = buffer;
      source.connect(gain);
      gain.connect(master);
      source.start();
    } catch {
      // Sound is garnish: a failure here must never break the game.
    }
  }

  return {
    /** Unlock audio on a gesture (start / click); safe to call any time. */
    unlock() {
      ensure();
    },
    ember(chain) {
      tone(620 + Math.min(chain, 8) * 55, 0.09, 'sine', 940 + Math.min(chain, 8) * 55, 0.5);
    },
    gate() {
      tone(440, 0.12, 'triangle', 660, 0.4);
      tone(660, 0.16, 'triangle', 880, 0.3);
    },
    graze() {
      tone(1180, 0.07, 'square', 1560, 0.22);
    },
    hit() {
      noise(0.28, 0.7);
      tone(180, 0.3, 'sawtooth', 60, 0.5);
    },
    wave() {
      tone(523, 0.1, 'triangle', null, 0.4);
      setTimeout(() => tone(659, 0.1, 'triangle', null, 0.4), 90);
      setTimeout(() => tone(784, 0.18, 'triangle', null, 0.4), 180);
    },
    over() {
      tone(392, 0.25, 'triangle', 196, 0.45);
      setTimeout(() => tone(262, 0.5, 'triangle', 131, 0.45), 220);
    },
    // Every sound checks `muted` when it plays, not when it is scheduled, so muting
    // mid-arpeggio silences the notes still to come.
    toggleMute() {
      muted = !muted;
      return muted;
    },
  };
}
