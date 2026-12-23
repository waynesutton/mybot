// The inner lip loop on the fixed MPFB head. The enclosed mouth lining can
// fold through the cheeks when the jaw and pucker blend shapes combine.
export const rim = new Set([
  520, 521, 522, 514, 515, 2224, 516, 421, 420, 436, 1772, 434, 435,
  1749, 445, 446, 519, 518, 517, 523, 3143, 3144, 3145, 3085, 3084,
  4298, 3074, 3073, 4321, 3075, 3059, 3060, 3142, 4752, 3141, 3140, 3147, 3146,
]);
export const MOUTH_CENTER = 537; // Repurpose one vertex strictly inside the loop.

// Keep the original mesh for subdivision and normals. For rendering, join
// every moving lip edge (including its subdivision point) to a recessed center.
export function sealMouth(quads: Uint16Array, faces: number[][], fine: Uint16Array): Uint16Array {
  const lining = new Set<number>();
  const inside = new Set([MOUTH_CENTER]);
  for (const vertex of inside) {
    for (const f of faces[vertex]) {
      if (lining.has(f)) continue;
      lining.add(f);
      for (let k = 0; k < 4; k++) {
        const v = quads[4 * f + k];
        if (!rim.has(v)) inside.add(v);
      }
    }
  }
  // Each original quad yields four pairs of triangles after subdivision.
  const result = new Uint16Array(fine.length - lining.size * 24 + rim.size * 6);
  let offset = 0;
  for (let f = 0; f < quads.length / 4; f++) {
    if (!lining.has(f)) {
      result.set(fine.subarray(f * 24, f * 24 + 24), offset);
      offset += 24;
      continue;
    }
    for (let k = 0; k < 4; k++) {
      const a = quads[4 * f + k], b = quads[4 * f + (k + 1) % 4];
      if (!rim.has(a) || !rim.has(b)) continue;
      const mid = fine[f * 24 + k * 6 + 1];
      result.set([a, mid, MOUTH_CENTER, mid, b, MOUTH_CENTER], offset);
      offset += 6;
    }
  }
  if (offset !== result.length) throw new Error("Unexpected People lip topology");
  return result;
}
