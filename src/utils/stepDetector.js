/**
 * Peak-detection step counter.
 * 1. Gravity is tracked with a slow low-pass filter and removed from the signal.
 * 2. The remainder is smoothed to suppress sensor noise.
 * 3. A step is a rising crossing of the threshold, then the signal must fall back
 *    (hysteresis) before the next one can register.
 * 4. Debounce: peaks closer than 300 ms apart are ignored.
 * 5. Rhythm check: 4 evenly-timed peaks (each <1.5 s apart) must occur before counting
 *    starts, so single shakes and fidgeting are not counted. Those first 4 are then credited.
 */
export class StepDetector {
  constructor(onSteps, sensitivity = 3) {
    this.onSteps = onSteps;
    this.setSensitivity(sensitivity);
    this.reset();
  }

  setSensitivity(level) {
    this.threshold = 2.6 - 0.35 * level; // m/s², level 1 (strict) to 5 (sensitive)
  }

  reset() {
    this.gravity = null;
    this.smooth = 0;
    this.armed = true;
    this.lastPeak = -Infinity;
    this.pending = 0;
    this.walking = false;
  }

  push(x, y, z, t) {
    const mag = Math.hypot(x, y, z);
    this.gravity = this.gravity === null ? mag : this.gravity * 0.96 + mag * 0.04;
    this.smooth = this.smooth * 0.5 + (mag - this.gravity) * 0.5;

    if (this.smooth < this.threshold * 0.3) this.armed = true;
    if (!this.armed || this.smooth < this.threshold) return;
    this.armed = false;

    const gap = t - this.lastPeak;
    if (gap < 300) return;
    if (gap > 1500) { this.pending = 0; this.walking = false; }
    this.lastPeak = t;

    if (this.walking) { this.onSteps(1); return; }
    if (++this.pending >= 4) {
      this.walking = true;
      this.onSteps(this.pending);
      this.pending = 0;
    }
  }
}
