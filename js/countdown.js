/* =========================================================================
   countdown.js - reusable 10→0 launch countdown overlay controller
   Drives the HUD overlay, the synthesized tones and the liftoff callbacks.
   ========================================================================= */
import { playCountdownTone, isMuted } from './sfx.js';

const STATUS = {
  check: 'SYSTEMS CHECK & FUEL PRESSURIZATION',
  guidance: 'GUIDANCE COMPUTER INTERNAL — CLEAR LAUNCHPAD',
  ignition: 'MAIN ENGINE START SEQUENCE',
  liftoff: 'IGNITION & LIFTOFF!'
};

export class Countdown {
  /**
   * @param {HTMLElement} root  the #countdownOverlay element
   * @param {object} opts      duration, onLiftoff, onComplete, onAbort(silent)
   */
  constructor(root, { duration = 10, onLiftoff, onComplete, onAbort } = {}) {
    this.root = root;
    this.digits = root.querySelector('.countdown-digits');
    this.status = root.querySelector('.countdown-status');
    this.sub = root.querySelector('.countdown-sub');
    this.abortBtn = root.querySelector('.countdown-abort');
    this.duration = duration;
    this.onLiftoff = onLiftoff;
    this.onComplete = onComplete;
    this.onAbort = onAbort;
    this.timer = null;
    this.finishTimer = null;
    this.n = duration;
    this.active = false;
    this.abortBtn?.addEventListener('click', () => this.abort());
  }

  get isActive() { return this.active; }

  start() {
    if (this.active) return false;
    this.active = true;
    this.n = this.duration;
    this.root.classList.remove('is-hidden', 'liftoff', 'urgent');
    this._tick();
    this.timer = setInterval(() => this._tick(), 1000);
    return true;
  }

  _tick() {
    const count = this.n;
    this._render(count);
    playCountdownTone(count, isMuted());
    if (count <= 0) {
      clearInterval(this.timer);
      this.timer = null;
      try { this.onLiftoff?.(); } catch (e) { console.warn('Countdown liftoff callback failed', e); }
      this.finishTimer = setTimeout(() => this._finish(), 900);
      return;
    }
    this.n = count - 1;
  }

  _render(count) {
    const liftoff = count <= 0;
    this.digits.textContent = liftoff ? 'LIFTOFF!' : String(count);
    this.status.textContent = liftoff ? STATUS.liftoff
      : count > 5 ? STATUS.check
        : count > 2 ? STATUS.guidance : STATUS.ignition;
    this.sub.textContent = liftoff ? 'T−0' : `T−${count} s`;
    this.root.classList.toggle('urgent', count > 0 && count <= 3);
    this.root.classList.toggle('liftoff', liftoff);
    this.digits.classList.remove('pulse');
    void this.digits.offsetWidth; // restart the CSS pulse animation
    this.digits.classList.add('pulse');
  }

  _finish() {
    this.finishTimer = null;
    this.root.classList.add('is-hidden');
    this.root.classList.remove('liftoff', 'urgent');
    this.active = false;
    try { this.onComplete?.(); } catch (e) { console.warn('Countdown completion callback failed', e); }
  }

  abort(silent = false) {
    if (!this.active) return false;
    clearInterval(this.timer);
    clearTimeout(this.finishTimer);
    this.timer = null;
    this.finishTimer = null;
    this.active = false;
    this.root.classList.add('is-hidden');
    this.root.classList.remove('liftoff', 'urgent');
    try { this.onAbort?.(silent); } catch (e) { console.warn('Countdown abort callback failed', e); }
    return true;
  }
}
