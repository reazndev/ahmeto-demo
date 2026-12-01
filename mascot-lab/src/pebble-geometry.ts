import { BufferAttribute, BufferGeometry, SplineCurve, Vector2, Vector3 } from 'three';

// Pebble's shapes, built in code. One unit is the height of the body; the body stands on y = 0
// and faces +z.

// Half-width of the silhouette at each height, traced from the reference image
// (design/mascot/pebble/poses/01-logo.jpg): a flat base, the widest point low, a round crown.
const PROFILE: readonly (readonly [number, number])[] = [
  [0, 0],
  [0.2, 0],
  [0.335, 0.035],
  [0.425, 0.1],
  [0.47, 0.2],
  [0.489, 0.3],
  [0.492, 0.39],
  [0.48, 0.49],
  [0.457, 0.59],
  [0.424, 0.69],
  [0.38, 0.78],
  [0.31, 0.88],
  [0.215, 0.955],
  [0.11, 0.99],
  [0, 1],
];

const profile = new SplineCurve(PROFILE.map(([x, y]) => new Vector2(x, y)));
const DEPTH = 0.94; // a touch flatter front to back than side to side

/** A point on the body: `u` runs up the profile (0 base centre, 1 crown), `phi` around it. */
export function bodyPoint(u: number, phi: number, out = new Vector3()): Vector3 {
  const p = profile.getPoint(Math.min(1, Math.max(0, u)));
  const height = Math.min(1, Math.max(0, p.y));
  const belly = Math.sin(Math.PI * height);
  // Low-frequency lumps, so it is a river stone and not a lathe part.
  const lump =
    1 + 0.028 * Math.sin(2 * phi + 0.8) * belly + 0.02 * Math.cos(phi - 2.3) * belly * belly;
  // The base sits a little to the right of the crown.
  const lean = 0.035 * (1 - height) ** 2 - 0.012;
  const r = Math.max(0, p.x) * lump;
  return out.set(r * Math.sin(phi) + lean, height, r * DEPTH * Math.cos(phi));
}

/** The surface normal at a body point, from finite differences (no seam, no faceting). */
export function bodyNormal(u: number, phi: number, out = new Vector3()): Vector3 {
  if (u <= 0.002) return out.set(0, -1, 0);
  if (u >= 0.998) return out.set(0, 1, 0);
  const e = 0.002;
  const du = bodyPoint(u + e, phi).sub(bodyPoint(u - e, phi));
  const dphi = bodyPoint(u, phi + e).sub(bodyPoint(u, phi - e));
  return out.crossVectors(du, dphi).normalize().negate();
}

export function createBodyGeometry(rings = 56, segments = 72): BufferGeometry {
  const positions = new Float32Array((rings + 1) * (segments + 1) * 3);
  const normals = new Float32Array(positions.length);
  const point = new Vector3();
  const normal = new Vector3();
  let v = 0;

  for (let i = 0; i <= rings; i++) {
    for (let j = 0; j <= segments; j++) {
      const u = i / rings;
      const phi = (j / segments) * Math.PI * 2;
      bodyPoint(u, phi, point).toArray(positions, v);
      bodyNormal(u, phi, normal).toArray(normals, v);
      v += 3;
    }
  }

  const indices: number[] = [];
  for (let i = 0; i < rings; i++) {
    for (let j = 0; j < segments; j++) {
      const a = i * (segments + 1) + j;
      const b = a + segments + 1;
      indices.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new BufferAttribute(normals, 3));
  geometry.setIndex(indices);
  return geometry;
}

/** The `u` at which the profile reaches `height`. */
export function bodyHeightToU(height: number): number {
  let lo = 0.1;
  let hi = 1;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (profile.getPoint(mid).y < height) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/**
 * The leaf blade: an almond in the xy-plane, growing from the origin along +x, slightly cupped.
 * `uv.x` runs along the blade, `uv.y` across it (-1 to 1), which the shader uses for the midrib.
 */
export function createLeafGeometry(length: number, halfWidth: number): BufferGeometry {
  const along = 14;
  const across = 6;
  const positions: number[] = [];
  const uvs: number[] = [];

  for (let i = 0; i <= along; i++) {
    const t = i / along;
    // Widest a little before the middle, pointed at the tip.
    const width = halfWidth * Math.sin(Math.PI * t ** 0.8) ** 0.85;
    for (let j = 0; j <= across; j++) {
      const s = (j / across) * 2 - 1;
      positions.push(length * t, s * width, 0.35 * length * t * t - 0.5 * Math.abs(s) * width);
      uvs.push(t, s);
    }
  }

  const indices: number[] = [];
  for (let i = 0; i < along; i++) {
    for (let j = 0; j < across; j++) {
      const a = i * (across + 1) + j;
      const b = a + across + 1;
      indices.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}
