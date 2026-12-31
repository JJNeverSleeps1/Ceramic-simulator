import { N, clamp, freshPiece } from './clay.js';
import { initialize } from './physics.js';

export const lessons = {
  center: {
    tool: 'center',
    hint: 'Hold the side still for two turns. Brace your hands and ease off as the wobble fades.',
  },
  open: { tool: 'open', hint: 'Hold at the top center or drag down slowly. Leave a 7–11 mm floor.' },
  widen: { tool: 'open', hint: 'Drag from the center outward. Stop when the opening is 60–70 mm wide.' },
  lift: { tool: 'pull', hint: 'Start near the base. Lift slowly in short passes to reach 100 mm.' },
  form: {
    tool: 'shape',
    hint: 'Gently press the middle outward to form a belly. Keep an eye on wall thickness.',
  },
};
export const isMound = (p) => ['center', 'open', 'widen'].includes(p.task);
export const taskIndex = (p) => Object.keys(lessons).indexOf(p.task) + 1;

export function lump(clay, stage = 'center') {
  const piece = {
    ...freshPiece(),
    clay,
    task: stage,
    offset: stage === 'center' ? 0.19 : 0,
    bore: 0,
    floor: 1.01,
  };
  moundShape(piece);
  return piece;
}

// Conserve the swept volume as the pressed center becomes a hollow cylinder.
// Integrate the current rotational profile, then solve for its outer radius.
const stock = 2.52; // cubic wheel units, 1 unit = 50 mm
export function moundShape(p) {
  const eccentricity = p.offset / 0.19;
  const b = p.bore;
  p.height = 1.01 + 0.12 * eccentricity + 0.32 * b * b;
  if (p.task === 'center') p.floor = p.height;
  const profile = Array.from({ length: N + 1 }, (_, i) => {
    const t = i / N;
    return 1 - 0.05 * (1 - t) ** 7 - 0.08 * t ** 7 - eccentricity * 0.21 * t ** 4;
  });
  const integral =
    (profile.reduce((v, r, i) => v + r * r * (i === 0 || i === N ? 0.5 : 1), 0) * p.height) / N;
  const radius = Math.sqrt((stock / Math.PI + Math.max(0, p.height - p.floor) * b * b) / integral);
  p.radii = profile.map((r) => r * radius);
}
export function workMound(a, p, dx, dy, turns) {
  // A pointer can move again before the next frame handles the failure.
  if (a.failure) return a.failure;
  a.failure = applyStroke(a, p, dx, dy, turns);
  if (!a.failure) moundShape(p);
  return a.failure;
}

function applyStroke(a, p, dx, dy, turns) {
  const before = a.before;
  const low = a.t < 0.14;
  const offset = Math.abs(a.hitX);
  if (before.task === 'center') {
    // Stable contact at a fixed radius planes the high spots each revolution.
    const unsteady = Math.hypot(dx, dy);
    const grip = low || a.t > 0.97 ? 0.17 : 1;
    p.offset = clamp(
      before.offset * Math.exp(-1.65 * turns * grip) + Math.max(0, unsteady - 0.07) * 0.47,
      0,
      0.43,
    );
    if (p.offset > 0.35) return 'The mound moved off axis. Brace your hands and hold the side still.';
  } else if (before.task === 'open') {
    // Test the current fingertip position, then retain the deepest impression.
    // Lifting the finger leaves the displaced clay in place.
    // A resting press sinks slowly as the wheel carries clay past a wet
    // fingertip. Once a deliberate drag begins it controls subsequent depth.
    if (a.pointerHold && !a.guided && Math.hypot(dx, dy) > 0.04) a.guided = true;
    if (a.pointerHold && !a.guided) {
      const rate = a.force > 0 ? 0.13 + a.force * 0.64 : 0.37;
      a.sink = Math.max(a.sink ?? 0, Math.max(0, turns - 0.08) * rate);
    }
    const tip = clamp(before.floor + dy * 0.76 - (a.sink ?? 0), 0, 1.01);
    a.fingerY = tip;
    if (tip < 0.065) return 'You opened through the floor. Press down in shorter passes and leave 7–11 mm.';
    if ((offset > 0.3 || Math.abs(dx) > 0.36 || a.hitY < 0.67) && tip <= p.floor && tip < before.floor - 0.1)
      return 'The hole wandered off center. Start directly over the axis and press straight down.';
    a.lowestFloor = Math.min(a.lowestFloor ?? before.floor, tip);
    p.floor = a.lowestFloor;
    // A rounded fingertip makes a visible dimple early, then fills its width.
    const radius = 0.105 * Math.sqrt(Math.max(0, 1.01 - p.floor) / 0.08);
    p.bore = Math.max(before.bore, Math.min(0.16, radius));
  } else {
    const radius = clamp(before.bore + Math.abs(dx) * 0.88, 0, 1.12);
    if (radius > 0.84) return 'The opening was too wide for the clay left in the wall. Stop widening sooner.';
    if (Math.abs(dy) > 0.55) return 'The floor became uneven. Pull the opening across at a level height.';
    a.widestBore = Math.max(a.widestBore ?? before.bore, radius);
    p.bore = a.widestBore;
  }
}
export function nextStep(p, before) {
  if (p.task === 'center' && p.offset <= 0.012) {
    p.offset = 0;
    p.floor = 1.01;
    p.task = 'open';
    moundShape(p);
    return 'Centered. Now open the clay.';
  }
  if (p.task === 'open' && p.floor <= 0.225 && p.floor >= 0.065) {
    p.task = 'widen';
    return p.floor < 0.125
      ? 'Thin floor. Undo for a thicker base, or widen very gently.'
      : 'Good depth. Widen the opening.';
  }
  if (p.task === 'widen' && p.bore >= 0.595) {
    // Convert the opened puck to conserved wall bands at the same volume.
    p.task = 'lift';
    let lo = 0.001,
      hi = 0.74;
    for (let j = 0; j < 22; j++) {
      const mid = (lo + hi) / 2;
      initialize(p, mid);
      if (p.volumes.reduce((v, x) => v + x, 0) > stock) hi = mid;
      else lo = mid;
    }
    delete p.bore;
    delete p.offset;
    delete p.floor;
    return 'Opening complete. Lift from the base.';
  }
  if (p.task === 'lift' && p.height >= 2) {
    p.task = 'form';
    return 'Walls raised. Shape the belly.';
  }
  if (p.task === 'form' && p.radii[N / 2] > before.radii[N / 2] + 0.045) {
    p.task = null;
    return 'Lesson complete';
  }
}

export function lessonMeter(p) {
  if (p.task === 'center')
    return ['Centering', Math.round(100 * (1 - clamp(p.offset / 0.19, 0, 1))) + '%', 1 - p.offset / 0.19];
  if (p.task === 'open')
    return ['Floor', Math.round(p.floor * 50) + ' mm', clamp((1.01 - p.floor) / 0.86, 0, 1)];
  if (p.task === 'widen') return ['Opening', Math.round(p.bore * 100) + ' mm', p.bore / 0.64];
  if (p.task === 'lift') return ['Height', Math.round(p.height * 50) + ' mm', p.height / 2];
}
