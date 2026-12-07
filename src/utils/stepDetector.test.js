import assert from 'node:assert/strict';
import test from 'node:test';
import { StepDetector } from './stepDetector.js';

function feedMotion(detector, peaks, start = 0) {
  for (let t = start; t <= Math.max(...peaks) + 300; t += 20) {
    let pulse = 0;
    for (const peak of peaks) {
      const offset = (t - peak) / 100;
      if (Math.abs(offset) < 1) pulse += 5 * Math.cos(offset * Math.PI / 2);
    }
    detector.push(0, 0, 9.81 + pulse, t);
  }
}

test('counts a consistent walking rhythm, including the startup peaks', () => {
  let count = 0;
  const detector = new StepDetector((steps) => { count += steps; });

  feedMotion(detector, [500, 1000, 1500, 2000, 2500]);

  assert.equal(count, 5);
});

test('ignores repeated impacts and does not count an irregular rhythm', () => {
  let count = 0;
  const detector = new StepDetector((steps) => { count += steps; });

  feedMotion(detector, [500, 620, 1000, 1120, 1500, 1620, 2000, 2120]);
  assert.equal(count, 4);

  detector.reset();
  count = 0;
  feedMotion(detector, [500, 800, 2000, 2300]);
  assert.equal(count, 0);
});

test('requires a new cadence after the sensor stream pauses', () => {
  let count = 0;
  const detector = new StepDetector((steps) => { count += steps; });
  feedMotion(detector, [500, 1000, 1500, 2000]);
  assert.equal(count, 4);

  detector.push(0, 0, 9.81, 4000);
  feedMotion(detector, [4500, 5000, 5500], 4020);
  assert.equal(count, 4);

  feedMotion(detector, [6000], 5820);
  assert.equal(count, 8);
});
