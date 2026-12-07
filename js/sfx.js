/* =========================================================================
   sfx.js — procedural Web Audio sound effects (no external audio files)
   ========================================================================= */

const STORAGE_KEY = 'of.muted';
let ctx = null;
let muted = false;
try { muted = localStorage.getItem(STORAGE_KEY) === '1'; } catch { /* storage may be unavailable */ }

export function isMuted() { return muted; }

export function setMuted(value) {
  muted = !!value;
  try { localStorage.setItem(STORAGE_KEY, muted ? '1' : '0'); } catch { /* ignore */ }
  return muted;
}

export function toggleMuted() { return setMuted(!muted); }

function context() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') { try { ctx.resume(); } catch { /* ignore */ } }
  return ctx;
}

/* ------------------------------------------------------------- helpers */
function tone(ac, at, freq, dur, type = 'sine', volume = 0.3) {
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, at);
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(volume, at + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  osc.connect(gain).connect(ac.destination);
  osc.start(at);
  osc.stop(at + dur + 0.02);
}

function noiseRumble(ac, at, dur, { from = 1800, to = 90, volume = 0.8, decay = 2.1 } = {}) {
  const buffer = ac.createBuffer(1, Math.floor(ac.sampleRate * dur), ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) {
    const t = i / ac.sampleRate;
    data[i] = (Math.random() * 2 - 1) * Math.exp(-t * decay);
  }
  const noise = ac.createBufferSource();
  noise.buffer = buffer;
  const lp = ac.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(from, at);
  lp.frequency.exponentialRampToValueAtTime(to, at + dur);
  const gain = ac.createGain();
  gain.gain.setValueAtTime(volume, at);
  gain.gain.exponentialRampToValueAtTime(0.001, at + dur);
  noise.connect(lp).connect(gain).connect(ac.destination);
  noise.start(at);
  noise.stop(at + dur);
}

/** Low rumble + filtered noise burst, fully synthesized. */
export function playExplosion() {
  if (muted) return;
  const ac = context();
  if (!ac) return;
  const now = ac.currentTime;
  noiseRumble(ac, now, 1.9, { from: 1800, to: 90, volume: 0.85, decay: 2.1 });
  const osc = ac.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(78, now);
  osc.frequency.exponentialRampToValueAtTime(26, now + 0.7);
  const og = ac.createGain();
  og.gain.setValueAtTime(0.7, now);
  og.gain.exponentialRampToValueAtTime(0.001, now + 0.85);
  osc.connect(og).connect(ac.destination);
  osc.start(now);
  osc.stop(now + 0.9);
}

/**
 * Launch countdown cue.
 *  10…4 → crisp 880 Hz telemetry beep (0.12 s)
 *   3…1 → urgent double 1100 Hz accent (0.18 s)
 *     0 → 1320 Hz liftoff chime + ignition rumble
 */
export function playCountdownTone(count, mutedOverride = false) {
  if (muted || mutedOverride) return;
  const ac = context();
  if (!ac) return;
  const now = ac.currentTime;
  const n = Number(count);

  if (n <= 0) {
    tone(ac, now, 1320, 0.35, 'triangle', 0.32);
    tone(ac, now + 0.05, 660, 0.4, 'sine', 0.18);
    noiseRumble(ac, now, 2.4, { from: 700, to: 60, volume: 0.55, decay: 1.2 });
    return;
  }
  if (n <= 3) {
    tone(ac, now, 1100, 0.18, 'square', 0.22);
    tone(ac, now + 0.2, 1100, 0.12, 'square', 0.16);
    return;
  }
  tone(ac, now, 880, 0.12, 'sine', 0.26);
}
