/**
 * Detects steps from gravity-removed acceleration peaks.
 * A four-peak cadence check rejects isolated movement before counting starts.
 */
const MIN_STEP_INTERVAL = 300;
const MAX_STEP_INTERVAL = 1500;
const RHYTHM_WINDOW = 4;

function hasWalkingRhythm(peaks) {
  const intervals = peaks.slice(1).map((peak, i) => peak - peaks[i]);
  const mean = intervals.reduce((sum, interval) => sum + interval, 0) / intervals.length;
  const variance = intervals.reduce((sum, interval) => sum + (interval - mean) ** 2, 0) / intervals.length;
  return Math.sqrt(variance) / mean <= 0.3;
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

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
    this.lastSample = null;
    this.lastPeak = -Infinity;
    this.pendingPeaks = [];
    this.recentIntervals = [];
    this.walking = false;
  }

  push(x, y, z, t) {
    if (![x, y, z, t].every(Number.isFinite)) return;
    const mag = Math.hypot(x, y, z);
    if (!Number.isFinite(mag) || mag < 0.1) return;

    if (this.lastSample !== null) {
      const sampleGap = t - this.lastSample;
      if (sampleGap <= 0) return;
      if (sampleGap > 1000) {
        this.gravity = mag;
        this.smooth = 0;
        this.armed = true;
        this.lastPeak = -Infinity;
        this.pendingPeaks = [];
        this.recentIntervals = [];
        this.walking = false;
        this.lastSample = t;
        return;
      }
      const gravityWeight = Math.exp(-sampleGap / 400);
      this.gravity = this.gravity * gravityWeight + mag * (1 - gravityWeight);
    } else {
      this.gravity = mag;
    }
    this.lastSample = t;
    this.smooth = this.smooth * 0.5 + (mag - this.gravity) * 0.5;

    if (this.smooth < this.threshold * 0.3) this.armed = true;
    if (!this.armed || this.smooth < this.threshold) return;
    this.armed = false;

    if (!Number.isFinite(this.lastPeak)) {
      this.lastPeak = t;
      this.pendingPeaks = [t];
      return;
    }

    const gap = t - this.lastPeak;
    if (gap < MIN_STEP_INTERVAL) return;
    this.lastPeak = t;

    if (gap > MAX_STEP_INTERVAL) {
      this.walking = false;
      this.recentIntervals = [];
      this.pendingPeaks = [t];
      return;
    }

    if (this.walking) {
      const cadence = median(this.recentIntervals);
      if (gap < cadence * 0.55 || gap > cadence * 1.65) {
        this.walking = false;
        this.recentIntervals = [];
        this.pendingPeaks = [t];
        return;
      }
      this.recentIntervals.push(gap);
      if (this.recentIntervals.length > 3) this.recentIntervals.shift();
      this.onSteps(1);
      return;
    }

    this.pendingPeaks.push(t);
    if (this.pendingPeaks.length < RHYTHM_WINDOW) return;

    if (hasWalkingRhythm(this.pendingPeaks)) {
      this.walking = true;
      this.recentIntervals = this.pendingPeaks.slice(1).map((peak, i) => peak - this.pendingPeaks[i]);
      this.pendingPeaks = [];
      this.onSteps(RHYTHM_WINDOW);
    } else {
      this.pendingPeaks.shift();
    }
  }
}
