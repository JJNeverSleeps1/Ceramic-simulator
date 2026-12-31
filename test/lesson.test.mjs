import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lump, workMound, nextStep } from '../dist/lesson.js';
import { snapshot, mold } from '../dist/clay.js';
import { analyze, redistribute } from '../dist/physics.js';

const hold = (p, details = {}) => ({ t: 0.64, hitX: 0, hitY: 1, before: snapshot(p), ...details });
function openedMound() {
  const p = lump(0, 'open');
  const a = hold(p);
  assert.equal(workMound(a, p, 0, -1.1, 1), undefined);
  nextStep(p, a.before);
  assert.equal(p.task, 'widen');
  return p;
}

test('a steady hand centers by revolutions, a moving hand knocks the mound off axis', () => {
  const p = lump(0),
    a = hold(p);
  workMound(a, p, 0, 0, 0.3);
  assert.ok(p.offset > 0 && p.offset < a.before.offset);
  assert.equal(nextStep(p, a.before), undefined);
  assert.match(workMound(a, p, 1, 0, 1), /off axis/);
  assert.match(workMound(a, p, 0, 0, 2), /off axis/);
  const retry = snapshot(a.before);
  workMound(hold(retry), retry, 0, 0, 2);
  nextStep(retry, a.before);
  assert.equal(retry.task, 'open');
  assert.equal(retry.offset, 0);
});
test('returning to the start of a failed stroke preserves the first failure', () => {
  for (const [p, contact, dx, dy, reason] of [
    [lump(0, 'open'), { hitX: 0.51 }, 0, -0.5, /off center/],
    [lump(0, 'open'), { hitY: 0.32 }, 0, -0.5, /off center/],
    [lump(0, 'open'), {}, 0, -1.3, /through the floor/],
    [openedMound(), {}, 0.94, 0, /too wide/],
    [openedMound(), {}, 0.1, 0.56, /uneven/],
  ]) {
    const a = hold(p, contact);
    const failure = workMound(a, p, dx, dy, 1);
    assert.match(failure, reason);
    assert.equal(workMound(a, p, 0, 0, 2), failure);
  }
});
test('a shallow dimple grows to finger width and keeps its depth through withdrawal and later passes', () => {
  const p = lump(0, 'open');
  const a = hold(p);
  workMound(a, p, 0, -0.08 / 0.76, 1);
  assert.ok(Math.abs(p.bore - 0.105) < 1e-9);
  const dimple = snapshot(p);
  workMound(a, p, 0, -0.02, 1);
  assert.deepEqual(p, dimple);
  workMound(a, p, 0, -0.6, 1);
  assert.equal(p.floor, a.before.floor - 0.6 * 0.76);
  assert.equal(p.bore, 0.16);
  const deep = snapshot(p);
  assert.equal(workMound(a, p, 0.5, 0.1, 2), undefined);
  assert.deepEqual(p, deep);
  const second = hold(p);
  workMound(second, p, 0, -0.5, 1);
  workMound(second, p, 0, 0, 2);
  assert.equal(p.floor, deep.floor - 0.5 * 0.76);
  nextStep(p, second.before);
  assert.equal(p.task, 'widen');
});
test('widening retains the farthest reach in either direction and builds on earlier passes', () => {
  const p = openedMound();
  const a = hold(p);
  workMound(a, p, -0.3, 0, 1);
  const wide = snapshot(p);
  assert.equal(wide.bore, a.before.bore + 0.3 * 0.88);
  workMound(a, p, 0.1, 0, 2);
  assert.deepEqual(p, wide);
  const second = hold(p);
  workMound(second, p, 0.25, 0, 1);
  workMound(second, p, 0, 0, 2);
  assert.equal(p.bore, wide.bore + 0.25 * 0.88);
  assert.equal(p.floor, wide.floor);
  nextStep(p, second.before);
  assert.equal(p.task, 'lift');
});
test('complete a vessel from a lump while conserving its body volume', () => {
  const p = lump(0);
  for (const [dx, dy, task] of [
    [0, 0, 'open'],
    [0, -1.1, 'widen'],
    [0.55, 0, 'lift'],
  ]) {
    const a = hold(p);
    assert.equal(workMound(a, p, dx, dy, 2), undefined);
    nextStep(p, a.before);
    assert.equal(p.task, task);
  }
  for (const [tool, dx, dy, task] of [
    ['pull', 0, 0.5, 'lift'],
    ['pull', 0, 0.5, 'form'],
    ['shape', 0.18, 0, null],
  ]) {
    const before = snapshot(p);
    mold(p, before, tool, 0.5, dx, dy, 1);
    redistribute(p, before, tool);
    assert.ok(analyze(p).stress < 1);
    assert.ok(Math.abs(p.volumes.reduce((s, v) => s + v, 0) - 2.52) < 0.00001);
    nextStep(p, before);
    assert.equal(p.task, task);
  }
});

test('opening with a stationary finger sinks with rotation and keeps the hollow on release', () => {
  const p = lump(0, 'open');
  const a = hold(p, { pointerHold: true });
  workMound(a, p, 0, 0, 0);
  assert.equal(p.floor, 1.01);
  workMound(a, p, 0, 0, 0.75);
  const depth = p.floor;
  assert.ok(depth < 0.85 && p.bore > 0.1);
  workMound(a, p, 0, 0.32, 1);
  assert.equal(p.floor, depth);
  assert.ok(a.fingerY > depth);
  workMound(a, p, 0, 0.32, 3);
  assert.equal(p.floor, depth);
});
test('a thin intact floor stays visible with a warning, a hole through it still fails', () => {
  const p = lump(0, 'open');
  const a = hold(p);
  workMound(a, p, 0, -1.2, 1);
  const floor = p.floor;
  assert.ok(floor < 0.125);
  assert.match(nextStep(p, a.before), /Thin floor/);
  assert.equal(p.floor, floor);
  assert.equal(p.task, 'widen');
  const q = lump(0, 'open');
  assert.match(workMound(hold(q), q, 0, -1.35, 1), /through the floor/);
});
