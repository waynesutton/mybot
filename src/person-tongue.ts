// The People tongue. A spine runs from the throat over the lower teeth, rests
// on the posed lower lip and droops once it leaves the mouth. Working from the
// lip in each pose keeps the tongue clear of it at every jaw and lip shape.
// Millimeters from the lip seam: x across the face, y up, z towards the viewer.

export interface TonguePose {
  /** Lower lip rim on the midline, and half the width of the opening. */
  lipY: number; lipZ: number; corner: number;
  /** Front of the lower lip and chin on the midline, from the rim downwards. */
  front: [y: number, z: number][];
  /** Lower rim from the midline to the corner, as half width at each height. */
  opening: [x: number, y: number][];
  jaw: number;
  /** 0 behind the teeth, 1 fully out. */
  out: number;
  /** -1..1 towards each corner, 0..1 lifts the tip, 0..1 touches the upper teeth. */
  side: number; curl: number; up: number;
  /** Sliders, 0..100. */
  length: number; width: number; tip: number;
}

export const RINGS = 56, SPOKES = 32, TONGUE_FLOATS = 10;   // pos3 normal3, then across, from tip, top, past lip
const INNER = 24;
export const tongueIndices = (): Uint16Array => {
  const out: number[] = [];
  for (let i = 0; i < RINGS - 1; i++) for (let j = 0; j < SPOKES; j++) {
    const a = i * (SPOKES + 1) + j, b = a + SPOKES + 1;
    out.push(a, a + 1, b, b, a + 1, b + 1);
  }
  return new Uint16Array(out);
};

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
type V3 = [number, number, number];
const cross = (a: V3, b: V3): V3 => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
const unit = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0]/l, a[1]/l, a[2]/l]; };

/** Lowest point of the upper front teeth. The tongue slides out below it. */
export const TEETH_EDGE = -3.8;

export function tongueSpine(t: TonguePose) {
  const out = clamp(t.out), up = clamp(t.up) * (1 - out);
  const lead = smooth(0, .24, out);              // the tip climbs over the lower teeth first
  const reach = Math.max(0, (out - .18) / .82) * mix(27, 51, t.length / 100);
  const thick = mix(14 - 5 * up, clamp(TEETH_EDGE - t.lipY - 1.2, 4.4, 8.2), lead);
  // The edges rest about a third of the way down. Stop where the lips meet them.
  const edge = t.lipY + .66 * thick + .5;
  let room = t.corner;
  for (let k = 1; k < t.opening.length; k++) {
    const [x0, y0] = t.opening[k-1], [x1, y1] = t.opening[k];
    if (edge >= y0 && edge < y1) { room = mix(x0, x1, (edge - y0) / Math.max(.001, y1 - y0)); break; }
  }
  const half = Math.min(t.corner * mix(.66, .98, t.width / 100), mix(t.corner, room * mix(.94, 1.02, t.width / 100), lead));
  // The top of the tongue along the midline.
  const root: V3 = [0, -17 - 9 * t.jaw, -60];
  const hump: V3 = [0, -3.8 - 7.4 * t.jaw + 1.4 * lead, -36 + 7 * lead + 2 * up];
  const rest: V3 = [0, mix(-9.5 - 15 * t.jaw, -5.2, .86 * up), mix(t.lipZ - 12, 1, .8 * up)];
  const exit: V3 = [0, t.lipY + thick + .5, t.lipZ - 5];
  const end: V3 = [0, mix(rest[1], exit[1], lead) + 2.2 * Math.sin(Math.PI * lead) * smooth(.1, .5, t.jaw), mix(rest[2], exit[2], lead)];
  const slope = mix(.75 - .85 * up, .46, lead);  // downwards angle where the inner curve ends
  const points: V3[] = [];
  const inner = (u: number): V3 => {
    // Two joined Hermite spans, root to hump and hump to end.
    const span = u < .42, a = span ? root : hump, b = span ? hump : end;
    const v = span ? u / .42 : (u - .42) / .58;
    const chord = Math.hypot(b[1]-a[1], b[2]-a[2]);
    const mid: V3 = [0, .04, .999];
    const m0: V3 = span ? [0, .75, .66] : mid, m1: V3 = span ? mid : [0, -Math.sin(slope), Math.cos(slope)];
    const v2 = v*v, v3 = v2*v, h = [2*v3-3*v2+1, v3-2*v2+v, -2*v3+3*v2, v3-v2];
    return [0, 1, 2].map(k => h[0]*a[k] + h[1]*m0[k]*chord + h[2]*b[k] + h[3]*m1[k]*chord) as V3;
  };
  for (let i = 0; i < INNER; i++) points.push(inner(1 - (1 - i / (INNER - 1)) ** 1.35));
  // Past the lip it bends down under its own weight, more the further it is out.
  const outer = RINGS - INNER, sag = mix(.62, 1.52, smooth(7, 32, reach)) - .95 * t.curl * smooth(0, 14, reach);
  let at = points[INNER - 1], done = 0;
  const past: number[] = points.map(() => 0);
  for (let i = 1; i <= outer; i++) {
    // Rings gather towards the tip, where the outline turns fastest.
    const d = reach * (1 - (1 - i / outer) ** 1.6), step = d - done, m = done + step / 2;
    const bend = slope + (sag - slope) * (1 - Math.exp(-((m / 10) ** 1.25)));
    // A curled tip lifts again over its last centimeter.
    const lift = 1.15 * t.curl * smooth(11, 0, reach - m) * smooth(4, 12, reach);
    const angle = bend - lift, turn = .82 * t.side * smooth(0, 11, m);
    at = [at[0] + step * Math.sin(turn), at[1] - step * Math.sin(angle) * Math.cos(turn), at[2] + step * Math.cos(angle) * Math.cos(turn)];
    points.push(at); past.push(d); done = d;
  }
  return { points, past, thick, half, reach, lead };
}

/** Write the posed tongue into `v`, in millimeters. */
export function poseTongue(t: TonguePose, v: Float32Array): { tip: V3; half: number; reach: number } {
  const { points, past, thick, half, reach, lead } = tongueSpine(t);
  // Distance from each ring to the tip.
  const from = new Float32Array(RINGS);
  for (let i = RINGS - 2; i >= 0; i--) from[i] = from[i+1] + Math.hypot(...[0,1,2].map(k => points[i+1][k] - points[i][k]));
  // A pointed tongue starts to taper early, a round one ends in a half circle.
  // At rest every tongue relaxes and spreads to fill the arch.
  const taper = half * mix(.8, mix(2.5, 1.02, t.tip / 100), lead);
  const place = new Float32Array(RINGS * (SPOKES + 1) * 3);
  let pushed = 0;
  for (let i = 0; i < RINGS; i++) {
    const a = points[Math.max(0, i-1)], b = points[Math.min(RINGS-1, i+1)];
    const along = unit([b[0]-a[0], b[1]-a[1], b[2]-a[2]]);
    const right = unit([1 - along[0]*along[0], -along[0]*along[1], -along[0]*along[2]]);
    const top = cross(along, right);
    const near = clamp(1 - from[i] / taper), blunt = clamp(1 - from[i] / mix(17, 8.5, lead));
    const w = half * Math.sqrt(Math.max(0, 1 - near * near)) * (1 - .07 * past[i] / Math.max(1, reach));
    const h = thick * Math.sqrt(Math.max(0, 1 - blunt * blunt)) * mix(1, .84, smooth(8, 34, past[i]));
    const groove = .15 * h * smooth(3, 13, from[i]) * mix(.4, 1, lead * smooth(INNER - 10, INNER, i));
    // At rest the top is a soft dome. Pushed out, the edges rise into a shallow cup.
    const cup = mix(-.24, .14, lead * smooth(INNER - 9, INNER + 5, i)) * h * smooth(1, 14, from[i]);
    // Keep the underside in front of the lower lip and chin.
    const p = points[i];
    if (past[i] > 0) {
      const skinAt = (y: number): number => {
        for (let k = 1; k < t.front.length; k++) {
          const [y0, z0] = t.front[k-1], [y1, z1] = t.front[k];
          if (y <= y0 && y >= y1) return z0 + (z1 - z0) * (y0 - y) / Math.max(.001, y0 - y1);
        }
        return -99;
      };
      // Turned to one side, the trailing edge swings back towards the lip. The lip curves away there too.
      const under = p[1] - top[1] * h, swing = Math.abs(right[2]) * w, low = p[1] - top[1] * .6 * h;
      const need = Math.max(skinAt(under) + .5 - (p[2] - top[2] * h), skinAt(low) - 1.2 - .12 * w - (p[2] - top[2] * .6 * h - .8 * swing));
      // Grow the push smoothly and never let it fall back onto the chin.
      // Ease off as it clears, or the profile would show an elbow.
      if (need + 1 > pushed) pushed += .95 * (past[i] - past[i-1]) * (1 - Math.exp(-(need + 1 - pushed) / 3));
    }
    for (let j = 0; j <= SPOKES; j++) {
      const angle = j / SPOKES * Math.PI * 2, c = Math.cos(angle), s = Math.sin(angle);
      const x = Math.sign(c) * Math.abs(c) ** .92;
      // Zero is the top on the midline. The edges sit a third of the way down.
      let y = -.34 * h + (s > 0 ? .34 * s ** .72 : -.66 * (-s) ** .9) * h;
      if (s > 0) y -= groove * Math.exp(-((x * w / (1.1 + .11 * w)) ** 2)) * s;
      y += cup * x * x;
      const o = (i * (SPOKES + 1) + j) * 3;
      for (let k = 0; k < 3; k++) place[o+k] = p[k] + right[k] * x * w + top[k] * y;
      place[o+2] += pushed;
      const q = (i * (SPOKES + 1) + j) * TONGUE_FLOATS;
      v[q+6] = x * w; v[q+7] = from[i]; v[q+8] = s; v[q+9] = past[i];
    }
  }
  const ring = SPOKES + 1;
  const end = points[RINGS - 1], back = points[reach > 1 ? RINGS - 4 : INNER - 2];
  const ahead = unit([end[0]-back[0], end[1]-back[1], end[2]-back[2]]);
  for (let i = 0; i < RINGS; i++) for (let j = 0; j <= SPOKES; j++) {
    const o = i * ring + j, q = o * TONGUE_FLOATS;
    const n = (r: number, s: number): number => (clamp(r, 0, RINGS - 1) * ring + (s + SPOKES) % SPOKES) * 3;
    const r0 = n(i-1, j), r1 = n(i+1, j), s0 = n(i, j-1), s1 = n(i, j+1);
    const dr: V3 = [place[r1]-place[r0], place[r1+1]-place[r0+1], place[r1+2]-place[r0+2]];
    const ds: V3 = [place[s1]-place[s0], place[s1+1]-place[s0+1], place[s1+2]-place[s0+2]];
    // The tip closes to a point, and at rest the outer rings all sit on it. Face those along the spine.
    const nrm = i === RINGS - 1 || Math.hypot(...ds) < 1e-3 || Math.hypot(...dr) < 1e-3 ? ahead : unit(cross(ds, dr));
    for (let k = 0; k < 3; k++) { v[q+k] = place[o*3+k]; v[q+3+k] = nrm[k]; }
  }
  const last = (RINGS - 1) * ring * 3;
  return { tip: [place[last], place[last+1], place[last+2]], half, reach };
}
