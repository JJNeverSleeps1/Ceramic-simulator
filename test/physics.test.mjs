import test from 'node:test';
import assert from 'node:assert/strict';
import { N, freshPiece, mold, snapshot } from '../dist/clay.js';
import { analyze, initialize, redistribute } from '../dist/physics.js';

const volume = (p) => p.volumes.reduce((v, x) => v + x, 0);
const close = (x, y) => assert.ok(Math.abs(x - y) < 1e-9, x + ' differs from ' + y);
function edit(before, tool, level, dx, dy = 0) {
  const p = snapshot(before);
  mold(p, before, tool, level, dx, dy, 1);
  redistribute(p, before, tool);
  return p;
}
const cylinder = () => initialize({ ...freshPiece(), height: 2, radii: Array(N + 1).fill(1) }, 0.2);
const cylinderVolume = (height) => Math.PI * (0.14 + (height - 0.14) * (1 - 0.8 ** 2));

test('a cylinder includes the solid foot and only the annulus above it', () => {
  const p = cylinder();
  close(volume(p), cylinderVolume(2));
  assert.equal(p.volumes.length, N + 1);
  const { walls, thinnest } = analyze(p);
  walls.forEach((w) => close(w, 0.2));
  close(thinnest, 0.2);
});

test('a ring boundary exactly on the floor cannot create a thin sliver', () => {
  const p = initialize({ ...cylinder(), height: (0.14 * N) / 10.5 }, 0.2);
  analyze(p).walls.forEach((w) => close(w, 0.2));
  const lifted = edit(p, 'pull', 0.1, 0, 0.6);
  close(volume(lifted), volume(p));
  assert.ok(analyze(lifted).stress < 0.5);
});

test('legacy pieces work without modifying their old snapshots', () => {
  const old = freshPiece();
  const p = initialize(snapshot(old));
  assert.deepEqual(analyze(old), analyze(p));
  const before = snapshot(p);
  assert.equal(before.volumes, p.volumes);
  assert.ok(Object.isFrozen(p.volumes));
  assert.deepEqual(JSON.parse(JSON.stringify(p)), p);
  const changed = edit(old, 'shape', 0.5, 0.2);
  close(volume(changed), volume(p));
  assert.equal(old.volumes, undefined);
  assert.deepEqual(before, p);
});

test('normal thickness accounts for slope and everyday forms stay supported', () => {
  const p = initialize(freshPiece());
  const fresh = analyze(p, 45);
  assert.ok(fresh.thinnest > 0.09 && fresh.thinnest < 0.11);
  assert.ok(fresh.stress < 0.24);
  const tall = edit(p, 'pull', 0.1, 0, 1.35);
  assert.ok(analyze(tall, 45).stress < 0.5);
  const bowl = initialize(
    { ...freshPiece(), height: 1.25, radii: p.radii.map((_, i) => 0.75 + (0.625 * i) / N) },
    0.22,
  );
  const flared = analyze(bowl, 45);
  close(flared.thinnest, 0.22 / Math.hypot(1, 0.5));
  assert.ok(flared.stress < 0.24);
});

test('pulls, foot changes, local widening and smoothing preserve the total clay', () => {
  let p = initialize(freshPiece());
  const original = volume(p);
  const start = analyze(p);
  for (const args of [
    ['shape', 0.5, 0.25],
    ['shape', 0.02, 0.12],
    ['pinch', 0.67, 0.18],
    ['pull', 0.1, 0, 0.65],
    ['smooth', 0.71, 0],
    ['pull', 0.17, 0, -0.82],
  ]) {
    const old = p;
    p = edit(old, ...args);
    assert.notEqual(p.volumes, old.volumes);
    close(volume(p), original);
    assert.ok(p.volumes.every((v) => Number.isFinite(v) && v >= 0));
    const state = analyze(p);
    assert.ok(state.stress < 1);
    assert.ok(state.walls[N / 2] < start.walls[N / 2]);
  }
});

test('surplus clay from a tight neck moves into nearby walls', () => {
  const p = initialize(freshPiece());
  const narrowed = edit(p, 'pinch', 0.5, 0.82);
  close(volume(narrowed), volume(p));
  const change = (i) => narrowed.volumes[i] - p.volumes[i];
  assert.ok(change(N / 2) < 0);
  assert.ok(change(N / 2 + 16) > 0);
  assert.ok(change(N / 2 + 16) > change(N / 2 + 50) * 5);
  assert.ok(analyze(narrowed).walls.every((w, i) => w > 0 && w < narrowed.radii[i]));
});

test('trimming removes the clay above the cut, preserving lower walls and foot', () => {
  const p = cylinder();
  const cut = edit(p, 'trim', 1, 0, -0.739);
  close(volume(cut), cylinderVolume(2 - 0.739));
  analyze(cut).walls.forEach((w) => close(w, 0.2));
  const vase = initialize(freshPiece());
  const half = edit(vase, 'trim', 1, 0, -vase.height / 2);
  close(volume(half), vase.volumes.slice(0, N / 2).reduce((a, b) => a + b) + vase.volumes[N / 2] / 2);
});

test('wall failure modes separate overhang, stretching and wheel speed', () => {
  const p = initialize(freshPiece());
  const overhang = analyze(edit(p, 'pinch', 0.3, 1), 0);
  assert.ok(overhang.stress > 1);
  assert.match(overhang.reason, /support/);
  const stretched = analyze(edit(p, 'shape', 0.15, 0.95), 0);
  assert.ok(stretched.stress > 1);
  assert.match(stretched.reason, /thin/);
  const c = cylinder();
  const spin = (rpm) => analyze(c, rpm).stress;
  close(spin(60) - spin(0), 4 * (spin(30) - spin(0)));
  assert.ok(spin(300) > 1);
  assert.match(analyze(c, 300).reason, /wheel/);
});

test('impossible volumes trigger collapse without silently dropping clay', () => {
  const p = cylinder();
  const crushed = { ...p, height: 0.75, radii: p.radii.map(() => 0.4) };
  redistribute(crushed, p, 'shape');
  close(volume(crushed), volume(p));
  assert.ok(analyze(crushed).stress > 1);
  const thin = initialize(cylinder(), 0.04);
  const spread = { ...thin, radii: p.radii.map(() => 1.85) };
  redistribute(spread, thin, 'shape');
  close(volume(spread), volume(thin));
  assert.ok(analyze(spread).stress > 1);
});
