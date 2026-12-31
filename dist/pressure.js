// Relative coaching bands for the meter, not calibrated forces. The last
// column is the fraction of pressure to release toward the lip of a wall.
const bands = {
  center: [0.48, 0.74, 'Firm'],
  open: [0.28, 0.57, 'Moderate'],
  widen: [0.21, 0.48, 'Moderate'],
  pull: [0.24, 0.56, 'Moderate', 0.5],
  shape: [0.15, 0.42, 'Gentle', 0.38],
  pinch: [0.12, 0.34, 'Light', 0.33],
  smooth: [0.05, 0.24, 'Very light', 0.22],
  trim: [0.1, 0.32, 'Light'],
  carve: [0.09, 0.29, 'Light'],
  paint: [0.04, 0.2, 'Very light'],
  glaze: [0.04, 0.2, 'Very light'],
};

const unit = (x) => Math.max(0, Math.min(1, x || 0));

// Mouse contact has no pressure sensor. Scale each stroke to the motion
// used in the lesson. Surface tools can travel far with very little force.
function mouseContact(stage, x, y, age) {
  switch (stage) {
    case 'center':
      return 0.6 * unit(age / 0.2) + Math.hypot(x, y);
    case 'open':
      return Math.max(0.22 + 0.3 * y + x, 0.4 * unit(age / 0.25));
    case 'widen':
      return 0.17 + 0.49 * x + y;
    case 'pull':
      return 0.14 + 0.6 * y + x;
    case 'shape':
      return 0.09 + x + y;
    case 'pinch':
      return 0.16 + x + y * 0.25;
    case 'trim':
      return 0.09 + 0.65 * y + x;
    default:
      return 0.1;
  }
}

export function pressureCue(stage, level, signal) {
  const [min, max, label, release = 0] = bands[stage] ?? bands.shape;
  const taper = release * unit(level) ** 2;
  const low = min * (1 - taper);
  const high = max * (1 - taper);
  const target = release && level >= 0.8 ? 'Lighter at rim' : label;
  if (!signal) return { low, high, value: 0, target, feedback: '' };

  const { dx = 0, dy = 0, age = 0, speed = 0, force, risk, load } = signal;
  const x = Math.abs(dx),
    y = Math.abs(dy);
  const rush = unit((speed - 1) / 3.7);
  const contact = force > 0 ? force : mouseContact(stage, x, y, age) + rush;
  // The existing balance model also captures slips, reversals and sustained
  // strain. Count these once, even if motion and load spike simultaneously.
  const value = Math.max(unit(contact), unit(load));

  let feedback = 'Steady';
  if (risk > 0.68) feedback = 'Ease off';
  else if (stage === 'center' && Math.hypot(x, y) > 0.07) feedback = 'Hold still';
  else if (stage === 'open' && (x > 0.18 || dy > 0.03)) feedback = 'Straight down';
  else if (stage === 'widen' && y > 0.18) feedback = 'Keep level';
  else if (stage === 'pull' && (x > 0.18 || dy < -0.03)) feedback = 'Lift straight';
  else if (value > high) feedback = rush > 0.15 ? 'Slow down' : 'Too firm';
  else if (value < low) feedback = 'Too light';
  return { low, high, value, target, feedback };
}
