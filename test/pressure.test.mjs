import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pressureCue } from '../dist/pressure.js';
import { Balance } from '../dist/balance.js';

const stages = [
  'center',
  'open',
  'widen',
  'pull',
  'shape',
  'pinch',
  'smooth',
  'trim',
  'carve',
  'paint',
  'glaze',
];

test('idle cues show the stage target without claiming contact', () => {
  for (const stage of stages) {
    for (const level of [-1, 0.5, 1.2]) {
      const { low, high, target, value, feedback } = pressureCue(stage, level, null);
      assert.ok(low > 0 && low < high && high <= 1);
      assert.ok(target);
      assert.equal(value, 0);
      assert.equal(feedback, '');
    }
  }
});

test('stable bracing, controlled opening, widening, lifting and shaping are in range', () => {
  for (const [stage, dx, dy] of [
    ['center', 0, 0],
    ['open', 0, -1.1],
    ['widen', 0.55, 0],
    ['pull', 0, 0.5],
    ['shape', 0.18, 0],
  ]) {
    const cue = pressureCue(stage, 0.5, { dx, dy, age: 2, speed: 0.55, force: 0 });
    assert.equal(cue.feedback, 'Steady', stage);
    assert.ok(cue.value >= cue.low && cue.value <= cue.high);
  }
});

test('directional coaching is symmetric across wheel sides', () => {
  for (const side of [-1, 1]) {
    const signal = { side, dx: 0.25 * side, dy: 0.2 };
    assert.equal(pressureCue('center', 0.5, signal).feedback, 'Hold still');
    assert.equal(pressureCue('open', 1, signal).feedback, 'Straight down');
    assert.equal(pressureCue('widen', 0.5, signal).feedback, 'Keep level');
    assert.equal(pressureCue('pull', 0.5, signal).feedback, 'Lift straight');
  }
});

test('the same stylus pressure can overwhelm a lip during a pull', () => {
  const pen = Object.freeze({ force: 0.4, dy: 0.5 });
  const base = pressureCue('pull', 0, pen);
  const lip = pressureCue('pull', 1, pen);
  assert.equal(base.feedback, 'Steady');
  assert.equal(lip.value, pen.force);
  assert.ok(lip.high < base.high && lip.low < base.low);
  assert.equal(lip.target, 'Lighter at rim');
  assert.equal(lip.feedback, 'Too firm');
  assert.equal(pressureCue('pull', 0, { force: 0.05 }).feedback, 'Too light');
});

test('sustained load, sudden motion and accumulated risk override nominal contact', () => {
  const balance = new Balance();
  balance.start('shape', 1, 0, 1, 0.5);
  for (let i = 0; i < 80; i++) balance.step(1 / 60);
  const cue = pressureCue('shape', 0.5, { load: balance.load, force: 0.2 });
  assert.equal(cue.value, balance.load);
  assert.equal(cue.feedback, 'Too firm');
  assert.equal(pressureCue('shape', 0.5, { speed: 9 }).feedback, 'Slow down');
  assert.equal(pressureCue('shape', 0.5, { dx: 0.1, risk: 0.75 }).feedback, 'Ease off');
});

test('slow surface strokes can be long, extreme loads stay on the meter', () => {
  for (const stage of ['smooth', 'carve', 'paint', 'glaze']) {
    assert.equal(pressureCue(stage, 0.9, { dx: 2, dy: 2, speed: 0.6 }).feedback, 'Steady');
    assert.equal(pressureCue(stage, 0.9, { load: 2 }).value, 1);
  }
});
