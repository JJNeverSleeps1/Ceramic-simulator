import test from 'node:test';
import assert from 'node:assert/strict';
import { Balance, canUnbalance } from '../dist/balance.js';
import { N, cutMarks, freshPiece, mold, snapshot } from '../dist/clay.js';

// Feed the same real-time gesture at three display refresh rates.
for (const fps of [30, 60, 120]) {
  function gesture(seconds, path, tool = 'shape', edge = 0.45) {
    const b = new Balance();
    b.start(tool, 1, 0, edge, 0.55);
    for (let i = 1; i <= Math.round(fps * seconds); i++) {
      b.sample(...path(i / fps));
      b.step(1 / fps);
    }
    return b;
  }

  test(`${fps} fps: speed and repeated reversals strain the clay`, () => {
    const slow = gesture(1, (t) => [0.5 * t, 0]);
    const fast = gesture(0.1, (t) => [5 * t, 0]);
    assert.ok(slow.risk < 0.15 && slow.risk < fast.risk);
    assert.equal(fast.failed, false);
    const uneven = gesture(1.5, (t) => [0.23 * Math.sin(8 * Math.PI * t), 0]);
    assert.equal(uneven.failed, true);
    assert.ok(uneven.reason);
  });

  test(`${fps} fps: hard pressure, edge holds and sideways slips cause collapse`, () => {
    assert.equal(gesture(4, () => [0, 0]).risk, 0);
    assert.equal(gesture(3, () => [0, 0], 'shape', 1).failed, true);
    assert.equal(gesture(2, () => [0, 0, 1]).failed, true);
    assert.equal(gesture(2, (t) => [0.65 * t, 0.22 * t], 'pull').failed, true);
    assert.equal(gesture(2, (t) => [0, -0.22 * t], 'trim').failed, false);
  });

  test(`${fps} fps: releasing in time lets a strained wall settle`, () => {
    const b = gesture(1, (t) => [Math.min(t, 0.8), 0], 'pinch');
    const peak = b.risk;
    assert.ok(peak > 0 && peak < 1);
    b.release();
    b.step(1 / fps);
    assert.ok(b.risk < peak && b.risk > 0);
    assert.equal(b.load, 0);
    for (let i = 0; i < 2 * fps; i++) b.step(1 / fps);
    assert.equal(b.risk, 0);
    assert.equal(b.failed, false);
  });
}

test('only shaping, pinching, pulling and trimming can unbalance the wheel', () => {
  for (const tool of ['shape', 'pinch', 'pull', 'trim']) assert.equal(canUnbalance(tool), true, tool);
  for (const tool of ['smooth', 'carve', 'paint', 'glaze']) assert.equal(canUnbalance(tool), false, tool);
});

test('shaping and smoothing edit local contours without changing undo snapshots', () => {
  const piece = freshPiece(),
    before = snapshot(piece),
    mid = N / 2;
  mold(piece, before, 'shape', 0.5, 0.25, 0, 1);
  assert.ok(piece.radii[mid] > before.radii[mid]);
  mold(piece, before, 'pinch', 0.5, 0.25, 0, 1);
  const groove = snapshot(piece);
  assert.ok(groove.radii[mid] < before.radii[mid]);
  mold(piece, groove, 'smooth', 0.5, 0, 0, 1);
  assert.ok(piece.radii[mid] > groove.radii[mid]);
  assert.ok(piece.softness[mid] > piece.softness[0]);
  assert.deepEqual(before, freshPiece());
});

test('pulling keeps the foot fixed, trimming preserves stroke position and size', () => {
  const piece = freshPiece(),
    before = snapshot(piece);
  mold(piece, before, 'pull', 0.5, 0, 0.5, 1);
  assert.ok(piece.height > before.height && piece.radii[N / 2] < before.radii[N / 2]);
  assert.equal(piece.radii[0], before.radii[0]);
  piece.marks.push({ tool: 'paint', points: [[0.5, 0.25, 0.02, 0.01]] });
  const tall = snapshot(piece);
  mold(piece, tall, 'trim', 1, 0, -tall.height / 2, 1);
  cutMarks(piece, piece.height / tall.height);
  assert.equal(piece.height, tall.height / 2);
  assert.equal(piece.radii[N], tall.radii[N / 2]);
  assert.deepEqual(piece.marks[0].points[0], [0.5, 0.5, 0.02, 0.02]);
  assert.deepEqual(tall.marks[0].points[0], [0.5, 0.25, 0.02, 0.01]);
});
