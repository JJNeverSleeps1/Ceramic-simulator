import { N, clamp } from './clay.js';

// One scene unit is 50 mm. A band spans halfway to each adjacent ring, with
// half-bands at the endpoints. The bottom .14 units of the pot are solid.
const floor = 0.14;
const bore = 0.035;
const sum = (values) => values.reduce((s, value) => s + value, 0);
const area = (r, width) => Math.PI * width * (2 * r - width);
function bands({ height, radii }) {
  // Snap a coincident edge to the floor to avoid dividing by a sliver of
  // hollow wall created by floating-point roundoff.
  const edge = (i) => {
    const y = (height * clamp(i, 0, N)) / N;
    return Math.abs(y - floor) < 1e-12 ? floor : y;
  };
  return radii.map((r, i) => {
    const bottom = edge(i - 0.5);
    const top = edge(i + 0.5);
    const foot = area(r, r) * Math.max(0, Math.min(top, floor) - bottom);
    const depth = Math.max(0, top - Math.max(floor, bottom));
    return { r, top, foot, depth };
  });
}

function initialVolumes(rows, thickness) {
  return rows.map(({ r, foot, depth }) => foot + depth * area(r, Math.min(thickness, r)));
}

export function initialize(piece, thickness = 0.132) {
  piece.volumes = Object.freeze(initialVolumes(bands(piece), thickness));
  return piece;
}

// When height changes, follow each parcel of wall clay along the pull. For a
// cut, leave parcels at their original elevation and stop at the new rim.
function transfer(old, volumes, rows, scale) {
  let index = old.findIndex((row) => row.depth > 0),
    y = floor;
  return rows.map(({ depth, top }) => {
    if (!depth) return 0;
    const end = floor + (top - floor) * scale;
    let amount = 0;
    while (index <= N && y < end) {
      const source = old[index];
      const next = Math.min(end, source.top);
      amount += ((volumes[index] - source.foot) * (next - y)) / source.depth;
      y = next;
      if (y >= source.top) index++;
    }
    return amount;
  });
}

// A narrowing neck can only take so much clay before its bore closes. Work
// surplus into nearby rings, keeping a small opening for the inner mesh.
function spread(rows, wall, budget) {
  const capacity = rows.map(({ r, depth }) => area(r, r - bore) * depth);
  const limit = sum(capacity);
  if (budget >= limit) return capacity.map((v) => (v * budget) / limit);
  const excess = wall.map((v, i) => Math.max(0, v - capacity[i]));
  let left = sum(excess);
  if (!left) return wall;
  const influence = rows.map(({ top }) => {
    let weight = 0;
    for (let j = 0; j <= N; j++) {
      if (excess[j]) weight += excess[j] * Math.exp(-Math.abs(top - rows[j].top) / 0.22);
    }
    return weight;
  });
  wall = wall.map((v, i) => v - excess[i]);
  while (left > 1e-12) {
    const weights = influence.map((k, i) => k * (capacity[i] - wall[i]));
    const total = sum(weights);
    if (!total) break;
    const remainder = left;
    for (let i = 0; i <= N; i++) {
      const add = Math.min(capacity[i] - wall[i], (remainder * weights[i]) / total);
      wall[i] += add;
      left -= add;
    }
  }
  return wall;
}

export function redistribute(piece, from, tool) {
  const rows = bands(piece),
    old = bands(from);
  const volumes = from.volumes ?? initialVolumes(old, 0.132);
  const trim = tool === 'trim';
  const scale = trim ? 1 : (from.height - floor) / (piece.height - floor);
  const moved = transfer(old, volumes, rows, scale);
  const available = sum(moved);
  // Expanding the solid foot draws clay from the walls and vice versa.
  const total = trim ? available + sum(old.map((row) => row.foot)) : sum(volumes);
  const base = sum(rows.map((row) => row.foot));
  const budget = total - base;
  if (budget <= 0 || available <= 0) {
    // Even the foot would consume the whole mass. Preserve it for undo and
    // have analyze report the physically impossible state as a collapse.
    piece.volumes = Object.freeze(rows.map((row) => (row.foot * total) / base));
    return;
  }
  const wall = spread(
    rows,
    moved.map((v) => (v * budget) / available),
    budget,
  );
  piece.volumes = Object.freeze(wall.map((v, i) => rows[i].foot + v));
}

export function analyze(piece, rpm = 30) {
  const rows = bands(piece),
    { height, radii } = piece;
  const volumes = piece.volumes ?? initialVolumes(rows, 0.132);
  const walls = Array(N + 1);
  const omega = (rpm * Math.PI) / 30;
  let thinnest = Infinity,
    stress = 0,
    reason = '';
  let load = 0,
    moment = 0;
  const check = (value, message) => {
    if (value > stress) {
      stress = value;
      reason = message;
    }
  };
  for (let i = N; i >= 0; i--) {
    const { r, depth, foot } = rows[i];
    if (!depth) {
      walls[i] = Math.min(r - bore, walls[i + 1]);
      continue;
    }
    const volume = volumes[i] - foot;
    const section = volume / depth;
    if (section > area(r, r - bore) + 1e-8)
      check(2, 'The opening closed up. Leave more room for the clay.');
    const width = (walls[i] = r - Math.sqrt(clamp(r * r - section / Math.PI, bore ** 2, r * r)));
    const slope = ((radii[Math.min(N, i + 1)] - radii[i - 1]) * N) / ((i === N ? 1 : 2) * height);
    const angle = Math.hypot(1, slope);
    const thickness = width / angle;
    thinnest = Math.min(thinnest, thickness);

    // Dimensionless utilization ratios for wet clay. Axial pressure follows
    // the weight above a section divided by its normal load-bearing area.
    // An outward overhang adds bending leverage on a narrow supporting ring.
    const overhang = load ? Math.max(0, moment / load - r) / r : 0;
    const weight = (load * angle) / Math.max(0.001, section);
    const compression = (weight / 15) ** 2 * (1 + 3 * overhang ** 2);
    const thinning = (0.034 / Math.max(0.001, thickness)) ** 2;
    // Hoop tension grows with squared tangential speed (radius in metres).
    const spin = (0.05 * omega * r) ** 2 * 0.55;
    const peak = Math.max(compression, thinning);
    check(
      peak + spin,
      spin > peak
        ? 'The wheel is stretching the clay outward. Slow it down.'
        : compression > thinning
          ? 'The upper wall needs more support. Widen the clay beneath it.'
          : 'The wall is too thin. Pull less or narrow the form.',
    );
    load += volume;
    moment += volume * (r - width * 0.5);
  }
  return { walls, thinnest, stress, reason };
}
