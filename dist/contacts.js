import { N, clamp } from './clay.js';

export const placements = {
  center: 'Cup low with your left palm. Rest your right hand over the top.',
  open: 'Press your left index finger down. Brace the side with your right hand.',
  widen: 'Draw the left fingertip across the floor. Support the outside with your right.',
  pull: 'Left middle finger inside. Start the right pad just below it, then lift together.',
  shape: 'Left middle finger inside, right outside. Press out to widen or in to narrow.',
  pinch: 'Pinch lightly between the two middle fingertips, left inside and right outside.',
  smooth: 'Skim with the flat pads of your right fingers. Support from inside with your left.',
};

export function contactLevel(stage, active, hover, top) {
  const rest = stage === 'pull' ? Math.max(0.14, 0.29 / top) : stage === 'pinch' ? 0.81 : 0.69;
  const start = active?.t ?? hover ?? rest;
  let level = start;
  if (active && stage === 'pull') level = (start * (active.before.height - 0.05) + active.dy) / top;
  if (stage === 'smooth') level = hover ?? start;
  if (stage === 'center') return 0.42;
  if (stage === 'open' || stage === 'widen') return 1;
  return clamp(level, Math.min(0.28 / top, 0.62), 1);
}

// Interpolate both sides of the wall between mesh rings.
export function wallContact(p, widths, top, stage, level) {
  const at = (i, t) => i[Math.floor(t)] + (i[Math.ceil(t)] - i[Math.floor(t)]) * (t % 1);
  const outer = (t) => at(p.radii, clamp(t * N, 0, N));
  const inner = (t) => outer(t) - at(widths, clamp(t * N, 0, N));
  const y = level * top;
  const lead = stage === 'pull' ? clamp(0.125 * (1 - (level - 0.14) / 0.64), 0, 0.125) : 0;
  const outside = outer((y - lead) / top);
  const inside = inner(level);
  // Check the path through the neck as well as the radius at the destination.
  let passage = inner(1);
  for (let i = Math.ceil(level * N); i <= N; i++) passage = Math.min(passage, p.radii[i] - widths[i]);
  return { level, y, outsideY: y - lead, outside, inside, passage };
}

// Contact is in the stationary wheel frame. Spinning the head must not
// carry the fingers around with a particular particle of clay.
export function handFrame(p, wall, hit, cut, force, stroke = 0) {
  const azimuth = clamp(hit ?? 1.02, -1.55, 1.55);
  const angle = cut ? Math.sign(azimuth || 1) * (1.49 + 0.06 * Math.abs(Math.sin(azimuth))) : azimuth;
  const front = Math.cos(azimuth);
  const side = Math.sin(azimuth);
  const index = clamp(Math.round((wall?.level ?? 0.5) * N), 3, N - 3);
  const gradient = ((p.radii[index + 3] - p.radii[index - 3]) * N) / (p.height * 6);
  const shoulder = Math.atan(gradient);
  const push = clamp(stroke, -0.25, 0.25);
  // The roll of the wrist changes relative to the contact normal, even at
  // a fixed height. Pitch follows local slope as the wall flares or narrows.
  const roll = 0.44 * front - 0.18 * side - 0.19 * force + 0.18 * shoulder;
  const pitch = clamp(0.4 * shoulder - 0.26 * front + 0.12 * side + 0.54 * push, -0.64, 0.36);
  const curl = 0.064 * front + 0.07 * force + 0.036 * Math.abs(shoulder) - 0.05 * side;
  return { angle, roll, pitch, curl, side, front };
}
