import type { AssistState, FeelingId, RGB } from "./engine";
import { PARTS_GLSL } from "./parts";
import { Spring } from "./spring";
import screenVertex from "./sila-screen.vert.glsl?raw";
import roomFragment from "./sila-room.frag.glsl?raw";
import beamVertex from "./sila-beam.vert.glsl?raw";
import beamFragment from "./sila-beam.frag.glsl?raw";
import ringVertex from "./sila-ring.vert.glsl?raw";
import ringFragment from "./sila-ring.frag.glsl?raw";

// Sila has no face. Voice, mood and state all become light: a field of spikes on a mirror floor, inside a round chamber.
export const SILA_CHAMBERS = ["vault", "minimal", "off"] as const;
export const SILA_PALETTES = ["silaBlue", "ice", "amber", "mood"] as const;
export const SILA_SPIKES = { calm: 145, classic: 210, dense: 300 } as const;
export interface SilaOptions {
  chamber: typeof SILA_CHAMBERS[number];
  palette: typeof SILA_PALETTES[number];
  waves: boolean;
  mirror: boolean;
  spikes: keyof typeof SILA_SPIKES;
}
export const SILA_DEFAULTS: SilaOptions = { chamber: "vault", palette: "silaBlue", waves: true, mirror: true, spikes: "classic" };

const flag = (value: unknown): boolean | undefined =>
  value === true || value === "1" ? true : value === false || value === "0" ? false : undefined;
/** Accept only known values, so a saved look or a link can never set anything else. */
export function readSila(value: { [K in keyof SilaOptions]?: unknown }): Partial<SilaOptions> {
  const out: Partial<SilaOptions> = {};
  const chamber = SILA_CHAMBERS.find(c => c === value.chamber), palette = SILA_PALETTES.find(p => p === value.palette);
  const spikes = (Object.keys(SILA_SPIKES) as SilaOptions["spikes"][]).find(s => s === value.spikes);
  const waves = flag(value.waves), mirror = flag(value.mirror);
  if (chamber) out.chamber = chamber;
  if (palette) out.palette = palette;
  if (spikes) out.spikes = spikes;
  if (waves !== undefined) out.waves = waves;
  if (mirror !== undefined) out.mirror = mirror;
  return out;
}
export function silaParams(params: URLSearchParams, o: SilaOptions): void {
  params.set("chamber", o.chamber); params.set("palette", o.palette);
  params.set("waves", o.waves ? "1" : "0"); params.set("mirror", o.mirror ? "1" : "0");
  params.set("spikes", o.spikes);
}

export interface SilaRoom { floor: number; ceil: number; radius: number; oculus: number; wall: number; centre: number }
export const SILA_FLOOR = -0.95;
/** The chamber on the normal stage, and one for a folded Duo, seen from above: its back wall stands close behind the light
 *  and stays low, so the ribbons fit the upper screen with the ring clear above them. */
export const SILA_ROOM: SilaRoom = { floor: SILA_FLOOR, ceil: 1.7, radius: 3.7, oculus: 1, wall: 1.7, centre: 0 };
export const SILA_DUO_ROOM: SilaRoom = { floor: SILA_FLOOR, ceil: 2.15, radius: 3.7, oculus: .5, wall: .9, centre: 2.05 };
/** World units of the tallest spike, and the radius of the field. */
export const SILA_PEAK = 2, SILA_FIELD = 1.06;

interface Palette { core: RGB; mid: RGB; outer: RGB }
const PALETTES: Record<Exclude<SilaOptions["palette"], "mood">, Palette> = {
  silaBlue: { core: [.80, .97, 1], mid: [.07, .60, 1], outer: [.03, .17, .95] },
  ice: { core: [1, 1, 1], mid: [.60, .86, 1], outer: [.27, .48, .78] },
  amber: { core: [1, .95, .80], mid: [1, .56, .12], outer: [.82, .20, .03] },
};
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const blend = (a: RGB, b: RGB, t: number): RGB => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const clamp = (v: number, low = 0, high = 1): number => Math.max(low, Math.min(high, v));
// Mood colours can be nearly white or very dull. Light has to stay a clear colour to glow.
function moodPalette(tone: RGB): Palette {
  const top = Math.max(...tone, .01), low = Math.min(...tone), range = Math.max(.12, top - low);
  const clear = tone.map(v => clamp((v - low) / range * .92 + .05)) as RGB;
  return { core: blend(clear, [1, 1, 1], .80), mid: clear, outer: blend(clear, [.04, .14, .85], .42) };
}

/** How each mood holds the light. Colour stays the same unless the palette follows the mood. */
interface Form {
  rise: number; spread: number; jag: number; pace: number; wave: number; pulse: number;
  lean: number; ring: number; split: number; heat: number; drip: number;
}
const REST: Form = { rise: 0, spread: 1, jag: .4, pace: 1, wave: 1, pulse: 0, lean: 0, ring: 0, split: 0, heat: 0, drip: 0 };
const form = (o: Partial<Form>): Form => ({ ...REST, ...o });
const FORMS: Record<FeelingId, Form> = {
  calm: form({ rise: .03, spread: 1.15, jag: .1, pace: .6, wave: .8 }),
  warm: form({ rise: .15, spread: 1.3, jag: .12, pace: .7, pulse: .25, wave: 1.1 }),
  listening: form({ rise: .16, ring: 1, jag: .1, pace: .8 }),
  curious: form({ rise: .28, spread: .62, lean: .34, jag: .3, pace: 1.2, wave: 1.3 }),
  thinking: form({ rise: .24, ring: .7, pulse: .45, jag: .25, pace: 1.1, wave: 1.4 }),
  unsure: form({ rise: .13, spread: .9, lean: -.2, jag: .8, pace: .55, wave: .45 }),
  delighted: form({ rise: .44, spread: 1.45, pulse: .5, jag: .28, pace: 1.6, wave: 1.7, heat: .2 }),
  startled: form({ rise: .78, spread: .40, jag: .75, pace: 1.8, wave: .5, heat: .7 }),
  angry: form({ rise: .40, spread: .66, jag: 1, pace: 2.4, wave: .55, heat: .35 }),
  deflated: form({ rise: .05, spread: 1.7, jag: .5, pace: .3, wave: .2, heat: -.4 }),
  stern: form({ rise: .42, spread: .50, jag: 0, pace: .3, wave: .12 }),
  furious: form({ rise: .60, spread: 1, jag: 1, pace: 3.2, pulse: .35, wave: 2, heat: .45 }),
  scream: form({ rise: .95, spread: .95, jag: .65, pace: 3, wave: 2.5, heat: .85 }),
  skeptical: form({ rise: .34, split: .9, lean: .10, jag: .3, pace: .8, wave: .7 }),
  afraid: form({ rise: .20, spread: .44, jag: 1, pace: 3.4, wave: .4, heat: -.1 }),
  bashful: form({ rise: .16, spread: .55, lean: -.40, jag: .1, pace: .7, wave: .8 }),
  flirty: form({ rise: .30, split: .6, lean: .22, pulse: .5, jag: .2, pace: 1.4, wave: 1.5 }),
  smitten: form({ rise: .36, ring: .45, spread: 1.1, pulse: 1, jag: .1, pace: 1, wave: 1.2, heat: .25 }),
  softSmile: form({ rise: .24, spread: 1.2, jag: .1, pace: .7, wave: 1, heat: .1 }),
  smirk: form({ rise: .28, split: .75, lean: .28, jag: .2, pace: .9, wave: .9 }),
  amazed: form({ rise: .72, ring: .3, spread: .85, jag: .25, pace: 1.5, wave: 1.1, heat: .5 }),
  indignant: form({ rise: .5, spread: .55, lean: -.2, jag: .8, pace: 1.9, wave: .6, heat: .25 }),
  confused: form({ rise: .32, split: .68, lean: -.35, jag: .6, pace: 1.1, wave: .45 }),
  sleepy: form({ rise: .07, spread: 1.52, pulse: .32, jag: .05, pace: .22, wave: .25 }),
  excited: form({ rise: .72, spread: 1.22, jag: .35, pace: 2.7, pulse: .8, wave: 1.65, heat: .5 }),
  bored: form({ rise: .11, spread: 1.35, lean: .28, jag: .12, pace: .35, wave: .32 }),
  laughing: form({ rise: .55, split: .43, spread: 1.3, pulse: 1, jag: .4, pace: 3, wave: 2 }),
  realHappy: form({ rise: .53, spread: 1.58, pulse: .66, jag: .12, pace: 1.25, wave: 1.18, heat: .34 }),
  happyPlus: form({ rise: .86, spread: 1.44, ring: .56, pulse: .94, jag: .22, pace: 2.25, wave: 2.18, heat: .65 }),
  proud: form({ rise: .64, spread: .58, jag: .08, pace: .85, wave: .25, heat: .35 }),
  relieved: form({ rise: .22, ring: .55, spread: 1.31, pulse: .4, pace: .56, wave: .58 }),
  worried: form({ rise: .27, split: .37, spread: .62, jag: .72, pace: 2.1, wave: .4 }),
  disgusted: form({ rise: .4, spread: .88, lean: -.42, jag: .95, pace: 1.43, heat: -.3 }),
  unimpressed: form({ rise: .18, split: .2, spread: .96, jag: .06, pace: .26, wave: .09 }),
  cry: form({ rise: .12, spread: 1.35, jag: .5, pace: .45, wave: .5, drip: 1, heat: -.2 }),
};
const FORM_KEYS = Object.keys(REST) as (keyof Form)[];

const STATE_KEYS = ["loading", "searching", "thinking", "enter", "listening", "speaking", "typing", "reading", "done", "error", "offline", "waiting"] as const;
const SECONDS = { ease: 6, colour: 9 };
export const BEAM_FLOATS = 8;
const MOST = SILA_SPIKES.dense;

// A fixed pattern per spike, so the field keeps its silhouette between frames, reloads and devices.
const hash = (n: number): number => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const noise = (seed: number, t: number): number => {
  const i = Math.floor(t), f = t - i, s = f * f * (3 - 2 * f);
  return mix(hash(seed * 17.3 + i), hash(seed * 17.3 + i + 1), s);
};
const bell = (v: number, width: number): number => Math.exp(-(v * v) / (width * width));

export interface SilaInput {
  mood: Partial<Record<FeelingId, number>>; tone: RGB;
  /** 0..1 loudness of the voice Sila speaks with, and its low to high bands when the audio was measured. */
  voice: number; bands?: ArrayLike<number>;
  /** 0..1 loudness of the person talking to Sila. */
  mic: number;
  state: AssistState | null; age: number; asleep: boolean; still: boolean; reduced: boolean;
  yaw: number; pitch: number; roll: number; shift: number; lift: number; smile: number; burst: number; blink: [number, number];
  tracked: boolean;
  /** Beats since a Party loop started, or null. */
  beat: number | null; dance: string;
}

export class SilaMotion {
  options: SilaOptions = { ...SILA_DEFAULTS };
  /** x, z, start height, length, half width, heat, edge, crimson for each spike. */
  readonly beams = new Float32Array(MOST * BEAM_FLOATS);
  private w = Object.fromEntries(STATE_KEYS.map(k => [k, 0])) as Record<AssistState, number>;
  private form: Form = { ...FORMS.calm };
  private palette: Palette | null = null;
  private voice = [0, 0, 0, 0];
  private loud = 0; private mic = 0; private asleep = 0; private flash = 0; private burst = 0; private smile = 0;
  private enter = new Spring(1);
  private room = { vault: 1, minimal: 0, waves: 1, mirror: 1 };
  private phase = { field: 0, wave: 0, ripple: 0, orbit: 0, spin: 0, drift: 0, breath: 0 };
  private turn = 0; private tip = 0; private lean = 0;
  private tall = 0;

  get count(): number { return SILA_SPIKES[this.options.spikes]; }
  pulse(): void { this.flash = 1; }
  /** The pool ignites from the centre when Sila appears. */
  entrance(reduced: boolean): void {
    this.settle();
    if (reduced) return;
    this.enter.value = 0; this.enter.velocity = 0; this.flash = 1;
  }
  settle(): void {
    const o = this.options;
    this.enter = new Spring(1); this.flash = 0; this.palette = null; this.form = { ...FORMS.calm };
    this.voice = [0, 0, 0, 0]; this.loud = this.mic = this.asleep = this.burst = this.smile = this.turn = this.tip = this.lean = 0;
    for (const k of STATE_KEYS) this.w[k] = 0;
    this.phase = { field: 0, wave: 0, ripple: 0, orbit: 0, spin: 0, drift: 0, breath: 0 };
    this.room = { vault: Number(o.chamber === "vault"), minimal: Number(o.chamber === "minimal"), waves: Number(o.waves), mirror: Number(o.mirror) };
  }

  step(dt: number, m: SilaInput): void {
    if (dt <= 0) return;
    const o = this.options, w = this.w, ease = (rate: number): number => 1 - Math.exp(-dt * rate);
    const slow = ease(SECONDS.ease), quiet = m.still ? 0 : m.reduced ? .3 : 1;
    for (const k of STATE_KEYS) w[k] += ((m.state === k ? 1 : 0) - w[k]) * ease(k === "error" ? 11 : SECONDS.ease);
    this.enter.step(1, dt, 5.5, .8);

    const want = { ...REST };
    for (const k of FORM_KEYS) want[k] = 0;
    let total = 0;
    for (const [id, v] of Object.entries(m.mood) as [FeelingId, number][]) { total += v; for (const k of FORM_KEYS) want[k] += FORMS[id][k] * v; }
    for (const k of FORM_KEYS) this.form[k] += (want[k] + REST[k] * Math.max(0, 1 - total) - this.form[k]) * slow;
    const colours = o.palette === "mood" ? moodPalette(m.tone) : PALETTES[o.palette], from = this.palette ?? colours, tint = ease(SECONDS.colour);
    this.palette = { core: blend(from.core, colours.core, tint), mid: blend(from.mid, colours.mid, tint), outer: blend(from.outer, colours.outer, tint) };

    // Speech rises in about 20 ms and is gone in about 90, so every pause between words reaches the floor.
    const rise = ease(115), fall = ease(25.6);
    const follow = (now: number, next: number): number => now + (next - now) * (next > now ? rise : fall);
    for (let i = 0; i < 4; i++) {
      // Without a measured spectrum, let the bands wander a little around the loudness.
      const band = m.bands ? m.voice * .45 + .55 * m.bands[i] : m.voice * (.78 + .22 * Math.sin(this.phase.field * (2.1 + .8 * i) + i * 2));
      this.voice[i] = follow(this.voice[i], m.voice > .02 ? clamp(band) : 0);
    }
    this.loud = follow(this.loud, m.voice);
    this.mic += (m.mic - this.mic) * ease(m.mic > this.mic ? 40 : 9);
    this.asleep += (Number(m.asleep) - this.asleep) * ease(3);
    this.smile += (m.smile - this.smile) * ease(10);
    this.burst += (m.burst - this.burst) * ease(14);
    this.flash *= Math.exp(-dt * 3.2);
    const r = this.room;
    r.vault += (Number(o.chamber === "vault") - r.vault) * tint; r.minimal += (Number(o.chamber === "minimal") - r.minimal) * tint;
    r.waves += (Number(o.waves) - r.waves) * tint; r.mirror += (Number(o.mirror) - r.mirror) * tint;

    const direct = m.tracked ? 1 : .4, steady = ease(m.tracked ? 20 : 8);
    this.turn += (m.yaw * direct - this.turn) * steady;
    this.tip += (m.pitch * direct - this.tip) * steady;
    this.lean += (this.form.lean + m.roll * 1.5 + m.shift * 2.4 - this.lean) * steady;

    const p = this.phase, f = this.form;
    const calm = 1 - .75 * Math.max(w.offline, this.asleep);
    p.field += dt * quiet * f.pace * calm;
    p.breath += dt * quiet;
    p.wave += dt * quiet * calm * (.42 + .25 * (f.pace - 1) + 1.5 * w.thinking + 2.2 * w.searching + .9 * w.loading + .55 * this.loud + .5 * w.typing - .25 * w.waiting) * (1 - .95 * w.error)
      + (m.beat === null ? 0 : dt * quiet * 1.4);
    p.drift += dt * quiet * -this.turn * 1.3;
    p.ripple += dt * (m.reduced ? .12 : .20 + .38 * w.listening + .5 * this.mic + .25 * this.loud) * (m.still && !m.state ? 0 : 1);
    p.orbit += dt * (m.reduced ? .07 : .20 + .14 * w.searching);
    p.spin += dt * (m.reduced ? .5 : 1.4 + 2.1 * w.searching + 1.4 * w.loading);
    this.field(m, quiet);
  }

  private field(m: SilaInput, quiet: number): void {
    const { beams, form: f, w, voice, phase: p } = this, n = this.count, t = p.field, sleep = this.asleep;
    const beat = m.beat === null ? 0 : m.beat, kick = m.beat === null ? 0 : (1 - beat % 1) ** 2 * (m.reduced ? .25 : 1);
    const side = Math.floor(beat) % 2 ? 1 : -1;
    const heart = f.pulse * (.5 + .5 * Math.sin(t * 4.4)), enter = this.enter.value, low = 1 - .82 * Math.max(w.offline, sleep);
    // The states that have a rhythm of their own, timed from the moment each one starts.
    const sweep = (m.age / (m.reduced ? 4.4 : 2.2)) % 1, crest = mix(-.92, .92, Math.min(1, sweep / .86) ** 1.1);
    const chime = m.age % 3.4, swell = w.done * Math.sin(Math.PI * clamp(chime / 1.5)) ** 2;
    const light = w.enter * bell((m.age % 2.8) - .5, .45), front = (m.age % 2.8) * 1.15;
    const strokes = Math.floor(m.age * (m.reduced ? 4 : 9)), tense = .82 + .18 * Math.sin(m.age * 9) * (m.reduced ? .2 : 1);
    const hum = .6 + .4 * Math.sin(m.age * 1.5);
    this.tall = 0;
    for (let i = 0; i < n; i++) {
      // Golden-angle rings fill the disc evenly. The power gathers more spikes near the middle.
      const c1 = hash(i + 1), c2 = hash(i + 401), c3 = hash(i + 907);
      const u = ((i + .5) / n) ** .66, a = i * 2.399963 + (c1 - .5) * .5, radius = u * SILA_FIELD * (1 + (c2 - .5) * .09);
      const x = Math.sin(a) * radius, z = Math.cos(a) * radius;
      const wide = .46 * f.spread, centre = bell(u, wide);
      const hollow = bell(u - .62, .17), twin = Math.max(bell(Math.hypot(x - .48, z) , .30), .58 * bell(Math.hypot(x + .48, z), .24));
      const shape = mix(mix(centre, hollow, f.ring), twin, f.split);
      const rough = mix(.80 + .20 * c3, .10 + .90 * c3 ** 1.5, f.jag), stir = mix(.72, 1.18, noise(i + 1, t * 2.6 + c1 * 9));
      let h = .012 + .022 * noise(i + 31, t * .8) + .040 * bell(u, .42) * (.7 + .3 * Math.sin(p.breath * 1.5 - u * 5));
      h += f.rise * shape * rough * stir * (1 + .55 * heart);
      // Voice: lows lift the centre, highs run out to the edge. Tall and short neighbours make the ridge jagged.
      const at = clamp(u * 3.4, 0, 2.999), band = Math.floor(at), level = mix(voice[band], voice[band + 1], at - band);
      const peak = mix(bell(u, .54 * mix(1, f.spread, .35)), shape, .25), tooth = (.30 + .70 * c3 ** 1.15) * mix(.66, 1.22, noise(i + 77, t * 5.5 + m.age * 4));
      h += level * (peak * 1.06 + .07 * (1 - u)) * tooth;
      let width = .013 + .012 * c2, heat = clamp(1.15 - u * 1.65 + f.heat * .5), crimson = 0, start = 0;
      if (w.reading > .004) h += w.reading * .34 * bell(x / SILA_FIELD - crest, .17) * (.55 + .45 * c3);
      if (w.typing > .004) h += w.typing * .40 * (hash(Math.floor(u * 5) * 7.1 + Math.floor((a % 6.283) * 1.6) * 3.7 + strokes * 1.9) > .72 ? 1 : 0) * (1 - (m.age * (m.reduced ? 4 : 9)) % 1 * .7) * (1 - .5 * u) * (.4 + .6 * c3);
      if (w.waiting > .004) h += w.waiting * .24 * bell(u, .42) * hum * (.6 + .4 * c3);
      if (w.loading > .004) {
        const tail = (((p.spin * 1.5 - a) % 6.2832) + 6.2832) % 6.2832;
        h += w.loading * .42 * bell(u - .66, .15) * Math.exp(-tail * .95) * (.5 + .5 * c3);
      }
      if (w.thinking > .004) h += w.thinking * .14 * bell(u, .34) * (.7 + .3 * Math.sin(m.age * 2.6 - u * 8));
      if (w.searching > .004 && hash(i * 3.1 + Math.floor(m.age * 2.4 + c2)) > .92) {
        h += w.searching * (.45 + .5 * c3); width = mix(width, .0065, w.searching);
      }
      h += swell * .62 * bell(u, .55) * (.65 + .35 * c3) + light * .55 * bell(radius - front, .22) + this.flash * .20 * bell(u, .6) * (.4 + .6 * c3);
      h += kick * (m.dance === "sway" ? .55 * bell(Math.hypot(x - side * .45, z), .36) : m.dance === "bounce" ? .38 * (1 - .6 * u) : .72 * bell(u, .36)) * (.4 + .6 * c3);
      h += this.smile * .22 * bell(u - .5, .28) * (.5 + .5 * c3) + Math.max(0, this.burst) * 1.6 * bell(u, .4) * (.3 + .7 * c3) + m.lift * 1.4 * centre;
      if (w.error > .004) {
        // A tight cold core with thin red needles around it.
        const needle = u > .30 ? (c3 > .62 ? .30 + .42 * c2 : .035) * tense : 0, core = u < .30 ? (.27 + .15 * c3) * (2 - tense) : 0;
        h = mix(h, core + needle, w.error); crimson = w.error * (u > .30 ? 1 : 0);
        width = mix(width, u > .30 ? .0075 : .013, w.error); heat = mix(heat, u > .30 ? .12 : 1.2, w.error);
      }
      const shut = x < 0 ? m.blink[0] : m.blink[1];
      h *= low * (1 - .78 * shut);
      if (f.drip > .01 && c1 < .30) {
        // Cry: some of the spikes let go and fall back to the pool as drops.
        const fall = (p.breath * .22 * (.8 + .5 * c2) + c3 + (quiet ? 0 : .3)) % 1, drop = f.drip * (1 - w.error) * low;
        start = drop * (1 - fall * fall) * (.45 + .75 * c2) * .9; h = mix(h, .075 + .05 * c2, drop); heat = mix(heat, .75, drop); width = mix(width, .016, drop);
      }
      h = clamp(h * enter, .004, 1.06);
      this.tall = Math.max(this.tall, h);
      beams.set([x, z, start, h * SILA_PEAK, width, heat * (.55 + .45 * Math.min(1, h * 2.2)), u, crimson], i * BEAM_FLOATS);
    }
  }

  frame() {
    const { w, loud, phase, room } = this, o = this.options, sleep = this.asleep, off = Math.max(w.offline, sleep);
    const colours = this.palette ?? (o.palette === "mood" ? moodPalette([.5, .6, .9]) : PALETTES[o.palette]);
    const on = Math.max(0, this.enter.value);
    return {
      count: this.count, beams: this.beams, ...colours, room: { ...room },
      wash: (.16 + .95 * loud + .5 * this.flash + .42 * w.done + .30 * w.thinking + .22 * w.searching + .25 * this.form.rise) * (1 - .85 * off) * on,
      pool: (.74 + .60 * loud + .28 * w.listening * (.35 + this.mic) + .35 * this.flash + .2 * w.thinking) * (1 - .62 * off) * on,
      ripple: [(.30 + .50 * w.listening + .9 * this.mic + .25 * loud + .8 * w.enter) * (1 - .7 * off), phase.ripple],
      wave: [this.form.wave * (1 + .7 * loud + .35 * w.thinking + .5 * w.searching) * (1 - w.error) * (1 - .6 * off), phase.wave, (.85 + .5 * loud + .35 * w.done) * (1 - .85 * w.offline) * (1 - sleep) * on, phase.drift],
      scan: [w.reading, w.searching, w.error, phase.spin],
      orbit: [Math.min(1, w.thinking + w.searching + .55 * w.waiting + .5 * w.loading), phase.orbit, phase.spin, w.searching],
      rings: w.waiting > Math.max(w.thinking, w.searching, w.loading) ? 1 : w.loading > Math.max(w.thinking, w.searching) ? 2 : 5,
      dim: 1 - .65 * w.offline - .74 * sleep * (1 - w.offline), oculus: (1 - .72 * w.offline) * (1 - .82 * sleep) * (.25 + .75 * on),
      lean: this.lean, turn: this.turn, tip: this.tip, flash: this.flash,
    };
  }
  /** Test hook. */
  state() {
    return { ...this.options, count: this.count, tall: this.tall, loud: this.loud, mic: this.mic, enter: this.enter.value, turn: this.turn, lean: this.lean, flash: this.flash, orbit: this.frame().orbit[0], waves: this.options.waves, room: { ...this.room } };
  }
}

interface Program {
  use(): void;
  f(name: string, value: number): void;
  m4(name: string, value: Float32Array): void;
  v3(name: string, value: ArrayLike<number>): void;
  v2(name: string, x: number, y: number): void;
  v4(name: string, x: number, y: number, z: number, w: number): void;
}
interface Frame {
  vp: Float32Array; eye: number[]; look: ReturnType<SilaMotion["frame"]>; room: SilaRoom;
  /** A backdrop is showing through, so leave out the walls. */
  open: boolean;
  parts: number; mask: boolean;
}

// The walls are drawn by following a ray through each pixel, which works for any lens, including the Duo's two off-axis ones.
function inverse(m: Float32Array): Float32Array {
  const a = Array.from(m), o = new Array<number>(16).fill(0);
  for (let i = 0; i < 4; i++) o[i * 5] = 1;
  for (let c = 0; c < 4; c++) {
    let best = c;
    for (let r = c + 1; r < 4; r++) if (Math.abs(a[c * 4 + r]) > Math.abs(a[c * 4 + best])) best = r;
    for (let k = 0; k < 4; k++) { [a[k * 4 + c], a[k * 4 + best]] = [a[k * 4 + best], a[k * 4 + c]]; [o[k * 4 + c], o[k * 4 + best]] = [o[k * 4 + best], o[k * 4 + c]]; }
    const d = a[c * 4 + c] || 1e-9;
    for (let k = 0; k < 4; k++) { a[k * 4 + c] /= d; o[k * 4 + c] /= d; }
    for (let r = 0; r < 4; r++) {
      if (r === c) continue;
      const q = a[c * 4 + r];
      for (let k = 0; k < 4; k++) { a[k * 4 + r] -= q * a[k * 4 + c]; o[k * 4 + r] -= q * o[k * 4 + c]; }
    }
  }
  return new Float32Array(o);
}

export function createSila(gl: WebGL2RenderingContext, compile: (vs: string, fs: string) => Program) {
  const insert = (source: string): string => source.replace("#include <parts>", PARTS_GLSL);
  const room = compile(screenVertex, insert(roomFragment)), beam = compile(beamVertex, insert(beamFragment)), ring = compile(ringVertex, insert(ringFragment));
  const empty = gl.createVertexArray(), vao = gl.createVertexArray(), buffer = gl.createBuffer();
  gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, MOST * BEAM_FLOATS * 4, gl.DYNAMIC_DRAW);
  for (let i = 0; i < 2; i++) {
    gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, BEAM_FLOATS * 4, i * 16); gl.vertexAttribDivisor(i, 1);
  }
  gl.bindVertexArray(null);
  return (f: Frame): void => {
    const { look: s, room: r } = f, colours = (p: Program): void => { p.v3("uCore", s.core); p.v3("uMid", s.mid); p.v3("uOuter", s.outer); p.f("uParts", f.parts); };
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
    gl.bindVertexArray(empty);
    if (!f.mask) {
      room.use(); colours(room);
      room.m4("uInv", inverse(f.vp)); room.v3("uEye", f.eye);
      room.v4("uRoom", r.floor, r.ceil, r.radius, r.oculus); room.v2("uWall", r.wall, r.centre);
      room.v4("uShow", f.open ? 0 : s.room.vault, f.open ? 0 : s.room.minimal, s.room.mirror, f.open ? 0 : s.room.waves);
      room.v4("uLight", s.wash, s.pool, s.oculus, s.dim);
      room.v4("uRipple", s.ripple[0], s.ripple[1], s.turn, f.open ? 1 : 0);
      room.v4("uWave", s.wave[0], s.wave[1], s.wave[2], s.wave[3] - s.tip * .5);
      room.v4("uScan", s.scan[0], s.scan[1], s.scan[2], s.scan[3]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    // Spikes: the reflection first, then the light itself.
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer); gl.bufferSubData(gl.ARRAY_BUFFER, 0, s.beams, 0, s.count * BEAM_FLOATS);
    beam.use(); colours(beam);
    beam.m4("uVP", f.vp); beam.v3("uEye", f.eye);
    beam.v4("uPose", r.floor, s.lean, s.turn, SILA_PEAK); beam.f("uMask", f.mask ? 1 : 0); beam.f("uCold", s.scan[2]);
    gl.bindVertexArray(vao);
    for (const mirrored of s.room.mirror > .004 && !f.mask ? [1, 0] : [0]) {
      // Fewer spikes have to be brighter for the pool to look equally full.
      beam.v4("uDraw", mirrored, s.dim * (mirrored ? s.room.mirror : 1) * Math.sqrt(210 / s.count), f.open ? 1 : 0, s.flash);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, s.count);
    }
    if (s.orbit[0] > .004 && !f.mask) {
      ring.use(); colours(ring);
      ring.m4("uVP", f.vp); ring.v4("uOrbit", s.orbit[0], s.orbit[1], s.orbit[2], s.orbit[3]);
      ring.v4("uPose", r.floor, s.rings, s.room.mirror, s.dim); ring.f("uOpen", f.open ? 1 : 0);
      gl.bindVertexArray(empty); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, s.rings * (s.room.mirror > .004 ? 2 : 1));
    }
    gl.bindVertexArray(null); gl.enable(gl.DEPTH_TEST);
  };
}
