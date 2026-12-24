// Duo view geometry: pure maths, no DOM and no WebGL, so the page and the Node tests share it.
// Everything is in the avatar's own units. The screen corners and the eye move; the avatar never does,
// which is why none of the style shaders had to change.
//
// The projection is Robert Kooima's "Generalized Perspective Projection" (2008): each flat piece of glass is
// three corners in space, and the frustum runs from the viewer's eye through those corners.
export type V3 = [number, number, number];
export type M4 = Float32Array;
export interface Frustum { l: number; r: number; b: number; t: number; n: number }
export interface Pane {
  id: "wall" | "floor" | "window" | "left" | "right";
  /** Where this piece sits on the canvas, in CSS px from its top left. */
  x: number; y: number; w: number; h: number;
  /** Bottom left, bottom right and top left corners in avatar units. */
  pa: V3; pb: V3; pc: V3;
}
/** Laptop folds across the page, book folds down it, and window is one flat piece. */
export type Layout = "laptop" | "window" | "book";
export interface Stand { base: number; height: number; width: number }
/** The viewer's eye as shares of the resting distance: right, up and how far back (1 = resting distance). */
export interface Eye { x: number; y: number; z: number }
export const REST_EYE: Eye = { x: 0, y: 0, z: 1 };

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

/** Off-axis view-projection for one pane of glass seen from `eye`. Column-major, like the rest of the engine. */
export function project(pane: Pick<Pane, "pa" | "pb" | "pc">, eye: V3, near: number, far: number): { vp: M4; frustum: Frustum } {
  const { pa, pb, pc } = pane;
  const vr = unit(sub(pb, pa)), vu = unit(sub(pc, pa)), vn = unit(cross(vr, vu));
  const va = sub(pa, eye), vb = sub(pb, eye), vc = sub(pc, eye);
  const d = Math.max(1e-4, -dot(va, vn)), k = near / d;
  const l = dot(vr, va) * k, r = dot(vr, vb) * k, b = dot(vu, va) * k, t = dot(vu, vc) * k;
  const p0 = 2 * near / (r - l), p5 = 2 * near / (t - b), p8 = (r + l) / (r - l), p9 = (t + b) / (t - b);
  const p10 = -(far + near) / (far - near), p14 = -2 * far * near / (far - near);
  // Projection times the pane's rotation times a move to the eye, multiplied out.
  const row = (v: V3): number[] => [...v, -dot(v, eye)];
  const R = row(vr), U = row(vu), N = row(vn), vp = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    vp[c * 4] = p0 * R[c] + p8 * N[c];
    vp[c * 4 + 1] = p5 * U[c] + p9 * N[c];
    vp[c * 4 + 2] = p10 * N[c] + (c === 3 ? p14 : 0);
    vp[c * 4 + 3] = -N[c];
  }
  return { vp, frustum: { l, r, b, t, n: near } };
}

/** A canvas position for a point in avatar units, in CSS px. */
export function place(pane: Pane, vp: M4, p: V3): [number, number] {
  const q = [0, 1, 3].map(i => vp[i] * p[0] + vp[4 + i] * p[1] + vp[8 + i] * p[2] + vp[12 + i]);
  return [pane.x + (q[0] / q[2] * .5 + .5) * pane.w, pane.y + (.5 - q[1] / q[2] * .5) * pane.h];
}

/** How far in front of the fold the avatar stands (laptop), and how far behind the glass (window). */
export const FOLD_GAP = .08, GLASS_GAP = .9;
/** A phone is held about 38 cm away; the same number of CSS px is about 60 cm on a desktop screen. */
const REST_PX = 2300;

export interface SceneIn {
  layout: Layout; stand: Stand; width: number; height: number;
  /** Where the fold crosses the canvas, in CSS px from the top, or from the left for a book. */
  fold: number;
  /** Book only: how far the avatar stands from the middle of its page, in CSS px. */
  along?: number;
  /** Degrees between the two halves: 180 is flat. */
  angle: number;
  /** Free space for a Window view: clear of the top bar, the dock and an open panel. */
  region: { top: number; bottom: number; right: number };
  eye: Eye;
  scale?: number;
}
/** `home` is the pane the avatar stands in. */
export interface SceneOut { panes: Pane[]; eye: V3; spot: V3; unitPerPx: number; distance: number; wall: V3; home: number }

/** How far above the desk the viewer's resting eye sits, in radians. */
export const restTilt = (angle: number): number => (32 + (angle - 90) * .35) * Math.PI / 180;

/** Moves measured by a camera in the upright half, turned into moves of the resting eye. */
export function cameraMove(move: { x: number; y: number; z: number }, layout: Layout, angle: number): Eye {
  if (layout !== "laptop") return { x: move.x, y: move.y, z: 1 + move.z };
  const d = restTilt(angle) - (angle - 90) * Math.PI / 180, c = Math.cos(d), s = Math.sin(d);
  return { x: move.x, y: move.y * c - move.z * s, z: 1 + move.y * s + move.z * c };
}

export function stage(s: SceneIn): SceneOut {
  const { stand, width: w } = s, base = stand.base;
  if (s.layout === "laptop") {
    const top = clamp(s.fold, 1, s.height - 1), low = s.height - top;
    const u = Math.max(stand.height / (.8 * top), stand.width / (.84 * Math.max(80, w - Math.abs(s.region.right)))) / (s.scale ?? 1);
    const a = s.angle * Math.PI / 180, up: V3 = [0, Math.sin(a), Math.cos(a)], x = w * u / 2, side = s.region.right * u / 2;
    const panes: Pane[] = [
      { id: "wall", x: 0, y: 0, w, h: top, pa: [side - x, base, 0], pb: [side + x, base, 0], pc: [side - x, base + top * u * up[1], top * u * up[2]] },
      { id: "floor", x: 0, y: top, w, h: low, pa: [side - x, base, low * u], pb: [side + x, base, low * u], pc: [side - x, base, 0] },
    ];
    // Opening the screen wider tips the natural viewing position up with it.
    const tilt = restTilt(s.angle), D = REST_PX * u;
    const out: V3 = [0, Math.sin(tilt), Math.cos(tilt)], rise: V3 = [0, Math.cos(tilt), -Math.sin(tilt)];
    const eye: V3 = [s.eye.x * D, base + D * (out[1] * s.eye.z + rise[1] * s.eye.y), D * (out[2] * s.eye.z + rise[2] * s.eye.y)];
    // Both halves face the viewer. An eye behind either one would turn that half inside out.
    const least = .1 * D;
    eye[1] = Math.max(base + least, eye[1]);
    const normal: V3 = [0, -Math.cos(a), Math.sin(a)], front = (eye[1] - base) * normal[1] + eye[2] * normal[2];
    if (front < least) { eye[1] += normal[1] * (least - front); eye[2] += normal[2] * (least - front); }
    return { panes, eye, spot: [0, base, FOLD_GAP], unitPerPx: u, distance: D, wall: up, home: 0 };
  }
  if (s.layout === "book") return book(s);
  const open = Math.max(80, s.region.bottom - s.region.top), wide = Math.max(80, w - Math.abs(s.region.right));
  // Things behind the glass look smaller, so size the avatar for where it stands.
  let u = Math.max(stand.height / (.84 * open), stand.width / (.84 * wide)) / (s.scale ?? 1);
  u = Math.max(u * .5, u - GLASS_GAP / REST_PX);
  const D = REST_PX * u, middle = base + stand.height / 2;
  // At rest, the avatar's centre lands in the middle of the free space.
  // A resting eye sits a touch higher, so allow for where that sight line crosses the glass.
  const cross = middle + .07 * D * GLASS_GAP / (D + GLASS_GAP);
  const cx = s.region.right / 2 * u, top = cross + (s.region.top + s.region.bottom) / 2 * u, bottom = top - s.height * u;
  const pane: Pane = { id: "window", x: 0, y: 0, w, h: s.height, pa: [cx - w * u / 2, bottom, 0], pb: [cx + w * u / 2, bottom, 0], pc: [cx - w * u / 2, top, 0] };
  const eye: V3 = [s.eye.x * D, middle + (s.eye.y + .07) * D, Math.max(.3, s.eye.z) * D];
  return { panes: [pane], eye, spot: [0, base, -GLASS_GAP], unitPerPx: u, distance: D, wall: [0, 1, 0], home: 0 };
}

/** Two pages meeting at an upright fold, their outer edges nearer the viewer. The avatar stands behind one page, so the
 *  crease never crosses its face, and the other page is free for controls. An editor docked on the left swaps them. */
function book(s: SceneIn): SceneOut {
  const { stand, width: w, height } = s, base = stand.base, split = clamp(s.fold, 1, w - 1), home = s.region.right < 0 ? 1 : 0;
  const page = home ? w - split : split, open = Math.max(80, s.region.bottom - s.region.top);
  let u = Math.max(stand.height / (.84 * open), stand.width / (.84 * Math.max(80, page))) / (s.scale ?? 1);
  u = Math.max(u * .5, u - GLASS_GAP / REST_PX);
  const D = REST_PX * u, middle = base + stand.height / 2, half = s.angle * Math.PI / 360, sin = Math.sin(half), cos = Math.cos(half);
  const top = middle + .07 * D * GLASS_GAP / (D + GLASS_GAP) + (s.region.top + s.region.bottom) / 2 * u, bottom = top - height * u;
  // A point `px` to the right of the fold, on whichever page that is.
  const at = (px: number, y: number): V3 => [px * u * sin, y, Math.abs(px) * u * cos];
  const panes: Pane[] = [
    { id: "left", x: 0, y: 0, w: split, h: height, pa: at(-split, bottom), pb: at(0, bottom), pc: at(-split, top) },
    { id: "right", x: split, y: 0, w: w - split, h: height, pa: at(0, bottom), pb: at(w - split, bottom), pc: at(0, top) },
  ];
  const eye: V3 = [s.eye.x * D, middle + (s.eye.y + .07) * D, Math.max(.3, s.eye.z) * D];
  // Both pages face the viewer. An eye behind either one would turn that page inside out.
  const least = .1 * D, short = least - (eye[2] * sin - Math.abs(eye[0]) * cos);
  if (short > 0) eye[2] += short / Math.max(.2, sin);
  // Behind the glass, straight on from the resting eye, so the avatar appears exactly where its page says it is.
  const on = at((home ? 1 : -1) * page / 2 + (s.along ?? 0), base), away = Math.hypot(on[0], D - on[2]) || 1;
  return { panes, eye, spot: [on[0] + on[0] / away * GLASS_GAP, base, on[2] - (D - on[2]) / away * GLASS_GAP], unitPerPx: u, distance: D, wall: [0, 1, 0], home };
}

/** The viewer's direction from a point, as a look the avatar can follow (1 = its full head turn). */
export function viewerLook(eye: V3, from: V3, strength: number): [number, number] {
  const dx = eye[0] - from[0], dy = eye[1] - from[1], dz = eye[2] - from[2];
  const yaw = Math.atan2(dx, Math.max(.01, dz)), pitch = Math.atan2(dy, Math.hypot(dx, dz)), deg = Math.PI / 180;
  return [clamp(yaw / (34 * deg) * strength, -1, 1), clamp(pitch / (20 * deg) * strength, -1, 1)];
}

/** Where the middle of the unfolded display crosses this page, in CSS px from the top of the canvas.
 *  Full screen that is the middle of the canvas. In a browser tab the toolbar pushes the page down, and no API says how
 *  far, so this reads the gap between the page and the screen: exact in a window that knows its position, an estimate elsewhere. */
export function foldLine(p: { height: number; screen: number; offset: number; full: boolean }): number {
  const mid = p.full || p.screen <= p.height ? p.height / 2 : p.screen / 2 - p.offset;
  return clamp(mid, p.height * .3, p.height * .7);
}

/** Pixel-space reading of the viewer's eyes, as offsets from the camera in millimetres. */
export function eyeFromIris(left: { x: number; y: number }, right: { x: number; y: number }, width: number, height: number): { x: number; y: number; z: number } | null {
  const ax = left.x * width, ay = left.y * height, bx = right.x * width, by = right.y * height;
  const gap = Math.hypot(ax - bx, ay - by);
  if (!(gap > 4)) return null;
  // 63 mm is the average adult distance between pupils. A front camera's focal length is close to .75 of its long side.
  const z = .75 * Math.max(width, height) * 63 / gap, mm = 63 / gap;
  // The camera is not mirrored: a viewer stepping to their right moves left in its picture.
  return { x: (width / 2 - (ax + bx) / 2) * mm, y: (height / 2 - (ay + by) / 2) * mm, z };
}
