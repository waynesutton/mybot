// Textured hair, grown as thousands of cards of painted curls over a dark core.
// Flat ribbons can't curl on their own axis, so an afro made of them reads
// as feathers. Loose hairs past the outline are real helixes bent on the GPU.
// Distances are in the neutral head's local metres.
import type { Paint } from "./person-curl-paint";
type V3 = number[];
const { sin, cos, PI, sqrt, abs, min, max, hypot, floor } = Math;

/** base xyz, length · axis xyz, radius · phase, turns, seed, tone · normal xyz, depth · tip xyz, along · root mm, free, width, kind */
export const COIL_FLOATS = 24;
/** four guide points: xyz + half width, layer, root mm, reach mm · normal, tone · side (zero turns to the viewer, two is flowing hair), seed · depth, free, free at the tip, repeats per mm */
export const CARD_FLOATS = 28;
/** position xyz, normal xyz, tone, root mm, free, hang · tip xyz, seed · around, along mm, radius mm, kind */
export const CORE_FLOATS = 18;

export interface Scalp {
  pos: Float32Array; normal: Float32Array; indices: ArrayLike<number>;
  eyeY: number; width: number;
  /** Metres inside the hairline. Negative on bare skin. */
  edge(p: V3): number;
  /** Metres above the line where a fade ends and the longer hair starts. */
  fade(p: V3): number;
  /** Where a puff is tied. */
  tie: V3;
  /** Share of the hair flattened by a hat at this point, and the hat's own fit. */
  tuck?(p: V3): number;
}
export interface CoilLook { volume: number; curl: number; part: number; line: number }
export interface CoilHair { cards: Float32Array; paint: Paint[]; segments: number; coils: Float32Array; core: Float32Array; coreIndex: Uint32Array; shade: { path: V3[]; width: number[] }[] }

const add = (a: V3, b: V3) => [a[0]+b[0], a[1]+b[1], a[2]+b[2]];
const sub = (a: V3, b: V3) => [a[0]-b[0], a[1]-b[1], a[2]-b[2]];
const scl = (a: V3, s: number) => [a[0]*s, a[1]*s, a[2]*s];
const dot = (a: V3, b: V3) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross = (a: V3, b: V3) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
const len = (a: V3) => hypot(a[0], a[1], a[2]);
const norm = (a: V3) => { const l = len(a) || 1; return [a[0]/l, a[1]/l, a[2]/l]; };
const mix = (a: number, b: number, t: number) => a + (b-a)*t;
const lerp = (a: V3, b: V3, t: number) => [mix(a[0],b[0],t), mix(a[1],b[1],t), mix(a[2],b[2],t)];
function ease(a: number, b: number, x: number) { const t = min(1, max(0, (x-a)/(b-a))); return t*t*(3-2*t); }
function hash(x: number, y: number, z: number, k = 0) {
  let h = Math.imul(x|0, 374761393) ^ Math.imul(y|0, 668265263) ^ Math.imul(z|0, 2147483647) ^ Math.imul(k+11, 1274126177);
  h = Math.imul(h ^ h >>> 13, 1274126177); h = Math.imul(h ^ h >>> 16, 2246822519);
  return ((h ^ h >>> 15) >>> 0) / 4294967296;
}
/** Smooth value noise, 0 to 1. */
function noise(p: V3, scale: number, k = 0) {
  const x = p[0]*scale, y = p[1]*scale, z = p[2]*scale, i = floor(x), j = floor(y), l = floor(z);
  const u = ease(0,1,x-i), v = ease(0,1,y-j), w = ease(0,1,z-l);
  const at = (a: number, b: number, c: number) => hash(i+a, j+b, l+c, k);
  return mix(mix(mix(at(0,0,0),at(1,0,0),u), mix(at(0,1,0),at(1,1,0),u), v),
    mix(mix(at(0,0,1),at(1,0,1),u), mix(at(0,1,1),at(1,1,1),u), v), w);
}
/** The nearest tuft of hair: its centre and a stable id. */
function tuft(p: V3, cell: number, k: number) {
  const x = floor(p[0]/cell), y = floor(p[1]/cell), z = floor(p[2]/cell);
  let best = 1e9, at = p, id = [0,0,0];
  for (let a = x-1; a <= x+1; a++) for (let b = y-1; b <= y+1; b++) for (let c = z-1; c <= z+1; c++) {
    const q = [(a+.5+.8*(hash(a,b,c,k)-.5))*cell, (b+.5+.8*(hash(a,b,c,k+1)-.5))*cell, (c+.5+.8*(hash(a,b,c,k+2)-.5))*cell];
    const d = (q[0]-p[0])**2 + (q[1]-p[1])**2 + (q[2]-p[2])**2;
    if (d < best) { best = d; at = q; id = [a,b,c]; }
  }
  return { at, d: sqrt(best), pick: (n: number) => hash(id[0], id[1], id[2], 50+n) };
}

// ---------- the scalp as a radius in every direction ----------
const O = [0, .056, -.010];
const direction = (az: number, th: number): V3 => [sin(th)*sin(az), cos(th), sin(th)*cos(az)];
function scalpRadius({ pos, width }: Scalp) {
  const A = 72, B = 40, top = 2.7, sum = new Float32Array(A*B), weight = new Float32Array(A*B);
  for (let i = 0; i < pos.length; i += 3) {
    const x = pos[i], y = pos[i+1], z = pos[i+2];
    // Skip the ears, or the hair above them would swell to clear the rim.
    if (y < -.085 || (abs(x) > .0755*width && y < .05 && z > -.05 && z < .035)) continue;
    const d = sub([x,y,z], O), r = len(d);
    const b = Math.acos(d[1]/r)/top*(B-1), a = (Math.atan2(d[0], d[2])/PI*.5+.5)*A;
    if (b > B-1.01) continue;
    for (let j = 0; j < 4; j++) {
      const ai = (floor(a)+(j&1))%A, bi = floor(b)+(j>>1);
      const w = (1-abs(a-floor(a)-(j&1)))*(1-abs(b-floor(b)-(j>>1)));
      sum[bi*A+ai] += w*r; weight[bi*A+ai] += w;
    }
  }
  const grid = sum.map((v, i) => weight[i] > .05 ? v/weight[i] : 0);
  // Grow the measured cells into the holes left by the ears.
  for (let pass = 0; pass < 24; pass++) for (let b = 0; b < B; b++) for (let a = 0; a < A; a++) {
    if (grid[b*A+a]) continue;
    const near = [grid[b*A+(a+1)%A], grid[b*A+(a+A-1)%A], grid[max(0,b-1)*A+a], grid[min(B-1,b+1)*A+a]].filter(Boolean);
    if (near.length) grid[b*A+a] = near.reduce((s, v) => s+v, 0)/near.length;
  }
  return (az: number, th: number) => {
    const a = ((az/PI*.5+.5)*A+A)%A, b = min(B-1.001, max(0, th/top*(B-1)));
    const i = floor(a), j = floor(b), u = a-i, v = b-j;
    const at = (x: number, y: number) => grid[(j+y)*A+(i+x)%A];
    return mix(mix(at(0,0),at(1,0),u), mix(at(0,1),at(1,1),u), v);
  };
}

// ---------- styles ----------
interface Lump { cell: number; depth: number }
/** Hair that keeps a direction: it follows the outline from the crown to the ends. */
interface Flow { count: number; length: number; width: number; layers: [number, number]; lift: number; rope?: boolean }
interface Spot { az: number; s: number; root: V3; rim: number; theta: number; volume: number; part: number; edge: number }
interface Volume {
  kind: "volume";
  /** Clumps facing every way. Sizes are metres. */
  tufts: { count: number; size: number; layers: [number, number]; wisps?: [number, number] };
  flow?: Flow[];
  paint: Paint[];
  lumps: Lump[];
  /** Loose hairs past the outline. */
  stray: { count: number; length: number; curl: number };
  /** Distance from the outline to the dark core. */
  core: number;
  /** Outer point for a root: column angle, 0 (crown) to 1 (rim) and the root itself. */
  shape(spot: Spot): V3;
  /** Where the full hair grows, given metres inside the hairline and above a fade. */
  zone?(p: V3, edge: number, fade: number): number;
  /** Hair that hangs past its own hairline needs an underside. */
  under: boolean;
  /** Parting drawn when the slider leaves it to the cut. */
  part?: number;
  /** A ball of hair past its tie, clear of the scalp. */
  tied?: boolean;
  rows?: Rows;
}
/** Rows braided flat to the scalp, with skin showing between them. */
interface Rows { fan: number;  layer: number; repeats: number; until: number; tail: number }
interface Ropes { kind: "ropes"; paint: Paint[]; repeats: number; spacing: number; width: number; length: [number, number]; rows?: Rows; root: number }
interface Clipped { kind: "clipped"; paint: Paint[]; length: number; wave: number }
export type CoilStyle = Volume | Ropes | Clipped;

/** Hair that grows past the ears needs its rim lowered at the sides, not over the face. */
const drop = (a: number, front: number, side: number, back: number) => mix(mix(front, side, ease(.62,1.22,a)), back, ease(1.7,2.8,a));
/** Rounded face of a cut that ends at its own hairline. */
const shoulder = (edge: number, width: number) => sqrt(max(0, 1-(1-min(1, max(0, edge)/width))**2));
/** Distance from the parting, in metres, for hair on top. 1 left, 2 right, 3 middle as the viewer sees it. */
export const partAt = (part: number, z: number) => part === 3 ? .0006*sin(z*90) : (part === 1 ? -1 : 1)*(.036-.05*max(0,.05-z)*.6+.0008*sin(z*110));

const many = (n: number, paint: Paint) => Array.from({ length: n }, () => paint);
const tufts = (size: number, curl: number, hairs: number): Paint[] => [
  ...many(6, { pattern: "tuft", width: size, height: size, curl, hairs }),
  ...many(2, { pattern: "wisp", width: size, height: size, curl: curl*1.15, hairs: hairs*.42 }),
];
const clippedPaint = tufts(4.4, .88, 70);
export const CLIPPED: Record<string, Clipped> = {
  buzz: { kind: "clipped", length: .0026, wave: 0, paint: clippedPaint },
  fade: { kind: "clipped", length: .0034, wave: 0, paint: clippedPaint },
  waves360: { kind: "clipped", length: .0036, wave: 1, paint: clippedPaint },
};
const TUFTS: [number, number] = [0,6], WISPS: [number, number] = [6,8];
/** An afro is a ball around the head. The curls and lumps give each one its character. */
const ball = (centre: V3, r: V3, rim: V3) => ({ az, s, volume }: { az: number; s: number; volume: number }): V3 => {
  const d = direction(az, s*drop(abs(az), rim[0], rim[1], rim[2])), k = .5+volume;
  const size = r.map((v, i) => { const least = min(v*.8, i === 1 ? .098 : .084); return least+(v-least)*k; });
  return [centre[0]+d[0]*size[0], centre[1]+d[1]*size[1], centre[2]+d[2]*size[2]];
};
/** Longer hair rises over the crown and falls to a hem around the face and neck. */
const fall = (top: V3, hem: (a: number) => V3, reach: number) => ({ az, s, volume, root }: Spot): V3 => {
  const h = hem(abs(az)), side = Math.sign(az) || 1, k = .55+.9*volume;
  const a = [h[0]*reach, top[1], mix(top[2], h[2], reach)], b = [h[0]*1.08, mix(h[1], top[1], .50), mix(top[2], h[2], 1.06)], q = 1-s;
  const p = [0,1,2].map(i => q*q*q*top[i]+3*q*q*s*a[i]+3*q*s*s*b[i]+s*s*s*h[i]);
  p[0] *= side;
  const base = [root[0], max(root[1], p[1]), root[2]], out = sub(p, base);
  // Fuller hair moves out from the head. Its length stays put.
  return [base[0]+out[0]*k, p[1]+(p[1] > .1 ? (k-1)*.028*ease(.1,.17,p[1]) : 0), base[2]+out[2]*k];
};
/** Even length over the scalp, rounded off at its edge. */
const close = (length: (volume: number, theta: number) => number, roundness = .78) => ({ root, az, theta, volume, edge }: Spot): V3 => {
  const L = length(volume, theta);
  return add(root, scl(direction(az, min(1.75, theta*.96)), L*shoulder(edge, L*roundness)));
};

export const COIL_STYLES: Record<string, CoilStyle> = {
  // Shaped with a pick and clippers: even, close and square at the front.
  shortfro: { kind: "volume", tufts: { count: 7200, size: .0092, layers: TUFTS, wisps: WISPS }, paint: tufts(9.2, .95, 150), lumps: [{ cell: .0062, depth: .0016 }],
    stray: { count: 900, length: .006, curl: .0010 }, core: .0055, under: false, shape: close((v, th) => (.012+.032*v)*mix(.80,1,ease(1.5,.5,th))) },
  // Cropped close, with the shape of the head and every small coil showing.
  crop: { kind: "volume", tufts: { count: 8200, size: .0074, layers: TUFTS, wisps: WISPS }, paint: tufts(7.4, 1.0, 95), lumps: [{ cell: .0052, depth: .0013 }],
    stray: { count: 900, length: .0045, curl: .0010 }, core: .0032, under: false, shape: close((v, th) => (.0052+.010*v)*mix(.72,1,ease(1.6,.5,th)), .9) },
  // Worn out and natural: soft clumps and an uneven outline.
  afro: { kind: "volume", tufts: { count: 7800, size: .0170, layers: TUFTS, wisps: WISPS }, paint: tufts(17, 1.7, 190), lumps: [{ cell: .034, depth: .0085 }, { cell: .0115, depth: .0042 }],
    stray: { count: 1500, length: .013, curl: .0019 }, core: .0115, under: true, shape: ball([0,.052,-.020], [.150,.142,.142], [1.20,2.52,2.62]) },
  // Picked out and patted round, with fine curls right to a clean edge.
  roundfro: { kind: "volume", tufts: { count: 9000, size: .0175, layers: TUFTS, wisps: WISPS }, paint: tufts(17.5, 1.35, 230), lumps: [{ cell: .0105, depth: .0030 }],
    stray: { count: 1500, length: .010, curl: .0015 }, core: .010, under: true, shape: ball([0,.042,-.024], [.184,.176,.172], [1.12,2.58,2.70]) },
  // Lifted at the roots: airy clumps, deep valleys and light through the ends.
  pickfro: { kind: "volume", tufts: { count: 8600, size: .0215, layers: TUFTS, wisps: WISPS }, paint: tufts(21.5, 2.0, 200), lumps: [{ cell: .046, depth: .017 }, { cell: .015, depth: .006 }],
    stray: { count: 2100, length: .019, curl: .0024 }, core: .016, under: true, shape: ball([0,.048,-.022], [.180,.172,.166], [1.14,2.54,2.64]) },
  // Parted low on one side, with the weight carried across the forehead.
  sidefro: { kind: "volume", tufts: { count: 8200, size: .0180, layers: TUFTS, wisps: WISPS }, paint: tufts(18, 1.8, 195), lumps: [{ cell: .036, depth: .010 }, { cell: .012, depth: .0045 }],
    stray: { count: 1600, length: .014, curl: .0020 }, core: .012, under: true, part: 1,
    shape: spot => {
      const heavy = spot.part === 2 ? -1 : 1, over = ease(-.15,.75,spot.az*heavy)*ease(1.5,.8,abs(spot.az));
      const p = ball([.020*heavy,.056,-.014], [.152,.142,.142], [1.18+.30*over,2.50,2.60])(spot);
      return add(p, scl(direction(spot.az, 1.5), .010*over));
    } },
  // Rows braided away from the face, opening into a full afro.
  cornfro: { kind: "volume", tufts: { count: 8200, size: .0180, layers: TUFTS, wisps: WISPS }, paint: [...tufts(18, 1.45, 220), { pattern: "braid", width: 7.4, height: 11, curl: 1, hairs: 170 }], lumps: [{ cell: .030, depth: .006 }, { cell: .011, depth: .0035 }],
    stray: { count: 1500, length: .012, curl: .0016 }, core: .011, under: true, rows: { fan: .078, layer: 8, repeats: 1/11, until: .016, tail: 0 },
    zone: (p, edge) => min(edge, .022-p[2]-.10*max(0,.10-p[1])), shape: ball([0,.056,-.040], [.168,.160,.150], [.80,2.44,2.60]) },
  // Smoothed back to a tie, then left to burst out.
  puff: { kind: "volume", tufts: { count: 4600, size: .0165, layers: TUFTS, wisps: WISPS }, paint: tufts(16.5, 1.6, 190), lumps: [{ cell: .030, depth: .008 }, { cell: .011, depth: .004 }],
    stray: { count: 1000, length: .013, curl: .0018 }, core: .011, under: false, tied: true, shape: ball([0,0,0], [.086,.080,.080], [2.9,2.9,2.9]) },
  // Stretched straight at the roots, full to the shoulders and soft at the ends.
  blowout: { kind: "volume", tufts: { count: 4300, size: .025, layers: [6,9], wisps: [6,9] }, flow: [{ count: 5000, length: .072, width: .028, layers: [0,6], lift: .012 }],
    paint: [...many(6, { pattern: "lock", width: 24, height: 72, curl: 1.9, hairs: 210 }), ...many(3, { pattern: "wisp", width: 24, height: 24, curl: 2.7, hairs: 150 })],
    lumps: [{ cell: .040, depth: .010 }], stray: { count: 2400, length: .017, curl: .0024 }, core: .014, under: true,
    shape: fall([0,.186,-.022], a => { const k = ease(.50,1.05,a), b = ease(1.7,2.9,a); return [mix(.128*sin(a*.95), .148*Math.cos(b*PI/2)+.02*b*sin(a), k), mix(.112, -.112-.024*b, k), mix(.088*Math.cos(a*.7), .022-.166*sin(b*PI/2), k)]; }, .86) },
  // Two-strand twists taken apart: springy ropes that each keep their own curl.
  twistout: { kind: "volume", tufts: { count: 1500, size: .018, layers: [6,8], wisps: [6,8] }, flow: [{ count: 1050, length: .105, width: .0125, layers: [0,4], lift: .008, rope: true }, { count: 900, length: .062, width: .0098, layers: [4,6], lift: .014, rope: true }],
    paint: [...many(4, { pattern: "ringlet", width: 11.8, height: 34, curl: 3.5, hairs: 190 }), ...many(2, { pattern: "ringlet", width: 9.8, height: 28, curl: 2.8, hairs: 130 }), ...many(2, { pattern: "wisp", width: 16, height: 16, curl: 2.6, hairs: 80 })],
    lumps: [{ cell: .026, depth: .007 }], stray: { count: 1100, length: .018, curl: .0030 }, core: .024, under: true,
    shape: fall([0,.176,-.018], a => { const k = ease(.42,1.0,a), b = ease(1.7,2.9,a); return [mix(.105*sin(a), .130*Math.cos(b*PI/2)+.02*b*sin(a), k), mix(.060, -.092-.018*b, k), mix(.112*Math.cos(a*.8), .026-.160*sin(b*PI/2), k)]; }, .94) },
  // Short ringlets break through the finer coils. The fringe parts just
  // above the brows, then drops past the temples towards the jaw.
  layered: { kind: "volume", tufts: { count: 5900, size: .023, layers: TUFTS, wisps: WISPS },
    flow: [{ count: 1250, length: .060, width: .008, layers: [8,11], lift: .007, rope: true }],
    paint: [...tufts(23, 2.55, 155), ...many(3, { pattern: "ringlet", width: 8, height: 30, curl: 2.7, hairs: 30 })],
    lumps: [{ cell: .041, depth: .015 }, { cell: .013, depth: .006 }],
    stray: { count: 2150, length: .022, curl: .0031 }, core: .015, under: true,
    shape: spot => {
      const a = abs(spot.az), temple = ease(.34,.91,a);
      const fringe = 1.20 + .15*ease(.04,.35,a) + .04*sin(spot.az*9);
      const p = ball([0,.031,-.012], [.163,.146,.134], [mix(fringe,2.31,temple),2.31,2.53])(spot);
      // Give the sides more weight below eye level and soften the lower edge.
      p[0] *= 1 + .10*ease(.065,-.060,p[1]);
      return p;
    } },
  // Curls kept on top, faded below.
  tapered: { kind: "volume", tufts: { count: 3300, size: .0170, layers: TUFTS, wisps: WISPS }, flow: [{ count: 420, length: .034, width: .0085, layers: [8,10], lift: .012, rope: true }],
    paint: [...tufts(17, 2.9, 150), ...many(2, { pattern: "ringlet", width: 9.2, height: 30, curl: 2.5, hairs: 170 })], lumps: [{ cell: .021, depth: .0075 }],
    stray: { count: 700, length: .014, curl: .0030 }, core: .009, under: false, zone: (_, edge, fade) => min(edge, fade), shape: close((v, th) => (.018+.036*v)*mix(.75,1,ease(1.3,.4,th)), .62) },
  // Grown straight up and shaped flat.
  hightop: { kind: "volume", tufts: { count: 6200, size: .0110, layers: TUFTS, wisps: WISPS }, paint: tufts(11, 1.05, 170), lumps: [{ cell: .0075, depth: .0016 }],
    stray: { count: 700, length: .006, curl: .0011 }, core: .0065, under: false, zone: (_, edge, fade) => min(edge, fade),
    shape: ({ root, s, volume }) => {
      const flat = .160+.056*volume-.9*root[0]**2-.35*(root[2]+.01)**2, rise = shoulder(1-s, .15);
      return [root[0]*(1+.03*rise)+Math.sign(root[0])*.004*rise, mix(root[1], flat, rise), root[2]+(root[2] > 0 ? .007 : -.004)*rise];
    } },
  // The two original textured cuts keep their shape and gain real curls.
  curly: { kind: "volume", tufts: { count: 5200, size: .0190, layers: TUFTS, wisps: WISPS }, flow: [{ count: 420, length: .044, width: .0105, layers: [8,10], lift: .008, rope: true }],
    paint: [...tufts(19, 3.1, 150), ...many(2, { pattern: "ringlet", width: 10.5, height: 28, curl: 2.9, hairs: 150 })], lumps: [{ cell: .024, depth: .0075 }],
    stray: { count: 1000, length: .016, curl: .0032 }, core: .010, under: false, shape: close((v, th) => (.014+.036*v)*mix(.78,1,ease(1.6,.5,th))) },
  coils: { kind: "volume", tufts: { count: 4600, size: .0120, layers: TUFTS, wisps: WISPS }, paint: tufts(12, 1.7, 150), lumps: [{ cell: .0085, depth: .0032 }],
    stray: { count: 600, length: .008, curl: .0017 }, core: .006, under: false, zone: (_, edge, fade) => min(edge, fade), shape: close((v, th) => (.009+.024*v)*mix(.70,1,ease(1.3,.4,th))) },
  // Rope styles. Each rope is parted, braided to its end and left to hang.
  cornrows: { kind: "ropes", paint: many(3, { pattern: "braid", width: 7.8, height: 11.7, curl: 1, hairs: 180 }), repeats: 1/11.7, spacing: 0, width: .0080, length: [0,0], root: 0,
    rows: { fan: .085, layer: 0, repeats: 1/11.7, until: -1, tail: .085 } },
  boxbraids: { kind: "ropes", paint: many(3, { pattern: "braid", width: 6.6, height: 9.9, curl: 1, hairs: 170 }), repeats: 1/9.9, spacing: .0108, width: .0068, length: [.24,.31], root: .0035 },
  locs: { kind: "ropes", paint: many(4, { pattern: "loc", width: 7.6, height: 30, curl: 1.4, hairs: 260 }), repeats: 1/30, spacing: .0116, width: .0080, length: [.15,.25], root: .004 },
};

// ---------- growth ----------
export function growCoils(style: CoilStyle, scalp: Scalp, look: CoilLook, random: () => number): CoilHair {
  const out: number[] = [], cards: number[] = [], core: number[] = [], coreIndex: number[] = [], shade: CoilHair["shade"] = [];
  const jitter = () => random()-.5;
  const any = (): V3 => norm([jitter(), jitter(), jitter()]);
  const loosen = look.curl/50;   // 0 tight, 1 as designed, 2 loose
  const curlScale = mix(.5, 1, min(1,loosen))*mix(1, 2.1, max(0,loosen-1));
  const radius = scalpRadius(scalp);
  const point = (az: number, th: number) => add(O, scl(direction(az, th), radius(az, th)));
  /** Drop a point onto the scalp. */
  const onto = (p: V3) => { const d = sub(p, O), l = len(d); return point(Math.atan2(d[0], d[2]), Math.acos(d[1]/l)); };
  const normalAt = (p: V3) => {
    const d = norm(sub(p, O)), a = norm(cross(d, abs(d[1]) < .9 ? [0,1,0] : [1,0,0])), b = cross(d, a), e = .004;
    return norm(cross(sub(onto(add(p, scl(b,e))), onto(sub(p, scl(b,e)))), sub(onto(add(p, scl(a,e))), onto(sub(p, scl(a,e))))).map((v, _, n) => dot(n, d) < 0 ? -v : v));
  };
  let segments = 1;
  const emit = (base: V3, length: number, axis: V3, radius: number, phase: number, turns: number, tone: number, n: V3, depth: number, tip: V3, along: number, root: number, free: number, wide: number, kind: number) =>
    out.push(base[0],base[1],base[2],length, axis[0],axis[1],axis[2],radius, phase,turns,random(),tone, n[0],n[1],n[2],depth, tip[0],tip[1],tip[2],along, root*1000,free,wide,kind);
  const card = (p: V3[], half: number, layer: number, n: V3, side: V3, tone: number, depth: number, root: number, reach: number, free: number, freeTip: number, repeats = 0, seed = random()) =>
    cards.push(p[0][0],p[0][1],p[0][2],half, p[1][0],p[1][1],p[1][2],layer, p[2][0],p[2][1],p[2][2],root*1000, p[3][0],p[3][1],p[3][2],reach*1000,
      n[0],n[1],n[2],tone, side[0],side[1],side[2],seed, depth,free,freeTip,repeats);
  /** One long rope as a chain of curved cards. The last one tapers. */
  const rope = (path: V3[], width: number, layer: number, repeats: number, tone: number, depth: number, free: (mm: number) => number, taper = true, from = 0, widths?: number[]) => {
    const seed = random(), count = max(1, Math.round((path.length-1)/3)), pick = (x: number) => path[max(0, min(path.length-1, x))];
    let run = from, plait = from;
    for (let k = 0; k < count; k++) {
      const i = Math.round(k/count*(path.length-1)), j = Math.round((k+1)/count*(path.length-1)), a = pick(i), b = pick(j), h = (j-i)/6;
      const reach = path.slice(i, j).reduce((l, p, x) => l+len(sub(path[i+x+1], p)), 0);
      const n = norm(sub(pick(floor((i+j)/2)), [0, min(.056, pick(floor((i+j)/2))[1]), -.012]));
      // A row that widens keeps the shape of its plaits, so they grow with it.
      const w0 = widths?.[i] ?? width, w1 = widths?.[j] ?? width, long = reach*2*width/(w0+w1);
      card([a, add(a, scl(sub(pick(i+1), pick(i-1)), h)), sub(b, scl(sub(pick(j+1), pick(j-1)), h)), b], (taper && k === count-1 ? -1 : 1)*w0/2, layer, n, [widths ? w1/2 : 0,0,0], tone, depth, plait, long, free(run), free(run+reach), repeats, seed);
      run += reach; plait += long;
    }
  };

  if (style.kind === "volume") growVolume(style);
  else if (style.kind === "ropes") growRopes(style);
  if (style.kind === "clipped" || (style.kind === "volume" && !style.tied && !style.rows)) growRoots(style);
  return { cards: new Float32Array(cards), paint: style.paint.map(p => p.pattern === "braid" || p.pattern === "loc" ? p : { ...p, curl: p.curl*curlScale, hairs: p.hairs*mix(1.25,.72,min(1,loosen/2)) }), segments,
    coils: new Float32Array(out), core: new Float32Array(core), coreIndex: new Uint32Array(coreIndex), shade };

  // Sample the real skin triangles by area. On long cuts only a thin strip
  // of roots is exposed. On clipped cuts small tufts also break up the surface.
  function growRoots(style: Volume | Clipped) {
    const { pos, normal, indices } = scalp, clipped = style.kind === "clipped";
    const fetch = (a: Float32Array, i: number): V3 => [a[i*3],a[i*3+1],a[i*3+2]];
    for (let t=0; t<indices.length; t+=3) {
      const a = indices[t], b = indices[t+1], c = indices[t+2];
      const v = fetch(pos,a), u = fetch(pos,b), w = fetch(pos,c);
      const d0 = scalp.edge(v), d1 = scalp.edge(u), d2 = scalp.edge(w);
      if (max(d0,d1,d2)<-.006 || (!clipped && min(d0,d1,d2)>.024)) continue;
      const area = len(cross(sub(u,v),sub(w,v)))*.5;
      const count = floor(area*(clipped ? (style.wave ? 94000 : 305000) : 420000)+random());
      const n0 = fetch(normal,a), n1 = fetch(normal,b), n2 = fetch(normal,c);
      for (let k=0; k<count; k++) {
        const g = sqrt(random()), h = random(), p = lerp(v,lerp(u,w,h),g);
        if (p[1]<-.065 || (abs(p[0])>.076*scalp.width && p[1]<scalp.eyeY+.009 && p[2]>-.049 && p[2]<.026)) continue;
        if (look.part && p[2]>-.012 && p[1]>scalp.eyeY+.02 && abs(p[0]-partAt(look.part,p[2]))<.002) continue;
        const side = 1-ease(.012,.046,p[2]), span = mix(.006-.0048*look.line,.016,side);
        const d = scalp.edge(p)+(noise(p,230,8)-.5)*.003*(1-look.line*(1-side));
        if (!clipped && d>.023) continue;
        const fade = clipped || style.zone ? ease(-.013,.021,scalp.fade(p)) : 1;
        const cover = ease(-.33*span,.92*span,d)*fade;
        if (random()>=cover || (scalp.tuck?.(p) ?? 0)>.8) continue;
        const n = norm(lerp(n0,lerp(n1,n2,h),g));
        if (clipped && d>span*.9 && fade>.72 && random()<.78-.32*style.wave) {
          const size = .004*(.7+.6*random())*cover;
          const lift = style.length*(.5+look.volume/100)*fade;
          const q = add(p,scl(n,lift*(.58+.44*random())));
          const face = norm(add(n,scl(any(),.94))), up = norm(cross(face,any()));
          card([-.5,-1/6,1/6,.5].map(t=>add(q,scl(up,t*size))),size*.5,floor(random()*6),n,cross(up,face),.45+random()*.41,.28,.001,.001,0,0);
        } else {
          const length = clipped ? style.length*(.5+look.volume/100) : mix(.0016,.0064,ease(0,span,d));
          const l = length*(.58+.84*random())*mix(.25,1,cover);
          const axis = norm(add(n,add([p[0]*3,.45-side,-.24],scl(any(),.66))));
          const r = min(l*.26,(clipped ? .00049 : .00093)*(.53+random()*.7));
          emit(p,l,axis,r*(random()>.5 ? 1 : -1),random(),(.55+random()*1.13)*min(1.45,l/.0027),.25+.46*random(),n,.28,p,1,.001,0,.7+.35*random(),0);
        }
      }
    }
  }

  /**
   * Braid flat to the scalp in rows that fan over the head from the forehead to
   * the nape, like slices through a line inside the skull. Partings stay even,
   * so each row starts fine, fills out over the crown and narrows at the neck.
   */
  function growRows({ fan, layer, repeats, until, tail }: Rows) {
    segments = max(segments, 6);
    const front: V3 = [0,-.030,.095], back: V3 = [0,-.112,-.085], ahead = norm(sub(front, back)), middle = lerp(front, back, .5), up = norm(cross(ahead, [1,0,0])), width = .0114;
    const outside = (p: V3) => { const d = sub(p, O), l = len(d); return l-radius(Math.atan2(d[0], d[2]), Math.acos(d[1]/l)); };
    for (let row = -Math.floor(1.42/fan); row*fan <= 1.42; row++) {
      const at = (turn: number, a: number): V3 => {
        const d = add(scl(add(scl(up, Math.cos(turn)), [sin(turn),0,0]), Math.cos(a)), scl(ahead, sin(a)));
        let near = 0, far = .26;
        for (let k = 0; k < 15; k++) { const mid = (near+far)/2; if (outside(add(middle, scl(d, mid))) < 0) near = mid; else far = mid; }
        return add(middle, scl(d, near));
      };
      const turn = row*fan+.10*fan*jitter(), pieces: { p: V3; gap: number }[][] = [[]];
      for (let a = 1.42; a > -1.42; a -= .004) {
        const p = at(turn, a), piece = pieces[pieces.length-1];
        // The ears split the lowest rows in two.
        if (scalp.edge(p) < .0015 || p[2] < until) { if (piece.length) pieces.push([]); }
        else if (!piece.length || len(sub(p, piece[piece.length-1].p)) > .0046) {
          const along = norm(sub(at(turn, a-.01), p)), next = sub(at(turn+fan*(turn > 0 ? -1 : 1), a), p);
          piece.push({ p, gap: len(sub(next, scl(along, dot(next, along)))) });
        }
      }
      for (const piece of pieces) {
        // A few isolated plaits between the ear and the temple can't
        // connect to the back of the row. Leave the fine roots there.
        if (piece.length < 9) continue;
        const path = piece.map(x => x.p);
        const end = path[path.length-1], loose = tail && end[2] < -.045 && end[1] < .02;
        // Fresh hair is fed in over the first few plaits.
        const widths = path.map((_, k) => {
          const feed = loose ? k : min(k, path.length-1-k);
          return max(.0050, min(.0172, piece[k].gap*1.13))*mix(.13, 1, ease(-1, 4, feed));
        });
        const laid = path.map((p, k) => add(p, scl(normalAt(p), widths[k]*.20*ease(-1, 3, k))));
        if (loose) {
          // Past the nape the braid hangs free.
          let q = laid[laid.length-1], v = scl(norm(sub(q, laid[laid.length-3])), .006), w = widths[widths.length-1];
          for (let l = 0, down = tail*(.85+.3*random()); l < down; l += .006) { v = scl(norm(add(v, [0,-.0022,-.0004])), .006); q = add(q, v); w = mix(w, .0062, .2); laid.push(clear(q, .004)); widths.push(w); }
          // Ease the bend where the braid leaves the head.
          for (let pass = 0; pass < 6; pass++) for (let k = path.length-4; k < laid.length-1; k++) laid[k] = lerp(laid[k], lerp(laid[k-1], laid[k+1], .5), .6);
        }
        const hang = path.length*.0048;
        rope(laid, width, layer+(layer ? 0 : floor(random()*3)), repeats, 1.05, 0, mm => loose ? .5*ease(hang, hang+tail, mm) : 0, true, 0, widths);
        const some = laid.map((_, k) => k).filter(k => k%3 === 0);
        shade.push({ path: some.map(k => laid[k]), width: some.map(k => widths[k]*.8) });
      }
    }
  }
  /** Keep hanging hair outside the head, neck and shoulders. */
  function clear(p: V3, lift: number): V3 {
    let q = p;
    if (q[1] > -.055) {
      const d = sub(q, O), l = len(d), r = radius(Math.atan2(d[0], d[2]), Math.acos(max(-1, min(1, d[1]/l))))+lift;
      // The cheeks and jaw sit inside the scalp's own radius, so hair can cross them.
      if (l < r) q = add(O, scl(d, r/l));
    }
    if (q[1] < -.045 && q[1] > -.135) {
      const z = q[2]+.022, l = hypot(q[0], z), r = .064+lift;
      if (l < r) q = [q[0]*r/l, q[1], -.022+z*r/l];
    }
    // The shoulders slope away from the neck. Hair rests on them, front or back.
    const over = -.128-.30*max(0, abs(q[0])-.055), z0 = -.030, depth = .072*sqrt(max(0, 1-(q[0]/.20)**2))+.030*ease(-.13,-.22,q[1]);
    if (q[1] < over+.012 && abs(q[2]-z0) < depth+lift) q = [q[0], q[1], z0+(q[2] > z0+.012 ? 1 : -1)*(depth+lift)];
    return q;
  }
  function growRopes(style: Ropes) {
    segments = 7;
    if (style.rows) growRows(style.rows);
    if (!style.spacing) return;
    // Offset rows of neat partings, from the crown to the hairline.
    const spots: { p: V3; n: V3 }[] = [];
    for (let row = 0, th = .06; th < 2.6; row++, th += style.spacing/.088) {
      const around = max(1, Math.round(TAU*sin(min(PI/2, th))*.088/style.spacing));
      for (let k = 0; k < around; k++) {
        const az = ((k+.5*(row%2))/around*2-1)*PI, p = point(az, th);
        if (scalp.edge(p) < .003) continue;
        spots.push({ p, n: normalAt(p) });
      }
    }
    const full = mix(.55, 1.45, look.volume/100), part = look.part || 3;
    for (const { p, n } of spots) {
      const length = mix(style.length[0], style.length[1], random())*mix(.82,1.12,look.volume/100), step = .010, count = max(4, Math.round(length/step));
      const split = p[0]-partAt(part, p[2]), side = split < 0 ? -1 : 1, front = ease(-.01,.05,p[2])*ease(.055,.085,p[1]);
      // Lift off the scalp, fall away from the parting, then hang.
      const flatten = [side*(.55+.85*front)*ease(.045,.10,p[1])*mix(.12,1,ease(-.075,-.02,p[2])), -.10, -.12-.30*front], away = sub(flatten, scl(n, dot(flatten, n)));
      let v = norm(add(add(scl(n, .26*full), away), scl(any(), .10)));
      const path: V3[] = [p]; let q = p;
      const sway = random()*TAU, wave = .0011+.0014*random();
      for (let k = 1; k <= count; k++) {
        v = norm(add(v, [0, -.30-.25*ease(.10,.14,q[1]), 0]));
        const lift = style.width*(.55+1.1*random()*ease(0,3,k))*full+.0015*k/count;
        let next = add(q, scl(v, step));
        // Clear of the eyes: front ropes swing out beside the face.
        const face = ease(.03,.075,next[2])*ease(.105,.060,next[1])*ease(-.16,-.10,next[1]);
        if (face > 0) next[0] = side*max(abs(next[0]), mix(abs(next[0]), .080+.012*random(), face));
        next = clear(next, lift);
        next = [next[0]+wave*sin(k*.9+sway)*.5, next[1], next[2]+wave*Math.cos(k*.8+sway)*.5];
        v = norm(sub(next, q)); q = add(q, scl(v, step)); path.push(q);
      }
      for (let pass = 0; pass < 2; pass++) for (let k = 1; k < path.length-1; k++) path[k] = lerp(path[k], lerp(path[k-1], path[k+1], .5), .4);
      const top = ease(.03,.10,p[1]);
      rope(path, style.width*(.88+.24*random()), floor(random()*style.paint.length), style.repeats, mix(.62,1.12,random())*mix(.75,1,top), .25*(1-top), mm => ease(.02, .30, mm));
      shade.push({ path: path.filter((_, i) => i%2 === 0), width: path.filter((_, i) => i%2 === 0).map(() => style.width*1.1) });
    }
  }

  function growVolume(style: Volume) {
    const cols = 128, rows = 33, tucked = style.under ? 9 : 0;
    const part = look.part || style.part || 0;
    // Leave space for the short roots around the ear and down the neck.
    const zone = (p: V3) => {
      const trim = mix(.012, style.under ? .006 : .002, ease(.012,.046,p[2]));
      const e = scalp.edge(p)-trim;
      return style.zone ? style.zone(p, e, scalp.fade(p)) : e;
    };
    // Follow the hairline around the head as an angle from the crown.
    let rim = Array.from({ length: cols }, (_, c) => {
      if (style.tied) return 2.9;
      const az = (c/cols*2-1)*PI;
      let th = .2;
      while (th < 2.62 && zone(point(az, th)) > 0) th += .004;
      return th;
    });
    for (let pass = 0; pass < (style.under ? 6 : 1); pass++) rim = rim.map((v, c) => .5*v+.25*(rim[(c+1)%cols]+rim[(c+cols-1)%cols]));
    const total = rows+1+tucked, roots: V3[][] = [], tops: V3[][] = [];
    for (let j = 0; j < total; j++) {
      const rootRow: V3[] = [], topRow: V3[] = [];
      for (let c = 0; c < cols; c++) {
        // Short cuts turn sharply at their edge, so more rows go there.
        const az = (c/cols*2-1)*PI, s = style.under || style.tied ? min(1, j/rows) : 1-(1-j/rows)**1.7, theta = rim[c]*s;
        const root = style.tied ? add(scalp.tie, scl(direction(az, theta), .012)) : point(az, theta), arm = style.tied ? 1 : len(sub(root,O));
        const outer = (s: number): V3 => style.shape({ az, s, root: style.tied ? root : point(az, rim[c]*s), rim: rim[c], theta: rim[c]*s, volume: look.volume/100, part, edge: rim[c]*(1-s)*arm });
        let p = outer(s);
        if (!style.tied && !style.under) {
          const taper = style === COIL_STYLES.curly ? .017 : .013;
          p = lerp(root, p, ease(0,taper,rim[c]*(1-s)*arm));
        }
        if (style.tied) p = add(p, add(scalp.tie, [0,.012+.036*look.volume/100,-.016]));
        if (j > rows) {
          // Round the underside back to the hairline, as a ball would.
          const k = (j-rows)/tucked, q = 1-k, gap = len(sub(p,root)), turn = norm(sub(p, outer(.955)));
          const a = add(p, scl(turn, style.flow ? min(.006, gap*.1) : min(.03, gap*.42))), b = add(root, scl(norm(add(sub(p,root),scl(turn,gap*.5))), gap*.40));
          p = [0,1,2].map(i => q*q*q*p[i]+3*q*q*k*a[i]+3*q*k*k*b[i]+k*k*k*root[i]);
        }
        // A narrow outline can still meet a wide skull, so keep room for curls.
        if (style.flow && style.under && j && j <= rows) {
          const d = sub(p, O), l = len(d), least = radius(Math.atan2(d[0], d[2]), Math.acos(max(-1, min(1, d[1]/l))))+.017*ease(0,.25,s);
          if (p[1] > -.05 && l < least) p = add(O, scl(d, mix(1, least/l, ease(.045,.0,p[2]))));
        }
        if (part && s < 1 && !style.tied) {
          // Combing leaves a valley down to the scalp, from the forehead to the crown.
          const d = abs(root[0]-partAt(part, root[2])), depth = ease(-.045,.012,root[2])*ease(.060,.085,root[1]);
          p = lerp(p, root, (look.part ? .90 : .68)*depth*Math.exp(-((d/.0075)**2)));
        }
        const flat = scalp.tuck?.(p) ?? 0;
        if (flat) p = lerp(p, add(root, scl(norm(sub(root,O)), .003)), flat);
        rootRow.push(root); topRow.push(p);
      }
      roots.push(rootRow); tops.push(topRow);
    }
    const at = (g: V3[][], j: number, c: number) => g[min(total-1,max(0,j))][((c%cols)+cols)%cols];
    const normals = tops.map((row, j) => row.map((p, c) => {
      const down = sub(at(tops,j+1,c), at(tops,j-1,c)), across = sub(at(tops,j,c+1), at(tops,j,c-1));
      let n = cross(down, across);
      if (len(n) < 1e-9) n = sub(p, O);
      n = norm(n);
      // Columns can bunch up by the crown, where a flipped normal would throw the core outside.
      if (j <= rows && dot(n, sub(p, [0, min(p[1], .056), -.012])) < 0) n = scl(n, -1);
      return j <= 1 ? norm([0,1,0]) : n;
    }));
    // Clumps rise and leave valleys between them. Large ones also shape the core.
    const relief = (p: V3, big: boolean) => {
      let sink = 0, tone = 1;
      style.lumps.forEach(({ cell, depth }, i) => {
        if (big && cell < .02) return;
        const t = tuft(p, cell, 7+9*i), away = min(1, t.d/(cell*.72)), k = away*away;
        sink += depth*(k-.25+.5*(t.pick(2)-.5)); tone *= mix(1.10,.52,k)*mix(.82,1.18,t.pick(1));
      });
      return { sink, tone };
    };
    const fringe = style.flow && tops[rows][cols/2][1] < roots[rows][cols/2][1];
    // The core hides the scalp and the far side. It stops short of the
    // hairline, where only curls cover the skin.
    for (let j = 0; j < total; j++) for (let c = 0; c < cols; c++) {
      const p = tops[j][c], root = roots[j][c], n = normals[j][c], gap = len(sub(p, root));
      const ends = style.under ? ease(rows*(style.flow ? .45 : .80),rows,j) : 0;
      // Hair over the forehead is thin. An underside pushed in as far as the rest would come out the front.
      const inset = min(fringe && j > rows ? .003 : gap+.0012, style.core*(1+.7*ends)+max(0, relief(p, true).sink)+.0015);
      let q = sub(p, scl(n, inset));
      // Only hair hangs past the core at the ends, so no dark edge shows below it.
      if (ends) q = lerp(q, root, (style.flow ? .46 : .16)*ends);
      if (j === total-1 && !style.tied) q = add(lerp(q, at(tops,j-1,c), .75), scl(n, -.004));
      core.push(q[0],q[1],q[2], n[0],n[1],n[2], .8, gap*1000, min(1,gap/.075), 0, q[0],q[1],q[2], hash(j,c,3), 0,0,0,0);
      const d = (c+1)%cols;
      // Only curls and individual hairs should reach the skin, never the opaque core.
      if (j < total-(style.tied ? 1 : style.under ? 3 : 6)) coreIndex.push(j*cols+c, (j+1)*cols+c, (j+1)*cols+d, j*cols+c, (j+1)*cols+d, j*cols+d);
      if (c%3 === 0 && j%3 === 0 && gap > .002) shade.push({ path: [root, lerp(root,p,.5), p], width: [.012,.014,.014] });
    }
    // Spread a fixed number of cards over whatever surface the sliders make.
    const cells: { j: number; c: number; area: number }[] = [];
    let area = 0;
    for (let j = 0; j < total-1; j++) for (let c = 0; c < cols; c++) {
      const a = len(cross(sub(at(tops,j+1,c+1),at(tops,j,c)), sub(at(tops,j+1,c),at(tops,j,c+1))))/2;
      const w = a*(j >= rows+2 ? .75 : 1);
      if (w < 1e-10) continue;
      area += w; cells.push({ j, c, area: w });
    }
    const mixAt = (g: V3[][], j: number, c: number, u: number, v: number) => lerp(lerp(at(g,j,c),at(g,j,c+1),u), lerp(at(g,j+1,c),at(g,j+1,c+1),u), v);
    const scatter = (count: number, place: (p: V3, root: V3, n: V3, gap: number, j: number, c: number) => void) => {
      let owed = 0;
      for (const { j, c, area: a } of cells) for (owed += a/area*count; owed > 0; owed--) {
        const u = random(), v = random(), p = mixAt(tops,j,c,u,v), root = mixAt(roots,j,c,u,v);
        place(p, root, norm(mixAt(normals,j,c,u,v)), len(sub(p, root)), j+v, c+u);
      }
    };
    // Distance from the crown along every column.
    const arcs = [new Float32Array(cols)];
    for (let j = 1; j <= rows; j++) arcs.push(arcs[j-1].map((v, c) => v+len(sub(tops[j][c], tops[j-1][c]))));
    const { count, size, layers, wisps } = style.tufts;
    // A bigger head of hair gets more cards, then larger ones.
    const crowd = area/(count*size*size*.115), extra = min(1.3, max(.8, crowd)), grow = min(1.4, max(.9, sqrt(crowd/extra)));
    const from = ([a, b]: [number, number]) => a+floor(random()*(b-a));
    scatter(count*(style.flow ? 1 : extra), (p, root, n, gap, j) => {
      const { sink: hollow, tone } = relief(p, false), fit = scalp.tuck?.(p) ?? 0;
      // Hanging ends taper, so a full tuft there would float off as a ball.
      const hem = !!style.flow && !!style.under && j > rows-1.5, sink = hem ? max(.002, hollow) : hollow;
      const short = min(1, gap/(size*.6)), depth = random()**1.5, wisp = !!wisps && !hem && depth < .10 && random() < .55;
      const h = size*(style.flow ? 1 : grow)*(hem ? .55 : 1)*(.72+.5*random())*mix(.5,1,short)*(1-.5*fit);
      const q = add(p, scl(n, -(sink+depth*style.core)*min(1,gap/.012)-h*.20+(wisp ? h*.22 : 0))), free = min(1, gap/.075);
      // Tufts face every way, so the mass keeps its body from the side.
      const face = norm(add(scl(n, .55), any())), up = norm(cross(face, any())), side = cross(up, face);
      card([-.5,-1/6,1/6,.5].map(t => add(q, scl(up, t*h))), h/2, from(wisp ? wisps! : layers), n, side, tone*(.85+.3*random()), min(1,depth), max(.001,gap-depth*style.core), .001, free, free);
    });
    // Hair with a direction runs down the outline and lifts off at its end.
    for (const { count, length, width, layers, lift, rope: round } of style.flow ?? []) {
      segments = max(segments, round ? 6 : 5);
      scatter(count, (p, root, n, gap, j, c) => {
        if (j > rows+.5) return;
        const { sink, tone } = relief(p, false), depth = random()**1.3, fit = scalp.tuck?.(p) ?? 0, col = round_(c), whole = arcs[rows][col%cols];
        const reach = length*(.65+.55*random())*(1-.4*fit), lean = jitter()*3.2, steps = 6, path: V3[] = [], bow = jitter()*(round ? .022 : .012), off = -(sink+depth*style.core)*min(1,gap/.012);
        // Start high enough to finish near the ends, which stay a little uneven.
        const start = max(0, min(mix(arcs[min(rows,floor(j))][col%cols], arcs[min(rows,floor(j)+1)][col%cols], j%1), whole+length*.16*random()-reach));
        for (let k = 0; k <= steps; k++) {
          const t = k/steps, x = c+lean*t, i = floor(x), mm = start+reach*t;
          let y = 0; while (y < rows-1 && arcs[y+1][((i%cols)+cols)%cols] < mm) y++;
          const lo = arcs[y][((i%cols)+cols)%cols], hi = arcs[y+1][((i%cols)+cols)%cols], v = min(1, (mm-lo)/max(1e-5, hi-lo));
          let q = mixAt(tops, y, i, x-i, v);
          if (mm > hi && y === rows-1) q = add(q, scl(norm(add(sub(at(tops,rows,i), at(tops,rows-2,i)), [0,-.004,0])), mm-hi));
          const m = norm(mixAt(normals, y, i, x-i, v));
          path.push(add(q, scl(m, off+lift*(.4+random()*.2)*t*t*(1-depth*.7)+bow*sin(t*PI))));
        }
        const a = path[0], b = path[steps], u = scl(sub(path[2], a), 1), w = scl(sub(b, path[steps-2]), 1), free = min(1, gap/.075);
        const side = round ? [0,0,0] : scl(norm(add(cross(norm(sub(b,a)), n), scl(n, jitter()*1.1))), 2);
        const span = len(sub(b,a));
        card([a, add(a, u), sub(b, w), b], (round ? -1 : 1)*width*(.8+.45*random())/2, from(layers), n, side, tone*(.90+.20*random()), min(1,depth*.8), gap*.6, span, free*.6, min(1, free+.25), round ? (.8+.45*random())/style.paint[layers[0]].height : 0);
      });
    }
    scatter(style.stray.count, (p, root, n, gap) => {
      const { sink } = relief(p, false), fit = scalp.tuck?.(p) ?? 0, short = min(1, gap/.012);
      if (fit > .4) return;
      const length = style.stray.length*(.6+.9*random())*mix(.35,1,short), axis = norm(add(n, scl(any(), .9))), r = style.stray.curl*curlScale*(.6+.9*random())*mix(.5,1,short);
      emit(sub(p, scl(n, sink*short+length*.25)), length, axis, r*(random() < .5 ? -1 : 1), random(), .8+1.8*random(), .9, n, 0, p, 1, gap, min(1,gap/.075), .8, 1);
    });
    // The narrowest part of the taper gets very few samples by area.
    // Scatter small clumps by distance along the edge to fill those gaps.
    const edgeCount = style.tied ? 0 : style.under ? 4200 : 2200;
    for (let k=0; k<edgeCount; k++) {
      const c = random()*cols, i = floor(c);
      const j = total-1-random()*(style.under ? 4.3 : 7.5), b = floor(j);
      const p = mixAt(tops,b,i,c-i,j-b), root = mixAt(roots,b,i,c-i,j-b);
      const dn = norm(mixAt(normals,b,i,c-i,j-b)), n = norm(sub(root,O));
      const gap = len(sub(p,root)), fit = scalp.tuck?.(p) ?? 0;
      const span = style.under ? .014 : min(.009,size*.68);
      const width = span*(.55+.7*random())*mix(.54,1,ease(0,.01,gap))*(1-.5*fit);
      const centre = add(p,scl(n,-.00045+random()*.0008));
      const face = norm(add(scl(n,.75),any())), up = norm(cross(face,any())), lr = cross(up,face);
      const layer = from(wisps && random()<.19 ? wisps : layers);
      card([-.5,-1/6,1/6,.5].map(t => add(centre,scl(up,t*width))),width*.51,layer,norm(add(n,scl(dn,.26))),lr,.35+random()*.37,.32,.001,.001,0,0);
    }
    if (style.rows) growRows(style.rows);
  }
}
const TAU = 2*PI, round_ = Math.round;
