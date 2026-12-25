import { serviceError } from "./serviceStatus";
import { defaultVoice, type AvatarVoice } from "../shared/voices";
import { estimateCues, timedCues, lipsAt, lipTrack, type Cue, type VoiceSampler } from "./speech-shapes";
import { planTalk, talkAt } from "./talk-face";
// 1.19.1 Avatar's ElevenLabs voice, rebuilt for phones. The page posts the reply text to this site's own /api/tts (the key lives in
// a Convex env var, never in the browser). Playback uses one reusable <audio> element that is unlocked inside a tap, so iOS Safari
// does not leave it suspended or "interrupted" after the microphone was used (the 1.19.0 AudioContext could stay that way).
// The mouth follows a loudness envelope measured from the decoded audio and read at the element's own currentTime, so it can not
// run ahead of or behind the sound, and it is scaled to each clip so quiet phone playback still opens the mouth fully.
// Any failure (limit, network, autoplay) returns null so the caller falls back to the browser's own speech.
export type VoiceMode = "eleven" | "device";
const KEY = "broski-voice";
type OAC = typeof OfflineAudioContext;
const OffAC: OAC | undefined = typeof window !== "undefined" ? (window.OfflineAudioContext ?? (window as unknown as { webkitOfflineAudioContext?: OAC }).webkitOfflineAudioContext) : undefined;
// 0.1 s of silence, 8 kHz mono WAV, played inside the tap to unlock the element on iOS.
const SILENT = "data:audio/wav;base64,UklGRmQGAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YUAG" + "A".repeat(2136);

type AudioSessionType = "auto" | "playback" | "transient" | "transient-solo" | "ambient" | "play-and-record";
/** iOS Safari 17+: the Audio Session API. While the mic is open iOS uses a play-and-record session (quiet, earpiece-like). Asking for
 *  "playback" while Avatar talks sends the voice to the loudspeaker at full volume; "auto" before listening lets the mic open again. */
export function setAudioSession(t: AudioSessionType): void {
  try { const s = (navigator as unknown as { audioSession?: { type: AudioSessionType } }).audioSession; if (s && s.type !== t) s.type = t; } catch { /* unsupported */ }
}

export interface VoiceState { mode: VoiceMode; last: "eleven" | "device" | null; cooldownMs: number; why: string; ctx: string; level: number; calls: number; playing: boolean; timings: Record<string, number> }

const BANDS = [[150, 400], [400, 1200], [1200, 2400], [2400, 4000]];
/** Four band-pass filters over the decoded clip. Measuring ahead of time keeps iOS from routing the reply through an AudioContext. */
export function voiceBands(samples: Float32Array, rate: number, hop: number, steps: number): Float32Array {
  const out = new Float32Array(steps * 4);
  BANDS.forEach(([low, high], band) => {
    const centre = Math.sqrt(low * high), w = 2 * Math.PI * centre / rate, alpha = Math.sin(w) * (high - low) / (2 * centre), a0 = 1 + alpha;
    const b = alpha / a0, a1 = -2 * Math.cos(w) / a0, a2 = (1 - alpha) / a0;
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    const level = new Float32Array(steps);
    for (let i = 0; i < steps; i++) {
      let sum = 0;
      for (let j = i * hop, end = Math.min(samples.length, j + hop); j < end; j++) {
        const x = samples[j], y = b * x - b * x2 - a1 * y1 - a2 * y2;
        x2 = x1; x1 = x; y2 = y1; y1 = y; sum += y * y;
      }
      level[i] = Math.sqrt(sum / hop);
    }
    // Scale each band to its own loud parts, so quiet high sounds like S and T still show.
    const loud = Math.max(.002, [...level].sort((p, q) => p - q)[Math.floor(steps * .92)]);
    for (let i = 0; i < steps; i++) out[i * 4 + band] = Math.min(1, level[i] / loud) ** .8;
  });
  return out;
}

export class Voice {
  private speech = new WeakMap<ArrayBuffer, { text: string; cues: Cue[] }>();
  mode: VoiceMode = "eleven";
  /** The voice for the avatar on screen. Read at each request, so a change applies to the next reply. */
  pick: () => AvatarVoice = () => defaultVoice;
  last: "eleven" | "device" | null = null;
  calls = 0;
  level = 0;
  playing = false;
  private ctl: { pause: () => void; resume: () => void } | null = null;
  /** Last reply timings in ms (fetch, decode, start), for tests. */
  timings: Record<string, number> = {};
  conversation = false;
  private el: HTMLAudioElement | null = null;
  private unlocked = false;
  /** 1.25.1: the silent unlock clip is still starting (unlocking) or a reply is being prepared or played (busy). */
  private unlocking: Promise<void> | null = null; private unlockTok = 0; private busy = false;
  private url = "";
  private playbackId = 0;
  private done: ((r: "done" | "stopped") => void) | null = null;
  private cooldownUntil = 0; private why = "";
  private changeCbs: (() => void)[] = [];
  /** True when the admin allows the browser voice. Off until /api/voice says otherwise, so Avatar is ElevenLabs only by default. */
  fallback = false;
  constructor() {
    fetch("/api/voice").then(r => r.ok ? r.json() : null).then((j: { device?: unknown } | null) => {
      if (j?.device !== true) return;
      this.fallback = true;
      try { if (localStorage.getItem(KEY) === "device") this.mode = "device"; } catch { /* storage blocked */ }
      this.changed();
    }).catch(() => { /* stay on ElevenLabs only */ });
  }
  onChange(cb: () => void): void { this.changeCbs.push(cb); }
  private changed(): void { for (const cb of this.changeCbs) cb(); }
  setMode(m: VoiceMode): void { this.mode = m; if (m === "eleven") { this.cooldownUntil = 0; this.why = ""; } try { localStorage.setItem(KEY, m); } catch { /* storage blocked */ } if (m === "device") this.stop(); this.changed(); }

  /** Unlock the audio element. Call it inside a tap or click so the browser allows sound later without a tap. */
  unlock(): void {
    if (typeof Audio === "undefined") return;
    try {
      if (!this.el) { this.el = new Audio(); this.el.preload = "auto"; this.el.setAttribute("playsinline", ""); (this.el as unknown as { playsInline: boolean }).playsInline = true; }
      if (this.playing || this.busy) return;   // never swap the source under a reply that is decoding or playing
      const el = this.el; el.muted = true; el.src = SILENT;
      const tok = ++this.unlockTok;
      const p = el.play();
      // 1.25.1: the silent clip's play() settles a little later (on iPhone, hundreds of ms). The old code then paused the element
      // unconditionally, which paused the REAL reply whenever the reply's audio arrived first (later chats, when the server is warm).
      // Now the unlock only touches the element if nothing else has taken it over (token unchanged, no reply busy).
      const settle = (good: boolean): void => {
        if (good) this.unlocked = true;
        if (tok === this.unlockTok && !this.busy && !this.playing) { try { el.pause(); } catch { /* ok */ } el.muted = false; }
        else if (tok === this.unlockTok) el.muted = false;
        if (this.unlocking === done) this.unlocking = null;
      };
      const done: Promise<void> = p ? p.then(() => settle(true), () => settle(false)) : Promise.resolve().then(() => settle(true));
      this.unlocking = done;
    } catch { /* no media element */ }
  }
  /** True when the next reply should try ElevenLabs. */
  wants(): boolean { return this.mode === "eleven" && typeof Audio !== "undefined" && Date.now() >= this.cooldownUntil; }
  get cooling(): boolean { return this.mode === "eleven" && Date.now() < this.cooldownUntil; }
  get reason(): string { return this.why && this.why + (this.fallback ? " Avatar uses the device voice for now." : " Replies show as captions for now."); }
  private cool(ms: number, why: string): void { this.cooldownUntil = Date.now() + ms; this.why = why; this.changed(); window.setTimeout(() => this.changed(), ms + 60); }

  clipCues(data: ArrayBuffer, text: string, duration: number): Cue[] {
    const cues = this.speech.get(data)?.cues;
    return cues?.length ? cues : estimateCues(text, duration);
  }
  /** Ask /api/tts for the audio. Returns null (and starts a short cooldown) when it fails or a limit is hit. */
  async fetchAudio(text: string, signal?: AbortSignal): Promise<ArrayBuffer | null> {
    if (signal?.aborted || !this.wants()) return null;
    const t0 = performance.now(); this.timings = {};
    const ctl = new AbortController(); const timer = window.setTimeout(() => ctl.abort(), 12000);   // 1.25.11: the server tries v4 Turbo (6 s) then Flash (4 s)
    const cancel = () => ctl.abort();
    signal?.addEventListener("abort", cancel, { once: true });
    this.calls++;
    try {
      const res = await fetch("/api/tts", { method: "POST", headers: { "content-type": "application/json", accept: "application/json" }, body: JSON.stringify({ text, voice: this.pick().id }), signal: ctl.signal });
      if (res.ok) {
        let audio: ArrayBuffer;
        let cues: Cue[] = [];
        if (res.headers.get("content-type")?.includes("application/json")) {
          const body = await res.json() as { audio_base64?: unknown; normalized_alignment?: unknown; alignment?: unknown };
          if (typeof body.audio_base64 !== "string") throw new Error("Missing voice audio");
          audio = Uint8Array.from(atob(body.audio_base64), c => c.charCodeAt(0)).buffer;
          cues = timedCues(body.normalized_alignment);
          if (!cues.length) cues = timedCues(body.alignment);
        } else audio = await res.arrayBuffer();
        this.speech.set(audio, { text, cues });
        this.timings.fetch = Math.round(performance.now() - t0);
        if (this.why) { this.why = ""; this.changed(); }
        return audio;
      }
      const { error, retry, message } = await serviceError(res);
      if (signal?.aborted) return null;
      if (res.status === 429) {
        const brief = error === "rate" || error === "quota";
        this.cool(brief ? Math.min(60, Math.max(5, retry)) * 1000 : 30 * 60 * 1000,
          message || (brief ? "Voice is busy. Try again shortly." : "Voice has reached its limit for today."));
      } else if ([403, 415, 503].includes(res.status)) this.cool(5 * 60 * 1000, message || "Voice isn't available right now.");
      // 1.25.11: a one-off upstream error (502) or a timeout only affects this reply; the next reply tries ElevenLabs again.
      return null;
    } catch {
      return null;
    } finally { signal?.removeEventListener("abort", cancel); clearTimeout(timer); }
  }

  /** Loudness per 20 ms step, scaled so this clip's loud parts reach 1. Null when the browser can't decode it here. */
  async envelope(data: ArrayBuffer): Promise<{ step: number; v: Float32Array; bands: Float32Array } | null> {
    return Voice.envelope(data);
  }
  // A prerecorded performance needs the decoder without starting a voice session.
  static async envelope(data: ArrayBuffer) {
    if (!OffAC) return null;
    try {
      const oc = new OffAC(1, 1, 44100);
      const buf = await oc.decodeAudioData(data.slice(0));
      const ch = buf.getChannelData(0), sr = buf.sampleRate, hop = Math.round(sr * 0.02), win = Math.round(sr * 0.03);
      const n = Math.max(1, Math.floor(ch.length / hop)); const rms = new Float32Array(n);
      for (let i = 0; i < n; i++) { let s = 0; const a = i * hop, e = Math.min(ch.length, a + win); for (let j = a; j < e; j++) s += ch[j] * ch[j]; rms[i] = Math.sqrt(s / Math.max(1, e - a)); }
      const sorted = Array.from(rms).sort((x, y) => x - y); const p90 = Math.max(0.02, sorted[Math.floor(sorted.length * 0.9)]);
      const v = new Float32Array(n);
      for (let i = 0; i < n; i++) v[i] = Math.pow(Math.max(0, Math.min(1, (rms[i] / p90 - 0.14) / 0.86)), 0.75);
      return { step: 0.02, v, bands: voiceBands(ch, sr, hop, n) };
    } catch { return null; }
  }

  /** Play the audio. onStart fires when sound actually starts (use it to switch to "speaking"); setLevel(0..1) runs every frame.
   *  setLevel receives a sampler the renderer calls each frame (null at the end).
   *  Resolves "done", "stopped", or null when it could not play (the caller then uses the device voice). */
  async play(data: ArrayBuffer, setLevel: (src: (() => number) | null) => void, onStart?: () => void): Promise<"done" | "stopped" | null> {
    if (!this.el) this.unlock();
    const el = this.el; if (!el) return null;
    // Stop can arrive while decoding or waiting for the iOS unlock clip.
    const id = ++this.playbackId;
    this.busy = true; this.unlockTok++;      // 1.25.1: from here the silent unlock may not touch the element any more
    const t0 = performance.now();
    const env = await this.envelope(data);
    if (id !== this.playbackId) return "stopped";
    this.timings.decode = Math.round(performance.now() - t0);
    if (this.unlocking) await Promise.race([this.unlocking, new Promise((r) => window.setTimeout(r, 600))]);   // let the unlock clip settle first
    if (id !== this.playbackId) return "stopped";
    this.stop();
    this.busy = true;
    if (this.url) URL.revokeObjectURL(this.url);
    const head = new Uint8Array(data, 0, Math.min(4, data.byteLength)); const wav = head[0] === 0x52 && head[1] === 0x49 && head[2] === 0x46 && head[3] === 0x46;   // "RIFF"
    this.url = URL.createObjectURL(new Blob([data], { type: wav ? "audio/wav" : "audio/mpeg" }));
    setAudioSession(this.conversation ? "play-and-record" : "playback");
    el.muted = false; el.volume = 1; el.src = this.url;
    let lvl = 0; let started = false;
    return new Promise((resolve) => {
      let finished = false;
      const fin = (r: "done" | "stopped" | null): void => {
        if (finished) return; finished = true; clearTimeout(guard); clearTimeout(startGuard);
        el.onplaying = null; el.onended = null; el.onerror = null;
        if (r !== "done") { try { el.pause(); } catch { /* ok */ } }
        this.playing = false; this.busy = false; this.level = 0; setLevel(null); this.done = null; this.ctl = null; this.changed(); resolve(r);
      };
      this.done = (r) => fin(r);
      let guard = 0;
      // 1.22.8: Demo can pause the clip and carry on; the "ended" guard is re-armed from what is left.
      const arm = (): void => { clearTimeout(guard); guard = window.setTimeout(() => fin("done"), ((el.duration && isFinite(el.duration)) ? Math.max(0, el.duration - el.currentTime) * 1000 : 30000) + 1500); };
      this.ctl = { pause: () => { if (finished) return; clearTimeout(guard); try { el.pause(); } catch { /* ok */ } }, resume: () => { if (finished) return; void el.play().catch(() => { /* ok */ }); if (started) arm(); } };
      // If the sound has not started within 4 s (blocked, stalled), give up so the device voice can answer.
      const startGuard = window.setTimeout(() => { if (!started) { this.cool(10 * 1000, "The browser blocked sound. Tap Hear Avatar in Settings to allow sound."); fin(null); } }, 4000);
      const speech = this.speech.get(data);
      let cues = speech?.cues ?? [];
      if (speech && env && !cues.length) cues = estimateCues(speech.text, env.v.length * env.step);
      const track = env && cues.length ? lipTrack(cues, env) : null;
      let plan = cues.length ? planTalk(cues, env) : null;
      const sample: VoiceSampler = (): number => {
        if (finished) return 0;
        // The audio clock can hold at startup. Advancing on wall time here
        // plays the first syllable again when the audio finally moves.
        const pos = el.currentTime;
        let target: number;
        if (env) { const i = Math.round(pos / env.step); target = i < env.v.length ? env.v[i] : 0; }
        else target = el.paused ? 0 : 0.2 + 0.8 * Math.abs(Math.sin(pos * 12.5));
        lvl += (target - lvl) * (target > lvl ? 0.9 : 0.6);
        if (env) { const i = Math.min(env.v.length - 1, Math.round(pos / env.step)) * 4; sample.bands = env.bands.subarray(i, i + 4); }
        if (speech && !cues.length) { cues = estimateCues(speech.text, el.duration); if (cues.length) plan = planTalk(cues, env); }
        sample.lips = track ? track(pos) : lipsAt(cues, pos, lvl);
        sample.face = plan ? talkAt(plan, pos) : undefined;
        this.level = lvl; return lvl;
      };
      el.onplaying = () => {
        if (started) return; started = true; this.playing = true;
        this.timings.start = Math.round(performance.now() - t0);
        guard = window.setTimeout(() => fin("done"), ((el.duration && isFinite(el.duration)) ? el.duration * 1000 : 30000) + 1500);
        this.last = "eleven"; this.changed(); onStart?.();
        setLevel(sample);   // the renderer calls sample() once per frame
      };
      el.onended = () => fin("done");
      el.onerror = () => { if (!started) { this.cool(30 * 1000, "Avatar couldn’t play that audio."); fin(null); } else fin("done"); };
      try {
        const p = el.play();
        let retried = false;
        const onFail = (e: DOMException): void => {
          if (finished) return;
          // 1.25.1: an AbortError means something paused or reloaded the element a moment after play(); try once more before giving up.
          if (e && e.name === "AbortError" && !retried && !started) { retried = true; try { const q = el.play(); if (q) q.catch(onFail); } catch { fin(null); } return; }
          if (e && e.name === "NotAllowedError") this.cool(10 * 1000, "The browser blocked sound. Tap Hear Avatar in Settings to allow sound.");
          else if (!started) this.cool(8 * 1000, "Avatar couldn’t play that audio.");
          fin(null);
        };
        if (p) p.catch(onFail);
      } catch { fin(null); }
    });
  }
  pause(): void { this.ctl?.pause(); }
  resume(): void { this.ctl?.resume(); }
  stop(): void { this.playbackId++; this.busy = false; const d = this.done; if (d) d("stopped"); else if (this.el && !this.el.paused) { try { this.el.pause(); } catch { /* ok */ } } }
  noteDevice(): void { this.last = "device"; this.changed(); }
  state(): VoiceState { return { mode: this.mode, last: this.last, cooldownMs: Math.max(0, this.cooldownUntil - Date.now()), why: this.why, ctx: this.el ? (this.unlocked ? "running" : "locked") : "none", level: +this.level.toFixed(3), calls: this.calls, playing: this.playing, timings: { ...this.timings } }; }
}
