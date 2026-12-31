import { freshPiece, snapshot, mold } from './clay.js';
import { initialize, redistribute } from './physics.js';
import { lump, moundShape, nextStep } from './lesson.js';

// Relative difficulty of the gestures on this wheel.
export const difficulty = {
  center: 'Hard',
  open: 'Medium',
  widen: 'Medium',
  pull: 'Hard',
  shape: 'Medium',
  pinch: 'Easy',
  smooth: 'Easy',
  trim: 'Medium',
  carve: 'Medium',
  paint: 'Easy',
  glaze: 'Easy',
};
export const exercises = { center: 'Center', open: 'Open', widen: 'Widen', lift: 'Pull', form: 'Shape' };

// Prepare each entry point using the same geometry and mass as the lesson.
// A student can practise any one movement without doing the previous ones.
export function exercise(clay, stage) {
  if (stage === 'center' || stage === 'open') return lump(clay, stage);
  if (!(stage in exercises)) return initialize({ ...freshPiece(), clay });
  const p = lump(clay, 'widen');
  p.floor = 0.17;
  p.bore = stage === 'widen' ? 0.16 : 0.64;
  moundShape(p);
  if (stage === 'widen') return p;
  nextStep(p);
  if (stage === 'lift') return p;
  for (let i = 0; i < 2; i++) {
    const before = snapshot(p);
    mold(p, before, 'pull', 0.14, 0, 0.5, 1);
    redistribute(p, before, 'pull');
    nextStep(p, before);
  }
  return p;
}
