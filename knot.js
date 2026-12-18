// Sample a (2,3) trefoil. Each rib follows a cross section of the tube.
const { sin, cos, hypot, PI } = Math;
const tau = PI * 2;
const radius = 0.725;
const ribs = 324;
const sides = 56;
const profile = [0, .34, .52, .68, .76, .79, .76, .68, .52, .34];

function center(t) {
  return [sin(t) + 2 * sin(2 * t), cos(t) - 2 * cos(2 * t), -1.14 * sin(3 * t)];
}

function unit(x, y, z) {
  const length = hypot(x, y, z);
  return [x / length, y / length, z / length];
}

function cross([a, b, c], [x, y, z]) {
  return [b * z - c * y, c * x - a * z, a * y - b * x];
}

// Estimate how much of the sky the other loops block. This stays fixed
// relative to the sculpture, so it only needs to be calculated once.
const samples = Array.from({ length: 96 }, (_, i) => center(tau * i / 96));
function occlusion([x, y, z], [nx, ny, nz]) {
  let shadow = 0;
  for (const sample of samples) {
    const dx = sample[0] - x, dy = sample[1] - y, dz = sample[2] - z;
    const d2 = dx * dx + dy * dy + dz * dz;
    const facing = dx * nx + dy * ny + dz * nz;
    shadow += Math.max(0, facing + .2) / (d2 * d2);
  }
  return Math.exp(-.48 * shadow);
}

export function makeKnot() {
  const rings = ribs * profile.length;
  const count = rings * sides;
  // Interleave position, rib normal, smooth normal, occlusion and groove depth.
  const vertices = new Float32Array(count * 11);
  const indices = new Uint32Array(count * 6);
  const shade = new Float32Array(sides);
  for (let i = 0; i < rings; i++) {
    const t = tau * i / rings;
    const c = center(t);
    const tangent = unit(cos(t) + 4 * cos(2 * t), -sin(t) + 4 * sin(2 * t), -3.42 * cos(3 * t));
    const u = unit(-tangent[1], tangent[0], 0);
    const v = cross(tangent, u);
    const step = i % profile.length;
    const height = profile[step] / .79;
    for (let j = 0; j < sides; j++) {
      const angle = tau * j / sides;
      const n = u.map((x, k) => x * cos(angle) + v[k] * sin(angle));
      const p = c.map((x, k) => x + n[k] * (radius + .036 * height));
      if (!step) shade[j] = occlusion(p, n);
      const a = i * sides + j, b = i * sides + (j + 1) % sides;
      const d = (a + sides) % count, e = (b + sides) % count;
      vertices.set([...p, 0, 0, 0, ...n, shade[j], height], a * 11);
      indices.set([a, b, d, b, e, d], a * 6);
    }
  }

  // Finite differences account for the tighter rib spacing inside each bend.
  function difference(a, b) {
    return [0, 1, 2].map(k => vertices[a * 11 + k] - vertices[b * 11 + k]);
  }
  for (let a = 0; a < count; a++) {
    const row = a - a % sides;
    const across = difference(row + (a + 1) % sides, row + (a + sides - 1) % sides);
    const along = difference((a + sides) % count, (a + count - sides) % count);
    vertices.set(unit(...cross(across, along)), a * 11 + 3);
  }
  return { vertices, indices };
}

export function rotation(pitch, yaw, roll) {
  const a = cos(pitch), b = sin(pitch), c = cos(yaw), d = sin(yaw);
  const e = cos(roll), f = sin(roll);
  return [
    c * e, c * f, -d,
    b * d * e - a * f, b * d * f + a * e, b * c,
    a * d * e + b * f, a * d * f - b * e, a * c,
  ];
}
