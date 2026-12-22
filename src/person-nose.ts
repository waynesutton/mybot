// Nose shapes for the People head. Every slider is one set of offsets measured
// on the scanned head, so width, size and face shape never shift where it acts.
import type { PersonParams, PKey } from "./person-params";

const smooth = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const bell = (v: number, center: number, width: number) => Math.exp(-(((v - center) / width) ** 2));

type Offset = [x: number, y: number, z: number];
/** Millimeters at the end of the slider. x is the distance from the midline. */
const SHAPES: [PKey, (x: number, y: number, z: number) => Offset][] = [
  // The flat top of the bridge and the walls beside it, clear of the tear ducts.
  ["bridgeWidth", (x, y) => {
    const along = smooth(-7, 3, y) * (1 - smooth(22, 34, y));
    return [1.5 * along * smooth(0, 6, x) * (1 - smooth(8, 15, x)), 0, along * (2.3 * bell(x, 7.5, 4) - .25 * bell(x, 0, 3))];
  }],
  // A hump or a scoop halfway down.
  ["noseProfile", (x, y) => [0, 0, 3 * bell(y, 8, 7.5) * bell(x, 0, 7)]],
  // Fullness of the soft tip. The columella and the wings stay where they are.
  ["tipSize", (x, y, z) => {
    const w = bell(y, -6, 7.5) * smooth(98, 106, z) * (1 - smooth(11, 15, x));
    return [w * 2.1 * smooth(0, 7, x), w * .1 * (y + 5), w * (.5 + 1.5 * bell(x, 7, 4))];
  }],
  // Turn the tip about the base of the nose, holding the bridge and the lip.
  ["tipAngle", (x, y, z) => {
    const w = .19 * (1 - smooth(-3, 15, y)) * smooth(-25, -16, y) * (1 - smooth(11, 18, x)) * smooth(94, 101, z);
    return [0, w * (z - 94), -w * (y + 7)];
  }],
  // How far the tip stands away from the face.
  ["tipDepth", (x, y, z) => [0, 0, .24 * Math.max(0, z - 94) * smooth(-25, -16, y) * (1 - smooth(-1, 21, y))]],
  // Open the nostrils and flare the wings around them.
  ["nostrils", (x, y, z) => {
    const near = bell(Math.hypot(x - 9.5, (z - 100) * .8), 0, 7.5) * smooth(-22, -16, y) * (1 - smooth(-12, -5, y));
    const wing = smooth(11, 16, x) * (1 - smooth(18, 24, x)) * bell(y, -10, 6);
    return [near * .4 * (x - 9) + 2.2 * wing, near * 1.5 * smooth(8, 13, x) + 1.1 * wing, near * .24 * (z - 100)];
  }],
  // Round the wings and press a groove between them and the tip.
  ["noseWings", (x, y, z) => {
    const wing = bell(x, 16.5, 3.2) * bell(y, -8.5, 5.5), groove = bell(x - .35 * (y + 5), 12, 2.3) * bell(y, -4.5, 6) * smooth(94, 100, z);
    const crease = bell(Math.hypot(x - 17.5, y - .5), 0, 4);
    return [1.3 * wing - 1.1 * groove - .7 * crease, .2 * wing, 1.1 * wing - 1.5 * groove - .7 * crease];
  }],
];

/** 1 inside a nostril, 0 on the rim. The shader paints the same ellipse. */
export function insideNostril(x: number, y: number, z: number): number {
  const a = (x - 9.2) * .77 - (z - 100.2) * .64, b = (x - 9.2) * .64 + (z - 100.2) * .77;
  return (1 - smooth(.25, 1, (a / 4.7) ** 2 + (b / 2.5) ** 2)) * smooth(-18, -15.8, y) * (1 - smooth(-12.4, -11.6, y));
}

/** Measure the scanned head once, then blend the offsets for each person. */
export function noseSculptor(base: Float32Array, zones: Uint8Array) {
  const vertices: number[] = [], offsets: number[] = [], depth: number[] = [];
  for (let i = 0; i < base.length / 3; i++) {
    const side = base[i*3] * 1000, x = Math.abs(side), y = base[i*3+1] * 1000, z = base[i*3+2] * 1000;
    if (x > 26 || y < -28 || y > 36 || z < 80) continue;
    // The mouth cavity runs behind the upper lip at the same height.
    const skin = y < -2 ? smooth(0, 40, zones[i*12+2]) : 1;
    const row = SHAPES.flatMap(([, shape]) => shape(x, y, z).map((v, k) => v * skin * (k ? 1 : Math.sign(side)) / 1000));
    const inside = insideNostril(x, y, z);
    if (!inside && row.every(v => Math.abs(v) < 2e-6)) continue;
    vertices.push(i); offsets.push(...row); depth.push(inside);
  }
  const width = SHAPES.length * 3;
  return (points: Float32Array, p: PersonParams): void => {
    const at = (key: PKey) => (p[key] - 50) / 50, less = (key: PKey) => Math.max(0, -at(key));
    // The sliders share the same few millimeters. The narrower or wider the
    // nose already is, the less room is left for the others to add to it.
    const tight = Math.min(1, .6 * less("noseWidth") + .4 * less("noseSize"));
    const narrow = (1 - .8 * tight) / (1 + .3 * (less("bridgeWidth") + less("tipSize") + less("nostrils") + less("noseWings")));
    const wide = 1 - .65 * Math.max(0, at("noseWidth"));
    const amount = SHAPES.map(([key]) => {
      let v = at(key);
      if (key !== "noseProfile" && key !== "tipAngle" && v < 0) v *= narrow;
      if ((key === "nostrils" || key === "noseWings") && v > 0) v *= wide;
      if (key === "tipAngle") v *= 1 - .5 * tight;
      // Small settings pinch the scan well before large ones look wrong.
      return v < 0 ? v * (key === "bridgeWidth" ? .52 : key === "tipSize" ? .75 : key === "nostrils" ? .6 : 1) : v;
    });
    vertices.forEach((v, j) => {
      for (let s = 0; s < amount.length; s++) if (amount[s])
        for (let k = 0; k < 3; k++) points[v*3+k] += amount[s] * offsets[j*width + s*3 + k];
      // The scan closes each nostril a millimeter or two in. Carry it upwards.
      points[v*3+1] += .0055 * (1 - .75 * tight) * depth[j];
      points[v*3+2] -= .0015 * (1 - .75 * tight) * depth[j];
    });
  };
}
