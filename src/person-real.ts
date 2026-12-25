import { shapeAlloy } from "./alloy-head";
import { createAlloyBody } from "./alloy-body";
// 1.25.5 Realistic Person (Wayne pt64u "ship this version"): an optional Person look that renders the CC0 MakeHuman/MPFB2 head
// from the /workspace/broski-person-real pass-2 preview. Loaded lazily (dynamic import + assets in /person-real/) only when the
// Realistic look is picked. Raw WebGL2. Shape sliders map to the coarse morphs (debounced, then Catmull-Clark once on the CPU);
// face state (jaw, blink, smile, brow) runs as GPU morph attributes every frame; hair and lash cards are rebuilt from the morphed mesh.
import { ageCheeks, ageProfile } from "./person-age";
import { hairMotion } from "./person-hair-motion";
import { hairShade, looseHair, type HairCard as CardFn } from "./person-hair";
import { browAtlas, eyeAim, followLid } from "./person-eyes";
import { beardCoverage, fadeLine, hairEdge, hairlineDensity, ROOT_DATA, sculptLips, sculptProfile, strandRoots } from "./person-groom";
import { MOUTH_CENTER, rim as lipRim, sealMouth } from "./person-mouth";
import { TONGUE_VS, tongueFS } from "./person-mouth-shader";
import { poseTongue, RINGS, SPOKES, TONGUE_FLOATS, tongueIndices } from "./person-tongue";
import { noseSculptor } from "./person-nose";
import { fitBlink, fitRim, growLashes, LASH_FLOATS, LOWER_RIM, mirrorRim, rimCurve, UPPER_RIM, type RimFit } from "./person-lashes";
import { LASH_FS, LASH_VS, PERSON_EYE_FS } from "./person-eye-shader";
import { EARRING_FLOATS, earringMesh, LOBES } from "./person-earrings";
import { EARRING_FS, EARRING_VS } from "./person-earring-shader";
import { CARD_FLOATS, CLIPPED, COIL_FLOATS, COIL_STYLES, CORE_FLOATS, growCoils } from "./person-coils";
import { CARD_FS, CARD_VS, COIL_FS, COIL_VS, CORE_FS, CORE_VS, CROP_FS, CROP_VS } from "./person-coil-shader";
import { PAINT_FS, PAINT_VS, paintCurls } from "./person-curl-paint";
import { NOISE, SKIN_VS, SKIN_FS, HAIR_VS, HAIR_FS, EYE_VS, EYE_FS } from "./person-real-shaders";
import type { PersonParams } from "./person-params";
import { BARE_LIPS, SKIN, eyeHex, FADED, HAIR_KEYS, HAIR_USES, hairHex, LINED, shirtHex, LIPS, HIGHLIGHT, SILVER_HIGHLIGHT } from "./person-params";
import type { PersonFrame } from "./person-gl";
import { lensFront } from "./person-geo";

type M4 = Float32Array;
// Front of the lower lip and chin on the midline, from the rim down.
const LIP_FRONT = [493, 494, 513, 495, 496, 492, 491, 724, 733, 2026, 2075, 2035, 2089];
// The lower inner rim from the midline to one corner.
const LIP_OPENING = [523, 517, 518, 519, 446, 445, 1749, 435, 434, 1772];
const FIT = 5.2, FIT_Y = -0.176;   // meters (MPFB, eyes at y 0.028) to Person head space (eyes at y -0.03)
const hexLin = (h: string): number[] => [1, 3, 5].map((i) => Math.pow(parseInt(h.slice(i, i + 2), 16) / 255, 2.2));
function mul(a: ArrayLike<number>, b: ArrayLike<number>): M4 { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; }
const Tm = (x: number, y: number, z: number): M4 => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]);
const Sm = (s: number): M4 => new Float32Array([s, 0, 0, 0, 0, s, 0, 0, 0, 0, s, 0, 0, 0, 0, 1]);
function inv4(m: ArrayLike<number>): M4 {
  const a = Array.from(m), o = new Float32Array(16);
  const b00 = a[0]*a[5]-a[1]*a[4], b01 = a[0]*a[6]-a[2]*a[4], b02 = a[0]*a[7]-a[3]*a[4], b03 = a[1]*a[6]-a[2]*a[5], b04 = a[1]*a[7]-a[3]*a[5], b05 = a[2]*a[7]-a[3]*a[6];
  const b06 = a[8]*a[13]-a[9]*a[12], b07 = a[8]*a[14]-a[10]*a[12], b08 = a[8]*a[15]-a[11]*a[12], b09 = a[9]*a[14]-a[10]*a[13], b10 = a[9]*a[15]-a[11]*a[13], b11 = a[10]*a[15]-a[11]*a[14];
  const d = 1 / (b00*b11 - b01*b10 + b02*b09 + b03*b08 - b04*b07 + b05*b06 || 1e-9);
  o[0]=(a[5]*b11-a[6]*b10+a[7]*b09)*d; o[1]=(a[2]*b10-a[1]*b11-a[3]*b09)*d; o[2]=(a[13]*b05-a[14]*b04+a[15]*b03)*d; o[3]=(a[10]*b04-a[9]*b05-a[11]*b03)*d;
  o[4]=(a[6]*b08-a[4]*b11-a[7]*b07)*d; o[5]=(a[0]*b11-a[2]*b08+a[3]*b07)*d; o[6]=(a[14]*b02-a[12]*b05-a[15]*b01)*d; o[7]=(a[8]*b05-a[10]*b02+a[11]*b01)*d;
  o[8]=(a[4]*b10-a[5]*b08+a[7]*b06)*d; o[9]=(a[1]*b08-a[0]*b10-a[3]*b06)*d; o[10]=(a[12]*b04-a[13]*b02+a[15]*b00)*d; o[11]=(a[9]*b02-a[8]*b04-a[11]*b00)*d;
  o[12]=(a[5]*b07-a[4]*b09-a[6]*b06)*d; o[13]=(a[0]*b09-a[1]*b07+a[2]*b06)*d; o[14]=(a[13]*b01-a[12]*b03-a[14]*b00)*d; o[15]=(a[8]*b03-a[9]*b01+a[10]*b00)*d;
  return o;
}
const xf = (m: M4, v: number[], w: number): number[] => [0, 1, 2].map((r) => m[r] * v[0] + m[4 + r] * v[1] + m[8 + r] * v[2] + m[12 + r] * w);
// Interpolate in perceptual space so the first strands don't wash out dark hair.
function silverMix(color: number[], amount: number): number[] {
  return amount ? color.map((v, i) => (Math.sqrt(v) * (1 - amount) + (.87 - .012 * i) * amount) ** 2) : color;
}
const sgn = (v: number): number => (v - 50) / 50;

export interface RealState { ready: boolean; error: string | null; builds: number; lastBuildMs: number; loadMs: number; hairTris: number }

export class RealisticRenderer {
  state: RealState = { ready: false, error: null, builds: 0, lastBuildMs: 0, loadMs: 0, hairTris: 0 };
  stats = { builds: 0, lastBuildMs: 0, tris: 0, coarse: false };
  private gl: WebGL2RenderingContext;
  private p: PersonParams | null = null; private pendingT = 0; private applied = "";
  private impl: Awaited<ReturnType<typeof makeImpl>> | null = null;
  constructor(gl: WebGL2RenderingContext, base = "/person-real/") {
    this.gl = gl; const t0 = performance.now();
    makeImpl(gl, base).then((im) => { this.impl = im; this.state.ready = true; this.state.loadMs = performance.now() - t0; if (this.p) this.build(); })
      .catch((e) => { this.state.error = String(e); console.warn("Realistic Person failed to load", e); });
    (window as unknown as { __personReal?: RealState }).__personReal = this.state;
  }
  get rig() { return this.impl?.rig; }
  get ready(): boolean { return this.state.ready; }
  private alloy = false;
  /** Combine rapid slider input, then draw the final shape on the release frame. */
  setParams(p: PersonParams, alloy = false, finishedDrag = false): void {
    // Never show the last person's hair or anatomy on a newly selected android.
    const switched = alloy !== this.alloy;
    this.alloy = alloy;
    this.p = { ...p }; if (!this.impl) return;
    clearTimeout(this.pendingT);
    if (finishedDrag || switched || !this.applied) this.build();
    else this.pendingT = window.setTimeout(() => this.build(), 140);
  }
  private build(): void {
    if (!this.impl || !this.p) return; const sig = this.alloy ? "alloy" : JSON.stringify(this.p); if (sig === this.applied) return;
    const t0 = performance.now(); this.impl.rebuild(this.p, this.alloy); this.applied = sig;
    this.state.builds++; this.state.lastBuildMs = performance.now() - t0; this.state.hairTris = this.impl.hairTris();
    this.stats = { builds: this.state.builds, lastBuildMs: this.state.lastBuildMs, tris: this.impl.tris(), coarse: false };
  }
  headMatrix(model: M4): M4 { const hs = this.p ? 1 + 0.1 * sgn(this.p.head) : 1; return mul(model, mul(Tm(0, -0.45, 0), mul(Sm(hs), Tm(0, 0.45, 0)))); }
  anchors(): { eyes: number[]; nose: number[]; mouth: number[]; face: number[]; hs: number } {
    const hs = this.p ? 1 + 0.1 * sgn(this.p.head) : 1;
    return { eyes: [0, 0.028 * FIT + FIT_Y, 0.075 * FIT], nose: [0, 0.002 * FIT + FIT_Y, 0.1 * FIT], mouth: [0, -0.036 * FIT + FIT_Y, 0.088 * FIT], face: [0, -0.1, 0.4], hs };
  }
  /** Fit the front of the glasses to the sculpt, independent of the stylized eye radius. */
  accMatrix(model: M4, st: { ex: number; ey: number; ez: number; R: number }): { matrix: M4; sideX: number } | null {
    if (!this.impl) return null; const e = this.impl.eyeL();
    const rx = e[0] * FIT, ry = e[1] * FIT + FIT_Y;
    const k = rx / st.ex;
    const matrix = mul(this.headMatrix(model), mul(Tm(0, ry - .009, this.impl.frameDepth() * FIT), mul(Sm(k), Tm(0, -st.ey, -lensFront(st)))));
    return { matrix, sideX: this.impl.temple() * FIT / k };
  }
  draw(F: PersonFrame): void {
    if (!this.impl || !this.p) return;
    const fit = mul(Tm(0, FIT_Y, 0), Sm(FIT));
    this.impl.draw(F, mul(this.headMatrix(F.model), fit), mul(F.bodyM, fit), this.p);
  }
}

async function makeImpl(gl: WebGL2RenderingContext, baseUrl: string) {
  function sh(t: number, s: string): WebGLShader { const o = gl.createShader(t)!; gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error("realistic shader: " + gl.getShaderInfoLog(o)); return o; }
  function prog(vs: string, fs: string) { const p = gl.createProgram()!; gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? "link"); const u: Record<string, WebGLUniformLocation | null> = {}; return { p, u: (n: string) => (n in u ? u[n] : (u[n] = gl.getUniformLocation(p, n))) }; }
  let alloyBody: ReturnType<typeof createAlloyBody> | undefined;
  let pOptic: ReturnType<typeof prog> | undefined;   // Alloy only
  const loadImg = (url: string): Promise<HTMLImageElement> => new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error("image " + url)); im.src = url; });
  // Start the downloads before shader compilation blocks the main thread.
  const [buf, imD, imH, programs] = await Promise.all([
    fetch(baseUrl + "head.bin").then((r) => { if (!r.ok) throw new Error("head.bin " + r.status); return r.arrayBuffer(); }),
    loadImg(baseUrl + "skin_detail.webp"),
    loadImg(baseUrl + "hair_strands.webp"),
    Promise.resolve().then(() => ({
      pSkin: prog(SKIN_VS, SKIN_FS),
      pHair: prog(HAIR_VS, HAIR_FS),
      pEye: prog(EYE_VS, PERSON_EYE_FS),
      pLash: prog(LASH_VS, LASH_FS),
      pTongue: prog(TONGUE_VS, tongueFS(NOISE)),
    })),
  ]);
  const { pSkin, pHair, pEye, pLash, pTongue } = programs;
  const mkTex = (im: HTMLImageElement | HTMLCanvasElement, clampT: boolean): WebGLTexture => { const t = gl.createTexture()!; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, clampT ? gl.CLAMP_TO_EDGE : gl.REPEAT); gl.bindTexture(gl.TEXTURE_2D, null); return t; };
  const texD = mkTex(imD, false), texH = mkTex(imH, true), texBrow = mkTex(browAtlas(), true);
  let portrait: WebGLTexture | undefined;
  let requested = false;
  const mlen = new DataView(buf).getUint32(0, true);
  const meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, mlen)));
  const base0 = 4 + mlen;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const view = (d: any, T: any) => new T(buf, base0 + d.offset, d.bytes / T.BYTES_PER_ELEMENT);
  const n = meta.count as number;
  const qp = view(meta.pos, Uint16Array) as Uint16Array;
  const base = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) base[i * 3 + k] = meta.lo[k] + qp[i * 3 + k] / 65535 * meta.scale[k];
  const zones8 = view(meta.zones, Uint8Array) as Uint8Array;
  const Q = view(meta.quads, Uint16Array) as Uint16Array; const m = Q.length / 4;
  const BLINK_K = 1.3;   // Tracked and animated blinks count as shut a little before 1. fitBlink sets how far the lid travels.
  type Morph = { name: string; sign: string; max: number; n: number; idx: Uint16Array; d: Int16Array };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const morphs: Morph[] = meta.morphs.map((mm: any) => ({ ...mm, idx: view(mm.idx, Uint16Array), d: view(mm.d, Int16Array) }));
  const EXPR = ["jawOpen", "blinkL", "blinkR", "smile", "browUp", "squint", "surpL", "surpR", "browDown", "frown", "pucker"];   // 1.25.9 wink; 1.25.10 feelings (attributes 5..15)
  // Catmull-Clark topology
  const edgeMap = new Map<number, number>(); const E0: number[] = [], E1: number[] = [], EF0: number[] = [], EF1: number[] = [];
  const qe = new Int32Array(m * 4);
  for (let f = 0; f < m; f++) for (let a = 0; a < 4; a++) { const u = Q[f * 4 + a], v = Q[f * 4 + (a + 1) % 4]; const key = Math.min(u, v) * 65536 + Math.max(u, v); let e = edgeMap.get(key); if (e === undefined) { e = E0.length; edgeMap.set(key, e); E0.push(u); E1.push(v); EF0.push(f); EF1.push(-1); } else EF1[e] = f; qe[f * 4 + a] = e; }
  const nE = E0.length; const NF = n + nE + m;
  const vFaces: number[][] = Array.from({ length: n }, () => []), vEdges: number[][] = Array.from({ length: n }, () => []);
  for (let f = 0; f < m; f++) for (let a = 0; a < 4; a++) vFaces[Q[f * 4 + a]].push(f);
  for (let e = 0; e < nE; e++) { vEdges[E0[e]].push(e); vEdges[E1[e]].push(e); }
  const vBnd = vEdges.map((es) => es.filter((e) => EF1[e] < 0));
  function subdivide(src: Float32Array, c: number, out: Float32Array): void {
    const fp = n + nE;
    for (let f = 0; f < m; f++) for (let k = 0; k < c; k++) out[(fp + f) * c + k] = (src[Q[f * 4] * c + k] + src[Q[f * 4 + 1] * c + k] + src[Q[f * 4 + 2] * c + k] + src[Q[f * 4 + 3] * c + k]) * 0.25;
    for (let e = 0; e < nE; e++) for (let k = 0; k < c; k++) { const mid = src[E0[e] * c + k] + src[E1[e] * c + k]; out[(n + e) * c + k] = EF1[e] < 0 ? mid * 0.5 : (mid + out[(fp + EF0[e]) * c + k] + out[(fp + EF1[e]) * c + k]) * 0.25; }
    for (let v = 0; v < n; v++) { const fs = vFaces[v], es = vEdges[v], bes = vBnd[v];
      if (!fs.length) { for (let k = 0; k < c; k++) out[v * c + k] = src[v * c + k]; continue; }
      for (let k = 0; k < c; k++) {
        if (bes.length >= 2) { let s2 = 6 * src[v * c + k]; for (const e of bes.slice(0, 2)) s2 += src[(E0[e] === v ? E1[e] : E0[e]) * c + k]; out[v * c + k] = s2 / 8; continue; }
        const kk = es.length; let Fs = 0, Rs = 0; for (const f of fs) Fs += out[(fp + f) * c + k]; for (const e of es) Rs += (src[E0[e] * c + k] + src[E1[e] * c + k]) * 0.5;
        out[v * c + k] = (Fs / fs.length + 2 * Rs / kk + (kk - 3) * src[v * c + k]) / kk;
      } }
  }
  const fineIdx = new Uint16Array(m * 4 * 6); { let o = 0; const fp = n + nE;
    for (let f = 0; f < m; f++) for (let a = 0; a < 4; a++) { const v = Q[f * 4 + a], eN = n + qe[f * 4 + a], eP = n + qe[f * 4 + (a + 3) % 4], fc = fp + f; fineIdx.set([v, eN, fc, v, fc, eP], o); o += 6; } }
  const zf = new Float32Array(n * 12); for (let i = 0; i < n * 12; i++) zf[i] = zones8[i] / 255;
  const zFine = new Float32Array(NF * 12); subdivide(zf, 12, zFine);
  const skinIdx = sealMouth(Q, vFaces, fineIdx);
  // The last zone channel tags the center of the mouth fan for the shader.
  for (let i = 0; i < NF; i++) zFine[i * 12 + 11] = i === MOUTH_CENTER ? 1 : 0;
  const sculptNose = noseSculptor(base, zones8);
  const pos = new Float32Array(n * 3), fpos = new Float32Array(NF * 3), fnrm = new Float32Array(NF * 3);
  // expression deltas, subdivided once (subdivision is linear)
  const exprFine: Float32Array[] = EXPR.map((name) => { const d = new Float32Array(n * 3); for (const mm of morphs) if (mm.name === name && mm.sign === "+") { const a = mm.max / 32767; for (let j = 0; j < mm.n; j++) { const v = mm.idx[j] * 3; d[v] += mm.d[j * 3] * a; d[v + 1] += mm.d[j * 3 + 1] * a; d[v + 2] += mm.d[j * 3 + 2] * a; } } const o = new Float32Array(NF * 3); subdivide(d, 3, o); return o; });
  // Compute smooth normals on the subdivided surface, excluding the dental fan.
  function surfaceNormals(points: Float32Array, normals: Float32Array): void {
    normals.fill(0);
    for (let i = 0; i < fineIdx.length; i += 3) {
      const a = fineIdx[i] * 3, b = fineIdx[i + 1] * 3, c = fineIdx[i + 2] * 3;
      const ux = points[b] - points[a], uy = points[b + 1] - points[a + 1], uz = points[b + 2] - points[a + 2];
      const vx = points[c] - points[a], vy = points[c + 1] - points[a + 1], vz = points[c + 2] - points[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      normals[a] += nx; normals[a + 1] += ny; normals[a + 2] += nz;
      normals[b] += nx; normals[b + 1] += ny; normals[b + 2] += nz;
      normals[c] += nx; normals[c + 1] += ny; normals[c + 2] += nz;
    }
    for (let i = 0; i < points.length; i += 3) {
      const x = normals[i], y = normals[i + 1], z = normals[i + 2];
      const len = Math.sqrt(x * x + y * y + z * z) || 1;
      normals[i] /= len; normals[i + 1] /= len; normals[i + 2] /= len;
    }
  }

  // All 16 vertex attributes are in use. Store one layer per expression and
  // interpolate on the GPU so speaking never requires a new mesh upload.
  const width = 256, rows = Math.ceil(NF / width);
  const normalMap = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, normalMap);
  gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RGB16F, width, rows, EXPR.length + 1);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  const deformed = new Float32Array(fpos.length);
  const delta = new Float32Array(width * rows * 3);
  // The last layer holds the neutral head once. Its lip coordinates follow
  // the same vertices through sculpting, speech and asymmetric expressions.
  subdivide(base, 3, delta);
  gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, EXPR.length, width, rows, 1, gl.RGB, gl.FLOAT, delta);
  function bakeExpressionNormals(): void {
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, normalMap);
    for (const [layer, offsets] of exprFine.entries()) {
      for (let i = 0; i < fpos.length; i++) deformed[i] = fpos[i] + offsets[i];
      surfaceNormals(deformed, delta);
      for (let i = 0; i < fpos.length; i++) delta[i] -= fnrm[i];
      gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, layer, width, rows, 1, gl.RGB, gl.FLOAT, delta);
    }
  }
  // 1.25.13: which way +x points for the head's own left (from where the left-blink morph moves), so one-sided weights land on the right side
  let leftX = 0;
  const sideOfLeft = (): number => { const d = exprFine[1]; if (d.length !== fpos.length) return 1; let sx = 0; for (let i = 0; i < d.length; i += 3) { const m = Math.abs(d[i]) + Math.abs(d[i + 1]) + Math.abs(d[i + 2]); sx += fpos[i] * m; } return sx < 0 ? -1 : sx > 0 ? 1 : 0; };
  // Fit each blink to the sculpt before the skin, lashes and normals read it.
  const scannedBlink = [exprFine[1].slice(), exprFine[2].slice()];
  const blinkFine = new Float32Array(NF * 3);
  const shapeBuffers: (WebGLBuffer | null)[] = [];
  const rims = [[UPPER_RIM, LOWER_RIM], [mirrorRim(UPPER_RIM, base, n), mirrorRim(LOWER_RIM, base, n)]];
  let rimFits: RimFit[] = [], squintReach = 0;
  function fitLids(): void {
    // The left blink moves the +x lid on this head, the right blink the other.
    for (const [side, [upper, lower]] of rims.entries()) {
      const shape = 1 + side;
      fitBlink(fpos, scannedBlink[side], exprFine[shape], upper, lower);
      gl.bindBuffer(gl.ARRAY_BUFFER, shapeBuffers[shape]); gl.bufferSubData(gl.ARRAY_BUFFER, 0, exprFine[shape]);
    }
    for (let i = 0; i < blinkFine.length; i++) blinkFine[i] = exprFine[1][i] + exprFine[2][i];
    const ends = [fpos[UPPER_RIM[0]*3], fpos[UPPER_RIM[UPPER_RIM.length-1]*3]];
    const center = (ends[0] + ends[1]) / 2, half = (ends[1] - ends[0]) / 2;
    rimFits = rims.flatMap((pair) => pair.map((rim) => fitRim(fpos, rim, center, half)));
    // How much of the opening a full squint already closes, at the middle of the lid.
    const u = UPPER_RIM[6], l = LOWER_RIM[6];
    squintReach = Math.min(.95, (sqFine[l*3+1] - sqFine[u*3+1]) / Math.max(.001, fpos[u*3+1] - fpos[l*3+1]));
  }
  const sqFine = exprFine[5], surpFine = exprFine[6].map((v, i) => v + exprFine[7][i]);   // lash cards follow squint and wide eyes too
  const vao = gl.createVertexArray()!; gl.bindVertexArray(vao);
  const vbP = gl.createBuffer(), vbN = gl.createBuffer(), vbZ = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vbZ); gl.bufferData(gl.ARRAY_BUFFER, zFine.byteLength, gl.DYNAMIC_DRAW);
  for (let a = 0; a < 3; a++) { gl.enableVertexAttribArray(2 + a); gl.vertexAttribPointer(2 + a, 4, gl.FLOAT, false, 48, a * 16); }
  exprFine.forEach((d, i) => { const b = shapeBuffers[i] = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW); gl.enableVertexAttribArray(5 + i); gl.vertexAttribPointer(5 + i, 3, gl.FLOAT, false, 0, 0); });
  gl.bindBuffer(gl.ARRAY_BUFFER, vbP); gl.bufferData(gl.ARRAY_BUFFER, fpos.byteLength, gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ARRAY_BUFFER, vbN); gl.bufferData(gl.ARRAY_BUFFER, fnrm.byteLength, gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);
  // Draw the opening of the mouth last, so the tongue can pass in front of it.
  const drawIdx = new Uint16Array(skinIdx.length); let faceCount = 0;
  for (const open of [false, true]) for (let i = 0, o = open ? faceCount : 0; i < skinIdx.length; i += 3) {
    if ((skinIdx[i+2] === MOUTH_CENTER) !== open) continue;
    drawIdx.set(skinIdx.subarray(i, i + 3), o); o += 3;
    if (!open) faceCount = o;
  }
  const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, drawIdx, gl.STATIC_DRAW);
  const tongueVao = gl.createVertexArray()!; gl.bindVertexArray(tongueVao);
  const tongueMesh = new Float32Array(RINGS * (SPOKES + 1) * TONGUE_FLOATS), tongueIdx = tongueIndices();
  const tvb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, tvb); gl.bufferData(gl.ARRAY_BUFFER, tongueMesh.byteLength, gl.DYNAMIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, tongueIdx, gl.STATIC_DRAW);
  [3, 3, 4].reduce((offset, size, i) => {
    gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, size, gl.FLOAT, false, TONGUE_FLOATS * 4, offset * 4);
    return offset + size;
  }, 0);
  let lines: WebGLBuffer | null = null;
  // One strip per hair, short or long. The roots share the skin's expression inputs.
  const rootsVao = gl.createVertexArray();
  gl.bindVertexArray(rootsVao);
  const strip = gl.createBuffer(), rootBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, strip);
  // Three segments are plenty in a portrait. A curl seen close needs more.
  const NEAR = 10, FAR = 3;
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([FAR, NEAR].flatMap(n => Array.from({ length: n + 1 }, (_, i) => [i/n,-1,i/n,1]).flat())), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(3);
  gl.vertexAttribPointer(3, 2, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ARRAY_BUFFER, rootBuffer);
  const stride = ROOT_DATA + exprFine.length*3;
  function rootAttribute(location: number, size: number, offset: number) {
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, size, gl.FLOAT, false, stride*4, offset*4);
    gl.vertexAttribDivisor(location, 1);
  }
  rootAttribute(0,3,0); rootAttribute(1,3,3);
  rootAttribute(2,4,6); rootAttribute(4,4,10);
  exprFine.forEach((_,i) => rootAttribute(5+i,3,ROOT_DATA+i*3));
  let rootCount = 0, farCount = 0;
  function fitRoots(style: number, width: number) {
    const scalp = new Float32Array(NF);
    const ey = eyes.L[1], lipY = fpos[493*3+1];
    // Coiled cuts already grow their own roots on the skin. A second layer
    // of straight hairs here would stick through the brushed baby hairs.
    const coils = COIL_STYLES[hairStyle];
    const rooted = hairStyle in CLIPPED || (coils?.kind === "volume" && !coils.tied && !coils.rows);
    for (let i = 0; i < NF; i++) {
      if (i === MOUTH_CENTER) continue;
      const x = fpos[i*3], y = fpos[i*3+1], z = fpos[i*3+2];
      const field = style ? beardCoverage(x,y,z,zFine[i*12],width,lipY,style) : 0;
      zFine[i*12+11] = field < 0 ? field : style > 1 ? -field*(style === 2 ? .72 : style === 8 ? .5 : 1) : 0;
      if (!rooted && y>ey-.006 && z>.012 && zFine[i*12+3]<.1)
        scalp[i] = hairlineDensity(hairStyle,y,z,ey,hairline([x,y,z],ey),P.lineUp,P.fade);
    }
    const crop = LINED.includes(hairStyle);
    const roots = strandRoots({
      indices: skinIdx, pos: fpos, normal: fnrm, zones: zFine, shapes: exprFine, scalp,
    }, style, width, lipY, crop, rng);
    rootCount = roots.length/stride;
    // Hairline first, then facial hair in scattered order. A portrait seen
    // from further away can then stop early and still cover the whole beard.
    let face = 0;
    while (face < rootCount && !roots[face*stride + 8]) face++;
    const ordered = new Float32Array(roots.length), hairs = rootCount - face;
    ordered.set(roots.subarray(face*stride));
    let step = Math.max(1, Math.round(face*.618));
    for (const gcd = (a: number, b: number): number => b ? gcd(b, a%b) : a; face && gcd(step, face) > 1;) step++;
    for (let i = 0; i < face; i++) {
      const from = i*step%face*stride;
      ordered.set(roots.subarray(from, from + stride), (hairs + i)*stride);
    }
    farCount = hairs + Math.ceil(face*.6);
    gl.bindBuffer(gl.ARRAY_BUFFER, rootBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, ordered, gl.DYNAMIC_DRAW);
  }
  const hvao = gl.createVertexArray()!; gl.bindVertexArray(hvao);
  const hvb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, hvb);
  const HS = 88;   // pos3 tan3 uv2 meta2 blink3 squint3 wide3 bend3
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, HS, 0);
  gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, HS, 12);
  gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 2, gl.FLOAT, false, HS, 24);
  gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 2, gl.FLOAT, false, HS, 32);
  gl.enableVertexAttribArray(4); gl.vertexAttribPointer(4, 3, gl.FLOAT, false, HS, 40);
  gl.enableVertexAttribArray(5); gl.vertexAttribPointer(5, 3, gl.FLOAT, false, HS, 52);
  gl.enableVertexAttribArray(6); gl.vertexAttribPointer(6, 3, gl.FLOAT, false, HS, 64);
  gl.enableVertexAttribArray(7); gl.vertexAttribPointer(7, 3, gl.FLOAT, false, HS, 76);
  const hib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, hib);
  let hairCount = 0, lashCount = 0, lastLash = "";
  // Lashes keep their own buffers, so their sliders never rebuild the hair.
  const lashVao = gl.createVertexArray()!; gl.bindVertexArray(lashVao);
  const lvb = gl.createBuffer(), lib = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, lvb); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, lib);
  [3, 3, 2, 2, 3, 3, 3, 3].reduce((offset, size, i) => {
    gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, size, gl.FLOAT, false, LASH_FLOATS * 4, offset * 4);
    return offset + size;
  }, 0);
  function fitLashes(p: PersonParams): void {
    const lash = growLashes({ pos: fpos, blink: blinkFine, squint: sqFine, wide: surpFine,
      eyes: rims.map(([upper, lower], side) => ({ center: side ? eyes.R : eyes.L, upper, lower })) }, p);
    lashCount = lash.indices.length;
    gl.bindVertexArray(lashVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, lvb); gl.bufferData(gl.ARRAY_BUFFER, lash.vertices, gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, lib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, lash.indices, gl.DYNAMIC_DRAW);
  }
  // Textured hair: one short strip per curl, over an opaque core. Compile it on first use.
  type Program = ReturnType<typeof prog>;
  let coilKit: { coil: Program; core: Program; card: Program; paint: Program; vao: WebGLVertexArrayObject; coreVao: WebGLVertexArrayObject; cardVao: WebGLVertexArrayObject; data: WebGLBuffer; coreData: WebGLBuffer; coreIndex: WebGLBuffer; cardData: WebGLBuffer; cardStrip: WebGLBuffer } | undefined;
  const COIL_NEAR = 22, COIL_FAR = 11;
  let coilCount = 0, coreCount = 0, curlCards = 0, cardSegments = 0, curlTexture: WebGLTexture | null = null, curlKey = "";
  function coilTools() {
    if (coilKit) return coilKit;
    const attributes = (sizes: number[], floats: number, divisor: number) => sizes.reduce((offset, size, i) => {
      gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, size, gl.FLOAT, false, floats*4, offset*4); gl.vertexAttribDivisor(i, divisor);
      return offset+size;
    }, 0);
    const strip = (at: number) => { gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0); };
    const vao = gl.createVertexArray()!, coreVao = gl.createVertexArray()!, cardVao = gl.createVertexArray()!;
    const [data, coreData, coreIndex, cardData, cardStrip] = Array.from({ length: 5 }, () => gl.createBuffer()!);
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, data); attributes([4,4,4,4,4,4], COIL_FLOATS, 1);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([COIL_FAR, COIL_NEAR].flatMap(n => Array.from({ length: n+1 }, (_, i) => [i/n,-1,i/n,1]).flat())), gl.STATIC_DRAW);
    strip(6);
    gl.bindVertexArray(cardVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, cardData); attributes([4,4,4,4,4,4,4], CARD_FLOATS, 1);
    gl.bindBuffer(gl.ARRAY_BUFFER, cardStrip); strip(7);
    gl.bindVertexArray(coreVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, coreData); attributes([3,3,4,4,4], CORE_FLOATS, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, coreIndex);
    gl.bindVertexArray(null);
    return coilKit = { coil: prog(COIL_VS, COIL_FS), core: prog(CORE_VS, CORE_FS), card: prog(CARD_VS, CARD_FS), paint: prog(PAINT_VS, PAINT_FS), vao, coreVao, cardVao, data, coreData, coreIndex, cardData, cardStrip };
  }
  const eyeV: number[] = [], eyeIdx: number[] = []; const SU = 40, SV = 28;
  for (let j = 0; j <= SV; j++) for (let i = 0; i <= SU; i++) { const th = j / SV * Math.PI, ph = i / SU * Math.PI * 2; eyeV.push(Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)); }
  for (let j = 0; j < SV; j++) for (let i = 0; i < SU; i++) { const a = j * (SU + 1) + i, b = a + SU + 1; eyeIdx.push(a, b, a + 1, b, b + 1, a + 1); }
  const eyeVao = gl.createVertexArray()!; gl.bindVertexArray(eyeVao);
  const evb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, evb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(eyeV), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
  const eib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, eib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(eyeIdx), gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  const eyes = { L: [0, 0, 0, 0], R: [0, 0, 0, 0] }; let mouthY = -0.1;
  let frameDepth = 0, temple = 0;
  function sphereOf(ids: number[]): number[] { const c = [0, 0, 0]; for (const i of ids) for (let k = 0; k < 3; k++) c[k] += pos[i * 3 + k] / ids.length; let r = 0; for (const i of ids) r += Math.hypot(pos[i * 3] - c[0], pos[i * 3 + 1] - c[1], pos[i * 3 + 2] - c[2]) / ids.length; return [c[0], c[1], c[2], r]; }
  let hairStyle = "short";
// ---- helpers ----
type V3 = number[];
const add = (a: V3, b: V3) => [a[0]+b[0], a[1]+b[1], a[2]+b[2]], scl = (a: V3, s: number) => [a[0]*s, a[1]*s, a[2]*s];
const sub = (a: V3, b: V3) => [a[0]-b[0], a[1]-b[1], a[2]-b[2]], dot = (a: V3, b: V3) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross = (a: V3, b: V3) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]], norm = (a: V3) => { const l = Math.hypot(a[0],a[1],a[2]) || 1; return a.map(v => v / l); };
const tang = (d: V3, nn: V3) => norm(sub(d, scl(nn, dot(d, nn))));
const sstep = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function rng(seed: number) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const fp3 = (i: number) => [fpos[i*3], fpos[i*3+1], fpos[i*3+2]], fn3 = (i: number) => [fnrm[i*3], fnrm[i*3+1], fnrm[i*3+2]];
// Follow the arch over each ear and the taper down to the nape. Keep
// the boundary matched to the scalp material, including behind the ears.
function hairline(p: V3, ey: number) {
  return hairEdge(p[0], p[1], p[2], ey, P.templeScale, P.lineUp);
}
// A wider or taller scalp covers more surface. Scale root density down
// so the most extreme head sliders keep the same mobile geometry budget.
function rootDensity() {
  return 1 / (1 + 0.16*Math.max(P.headWidth,0) + 0.15*Math.max(P.headLength,0));
}
// Pinned styles still use the mesh roots and collision proxy.
function tiedHair(card: CardFn, R: () => number, ey: number, clumps: Clumps, under: Under): void {
  const st = hairStyle;
  // Fit the swept-up strands and their tie to the current sculpt. A fixed
  // ellipsoid left wisps floating beside narrow heads and buried wide buns.
  let temple = 0, crown = 0;
  for (let i=0; i<NF; i++) {
    const y = fpos[3*i+1];
    if (y>0.043 && y<0.086) temple = Math.max(temple,Math.abs(fpos[3*i]));
    crown = Math.max(crown,y);
  }
  HR[0] = temple+0.002;
  HR[1] = crown-HC[1]+0.001;
  let shY = -1; for (let i = 0; i < NF; i++) { const x = Math.abs(fpos[i * 3]); if (x > 0.13 && x < 0.16) shY = Math.max(shY, fpos[i * 3 + 1]); }
  if (shY < -0.9) shY = ey - 0.2;
  let zMin = 1, zMax = -1, rx = 0.05; for (let i = 0; i < NF; i++) { const y = fpos[i * 3 + 1]; if (y < shY - 0.02 && y > shY - 0.09) { zMin = Math.min(zMin, fpos[i * 3 + 2]); zMax = Math.max(zMax, fpos[i * 3 + 2]); rx = Math.max(rx, Math.abs(fpos[i * 3])); } }
  const cz = zMin < zMax ? (zMin + zMax) / 2 : -0.01, rz = zMin < zMax ? Math.max(0.03, (zMax - zMin) / 2) : 0.08;
  let ncz = 0, nc = 0, nr = 0.045; for (let i = 0; i < NF; i++) { const y = fpos[i * 3 + 1]; if (y < ey - 0.135 && y > ey - 0.155) { ncz += fpos[i * 3 + 2]; nc++; } } ncz = nc ? ncz / nc : -0.02;
  for (let i = 0; i < NF; i++) { const y = fpos[i * 3 + 1]; if (y < ey - 0.135 && y > ey - 0.155) nr = Math.max(nr, Math.min(0.07, Math.hypot(fpos[i * 3], fpos[i * 3 + 2] - ncz))); }
  const backZ = (x: number, lf: number): number => { const fx = Math.min(1, Math.abs(x) / (rx + 0.01)); return cz - rz * Math.sqrt(Math.max(0, 1 - fx * fx)) - 0.005 - lf; };
  const keep = (p: V3, lf: number): V3 => {
    let q = pushOut(p, lf);
    if (q[2] > HC[2] + 0.012 && q[1] < ey + 0.03 && q[1] > ey - 0.14 && Math.abs(q[0]) < 0.074 + lf) q = [Math.sign(q[0] || 1) * (0.074 + lf), q[1], q[2]];
    if (q[1] < ey - 0.06 && q[1] > shY - 0.02) { const dx = q[0], dz = q[2] - ncz; const l = Math.hypot(dx, dz) || 1; const want = nr + 0.005 + lf; if (l < want) q = [dx / l * want, q[1], ncz + dz / l * want]; }
    if (q[1] < shY + 0.012) { const zb = backZ(q[0], lf); if (q[2] > zb) q = [q[0], q[1], zb]; }
    return q;
  };
  const outN = (p: V3): V3 => norm(sub(p, [0, Math.min(p[1], HC[1]), p[1] < shY ? cz : HC[2]]));
  const strand = (pts: V3[], w: number, rnd: number, layer: number): void => {
    const side: V3[] = [], wid: number[] = []; const S = pts.length;
    for (let k = 0; k < S; k++) { const t = k / (S - 1); const d = norm(k < S - 1 ? sub(pts[k + 1], pts[k]) : sub(pts[k], pts[k - 1])); side.push(norm(cross(outN(pts[k]), d))); wid.push(w * (1 - 0.4 * t * t) * (0.85 + R() * 0.3) * (0.24 + 0.76 * sstep(0,0.21,t))); }
    card(pts, side, wid, rnd, layer);
  };
  const ellZ = (y: number, out: number): number => HC[2] - HR[2] * Math.sqrt(Math.max(0, 1 - ((y - HC[1]) / HR[1]) ** 2)) - out;
  const lowBun = st === "lowbun";
  const tieY = lowBun ? ey-0.023 : st === "bun" || st === "puff" ? crown-0.015 : ey+0.025;
  const tie: V3 = [0, tieY, ellZ(tieY,st === "ponytail" ? 0.004 : 0.016)];
  const layers = [0.0009, 0.0047], density = 15400*rootDensity();
  for (let f = 0; f < m; f++) {
    const vs = [Q[f * 4], Q[f * 4 + 1], Q[f * 4 + 2], Q[f * 4 + 3]]; const c = scl(vs.reduce((s, v) => add(s, fp3(v)), [0, 0, 0]), 0.25);
    if (hairline(c, ey) < -0.004) continue;
    const area = Math.hypot(...cross(sub(fp3(vs[2]), fp3(vs[0])), sub(fp3(vs[3]), fp3(vs[1])))) * 0.5;
    const per = area * density; let cnt = Math.floor(per) + (R() < per % 1 ? 1 : 0);
    while (cnt-- > 0) {
      const u = R(), v = R(); const lerp4 = (g: (i: number) => V3) => add(add(scl(g(vs[0]), (1 - u) * (1 - v)), scl(g(vs[1]), u * (1 - v))), add(scl(g(vs[2]), u * v), scl(g(vs[3]), (1 - u) * v)));
      const p0 = lerp4(fp3); const nn = norm(lerp4(fn3));
      const hl = hairline(p0, ey);
      // Don't start wide swept locks in the fine down just over the ear.
      if (hl < .008*sstep(.045,.008,p0[2])*sstep(-.060,-.035,p0[2])) continue;
      const guide = clumps.get(p0, nn); if (hl>.016) under.addRoot(p0, nn, guide.dir);
      for (let li = 0; li < layers.length; li++) {
        if (li > 0 && R() < 0.25) continue;
        const lift = layers[li]*(0.83+0.38*R()); const pts: V3[] = [];
        const S = 14; const toT = sub(tie, p0); const projT = sub(toT, scl(nn, dot(toT, nn))); const flowT = clumps.direction(guide, p0, nn);
        // Guide forehead locks over the crown and temple locks around it.
        // A straight chord to the nape would cut through the skull.
        const front = lowBun ? sstep(-.04,.05,p0[2]) : 0;
        const toTie = .75-.3*front;
        const field = dot(projT, projT) > 1e-8 ? tang(add(scl(norm(projT), toTie), scl(flowT, 1-toTie)), nn) : flowT;
        const target = add(tie, [(R() - 0.5) * 0.004, (R() - 0.5) * 0.004, 0]);
        const arch = front ? .055*(1-.64*sstep(.022,.064,Math.abs(p0[0])))*(1-.55*sstep(.09,.145,p0[1])) : 0;
        for (let k = 0; k < S; k++) {
          const t = k / (S - 1), e = t*t*(3-2*t);
          const q = add(add(scl(p0,1-e),scl(target,e)),scl(field,.012*4*t*(1-t)*(1-t)));
          if (front) {
            const bend = 4*e*(1-e)*front;
            q[0] += bend*.45*p0[0];
            q[1] += bend*arch;
          }
          pts.push(pushOut(add(q,scl(nn,.0008*(1-t))),lift*(1-.6*t)+.0006));
        }
        clumps.converge(guide, li, pts, (q, t) => pushOut(q, lift * (1 - 0.6 * t) + 0.0006));
        // Meet the real scalp before transitioning onto the collision surface.
        for (let k=0; k<4; k++) {
          const root = add(p0,scl(field,k*0.005));
          pts[k] = add(root,scl(sub(pts[k],root),sstep(0,4,k)));
        }
        // Curve the side sections over the outer ear. Allow narrow wisps
        // below the swept hairline without crossing the ear itself.
        for (let k=1; k<pts.length; k++) {
          const p = pts[k];
          const arch = sstep(0.76,0.96,Math.abs(p[0])/temple)*sstep(-0.052,-0.016,p[2])*sstep(0.024,0.001,p[2]);
          p[1] += Math.max(0,ey+0.017-p[1])*arch*sstep(0,3,k);
        }
        // Smooth the turn where the roots join the swept sections.
        if (lowBun) {
          for (let k=1; k<S-1; k++) {
            const mid = scl(add(pts[k-1], pts[k+1]), .5);
            pts[k] = add(pts[k], scl(sub(mid, pts[k]), .38));
          }
        }
        strand(pts, 0.009*(0.28+0.72*sstep(0,0.012,hl)), R(), 2 + li);
        // Fine lifted hairs along the temple and crown soften the pulled-back contour.
        if (li === 1 && (hl < 0.013 || R()<0.16)) {
          const height = (0.003+0.004*R())*(lowBun ? .54 : 1), drift = scl(norm(cross(field,nn)), (R()-0.5)*0.016);
          const fly = pts.map((p,i) => {
            const t = i/(S-1);
            return add(p, scl(add(scl(outN(p),height),drift),Math.sin(Math.PI*2*t)*(1-t)));
          });
          strand(fly,lowBun ? .0007 : .0012,R(),3);
        }
      } } }
  // Wispy sideburns are shorter than the swept-back crown hair.
  const wisps = rng(527);
  for (const sign of [-1,1]) {
    for (let i=0; i<29; i++) {
      const curl = i < 7;
      const z = .016+.012*wisps(), l = (curl ? .043 : lowBun ? .029 : .032)+.013*wisps();
      const bend = .006*wisps();
      const pts: V3[] = [];
      const steps = curl ? 15 : 7;
      for (let k=0; k<=steps; k++) {
        const t=k/steps;
        const y=ey+0.036-t*l;
        const p = pushOut([sign*temple*.91,y,z+bend*Math.sin(5*t)-.003*t],t*.0006);
        if (curl) {
          p[0] += sign*.003*t*(1+Math.sin(7*t+.5*i));
          p[2] += .007*t*(1+Math.cos(7*t+.5*i));
        }
        pts.push(p);
      }
      const sides = pts.map(()=>[-sign*.6,0,.8]);
      card(pts,sides,pts.map((_,k)=>(curl ? .00032 : .00066)*(1-.92*k/steps)),wisps(),curl ? 1.17 : 2.94);
    }
  }
  if (st === "ponytail") {
    // Overlap the tie and the pulled-back hair. From the wrap, the tail
    // fans out into separate curved locks, then tapers around the back.
    for (let group=0; group<27; group++) {
      const a = group*2.4, radius = Math.sqrt((group+0.5)/27);
      const phase = 6.28*R(), length = 0.25+0.05*R();
      for (let i=0; i<10; i++) {
        const angle = a+0.5*(R()-0.5), dx = radius*Math.cos(angle), dy = radius*Math.sin(angle);
        const pts: V3[] = [], L = length+0.021*(R()-0.5);
        for (let k=0; k<=18; k++) {
          const t = k/18, s = sstep(0.07,0.48,t);
          const spread = 0.011 + 0.019*s - 0.008*t*t;
          const x = dx*spread + s*(0.005*Math.sin(8*t+phase)+0.008*Math.sin(5*t));
          const y = tie[1]+0.024*Math.sin(4*t)*(1-t)-L*t*sstep(0,0.43,t)+0.012*dy*(1-s);
          const z = tie[2]+0.015-0.048*sstep(0,0.29,t)+0.021*t*t+dy*spread*(0.67+0.09*s)+0.0035*s*Math.cos(9*t+phase);
          pts.push(k<3 ? [x,y,z] : keep([x,y,z],0.002));
        }
        // Cross the ribbons around the tail so a side view sees volume.
        const sides = pts.map((_,k) => {
          const d = norm(sub(pts[Math.min(18,k+1)],pts[Math.max(0,k-1)]));
          const across = norm(cross(d,[1,0,0]));
          return add(scl(across,Math.cos(angle)),scl(cross(d,across),Math.sin(angle)));
        });
        const width = i===9 ? 0.0011 : 0.012;
        card(pts,sides,pts.map((_,k)=>width*(1-0.92*sstep(12,18,k))),R(),radius*radius);
      }
    }
    // A narrow coil of hair winds around the base and stays pinned.
    for (let i=0; i<29; i++) {
      const pts: V3[] = [], side: V3[] = [];
      const r = 0.014+0.0015*R(), start = R()*6.28;
      for (let k=0; k<=16; k++) {
        const th = start+k*Math.PI/8;
        pts.push([r*Math.cos(th),tie[1]+0.005+r*Math.sin(th),tie[2]-i*0.00032+0.002*Math.sin(th)]);
        side.push([0,0,1]);
      }
      card(pts,side,pts.map(()=>0.006),R(),2.25+R()*0.52);
    }
  } else if (st !== "puff") {
    // Wrap a bun in the direction of the twist. The inner turns fill the
    // centre and the outer ones overlap in a slightly uneven spiral.
    const axis = norm(lowBun ? [0,.12,-1] : [0,.62,-.78]), across = [1,0,0], up = cross(across,axis);
    for (let c=0; c<255; c++) {
      const radius = Math.sqrt((c+1)/255), start = R()*6.28, phase = Math.floor(c/8)*2.4;
      const pts: V3[] = [], side: V3[] = [];
      for (let k=0; k<=17; k++) {
        const t = k/17, th = start+4.7*t, turn = phase+th*2.2;
        const depth = Math.sin(turn)*0.014 + (1-radius)*0.021;
        const r = ((lowBun ? .034 : .028)+.008*Math.cos(turn))*radius+.004;
        const radial = add(scl(across,Math.cos(th)),scl(up,Math.sin(th)*0.88));
        pts.push(add(tie,add(scl(radial,r),scl(axis,depth))));
        side.push(norm(add(scl(radial,0.87),scl(axis,0.5*Math.cos(turn)))));
      }
      card(pts,side,pts.map((_,k) => 0.01*(1-0.74*sstep(12,17,k))),R(),2+radius*0.86);
    }
  }
}
// head proxy ellipsoid for card collision
const HC = [0, 0.037, -0.004], HR = [0.077, 0.112, 0.102];
function pushOut(p: V3, minLift: number) { const d = [(p[0]-HC[0])/HR[0], (p[1]-HC[1])/HR[1], (p[2]-HC[2])/HR[2]]; const l = Math.hypot(d[0], d[1], d[2]); const want = 1 + minLift / 0.09; if (l < want && p[1] > -0.06) return [HC[0] + d[0]/l*want*HR[0], HC[1] + d[1]/l*want*HR[1], HC[2] + d[2]/l*want*HR[2]]; return p; }
// ---- 1.25.15 hair realism pass (Wayne pt91u). Ideas from mesh-2-hair (MIT, three.js WebGPU; no code taken) and a gpt-6.3-astra draft
// (research/astra-hair-notes.md), rewritten here: a scalp flow field, clump guides that strands converge to, a fine dark under-layer, and a
// head-turn sway spring. All CPU work runs only on rebuild; motion is applied to the guides on the GPU.
const TIED = ["ponytail", "bun", "lowbun", "puff"];
const LONGS = ["bob", "long", "fringe", "blunt", "sleek", "silk", "waves", ...TIED, "shag", "swept", "cascade", "pixie", "tucked", "lowpony", "quiff", "curtains"];
function flowDir(p: V3, nn: V3, style: string): V3 {
  const x = p[0], y = p[1], z = p[2];
  const tied = TIED.includes(style), long = LONGS.includes(style);
  const dx = x - 0.009, dz = z + 0.043; const r2 = dx * dx + dz * dz; const ir = 1 / Math.sqrt(r2 + 0.000036);   // crown, slightly off centre
  const top = sstep(0.25, 0.85, nn[1]), front = sstep(0.005, 0.065, z), whorl = Math.exp(-r2 / 0.0018) * top;
  const partX = -0.018 + 0.009 * Math.sin(24 * z + 0.4); const partSide = Math.tanh((x - partX) / 0.008); const part = top * sstep(-0.055, 0.015, z);   // a soft side part
  const d: V3 = [dx * ir * 0.82 - dz * ir * whorl * 1.35, -0.38 - 0.85 * (1 - top), dz * ir * 0.82 + dx * ir * whorl * 1.35];
  d[0] += part * partSide * (long ? 0.35 : 1.15) + front * (long ? 0.2 : 0.48);   /* long hair parts softly: a strong part opened a gap at the crown */ d[2] += front * (long ? -0.25 : 0.75);   // long hair parts off the face, short fringe sweeps forward
  if (long) { d[0] += 0.65 * front * partSide; d[2] -= 0.45 * (1 - top); d[1] -= 0.35; }
  if (tied) { d[2] -= 1.25; d[1] += (style === "bun" || style === "puff" ? 0.65 : 0.25) + 1.6 * front; }   // front roots go up and back ("back" alone projects down the forehead)
  const noise = 0.14 * Math.sin(67 * x + 31 * z + 19 * y) + 0.09 * Math.sin(48 * y - 39 * x + 51 * z + 1.7);   // low-frequency, coherent between neighbours
  let q = sub(d, scl(nn, dot(d, nn))); if (dot(q, q) < 1e-8) q = cross(nn, Math.abs(nn[0]) < 0.8 ? [1, 0, 0] : [0, 0, 1]);
  q = norm(q); return norm(add(q, scl(cross(nn, q), noise)));
}
type Guide = { p: V3; n: V3; dir: V3; len: number; phase: number; curves: (V3[] | undefined)[] };
function makeClumps(style: string, R: () => number) {
  const long = LONGS.includes(style);
  const radius = long ? 0.010 : 0.0065, inv = 1 / radius; const grid = new Map<number, Guide[]>(); let count = 0;
  const key = (x: number, y: number, z: number): number => (x + 256) * 262144 + (y + 256) * 512 + z + 256;
  const get = (p: V3, n: V3): Guide => {
    const ix = Math.floor(p[0] * inv), iy = Math.floor(p[1] * inv), iz = Math.floor(p[2] * inv); let best: Guide | undefined, bestD = radius * radius; const localDir = flowDir(p, n, style);
    for (let a = ix - 1; a <= ix + 1; a++) for (let b = iy - 1; b <= iy + 1; b++) for (let c = iz - 1; c <= iz + 1; c++) { const bk = grid.get(key(a, b, c)); if (!bk) continue;
      for (const g of bk) { const q = sub(p, g.p); const dd = dot(q, q); if (dd < bestD && dot(n, g.n) > 0.92 && dot(localDir, g.dir) > 0.35) { best = g; bestD = dd; }   /* review: never join a clump whose flow runs the other way (across the part) */ } }
    if (best) return best;
    const g: Guide = { p, n, dir: localDir, len: R(), phase: R() * Math.PI * 2, curves: [] }; count++;
    const k = key(ix, iy, iz); const bk = grid.get(k); if (bk) bk.push(g); else grid.set(k, [g]); return g;
  };
  const direction = (g: Guide, p: V3, n: V3): V3 => { const d = tang(add(scl(g.dir, 0.82), scl(flowDir(p, n, style), 0.18)), n); return tang(add(d, scl(cross(n, d), (R() - 0.5) * 0.12)), n); };
  // the first card of a clump (per layer) is its guide; later cards pull toward it toward the tip, so locks read as locks
  const converge = (g: Guide, li: number, pts: V3[], project?: (q: V3, t: number) => V3): void => {
    const ref = g.curves[li]; if (!ref) { g.curves[li] = pts.slice(); return; } if (ref.length !== pts.length) return;
    const e = sub(ref[ref.length - 1], pts[pts.length - 1]); if (dot(e, e) > (long ? 0.0009 : 0.00004)) return;   // guide went another way (round the neck): stay free
    const s = long ? 0.68 : 0.52;
    for (let k = 1; k < pts.length; k++) { const t = k / (pts.length - 1); const q = add(pts[k], scl(sub(ref[k], pts[k]), s * sstep(0.08, 1, t))); pts[k] = project ? project(q, t) : q; }
  };
  return { get, direction, converge, count: () => count };
}
type Clumps = ReturnType<typeof makeClumps>;
// fine, thin, darker short cards close to the scalp that fill the gaps between locks (layer -1 marks them for the shader); capped at +24% triangles
function makeUnder(style: string, R: () => number) {
  const roots: { p: V3; n: V3; d: V3 }[] = []; const long = LONGS.includes(style), tied = TIED.includes(style); let tris = 0;
  const addRoot = (p: V3, n: V3, d: V3): void => { roots.push({ p, n, d }); };
  const emit = (card: CardFn, baseTris: number): void => {
    if (!roots.length || style === "bald") return;
    const count = Math.min(Math.floor(baseTris * 0.24 / 4), Math.floor(roots.length * (long ? 2.0 : 0.85)));
    for (let i = roots.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); const tmp = roots[i]; roots[i] = roots[j]; roots[j] = tmp; }
    for (let i = 0; i < count; i++) { const { p, n, d } = roots[i % roots.length];
      const dir = tang(add(d, scl(cross(n, d), (R() - 0.5) * 0.34)), n); const side = norm(cross(n, dir));
      const L = tied ? 0.006 + R() * 0.003 : long ? 0.009 + R() * 0.004 : 0.007 + R() * 0.004; const w = tied ? 0.0045 : long ? 0.0075 : 0.0031;
      const root = add(p, scl(side, (R() - 0.5) * w * 1.3)); const pts: V3[] = [], sides: V3[] = [], wid: number[] = [];
      for (let k = 0; k < 3; k++) { const t = k * 0.5, dist = L * t; const lift = 0.0001 + 0.00014 * t;   // below every main card's lift, above the skin
        const q = add(add(root, scl(dir, dist)), scl(n, lift - dist * dist / (2 * 0.092))); pts.push(q); /* on the real scalp, under the proxy-pushed cards: seen only through the gaps */ sides.push(side); wid.push(w * (k === 1 ? .76 : .12)); }
      // One cut-off patch can leave a dark square on bare skin, especially
      // on the steep side of the temple. Keep the whole strip under the hair.
      if (pts.some(q => hairline(q, eyes.L[1]) < w+(tied ? .006 : .001))) continue;
      card(pts, sides, wid, R(), -1); tris += 4; }
  };
  return { addRoot, emit, tris: () => tris };
}
type Under = ReturnType<typeof makeUnder>;
// The tie and bun stay pinned. Only the loose temple curls can move.
const SWAY_AMT: Record<string, number> = { bald: 0, buzz: 0, short: .085, curly: .12, bob: .85, long: .96, waves: 1, ponytail: 1, bun: .26, fade: 0, coils: .075, shag: .59, swept: .66, cascade: 1, pixie: .24, curtains: .39, quiff: .2, tucked: .79, lowpony: .87, lowbun: .33, shortfro: .05, afro: .17, roundfro: .15, pickfro: .24, sidefro: .20, cornfro: .16, puff: .22, hightop: .05, tapered: .12, crop: 0, waves360: 0, twistout: .62, blowout: .52, layered: .36, cornrows: .6, boxbraids: .8, locs: .72, fringe: .94, blunt: .84, sleek: .9, silk: .94 };
// How the skin under each cut is painted: bare, full, stubble, faded, faded under coils, or parted for braids.
const SCALP_PAINT: Record<string, number> = { bald: 0, buzz: 2, fade: 3, coils: 4, hightop: 3, tapered: 3, waves360: 3, shortfro: 2, crop: 2, quiff: 2, cornrows: 5, cornfro: 5, boxbraids: 5, locs: 5 };
const motion = hairMotion();
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
/** How much of the hair at this point sits inside the hat. */
function hatFit(hat: number, p: V3, rise: number) {
  // The flight cap covers the ears. Tuck the side sections under
  // its lower trim and let them fall free again below the lobes.
  const flap = hat===3 ? 1-sstep(.012,.095,p[2]) : 0;
  const brim = hat===3 ? .045-.094*flap : .036+.03*sstep(-.04,.04,p[2]);
  return { flap, brim, fit: sstep(brim,brim+rise,p[1]) };
}
// Close cuts, and the short sides under a fade: length in metres, and whether brushing sets waves.
const CROPS: Record<string, { length: number; wave: number }> = {
  ...CLIPPED,
  coils: { length: .0024, wave: 0 }, tapered: { length: .0022, wave: 0 }, hightop: { length: .0022, wave: 0 },
  quiff: { length: .0020, wave: 0 },
};
const CROP_LAYERS = 8;
let earKit: { shade: Program; vao: WebGLVertexArrayObject; data: WebGLBuffer; index: WebGLBuffer; style: number; count: number } | undefined;
let cropKit: { shell: Program; vao: WebGLVertexArrayObject; index: WebGLBuffer } | undefined, cropCount = 0;
function buildCrop() {
  cropCount = 0;
  if (!CROPS[hairStyle]) return;
  if (!cropKit) {
    const vao = gl.createVertexArray()!, index = gl.createBuffer()!;
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbP); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbN); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, index); gl.bindVertexArray(null);
    cropKit = { shell: prog(CROP_VS, CROP_FS), vao, index };
  }
  const ey = eyes.L[1], inside = new Uint8Array(NF), keep: number[] = [];
  for (let i = 0; i < NF; i++) inside[i] = +(fpos[i*3+1] > -.085 && hairline([fpos[i*3], fpos[i*3+1], fpos[i*3+2]], ey) > -.006);
  for (let i = 0; i < fineIdx.length; i += 3) if (inside[fineIdx[i]] + inside[fineIdx[i+1]] + inside[fineIdx[i+2]] > 1) keep.push(fineIdx[i], fineIdx[i+1], fineIdx[i+2]);
  cropCount = keep.length;
  gl.bindVertexArray(cropKit.vao); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(keep), gl.DYNAMIC_DRAW); gl.bindVertexArray(null);
}
function buildCoils(p: PersonParams, shade: ReturnType<typeof hairShade>) {
  const style = COIL_STYLES[hairStyle] ?? CLIPPED[hairStyle], ey = eyes.L[1];
  coilCount = coreCount = curlCards = 0;
  if (!style) return;
  const kit = coilTools(), tieY = HC[1]+HR[1]-.016;
  const hair = growCoils(style, { pos: fpos, normal: fnrm, indices: fineIdx, eyeY: ey, width: P.templeScale,
    edge: q => hairline(q, ey), fade: q => hairStyle === "buzz" ? 1 : q[1]-fadeLine(q[2], ey, hairStyle === "coils", p.fade),
    tie: [0, tieY, HC[2]-HR[2]*Math.sqrt(1-((tieY-HC[1])/HR[1])**2)-.004],
    tuck: p.hat ? q => hatFit(p.hat, q, .034).fit : undefined },
    { volume: p.hairVolume, curl: style.kind === "clipped" ? 50 : p.curlSize, part: p.hairPart, line: P.lineUp }, rng(4021));
  for (const { path, width } of hair.shade) shade.mark(path, width);
  coilCount = hair.coils.length/COIL_FLOATS; coreCount = hair.coreIndex.length; curlCards = hair.cards.length/CARD_FLOATS;
  gl.bindVertexArray(null);
  gl.bindBuffer(gl.ARRAY_BUFFER, kit.data); gl.bufferData(gl.ARRAY_BUFFER, hair.coils, gl.DYNAMIC_DRAW);
  gl.bindBuffer(gl.ARRAY_BUFFER, kit.coreData); gl.bufferData(gl.ARRAY_BUFFER, hair.core, gl.DYNAMIC_DRAW);
  gl.bindBuffer(gl.ARRAY_BUFFER, kit.cardData); gl.bufferData(gl.ARRAY_BUFFER, hair.cards, gl.DYNAMIC_DRAW);
  if (cardSegments !== hair.segments) {
    const n = cardSegments = hair.segments;
    gl.bindBuffer(gl.ARRAY_BUFFER, kit.cardStrip); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(Array.from({ length: n+1 }, (_, i) => [i/n,-1,i/n,1]).flat()), gl.STATIC_DRAW);
  }
  gl.bindVertexArray(kit.coreVao); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, hair.coreIndex, gl.DYNAMIC_DRAW); gl.bindVertexArray(null);
  // Only a new pattern or curl size repaints the texture.
  const key = JSON.stringify(hair.paint);
  if (key !== curlKey && hair.paint.length) {
    curlKey = key;
    if (curlTexture) gl.deleteTexture(curlTexture);
    curlTexture = paintCurls(gl, kit.paint.p, hair.paint, rng(913), 256, hair.paint[0].height > 1.6*hair.paint[0].width ? 512 : 256);
  }
}
// The clipped sides of a quiff, combed back over the ears in short strands.
function combSides(card: CardFn, R: () => number, ey: number) {
  for (let f = 0; f < m; f++) {
    const at = [Q[f*4], Q[f*4+1], Q[f*4+2], Q[f*4+3]].map(fp3), nor = [Q[f*4], Q[f*4+1], Q[f*4+2], Q[f*4+3]].map(fn3);
    const area = Math.hypot(...cross(sub(at[2], at[0]), sub(at[3], at[1]))) * .5, per = area*165000;
    if (hairline(at[0], ey) < -.012) continue;
    for (let n = Math.floor(per + R()); n > 0; n--) {
      const u = R(), v = R(), mix4 = (g: V3[]) => add(add(scl(g[0], (1-u)*(1-v)), scl(g[1], u*(1-v))), add(scl(g[2], u*v), scl(g[3], (1-u)*v)));
      const p0 = mix4(at), nn = norm(mix4(nor)), inside = hairline(p0, ey);
      // The long hair on top covers its own roots.
      const top = p0[1] > .06 && Math.abs(p0[0]) < .050*P.templeScale && Math.atan2(p0[1]-.046, p0[2]+.005) < 2.05;
      if (inside < .001 || top || p0[1] < -.060 || R() > .35+.65*sstep(0, .010, inside)) continue;
      const comb: V3 = [.16*(R()-.5), -.42-.5*sstep(-.02, -.09, p0[2])+.24*(R()-.5), -1];
      const dir = norm(sub(comb, scl(nn, dot(comb, nn)))), across = norm(cross(nn, dir));
      const length = (.013+.009*R())*(.40+.60*sstep(0, .022, inside)), lift = .0016+.0024*R(), bend = .34*(R()-.5);
      const width = .0030+.0026*R(), pts: V3[] = [], side: V3[] = [], wide: number[] = [];
      for (let k = 0; k < 5; k++) {
        const t = k/4, along = length*t;
        pts.push(add(add(p0, scl(nn, lift*Math.sin(2.3*t)+.0006-along*along/.17)), add(scl(dir, along), scl(across, bend*along*t))));
        side.push(across); wide.push(width*(1-.8*t*t));
      }
      // Pinned (layer 2 and up), so the nape never follows the shoulders.
      card(pts, side, wide, R(), 2.5+.35*R());
    }
  }
}
function buildCards(p: PersonParams) {
  const hat = p.hat, shade = hairShade();
  const V: number[] = [], I: number[] = []; const R = rng(1234);
  // Reused scratch space. Keep the existing vertex layout and draw count.
  const remaining: number[] = [];
  const card = (pts: V3[], side: V3[], widths: number[], rnd: number, layer: number) => { const b = V.length / 22; const S = pts.length;
    // Tuck hair inside headwear, easing out under the rim. Deform the
    // guides before calculating tangents and shading.
    if (hat) {
      for (const p of pts) {
        const { flap, brim, fit } = hatFit(hat, p, hat === 1 && hairStyle === "swept" ? .031 : .052);
        p[0] *= 1 - (.11+.12*flap)*fit;
        p[1] -= Math.max(0,p[1]-brim)*0.17*fit;
        p[2] *= 1 - (hat===3 ? .16 : .13)*fit;
      }
    }
    shade.mark(pts, widths);
    // Store the rest tip, so both edges use the same length and stiffness.
    const bq = pts[S-1];
    // The third offset holds the lock width, distance to the tip and length
    // in mm. Compute these once in the unanimated pose.
    let width = 0;
    remaining[S-1] = 0;
    for (let k = S-1; k >= 0; k--) {
      width = Math.max(width, widths[k]);
      if (k === S-1) continue;
      const a = pts[k], b = pts[k+1];
      remaining[k] = remaining[k+1] + 1000*Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
    }
    const bw = [1000*width, 0, remaining[0]];
    for (let k = 0; k < S; k++) { const t = k / (S - 1); const T = norm(sub(pts[Math.min(k+1,S-1)], pts[Math.max(k-1,0)]));
      // A ribbon is a chain of straight quads. Store how far the curve
      // through the midpoints passes inside each joint, across the ribbon.
      // Odd and even rows use separate slots so the shader can read the
      // joint at each end of a quad from one interpolated value.
      const sag = k > 0 && k < S-1
        ? dot(sub(scl(add(pts[k-1], pts[k+1]), .5), pts[k]), side[k]) / 4 : 0;
      const odd = k & 1;
      // The guide centre.
      // Both edges must follow the same shoulder during a head turn.
      const bind = pts[k];
      bw[1] = remaining[k];
      // Interpolate signed width and divide in the fragment shader. Linear
      // 0..1 UVs bend every fibre along the diagonal of a tapered quad.
      for (const sgn of [-1, 1]) {
        const p = add(pts[k], scl(side[k], sgn * widths[k] * 0.5));
        const u = sgn * widths[k]*1000;
        V.push(p[0],p[1],p[2],T[0],T[1],T[2],u,t,rnd,layer,bind[0],bind[1],bind[2],bq[0],bq[1],bq[2],bw[0],bw[1],bw[2],odd ? 0 : sag,odd ? sag : 0,odd);
      }
    }
    for (let k = 0; k < S - 1; k++) { const a = b + k*2; I.push(a, a+1, a+3, a, a+3, a+2); } };
  const ey = eyes.L[1];
  const LONG = LONGS.includes(hairStyle);
  const clumps = makeClumps(hairStyle, rng(8173)), under = makeUnder(hairStyle, rng(5197));
  if (hairStyle === "bob" || hairStyle === "waves" || hairStyle === "long" || hairStyle === "fringe" || hairStyle === "blunt" || hairStyle === "sleek" || hairStyle === "silk" || hairStyle === "swept" || hairStyle === "shag" ||
      hairStyle === "cascade" || hairStyle === "pixie" || hairStyle === "tucked" || hairStyle === "lowpony" || hairStyle === "curtains" || hairStyle === "quiff") {
    const rim: V3[] = [];
    if (hairStyle === "quiff") for (let i = 0; i < NF; i++) if (fpos[i*3+2] > .03 && Math.abs(hairline(fp3(i), ey)) < .0022) rim.push(fp3(i));
    // Hats press the top flat.
    looseHair(hairStyle, fpos, R, card, p.hat ? -50 : p.hairVolume, rim);
  } else if (LONG) tiedHair(card, R, ey, clumps, under);
  const grown = (hairStyle in COIL_STYLES || hairStyle in CROPS) && !LONG;
  if (hairStyle === "quiff") combSides(card, R, ey);
  buildCoils(p, shade); buildCrop();
  if (hairStyle !== "bald" && !LONG && !grown) {
    const density = 26600*rootDensity(), layers = [0.001, 0.004, 0.008];
    for (let f = 0; f < m; f++) {
      const vs = [Q[f*4], Q[f*4+1], Q[f*4+2], Q[f*4+3]]; const c = scl(vs.reduce((s, v) => add(s, fp3(v)), [0,0,0]), 0.25);
      if (hairline(c, ey) < -0.004) continue;
      const area = Math.hypot(...cross(sub(fp3(vs[2]), fp3(vs[0])), sub(fp3(vs[3]), fp3(vs[1])))) * 0.5;
      const per = area * density; let cnt = Math.floor(per) + (R() < per % 1 ? 1 : 0);
      while (cnt-- > 0) {
        const u = R(), v = R(); const lerp4 = (g: (i: number) => V3) => add(add(scl(g(vs[0]), (1-u)*(1-v)), scl(g(vs[1]), u*(1-v))), add(scl(g(vs[2]), u*v), scl(g(vs[3]), (1-u)*v)));
        const p0 = lerp4(fp3); const nn = norm(lerp4(fn3));
        const hl = hairline(p0, ey); if (hl < 0) continue;
        const edge = sstep(0, 0.012, hl);
        const guide = clumps.get(p0, nn); if (hl>0.004) under.addRoot(p0, nn, guide.dir);
        for (let li = 0; li < layers.length; li++) {
          if (li === layers.length - 1 && R() < 0.45) continue;
          const dir = clumps.direction(guide, p0, nn);
          const front = sstep(0.015, 0.075, p0[2]) * sstep(ey + 0.02, ey + 0.08, p0[1]);
          const crown = sstep(ey, ey + 0.083, p0[1]);
          const lr = guide.len * 0.88 + R() * 0.12, S = 7;
          const pts: V3[] = [], side: V3[] = [], wid: number[] = [];
          const across = norm(cross(nn,dir));
          const length = (0.012 + 0.009*lr + 0.015*crown) * (0.52+0.48*edge);
          const volume = layers[li] * (0.62+0.52*crown) * (0.55+0.45*edge);
          const width = 0.0056*(0.8+R()*0.4)*(0.46+0.54*edge);
          // Short locks lift at the front then settle back towards the scalp at their tips.
          for (let k = 0; k < S; k++) {
            const t = k/(S-1), sweep = length*t, lateral = length*0.24*Math.sin(t*3.1+guide.phase)*t;
            const rise = volume*(0.15+Math.sin(t*2.22)) + 0.009*front*Math.sin(t*2.8) - sweep*sweep/0.19;
            pts.push(add(add(p0,scl(nn,rise)),add(scl(dir,sweep),scl(across,lateral))));
            wid.push(width*(1-0.88*t*t));
          }
          clumps.converge(guide, li, pts);
          for (let k = 0; k < S; k++) { const T = norm(sub(pts[Math.min(S - 1, k + 1)], pts[Math.max(0, k - 1)])); let w = norm(cross(nn, T)); if (k && dot(w, side[k - 1]) < 0) w = scl(w, -1); side[k] = w; }
          card(pts, side, wid, R(), li / (layers.length - 1));
        } } }
  }
  const baseTris = I.length / 3; if (!grown) under.emit(card, baseTris);
  shade.bake(fpos, fnrm, zFine);
  gl.bindBuffer(gl.ARRAY_BUFFER, vbZ);
  gl.bufferSubData(gl.ARRAY_BUFFER, 0, zFine);
  hairCount = I.length;
  gl.bindVertexArray(hvao); gl.bindBuffer(gl.ARRAY_BUFFER, hvb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(V), gl.DYNAMIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, hib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(I), gl.DYNAMIC_DRAW);
  (window as any).__cards = { style: hairStyle, hairTris: hairCount / 3, underTris: under.tris(), clumps: clumps.count(), verts: V.length / 22, coils: coilCount, curls: curlCards, coreTris: coreCount / 3, cropTris: cropCount / 3 };
}

  const P: Record<string, number> = {};
  const bakedShape = new Float32Array(pos.length);
  let lastCut = "", lastBeard = -1, lastHat = "";
  function rebuild(p: PersonParams, alloy: boolean): void {
    if (p.complexion && !requested) {
      requested = true;
      void loadImg(baseUrl + "mara.webp").then(image => {
        portrait = mkTex(image, true);
      }).catch(() => { requested = false; });
    }
    P.headWidth = sgn(p.width); P.headLength = sgn(p.length); P.jaw = sgn(p.jaw); P.chin = sgn(p.chin); P.nose = sgn(p.noseSize);
    P.templeScale = 1+0.186*P.headWidth;
    const age = ageProfile(p);
    P.eyeSize = sgn(p.eyeSize); P.lips = sgn(p.lips); P.mouthWidth = sgn(p.mouthWidth); P.age = age.morph;
    P.cheeks = sgn(p.cheeks); P.ears = sgn(p.ears); P.noseWidth = sgn(p.noseWidth); P.eyeSpacing = sgn(p.eyeSpacing);
    if (P.nose < 0 && P.noseWidth < 0 && !alloy) {
      // Both scanned shapes pull the wings inwards. Together they folded the nostrils shut.
      const short = -P.nose, thin = -P.noseWidth;
      P.nose *= 1 - .4 * thin; P.noseWidth *= 1 - .6 * short;
    }
    P.eyeRound = p.eyeShape === 0 ? 0.7 : 0; P.eyeAlmond = p.eyeShape === 1 ? 0.8 : 0; P.eyeSoft = p.eyeShape === 2 ? 0.8 : 0;
    // The accessory pass draws hats.
    hairStyle = HAIR_KEYS[p.hair] ?? "short";
    P.lineUp = LINED.includes(hairStyle) ? p.lineUp/100 : 0; P.fade = p.fade;
    pos.set(base);
    for (const mm of morphs) { if (EXPR.includes(mm.name)) continue; const w = P[mm.name] ?? 0; if (mm.sign === "+" ? w <= 0 : w >= 0) continue; const a = Math.abs(w) * mm.max / 32767;
      for (let j = 0; j < mm.n; j++) { const v = mm.idx[j] * 3; pos[v] += mm.d[j * 3] * a; pos[v + 1] += mm.d[j * 3 + 1] * a; pos[v + 2] += mm.d[j * 3 + 2] * a; } }
    sculptProfile(pos, p);
    if (alloy) shapeAlloy(pos);
    else {
      sculptNose(pos, p);
      sculptLips(pos, p, age.tissue);
      ageCheeks(pos, P.templeScale, age.tissue);
    }
    // Round the open ends of the source bust before recomputing normals.
    // Side views otherwise expose the inside of each cut sleeve.
    for (let i=0; i<pos.length; i+=3) {
      const x = Math.abs(pos[i]);
      if (x <= 0.157 || pos[i+1] > -0.11) continue;
      const t = Math.min(1, (x-0.157)/0.043);
      const arc = Math.cos(t*Math.PI/2);
      pos[i] = Math.sign(pos[i])*(0.157+0.034*Math.sin(t*Math.PI/2));
      pos[i+1] = -0.185 + (pos[i+1]+0.185)*arc;
      pos[i+2] = -0.034 + (pos[i+2]+0.034)*arc;
    }
    // A palette change or length drag only needs new uniforms. Avoid
    // rebuilding all the hair and expression layers for the same sculpt.
    const changed = !lastCut || pos.some((value,i) => value !== bakedShape[i]);
    if (changed) {
      bakedShape.set(pos);
      subdivide(pos, 3, fpos);
      surfaceNormals(fpos, fnrm);
      fitLids();
      bakeExpressionNormals();
      gl.bindBuffer(gl.ARRAY_BUFFER, vbP); gl.bufferSubData(gl.ARRAY_BUFFER, 0, fpos);
      gl.bindBuffer(gl.ARRAY_BUFFER, vbN); gl.bufferSubData(gl.ARRAY_BUFFER, 0, fnrm);
      eyes.L = sphereOf(meta.eyeL); eyes.R = sphereOf(meta.eyeR);
      // Measure once per sculpt. Leave room behind the top rim for the
      // furrowed brow, without lifting the frame on each expression.
      temple = 0;
      frameDepth = eyes.L[2] + eyes.L[3] + .011;
      for (let i = 0; i < NF; i++) {
        const y = fpos[i*3+1] - eyes.L[1], x = Math.abs(fpos[i*3]);
        // Fit the arms to the temples just above the ears, independently of eye spacing.
        if (y > .012 && y < .021 && Math.abs(fpos[i*3+2]) < .018) temple = Math.max(temple, x);
        if (y < -.002 || y > .023 || x > .028) continue;
        const clearance = y > .01 ? .004 + Math.max(0, exprFine[8][i*3+2]) : .0025;
        frameDepth = Math.max(frameDepth, fpos[i*3+2] + clearance);
      }
      { let sy = 0, sw = 0; for (let i = 0; i < n; i++) { const w = zones8[i * 12] / 255; if (w > 0.8) { sy += pos[i * 3 + 1]; sw++; } } mouthY = sw ? sy / sw : eyes.L[1] - 0.075; }   // 1.25.12: the lip line, for the anger lip press
    }
    const line = `${hairStyle},${P.lineUp},${FADED.includes(hairStyle) ? P.fade : 0}`, refit = changed || lastCut !== line || p.beard !== lastBeard;
    if (refit) fitRoots(p.beard, P.templeScale);
    const hatKey = [p.hat, p.hairVolume, p.curlSize, p.hairPart].join();
    if (changed || lastCut !== line || lastHat !== hatKey) {
      buildCards(p);
    } else if (refit) {
      gl.bindBuffer(gl.ARRAY_BUFFER, vbZ);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, zFine);
    }
    const lashKey = [p.lashLength, p.lashVolume, p.lashCurl, p.mascara].join();
    if (changed || lashKey !== lastLash) fitLashes(p);
    lastLash = lashKey;
    lastBeard = p.beard;
    lastCut = line;
    lastHat = hatKey;
    gl.bindVertexArray(null);
  }
  function draw(F: PersonFrame, Mh: M4, Mb: M4, p: PersonParams): void {
    const W = F.w; const inv = inv4(Mh);
    const camO = xf(inv, F.cam, 1);
    const toObj = (v: number[]): number[] => { const o = xf(inv, v, 0); const l = Math.hypot(o[0], o[1], o[2]) || 1; return o.map((x) => x / l); };
    const Ls = F.lights.map(toObj), up = toObj([0, 1, 0]);
    const sk = hexLin(SKIN[p.skin] ?? SKIN[4]); const ut = (p.under - 55) / 45; const skin = [sk[0] * (1 + 0.05 * ut), sk[1] * (1 + 0.01 * ut), sk[2] * (1 - 0.08 * ut)];
    const age = ageProfile(p);
    const rawHair = hexLin(hairHex(p));
    const silver = age.grey;
    // The dense curl and crop layers scatter more light than individual guides.
    const layered = hairStyle in CLIPPED || hairStyle in COIL_STYLES || hairStyle in CROPS;
    const hc = silverMix(rawHair, silver * (layered ? .56 : .84));
    // Bright dye is for the hair. Matching brows stay closer to their own color.
    const dyed = p.hairColor >= 19 && p.browColor === 0 ? .72 : p.hairRoots/140;
    const brow = silverMix(p.browColor === 0 ? rawHair.map((v, i) => v*.8+([.0105,.0072,.0056][i]*1.4-v*.8)*dyed) : hexLin(hairHex(p, p.browColor - 1)), .24 * silver);
    const lip = LIPS[p.lipColor]; const lc = lip ? hexLin(lip) : [0, 0, 0];
    const blink = Math.max(W.eyeBlinkLeft ?? 0, W.eyeBlinkRight ?? 0);
    const smile = Math.max(W.mouthSmileLeft ?? 0, W.mouthSmileRight ?? 0);
    const bL = Math.min(1, W.eyeBlinkLeft ?? 0), bR = Math.min(1, W.eyeBlinkRight ?? 0); void blink;
    // 1.25.10: the same face weights the Stylized look reads drive the realistic morphs (feelings, emotes, assistant states, mimic, talk)
    const curve = (W.mouthCurve ?? 0.32) - 0.32;
    // 1.25.12 anger: brow-down is the anger/scowl driver. Brows drop and squeeze in, the upper lids come down and the lower lids rise (tense eyes), the mouth corners drop and the lips press shut.
    const ang = Math.min(1, Math.max(W.browDownLeft ?? 0, W.browDownRight ?? 0));
    const press = 0.72 * ang * Math.max(0, 1 - smile * 2) * Math.max(0, 1 - (W.jawOpen ?? 0) * 3);
    // A heavier resting lid leaves the full closing and widening range available.
    const rest = F.alloy ? 0 : .13 * age.tissue;
    const bLa = Math.max(bL, ang * .04) + rest * (1 - bL) * (1 - (W.eyeWideLeft ?? 0));
    const bRa = Math.max(bR, ang * .04) + rest * (1 - bR) * (1 - (W.eyeWideRight ?? 0));
    const expr = [Math.min(1, (W.jawOpen ?? 0) * 1.1) + .28 * (W.jawExtend ?? 0), bLa * BLINK_K, bRa * BLINK_K, Math.min(1, Math.max(smile * 0.9, curve * 0.75)), Math.min(1, Math.max(W.browInnerUp ?? 0, W.browRaise ?? 0))];
    // The lip seal leads a kiss. An open vowel keeps a round aperture
    // with less protrusion, even when both camera signals are present.
    const purse = W.mouthPucker ?? 0, funnel = W.mouthFunnel ?? 0;
    const closed = purse * Math.max(0, 1 - expr[0] * 6);
    const narrow = Math.min(1, funnel + purse - closed);
    const width = W.mouthWidth ?? .105;
    const widthPose = width < .08 ? 0 : Math.max(0, (.105 - width) / .013) * .8 * (1 - ang);
    const ex2 = [
      Math.min(1, Math.max(Math.max(W.eyeSquintLeft ?? 0, W.eyeSquintRight ?? 0) * (0.8 - 0.37 * ang) + Math.max(W.cheekSquintLeft ?? 0, W.cheekSquintRight ?? 0) * 0.25, ang * 0.28)),
      Math.min(1, Math.max(W.eyeWideLeft ?? 0, (W.browOuterUpLeft ?? 0) * 0.8)), Math.min(1, Math.max(W.eyeWideRight ?? 0, (W.browOuterUpRight ?? 0) * 0.8)),
      Math.min(1, Math.max(W.browDownLeft ?? 0, W.browDownRight ?? 0)),
      Math.min(1, Math.max(W.mouthFrownLeft ?? 0, W.mouthFrownRight ?? 0, -curve * (0.9 - 0.25 * ang), ang * 0.34)),
      Math.min(1, Math.max(widthPose, purse * .9 + funnel * .77))];
    const aim = (e: number[]) => eyeAim(camO, e, W.eyeLookX ?? 0, W.eyeLookY ?? 0, F.contact);
    const left = aim(eyes.L), right = aim(eyes.R);
    const lidL = followLid(left.pitch, bLa, ex2[1]), lidR = followLid(right.pitch, bRa, ex2[2]);
    // The upper lid overlaps the iris at rest. Release that weight for
    // raised eyes, expressive squints, and blinks. Lashes share the morph.
    for (const lid of [lidL, lidR]) {
      const rest = (1 - ex2[0]) * (1 - lid.wide) * (1 - lid.closed);
      if (p.eyeShape === 0) lid.closed = Math.max(lid.closed, .125 * rest);
      else lid.wide += (F.alloy ? .23 : p.eyeShape === 1 ? .09 : .055) * rest;
    }
    ex2[1] = lidL.wide; ex2[2] = lidR.wide;
    // 1.25.13: per-side factors so Copy face can show a half smile, one frown corner, one lowered brow or one squint (1 = symmetric, as before)
    const fac = (eff: number, base: number): number => (base > 0.002 ? Math.max(0, Math.min(1, eff / base)) : 1);
    const sideSmile = (k: "Left" | "Right"): number => Math.max((W["mouthSmile" + k] ?? 0) * 0.9, curve * 0.75);
    const sideFrown = (k: "Left" | "Right"): number => Math.max(W["mouthFrown" + k] ?? 0, -curve * (0.9 - 0.25 * ang), (W["browDown" + k] ?? 0) * 0.34);
    const sideSq = (k: "Left" | "Right"): number => Math.max((W["eyeSquint" + k] ?? 0) * (0.8 - 0.37 * ang) + (W["cheekSquint" + k] ?? 0) * 0.25, (W["browDown" + k] ?? 0) * 0.28);
    const side1 = [fac(sideSmile("Left"), expr[3]), fac(sideSmile("Right"), expr[3]), fac(sideFrown("Left"), ex2[4]), fac(sideFrown("Right"), ex2[4])];
    const side2 = [fac(W.browDownLeft ?? 0, ex2[3]), fac(W.browDownRight ?? 0, ex2[3]), fac(sideSq("Left"), ex2[0]), fac(sideSq("Right"), ex2[0])];
    if (leftX === 0) leftX = sideOfLeft();
    // +x eye first. A squint has already closed part of the opening, so a
    // blink on top of it only travels the rest.
    const lidSquint = [ex2[0]*side2[leftX > 0 ? 2 : 3], ex2[0]*side2[leftX > 0 ? 3 : 2]];
    expr[1] = Math.min(1, lidL.closed * BLINK_K) * (1 - squintReach * lidSquint[0]);
    expr[2] = Math.min(1, lidR.closed * BLINK_K) * (1 - squintReach * lidSquint[1]);
    // Match the shader's smile lower-lid rise so eyelid contact shadow stays anchored on the rim.
    const cheekSm = expr[3] + .28 * expr[3] * (1 - expr[3]);
    // Where both lid edges are in this pose, for contact shadow, tears and liner.
    const rimCurves = rims.flatMap((pair, side) => pair.flatMap((rim, lower) => rimCurve(rimFits[side*2 + lower], rim.map((v) => {
      const y = v*3 + 1;
      const blinkSide = side === 0 ? expr[1] : expr[2];
      const lLift = lower === 1 && !F.alloy ? .0022 * cheekSm * (1 - Math.min(1, blinkSide)) : 0;
      return fpos[y] + exprFine[1][y]*expr[1] + exprFine[2][y]*expr[2] + sqFine[y]*lidSquint[side]
        + exprFine[6][y]*ex2[1] + exprFine[7][y]*ex2[2] + lLift;
    }))));
    const lidEdges = (pr: { u: (n: string) => WebGLUniformLocation | null }): void => {
      gl.uniform1fv(pr.u("uRim[0]"), rimCurves); gl.uniform2f(pr.u("uRimX"), rimFits[0].center, rimFits[0].half);
    };
    (window as any).__realExpr = [...expr, ...ex2]; (window as any).__realAngry = [ang, press]; (window as any).__realSide = [...side1, ...side2, leftX];
    const pass = F.material;
    const sweep = pass && pass.layer !== pass.previous ? Math.min(1, Math.max(0,(F.time-pass.start)/1.4)) : 1;
    const target = pass?.layer ?? 0, from = sweep < 1 ? pass!.previous : target;
    // Pin the comparison to the head so the divider turns with the face.
    const reveal = pass?.meshReveal ?? 1;
    const split = target === 1 && reveal < 1;
    const edge = split ? (reveal === 0 ? -1 : (reveal - .5) * .18) : sweep < 1 ? sweep * .32 - .16 : 1;
    const studio = F.light?.enabled ? F.light : undefined;
    const common = (pr: { u: (n: string) => WebGLUniformLocation | null }): void => {
      gl.uniform1f(pr.u("uAlloy"), F.alloy ? 1 : 0);
      const [near, far] = leftX > 0 ? [W.puffLeft, W.puffRight] : [W.puffRight, W.puffLeft];
      gl.uniform3f(pr.u("uAir"), fpos[493 * 3 + 1], near ?? 0, far ?? 0);
      gl.uniform1f(pr.u("uParts"), pass?.parts ?? 0);
      gl.uniform4f(pr.u("uStudio"), studio?.fill ?? 1, studio?.warmth ?? 0, studio?.highlights ?? 1, studio?.scattering ?? 1);
      gl.uniform3f(pr.u("uLayers"), split ? 0 : from, target, edge);
      gl.uniformMatrix4fv(pr.u("uVP"), false, F.vp); gl.uniformMatrix4fv(pr.u("uM"), false, Mh); gl.uniform3fv(pr.u("uCam"), camO);
      gl.uniform3fv(pr.u("L0"), Ls[0]); gl.uniform3fv(pr.u("L1"), Ls[1]); gl.uniform3fv(pr.u("L2"), Ls[2]); gl.uniform3fv(pr.u("uUp"), up);
      gl.uniform4f(pr.u("uTint"), F.tint[0], F.tint[1], F.tint[2], F.tint[3]); gl.uniform1f(pr.u("uDim"), F.dim);
    };
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.CULL_FACE);
    if (F.alloy) (alloyBody ??= createAlloyBody(gl, prog)).draw(F, Mh, Mb);
    gl.useProgram(pSkin.p); common(pSkin); gl.uniformMatrix4fv(pSkin.u("uMb"), false, Mb);
    gl.uniform1f(pSkin.u("uCry"), F.cryTime ?? 0);
    gl.uniform1f(pSkin.u("uWrinkles"), F.light?.wrinkles ?? 0);
    gl.uniform4f(pSkin.u("uExpr"), expr[0], expr[1], expr[2], expr[3]); gl.uniform1f(pSkin.u("uBrowUp"), expr[4]);
    // Speech already closes the jaw on M, B and P. A light seal keeps the
    // corners from folding in. Captured presses keep their measured strength.
    const speechPress = (W.lipPress ?? 0) * (F.alloy ? 1 : .34);
    gl.uniform1f(pSkin.u("uWings"), p.noseWings / 50);
    gl.uniform4f(pSkin.u("uAng"), ang, Math.max(press, speechPress, W.mouthPressLeft ?? 0, W.mouthPressRight ?? 0), W.mouthStretch ?? 0, W.noseSneerLeft ?? 0);
    gl.uniform4f(pSkin.u("uFeat"), eyes.L[0], eyes.L[1], mouthY, W.noseSneerRight ?? 0);
    gl.uniform4f(pSkin.u("uBrowE"), ang, Math.min(1, W.browInnerUp ?? 0), Math.min(1, Math.max(W.browOuterUpLeft ?? 0, W.browRaise ?? 0)), Math.min(1, Math.max(W.browOuterUpRight ?? 0, W.browRaise ?? 0)));
    gl.uniform4f(pSkin.u("uExpr2"), ex2[0], ex2[1], ex2[2], ex2[3]); gl.uniform2f(pSkin.u("uExpr3"), ex2[4], ex2[5]);
    gl.uniform4f(pSkin.u("uSide1"), side1[0], side1[1], side1[2], side1[3]); gl.uniform4f(pSkin.u("uSide2"), side2[0], side2[1], side2[2], side2[3]); gl.uniform1f(pSkin.u("uLX"), leftX);
    const BS = [[0.2, 1.0, 0], [1.6, 1.0, 0], [0.9, 0.85, 0], [1.0, 1.5, 0], [0.6, 1.0, 1], [1.0, 0.55, 0]][p.brow] ?? [1, 1, 0];
    gl.uniform4f(pSkin.u("uBrowS"), BS[0], BS[1] * (1 + 0.6 * sgn(p.browThick)), sgn(p.browHeight) * 0.0045, BS[2]);
    gl.uniform2f(pSkin.u("uGroom"), p.stubble / 100, p.liner / 100); lidEdges(pSkin);
    gl.uniform4f(pSkin.u("uSkinX"), p.blush / 100, p.freckles / 100, sgn(p.stylize), HAIR_USES.edges?.(hairStyle) ? p.edges / 100 : 0); gl.uniform1f(pSkin.u("uSize"), 1 + 0.1 * sgn(p.shoulders));
    const br = F.breath ?? [0, 0, 0, 0];
    gl.uniform4f(pSkin.u("uBreath"), br[0], br[1], br[2], br[3]);
    gl.uniform3fv(pSkin.u("uSkin"), skin); gl.uniform3fv(pSkin.u("uBrow"), brow); gl.uniform3fv(pSkin.u("uShirt"), hexLin(shirtHex(p)));
    gl.uniform2f(pSkin.u("uOutfit"), p.shirtStyle, p.zip/100);
    gl.uniform1f(pSkin.u("uTempleScale"), P.templeScale);
    gl.uniform1f(pSkin.u("uAge"), F.alloy ? 0 : age.texture);
    gl.uniform1f(pSkin.u("uTissue"), F.alloy ? 0 : age.tissue);
    // Clipped sides are all new growth, so dark roots color them right through.
    const undercut = hairStyle === "quiff", rooted = undercut ? Math.min(1, p.hairRoots/22) : LINED.includes(hairStyle) ? 0 : p.hairRoots/100;
    const clippedHair = hc.map((v, i) => v+((undercut ? [.023,.0180,.0142] : [.0105,.0072,.0056])[i]-v)*rooted*(1-silver));
    gl.uniform3fv(pSkin.u("uHair"), clippedHair);
    gl.uniform3fv(pSkin.u("uBeardHair"), silverMix(p.beardColor ? hexLin(hairHex(p, p.beardColor-1)) : rawHair, silver * .36));
    // Explicit silver highlights still reach the temples and beard at any age.
    const highlighted = p.hair && p.highlight === SILVER_HIGHLIGHT;
    gl.uniform1f(pSkin.u("uSilver"), highlighted ? Math.max(silver, .66) : silver);
    const crop = [P.lineUp, .0006*(p.fade-50), LINED.includes(hairStyle) ? p.hairPart : 0, CROPS[hairStyle]?.wave ?? 0] as const;
    gl.uniform4f(pSkin.u("uCrop"), ...crop);
    gl.uniform1f(pSkin.u("uHairOn"), SCALP_PAINT[hairStyle] ?? 1);
    gl.uniform4f(pSkin.u("uLip"), lc[0], lc[1], lc[2], lip ? p.lipCoverage / 100 : 0);
    gl.uniform2f(pSkin.u("uRound"), closed, narrow);
    gl.uniform4f(pSkin.u("uMidface"), (W.noseRight ?? 0) - (W.noseLeft ?? 0),
      (W.noseUp ?? 0) - (W.noseDown ?? 0), W.noseFlare ?? 0, W.lipTuck ?? 0);
    gl.uniform1f(pSkin.u("uGather"), F.alloy ? 0 : Math.min(closed, W.lipGather ?? 0));
    // A Broad smile is wider and shows more of the teeth.
    gl.uniform3f(pSkin.u("uSmileFit"), sgn(p.smileWidth) + (p.smile === 2 ? .45 : 0), sgn(p.smileCurve), (p.smile === 2 ? 1 : 0) + Math.max(0, p.gums - 35) / 65);
    gl.uniform3f(pSkin.u("uLips"), p.lipLines / 100, sgn(p.lipEdge), sgn(p.lipTone));
    const [bareUpper, bareLower] = BARE_LIPS[p.lipNatural] ?? BARE_LIPS[0];
    gl.uniform4f(pSkin.u("uLipUpper"), ...(bareUpper ? hexLin(bareUpper) : [0, 0, 0]) as [number, number, number], bareUpper ? 1 : 0);
    gl.uniform3fv(pSkin.u("uLipLower"), bareLower ? hexLin(bareLower) : [0, 0, 0]);
    gl.uniform4f(pSkin.u("uLipLook"), p.lipTwoTone / 100, sgn(p.lipWarmth), sgn(p.lipPads), p.lipBorder / 100);
    gl.uniform4f(pSkin.u("uLipForm"), sgn(p.lipSides), p.philtrum / 100, p.lipLiner / 100, p.lipFinish);
    // Only a resting gap keeps the sides together. Speech and smiles open them.
    const apart = W.lipsApart ?? 0;
    gl.uniform1f(pSkin.u("uApart"), apart > .001 ? Math.max(0, 1 - Math.max(0, (W.jawOpen ?? 0) - apart) / .05) * Math.max(0, 1 - 2.5 * expr[3]) : 0);
    const teeth = (pr: { u: (n: string) => WebGLUniformLocation | null }): void => {
      gl.uniform4f(pr.u("uTeeth"), sgn(p.teethSize), sgn(p.teethShape), 1 - p.teethEven / 100, p.enamel / 100);
      gl.uniform4f(pr.u("uBite"), sgn(p.teethLength), p.teethGap / 100, p.gums / 100, p.lowerTeeth / 100);
      gl.uniform2f(pr.u("uSet"), p.teeth, Math.max(0, Math.min(1, (expr[3] - .4) / .4)));
    };
    teeth(pSkin);
    // Face weights have already been mirrored by Copy face. The mesh's
    // anatomical left is inferred from its left blink morph.
    const signed = (a: string, b: string) => leftX * ((W[a] ?? 0) - (W[b] ?? 0));
    gl.uniform3f(pSkin.u("uMouthMove"), signed("mouthLeft", "mouthRight"),
      signed("jawLeft", "jawRight"), W.mouthPoutLower ?? 0);
    gl.uniform4f(pSkin.u("uSpeech"), p.enamel / 100, p.lipGloss / 100, W.lowerLipBite ?? 0, W.tongueUp ?? 0);
    const pull = (["mouthUpperUpLeft", "mouthUpperUpRight", "mouthLowerDownLeft", "mouthLowerDownRight"] as const).map(k => F.alloy ? 0 : W[k] ?? 0);
    gl.uniform4f(pSkin.u("uLipPull"), pull[0], pull[1], pull[2], pull[3]);
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D_ARRAY, normalMap);
    gl.uniform1i(pSkin.u("uNormals"), 3);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, portrait ?? texD);
    gl.uniform1i(pSkin.u("uPortrait"), 2);
    gl.uniform1f(pSkin.u("uComplexion"), portrait ? p.complexion / 100 : 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, texBrow); gl.uniform1i(pSkin.u("uBrowAtlas"), 1);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texD); gl.uniform1i(pSkin.u("uDetail"), 0);
    gl.uniform3fv(pSkin.u("uEye"), [eyes.L[0], eyes.L[1], eyes.L[2]]); gl.uniform1f(pSkin.u("uEyeR"), eyes.L[3]); gl.uniform1i(pSkin.u("uDebug"), 0);
    // Anchor the dental surface 7 mm behind the lip seam on this face.
    const mouthZ = Math.min(fpos[493 * 3 + 2], fpos[474 * 3 + 2]);
    // Fit the dental arch to the saved width. A grin stretches the lips,
    // but must never stretch or slide the teeth with them.
    gl.uniform4f(pSkin.u("uMouth"), fpos[493 * 3 + 1], mouthZ - 0.007, expr[0], 1 + .14 * sgn(p.mouthWidth));
    gl.uniform3f(pSkin.u("uFur"), 0, 0, 0);
    const pixel = 2 / (Math.hypot(F.vp[1], F.vp[5], F.vp[9]) * Math.max(1, gl.drawingBufferHeight));
    gl.uniform3f(pSkin.u("uBeard"), p.beardCurl / 100, p.beardFullness / 100, pixel);
    // Follow the lip vertices through the main mouth shapes, in millimeters from the seam.
    const lipAt = (v: number): [number, number, number] => [0, 1, 2].map(k => {
      const i = v*3 + k;
      return (fpos[i] + exprFine[0][i]*expr[0] + exprFine[3][i]*expr[3]*(k === 1 ? .6 : 1) + exprFine[9][i]*ex2[4] + exprFine[10][i]*ex2[5]*.5
        - (k === 1 ? fpos[493*3+1] : k === 2 ? mouthZ - .007 : 0)) * 1000;
    }) as [number, number, number];
    const out = Math.max(0, Math.min(1, W.tongueOut ?? 0)), lipEdge = lipAt(493);
    const showTongue = !F.alloy && (out > 0 || expr[0] > .02);
    let tongue = { tip: [0, 0, 0], half: 1, reach: 0 };
    if (showTongue) {
      tongue = poseTongue({ lipY: lipEdge[1], lipZ: lipEdge[2], corner: Math.max(...[...lipRim].map(v => Math.abs(lipAt(v)[0]))),
        front: LIP_FRONT.map(v => { const at = lipAt(v); return [at[1], at[2]]; }),
        opening: LIP_OPENING.map(v => { const at = lipAt(v); return [Math.abs(at[0]), at[1]]; }),
        jaw: expr[0], out, side: leftX * (W.tongueSide ?? 0), curl: W.tongueCurl ?? 0, up: W.tongueUp ?? 0,
        length: p.tongueLength, width: p.tongueWidth, tip: p.tongueTip }, tongueMesh);
    }
    // The tongue shades the lip and chin below it.
    gl.uniform4f(pSkin.u("uTongueAt"), tongue.tip[0], tongue.tip[1], tongue.half, showTongue ? Math.min(1, tongue.reach / 9) : 0);
    gl.uniform1f(pSkin.u("uLipEdge"), lipEdge[1]); gl.uniform1f(pSkin.u("uMoist"), p.mouthShine / 100);
    gl.bindVertexArray(vao); gl.drawElements(gl.TRIANGLES, faceCount, gl.UNSIGNED_SHORT, 0);
    const opening = (): void => gl.drawElements(gl.TRIANGLES, skinIdx.length - faceCount, gl.UNSIGNED_SHORT, faceCount * 2);
    if (showTongue) gl.depthMask(false);
    opening();
    gl.depthMask(true);
    if (target === 1 || from === 1) {
      // Reuse the deformed mesh and its depth buffer. Allocate edges on first inspection.
      if (!lines) {
        const edges = new Uint16Array(skinIdx.length * 2);
        for (let i = 0; i < skinIdx.length; i++) {
          edges[i*2] = skinIdx[i];
          edges[i*2+1] = skinIdx[i%3 === 2 ? i-2 : i+1];
        }
        lines = gl.createBuffer();
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, lines);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, edges, gl.STATIC_DRAW);
      } else gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, lines);
      gl.uniform1i(pSkin.u("uDebug"), 1);
      gl.depthFunc(gl.LEQUAL);
      gl.drawElements(gl.LINES, skinIdx.length * 2, gl.UNSIGNED_SHORT, 0);
      gl.depthFunc(gl.LESS);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
      gl.uniform1i(pSkin.u("uDebug"), 0);
    }
    if (showTongue) {
      // The tongue is behind the painted opening but in front of nothing else,
      // so it only tests against the lips and skin.
      gl.useProgram(pTongue.p); common(pTongue);
      gl.bindBuffer(gl.ARRAY_BUFFER, tvb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, tongueMesh);
      gl.uniform4f(pTongue.u("uMouth"), fpos[493*3+1], mouthZ - .007, expr[0], 1 + .14 * sgn(p.mouthWidth));
      gl.uniform2f(pTongue.u("uRound"), closed, narrow); teeth(pTongue);
      gl.uniform4f(pTongue.u("uTongue"), tongue.half, tongue.reach, p.mouthShine / 100, p.tongueColor / 100);
      gl.uniform2f(pTongue.u("uLipAt"), lipEdge[1], lipEdge[2]);
      gl.uniform1f(pTongue.u("uSmile"), expr[3]);
      gl.uniform1f(pTongue.u("uDark"), Math.max(0, Math.min(1, 1 - (.2126*skin[0] + .7152*skin[1] + .0722*skin[2] - .05) / .35)));
      const blending = gl.isEnabled(gl.BLEND);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.blendEquation(gl.FUNC_ADD);
      gl.bindVertexArray(tongueVao); gl.drawElements(gl.TRIANGLES, tongueIdx.length, gl.UNSIGNED_SHORT, 0);
      if (!blending) gl.disable(gl.BLEND);
      // Restore the depth of the opening, or hair behind the head and beard on the far cheek show through it.
      gl.useProgram(pSkin.p); gl.bindVertexArray(vao);
      gl.uniform3f(pSkin.u("uFur"), 0, 0, 0);
      gl.colorMask(false, false, false, false); opening(); gl.colorMask(true, true, true, true);
    }
    if (!F.alloy && rootCount) {
      const trim = p.beardLength/100, length = p.beard === 3 ? .010 + .025*trim : p.beard === 8 ? .0012 + .0035*trim : p.beard === 5 ? .003 + .016*trim : p.beard === 6 ? .0025 + .0105*trim : .002 + .008*trim;
      gl.uniform3f(pSkin.u("uFur"), 1 + p.beardLength/100, length, hairStyle in COIL_STYLES || hairStyle in CROPS ? 1 : 0);
      const near = p.beard > 0 && pixel < .0002;
      gl.bindVertexArray(rootsVao);
      gl.depthMask(false);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, near ? 2*(FAR+1) : 0, 2*((near ? NEAR : FAR)+1), near ? rootCount : farCount);
      gl.depthMask(true);
    }
    const eye = F.alloy ? (pOptic ??= prog(EYE_VS, EYE_FS)) : pEye;
    gl.useProgram(eye.p); common(eye); gl.uniform1f(eye.u("uCry"), F.cryTime ?? 0); gl.uniform3fv(eye.u("uIris"), hexLin(eyeHex(p))); gl.uniform1f(eye.u("uIrisS"), 1 + 0.2 * sgn(p.iris));
    lidEdges(eye);
    gl.uniform3f(eye.u("uLook"), .37 * (.62 + .76 * p.pupil / 100), p.eyeWhite / 100, p.eyeShine / 100);
    gl.bindVertexArray(eyeVao);
    for (const [e, side, gaze, lid] of [[eyes.L, 1, left, lidL], [eyes.R, -1, right, lidR]] as const) {
      const cy = Math.cos(gaze.yaw), sy = Math.sin(gaze.yaw), cp = Math.cos(gaze.pitch), sp = Math.sin(gaze.pitch);
      gl.uniformMatrix3fv(eye.u("uGaze"), false, [cy, 0, sy, -sy * sp, cp, cy * sp, -sy * cp, -sp, cy * cp]);
      gl.uniform2f(eye.u("uLid"), lid.closed, lid.wide);
      gl.uniform3f(eye.u("uC"), e[0], e[1], e[2] - e[3] * 0.04);
      gl.uniform1f(eye.u("uR"), e[3] * 0.985);
      gl.uniform1f(eye.u("uSide"), side);
      gl.drawElements(gl.TRIANGLES, eyeIdx.length, gl.UNSIGNED_SHORT, 0);
    }
    if (F.alloy) {
      gl.bindTexture(gl.TEXTURE_2D, null); gl.bindVertexArray(null); gl.enable(gl.CULL_FACE);
      return;
    }
    gl.useProgram(pHair.p); common(pHair); gl.uniformMatrix4fv(pHair.u("uMb"), false, Mb);
    gl.uniformMatrix4fv(pHair.u("uHeadToBody"), false, mul(inv4(Mb),Mh));
    gl.uniform1f(pHair.u("uLong"), LONGS.includes(hairStyle) ? 1 : 0);
    gl.uniform1f(pHair.u("uFringe"), hairStyle === "silk" ? 2 : hairStyle === "fringe" || hairStyle === "blunt" || hairStyle === "sleek" ? 1 : 0);
    gl.uniform1f(pHair.u("uGrey"), highlighted ? Math.max(silver, .75) : silver);
    gl.uniform1f(pHair.u("uGloss"), (hairStyle === "silk" ? .9 : 1)*p.hairShine/50);
    // A quiff shows its roots all along the forehead, where black would look painted on.
    if (undercut) { gl.uniform2f(pHair.u("uRoots"), Math.min(.95, p.hairRoots/40)*(1-silver), 11 + .3*p.hairRoots); gl.uniform3f(pHair.u("uRootHair"), .285, .215, .160); }
    else { gl.uniform2f(pHair.u("uRoots"), p.hairRoots/100*(1-silver), 14 + .5*p.hairRoots); gl.uniform3f(pHair.u("uRootHair"), .105, .085, .075); }
    const amount = reduceMotion.matches ? 0 : SWAY_AMT[hairStyle] ?? 1;
    const { bend, trail, swing, shift } = motion(Mh, F.time, F.orbit);
    gl.uniform3fv(pHair.u("uSway"), bend);
    gl.uniform3fv(pHair.u("uTrail"), trail);
    gl.uniform3fv(pHair.u("uSwing"), swing);
    gl.uniform3fv(pHair.u("uShift"), shift);
    gl.uniform1f(pHair.u("uSwayAmt"), amount);
    // Report displacement at a 10 cm radius for motion regression tests.
    (window as any).__hairSway = { x: bend[0]*0.1, y: bend[1]*0.1, z: bend[2]*0.1, amt: amount };
    const hi = HIGHLIGHT[p.highlight]; const hil = hi ? hexLin(hi) : [0, 0, 0]; gl.uniform4f(pHair.u("uHi"), hil[0], hil[1], hil[2], hi ? 1 : 0);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texH); gl.uniform1i(pHair.u("uStr"), 0);
    gl.uniform3fv(pHair.u("uHair"), hc); gl.disable(gl.BLEND);
    // The canvas is premultiplied and transparent: pass 1 writes strand colour by alpha-to-coverage without touching the stored alpha
    // (so soft strand edges never let the page show through as light flecks); pass 2 marks the solid core of each strand opaque.
    // Natural lashes are darker than the hair on the head. Mascara takes them to black.
    const paint = p.mascara / 100;
    gl.useProgram(pLash.p); common(pLash);
    gl.uniform2f(pLash.u("uBlink2"), expr[1], expr[2]);
    // Each lash follows its own lid during a one-sided squint or wink.
    gl.uniform2f(pLash.u("uSq"), lidSquint[0], lidSquint[1]);
    gl.uniform2f(pLash.u("uSurp2"), ex2[1], ex2[2]);
    gl.uniform1f(pLash.u("uHeight"), gl.getParameter(gl.VIEWPORT)[3]);
    gl.uniform3fv(pLash.u("uLash"), rawHair.map((v, i) => (Math.min(v, .2) * .10 + [.0062, .0044, .0037][i]) * (1 - paint) + .0025 * paint));
    if (curlCards) {
      const kit = coilTools(), clipped = hairStyle in CLIPPED, roots = 14 + .5*p.hairRoots;
      // The layers below the clipped tips carry the silver at the temples.
      const tips = clipped ? (p.highlight === SILVER_HIGHLIGHT ? 0 : .55) : 1;
      for (const pr of [kit.core, kit.coil, kit.card]) {
        gl.useProgram(pr.p); common(pr);
        gl.uniform3fv(pr.u("uSway"), bend); gl.uniform3fv(pr.u("uTrail"), trail); gl.uniform3fv(pr.u("uSwing"), swing); gl.uniform3fv(pr.u("uShift"), shift);
        gl.uniform1f(pr.u("uSwayAmt"), amount); gl.uniform3fv(pr.u("uHair"), hc); gl.uniform4f(pr.u("uHi"), hil[0], hil[1], hil[2], hi ? tips : 0);
        gl.uniform2f(pr.u("uRoots"), clipped ? 0 : p.hairRoots/100*(1-silver), roots); gl.uniform1f(pr.u("uShine"), .25 + 1.5*p.hairShine/100);
      }
      gl.useProgram(kit.coil.p); gl.uniform1f(kit.coil.u("uPixel"), pixel);
      gl.useProgram(kit.core.p); gl.bindVertexArray(kit.coreVao); gl.drawElements(gl.TRIANGLES, coreCount, gl.UNSIGNED_INT, 0);
    }
    if (cropCount && cropKit) {
      const pr = cropKit.shell, { length } = CROPS[hairStyle];
      gl.useProgram(pr.p); common(pr);
      gl.uniform3fv(pr.u("uEye"), eyes.L.slice(0,3)); gl.uniform1f(pr.u("uTempleScale"), P.templeScale); gl.uniform4f(pr.u("uCrop"), ...crop);
      gl.uniform3f(pr.u("uShell"), hairStyle in COIL_STYLES || undercut ? length : length*(.5+p.hairVolume/100), CROP_LAYERS, SCALP_PAINT[hairStyle] ?? 2);
      gl.uniform3fv(pr.u("uHair"), clippedHair); gl.uniform4f(pr.u("uHi"), hil[0], hil[1], hil[2], hi && !undercut ? p.highlight === SILVER_HIGHLIGHT ? 1 : 2 : 0); gl.uniform1f(pr.u("uAge"), Math.max(0, P.age ?? 0));
      gl.uniform2f(pr.u("uRoots"), 0, 1); gl.uniform1f(pr.u("uShine"), .25 + 1.5*p.hairShine/100);
    }
    // A flight cap covers the ears.
    if (p.earrings && p.hat !== 3) {
      if (!earKit) {
        const vao = gl.createVertexArray()!, data = gl.createBuffer()!, index = gl.createBuffer()!;
        gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, data); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, index);
        [3, 3, 2].reduce((offset, size, i) => {
          gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, size, gl.FLOAT, false, EARRING_FLOATS*4, offset*4);
          return offset+size;
        }, 0);
        earKit = { shade: prog(EARRING_VS, EARRING_FS), vao, data, index, style: 0, count: 0 };
      }
      gl.bindVertexArray(earKit.vao);
      if (earKit.style !== p.earrings) {
        const mesh = earringMesh(p.earrings)!;
        gl.bindBuffer(gl.ARRAY_BUFFER, earKit.data); gl.bufferData(gl.ARRAY_BUFFER, mesh.data, gl.STATIC_DRAW);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.index, gl.STATIC_DRAW);
        earKit.style = p.earrings; earKit.count = mesh.index.length;
      }
      const pr = earKit.shade;
      gl.useProgram(pr.p); common(pr); gl.uniform3fv(pr.u("uShift"), reduceMotion.matches ? [0, 0, 0] : shift);
      for (const lobe of LOBES) {
        gl.uniform3f(pr.u("uLobe"), fpos[lobe*3], fpos[lobe*3+1], fpos[lobe*3+2]); gl.uniform1f(pr.u("uSide"), Math.sign(fpos[lobe*3]));
        gl.drawElements(gl.TRIANGLES, earKit.count, gl.UNSIGNED_SHORT, 0);
      }
    }
    const cards = (solid: number): void => {
      if (cropCount && cropKit) { gl.useProgram(cropKit.shell.p); gl.uniform1f(cropKit.shell.u("uSolid"), solid); gl.bindVertexArray(cropKit.vao); gl.drawElementsInstanced(gl.TRIANGLES, cropCount, gl.UNSIGNED_SHORT, 0, CROP_LAYERS); }
      if (curlCards) {
        const kit = coilTools(), near = pixel < .00042;
        gl.useProgram(kit.card.p); gl.uniform1f(kit.card.u("uSolid"), solid); gl.uniform1i(kit.card.u("uCurls"), 3);
        gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D_ARRAY, curlTexture); gl.activeTexture(gl.TEXTURE0);
        gl.bindVertexArray(kit.cardVao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 2*(cardSegments+1), curlCards);
        gl.useProgram(kit.coil.p); gl.uniform1f(kit.coil.u("uSolid"), solid); gl.bindVertexArray(kit.vao);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, near ? 2*(COIL_FAR+1) : 0, 2*((near ? COIL_NEAR : COIL_FAR)+1), coilCount);
      }
      if (hairCount) { gl.useProgram(pHair.p); gl.uniform1f(pHair.u("uSolid"), solid); gl.bindVertexArray(hvao); gl.drawElements(gl.TRIANGLES, hairCount, gl.UNSIGNED_INT, 0); }
      gl.useProgram(pLash.p); gl.uniform1f(pLash.u("uSolid"), solid); gl.bindVertexArray(lashVao); gl.drawElements(gl.TRIANGLES, lashCount, gl.UNSIGNED_INT, 0);
    };
    gl.colorMask(true, true, true, false); gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE); cards(0);
    gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE); gl.colorMask(false, false, false, true); gl.depthFunc(gl.EQUAL);
    const bs = [gl.getParameter(gl.BLEND_SRC_RGB), gl.getParameter(gl.BLEND_DST_RGB), gl.getParameter(gl.BLEND_SRC_ALPHA), gl.getParameter(gl.BLEND_DST_ALPHA), gl.getParameter(gl.BLEND_EQUATION_RGB), gl.getParameter(gl.BLEND_EQUATION_ALPHA)];
    gl.enable(gl.BLEND); gl.blendEquationSeparate(gl.FUNC_ADD, gl.FUNC_ADD); gl.blendFuncSeparate(gl.ONE, gl.ZERO, gl.ONE, gl.ONE_MINUS_SRC_ALPHA); cards(1);   // Only write alpha to samples that passed strand coverage in the colour pass.
    gl.blendFuncSeparate(bs[0], bs[1], bs[2], bs[3]); gl.blendEquationSeparate(bs[4], bs[5]);
    gl.colorMask(true, true, true, true); gl.depthFunc(gl.LESS); gl.enable(gl.BLEND);
    gl.bindTexture(gl.TEXTURE_2D, null); gl.bindVertexArray(null); gl.enable(gl.CULL_FACE);
  }
  return { rebuild, draw, rig: { position: fpos, shapes: exprFine }, temple: () => temple, frameDepth: () => frameDepth, hairTris: () => hairCount / 3, eyeL: (): number[] => eyes.L.slice(), tris: () => skinIdx.length / 3 + 6*rootCount + hairCount / 3 + lashCount / 3 + eyeIdx.length / 3 * 2 };
}
