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

/** Low rumble + filtered noise burst, fully synthesized. */
export function playExplosion() {
  if (muted) return;
  const ac = context();
  if (!ac) return;
  const now = ac.currentTime;
  const dur = 1.9;

  // Noise burst through a descending low-pass sweep.
  const buffer = ac.createBuffer(1, Math.floor(ac.sampleRate * dur), ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) {
    const t = i / ac.sampleRate;
    data[i] = (Math.random() * 2 - 1) * Math.exp(-t * 2.1);
  }
  const noise = ac.createBufferSource();
  noise.buffer = buffer;
  const lp = ac.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(1800, now);
  lp.frequency.exponentialRampToValueAtTime(90, now + dur);
  const ng = ac.createGain();
  ng.gain.setValueAtTime(0.85, now);
  ng.gain.exponentialRampToValueAtTime(0.001, now + dur);
  noise.connect(lp).connect(ng).connect(ac.destination);
  noise.start(now);
  noise.stop(now + dur);

  // Sub-bass thump.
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
