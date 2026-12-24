// 1.25.0 Person geometry, all generated in code (no downloaded head, nothing to license).
// The head is a signed distance field "recipe" (cranium, face, jaw, chin, cheeks, brow ridge, nose, muzzle, eye sockets) that the
// sliders feed. A star-shaped ray mesher turns it into a dense mesh with exact SDF-gradient normals, more vertices on the face than
// on the back of the skull. Hair, hats and glasses are their own meshes in the same head space. Fine detail (skin, iris, brows, lips,
// freckles, wrinkles) is not geometry: the shader draws it analytically, so it stays sharp at any zoom.
import type { PersonParams } from "./person-params";

export interface PMesh { pos: Float32Array; nor: Float32Array; aux: Float32Array; tan: Float32Array; idx: Uint32Array }
type V3 = [number, number, number];
const sat = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);
const sstep = (a: number, b: number, x: number): number => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const sgn = (v: number): number => (v - 50) / 50;   // slider 0..100 to -1..1

// ---------- derived shape ----------
export interface Shape {
  W: number; L: number; R: number; ex: number; ey: number; ez: number; hs: number;
  mouthY: number; mouthW: number; mouthZ: number; lips: number; noseY: number; noseZ: number; noseW: number; noseS: number;
  browY: number; browT: number; child: number; old: number; ear: number; earPos: V3; sideX: number;
  jawW: number; chin: number; cheek: number; st: number; shoulders: number; eyeYaw: number;
}
export function shapeOf(p: PersonParams): Shape {
  const age = p.age / 100, child = sstep(0.3, 0, age), old = sstep(0.55, 1, age), st = p.stylize / 100;
  const W = 1 + 0.12 * sgn(p.width) + 0.03 * child, L = 1 + 0.1 * sgn(p.length) - 0.05 * child + 0.02 * old;
  const R = 0.107 * (1 + 0.2 * sgn(p.eyeSize)) * (0.88 + 0.3 * st) * (1 + 0.12 * child);
  const ex = Math.max(R + 0.055, 0.19 * W * (1 + 0.15 * sgn(p.eyeSpacing)) + 0.25 * (R - 0.107));
  const noseS = (1 + 0.3 * sgn(p.noseSize)) * (1.05 - 0.25 * st) * (1 - 0.25 * child + 0.15 * old);
  return {
    W, L, R, ex, ey: -0.03, ez: 0, hs: (1 + 0.1 * sgn(p.head)) * (1 + 0.04 * st),
    mouthY: -0.335 * L, mouthW: 0.105 * (1 + 0.22 * sgn(p.mouthWidth)) * W, mouthZ: 0.44, lips: (1 + 0.45 * sgn(p.lips)) * (1 - 0.35 * old),
    noseY: -0.175 * L, noseZ: 0.5, noseW: 1 + 0.3 * sgn(p.noseWidth), noseS,
    browY: 0, browT: 1 + 0.5 * sgn(p.browThick), child, old, ear: (1 + 0.28 * sgn(p.ears)) * (1 + 0.12 * old),
    earPos: [0.45, -0.07, -0.06], sideX: 0.45,
    jawW: (1 + 0.16 * sgn(p.jaw)) * (1 - 0.1 * st) * (1 - 0.08 * child), chin: sgn(p.chin), cheek: sgn(p.cheeks) + 0.5 * child, st,
    shoulders: (1 + 0.12 * sgn(p.shoulders)) * (1 - 0.12 * child), eyeYaw: 0,
  };
}

// ---------- SDF ----------
function ell(x: number, y: number, z: number, a: number, b: number, c: number): number {
  const k0 = Math.sqrt((x * x) / (a * a) + (y * y) / (b * b) + (z * z) / (c * c));
  const k1 = Math.sqrt((x * x) / (a * a * a * a) + (y * y) / (b * b * b * b) + (z * z) / (c * c * c * c));
  return k1 < 1e-9 ? -Math.min(a, b, c) : (k0 * (k0 - 1)) / k1;
}
function cap(x: number, y: number, z: number, ax: number, ay: number, az: number, bx: number, by: number, bz: number, r: number): number {
  const px = x - ax, py = y - ay, pz = z - az, bax = bx - ax, bay = by - ay, baz = bz - az;
  const h = sat((px * bax + py * bay + pz * baz) / (bax * bax + bay * bay + baz * baz));
  const dx = px - bax * h, dy = py - bay * h, dz = pz - baz * h;
  return Math.sqrt(dx * dx + dy * dy + dz * dz) - r;
}
function smin(a: number, b: number, k: number): number { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; }
function smax(a: number, b: number, k: number): number { return -smin(-a, -b, k); }

export type SDF = (x: number, y: number, z: number) => number;
/** The head recipe. sockets=false gives the face before the eye sockets are cut (used to seat the eyes). */
export function headSdf(s: Shape, sockets = true): SDF {
  const { W, L, jawW, chin, cheek, noseW, noseS, R, ex, ey, ez, mouthY, child } = s;
  const crA = 0.45 * W, crB = 0.5 * L * (1 + 0.04 * child), crC = 0.5;
  const fA = 0.35 * W * jawW, fB = 0.35 * L, fC = 0.39, fY = -0.18 * L;
  const chY = -0.43 * L - 0.03 * chin, chR = 0.115 * (1 + 0.15 * chin);
  const ckR = 0.135 * (1 + 0.3 * cheek), ckX = 0.195 * W, ckY = -0.2 * L;
  const nY0 = ey + 0.05, nY1 = s.noseY + 0.03, tipY = s.noseY, tipZ = 0.475 + 0.035 * noseS, tipR = 0.05 * noseS * Math.sqrt(noseW);
  const alX = 0.05 * noseW * Math.sqrt(noseS), alY = s.noseY - 0.018, alR = 0.035 * noseS;
  return (x, y, z) => {
    const ax = Math.abs(x);
    let d = ell(x, y - 0.07, z + 0.04, crA, crB, crC);
    d = smin(d, ell(x, y - fY, z - 0.05, fA, fB, fC), 0.2);
    d = smin(d, Math.sqrt(x * x + (y - chY) * (y - chY) + (z - 0.18) * (z - 0.18)) - chR, 0.13);
    // soft lower jaw: rounds the V into a U
    d = smin(d, ell(x, y + 0.33 * L, z - 0.02, 0.29 * W * jawW, 0.17, 0.3), 0.15);
    d = smin(d, Math.sqrt((ax - ckX) * (ax - ckX) + (y - ckY) * (y - ckY) + (z - 0.21) * (z - 0.21)) - ckR, 0.14);
    d = smin(d, cap(ax, y, z, 0.0, ey + 0.16, 0.35, 0.2 * W, ey + 0.15, 0.31, 0.05), 0.1);
    // eye plate: keeps the face broad and flat across the eyes so the eyeballs sit in it, not on a curve
    d = smin(d, ell(x, y - ey + 0.005, z - 0.26, 0.37 * W, 0.15, 0.2), 0.08);
    d = smin(d, ell(x, y - mouthY - 0.02, z - 0.33, 0.15 * W, 0.11, 0.12), 0.12);
    let n = cap(x, y, z, 0, nY0, 0.42, 0, nY1, 0.47 + 0.02 * noseS, 0.026 * noseW);
    n = smin(n, Math.sqrt(x * x + (y - tipY) * (y - tipY) + (z - tipZ) * (z - tipZ)) - tipR, 0.05);
    n = smin(n, Math.sqrt((ax - alX) * (ax - alX) + (y - alY) * (y - alY) + (z - 0.43) * (z - 0.43)) - alR, 0.04);
    d = smin(d, n, 0.045);
    if (sockets) {
      const sx = ax - ex, sy = y - ey, sz = z - ez;
      // no hole (a star mesher can't follow one): the skin flows onto a sphere a hair smaller than the eyeball, so the eyeball
      // surfaces out of the face along a smooth fillet, and its lid shading is the skin that wraps it
      const de = Math.sqrt(sx * sx + sy * sy + sz * sz) - R;
      d = smin(d, de + 0.035 * R, 0.03);
    }
    return d;
  };
}
/** Seat the eyes: find the face surface at the eye position and sink the eyeball half a radius into it. */
export function seatEyes(s: Shape): void {
  const f = headSdf(s, false);
  const surf = (x: number): number => { let z = 0.9; for (let i = 0; i < 120 && z > 0; i++) { const d = f(x, s.ey, z); if (d < 1e-4) break; z -= Math.max(d * 0.9, 1e-4); } return z; };
  // the face curves away at the outer corner: turn the eye's lid frame to the face normal and sink it along that normal,
  // so the lids sit evenly in the face instead of the ball poking out at the side and vanishing under the nose bridge
  const dlt = 0.6 * s.R, zi = surf(s.ex - dlt), zo = surf(s.ex + dlt), z = surf(s.ex);
  const yaw = Math.min(0.5, Math.max(0, Math.atan2(zi - zo, 2 * dlt)));
  s.eyeYaw = yaw;
  const sink = 0.62 * s.R;
  s.ex = s.ex - sink * Math.sin(yaw); s.ez = z - sink * Math.cos(yaw);
  const h = headSdf(s);
  s.sideX = marchX(h, 0.0, -0.02); s.earPos = [marchX(h, -0.07, -0.07) - 0.012, -0.07 * s.L, -0.07];
  let mz = 0.9; for (let i = 0; i < 80; i++) { const d = h(0, s.mouthY, mz); if (d < 1e-4) break; mz -= Math.max(d * 0.9, 1e-4); }
  s.mouthZ = mz;
  s.browY = s.ey + s.R * 1.32;
}
function marchX(f: SDF, y: number, z: number): number { let x = 0.9; for (let i = 0; i < 80; i++) { const d = f(x, y, z); if (d < 1e-4) break; x -= Math.max(d * 0.9, 1e-4); } return x; }

// ---------- star mesher ----------
/** Inverse CDF of a density: n+1 values from 0 to 1, closer together where density is high. */
function warp(n: number, dens: (t: number) => number): number[] {
  const M = 2048, cdf = new Float64Array(M + 1);
  for (let i = 1; i <= M; i++) cdf[i] = cdf[i - 1] + dens((i - 0.5) / M);
  const tot = cdf[M], out: number[] = []; let j = 0;
  for (let k = 0; k <= n; k++) { const target = (k / n) * tot; while (j < M && cdf[j + 1] < target) j++; const seg = cdf[j + 1] - cdf[j]; out.push((j + (seg > 0 ? (target - cdf[j]) / seg : 0)) / M); }
  out[0] = 0; out[n] = 1; return out;
}
export const C0: V3 = [0, 0.02, -0.03];
const dirOf = (el: number, az: number): V3 => [Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)];
/** Distance from c along d to the outermost surface of f. g is a starting guess. */
function rayR(f: SDF, c: V3, d: V3, g: number): number {
  let r = g + 0.06;
  if (f(c[0] + d[0] * r, c[1] + d[1] * r, c[2] + d[2] * r) < 0) r = 1.6;
  for (let i = 0; i < 90; i++) { const v = f(c[0] + d[0] * r, c[1] + d[1] * r, c[2] + d[2] * r); if (v < 2e-5) break; r -= Math.max(v * 0.92, 2e-5); if (r < 0.01) break; }
  return r;
}
function grad(f: SDF, x: number, y: number, z: number, e = 0.0012): V3 {
  const nx = f(x + e, y, z) - f(x - e, y, z), ny = f(x, y + e, z) - f(x, y - e, z), nz = f(x, y, z + e) - f(x, y, z - e);
  const l = Math.hypot(nx, ny, nz) || 1; return [nx / l, ny / l, nz / l];
}
interface Grid { nr: number; ns: number; pos: Float32Array; nor: Float32Array; aux: Float32Array; tan: Float32Array }
function gridIdx(nr: number, ns: number, flip = false): Uint32Array {
  const idx = new Uint32Array(nr * ns * 6), row = ns + 1; let k = 0;
  for (let r = 0; r < nr; r++) for (let s = 0; s < ns; s++) {
    const a = r * row + s, b = a + row, c = b + 1, d = a + 1;
    if (flip) { idx[k++] = a; idx[k++] = d; idx[k++] = b; idx[k++] = d; idx[k++] = c; idx[k++] = b; }
    else { idx[k++] = a; idx[k++] = b; idx[k++] = d; idx[k++] = d; idx[k++] = b; idx[k++] = c; }
  }
  return idx;
}
function newGrid(nr: number, ns: number): Grid { const n = (nr + 1) * (ns + 1); return { nr, ns, pos: new Float32Array(n * 3), nor: new Float32Array(n * 3), aux: new Float32Array(n * 4), tan: new Float32Array(n * 3) }; }
function gridMesh(g: Grid, flip = false): PMesh { return { pos: g.pos, nor: g.nor, aux: g.aux, tan: g.tan, idx: gridIdx(g.nr, g.ns, flip) }; }

/** Head mesh. Rows run crown to chin (dense on the face), columns around (dense at the front). */
export function headMesh(s: Shape, fine: boolean): PMesh {
  const f = headSdf(s), nr = fine ? 210 : 96, ns = fine ? 256 : 112;
  const ao: SDF = (x, y, z) => { const ax = Math.abs(x) - s.ex, dy = y - s.ey, dz = z - s.ez; return Math.min(f(x, y, z), Math.sqrt(ax * ax + dy * dy + dz * dz) - s.R); };
  const rows = warp(nr, (t) => 0.55 + 1.6 * Math.exp(-(((t - 0.6) / 0.2) ** 2)));
  const cols = warp(ns, (t) => 0.45 + 2.0 * Math.exp(-(((t - 0.5) / 0.17) ** 2)));
  const g = newGrid(nr, ns); let prev = 0.5;
  for (let r = 0; r <= nr; r++) {
    const th = rows[r] * Math.PI, el = Math.PI / 2 - th;
    for (let c = 0; c <= ns; c++) {
      const az = (cols[c] * 2 - 1) * Math.PI + Math.PI; // seam at the back
      const d = dirOf(el, az), rr = rayR(f, C0, d, c === 0 ? prev : prev); prev = rr;
      if (c === 0) prev = rr;
      const x = C0[0] + d[0] * rr, y = C0[1] + d[1] * rr, z = C0[2] + d[2] * rr, i = r * (ns + 1) + c;
      const n = grad(f, x, y, z);
      g.pos[i * 3] = x; g.pos[i * 3 + 1] = y; g.pos[i * 3 + 2] = z; g.nor[i * 3] = n[0]; g.nor[i * 3 + 1] = n[1]; g.nor[i * 3 + 2] = n[2];
      let occ = 0; for (let k = 1; k <= 3; k++) { const h = 0.025 * k; occ += (h - ao(x + n[0] * h, y + n[1] * h, z + n[2] * h)) / (k * 0.025) * (0.5 / k); }
      g.aux[i * 4] = sat(1 - 0.9 * occ);
      g.aux[i * 4 + 1] = sstep(s.mouthY - 0.035, s.mouthY - 0.16, y) * sstep(0.0, 0.2, z) * (1 - sstep(s.mouthY - 0.32, s.mouthY - 0.45, y));
    }
  }
  return gridMesh(g, false);
}
/** Lookup of the head radius along any direction from C0 (for hair and hats). */
export class RadiusTable {
  private t: Float32Array; private ne = 72; private na = 144;
  constructor(f: SDF) {
    const ne = this.ne, na = this.na; this.t = new Float32Array((ne + 1) * (na + 1)); let prev = 0.5;
    for (let i = 0; i <= ne; i++) for (let j = 0; j <= na; j++) {
      const el = -Math.PI / 2 + (i / ne) * Math.PI, az = -Math.PI + (j / na) * 2 * Math.PI;
      prev = rayR(f, C0, dirOf(el, az), prev); this.t[i * (na + 1) + j] = prev;
    }
  }
  r(el: number, az: number): number {
    const ne = this.ne, na = this.na;
    let a = az; while (a < -Math.PI) a += 2 * Math.PI; while (a > Math.PI) a -= 2 * Math.PI;
    const fi = sat((el + Math.PI / 2) / Math.PI) * ne, fj = ((a + Math.PI) / (2 * Math.PI)) * na;
    const i = Math.min(ne - 1, Math.floor(fi)), j = Math.min(na - 1, Math.floor(fj)), u = fi - i, v = fj - j, T = this.t, w = na + 1;
    return (T[i * w + j] * (1 - v) + T[i * w + j + 1] * v) * (1 - u) + (T[(i + 1) * w + j] * (1 - v) + T[(i + 1) * w + j + 1] * v) * u;
  }
}

// ---------- ears ----------
export function earMesh(s: Shape, left: boolean): PMesh {
  const e = s.ear, a = 0.034 * e, b = 0.102 * e, c = 0.068 * e;
  const f: SDF = (x, y, z) => {
    let d = ell(x, y, z, a, b, c);
    d = smax(d, -ell(x - 0.03 * e, y - 0.008 * e, z - 0.004, 0.026 * e, 0.07 * e, 0.042 * e), 0.012);
    d = smin(d, ell(x + 0.012, y + 0.005, z + 0.01, 0.03, 0.05 * e, 0.035 * e), 0.02);
    return d;
  };
  const nr = 40, ns = 56, g = newGrid(nr, ns), cc: V3 = [-0.004, 0, 0]; let prev = 0.05;
  const rot = -0.28, cr = Math.cos(rot), sr = Math.sin(rot), [px, py, pz] = s.earPos;
  for (let r = 0; r <= nr; r++) for (let q = 0; q <= ns; q++) {
    const el = Math.PI / 2 - (r / nr) * Math.PI, az = (q / ns) * 2 * Math.PI;
    const d = dirOf(el, az), rr = rayR(f, cc, d, prev); prev = rr;
    const x = cc[0] + d[0] * rr, y = cc[1] + d[1] * rr, z = cc[2] + d[2] * rr, n = grad(f, x, y, z, 0.0008), i = r * (ns + 1) + q;
    // ear space to head space: tilt back, place on the side of the head
    let X = x * cr + z * sr, Z = -x * sr + z * cr, NX = n[0] * cr + n[2] * sr, NZ = -n[0] * sr + n[2] * cr;
    X += px; if (left) { X = -X; NX = -NX; }
    g.pos[i * 3] = X; g.pos[i * 3 + 1] = y + py; g.pos[i * 3 + 2] = Z + pz; g.nor[i * 3] = NX; g.nor[i * 3 + 1] = n[1]; g.nor[i * 3 + 2] = NZ;
    let occ = 0; for (let k = 1; k <= 3; k++) { const h = 0.008 * k; occ += (h - f(x + n[0] * h, y + n[1] * h, z + n[2] * h)) / h * (0.45 / k); }
    g.aux[i * 4] = sat(1 - occ); g.aux[i * 4 + 2] = 1;
  }
  return gridMesh(g, left);
}

// ---------- eyeball (unit sphere, +Z is the iris) ----------
export function sphereMesh(nr: number, ns: number): PMesh {
  const g = newGrid(nr, ns);
  for (let r = 0; r <= nr; r++) for (let q = 0; q <= ns; q++) {
    const el = Math.PI / 2 - (r / nr) * Math.PI, az = (q / ns) * 2 * Math.PI - Math.PI, d = dirOf(el, az), i = r * (ns + 1) + q;
    for (let k = 0; k < 3; k++) { g.pos[i * 3 + k] = d[k]; g.nor[i * 3 + k] = d[k]; }
    g.aux[i * 4] = 1;
  }
  return gridMesh(g, false);
}

// ---------- tubes (glasses, goggles, ponytail) ----------
function closedOrOpenFrames(pts: V3[], closed: boolean): { t: V3[]; n: V3[]; b: V3[] } {
  const N = pts.length, t: V3[] = [], n: V3[] = [], b: V3[] = [];
  for (let i = 0; i < N; i++) {
    const a = pts[closed ? (i - 1 + N) % N : Math.max(0, i - 1)], c = pts[closed ? (i + 1) % N : Math.min(N - 1, i + 1)];
    const v: V3 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], l = Math.hypot(...v) || 1; t.push([v[0] / l, v[1] / l, v[2] / l]);
  }
  let up: V3 = Math.abs(t[0][1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  for (let i = 0; i < N; i++) {
    const T = t[i]; const dp = up[0] * T[0] + up[1] * T[1] + up[2] * T[2];
    let nn: V3 = [up[0] - T[0] * dp, up[1] - T[1] * dp, up[2] - T[2] * dp]; const l = Math.hypot(...nn) || 1; nn = [nn[0] / l, nn[1] / l, nn[2] / l];
    const bb: V3 = [T[1] * nn[2] - T[2] * nn[1], T[2] * nn[0] - T[0] * nn[2], T[0] * nn[1] - T[1] * nn[0]];
    n.push(nn); b.push(bb); up = nn;
  }
  return { t, n, b };
}
/** A tube along pts. rad(i, ang) gives the radius (lets the ponytail have clumps). */
export function tube(pts: V3[], closed: boolean, rad: (i: number, ang: number) => number, segs = 14, aux2 = 0): PMesh {
  const F = closedOrOpenFrames(pts, closed), N = pts.length, rows = closed ? N : N - 1, g = newGrid(rows, segs);
  for (let r = 0; r <= rows; r++) {
    const i = r % N;
    for (let q = 0; q <= segs; q++) {
      const ang = (q / segs) * 2 * Math.PI, ca = Math.cos(ang), sa = Math.sin(ang), rr = rad(i, ang), k = r * (segs + 1) + q;
      const nx = F.n[i][0] * ca + F.b[i][0] * sa, ny = F.n[i][1] * ca + F.b[i][1] * sa, nz = F.n[i][2] * ca + F.b[i][2] * sa;
      g.pos[k * 3] = pts[i][0] + nx * rr; g.pos[k * 3 + 1] = pts[i][1] + ny * rr; g.pos[k * 3 + 2] = pts[i][2] + nz * rr;
      g.nor[k * 3] = nx; g.nor[k * 3 + 1] = ny; g.nor[k * 3 + 2] = nz;
      g.tan[k * 3] = F.t[i][0]; g.tan[k * 3 + 1] = F.t[i][1]; g.tan[k * 3 + 2] = F.t[i][2];
      g.aux[k * 4] = 1; g.aux[k * 4 + 1] = r / rows; g.aux[k * 4 + 2] = aux2; g.aux[k * 4 + 3] = ang / (2 * Math.PI);
    }
  }
  return gridMesh(g, true);
}
function catmull(ctrl: V3[], n: number): V3[] {
  const out: V3[] = [];
  for (let i = 0; i < n; i++) {
    const t = (i / (n - 1)) * (ctrl.length - 1), k = Math.min(ctrl.length - 2, Math.floor(t)), u = t - k;
    const p0 = ctrl[Math.max(0, k - 1)], p1 = ctrl[k], p2 = ctrl[k + 1], p3 = ctrl[Math.min(ctrl.length - 1, k + 2)];
    const c = (a: number, b: number, cc: number, d: number): number => 0.5 * (2 * b + (-a + cc) * u + (2 * a - 5 * b + 4 * cc - d) * u * u + (-a + 3 * b - 3 * cc + d) * u * u * u);
    out.push([c(p0[0], p1[0], p2[0], p3[0]), c(p0[1], p1[1], p2[1], p3[1]), c(p0[2], p1[2], p2[2], p3[2])]);
  }
  return out;
}
export function merge(ms: PMesh[]): PMesh {
  let nv = 0, ni = 0; for (const m of ms) { nv += m.pos.length / 3; ni += m.idx.length; }
  const o: PMesh = { pos: new Float32Array(nv * 3), nor: new Float32Array(nv * 3), aux: new Float32Array(nv * 4), tan: new Float32Array(nv * 3), idx: new Uint32Array(ni) };
  let v = 0, k = 0;
  for (const m of ms) { o.pos.set(m.pos, v * 3); o.nor.set(m.nor, v * 3); o.aux.set(m.aux, v * 4); o.tan.set(m.tan, v * 3); for (let i = 0; i < m.idx.length; i++) o.idx[k + i] = m.idx[i] + v; v += m.pos.length / 3; k += m.idx.length; }
  return o;
}
/** Recompute smooth normals and along-row tangents from grid neighbours (for displaced shells). */
function gridNormals(g: Grid, outward: (i: number) => V3): void {
  const { nr, ns, pos } = g, row = ns + 1;
  const P = (r: number, c: number): V3 => { const i = r * row + c; return [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]]; };
  for (let r = 0; r <= nr; r++) for (let c = 0; c <= ns; c++) {
    const a = P(Math.max(0, r - 1), c), b = P(Math.min(nr, r + 1), c), d = P(r, Math.max(0, c - 1)), e = P(r, Math.min(ns, c + 1));
    const tu: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], tv: V3 = [e[0] - d[0], e[1] - d[1], e[2] - d[2]];
    let n: V3 = [tu[1] * tv[2] - tu[2] * tv[1], tu[2] * tv[0] - tu[0] * tv[2], tu[0] * tv[1] - tu[1] * tv[0]];
    let l = Math.hypot(...n); const i = r * row + c; const o = outward(i);
    if (l < 1e-10) { n = o; l = 1; }
    n = [n[0] / l, n[1] / l, n[2] / l]; if (n[0] * o[0] + n[1] * o[1] + n[2] * o[2] < 0) n = [-n[0], -n[1], -n[2]];
    g.nor[i * 3] = n[0]; g.nor[i * 3 + 1] = n[1]; g.nor[i * 3 + 2] = n[2];
    const lt = Math.hypot(...tu) || 1; g.tan[i * 3] = tu[0] / lt; g.tan[i * 3 + 1] = tu[1] / lt; g.tan[i * 3 + 2] = tu[2] / lt;
  }
}

// ---------- hair ----------
export interface HairLine { F: number; S: number; B: number }
export const hairline = (h: HairLine, az: number): number => { const a = Math.abs(az); return mix(mix(h.F, h.S, sstep(0.25, 1.35, a)), h.B, sstep(1.6, 2.8, a)); };
interface HairStyle { line: HairLine; T: number; Ls: number; Lb: number; bang: number; clumps: number; curl: number; tie: boolean; bun: boolean }
export function hairStyle(i: number, age: number): HairStyle | null {
  const rec = 0.12 * sstep(0.75, 1, age);
  const base = (o: Partial<HairStyle>): HairStyle => ({ line: { F: 0.62 + rec, S: 0.1, B: -0.5 }, T: 0.05, Ls: 0, Lb: 0, bang: 0.1, clumps: 30, curl: 0, tie: false, bun: false, ...o });
  switch (i) {
    case 40: return base({ T: .079, Ls: .12, Lb: .32, bang: .24, clumps: 21 });
    case 2: return base({ T: 0.062, clumps: 17, bang: 0.13 });
    case 3: return base({ line: { F: 0.5 + rec, S: 0.04, B: -0.25 }, T: 0.055, Ls: 0.4, Lb: 0.46, bang: 0.14, clumps: 26 });
    case 4: return base({ line: { F: 0.68 + rec, S: 0.08, B: -0.25 }, T: 0.05, Ls: 0.92, Lb: 1.1, bang: 0.05, clumps: 24 });
    case 5: return base({ line: { F: 0.72 + rec, S: 0.12, B: -0.5 }, T: 0.03, bang: 0.0, clumps: 40, tie: true });
    case 6: return base({ line: { F: 0.72 + rec, S: 0.12, B: -0.5 }, T: 0.03, bang: 0.0, clumps: 40, bun: true });
    case 7: return base({ line: { F: 0.56 + rec, S: 0.02, B: -0.35 }, T: 0.11, Ls: 0.2, Lb: 0.26, bang: 0.08, clumps: 20, curl: 1 });
    default: return null;
  }
}
function hash(n: number): number { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); }
/** Hair: one shell that hugs the skull from the crown down to the hairline, then (bob, long, curly) hangs as a curtain.
 *  Rounded clumps run from the crown; each clump ends in a tapered tip, so the edge is scalloped, not cut. */
export function hairMesh(s: Shape, rt: RadiusTable, style: number, age: number, hatOn: boolean, hatLine: number | null): PMesh | null {
  const H = hairStyle(style, age); if (!H) return null;
  const thin = 1 - 0.3 * sstep(0.7, 1, age);
  const NA = 200, NS = 84, g = newGrid(NS, NA);
  const sideX = s.sideX;
  for (let c = 0; c <= NA; c++) {
    const az = -Math.PI + (c / NA) * 2 * Math.PI;   // seam at the back
    const q = (az / (2 * Math.PI)) * H.clumps;
    const hl = hairline(H.line, az);
    const front = 1 - sstep(0.3, 0.9, Math.abs(az));
    const curtainW = sstep(0.7, 1.35, Math.abs(az)), Lc = mix(H.Ls, H.Lb, sstep(1.4, 2.6, Math.abs(az))) * curtainW;
    for (let r = 0; r <= NS; r++) {
      const sN = r / NS;
      // clump profile with a slow sideways drift so clumps don't look combed by a machine
      const qq = q + 0.35 * Math.sin(sN * 3.1 + az * 2.0) + 0.15 * hash(Math.floor(q)) + front * sN * sN * 1.6;
      const fr = qq - Math.floor(qq), prof = 0.5 - 0.5 * Math.cos(2 * Math.PI * fr);   // smooth between clumps: no saw-tooth steps
      const cid = Math.floor(qq);
      const tipVar = 0.82 + 0.18 * prof - 0.06 * hash(cid * 3.7);
      const capEnd = hl - H.bang * front * (0.6 + 0.4 * prof) * tipVar;
      const capLen = Math.PI / 2 - capEnd, total = capLen + Lc * 2.2 * tipVar;
      const sc = capLen / total, along = sN;
      let x: number, y: number, z: number, ox: number, oy: number, oz: number;
      let T = H.T * thin * (0.68 + 0.32 * prof) * (1 + 0.5 * sstep(0.9, 1.45, Math.PI / 2 - (along < sc ? (Math.PI / 2 - (along / sc) * capLen) : capEnd)));
      if (H.curl) { const cn = 0.5 + 0.5 * Math.sin(az * 9 + Math.sin(sN * 13) * 2) * Math.sin(sN * 17 + az * 3); T *= 0.75 + 0.6 * cn; }
      if (hatOn && hatLine !== null) { const el = along < sc ? Math.PI / 2 - (along / sc) * capLen : capEnd; if (el > hatLine - 0.12) T = Math.min(T, 0.012); }
      if (along <= sc || Lc <= 0) {
        const el = Math.PI / 2 - Math.min(1, along / Math.max(sc, 1e-4)) * capLen;
        // shape: lift at the crown and the front, close in over the ears and the nape
        T *= (1 + 0.55 * sstep(0.55, 1.35, el) * (0.6 + 0.4 * front)) * (1 - 0.4 * sstep(1.0, 1.7, Math.abs(az)) * sstep(0.7, 0.1, el));
        const d = dirOf(el, az), rr = rt.r(el, az);
        x = C0[0] + d[0] * rr; y = C0[1] + d[1] * rr; z = C0[2] + d[2] * rr; ox = d[0]; oy = d[1]; oz = d[2];
        const tipT = Lc <= 0 ? sstep(1, 0.8, along) : 1;
        T *= tipT;
      } else {
        const d = dirOf(capEnd, az), rr = rt.r(capEnd, az);
        const bx = C0[0] + d[0] * rr, by = C0[1] + d[1] * rr, bz = C0[2] + d[2] * rr;
        const t = (along - sc) / (1 - sc), drop = t * Lc * 2.2 * tipVar * 0.45;
        const hx = Math.sin(az), hz = Math.cos(az), flare = 0.05 * t + 0.03 * Math.sin(t * Math.PI) + (H.curl ? 0.05 * t : 0);
        const keep = Math.max(0, sideX + 0.02 - Math.abs(bx)) * 0;
        x = bx + hx * (flare + keep); y = by - drop; z = bz + hz * flare; ox = hx; oy = 0; oz = hz;
        T *= sstep(1, 0.78, t) * (1 + 0.25 * Math.sin(t * Math.PI));
        // curl the ends under a little
        x -= hx * 0.03 * sstep(0.7, 1, t); z -= hz * 0.03 * sstep(0.7, 1, t);
      }
      const i = r * (NA + 1) + c;
      g.pos[i * 3] = x + ox * (T + 0.004); g.pos[i * 3 + 1] = y + oy * (T + 0.004); g.pos[i * 3 + 2] = z + oz * (T + 0.004);
      g.aux[i * 4] = 0.55 + 0.45 * prof; g.aux[i * 4 + 1] = along; g.aux[i * 4 + 2] = hash(cid * 1.31 + 7); g.aux[i * 4 + 3] = fr;
    }
  }
  gridNormals(g, (i) => { const x = g.pos[i * 3] - C0[0], y = g.pos[i * 3 + 1] - C0[1] - 0.2, z = g.pos[i * 3 + 2] - C0[2]; const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; });
  const parts: PMesh[] = [gridMesh(g, false)];
  if (H.tie && !hatBlocksBack(hatOn)) {
    const ctrl: V3[] = [[0, 0.16, -0.47], [0, 0.08, -0.62], [0, -0.15, -0.7], [0, -0.45, -0.66], [0, -0.72, -0.58]];
    const pts = catmull(ctrl, 48);
    parts.push(tube(pts, false, (i, ang) => { const t = i / 47; const cl = 0.5 + 0.5 * Math.abs(Math.sin(ang * 3.5 + t * 2)); return (0.085 * (1 - 0.75 * t * t) + 0.012) * (0.85 + 0.15 * cl) * thin; }, 28, 0));
    parts.push(tube(catmull([[0, 0.19, -0.44], [0, 0.11, -0.56]], 6), false, () => 0.06, 16, 2));
  }
  if (H.bun && !hatOn) {
    const bg = newGrid(36, 60), bc: V3 = [0, 0.36, -0.36], br = 0.16;
    for (let r = 0; r <= 36; r++) for (let q = 0; q <= 60; q++) {
      const el = Math.PI / 2 - (r / 36) * Math.PI, az = (q / 60) * 2 * Math.PI, d = dirOf(el, az);
      const sw = Math.sin(az * 5 + el * 4), rr = br * (1 + 0.08 * sw) * (el < -0.8 ? 0.9 : 1), i = r * 61 + q;
      bg.pos[i * 3] = bc[0] + d[0] * rr; bg.pos[i * 3 + 1] = bc[1] + d[1] * rr * 0.85; bg.pos[i * 3 + 2] = bc[2] + d[2] * rr;
      bg.aux[i * 4] = 0.75 + 0.25 * sw; bg.aux[i * 4 + 1] = r / 36; bg.aux[i * 4 + 2] = 0.5; bg.aux[i * 4 + 3] = 0.5 + 0.5 * sw;
    }
    gridNormals(bg, (i) => { const x = bg.pos[i * 3] - bc[0], y = bg.pos[i * 3 + 1] - bc[1], z = bg.pos[i * 3 + 2] - bc[2]; const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; });
    // tangent: swirl direction around the bun
    for (let i = 0; i < bg.tan.length / 3; i++) { const x = bg.pos[i * 3] - bc[0], z = bg.pos[i * 3 + 2] - bc[2], l = Math.hypot(x, z) || 1; bg.tan[i * 3] = -z / l; bg.tan[i * 3 + 1] = 0.3; bg.tan[i * 3 + 2] = x / l; }
    parts.push(gridMesh(bg, false));
  }
  return merge(parts);
}
const hatBlocksBack = (_hatOn: boolean): boolean => false;

// ---------- hats ----------
interface HatDef { line: HairLine; clear: number; crown: number }
export function hatDef(i: number): HatDef | null {
  switch (i) {
    case 1: return { line: { F: 0.5, S: 0.3, B: 0.05 }, clear: 0.03, crown: 0.034 };
    case 2: return { line: { F: 0.42, S: 0.06, B: -0.25 }, clear: 0.045, crown: 0.06 };
    case 3: return { line: { F: 0.52, S: -0.62, B: -0.45 }, clear: 0.035, crown: 0.02 };
    case 4: return { line: { F: 0.46, S: 0.34, B: 0.2 }, clear: 0.03, crown: 0.12 };
    default: return null;
  }
}
/** The lowest elevation the hat covers above the face (hair above this gets flattened under the hat). */
export function hatTopLine(i: number): number | null { const h = hatDef(i); return h ? Math.min(h.line.F, h.line.S) : null; }
export interface HatMeshes { shell: PMesh; trim: PMesh | null; glass: PMesh | null; /** Where the bill meets the forehead (head space), for its shadow; null when the bill is not over the face. */ brim: { y: number; z: number } | null }
export function hatMesh(s: Shape, rt: RadiusTable, kind: number, hairT: number, backward = false): HatMeshes | null {
  const H = hatDef(kind); if (!H) return null;
  if (kind === 1 && backward) H.line = { F: 0.4, S: 0.3, B: 0.05 };   // worn backwards the open front sits snug on the forehead
  const NA = 180, NS = 60, g = newGrid(NS, NA), clear = H.clear + hairT;
  const edge: V3[] = [], edgeN: V3[] = [];
  for (let c = 0; c <= NA; c++) {
    const az = -Math.PI + (c / NA) * 2 * Math.PI, hl = hairline(H.line, az);
    // flight cap: ear flaps are rounded tabs, not a straight edge
    let line = hl;
    if (kind === 3) { const a = Math.abs(az); const flap = Math.exp(-(((a - 1.62) / 0.42) ** 2)); line = mix(0.22, -0.2, sstep(1.2, 2.6, a)) * (1 - flap) + -0.68 * flap; if (a < 0.9) line = mix(0.5, 0.22, sstep(0.0, 0.9, a)); }
    for (let r = 0; r <= NS; r++) {
      const t = r / NS, el = Math.PI / 2 - t * (Math.PI / 2 - line), d = dirOf(el, az), rr = rt.r(el, az);
      const crown = H.crown * sstep(0.55, 0.0, t);
      let cl = clear + crown;
      if (kind === 2) cl += 0.022 * sstep(0.72, 0.8, t);            // beanie cuff
      if (kind === 3) cl += 0.018 * sstep(0.9, 0.97, t);            // fleece trim
      const i = r * (NA + 1) + c, R2 = rr + cl;
      g.pos[i * 3] = C0[0] + d[0] * R2; g.pos[i * 3 + 1] = C0[1] + d[1] * R2 * (kind === 4 ? 1.0 : 1); g.pos[i * 3 + 2] = C0[2] + d[2] * R2;
      g.aux[i * 4] = 1; g.aux[i * 4 + 1] = t; g.aux[i * 4 + 2] = kind; g.aux[i * 4 + 3] = (az + Math.PI) / (2 * Math.PI);
      if (r === NS) { edge.push([g.pos[i * 3], g.pos[i * 3 + 1], g.pos[i * 3 + 2]]); edgeN.push([Math.sin(az), 0, Math.cos(az)]); }
    }
  }
  gridNormals(g, (i) => { const x = g.pos[i * 3] - C0[0], y = g.pos[i * 3 + 1] - C0[1], z = g.pos[i * 3 + 2] - C0[2]; const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; });
  const parts: PMesh[] = [gridMesh(g, false)];
  let trim: PMesh | null = null, glass: PMesh | null = null;
  const brim = (from: number, to: number, len: (az: number) => number, droop: number, wave: number, curl = 0): PMesh => {
    const nb = 90, nt = 14, bgd = newGrid(nt, nb);
    const outer: V3[] = [];
    for (let c = 0; c <= nb; c++) {
      const az = from + (c / nb) * (to - from), waz = az > Math.PI ? az - 2 * Math.PI : az < -Math.PI ? az + 2 * Math.PI : az;
      // Follow the actual rim continuously. Rounding to the closest vertex
      // left a staircase at the sides of the bill.
      const q = ((waz + Math.PI) / (2 * Math.PI)) * NA, k = Math.min(NA-1, Math.floor(q));
      const e = edge[k].map((v,i) => mix(v,edge[k+1][i],q-k));
      const rel = (az - (from + to) / 2) / ((to - from) / 2);   // -1 .. 1 across the bill: the sides curl down, so the bill is curved, not flat
      const hx = Math.sin(az), hz = Math.cos(az), L = len(az);
      const flex = kind === 1 ? sstep(0,.17,L) : 1;
      for (let r = 0; r <= nt; r++) {
        const t = r / nt, i = r * (nb + 1) + c;
        bgd.pos[i * 3] = e[0] + hx * L * t; bgd.pos[i * 3 + 1] = e[1] - flex * (droop * t * t + curl * rel * rel * t) + wave * Math.sin(az * 5) * t * t; bgd.pos[i * 3 + 2] = e[2] + hz * L * t;
        bgd.aux[i * 4] = 1; bgd.aux[i * 4 + 1] = 1 + t; bgd.aux[i * 4 + 2] = kind; bgd.aux[i * 4 + 3] = 0;
        if (r === nt) outer.push([bgd.pos[i * 3], bgd.pos[i * 3 + 1], bgd.pos[i * 3 + 2]]);
      }
    }
    gridNormals(bgd, () => [0, 1, 0]);
    return merge([gridMesh(bgd, false), tube(outer, false, () => 0.008, 8, 0)]);
  };
  // 1.25.1 baseball cap: a stiff, curved bill (rounded tip, sides curled down), over the forehead or, worn backwards, at the nape
  let brimInfo: { y: number; z: number } | null = null;
  if (kind === 1) {
    const mid = backward ? Math.PI : 0, half = 0.98;
    parts.push(brim(mid - half, mid + half, (az) => 0.31 * Math.pow(Math.max(0, 1 - ((az - mid) / half) ** 2), 0.45), 0.05, 0, 0.07));
    if (!backward) { const e = edge[NA >> 1]; brimInfo = { y: e[1], z: e[2] }; }
  }
  if (kind === 4) parts.push(brim(-Math.PI, Math.PI, () => 0.36, 0.12, 0.012));
  if (kind === 1) { const top: V3 = [0, C0[1] + rt.r(Math.PI / 2, 0) + clear + H.crown + 0.005, C0[2]]; parts.push(tube([top, [top[0], top[1] + 0.016, top[2]]], false, (i) => (i ? 0.014 : 0.024), 12, 0)); }
  if (kind === 2) {
    // pom-pom
    const pg = newGrid(24, 40), pc: V3 = [0, C0[1] + rt.r(Math.PI / 2, 0) + clear + H.crown + 0.07, C0[2]];
    for (let r = 0; r <= 24; r++) for (let q = 0; q <= 40; q++) {
      const el = Math.PI / 2 - (r / 24) * Math.PI, az = (q / 40) * 2 * Math.PI, d = dirOf(el, az), rr = 0.095 * (1 + 0.07 * Math.sin(az * 7) * Math.sin(el * 6)), i = r * 41 + q;
      for (let k = 0; k < 3; k++) { pg.pos[i * 3 + k] = pc[k] + d[k] * rr; pg.nor[i * 3 + k] = d[k]; }
      pg.aux[i * 4] = 1; pg.aux[i * 4 + 1] = 3; pg.aux[i * 4 + 2] = 2;
    }
    gridNormals(pg, (i) => [pg.pos[i * 3] - pc[0], pg.pos[i * 3 + 1] - pc[1], pg.pos[i * 3 + 2] - pc[2]]);
    parts.push(gridMesh(pg, false));
  }
  if (kind === 3) {
    // goggles resting on the forehead: two rings, a bridge, and lenses; plus a buckle strap that wraps the cap
    const gy = s.browY + 0.17, rings: PMesh[] = [], lenses: PMesh[] = [];
    for (const side of [-1, 1]) {
      const cx = side * s.ex * 0.95, el = Math.asin(Math.max(-1, Math.min(1, (gy - C0[1]) / 0.5))), az = Math.atan2(cx, 0.5);
      const rr = rt.r(el, az) + clear + 0.03, d = dirOf(el, az), ctr: V3 = [C0[0] + d[0] * rr, C0[1] + d[1] * rr, C0[2] + d[2] * rr];
      const nrm = d, up: V3 = [0, 1, 0], ux = [up[1] * nrm[2] - up[2] * nrm[1], up[2] * nrm[0] - up[0] * nrm[2], up[0] * nrm[1] - up[1] * nrm[0]];
      const ul = Math.hypot(ux[0], ux[1], ux[2]); const X: V3 = [ux[0] / ul, ux[1] / ul, ux[2] / ul];
      const Y: V3 = [nrm[1] * X[2] - nrm[2] * X[1], nrm[2] * X[0] - nrm[0] * X[2], nrm[0] * X[1] - nrm[1] * X[0]];
      const ring: V3[] = []; const rad = 0.075 * Math.max(0.9, s.R / 0.088);
      for (let k = 0; k < 40; k++) { const a = (k / 40) * 2 * Math.PI; ring.push([ctr[0] + (X[0] * Math.cos(a) + Y[0] * Math.sin(a)) * rad + nrm[0] * 0.02, ctr[1] + (X[1] * Math.cos(a) + Y[1] * Math.sin(a)) * rad + nrm[1] * 0.02, ctr[2] + (X[2] * Math.cos(a) + Y[2] * Math.sin(a)) * rad + nrm[2] * 0.02]); }
      rings.push(tube(ring, true, () => 0.019, 12, 1));
      // brass outer bezel
      rings.push(tube(ring.map((p) => [p[0] + nrm[0] * 0.022, p[1] + nrm[1] * 0.022, p[2] + nrm[2] * 0.022] as V3), true, () => 0.009, 10, 3));
      const lg = newGrid(6, 40);
      for (let r = 0; r <= 6; r++) for (let q = 0; q <= 40; q++) {
        const a = (q / 40) * 2 * Math.PI, rr2 = rad * (r / 6), bulge = 0.03 * (1 - (r / 6) ** 2), i = r * 41 + q;
        for (let k = 0; k < 3; k++) lg.pos[i * 3 + k] = ctr[k] + (X[k] * Math.cos(a) + Y[k] * Math.sin(a)) * rr2 + nrm[k] * (0.028 + bulge);
        for (let k = 0; k < 3; k++) lg.nor[i * 3 + k] = nrm[k] + (X[k] * Math.cos(a) + Y[k] * Math.sin(a)) * (r / 6) * 0.6;
        lg.aux[i * 4] = 1; lg.aux[i * 4 + 1] = r / 6;
      }
      lenses.push(gridMesh(lg, false));
    }
    trim = merge(rings); glass = merge(lenses);
  }
  return { shell: merge(parts), trim, glass, brim: brimInfo };
}

// ---------- glasses ----------
function lensOutline(kind: number, n: number, sc: number): [number, number][] {
  // Trace each acetate frame from the high hinge, over the brow and
  // around the cheek. Repeat neighbours across the seam for a smooth join.
  if (kind === 4 || kind === 5) {
    const anchors = kind === 4
      ? [[135, 42], [119, 84], [32, 95], [-80, 86], [-123, 37], [-103, -65], [-14, -99], [93, -79]]
      : [[138, 52], [136, 78], [36, 71], [-66, 64], [-116, 27], [-90, -52], [-8, -69], [86, -39]];
    const points: V3[] = anchors.map(([x, y]) => [x * sc / 1000, y * sc / 1000, 0]);
    const step = n / points.length;
    return catmull([points[points.length - 1], ...points, points[0], points[1]], n + 3 * step + 1)
      .slice(step, n + step).map(([x, y]) => [x, y]);
  }
  const out: [number, number][] = [];
  for (let k = 0; k < n; k++) {
    const a = (k / n) * 2 * Math.PI, ca = Math.cos(a), sa = Math.sin(a); let x = 0, y = 0;
    switch (kind) {
      case 1: x = 0.1 * ca; y = 0.1 * sa; break;
      case 2: { const p = 5; x = 0.118 * Math.sign(ca) * Math.abs(ca) ** (2 / p); y = 0.066 * Math.sign(sa) * Math.abs(sa) ** (2 / p); break; }
      case 3: { const p = 2.6; x = 0.112 * Math.sign(ca) * Math.abs(ca) ** (2 / p); y = 0.088 * Math.sign(sa) * Math.abs(sa) ** (2 / p); if (sa < 0) { y *= 1.18; x -= 0.03 * (-sa) * (ca < 0 ? 1 : 0.2); } y += 0.008; break; }
      // A low oval with a slightly flatter brow and lifted outer hinges.
      case 6: x = .154 * ca; y = .071 * sa * (1 + .23 * ca * ca) + .007 * ca; break;
    }
    out.push([x * sc, y * sc]);
  }
  return out;
}
export interface GlassesMeshes { frame: PMesh; lens: PMesh }
// Shared by the lens mesh and the realistic portrait's bridge fit.
export const lensFront = (s: Pick<Shape, "ez" | "R">) => s.ez + s.R + 0.065;
export function glassesMesh(s: Shape, kind: number): GlassesMeshes | null {
  if (kind < 1 || kind > 6) return null;
  const sc = Math.max(0.85, Math.min(1.25, s.R / 0.088)) * (kind === 4 ? 1.03 : 1), N = 72;
  const acetate = kind === 4 || kind === 5 || kind === 6;
  const rf = kind === 2 ? 0.0075 : kind === 4 ? 0.015 : kind === 6 ? .0095 : 0.011;
  const zL = lensFront(s), y0 = s.ey + (kind === 6 ? -.003 : .005);
  const frames: PMesh[] = [], lenses: PMesh[] = [];
  const ol = lensOutline(kind, N, sc);
  // Leave room for a nose even when the eye size and spacing sliders
  // disagree. Keep the outer hinges in place and narrow the lenses evenly.
  const inner = Math.max(...ol.map(([x]) => -x));
  const shift = Math.max(0, inner + 0.034 + rf - s.ex) / 2;
  const by = y0 + (kind === 6 ? .015 : kind === 3 ? 0.035 : acetate ? 0.04 : 0.025);
  let bx = 0, bz = 0, outerPt: V3 = [0, 0, 0];
  for (const side of [-1, 1]) {
    const cx = side * (s.ex + shift);
    const curvature = acetate ? 0.48 : 0.33;
    const wrap = (x: number) => zL - curvature * (x - cx * 0.4) ** 2 - 0.05 * Math.abs(x);
    const pts: V3[] = ol.map(([x, y]) => { const X = cx + side * x * (1 - shift / inner); return [X, y0 + y, wrap(X)]; });
    // A tapered brow and a reinforced hinge, thinning below the eye.
    const rim = (i: number) => acetate ? rf * (0.68 + 0.55 * sstep(-0.05, 0.065, ol[i][1]) + 0.35 * sstep(0.1, 0.16, ol[i][0])) : rf;
    frames.push(tube(pts, true, rim, 12, 0));
    if (acetate) {
      const stud = sphereMesh(6, 12), [x, y, z] = pts[0];
      for (let i = 0; i < stud.pos.length / 3; i++) {
        stud.pos[i*3] = x + .009 * stud.nor[i*3];
        stud.pos[i*3+1] = y + .004 * stud.nor[i*3+1];
        stud.pos[i*3+2] = z + rim(0) * .94 + .004 * stud.nor[i*3+2];
        stud.aux[i*4+2] = 1;
      }
      frames.push(stud);
    }
    if (side === 1) {
      outerPt = pts[0];
      for (let i = 1; i < N; i++) {
        const a = pts[i-1], b = pts[i];
        if (a[1] >= by && b[1] < by) {
          const t = (by - a[1]) / (b[1] - a[1]);
          bx = mix(a[0], b[0], t); bz = mix(a[2], b[2], t);
          break;
        }
      }
    }
    const lg = newGrid(8, N);
    for (let r = 0; r <= 8; r++) for (let q = 0; q <= N; q++) {
      const p = pts[q % N], t = r / 8, i = r * (N + 1) + q;
      const dx = (p[0] - cx) * t, dy = (p[1] - y0) * t, x = cx + dx;
      lg.pos[i * 3] = x; lg.pos[i * 3 + 1] = y0 + dy; lg.pos[i * 3 + 2] = wrap(x) + 0.006 * (1 - t * t) - 0.002;
      lg.nor[i * 3] = 2 * curvature * (x - cx * .4) + .05 * side + .6 * dx;
      lg.nor[i * 3 + 1] = dy * 1.2; lg.nor[i * 3 + 2] = 1;
      lg.aux[i * 4] = 1; lg.aux[i * 4 + 1] = t; lg.aux[i * 4 + 2] = dy;
      lg.aux[i * 4 + 3] = kind === 6 ? 1 : 0;
    }
    lenses.push(gridMesh(lg, side < 0));
  }
  // bridge over the nose
  frames.push(tube(catmull([[-bx, by, bz], [-bx * 0.45, by + 0.018, zL + 0.006], [bx * 0.45, by + 0.018, zL + 0.006], [bx, by, bz]], 16), false, () => rf * 0.85, 8, 0));
  if (kind === 3) frames.push(tube(catmull([[-bx - 0.01, by + 0.055, zL - 0.012], [0, by + 0.062, zL], [bx + 0.01, by + 0.055, zL - 0.012]], 14), false, () => rf * 0.6, 8, 0));
  // temples: hinge, along the side of the head, over the ear
  for (const side of [-1, 1]) {
    const ox = side * (outerPt[0] + 0.004), oy = outerPt[1], ex = side * (s.sideX + 0.012), eary = s.earPos[1] + 0.07 * s.ear;
    const pts = catmull([[ox, oy, outerPt[2] - 0.002], [side * (Math.abs(ox) + 0.03), oy + 0.005, outerPt[2] - 0.06], [ex * 0.99, oy + 0.004, 0.18], [ex, eary, s.earPos[2] + 0.01], [ex * 0.97, eary - 0.06, s.earPos[2] - 0.07]], 30);
    frames.push(tube(pts, false, i => rf * (acetate ? .69 + .47 * (1 - sstep(2, 16, i)) : .8), 10, 0));
  }
  return { frame: merge(frames), lens: merge(lenses) };
}

// ---------- neck and bust ----------
// 1.25.3 (Wayne pt60u): one neutral Memoji-style bust. A short neck, soft rounded shoulders and a smooth bell down to a rounded base
// around mid-chest. No chest, bust or waist shaping, and the cross-section is a plain ellipse, so no setting reads as a body type.
export const BUST_BOTTOM = -1.8;
export function bodyMesh(s: Shape): PMesh {
  const nr = 120, ns = 120, g = newGrid(nr, ns);
  const sw = 0.68 * s.shoulders, rn = 0.235 * (1 - 0.08 * s.child) * (1 + 0.04 * (s.shoulders - 1));
  const top = -0.3, bot = BUST_BOTTOM, baseL = 0.34;   // the last baseL of height is a rounded base
  for (let r = 0; r <= nr; r++) {
    const u = r / nr, Y = top + u * (bot - top);
    // half width: neck, then a short soft shoulder slope, then a gentle bell (no waist, no chest)
    let w: number, d: number;
    if (Y > -0.62) { w = rn * (1 + 0.12 * sstep(-0.45, -0.62, Y)); d = rn * 0.97; }
    else {
      const t = sstep(-0.62, -1.22, Y), e = Math.sin(t * Math.PI / 2) ** 1.15;   // fast out of the neck, easing into the shoulder
      w = mix(rn * 1.1, sw, e) * (1 - 0.04 * sstep(-1.25, bot, Y));
      d = mix(rn * 1.0, 0.27, sstep(-0.68, -1.05, Y));
    }
    const k = Math.max(0, (bot + baseL - Y) / baseL);   // 0 above the base, 1 at the very bottom
    const taper = (1 - Math.min(1, k) ** 2.4) ** (1 / 2.4); w *= taper; d *= taper;
    const zc = -0.04 * sstep(-0.7, -1.1, Y);
    for (let q = 0; q <= ns; q++) {
      const phi = (q / ns) * 2 * Math.PI, sn = Math.sin(phi), cs = Math.cos(phi), i = r * (ns + 1) + q;
      g.pos[i * 3] = w * sn; g.pos[i * 3 + 1] = Y; g.pos[i * 3 + 2] = d * cs + zc;
      g.aux[i * 4] = 1; g.aux[i * 4 + 1] = sstep(-0.74, -0.42, Y); g.aux[i * 4 + 2] = 0; g.aux[i * 4 + 3] = 0;
    }
  }
  gridNormals(g, (i) => [g.pos[i * 3], 0.0, g.pos[i * 3 + 2] + 0.05]);
  return gridMesh(g, false);
}
