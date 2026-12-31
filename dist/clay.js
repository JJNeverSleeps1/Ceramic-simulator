// A section through one wall of the vessel. All heights are relative to the rim.
export const N = 156;
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const clays = [
  ['Terracotta', '#cc7952'],
  ['Porcelain', '#f4e5ce'],
  ['Sandstone', '#d7ae81'],
  ['Sienna', '#95543f'],
  ['Basalt', '#504443'],
];
export const glazes = [
  ['Clear', '#ffecd3'],
  ['Sea glass', '#439b98'],
  ['Cobalt', '#345897'],
  ['Sage', '#98a576'],
  ['Honey', '#e4a44b'],
  ['Blush', '#d9898a'],
];
export const paints = [
  ['Chalk', '#fff3da'],
  ['Indigo', '#214984'],
  ['Leaf', '#42764d'],
  ['Marigold', '#f9b933'],
  ['Poppy', '#d33e28'],
  ['Ink', '#30242b'],
];

function curve(t) {
  const points = [
    [0, 0.78],
    [0.022, 0.818],
    [0.059, 0.821],
    [0.12, 0.958],
    [0.24, 1.158],
    [0.376, 1.286],
    [0.48, 1.305],
    [0.58, 1.251],
    [0.68, 1.101],
    [0.796, 0.832],
    [0.86, 0.753],
    [0.913, 0.75],
    [0.963, 0.796],
    [0.979, 0.843],
    [1, 0.854],
  ];
  let i = 1;
  while (t > points[i][0]) i++;
  const [x, a] = points[i - 1],
    [y, b] = points[i],
    w = y - x,
    u = (t - x) / w;
  const [px, p] = points[Math.max(0, i - 2)],
    [qx, q] = points[Math.min(i + 1, points.length - 1)];
  return (
    a +
    (b - a) * u * u * (3 - 2 * u) +
    w * u * (1 - u) * (((1 - u) * (b - p)) / (y - px) - (u * (q - a)) / (qx - x))
  );
}

export function freshPiece() {
  return {
    height: 2.91,
    radii: Array.from({ length: N + 1 }, (_, i) => curve(i / N)),
    softness: Array(N + 1).fill(0),
    clay: 0,
    glaze: null,
    marks: [],
  };
}

// Stroke objects are immutable once released, so snapshots can share drawing data.
export function snapshot(piece) {
  return {
    ...piece,
    radii: piece.radii.slice(),
    softness: piece.softness.slice(),
    marks: piece.marks.slice(),
  };
}

export function mold(piece, from, tool, level, dx, dy, size) {
  if (tool === 'pull') {
    piece.height = clamp(from.height + dy, 0.64, 4.26);
    const ratio = (from.height / piece.height) ** 0.24;
    piece.radii = from.radii.map((r, i) => clamp(r * (1 + (ratio - 1) * Math.min(1, i / 18)), 0.215, 1.89));
  } else if (tool === 'trim') {
    const ratio = clamp(1 + dy / from.height, Math.min(0.64 / from.height, 1), 1);
    piece.height = from.height * ratio;
    const trimmed = (a) =>
      a.map((r, i) => {
        const j = i * ratio,
          k = Math.floor(j);
        return a[k] + (j - k) * ((a[k + 1] ?? a[k]) - a[k]);
      });
    piece.radii = trimmed(from.radii);
    piece.softness = trimmed(from.softness);
  } else {
    for (let i = 0; i <= N; i++) {
      const t = i / N,
        d = (t - level) * piece.height;
      const spread = (tool === 'shape' ? 0.51 : tool === 'smooth' ? 0.4 : 0.2) * size;
      const weight = Math.exp(-0.5 * (d / spread) ** 2);
      let change = dx;
      if (tool === 'pinch') change = -Math.max(0.078, Math.abs(dx) + Math.abs(dy) * 0.25);
      if (tool === 'smooth') {
        let total = 0,
          count = 0;
        for (let k = -16; k <= 16; k++) {
          let u = clamp(i + k, 0, N);
          const s = 17 - Math.abs(k);
          total += from.radii[u] * s;
          count += s;
        }
        change = (total / count - from.radii[i]) * 0.92;
        piece.softness[i] = Math.min(1, from.softness[i] + weight * 0.95);
      }
      piece.radii[i] = clamp(from.radii[i] + change * weight, 0.215, 1.89);
    }
    // Keep a continuous, throw-able silhouette after a deep pull or pinch.
    const limit = (3.6 * piece.height) / N;
    for (let i = 1; i <= N; i++)
      piece.radii[i] = clamp(piece.radii[i], piece.radii[i - 1] - limit, piece.radii[i - 1] + limit);
    for (let i = N - 1; i >= 0; i--)
      piece.radii[i] = clamp(piece.radii[i], piece.radii[i + 1] - limit, piece.radii[i + 1] + limit);
  }
}

export function cutMarks(piece, ratio) {
  // Keep the surviving strokes fixed to the surface when trimming away the rim.
  piece.marks = piece.marks.map((m) => ({
    ...m,
    points: m.points.map((p) => [p[0], p[1] / ratio, p[2], p[3] / ratio]),
  }));
}
