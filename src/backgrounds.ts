import type { BroskiScene } from "./engine";
import FRAG from "./bg.frag.glsl?raw";
import { CLOUD_BG } from "./cloud-bg";

type Show = [string, number];
export type Ctl =
  | { k: string; l: string; t: "range"; min: number; max: number; step: number; def: number; show?: Show }
  | { k: string; l: string; t: "choice"; o: string[]; def: number; chips?: string[]; show?: Show }
  | { k: string; l: string; t: "toggle"; def: boolean; show?: Show }
  | { k: string; l: string; t: "color"; def: string; show?: Show };
export interface BgDef { id: string; name: string; dark: boolean; sw: string; line: string; react: string; ctl: Ctl[] }

const SPEED: Ctl = { k: "speed", l: "Speed", t: "range", min: 0.2, max: 2.5, step: 0.05, def: 1 };
const REACT: Ctl = { k: "react", l: "Voice", t: "range", min: 0, max: 2, step: 0.05, def: 1 };
const PAL3 = (chips: string[]): Ctl => ({ k: "pal", l: "Palette", t: "choice", o: ["A", "B", "C"], def: 0, chips });

/** The 11 backdrops. Order = swatch order = shader mode index. Controls map to shader slots in order (speed, react and colour are handled in JS). */
export const BGS: BgDef[] = [
  { id: "headroom", name: "Max Headroom", dark: true, line: "Neon sunburst and spinning wire cages on black, VHS scanlines.", react: "Glitch tears and ray flicker follow her voice.",
    sw: "conic-gradient(from 0deg at 50% 50%,#ff2a3d,#ff9a1f,#ffe83a,#35ff7a,#25e8ff,#ff3df2,#ff2a3d),#000",
    ctl: [PAL3(["conic-gradient(#ff2a3d,#ffe83a,#35ff7a,#25e8ff,#ff3df2,#ff2a3d)", "linear-gradient(135deg,#25e8ff 50%,#ff3df2 50%)", "linear-gradient(135deg,#ffc12a,#ff6a1f)"]),
      { k: "cages", l: "Cages", t: "choice", o: ["None", "1", "2"], def: 2 }, { k: "scan", l: "Scanlines", t: "toggle", def: true }, { k: "glitch", l: "Glitch", t: "toggle", def: true }, SPEED] },
  { id: "aurora", name: "Aurora", dark: true, line: "Green and violet curtains over a ridge line.", react: "Curtains stand taller and brighter with loudness.",
    sw: "linear-gradient(180deg,#0b1a3d 0%,#14c08a 55%,#7a4dff 75%,#02060c 100%)",
    ctl: [PAL3(["linear-gradient(135deg,#26ff80,#a64dff)", "linear-gradient(135deg,#ff4dcc,#334dff)", "linear-gradient(135deg,#ffd933,#f2261f)"]),
      { k: "height", l: "Height", t: "range", min: 0.5, max: 1.6, step: 0.05, def: 1 }, { k: "stars", l: "Stars", t: "toggle", def: true }, SPEED, REACT] },
  { id: "halftone", name: "Halftone Pop", dark: true, line: "Magenta, cyan and yellow dot screens, misregistered.", react: "Dots swell and pulse outward when talking.",
    sw: "radial-gradient(circle at 50% 50%,#ff2a88 0 22%,transparent 24%),radial-gradient(circle at 25% 30%,#19c8ff 0 14%,transparent 16%),radial-gradient(circle at 78% 72%,#ffdc1a 0 14%,transparent 16%),#0d0b14",
    ctl: [PAL3(["linear-gradient(135deg,#ff2a85 34%,#0dc7ff 34% 67%,#ffdc1a 67%)", "linear-gradient(135deg,#fff2d9,#9aa0aa)", "linear-gradient(135deg,#ff7314 34%,#e61a8c 34% 67%,#7333e6 67%)"]),
      { k: "size", l: "Dot size", t: "range", min: 0.6, max: 1.6, step: 0.05, def: 1 }, SPEED, REACT] },
  { id: "cyc", name: "Studio Cove", dark: false, line: "Soft infinity cove with a key-light pool and accent backlight.", react: "Backlight breathes with speech; lights dim on Thinking; red and green gels for error and done.",
    sw: "radial-gradient(ellipse at 50% 38%,#ffffff 0%,#e8e6e2 50%,#bdbab5 100%)",
    ctl: [{ k: "tone", l: "Tone", t: "choice", o: ["Warm", "Cool", "Neutral", "Umber"], def: 0 }, { k: "bl", l: "Backlight", t: "choice", o: ["Feeling", "Custom"], def: 0 },
      { k: "blc", l: "Color", t: "color", def: "#4f9bff", show: ["bl", 1] }, { k: "glow", l: "Glow", t: "range", min: 0, max: 1.6, step: 0.05, def: 1 }, { k: "window", l: "Window light", t: "toggle", def: true }] },
  { id: "contour", name: "Contour Field", dark: true, line: "Topographic isolines drifting over deep green.", react: "Rings spread from the head while it talks.",
    sw: "repeating-radial-gradient(circle at 40% 60%,#0f3a30 0 5px,#d6e6c0 5px 6px),#06130f",
    ctl: [PAL3(["linear-gradient(135deg,#123d33,#d6e6c0)", "linear-gradient(135deg,#0f1f52,#ccdfff)", "linear-gradient(135deg,#4a140a,#ffd199)"]),
      { k: "density", l: "Lines", t: "range", min: 0.6, max: 1.6, step: 0.05, def: 1 }, SPEED, REACT] },
  { id: "synth", name: "Synthwave Dusk", dark: true, line: "Slatted sun over a racing neon grid.", react: "Grid speed and sun glow rise with speech.",
    sw: "linear-gradient(180deg,#14003a 0%,#a3135f 48%,#ff6a3d 50%,#1a0036 50.5%,#330052 100%)",
    ctl: [PAL3(["linear-gradient(135deg,#ff1f8c,#ffeb47)", "linear-gradient(135deg,#33e6ff,#ff4de6)", "linear-gradient(135deg,#e61a1a,#fff280)"]),
      { k: "grid", l: "Grid", t: "toggle", def: true }, { k: "sun", l: "Sun", t: "toggle", def: true }, SPEED, REACT] },
  { id: "riso", name: "Riso Paper", dark: false, line: "Overprinted pink, blue and yellow on fibrous cream stock.", react: "Shapes swell with loudness; inks sit slightly off-register.",
    sw: "radial-gradient(circle at 40% 45%,#ff4d9e 0 26%,transparent 28%),radial-gradient(circle at 72% 60%,#0a79c4 0 20%,transparent 22%),radial-gradient(circle at 70% 25%,#ffe600 0 12%,transparent 14%),#f0e8d6",
    ctl: [PAL3(["linear-gradient(135deg,#ff4d9e 34%,#0078c7 34% 67%,#ffe600 67%)", "linear-gradient(135deg,#59d9b3 34%,#804dd9 34% 67%,#ff8c1a 67%)", "linear-gradient(135deg,#ff4033 34%,#1f1f33 34% 67%,#ffb380 67%)"]),
      { k: "scale", l: "Scale", t: "range", min: 0.6, max: 1.5, step: 0.05, def: 1 }, { k: "grain", l: "Grain", t: "range", min: 0, max: 1, step: 0.05, def: 0.5 }, SPEED, REACT] },
  { id: "warp", name: "Hyperspace", dark: true, line: "Stars streaking out of the head through violet nebula.", react: "Speech pushes warp speed; Thinking coasts.",
    sw: "repeating-conic-gradient(from 0deg at 50% 50%,#d9e6ff 0 1deg,transparent 1deg 9deg),radial-gradient(circle,#2a1060,#04020c)",
    ctl: [PAL3(["linear-gradient(135deg,#b3ccff,#401a80)", "linear-gradient(135deg,#ffbfff,#731f66)", "linear-gradient(135deg,#ffbf73,#802e0d)"]),
      { k: "stars", l: "Stars", t: "range", min: 0.5, max: 1.6, step: 0.05, def: 1 }, { k: "trail", l: "Trails", t: "range", min: 0.3, max: 2.2, step: 0.05, def: 1 }, SPEED, REACT] },
  { id: "mercury", name: "Liquid Mercury", dark: true, line: "Chrome metaballs orbiting the head on charcoal.", react: "Blobs swell and orbit faster when she speaks.",
    sw: "radial-gradient(circle at 35% 30%,#fff 0 6%,#9aa6b8 14%,#1a1d26 45%,transparent 48%),radial-gradient(circle at 72% 68%,#e8eefc 0 5%,#6c7790 16%,#14161d 40%,transparent 43%),#22242c",
    ctl: [{ k: "metal", l: "Metal", t: "choice", o: ["Chrome", "Gold", "Rose"], def: 0, chips: ["linear-gradient(135deg,#f2f7ff,#5b6475)", "linear-gradient(135deg,#ffe08a,#9a6a12)", "linear-gradient(135deg,#ffd0d4,#9a5560)"] },
      { k: "blobs", l: "Blobs", t: "range", min: 3, max: 8, step: 1, def: 6 }, { k: "size", l: "Size", t: "range", min: 0.7, max: 1.4, step: 0.05, def: 1 }, SPEED, REACT] },
  { id: "rain", name: "Terminal Rain", dark: true, line: "Pixel-glyph columns falling in green.", react: "Fall speed and brightness jump near the head on speech.",
    sw: "repeating-linear-gradient(90deg,#33ff77 0 2px,transparent 2px 5px),linear-gradient(180deg,transparent,#02130a 90%),#02130a",
    ctl: [{ k: "gc", l: "Glyphs", t: "choice", o: ["Green", "Amber", "Cyan", "Magenta", "Custom"], def: 0, chips: ["#33ff73", "#ffb326", "#33e6ff", "#ff4dd9", "conic-gradient(#ff4d4d,#ffd633,#4dff88,#4da6ff,#c04dff,#ff4d4d)"] },
      { k: "gcc", l: "Color", t: "color", def: "#8cff3d", show: ["gc", 4] }, { k: "size", l: "Glyph size", t: "range", min: 0.6, max: 1.8, step: 0.05, def: 1 }, SPEED, REACT] },
  CLOUD_BG,
  { id: "chroma", name: "Chroma Key", dark: false, line: "Flat keyable colour for Zoom, OBS and video calls.", react: "Stays flat on purpose so the key stays clean.",
    sw: "#00b140",
    ctl: [{ k: "key", l: "Key", t: "choice", o: ["Green", "Blue", "Magenta"], def: 0, chips: ["#00b140", "#0047bb", "#d100d1"] },
      { k: "marks", l: "Tracking marks", t: "toggle", def: false }, { k: "fall", l: "Light falloff", t: "range", min: 0, max: 1, step: 0.05, def: 0 }] },
  { id: "pinkdither", name: "Pink Dither", dark: false, line: "Flamingo pink print: a fine dot grid and big 1-bit dithered orbs drifting slowly.", react: "The orbs swell a little with her voice.",
    sw: "radial-gradient(circle at 34% 66%,#1e1e1e 0 27%,transparent 28%),radial-gradient(circle at 74% 30%,#1e1e1e 0 13%,transparent 14%),radial-gradient(#1e1e1e 0 1px,transparent 1.5px) 0 0/6px 6px,#f2879e",
    ctl: [PAL3(["linear-gradient(135deg,#f2879e,#1e1e1e)", "linear-gradient(135deg,#ffa38f,#1e1e1e)", "linear-gradient(135deg,#f78fc7,#1e1e1e)"]),
      { k: "size", l: "Dot size", t: "range", min: 0.7, max: 2, step: 0.05, def: 1 }, SPEED, REACT] },
];

const FEEL_ACC: Record<string, [number, number, number]> = {
  calm: [0.35, 0.62, 1.0], warm: [1.0, 0.62, 0.3], listening: [0.3, 0.9, 0.85], curious: [0.2, 0.85, 1.0], thinking: [0.62, 0.45, 1.0],
  unsure: [0.7, 0.55, 0.95], delighted: [1.0, 0.45, 0.8], startled: [1.0, 0.9, 0.3], angry: [1.0, 0.25, 0.2], deflated: [0.45, 0.55, 0.75],
  stern: [0.18, 0.46, 0.52], furious: [0.92, 0.12, 0.08], scream: [1, 0.51, 0.12], skeptical: [0.9, 0.66, 0.22], afraid: [0.28, 0.75, 0.9],
  cry: [.36, .61, .78],
  bashful: [.96, .67, .58], flirty: [.96, .45, .47], smitten: [1, .58, .63], softSmile: [1, .76, .58], smirk: [.85, .47, .5],
  amazed: [1, .82, .4], indignant: [.89, .44, .23],
  confused: [.85, .68, .32], sleepy: [.29, .48, .68], excited: [1, .68, .18], bored: [.48, .56, .61],
  laughing: [1, .54, .31], proud: [.91, .64, .2], relieved: [.37, .76, .84], worried: [.38, .56, .76],
  realHappy: [1, .74, .29], happyPlus: [1, .41, .28],
  disgusted: [.54, .62, .2], unimpressed: [.56, .51, .44],
};
const KEY = "broski-bg", OPT_KEY = "broski-bg-opts";
const VERT = "#version 300 es\nvoid main(){ vec2 v=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2)); gl_Position=vec4(v*2.-1.,0.,1.); }";
type Val = number | boolean | string;

// ---------------- 1.16.0 seeded backgrounds ----------------
// Any text hashes (FNV-1a + fmix32) to a 32-bit number, which drives a small integer PRNG. Everything is 32-bit integer or
// exactly specified float maths, so the same seed gives the same palette and layout on every device and reload.
export interface SeedLook { seed: string; hash: number; harmony: string; hue: number; cols: Float32Array; layout: Float32Array }
function fnv1a(str: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) { const c = str.charCodeAt(i); h = Math.imul(h ^ (c & 255), 0x01000193); h = Math.imul(h ^ (c >>> 8), 0x01000193); }
  h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;
  return h >>> 0;
}
function mulberry32(a: number): () => number {
  return () => { a = (a + 0x6d2b79f5) | 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function hsl(h: number, s: number, l: number, out: Float32Array, o: number): void {
  h = ((h % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2;
  let r = 0, g = 0, b = 0;
  if (h < 60) { r = c; g = x; } else if (h < 120) { r = x; g = c; } else if (h < 180) { g = c; b = x; }
  else if (h < 240) { g = x; b = c; } else if (h < 300) { r = x; b = c; } else { r = c; b = x; }
  out[o] = r + m; out[o + 1] = g + m; out[o + 2] = b + m;
}
const HARMONIES = ["analogous", "complementary", "triadic", "split-complementary"];
/** Trim, collapse spaces, Unicode NFC, cap at 64 characters. Empty means "no seed". */
export function cleanSeed(v: string | null | undefined): string { return (v ?? "").normalize("NFC").replace(/\s+/g, " ").trim().slice(0, 64); }
export function seedLook(seed: string): SeedLook {
  const hash = fnv1a(seed); const rnd = mulberry32(hash);
  const hue = Math.floor(rnd() * 360);
  const hi = Math.floor(rnd() * 4);
  const harmony = HARMONIES[hi];
  let h2: number, h3: number;
  if (hi === 0) { const d = 24 + rnd() * 22; h2 = hue + d; h3 = hue - d; }
  else if (hi === 1) { h2 = hue + 180; h3 = hue + 180 + (rnd() - 0.5) * 36; }
  else if (hi === 2) { const dir = rnd() < 0.5 ? 1 : -1; h2 = hue + 120 * dir; h3 = hue - 120 * dir; }
  else { h2 = hue + 150; h3 = hue + 210; }
  const sat = 0.62 + rnd() * 0.26, lit = 0.52 + rnd() * 0.1;
  const cols = new Float32Array(12);
  hsl(hue, sat, lit, cols, 0);                                   // A: main ink
  hsl(h2, sat * 0.95, Math.min(0.66, lit + 0.04), cols, 3);      // B: second ink
  hsl(h3, Math.min(0.95, sat + 0.1), 0.66 + rnd() * 0.12, cols, 6); // C: highlight
  hsl(hue + (rnd() - 0.5) * 30, 0.45 + rnd() * 0.25, 0.16 + rnd() * 0.08, cols, 9); // D: base tint
  const layout = new Float32Array(4);
  layout[0] = (rnd() - 0.5) * 0.6;          // x shift
  layout[1] = (rnd() - 0.5) * 0.4;          // y shift
  layout[2] = (rnd() - 0.5) * Math.PI;      // angle
  layout[3] = 0.86 + rnd() * 0.28;          // scale
  return { seed, hash, harmony, hue, cols, layout };
}
const hexRgb = (h: string): [number, number, number] => { const n = parseInt(h.replace("#", "").padEnd(6, "0").slice(0, 6), 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };

export class BgLayer {
  on = false; mode = 0; fixedTime: number | null = null; forceE: number | null = null; pinQuality = false;
  opts: Record<string, Record<string, Val>> = {};
  private gl: WebGL2RenderingContext; private prog: WebGLProgram; private loc = new Map<string, WebGLUniformLocation | null>();
  private e = 0; private st = [0, 0, 0, 0]; private raf = 0; private last = performance.now(); private lastDraw = 0; private tAcc = 0; private ema = 16; private slow = 0;
  private acc = [0.35, 0.62, 1.0]; private q = 0; private reduce: MediaQueryList; private uo = new Float32Array(8);
  frameMs = 0;
  // 1.16.0 seed state. Hashed once per seed change; per frame we only upload the (possibly lerping) values.
  seed = ""; seedInfo: SeedLook | null = null;
  private sFrom = new Float32Array(17); private sTo = new Float32Array(17); private sCur = new Float32Array(17);
  private sT0 = -1; private sDur = 300; private sLerp = false;
  constructor(private canvas: HTMLCanvasElement, private scene: BroskiScene) {
    const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, powerPreference: "low-power" });
    if (!gl) throw new Error("WebGL2 unavailable for backgrounds");
    this.gl = gl;
    const mk = (type: number, src: string): WebGLShader => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? "shader"); return s; };
    const p = gl.createProgram()!; gl.attachShader(p, mk(gl.VERTEX_SHADER, VERT)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? "link");
    this.prog = p;
    this.reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
  }
  private u(n: string): WebGLUniformLocation | null { if (!this.loc.has(n)) this.loc.set(n, this.gl.getUniformLocation(this.prog, n)); return this.loc.get(n)!; }
  get def(): BgDef { return BGS[this.mode]; }
  val(c: Ctl, id = this.def.id): Val { const v = this.opts[id]?.[c.k]; return v === undefined ? c.def : v; }
  // Shared looks override only the current backdrop for this session.
  // Never export a free-text seed or write incoming parameters to storage.
  shareOptions(params: URLSearchParams): void {
    params.set("backdrop", "1");
    for (const ctl of this.def.ctl) {
      const value = this.val(ctl);
      if (value !== ctl.def) params.set("b_" + ctl.k, String(value));
    }
  }
  readOptions(params: URLSearchParams, mode: number): void {
    if (params.get("backdrop") !== "1") return;
    const def = BGS[mode];
    const opts: Record<string, Val> = {};
    for (const ctl of def.ctl) {
      const raw = params.get("b_" + ctl.k);
      if (!raw) continue;
      const n = Number(raw);
      if (ctl.t === "toggle" && (raw === "true" || raw === "false")) opts[ctl.k] = raw === "true";
      if (ctl.t === "color" && /^#[0-9a-f]{6}$/i.test(raw)) opts[ctl.k] = raw;
      if (ctl.t === "choice" && Number.isInteger(n) && n >= 0 && n < ctl.o.length) opts[ctl.k] = n;
      if (ctl.t === "range" && n >= ctl.min && n <= ctl.max) opts[ctl.k] = n;
    }
    this.opts[def.id] = opts;
  }
  num(k: string, fallback: number): number { const c = this.def.ctl.find((x) => x.k === k); return c ? Number(this.val(c)) : fallback; }
  setOpt(k: string, v: Val): void { const id = this.def.id; (this.opts[id] ??= {})[k] = v; this.saveOpts(); }
  resetOpts(): void { delete this.opts[this.def.id]; this.saveOpts(); }
  private saveOpts(): void { try { localStorage.setItem(OPT_KEY, JSON.stringify(this.opts)); } catch { /* storage blocked */ } }
  loadOpts(): void { try { const j = JSON.parse(localStorage.getItem(OPT_KEY) ?? "{}"); if (j && typeof j === "object") this.opts = j; } catch { /* bad json */ } }
  set(on: boolean, mode?: number): void {
    if (mode !== undefined) this.mode = mode;
    this.on = on; this.canvas.hidden = !on; this.scene.bgOn = on;
    document.body.classList.toggle("bg-on", on);
    document.body.classList.toggle("bg-dark", on && BGS[this.mode].dark);
    cancelAnimationFrame(this.raf);
    if (on) { this.last = performance.now(); this.lastDraw = 0; this.loop(); }
  }
  private loop = (): void => {
    this.raf = requestAnimationFrame(this.loop);
    const now = performance.now(); const phone = window.innerWidth <= 640;
    if (this.fixedTime === null && now - this.lastDraw < (phone ? 31 : 15)) return;   // phones draw the backdrop at 30 fps
    this.draw(now);
  };
  private draw(now: number): void {
    const gl = this.gl, c = this.canvas; const dt = Math.min(0.1, (now - this.last) / 1000); this.last = now;
    const interval = now - this.lastDraw; this.lastDraw = now;
    const cssW = c.clientWidth || 1, cssH = c.clientHeight || 1; const phone = window.innerWidth <= 640;
    if (this.q === 0) this.q = phone ? 0.5 : Math.min(window.devicePixelRatio || 1, 1.5) * 0.8;
    // adaptive resolution: if backdrop frames keep arriving slowly, render fewer pixels
    if (!this.pinQuality && interval > 0 && interval < 400) {
      this.ema += (interval - this.ema) * 0.1;
      if (this.ema > (phone ? 52 : 36)) { if (++this.slow > 20 && this.q > 0.3) { this.q *= 0.85; this.slow = 0; this.ema = phone ? 33 : 16; } } else this.slow = 0;
    }
    const W = Math.max(2, Math.round(cssW * this.q)), H = Math.max(2, Math.round(cssH * this.q));
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    const reduce = this.reduce.matches; const def = this.def;
    const speed = (this.num("speed", 1)) * (reduce ? 0.15 : 1);
    this.tAcc += dt * speed;
    // loudness proxy: mouth opening while talking, with a quick attack and slower release
    const m = this.scene.mouthState(); const talking = this.scene.isTalking();
    let tgt = Math.max(0, Math.min(1, m.open * m.vis * 1.25)); if (talking) tgt = Math.max(tgt, 0.45); if (this.forceE !== null) tgt = this.forceE;
    // forceE is the test hook that pins the loudness. Snap to it: easing toward it takes as many frames as the machine can draw, so under load two samples would differ in the last bits.
    if (this.forceE !== null) this.e = tgt; else this.e += (tgt - this.e) * (1 - Math.exp(-dt * (tgt > this.e ? 18 : 5)));
    const react = Math.min(2, this.num("react", 1)) * (reduce ? 0.5 : 1);
    const a = this.scene.assist; const th = a === "thinking" || a === "searching" || a === "loading" || a === "reading" || a === "waiting" ? 1 : 0;
    const sTgt = [th, a === "error" ? 1 : 0, a === "done" ? 1 : 0, a === "listening" ? 1 : 0];
    for (let i = 0; i < 4; i++) this.st[i] += (sTgt[i] - this.st[i]) * (1 - Math.exp(-dt * 6));
    const f = FEEL_ACC[this.scene.feeling] ?? FEEL_ACC.calm; for (let i = 0; i < 3; i++) this.acc[i] += (f[i] - this.acc[i]) * (1 - Math.exp(-dt * 5));
    // option slots: every control except speed, react and colour, in order
    let slot = 0; let col: [number, number, number] = [1, 1, 1]; const uo = this.uo; uo.fill(0);
    for (const ctl of def.ctl) {
      if (ctl.k === "speed" || ctl.k === "react") continue;
      const v = this.val(ctl);
      if (ctl.t === "color") { col = hexRgb(String(v)); continue; }
      uo[slot++] = ctl.t === "toggle" ? (v ? 1 : 0) : Number(v);
    }
    const hb = this.scene.headBox();
    gl.viewport(0, 0, W, H); gl.useProgram(this.prog);
    gl.uniform2f(this.u("uRes"), W, H); gl.uniform2f(this.u("uCss"), cssW, cssH);
    gl.uniform1f(this.u("uTime"), this.fixedTime ?? this.tAcc);
    gl.uniform1f(this.u("uE"), Math.min(1.4, this.e * react));
    gl.uniform2f(this.u("uHead"), hb.x / cssW, hb.y / cssH); gl.uniform1f(this.u("uHR"), hb.ry / cssH);
    gl.uniform3f(this.u("uAcc"), this.acc[0], this.acc[1], this.acc[2]);
    gl.uniform4f(this.u("uSt"), this.st[0], this.st[1], this.st[2], this.st[3]);
    gl.uniform1i(this.u("uMode"), this.mode);
    gl.uniform1fv(this.u("uO"), uo); gl.uniform3f(this.u("uCol"), col[0], col[1], col[2]);
    gl.uniform1f(this.u("uCalm"), reduce ? 1 : 0);
    this.advanceSeed(now); const sc = this.sCur;
    gl.uniform1f(this.u("uSeedK"), sc[0]);
    gl.uniform3f(this.u("uSA"), sc[1], sc[2], sc[3]); gl.uniform3f(this.u("uSB"), sc[4], sc[5], sc[6]);
    gl.uniform3f(this.u("uSC"), sc[7], sc[8], sc[9]); gl.uniform3f(this.u("uSD"), sc[10], sc[11], sc[12]);
    gl.uniform4f(this.u("uSL"), sc[13], sc[14], sc[15], sc[16]);
    // 1.18.1: uDim was only lowered for the removed ASCII style; it stays 1 so backgrounds keep full brightness.
    gl.uniform1f(this.u("uDim"), 1);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  /** Apply a seed ("" clears it). Colours and layout ease over 300 ms unless animate is false or reduced motion is on. */
  setSeed(seed: string, animate = true): void {
    seed = cleanSeed(seed);
    if (seed === this.seed && (seed === "" || this.seedInfo)) return;
    const from = this.sCur;
    // start the ease from whatever is on screen now
    this.advanceSeed(performance.now());
    this.sFrom.set(this.sCur);
    this.seed = seed; this.seedInfo = seed ? seedLook(seed) : null;
    const to = this.sTo; to.fill(0);
    if (this.seedInfo) { to[0] = 1; to.set(this.seedInfo.cols, 1); to.set(this.seedInfo.layout, 13); }
    else { to.set(from.subarray(1), 1); }   // clearing: fade the mix out, keep the colours while they fade
    if (from[0] === 0 && to[0] === 1) this.sFrom.set(to.subarray(1), 1), this.sFrom.set(to.subarray(13), 13);   // first seed: fade colours in, no colour sweep from black
    const still = !animate || this.reduce.matches;
    if (still) { this.sCur.set(to); this.sLerp = false; }
    else { this.sT0 = performance.now(); this.sLerp = true; }
  }
  private advanceSeed(now: number): void {
    if (!this.sLerp) return;
    const t = Math.min(1, Math.max(0, (now - this.sT0) / this.sDur));
    const e = 1 - Math.pow(1 - t, 3);   // ease-out
    for (let i = 0; i < 17; i++) this.sCur[i] = this.sFrom[i] + (this.sTo[i] - this.sFrom[i]) * e;
    if (t >= 1) { this.sCur.set(this.sTo); this.sLerp = false; }
  }
  /** Test hook: the seed values the shader gets (after the ease), plus a fresh read of the canvas pixels. */
  seedState(): { seed: string; hash: number | null; harmony: string | null; k: number; cols: number[]; layout: number[]; lerping: boolean; target: number[] } {
    this.advanceSeed(performance.now()); const c = this.sCur;
    return { seed: this.seed, hash: this.seedInfo?.hash ?? null, harmony: this.seedInfo?.harmony ?? null, k: c[0], cols: Array.from(c.subarray(1, 13)), layout: Array.from(c.subarray(13, 17)), lerping: this.sLerp, target: Array.from(this.sTo) };
  }
  /** Test hook: draw once now and read back a grid of pixels from the background canvas (works without preserveDrawingBuffer). */
  pixels(nx = 24, ny = 16): number[] {
    this.draw(performance.now());
    const gl = this.gl, W = this.canvas.width, H = this.canvas.height; const px = new Uint8Array(4); const out: number[] = [];
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      gl.readPixels(Math.floor((i + 0.5) * W / nx), Math.floor((j + 0.5) * H / ny), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      out.push(px[0], px[1], px[2]);
    }
    return out;
  }
  /** Test hook: milliseconds for N synchronous draws at the current size (includes a GPU finish). */
  bench(n: number): number { const t0 = performance.now(); for (let i = 0; i < n; i++) { this.draw(performance.now()); this.gl.finish(); } return (performance.now() - t0) / n; }
}

const SLIDERS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h9M17 8h3M4 16h3M11 16h9" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="15" cy="8" r="2.2" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="9" cy="16" r="2.2" fill="none" stroke="currentColor" stroke-width="2"/></svg>';

export function initBackgrounds(scene: BroskiScene): BgLayer {
  const cv = document.getElementById("bgview") as HTMLCanvasElement;
  const layer = new BgLayer(cv, scene); layer.loadOpts();
  if (new URLSearchParams(location.search).has("bgq")) layer.pinQuality = true;
  const row = document.getElementById("bgrow")!; const sw = document.getElementById("bgswitch")!; const nameEl = document.getElementById("bgname")!;
  const picks = document.getElementById("bgpick")!; const optBtn = document.getElementById("bgopt") as HTMLButtonElement;
  const panel = document.getElementById("bgopts")!; const body = document.getElementById("bgo-body")!; const title = document.getElementById("bgo-title")!;
  const btns: HTMLButtonElement[] = [];
  BGS.forEach((b, i) => {
    const el = document.createElement("button"); el.type = "button"; el.className = "bgsw"; el.dataset.bg = b.id; el.title = b.name + ". " + b.line;
    el.setAttribute("role", "radio"); el.setAttribute("aria-label", b.name); el.setAttribute("aria-checked", "false");
    el.innerHTML = '<span class="bgsw-i" style="background:' + b.sw + '"></span>';
    el.addEventListener("click", () => {
      if (layer.on && layer.mode === i) { togglePanel(); return; }   // second tap on the selected swatch opens its options
      apply(true, i);
    });
    picks.appendChild(el); btns.push(el);
  });
  optBtn.innerHTML = SLIDERS;
  function sync(): void {
    sw.setAttribute("aria-pressed", String(layer.on)); sw.classList.toggle("on", layer.on); row.classList.toggle("off", !layer.on);
    btns.forEach((b, i) => { const sel = i === layer.mode; b.classList.toggle("sel", sel); b.setAttribute("aria-checked", String(sel && layer.on)); });
    nameEl.textContent = layer.on ? BGS[layer.mode].name : "Off";
    document.getElementById("sila-note")!.hidden = !layer.on;
    optBtn.disabled = !layer.on; optBtn.setAttribute("aria-expanded", String(open));
  }
  let open = false;
  function setPanel(v: boolean): void {
    open = v && layer.on; panel.classList.toggle("open", open); panel.setAttribute("aria-hidden", String(!open));
    (panel as HTMLElement & { inert: boolean }).inert = !open; document.body.classList.toggle("bgo-open", open); optBtn.setAttribute("aria-expanded", String(open));
    if (open) build();
  }
  function togglePanel(): void { setPanel(!open); }
  function apply(on: boolean, mode?: number): void {
    layer.set(on, mode); try { localStorage.setItem(KEY, on ? BGS[layer.mode].id : "off"); } catch { /* storage blocked */ }
    if (!on) setPanel(false); else if (open) build();
    sync(); syncSeed();
  }
  function visible(c: Ctl): boolean { if (!c.show) return true; const d = layer.def.ctl.find((x) => x.k === c.show![0])!; return Number(layer.val(d)) === c.show[1]; }
  function build(): void {
    const def = layer.def; title.textContent = def.name; body.textContent = "";
    const rows: [Ctl, HTMLElement][] = [];
    for (const c of def.ctl) {
      const r = document.createElement("div"); r.className = "bgo-row"; r.dataset.k = c.k;
      const lab = document.createElement("span"); lab.className = "bgo-l"; lab.textContent = c.l; r.appendChild(lab);
      const v = layer.val(c);
      if (c.t === "range") {
        const inp = document.createElement("input"); inp.type = "range"; inp.min = String(c.min); inp.max = String(c.max); inp.step = String(c.step); inp.value = String(v); inp.setAttribute("aria-label", c.l);
        const out = document.createElement("span"); out.className = "bgo-v";
        const paint = (): void => { const n = Number(inp.value); inp.style.setProperty("--p", ((n - c.min) / (c.max - c.min)) * 100 + "%"); out.textContent = c.step >= 1 ? String(n) : n.toFixed(2).replace(/0$/, ""); };
        inp.addEventListener("input", () => { layer.setOpt(c.k, Number(inp.value)); paint(); });
        paint(); const w = document.createElement("div"); w.className = "bgo-rng"; w.append(inp, out); r.appendChild(w);
      } else if (c.t === "choice") {
        const g = document.createElement("div"); g.className = "bgo-seg" + (c.chips ? " chips" : ""); g.setAttribute("role", "radiogroup"); g.setAttribute("aria-label", c.l);
        const palName = ["A", "B", "C"];
        c.o.forEach((name, i) => {
          const b = document.createElement("button"); b.type = "button"; b.setAttribute("role", "radio");
          const label = c.k === "pal" ? ["Classic", "Duo", "Warm"][i] ?? palName[i] : name;
          b.setAttribute("aria-label", label); b.title = label;
          if (c.chips) b.innerHTML = '<i style="background:' + c.chips[i] + '"></i>'; else b.textContent = name;
          b.setAttribute("aria-checked", String(Number(v) === i));
          b.addEventListener("click", () => { layer.setOpt(c.k, i); g.querySelectorAll("button").forEach((x, j) => x.setAttribute("aria-checked", String(j === i))); rows.forEach(([cc, el]) => { el.hidden = !visible(cc); }); });
          g.appendChild(b);
        });
        r.appendChild(g);
      } else if (c.t === "toggle") {
        const b = document.createElement("button"); b.type = "button"; b.className = "bgo-sw"; b.setAttribute("role", "switch"); b.setAttribute("aria-label", c.l); b.setAttribute("aria-checked", String(!!v));
        b.innerHTML = "<span></span>";
        b.addEventListener("click", () => { const nv = b.getAttribute("aria-checked") !== "true"; b.setAttribute("aria-checked", String(nv)); layer.setOpt(c.k, nv); });
        r.appendChild(b);
      } else {
        const inp = document.createElement("input"); inp.type = "color"; inp.className = "bgo-col"; inp.value = String(v); inp.setAttribute("aria-label", c.l);
        inp.addEventListener("input", () => layer.setOpt(c.k, inp.value)); r.appendChild(inp);
      }
      rows.push([c, r]); body.appendChild(r);
    }
    rows.forEach(([cc, el]) => { el.hidden = !visible(cc); });
  }
  // palette names per background (shown as tooltips and read by screen readers)
  const PAL_NAMES: Record<string, string[]> = { headroom: ["Classic", "Cyan and magenta", "Amber"], aurora: ["Boreal", "Violet", "Solar"], halftone: ["Pop", "Mono ink", "Sunset"], contour: ["Forest", "Ink blue", "Ember"], synth: ["Dusk", "Miami", "Gold"], riso: ["Classic", "Garden", "Red and black"], warp: ["Ice", "Nebula", "Ember"], pinkdither: ["Flamingo", "Peach", "Bubblegum"] };
  document.getElementById("bgo-reset")!.addEventListener("click", () => { layer.resetOpts(); build(); });
  document.getElementById("bgo-close")!.addEventListener("click", () => setPanel(false));
  optBtn.addEventListener("click", togglePanel);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && open) { setPanel(false); (btns[layer.mode] as HTMLElement | undefined)?.focus(); } });
  sw.addEventListener("click", () => apply(!layer.on));
  let saved: string | null = null; try { saved = localStorage.getItem(KEY); } catch { /* storage blocked */ }
  const params = new URLSearchParams(location.search);
  const q = params.get("bg"); if (q) saved = q;
  const si = BGS.findIndex((b) => b.id === saved);
  if (q && si >= 0) layer.readOptions(params, si);
  // Sila opens on its chamber unless a shared look explicitly includes a backdrop.
  layer.set(si >= 0 && (scene.styleId !== "sila" || !!q), Math.max(0, si));
  let previousStyle = scene.styleId;
  const onChange = scene.onChange;
  scene.onChange = () => {
    const enteringSila = scene.styleId === "sila" && previousStyle !== "sila";
    previousStyle = scene.styleId;
    if (enteringSila && layer.on) apply(false);
    onChange?.();
  };
  setPanel(false); sync();
  // named palette tooltips
  const patchNames = (): void => { const n = PAL_NAMES[layer.def.id]; if (!n) return; body.querySelectorAll('.bgo-row[data-k="pal"] button').forEach((b, i) => { b.setAttribute("aria-label", n[i]); (b as HTMLElement).title = n[i]; }); };
  new MutationObserver(patchNames).observe(body, { childList: true });
  // ---------------- 1.16.0 seed field (Edit → Look → Background) ----------------
  const seedIn = document.getElementById("bgseed") as HTMLInputElement | null;
  const seedRand = document.getElementById("bgseedrand") as HTMLButtonElement | null;
  const seedClear = document.getElementById("bgseedclear") as HTMLButtonElement | null;
  const seedStat = document.getElementById("seedstat");
  let capTimer = 0; let seedCaption = false;
  function caption(text: string, ms = 2200): void {
    const bar = document.getElementById("livebar"), txt = document.getElementById("livetext"), say = document.getElementById("saybox");
    if (!bar || !txt) return;
    // don't cover a live camera or voice caption that is on screen
    const live = (window as unknown as { broskiLive?: { camera?: () => string; ear?: () => string } }).broskiLive;
    if (!bar.hidden && !seedCaption) return;
    if (say && !say.hidden) return;
    if (live?.camera && live.camera() !== "off") return;
    clearTimeout(capTimer); seedCaption = true;
    txt.textContent = text; bar.dataset.kind = "info"; bar.hidden = false;
    bar.classList.remove("in"); void bar.offsetWidth; bar.classList.add("in");
    capTimer = window.setTimeout(() => { if (seedCaption) { bar.hidden = true; seedCaption = false; } }, ms);
  }
  function writeUrl(seed: string): void {
    try { const u = new URL(location.href); if (seed) u.searchParams.set("seed", seed); else u.searchParams.delete("seed"); history.replaceState(history.state, "", u.pathname + u.search + u.hash); } catch { /* ignore */ }
  }
  function syncSeed(): void {
    if (!seedIn) return;
    const on = layer.seed !== "";
    if (seedIn.value !== layer.seed && document.activeElement !== seedIn) seedIn.value = layer.seed;
    if (seedClear) seedClear.disabled = !on && seedIn.value === "";
    seedStat?.classList.toggle("on", on);
    if (seedStat) seedStat.textContent = on ? "Background: " + layer.seed + (layer.on ? "" : " (background is off)") + (layer.on && layer.def.id === "chroma" ? ". Chroma Key keeps its key colour." : "") : "No seed. Default background.";
  }
  /** Apply a seed from the UI or the URL. A seed needs a visible background, so it turns the saved or first background on. */
  function applySeed(raw: string, opts: { caption?: boolean; animate?: boolean; url?: boolean } = {}): void {
    const seed = cleanSeed(raw);
    const changed = seed !== layer.seed;
    layer.setSeed(seed, opts.animate ?? true);
    if (seed && !layer.on) { let saved: string | null = null; try { saved = localStorage.getItem(KEY); } catch { /* storage blocked */ } const i = BGS.findIndex((b) => b.id === saved); apply(true, i >= 0 ? i : 0); }
    if (opts.url ?? true) writeUrl(seed);
    if (seedIn && document.activeElement !== seedIn) seedIn.value = seed;
    if (seedIn && !seed) seedIn.value = "";
    syncSeed();
    if ((opts.caption ?? true) && changed) {
      if (seed) caption(layer.def.id === "chroma" && layer.on ? "Background: " + seed + " (Chroma Key keeps its key colour)" : "Background: " + seed);
      else caption("Background: default");
    }
  }
  if (seedIn) {
    let deb = 0;
    seedIn.addEventListener("input", () => { clearTimeout(deb); if (seedClear) seedClear.disabled = layer.seed === "" && seedIn.value === ""; deb = window.setTimeout(() => applySeed(seedIn.value), 350); });
    seedIn.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); clearTimeout(deb); applySeed(seedIn.value); seedIn.blur(); } if (e.key === "Escape") { seedIn.value = layer.seed; seedIn.blur(); } });
    seedIn.addEventListener("blur", () => { clearTimeout(deb); if (cleanSeed(seedIn.value) !== layer.seed) applySeed(seedIn.value); else seedIn.value = layer.seed; });
    seedRand?.addEventListener("click", () => {
      const words = ["comet", "maple", "harbor", "pixel", "lunar", "ember", "coral", "atlas", "nova", "willow", "cobalt", "pepper", "falcon", "meadow", "quartz", "tiger"];
      let s = ""; for (let i = 0; i < 8 && (s === "" || s === layer.seed); i++) s = words[Math.floor(Math.random() * words.length)] + "-" + Math.floor(Math.random() * 90 + 10);
      seedIn.value = s; applySeed(s);
    });
    seedClear?.addEventListener("click", () => { clearTimeout(deb); seedIn.value = ""; applySeed(""); });
  }
  const qSeed = cleanSeed(new URLSearchParams(location.search).get("seed"));
  if (qSeed && (scene.styleId !== "sila" || layer.on)) applySeed(qSeed, { animate: false });
  else {
    if (qSeed) layer.setSeed(qSeed, false);
    else if (params.has("seed")) writeUrl("");
    syncSeed();
  }

  (window as unknown as { broskiBg: unknown }).broskiBg = { layer, BGS, apply, setPanel: (v: boolean) => setPanel(v), isOpen: () => open, applySeed, seedLook };
  return layer;
}
