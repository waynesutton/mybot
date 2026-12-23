// 1.22.8: Demo mode. A scripted tour of about 25 s: Avatar says hi, then shows styles, faces and feelings, backgrounds and gestures,
// with a caption for each. Pause/Resume, Stop (or Esc), a progress bar and the time left. Stopping or finishing puts back the style, colours,
// feeling, mouth and background exactly as they were. It is one of the one-at-a-time modes (Chat, Scope, Type and Copy face turn it off and it turns them off).
import type { BroskiScene, FeelingId, GestureId, StyleId, ColorKey } from "./engine";
import { COLOR_KEYS, FEELINGS, STYLES } from "./engine";
import type { Voice } from "./voice";
import { setAudioSession } from "./voice";
import { BGS } from "./backgrounds";
import { claimMode, registerMode, toast } from "./modes";

const INTRO = "Hi, welcome to the demo. Let me show you what I can do. Sit back and enjoy.";
const OUTRO = "That's me. Your turn.";
const INTRO_END = 6.2, TOTAL = 25, OUTRO_AT = 22.2, MAX_HOLD = 3.5;

type Kind = "style" | "feeling" | "bg" | "gesture" | "title";
interface Step { at: number; kind: Kind; id: string; section: string; label: string }
const gestureLabel: Record<string, string> = { winkRight: "Wink", nod: "Nod", tilt: "Tilt", surprised: "Surprised" };
const feelLabel = (id: string): string => FEELINGS.find((f) => f.id === id)?.label ?? id;
const styleLabel = (id: string): string => STYLES.find((s) => s.id === id)?.name ?? id;
const bgLabel = (id: string): string => BGS.find((b) => b.id === id)?.name ?? id;

function script(reduce: boolean): Step[] {
  const s: Step[] = [];
  s.push({ at: 0, kind: "style", id: "broski", section: "Welcome", label: "Welcome to mybot.wtf" });
  s.push({ at: 0.05, kind: "feeling", id: "warm", section: "Welcome", label: "Welcome to mybot.wtf" });
  s.push({ at: 3.4, kind: "feeling", id: "delighted", section: "Welcome", label: "Welcome to mybot.wtf" });
  if (!reduce) s.push({ at: 3.5, kind: "gesture", id: "smile", section: "Welcome", label: "Welcome to mybot.wtf" });
  s.push({ at: 3.9, kind: "style", id: "person", section: "People", label: "People" });
  if (!reduce) s.push({ at: 4.7, kind: "gesture", id: "nod", section: "People", label: "People" });
  ["visi", "lumi", "clay", "alloy"].forEach((id, i) => s.push({ at: 6.2 + i * 1.25, kind: "style", id, section: "Styles", label: "Style: " + styleLabel(id) }));
  s.push({ at: 10, kind: "feeling", id: "skeptical", section: "Styles", label: "Alloy · Skeptical" });
  s.push({ at: 11.2, kind: "style", id: "feelings", section: "Faces and feelings", label: "Style: Feelings" });
  ["curious", "startled", "unsure", "delighted", "angry"].forEach((id, i) => s.push({ at: 11.2 + i * 0.8, kind: "feeling", id, section: "Faces and feelings", label: "Feeling: " + feelLabel(id) }));
  ["aurora", "synth", "warp", "mercury"].forEach((id, i) => s.push({ at: 15.2 + i * 0.95, kind: "bg", id, section: "Backgrounds", label: "Background: " + bgLabel(id) }));
  if (reduce) ["warm", "calm", "thinking", "delighted"].forEach((id, i) => s.push({ at: 19 + i * 0.78, kind: "feeling", id, section: "Expressions", label: "Feeling: " + feelLabel(id) }));
  else ["winkRight", "nod", "tilt", "surprised"].forEach((id, i) => s.push({ at: 19 + i * 0.78, kind: "gesture", id, section: "Expressions", label: "Gesture: " + gestureLabel[id] }));
  s.push({ at: OUTRO_AT, kind: "feeling", id: "delighted", section: "Done", label: "That's me. Your turn." });
  s.push({ at: OUTRO_AT, kind: "title", id: "outro", section: "Done", label: "That's me. Your turn." });
  return s;
}

const SAVED = ["broski-style", "broski-bg", "broski-bg-opts", "broski-mouth", "broski-first-view"];
interface Snap {
  saved: Record<string, string | null>;
  style: StyleId;
  fullBody: boolean;
  colors: Record<ColorKey, string>;
  moodColours: boolean;
  points: boolean;
  nums: { shading: number; glowAmt: number; gloss: number };
  feeling: FeelingId | null;
  mix: Partial<Record<FeelingId, number>> | null;
  mouth: boolean;
  bgOn: boolean;
  bgId: string | null;
}
export interface DemoDebug { running: () => boolean; paused: () => boolean; elapsed: () => number; total: () => number; start: () => void; stop: () => void }

export function initDemo(scene: BroskiScene, voice: Voice): DemoDebug {
  const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
  const btn = $<HTMLButtonElement>("demobtn"), bar = $("demobar"), secEl = $("demo-sec"), capEl = $("demo-cap"), saidEl = $("demo-said"), stateEl = $("demo-state"), leftEl = $("demo-left");
  const fill = $("demo-fill"), track = $("demo-track"), pauseBtn = $<HTMLButtonElement>("demo-pause"), stopBtn = $<HTMLButtonElement>("demo-stop");
  const synth: SpeechSynthesis | undefined = "speechSynthesis" in window ? window.speechSynthesis : undefined;
  const reduceMq = window.matchMedia("(prefers-reduced-motion: reduce)");
  let running = false, paused = false, elapsed = 0, holdT = 0, introGate = false, outroGate = false, steps: Step[] = [], idx = 0, last = 0, raf = 0, snap: Snap | null = null;
  let say: Say | null = null, shownLeft = -1;

  // ---------- speech: 1.24.0 pre-rendered v4 Turbo clips for the two demo lines (no TTS quota), then ElevenLabs through /api/tts, then the device voice ----------
  const CLIPS: Record<string, string> = { [INTRO]: "demo/demo-intro.mp3", [OUTRO]: "demo/demo-outro.mp3" };
  const clips = new Map<string, Promise<ArrayBuffer | null>>();
  function clip(text: string): Promise<ArrayBuffer | null> {
    const file = CLIPS[text]; if (!file) return Promise.resolve(null);
    let p = clips.get(text);
    if (!p) {
      p = (async () => {
        const ctl = new AbortController(); const timer = window.setTimeout(() => ctl.abort(), 6000);
        try {
          const res = await fetch(new URL(file, document.baseURI).href, { signal: ctl.signal });
          if (!res.ok) return null;
          const b = await res.arrayBuffer();
          const h = new Uint8Array(b, 0, Math.min(3, b.byteLength));
          const mp3 = b.byteLength > 1000 && ((h[0] === 0x49 && h[1] === 0x44 && h[2] === 0x33) || (h[0] === 0xff && (h[1] & 0xe0) === 0xe0));
          return mp3 ? b : null;          // a missing file answered with the HTML page is not audio
        } catch { return null; } finally { clearTimeout(timer); }
      })();
      clips.set(text, p);
      void p.then((b) => { if (!b) clips.delete(text); });   // try again next time
    }
    return p;
  }
  interface Say { done: boolean; started: boolean; stop: () => void; pause: () => void; resume: () => void }
  let dev: { t: number; est: number; pulse: number; active: boolean } | null = null;
  const sleep = (ms: number): Promise<void> => new Promise((r) => window.setTimeout(r, ms));
  function speak(text: string): Say {
    let dead = false, usingEleven = false;
    const s: Say = { done: false, started: false,
      stop: () => { dead = true; finish(); voice.stop(); if (synth) { try { synth.cancel(); } catch { /* ok */ } } dev = null; },
      pause: () => { if (usingEleven) voice.pause(); else if (synth && dev) { try { synth.pause(); } catch { /* ok */ } } },
      resume: () => { if (usingEleven) voice.resume(); else if (synth && dev) { try { synth.resume(); } catch { /* ok */ } } } };
    const finish = (): void => { if (s.done) return; s.done = true; scene.setVoiceSource(null); if (scene.assist === "speaking") scene.setAssist(null); saidEl.hidden = true; dev = null; };
    const onStart = (): void => { s.started = true; scene.setAssist("speaking"); saidEl.textContent = text; saidEl.hidden = false; };
    void (async () => {
      try {
        // The pre-rendered clip is the ElevenLabs voice, so it is skipped when the visitor chose the device voice.
        if (voice.mode === "eleven") {
          const pre = await clip(text);
          while (paused && !dead) await sleep(120);
          if (dead) return;
          if (pre) {
            usingEleven = true;
            const r = await voice.play(pre, (src) => scene.setVoiceSource(src), onStart);
            usingEleven = false;
            if (r || dead) { finish(); return; }
          }
        }
        if (voice.wants()) {
          const data = await voice.fetchAudio(text);
          while (paused && !dead) await sleep(120);
          if (dead) return;
          if (data && voice.mode === "eleven") {
            usingEleven = true;
            const r = await voice.play(data, (src) => scene.setVoiceSource(src), onStart);
            usingEleven = false;
            if (r || dead) { finish(); return; }
          }
        }
        if (dead) return;
        if (voice.cooling) toast(voice.reason);
        if (voice.fallback) voice.noteDevice(); setAudioSession("playback");
        const est = 0.6 + text.split(/\s+/).length * 0.33;
        dev = { t: 0, est, pulse: 0, active: true };
        onStart();
        if (synth && voice.fallback) {
          try {
            synth.cancel(); const u = new SpeechSynthesisUtterance(text); u.lang = navigator.language || "en-US"; u.rate = 1.04; u.pitch = 1.15;
            u.onend = () => { if (!dead) finish(); };
            synth.speak(u);
          } catch { /* the estimate below ends it */ }
        }
      } catch { finish(); }
    })();
    return s;
  }

  // ---------- state: take it and put it back ----------
  const bgState = (): { on: boolean; id: string | null } => {
    const on = $("bgswitch").getAttribute("aria-pressed") === "true"; const sel = document.querySelector<HTMLElement>(".bgsw.sel");
    return { on, id: sel?.dataset.bg ?? null };
  };
  function take(): Snap {
    const colors = scene.getColors(); const bg = bgState();
    const saved: Record<string, string | null> = {}; for (const k of SAVED) { try { saved[k] = localStorage.getItem(k); } catch { saved[k] = null; } }
    return {
      saved, style: scene.savedStyle, fullBody: scene.showingBody, colors, moodColours: scene.moodColoursOn, points: scene.pointsOn,
      nums: { shading: scene.getNum("shading"), glowAmt: scene.getNum("glowAmt"), gloss: scene.getNum("gloss") },
      feeling: scene.selectedMood, mix: scene.feelingMix(),
      mouth: scene.fixedMouth ? saved["broski-mouth"] !== "off" : scene.mouthOn, bgOn: bg.on, bgId: bg.id,
    };
  }
  function setBg(id: string | null): void {   // through the real swatches so the picker and the saved choice stay in step
    const cur = bgState();
    if (id === null) { if (cur.on) $("bgswitch").click(); return; }
    if (cur.on && cur.id === id) return;
    document.querySelector<HTMLButtonElement>('.bgsw[data-bg="' + id + '"]')?.click();
  }
  function put(): void {
    if (!snap) return; const s = snap; snap = null;
    scene.setStyle(s.style);
    scene.showBody(s.fullBody);
    if (s.mix) scene.setFeelingMix(s.mix); else scene.setFeeling(s.feeling);
    // Repainting the head would turn automatic mood colours into a custom swatch.
    for (const { key } of COLOR_KEYS) {
      if (s.style === "orb" && key !== "bg") continue;
      if (s.moodColours && key.startsWith("head")) continue;
      scene.setColor(key, s.colors[key]);
    }
    scene.setPoints(s.points);
    for (const k of ["shading", "glowAmt", "gloss"] as const) scene.setNum(k, s.nums[k]);
    scene.setMouth(s.mouth);
    if (s.bgOn && s.bgId) setBg(s.bgId); else setBg(null);
    // the swatch clicks above save choices; put back exactly what was stored (nothing at all for a first-time visitor)
    for (const k of SAVED) { try { if (s.saved[k] === null) localStorage.removeItem(k); else localStorage.setItem(k, s.saved[k] as string); } catch { /* storage blocked */ } }
  }

  // ---------- the tour ----------
  function apply(st: Step): void {
    secEl.textContent = st.section; capEl.textContent = st.label;
    if (st.kind === "title") { if (!outroGate) { outroGate = true; say = speak(OUTRO); } return; }
    if (st.kind === "style") scene.setStyle(st.id as StyleId);
    else if (st.kind === "feeling") scene.setFeeling(st.id as FeelingId);
    else if (st.kind === "bg") setBg(st.id);
    else scene.perform(st.id as GestureId);
  }
  const fmt = (s: number): string => { const n = Math.max(0, Math.ceil(s)); return Math.floor(n / 60) + ":" + String(n % 60).padStart(2, "0"); };
  function paint(): void {
    const p = Math.min(1, elapsed / TOTAL); fill.style.transform = "scaleX(" + p.toFixed(4) + ")";
    track.setAttribute("aria-valuenow", String(Math.round(p * 100)));
    const left = Math.ceil(TOTAL - elapsed); if (left !== shownLeft) { shownLeft = left; leftEl.textContent = fmt(TOTAL - elapsed) + " left"; }
    stateEl.textContent = paused ? "Paused" : "Playing"; bar.dataset.state = paused ? "paused" : "playing";
    pauseBtn.setAttribute("aria-pressed", String(paused)); pauseBtn.setAttribute("aria-label", paused ? "Resume demo" : "Pause demo");
    pauseBtn.querySelector(".dm-t")!.textContent = paused ? "Resume" : "Pause";
  }
  function tick(): void {
    if (!running) return;
    raf = requestAnimationFrame(tick);
    const now = performance.now();   // not the frame timestamp: under load it can run on a different clock than last
    const dt = Math.min(0.5, (now - last) / 1000); last = now;   // a stalled frame (a slow phone, a busy tab) loses a little time instead of skipping a scene
    if (paused) return;
    let adv = dt;
    // the intro (and the outro) wait for the voice, up to a few seconds, so Avatar never gets cut off or talked over
    if (!introGate && elapsed + adv >= INTRO_END) { if (say && !say.done && holdT < MAX_HOLD) { holdT += dt; adv = Math.max(0, INTRO_END - elapsed); } else { introGate = true; holdT = 0; } }
    if (outroGate && elapsed + adv >= TOTAL) { if (say && !say.done && holdT < 2.2) { holdT += dt; adv = Math.max(0, TOTAL - elapsed); } }
    elapsed += adv;
    if (dev && dev.active) { dev.t += dt; dev.pulse += dt; if (dev.pulse > 0.18) { dev.pulse = 0; scene.talk(0.22); } if (dev.t > dev.est + 1.5 && say) say.stop(); }
    while (idx < steps.length && steps[idx].at <= elapsed) apply(steps[idx++]);
    paint();
    if (elapsed >= TOTAL && (!say || say.done || holdT >= 2.2)) end("done");
  }

  function start(): void {
    if (running) return;
    const off = claimMode("demo");
    voice.unlock();                                   // inside the tap, so iOS lets sound play
    if (document.body.classList.contains("bgo-open")) $("bgopt").click();
    snap = take(); scene.setMouth(true);
    scene.preparePeople();
    running = true; paused = false; elapsed = 0; holdT = 0; introGate = false; outroGate = false; idx = 0; shownLeft = -1; dev = null;
    steps = script(reduceMq.matches);
    document.body.classList.add("demo-on"); bar.hidden = false; btn.setAttribute("aria-pressed", "true"); btn.classList.add("live");
    bar.classList.remove("in"); void bar.offsetWidth; bar.classList.add("in");
    say = speak(INTRO);
    while (idx < steps.length && steps[idx].at <= 0.06) apply(steps[idx++]);
    paint(); last = performance.now(); raf = requestAnimationFrame(tick);
    window.dispatchEvent(new CustomEvent("broski:demo", { detail: { on: true } }));
  }
  function end(why: "done" | "stop"): void {
    if (!running) return;
    running = false; cancelAnimationFrame(raf);
    if (say) { say.stop(); say = null; } voice.stop(); scene.setVoiceSource(null);
    if (scene.assist === "speaking") scene.setAssist(null);
    scene.clearPreview();
    put();
    document.body.classList.remove("demo-on"); bar.hidden = true; saidEl.hidden = true; btn.setAttribute("aria-pressed", "false"); btn.classList.remove("live");
    paused = false;
    if (why === "done") toast("Demo done. Your look is back."); 
    window.dispatchEvent(new CustomEvent("broski:demo", { detail: { on: false } }));
    if (why === "stop" && document.activeElement && bar.contains(document.activeElement)) btn.focus();
  }
  function setPaused(p: boolean): void {
    if (!running || paused === p) return; paused = p;
    if (say) { if (p) say.pause(); else say.resume(); }
    last = performance.now(); paint();
  }

  btn.addEventListener("click", () => { if (running) end("stop"); else start(); });
  pauseBtn.addEventListener("click", () => setPaused(!paused));
  stopBtn.addEventListener("click", () => end("stop"));
  // capture phase and first: an open tooltip would otherwise swallow the first Esc
  window.addEventListener("keydown", (e) => { if (running && e.key === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); end("stop"); } }, true);
  document.addEventListener("visibilitychange", () => { if (running && document.visibilityState === "hidden") setPaused(true); });
  // Reset, Settings and Docs are not modes, so they stop the demo directly (the modes stop it through claimMode).
  for (const id of ["resetbtn", "gear", "info"]) {
    document.getElementById(id)?.addEventListener("click", () => { if (!running) return; end("stop"); }, true);
  }
  registerMode("demo", { label: "Demo", isOn: () => running, off: () => end("stop") });
  return { running: () => running, paused: () => paused, elapsed: () => elapsed, total: () => TOTAL, start, stop: () => end("stop") };
}
