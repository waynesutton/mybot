// Auto on a call. Your avatar reacts to your words and to the rhythm of your friend's voice.
// Words are recognised on this device or not at all: call audio is never sent to a speech service.
import { findMove, heardMove, movesFor, type MoveId } from "../shared/moves";
import { analyze } from "./mood";
import { parseVoiceCommands } from "./voicecmd";
import { wordReaction, type Reaction } from "./reaction";
import type { StyleId } from "./engine";

const LOUD = 0.08, PAUSE = 450, SPOKE = 1600, LONG = 9000;
const REST = 6000, WORD_REST = 3500, SETTLE = 700;

interface Hooks {
  play: (id: MoveId, asked: boolean) => void;
  react: (id: Reaction) => void;
  style: () => StyleId;
  /** The camera already shows how you listen. */
  camera: () => boolean;
}

export class CallReactions {
  private burst: number | null = null;
  private lastReaction = -Infinity;
  private started = 0; private lastLoud = 0; private lastMove = -Infinity; private leaned = false; private turn = 0;
  private readonly hooks: Hooks;
  constructor(hooks: Hooks) { this.hooks = hooks; }

  reset(): void {
    this.started = this.lastLoud = this.turn = 0; this.leaned = false;
    this.burst = null; this.lastMove = this.lastReaction = -Infinity;
  }

  /** Loudness of each voice, 0 to 1, once per frame. */
  step(now: number, mine: number, friend: number): void {
    // Ignore a single pop, overlapping voices and an already ongoing phrase.
    if (friend >= .38 && mine < LOUD && !this.hooks.camera()) {
      // The RMS smoother can take several frames to reach the threshold.
      if (this.burst === null && (!this.started || now - this.started < 160)) this.burst = now;
      if (this.burst !== null && now - this.burst >= 90 && now - this.lastReaction > WORD_REST) {
        this.burst = null;
        this.lastReaction = now;
        this.hooks.react("notice");
      }
    } else this.burst = null;
    if (friend > LOUD) {
      if (!this.started) { this.started = now; this.leaned = false; }
      this.lastLoud = now;
      if (!this.leaned && now - this.started > LONG) { this.leaned = true; this.listen(now, "leanIn"); }
      return;
    }
    if (!this.started || now - this.lastLoud < PAUSE) return;
    const spoke = this.lastLoud - this.started;
    this.started = 0;
    if (spoke >= SPOKE && mine < LOUD) {
      const moves = movesFor(this.hooks.style()).filter(m => m.listens && m.id !== "leanIn");
      // Mostly nods, with something else every third time.
      this.listen(now, this.turn++ % 3 === 2 ? moves[1 + (this.turn / 3 | 0) % (moves.length - 1)].id : "nod");
    }
  }
  private listen(now: number, id: MoveId): void {
    if (this.hooks.camera() || now - this.lastMove < REST) return;
    this.lastMove = now;
    this.hooks.play(id, false);
  }

  /** A sentence you said. Asking for a move by name always works. */
  words(text: string, now: number): void {
    const style = this.hooks.style();
    const asked = parseVoiceCommands(text, [], style).cmds.find(c => c.k === "gesture");
    if (asked?.k === "gesture") { this.lastMove = now; this.hooks.play(asked.g, true); return; }
    if (now - this.lastMove < WORD_REST) return;
    const reaction = wordReaction(text);
    if (reaction) {
      if (this.hooks.camera()) return;
      this.lastMove = this.lastReaction = now;
      this.hooks.react(reaction);
      return;
    }
    const mood = analyze(text);
    const id = heardMove(text, style)?.id ?? (mood.level >= 2 ? mood.gesture : null);
    if (!id || !findMove(id, style)) return;
    this.lastMove = now;
    this.hooks.play(id, false);
  }
}

// ---- On-device speech recognition (Chrome). Other browsers use the rhythm only. ----
interface LocalSpeech {
  lang: string; continuous: boolean; interimResults: boolean; processLocally: boolean;
  onresult: ((e: { resultIndex: number; results: { length: number; [i: number]: { isFinal: boolean; 0: { transcript: string } } } }) => void) | null;
  onerror: ((e: { error: string }) => void) | null; onend: (() => void) | null;
  start(track?: MediaStreamTrack): void; abort(): void;
}
interface LocalSpeechClass {
  new (): LocalSpeech;
  available?(o: object): Promise<string>;
  install?(o: object): Promise<boolean>;
}
/** none: this browser can't. setup: it can, after a tap. ready: installed. */
export type EarState = "none" | "setup" | "installing" | "ready";

export class CallEar {
  state: EarState = "none";
  private rec: LocalSpeech | null = null; private track: MediaStreamTrack | null = null; private retry = 0; private settle = 0; private fails = 0;
  private readonly lang = /^en\b/i.test(navigator.language) ? navigator.language : "";
  private readonly heard: (text: string) => void;
  private readonly changed: () => void;
  constructor(heard: (text: string) => void, changed: () => void) { this.heard = heard; this.changed = changed; }

  private get api(): LocalSpeechClass | undefined {
    const w = window as unknown as { SpeechRecognition?: LocalSpeechClass; webkitSpeechRecognition?: LocalSpeechClass };
    const api = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    return api?.available && api.install && "processLocally" in (api as unknown as { prototype: object }).prototype ? api : undefined;
  }
  private get pack() { return { langs: [this.lang], processLocally: true }; }
  private set(state: EarState): void { this.state = state; this.changed(); }

  async check(): Promise<void> {
    // The words we know are English.
    if (!this.api || !this.lang || this.state === "installing") return;
    const found = await this.api.available!(this.pack).catch(() => "unavailable");
    this.set(found === "available" ? "ready" : found === "unavailable" ? "none" : "setup");
  }
  /** Call from a tap. The browser may download its own speech pack. */
  async install(): Promise<boolean> {
    if (!this.api) return false;
    this.set("installing");
    const ok = await this.api.install!(this.pack).catch(() => false);
    this.fails = 0;
    this.set(ok ? "ready" : "setup");
    return ok;
  }
  /** Listen to this track, or stop with null. Safe to call again with the same one. */
  listen(track: MediaStreamTrack | null): void {
    const want = this.state === "ready" && track?.readyState === "live" ? track : null;
    if (want === this.track) return;
    this.stop();
    this.track = want;
    if (want) this.begin();
  }
  private stop(): void {
    clearTimeout(this.retry); clearTimeout(this.settle);
    this.track = null;
    const rec = this.rec; this.rec = null;
    if (rec) { rec.onend = rec.onerror = rec.onresult = null; try { rec.abort(); } catch { /* Already ended. */ } }
  }
  private begin(): void {
    const Api = this.api, track = this.track;
    if (!Api || !track) return;
    const rec = this.rec = new Api();
    rec.lang = this.lang; rec.continuous = true; rec.interimResults = true;
    let index = 0, used = 0, words: string[] = [];
    const flush = (): void => {
      clearTimeout(this.settle);
      const said = words.slice(used).join(" ");
      used = words.length;
      if (said) this.heard(said);
      // The transcript keeps growing, so start a clean one now and then.
      if (words.length > 60 && this.rec === rec) try { rec.abort(); } catch { /* Already ended. */ }
    };
    // Without this the browser could send the call to its own speech server.
    rec.processLocally = true;
    rec.onresult = e => {
      this.fails = 0;
      const last = e.results.length - 1, result = e.results[last];
      if (last !== index) { flush(); index = last; used = 0; }
      words = result[0].transcript.trim().split(/\s+/).filter(Boolean);
      clearTimeout(this.settle);
      // On the device, Chrome revises one long result and never calls it final. A pause ends the sentence.
      if (result.isFinal) flush(); else this.settle = window.setTimeout(flush, SETTLE);
    };
    rec.onerror = e => {
      if (e.error === "no-speech" || e.error === "aborted") return;
      this.fails = e.error === "service-not-allowed" || e.error === "language-not-supported" ? 5 : this.fails + 1;
    };
    // The browser ends a session after a silence. Give up after repeated errors.
    rec.onend = () => {
      this.rec = null;
      if (this.fails >= 5) { this.stop(); this.set("setup"); return; }
      this.retry = window.setTimeout(() => this.begin(), 300 + this.fails * 1000);
    };
    try { rec.start(track); } catch { this.stop(); this.set("none"); }
  }
}
