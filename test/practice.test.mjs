import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contactLevel, wallContact, placements } from '../dist/contacts.js';
import { difficulty, exercise, exercises } from '../dist/practice.js';
import { analyze } from '../dist/physics.js';
import { freshPiece, N } from '../dist/clay.js';
import { lessons } from '../dist/lesson.js';

test('every wheel tool and every exercise shows a difficulty and wet-stage guidance', () => {
  for (const tool of [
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
  ]) {
    assert.ok(['Easy', 'Medium', 'Hard'].includes(difficulty[tool]), tool);
  }
  for (const name of Object.keys(lessons)) {
    const label = exercises[name].toLowerCase();
    assert.ok(difficulty[label] && placements[label]);
  }
});

test('each lesson can be loaded directly at a physically usable starting point', () => {
  for (const stage of Object.keys(lessons)) {
    const p = exercise(2, stage);
    assert.equal(p.task, stage);
    assert.equal(p.clay, 2);
    assert.ok(p.radii.every((x) => x > 0));
    if (stage === 'center') assert.ok(p.offset > 0);
    if (stage === 'open') assert.ok(!p.bore && !p.offset);
    if (stage === 'widen') assert.ok(p.floor >= 0.125 && p.floor <= 0.225 && p.bore > 0 && p.bore < 0.595);
    if (stage === 'lift' || stage === 'form') {
      assert.ok(analyze(p).stress < 1);
      assert.ok(Math.abs(p.volumes.reduce((x, y) => x + y, 0) - 2.52) < 1e-5);
      assert.equal(p.height >= 2, stage === 'form');
    }
  }
});

test('finger pads follow the actual changing inner and outer profiles from base to lip', () => {
  for (const p of [exercise(0, 'lift'), exercise(0, 'form'), exercise(0)]) {
    const widths = analyze(p).walls;
    const top = p.height - Math.min(0.084, widths[N] / 2);
    for (const i of [48, 78, 141, N]) {
      const a = wallContact(p, widths, top, 'shape', i / N);
      assert.ok(Math.abs(a.outside - p.radii[i]) < 1e-6);
      assert.ok(Math.abs(a.outside - a.inside - widths[i]) < 1e-6);
      assert.equal(a.y, a.outsideY);
      assert.ok(a.passage <= a.inside + 1e-6);
    }
    const start = contactLevel('pull', null, null, top);
    const base = wallContact(p, widths, top, 'pull', start);
    const rim = wallContact(p, widths, top, 'pull', 1);
    assert.ok(base.y > base.outsideY && base.outsideY > 0);
    assert.equal(rim.y, rim.outsideY);
  }
});

test('a pull raises the contact while a shaping stroke holds its height', () => {
  const a = { t: 0.43, dy: 0.48, before: freshPiece() };
  const top = a.before.height + 0.48 - 0.05;
  assert.ok(contactLevel('pull', a, 0.6, top) > a.t);
  assert.equal(contactLevel('shape', a, 0.6, top), a.t);
  assert.equal(contactLevel('smooth', a, 0.6, top), 0.6);
});

import { handFrame } from '../dist/contacts.js';
test('wrist and finger pose vary around one height, independently of the wheel rotation', () => {
  const p = exercise(0);
  const wall = wallContact(p, analyze(p).walls, 2.85, 'shape', 0.5);
  const [left, front, right] = [-1, 0, 1].map((angle) => handFrame(p, wall, angle, false, 0.18));
  assert.ok(left.angle < front.angle && front.angle < right.angle);
  assert.notEqual(left.pitch, right.pitch);
  assert.notEqual(front.roll, right.roll);
  assert.notEqual(left.curl, right.curl);
  const pressure = handFrame(p, wall, 0, false, 0.84);
  assert.ok(pressure.curl > front.curl);
  assert.equal(pressure.angle, front.angle);
  assert.ok(handFrame(p, wall, -0.6, true, 0).angle < -1.48);
  assert.ok(handFrame(p, wall, 0.6, true, 0).angle > 1.48);
});
