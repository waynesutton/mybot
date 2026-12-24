import type { AssistState, RGB } from "./engine";
import { PARTS_GLSL } from "./parts";
import cloth from "./twox-cloth.glsl?raw";
import headVertex from "./twox-head.vert.glsl?raw";
import headFragment from "./twox-head.frag.glsl?raw";
import eyeVertex from "./twox-eye.vert.glsl?raw";
import eyeFragment from "./twox-eye.frag.glsl?raw";
import suitVertex from "./twox-suit.vert.glsl?raw";
import suitFragment from "./twox-suit.frag.glsl?raw";

export const TWOX_KNITS = ["graphite", "ivory", "camel", "slate", "moss", "rose", "butter", "cobalt"] as const;
export const TWOX_FRONTS = ["knit", "glass"] as const;
export const TWOX_EARS = ["warm", "cool", "mood"] as const;
export interface TwoxOptions {
  knit: typeof TWOX_KNITS[number];
  front: typeof TWOX_FRONTS[number];
  ears: typeof TWOX_EARS[number];
}
export const TWOX_DEFAULTS: TwoxOptions = { knit: "graphite", front: "knit", ears: "warm" };

/** Accept only known values, so a saved look or a link can never set anything else. */
export function readTwox(value: { knit?: unknown; front?: unknown; ears?: unknown }): Partial<TwoxOptions> {
  const out: Partial<TwoxOptions> = {};
  const knit = TWOX_KNITS.find(k => k === value.knit), front = TWOX_FRONTS.find(f => f === value.front), ears = TWOX_EARS.find(e => e === value.ears);
  if (knit) out.knit = knit;
  if (front) out.front = front;
  if (ears) out.ears = ears;
  return out;
}
export function twoxParams(params: URLSearchParams, options: TwoxOptions): void {
  params.set("knit", options.knit); params.set("front", options.front); params.set("ears", options.ears);
}

const linear = (hex: string): RGB => [1, 3, 5].map(i => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2) as RGB;
interface Yarn { shell: RGB; front: RGB; suit: RGB }
const yarn = (shell: string, front: string, suit: string): Yarn => ({ shell: linear(shell), front: linear(front), suit: linear(suit) });
// The first four are read from reference photos.
const YARNS: Record<TwoxOptions["knit"], Yarn> = {
  graphite: yarn("#4a4240", "#3b3b3a", "#48403e"),
  ivory: yarn("#e2dace", "#b5aa9d", "#ddd4c7"),
  camel: yarn("#cfab8e", "#b08a6d", "#d6b69b"),
  slate: yarn("#adb7c1", "#8797a7", "#a2b0be"),
  moss: yarn("#8b9674", "#6b7757", "#84906d"),
  rose: yarn("#dca6a3", "#bf8381", "#d99e9b"),
  butter: yarn("#ecd08a", "#d0ae5f", "#e9ca80"),
  cobalt: yarn("#4d69b8", "#38509a", "#4763b2"),
};
const EARS: Record<Exclude<TwoxOptions["ears"], "mood">, RGB> = { warm: [1, .84, .62], cool: [.76, .90, 1] };
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

interface Motion { tone: RGB; voice: number; mic: number; state: AssistState | null; asleep: boolean; still: boolean }

/** The ear rings carry speech and status, because 2x has no mouth. */
export class TwoxMotion {
  options: TwoxOptions = { ...TWOX_DEFAULTS };
  private now?: Yarn & { glow: RGB; glass: number };
  private level = 1; private voice = 0; private sweep = 0; private time = 0;

  private goal(tone: RGB): Yarn & { glow: RGB; glass: number } {
    const { knit, front, ears } = this.options;
    // Deepen pale moods, or every one of them reads as white.
    const glow = ears === "mood" ? tone.map(v => v ** 2.6) as RGB : EARS[ears];
    return { ...YARNS[knit], glow, glass: front === "glass" ? 1 : 0 };
  }
  /** Skip the color fade when the bot first appears. */
  entrance(): void { this.now = undefined; }
  step(dt: number, m: Motion): void {
    if (dt <= 0) return;
    this.time += dt;
    const ease = (rate: number): number => 1 - Math.exp(-dt * rate), to = this.goal(m.tone), from = this.now ?? to, k = ease(9);
    this.now = { shell: mix(from.shell, to.shell, k), front: mix(from.front, to.front, k), suit: mix(from.suit, to.suit, k),
      glow: mix(from.glow, to.glow, k), glass: from.glass + (to.glass - from.glass) * k };
    const voice = Math.max(0, Math.min(1, m.voice));
    this.voice += (voice - this.voice) * ease(voice > this.voice ? 30 : 13);
    const busy = m.state === "loading" || m.state === "searching" || m.state === "thinking" || m.state === "waiting";
    this.sweep += ((busy ? 1 : 0) - this.sweep) * ease(6);
    const pulse = m.still ? 0 : Math.sin(this.time * 3.2);
    const level = m.asleep ? .12 : m.state === "offline" ? .05 : m.state === "listening" ? .85 + .16 * pulse + .5 * m.mic : .82;
    this.level += (level - this.level) * ease(7);
  }
  frame() {
    const now = this.now ?? this.goal([.8, .8, .8]);
    return { ...now, level: this.level * (1 - .25 * this.voice) + 1.05 * this.voice, voice: this.voice, sweep: this.sweep };
  }
  /** Test hook. */
  state() { return { ...this.options, level: this.level, voice: this.voice, sweep: this.sweep }; }
}

type V = [number, number, number];
const smooth = (a: number, b: number, x: number): number => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const arch = (h: number, power: number): number => Math.sqrt(Math.max(0, 1 - Math.max(0, h) ** power));
/** Point on a rounded rectangle-ish ring: an ellipse with slightly fuller corners. */
function ring(angle: number, power: number): [number, number] {
  const s = Math.sin(angle), c = Math.cos(angle), k = (Math.abs(s) ** power + Math.abs(c) ** power) ** (-1 / power);
  return [s * k, c * k];
}
const EYE_X = .185, EYE_Y = .055;

// An egg measured from a side view: full forehead, long face, and a flat cut that rises from the chin to the nape.
function headPoint(u: number, v: number): V {
  const y0 = -.07 + .63 * Math.cos(Math.PI * u);
  const front = .507 * (y0 > -.1 ? arch((y0 + .1) / .66, 2.15) : arch((-.1 - y0) / .6, 2.4));
  const back = .505 * (y0 > .07 ? arch((y0 - .07) / .49, 2.4) : arch((.07 - y0) / .77, 2.3));
  const wide = .405 * (y0 > .05 ? arch((y0 - .05) / .51, 2.3) : arch((.05 - y0) / .75, 2.1));
  const [s, c] = ring(2 * Math.PI * v, 2.2);
  const x = wide * s;
  let z = .04 + (c > 0 ? front : back) * c;
  if (c > 0) {
    // Set each lens into a soft hollow.
    const r2 = (Math.abs(x) - EYE_X) ** 2 + (y0 - EYE_Y) ** 2;
    z -= (.022 * Math.exp(-r2 / .0072) + .010 * Math.exp(-r2 / .036)) * smooth(0, .4, c);
  }
  const cut = -.491 - .32 * z, gap = y0 - cut, soft = .022;
  return [x, cut + .5 * (gap + Math.hypot(gap, soft)), z];
}

// Row, half width, half depth and centre of the neck joint, turtleneck and shoulders.
const SUIT: [number, number, number, number][] = [
  [-.38, .165, .165, -.03], [-.506, .165, .165, -.03], [-.514, .205, .205, -.03], [-.522, .230, .232, -.03], [-.535, .238, .24, -.03],
  [-.60, .243, .247, -.036], [-.70, .262, .275, -.055], [-.79, .297, .312, -.077], [-.86, .375, .34, -.085], [-.93, .50, .368, -.085],
  [-1.01, .64, .402, -.08], [-1.13, .80, .445, -.075], [-1.31, .93, .49, -.07], [-1.56, 1.0, .525, -.06], [-1.8, 1.04, .54, -.06], [-2.02, 1.05, .54, -.06],
];
/** Monotone cubic through the rows, so the collar lip never overshoots. */
function suitAt(row: number, k: 1 | 2 | 3): number {
  let i = 0;
  while (i < SUIT.length - 2 && SUIT[i + 1][0] > row) i++;
  const slope = (j: number): number => (SUIT[j + 1][k] - SUIT[j][k]) / (SUIT[j + 1][0] - SUIT[j][0]);
  const tangent = (j: number): number => {
    if (j === 0 || j === SUIT.length - 1) return 0;
    const a = slope(j - 1), b = slope(j);
    return a * b <= 0 ? 0 : 2 * a * b / (a + b);
  };
  const h = SUIT[i + 1][0] - SUIT[i][0], t = Math.max(0, Math.min(1, (row - SUIT[i][0]) / h)), r = 1 - t;
  return SUIT[i][k] * (1 + 2 * t) * r * r + tangent(i) * h * t * r * r + SUIT[i + 1][k] * t * t * (3 - 2 * t) - tangent(i + 1) * h * t * t * r;
}
// Spend a third of the rows on the collar lip.
const suitRow = (u: number): number => u < .3 ? -.38 - u / .3 * .2 : -.58 - (u - .3) / .7 * 1.44;
function suitPoint(u: number, v: number): V {
  const row = suitRow(u), wide = suitAt(row, 1), deep = suitAt(row, 2), centre = suitAt(row, 3);
  const [s, c] = ring(2 * Math.PI * v, 2 + .3 * smooth(-.95, -1.3, row));
  const z = centre + deep * c;
  // The collar follows the cut under the head, then levels out at the shoulders.
  return [wide * s, row - .31 * (1 - smooth(-.55, -1.02, row)) * z, z];
}

function surface(rows: number, sides: number, point: (u: number, v: number) => V, extra?: (u: number) => number) {
  const data: number[] = [], indices: number[] = [], e = 1e-4;
  for (let i = 0; i <= rows; i++) for (let j = 0; j <= sides; j++) {
    const u = i / rows, v = j / sides, p = point(u, v);
    const a = point(Math.max(0, u - e), v), b = point(Math.min(1, u + e), v), c = point(u, v - e), d = point(u, v + e);
    const du = b.map((x, k) => x - a[k]), dv = d.map((x, k) => x - c[k]);
    let n = [du[1] * dv[2] - du[2] * dv[1], du[2] * dv[0] - du[0] * dv[2], du[0] * dv[1] - du[1] * dv[0]];
    const length = Math.hypot(...n);
    n = length < 1e-13 ? [0, i ? -1 : 1, 0] : n.map(x => x / length);
    data.push(...p, ...n);
    if (extra) data.push(extra(u));
    if (i === rows || j === sides) continue;
    const q = i * (sides + 1) + j, below = q + sides + 1;
    indices.push(q, below, q + 1, q + 1, below, below + 1);
  }
  return { data: new Float32Array(data), indices: new Uint32Array(indices), stride: extra ? 7 : 6 };
}

/** Bezel, groove and glass dome turned around one axis. One unit is the bezel's radius. */
function lens() {
  const profile: [number, number][] = [[1, -.8], [1, .06], [.98, .12], [.93, .155], [.86, .145], [.80, .09], [.765, .04]];
  for (let i = 0; i <= 12; i++) { const t = i / 12 * Math.PI / 2; profile.push([.75 * Math.cos(t), .05 + .27 * Math.sin(t)]); }
  const at = (u: number): [number, number] => {
    const x = Math.min(profile.length - 1.0001, u * (profile.length - 1)), i = Math.floor(x), t = x - i;
    return [profile[i][0] + (profile[i + 1][0] - profile[i][0]) * t, profile[i][1] + (profile[i + 1][1] - profile[i][1]) * t];
  };
  // Rows run from the rim to the pole, so wind the other way to keep the outside facing out.
  return surface((profile.length - 1) * 2, 56, (u, v) => { const [r, h] = at(u), a = -2 * Math.PI * v; return [r * Math.cos(a), r * Math.sin(a), h]; });
}

interface Program {
  use(): void;
  f(name: string, value: number): void;
  m4(name: string, value: Float32Array): void;
  v2(name: string, a: number, b: number): void;
  v3(name: string, value: ArrayLike<number>): void;
  v4(name: string, x: number, y: number, z: number, w: number): void;
}
interface Frame {
  vp: Float32Array; model: Float32Array; body: Float32Array; eye: number[]; pivot: number[];
  look: ReturnType<TwoxMotion["frame"]>;
  pose: { yaw: number; pitch: number; roll: number; lift: number; lean: number; breath: number };
  /** Left, then right. */
  blink: number[]; size: number[];
  smile: number; squint: number; halfMoon: number; lidTop: number; brow: number; droop: number; slant: number;
  gaze: number[]; tint: number[]; angle: number; dim: number; parts: number; mask: boolean;
}

export function createTwox(gl: WebGL2RenderingContext, compile: (vs: string, fs: string) => Program) {
  const insert = (source: string): string => source.replace("#include <parts>", PARTS_GLSL).replace("#include <cloth>", cloth);
  const head = compile(headVertex, insert(headFragment)), eye = compile(eyeVertex, insert(eyeFragment)), suit = compile(suitVertex, insert(suitFragment));
  const upload = ({ data, indices, stride }: ReturnType<typeof surface>) => {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    for (let i = 0; i * 3 < stride; i++) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, i === 2 ? 1 : 3, gl.FLOAT, false, stride * 4, i * 12);
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    return { vao, count: indices.length };
  };
  const headMesh = upload(surface(128, 176, headPoint)), suitMesh = upload(surface(150, 112, suitPoint, suitRow)), lensMesh = upload(lens());
  // Seat the lens on the face. Tilt it halfway between the cloth and straight ahead.
  const at = (x: number, y: number): V => {
    let u = Math.acos((y + .07) / .63) / Math.PI, v = .07;
    for (let i = 0; i < 24; i++) { const p = headPoint(u, v); v += (x - p[0]) * .3; u -= (y - p[1]) * .3; }
    return headPoint(u, v);
  };
  const seat = at(EYE_X, EYE_Y), east = at(EYE_X + .06, EYE_Y), west = at(EYE_X - .06, EYE_Y), north = at(EYE_X, EYE_Y + .06), south = at(EYE_X, EYE_Y - .06);
  const slope = [(west[2] - east[2]) / .12, (south[2] - north[2]) / .12];
  const normal = [slope[0] * .72, slope[1] * .72, 1];
  const draw = (mesh: { vao: WebGLVertexArrayObject | null; count: number }): void => {
    gl.bindVertexArray(mesh.vao); gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_INT, 0);
  };
  return (f: Frame): void => {
    const { look, pose: p } = f;
    const shared = (s: Program): void => {
      s.use(); s.m4("uVP", f.vp); s.v3("uCam", f.eye); s.f("uParts", f.parts);
      s.v3("uShell", look.shell); s.v3("uFront", look.front); s.v3("uSuit", look.suit); s.v3("uGlow", look.glow); s.f("uGlass", look.glass);
      s.v4("uTint", f.tint[0], f.tint[1], f.tint[2], f.tint[3]); s.v4("uLevel", look.level, look.voice, f.dim, f.mask ? 1 : 0);
    };
    gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); gl.frontFace(gl.CCW);
    shared(suit);
    suit.m4("uBody", f.body); suit.f("uBreath", p.breath);
    suit.v3("uTurn", [p.yaw, p.pitch, p.roll]); suit.v3("uShift", [0, p.lift, p.lean]); suit.v3("uPivot", f.pivot);
    draw(suitMesh);
    shared(head);
    head.m4("uModel", f.model); head.v3("uEyeAt", seat); head.v4("uSweep", look.sweep, f.angle, 0, 0);
    draw(headMesh);
    shared(eye);
    eye.m4("uModel", f.model); eye.v3("uEyeAt", seat); eye.v3("uEyeNormal", normal);
    eye.v2("uGaze", f.gaze[0], f.gaze[1]);
    for (const i of [0, 1]) {
      const open = Math.max(0, 1 - f.blink[i]) * (1 - .30 * f.squint) * (1 - .42 * f.lidTop);
      eye.v2("uEye", i ? 1 : -1, Math.max(.82, Math.min(1.26, 1 + (f.size[i] - 1) * .42)));
      eye.v4("uLid", open, Math.max(0, Math.min(1, f.smile)), Math.max(0, Math.min(1, f.halfMoon)), Math.max(0, Math.min(1, f.squint)));
      eye.v4("uBrow", Math.max(0, Math.min(1, f.brow)), Math.max(0, Math.min(1, f.droop)), f.slant, 0);
      draw(lensMesh);
    }
    gl.disable(gl.CULL_FACE);
    gl.bindVertexArray(null);
  };
}
