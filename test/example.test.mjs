import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { N, clays, glazes, paints, snapshot, mold } from '../dist/clay.js';
import { analyze } from '../dist/physics.js';

test('the filmed pot reopens as a stable, editable piece with its original paint and glaze', async () => {
  const source = new URL('../dist/assets/nocturne.json', import.meta.url);
  const { piece, angle } = JSON.parse(await readFile(source, 'utf8'));
  assert.ok(Number.isFinite(angle));
  assert.equal(piece.radii.length, N + 1);
  assert.equal(piece.volumes.length, piece.radii.length);
  assert.ok(analyze(piece).stress < 1);
  assert.equal(clays[piece.clay][0], 'Porcelain');
  assert.equal(glazes[piece.glaze][0], 'Clear');
  assert.ok(piece.marks.some((mark) => mark.tool === 'carve'));
  const colors = new Set(piece.marks.filter((mark) => mark.tool === 'paint').map((mark) => mark.color));
  for (const [name, ink] of paints)
    if (name === 'Indigo' || name === 'Marigold') assert.ok(colors.has(ink));
  for (const mark of piece.marks) assert.ok(mark.points.length && mark.points.flat().every(Number.isFinite));
  const copy = snapshot(piece);
  mold(copy, piece, 'shape', 0.5, 0.06, 0, 1);
  assert.ok(copy.radii[N / 2] > piece.radii[N / 2]);
});
