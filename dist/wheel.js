// The turning head and the fixed plinth share one wood map. Its first rows
// wrap the edge of the wheel. The rest unwrap the face in polar coordinates.
const RADIUS = 2.12;
const EDGE = 0.15;

function surfaceMaps(THREE) {
  let seed = 4578;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2147483648 - 1;
  };
  const grid = Float32Array.from({ length: 256 * 256 }, random);

  // Periodic along x so that the grain wraps seamlessly around the edge.
  function noise(x, y, period = 256) {
    const ix = Math.floor(x),
      iy = Math.floor(y);
    const a = ix & (period - 1),
      b = (ix + 1) & (period - 1);
    const c = (iy & 255) << 8,
      d = ((iy + 1) & 255) << 8;
    let s = x - ix,
      t = y - iy;
    s *= s * (3 - 2 * s);
    t *= t * (3 - 2 * t);
    return (
      (1 - t) * ((1 - s) * grid[c + a] + s * grid[c + b]) + t * ((1 - s) * grid[d + a] + s * grid[d + b])
    );
  }

  const width = 1536,
    height = 384;
  const pixels = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width; i++) {
    const u = (i + 0.5) / width;
    const angle = (u + 0.04) * Math.PI * 2;
    const dx = Math.sin(angle),
      dz = Math.cos(angle);
    for (let j = 0; j < height; j++) {
      const v = (j + 0.5) / height;
      const rim = v < EDGE;
      const r = (RADIUS * (1 - v)) / (1 - EDGE);
      const x = r * dx,
        z = r * dz;
      // Broad undulations in the cut, tight grain, then individual fibers.
      const cross = rim
        ? v * 2.15 + 0.022 * noise(u * 8, v * 9, 8)
        : z + 0.08 * x * x + 0.09 * noise(x * 0.66, z * 1.2);
      const coarse = noise(rim ? u * 8 : 1.5 * x, 6 * cross, rim ? 8 : 256);
      const grain = noise(rim ? u * 16 : x * 2, 33 * cross, rim ? 16 : 256);
      const fiber = noise(rim ? u * 128 : x * 13, 118 * cross, rim ? 128 : 256);
      const band = 0.5 + 0.5 * Math.sin(cross * 102 + coarse * 3.5 + grain);
      const value = 19 * coarse + 15 * grain + 17 * fiber - 24 * band ** 6 + 9 * random();

      // Slip collects in uneven arcs around the throwing surface. The
      // edge is worn smooth with a few deposits where the clay dried.
      const scuff = noise(u * 16, 196 * v, 16);
      const grit = noise(u * 128, v * 274, 128);
      const deposit =
        0.42 * noise(u * 8, 15 * v, 8) +
        0.27 * noise(u * 32, v * 60, 32) +
        0.25 * scuff +
        0.31 * grit +
        0.25 * random();
      const dust =
        Math.max(0, deposit + (rim ? -0.3 : 0.09)) +
        (scuff > 0.71 && !rim ? 0.21 : 0) +
        (grit > 0.64 && random() > 0.68 ? 0.65 : 0);
      const p = (j * width + i) * 4;
      pixels[p] = 118 + value + 71 * dust;
      pixels[p + 1] = 76 + value * 0.82 + 86 * dust;
      pixels[p + 2] = 49 + value * 0.66 + 91 * dust;
      pixels[p + 3] = 255;
    }
  }

  // Tarnish on the brass inlay, with fine circumferential polishing marks.
  const metal = new Uint8ClampedArray(width * 16 * 4);
  for (let i = 0; i < width * 16; i++) {
    const u = ((i % width) + 0.5) / width;
    const y = Math.floor(i / width);
    const patina =
      35 * noise(u * 32, 0.12 * y, 32) +
      26 * noise(u * 128, 0.4 * y, 128) +
      12 * noise(u * 8, y, 8) +
      16 * random();
    metal[i * 4] = 206 + patina;
    metal[i * 4 + 1] = 153 + patina;
    metal[i * 4 + 2] = 83 + patina * 0.72;
    metal[i * 4 + 3] = 255;
  }
  return { walnut: texture(THREE, pixels, width, height), brass: texture(THREE, metal, width, 16) };
}

function texture(THREE, pixels, width, height) {
  const map = new THREE.DataTexture(new Uint8Array(pixels.buffer), width, height);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.anisotropy = 4;
  map.needsUpdate = true;
  return map;
}

function tableShadow(THREE) {
  // A tight contact shadow, broad ambient occlusion, and the softer
  // silhouette of the raised disc offset away from the window.
  const width = 256,
    span = 6.2;
  const pixels = new Uint8Array(width * width * 4).fill(255);
  for (let i = 0; i < width * width; i++) {
    const x = (((i % width) + 0.5) / width - 0.5) * span;
    const z = (0.5 - (Math.floor(i / width) + 0.5) / width) * span;
    const d = Math.sqrt(x * x + z * z);
    const cast = Math.sqrt((x - 0.28) ** 2 + (z + 0.22) ** 2);
    const contact = 0.92 / (1 + Math.exp(41 * (d - 1.805)));
    const ambient = 0.62 / (1 + Math.exp(8 * (d - 1.92)));
    const shadow = 0.4 / (1 + Math.exp(8 * (cast - RADIUS)));
    pixels[i * 4 + 3] = 255 * (1 - (1 - contact) * (1 - ambient) * (1 - shadow));
  }
  const map = new THREE.DataTexture(pixels, width, width);
  map.magFilter = map.minFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  const plane = new THREE.Mesh(
    new THREE.PlaneGeometry(span, span),
    new THREE.MeshBasicMaterial({
      color: 0x050609,
      map,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  plane.rotation.x = -Math.PI / 2;
  plane.position.y = -0.481;
  return plane;
}

export function createWheel(THREE) {
  const wheel = new THREE.Group();
  const { walnut, brass } = surfaceMaps(THREE);

  // Profile entries describe the radius, elevation, and baked occlusion.
  function turn(profile, tint, isHead = false) {
    const points = profile.map(([r, y]) => new THREE.Vector2(r, y));
    const geometry = new THREE.LatheGeometry(points, 192);
    const { uv } = geometry.attributes;
    const colors = new Float32Array(uv.count * 3);
    for (let i = 0; i < uv.count; i++) {
      const [r, y, shade = 1] = profile[i % profile.length];
      const v = isHead ? EDGE * (1 + y / 0.25) + (1 - EDGE) * (1 - r / RADIUS) : (EDGE * (y + 0.48)) / 0.2;
      uv.setY(i, v);
      colors.fill(shade, 3 * i, 3 * i + 3);
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return new THREE.Mesh(
      geometry,
      new THREE.MeshStandardMaterial({
        color: tint,
        vertexColors: true,
        map: walnut,
        roughness: 0.62,
        bumpMap: walnut,
        bumpScale: 0.009,
      }),
    );
  }

  const head = [
    [0, -0.25, 0.48],
    [2.064, -0.25, 0.66],
    [2.086, -0.246, 0.78],
    [2.104, -0.234, 0.88],
    [2.116, -0.216, 0.96],
    [RADIUS, -0.194],
    [RADIUS, -0.173],
    [2.115, -0.17, 0.32],
    [2.11, -0.167, 0.15],
    [2.11, -0.109, 0.15],
    [2.115, -0.106, 0.32],
    [RADIUS, -0.103],
    [RADIUS, -0.065],
    [2.115, -0.04],
    [2.101, -0.019],
    [2.08, -0.005],
    [2.055, 0],
  ];
  // Shallow incised registration circles catch the light as the wheel turns.
  for (const radius of [1.91, 1.62, 1.33, 1.04, 0.75]) {
    head.push(
      [radius + 0.021, 0],
      [radius + 0.01, -0.001, 0.9],
      [radius, -0.007, 0.49],
      [radius - 0.01, -0.001, 0.9],
      [radius - 0.021, 0],
    );
  }
  head.push([0, 0]);

  const disc = turn(head, 0xffffff, true);
  // Recessed bat pins make it easier to see the wheel's rotation.
  for (const angle of [0.18, Math.PI + 0.18]) {
    const pin = new THREE.Group();
    const recess = new THREE.Mesh(
      new THREE.CylinderGeometry(0.065, 0.065, 0.005, 28),
      new THREE.MeshStandardMaterial({ color: 0x201817, roughness: 0.9 }),
    );
    const head = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.052, 0.009, 28),
      new THREE.MeshStandardMaterial({ color: 0xceb287, metalness: 0.23, roughness: 0.47 }),
    );
    const slot = new THREE.Mesh(
      new THREE.BoxGeometry(0.077, 0.003, 0.011),
      new THREE.MeshStandardMaterial({ color: 0x3b3330 }),
    );
    slot.position.y = 0.005;
    pin.position.set(1.788 * Math.cos(angle), 0, 1.788 * Math.sin(angle));
    pin.rotation.y = 0.7 - angle;
    pin.add(recess, head, slot);
    disc.add(pin);
  }
  const band = [
    [2.11, -0.168],
    [2.117, -0.166],
    [RADIUS, -0.16],
    [RADIUS, -0.116],
    [2.117, -0.11],
    [2.11, -0.108],
  ];
  disc.add(
    new THREE.Mesh(
      new THREE.LatheGeometry(
        band.map(([r, y]) => new THREE.Vector2(r, y)),
        192,
      ),
      new THREE.MeshStandardMaterial({
        map: brass,
        metalness: 0.53,
        roughness: 0.38,
        bumpMap: brass,
        bumpScale: 0.0014,
      }),
    ),
  );
  const plinth = turn(
    [
      [0, -0.48, 0.24],
      [1.765, -0.48, 0.28],
      [1.796, -0.474, 0.47],
      [1.822, -0.456, 0.83],
      [1.837, -0.433, 0.97],
      [1.842, -0.407],
      [1.842, -0.365, 0.86],
      [1.837, -0.342, 0.73],
      [1.823, -0.325, 0.5],
      [1.804, -0.314, 0.34],
      [1.78, -0.311, 0.22],
      [1.702, -0.311, 0.1],
      [1.692, -0.302, 0.06],
      [1.692, -0.246, 0.06],
      [0, -0.246, 0.06],
    ],
    0xb6ada6,
  );

  wheel.userData.disc = disc;
  wheel.add(disc, plinth, tableShadow(THREE));
  return wheel;
}
