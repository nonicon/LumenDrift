// All sound is synthesised with WebAudio: no audio files, no network. Short oscillator and
// noise bursts for shots, hits, pickups and explosions, and a quiet two-bar bass arpeggio that
// loops under play. Audio starts only after a user gesture (browsers require it); screenshot
// staging never touches it, so staged frames are silent and deterministic.

export function createAudio() {
  let context = null;
  let master = null;
  let musicGain = null;
  let muted = false;
  let musicTimer = null;
  let stepIndex = 0;

  /** A minor-key bass line, two bars of eighth notes, looped by a timer. */
  const BASS = [55, 0, 55, 65.41, 0, 55, 49, 55, 55, 0, 55, 65.41, 73.42, 65.41, 49, 43.65];
  const STEP_SECONDS = 0.21;

  function ensure() {
    if (context) return true;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return false;
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(context.destination);
      musicGain = context.createGain();
      musicGain.gain.value = 0.16;
      musicGain.connect(master);
    } catch {
      return false;
    }
    return true;
  }

  /** Call from a user gesture: unlocks audio and starts the music loop. */
  function unlock() {
    if (!ensure()) return;
    if (context.state === 'suspended') void context.resume();
    if (musicTimer !== null) return;
    musicTimer = window.setInterval(() => {
      if (muted || !context || context.state !== 'running') return;
      const note = BASS[stepIndex % BASS.length];
      stepIndex += 1;
      if (note === 0) return;
      const osc = context.createOscillator();
      const gain = context.createGain();
      osc.type = 'triangle';
      osc.frequency.value = note;
      gain.gain.setValueAtTime(0.9, context.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + STEP_SECONDS * 0.95);
      osc.connect(gain);
      gain.connect(musicGain);
      osc.start();
      osc.stop(context.currentTime + STEP_SECONDS);
    }, STEP_SECONDS * 1000);
  }

  function tone(type, from, to, seconds, volume) {
    if (!ensure() || muted || context.state !== 'running') return;
    const osc = context.createOscillator();
    const gain = context.createGain();
    const now = context.currentTime;
    osc.type = type;
    osc.frequency.setValueAtTime(from, now);
    if (to !== from) osc.frequency.exponentialRampToValueAtTime(Math.max(to, 1), now + seconds);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + seconds);
    osc.connect(gain);
    gain.connect(master);
    osc.start(now);
    osc.stop(now + seconds + 0.02);
  }

  function noise(seconds, volume, lowpass) {
    if (!ensure() || muted || context.state !== 'running') return;
    const length = Math.max(1, Math.floor(context.sampleRate * seconds));
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = context.createBufferSource();
    source.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowpass;
    const gain = context.createGain();
    gain.gain.value = volume;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start();
  }

  return {
    unlock,
    get muted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    shoot() {
      tone('square', 880, 220, 0.09, 0.12);
    },
    hit() {
      noise(0.08, 0.25, 2400);
    },
    explode() {
      noise(0.45, 0.5, 900);
      tone('sine', 160, 40, 0.4, 0.4);
    },
    shard() {
      tone('sine', 1320, 1760, 0.12, 0.16);
    },
    powerup() {
      tone('sine', 523, 523, 0.1, 0.2);
      window.setTimeout(() => tone('sine', 784, 784, 0.14, 0.2), 90);
    },
    hurt() {
      tone('sawtooth', 220, 55, 0.35, 0.35);
      noise(0.2, 0.3, 1200);
    },
    waveHorn() {
      tone('triangle', 392, 392, 0.18, 0.25);
      window.setTimeout(() => tone('triangle', 523, 523, 0.24, 0.25), 160);
    },
    bossAlarm() {
      tone('sawtooth', 110, 110, 0.3, 0.25);
      window.setTimeout(() => tone('sawtooth', 110, 110, 0.3, 0.25), 350);
    },
    gameOver() {
      tone('triangle', 392, 392, 0.25, 0.25);
      window.setTimeout(() => tone('triangle', 311, 311, 0.25, 0.25), 240);
      window.setTimeout(() => tone('triangle', 233, 233, 0.5, 0.25), 480);
    },
  };
}
