import { syncRange } from "./range";
import { talkLook, type LookEditor } from "./talk-look";
import { serviceError } from "./serviceStatus";
// 1.15.0: neutral calibration, lip-gap mouth, wide-eye surprise, glare vs smile and blended feelings live in mimic.ts.
// 1.13.0 Camera mimic (MediaPipe FaceLandmarker, on-device) and listen-and-reply (Web Speech API + a tiny local responder).
// Camera inference and voice activity detection run locally. Speech clips and chat use the guarded same-origin API.
import type { AssistState, BroskiScene, FeelingId, GestureId, StyleId } from "./engine";
import { analyze } from "./mood";
import { FEELINGS } from "./engine";
import { estimateCues, lipsAt, type VoiceSampler } from "./speech-shapes";
import { planTalk, talkAt } from "./talk-face";
import { Conversation, wav } from "./conversation";
import { Voice, setAudioSession } from "./voice";
import { initVoicePicker } from "./voice-picker";
import { PortraitFit, type FitStats } from "./portrait-fit";
import { mouthReader } from "./tongue-cue";
import { Mimic, CAMERA_KEYS, alignFace, lipGap, type CameraSample, type MimicFeeling, type MimicOut, type Sample } from "./mimic";
import { emitEmotion, faceLabel, lastEmotion, nearestFeeling, padFromFace, padOfMix, type Emotion, type Pad } from "./pad";

import { ShoulderTracker } from "./shoulders";
import { CamHub, type Category, type FLResult, type Pt } from "./camhub";
import { blocksChat, claimMode, registerMode, toast } from "./modes";
import { ACKS, parseVoiceCommands, type Cmd } from "./voicecmd";
import { findMove, heardMove, moodChoices, moveNames, type MoveId } from "../shared/moves";
import { routeSearch } from "../shared/search-route";
import { autoOn, chooseMove, playMove } from "./moves";
import { wordReaction } from "./reaction";

// ---- minimal shapes for the parts of MediaPipe and Web Speech we use ----
interface SRAlt { transcript: string }
interface SRResult { isFinal: boolean; 0: SRAlt; length: number }
interface SREvent { resultIndex: number; results: { length: number; [i: number]: SRResult } }
interface SpeechRec {
  lang: string; continuous: boolean; interimResults: boolean; maxAlternatives: number;
  onresult: ((e: SREvent) => void) | null; onerror: ((e: { error: string }) => void) | null; onend: (() => void) | null; onspeechstart: (() => void) | null; onstart?: (() => void) | null; onaudiostart?: (() => void) | null;
  start(): void; stop(): void; abort(): void;
}
type SRCtor = new () => SpeechRec;

interface ReplySource { title: string; url: URL }

// Keep a malformed citation from breaking the spoken reply.
function replySources(value: unknown): ReplySource[] {
  const sources: ReplySource[] = [];
  if (!Array.isArray(value)) return sources;
  for (const item of value) {
    if (typeof item?.url !== "string" || typeof item.title !== "string" || !item.title.trim()) continue;
    let url: URL;
    try { url = new URL(item.url); } catch { continue; }
    if (url.protocol !== "https:" || url.username || url.password) continue;
    if (sources.some(source => source.url.href === url.href)) continue;
    sources.push({ title: item.title.trim(), url });
    if (sources.length === 3) break;
  }
  return sources;
}

export interface LiveDebug { hub: CamHub; setMimic: (on: boolean) => void; mimicState: () => "off" | "starting" | "on"; voice: Voice; earOn: () => boolean; recalibrate: () => void; metrics: () => MimicMetrics; camera: () => string; ear: () => string; lastReply: () => string; phase: () => string; source: () => string; voiceState: () => string; voiceLog: () => string[]; recStats: () => { made: number; recycles: number; running: boolean; alive: boolean; unstuck: number }; timings: () => Record<string, number>; reply: (t: string) => string; feelingFor: (t: string) => FeelingId;
  setDirectFit: (enabled: boolean) => void; setSmoothing: (value: number) => void;
  /** 1.25.13: the user's expression from Copy face (labels and numbers only), and what was last sent to Chat */
  emotion: () => Emotion | null; faceRaw: () => Record<string, number> | null; userFace: () => string; lastChatBody: () => string; shareFace: () => boolean }

export interface MimicMetrics { fit: FitStats | null; frozen: boolean; calibrating: boolean; calibrated: boolean; progress: number; dominant: MimicFeeling | null; strength: MimicOut["strength"] | null; mouth: number; wide: number; track: MimicOut["track"] | null; cal: Sample }

export function initLive(scene: BroskiScene, chooseStyle: (id: StyleId | "next") => void, editor: LookEditor): LiveDebug {
  const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
  const camBtn = $<HTMLButtonElement>("cambtn"), earBtn = $<HTMLButtonElement>("earbtn");
  const bar = $("livebar"), barText = $("livetext"), barIcon = $("liveicon");
  const say = $<HTMLFormElement>("saybox"), sayIn = $<HTMLInputElement>("sayin");
  const kbBtn = $<HTMLButtonElement>("livekb");
  const prev = $("campreview"), video = $<HTMLVideoElement>("camvideo"), prevHide = $<HTMLButtonElement>("camhide");

  // ---------------- glass caption (1.25.2: docked low, like video captions) ----------------
  // One caption spot near the bottom. "You" lines show live while you speak or type; Avatar's reply is revealed word by word as it is spoken,
  // keeps at most three lines (older lines roll up), stays a few seconds after he finishes, then fades. The status chip stays near it.
  let capTimer = 0, fadeTimer = 0, revealTimer = 0, lastYou = "";
  let cameraOwnsCaption = false;
  let words: { el: HTMLElement; end: number }[] = [], revealIdx = 0, revealOn = false;
  const youEl = $("liveyou");
  const sourceRow = $("livesources");
  const noteEl = $("livenote");
  /** Why the current reply has no sound. Cleared with the caption. */
  function setNote(text = ""): void { noteEl.textContent = text; noteEl.hidden = !text; }
  // The links outlive the caption fade, but only for the current answer.
  function setSources(sources: ReplySource[] = []): void {
    if (!sources.length && sourceRow.hidden) return;
    sourceRow.replaceChildren(...sources.map(({ title, url }) => {
      const link = document.createElement("a");
      const domain = url.hostname.replace(/^www\./, "");
      link.href = url.href;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.referrerPolicy = "no-referrer";
      link.textContent = domain;
      link.title = title;
      link.setAttribute("aria-label", `${domain}, ${title} (opens in a new tab)`);
      return link;
    }));
    sourceRow.hidden = !sources.length;
  }

  function paintText(text: string, kind: string): void {
    words = []; revealIdx = 0; revealOn = false;
    if (kind === "bot") {
      barText.textContent = "";
      let pos = 0;
      for (const part of text.split(/(\s+)/)) {
        if (!part) continue;
        if (/^\s+$/.test(part)) { barText.appendChild(document.createTextNode(part)); pos += part.length; continue; }
        const w = document.createElement("span"); w.className = "w"; w.textContent = part; barText.appendChild(w); pos += part.length; words.push({ el: w, end: pos });
      }
    } else barText.textContent = text;
    barText.scrollTop = kind === "bot" ? 0 : barText.scrollHeight;
    youEl.textContent = kind === "bot" && lastYou ? lastYou : "";
  }
  function caption(text: string, kind: "info" | "you" | "bot" | "warn" = "info", ms = 0): void {
    cameraOwnsCaption = false;
    clearTimeout(capTimer); clearTimeout(fadeTimer); clearInterval(revealTimer);
    setSources(); setNote();
    paintText(text, kind);
    bar.dataset.kind = kind; bar.dataset.faded = "0"; bar.hidden = false;
    bar.classList.remove("in"); void bar.offsetWidth; bar.classList.add("in");
    if (kind === "you") fadeTimer = window.setTimeout(fadeCaption, 6500);
    if (ms > 0) capTimer = window.setTimeout(() => { if (!say.classList.contains("on") && !convOn()) bar.hidden = true; else fadeCaption(); }, ms);
  }
  function fadeCaption(): void { bar.dataset.faded = "1"; }
  function hideCaption(): void { cameraOwnsCaption = false; setSources(); setNote(); clearTimeout(capTimer); clearTimeout(fadeTimer); clearInterval(revealTimer); if (!say.classList.contains("on") && !convOn()) bar.hidden = true; else fadeCaption(); }
  /** Light up the words up to character index n (the last line stays in view; older lines roll up). */
  function revealTo(n: number): void {
    if (!words.length) return;
    let i = revealIdx;
    while (i < words.length && words[i].end <= n) { words[i].el.classList.add("s"); i++; }
    if (i === revealIdx) return;
    revealIdx = i;
    const el = words[Math.min(i, words.length) - 1].el;
    barText.scrollTop = Math.max(0, el.offsetTop + el.offsetHeight + 8 - barText.clientHeight);
  }
  /** Reveal over the estimated length of the speech; real word boundaries from the device voice jump ahead of this. */
  function startReveal(total: number, ms: number): void {
    clearInterval(revealTimer); revealOn = true;
    const t0 = performance.now();
    revealTimer = window.setInterval(() => { revealTo(Math.floor((total + 1) * Math.min(1, (performance.now() - t0) / ms))); if (performance.now() - t0 > ms + 400) clearInterval(revealTimer); }, 70);
  }
  /** Speech ended: everything is lit, the caption stays for a few seconds, then fades. */
  function endReveal(keepMs = 4200): void {
    clearInterval(revealTimer); revealTo(1e9); clearTimeout(fadeTimer);
    if (bar.dataset.kind === "bot") fadeTimer = window.setTimeout(fadeCaption, keepMs);
  }
  let convOn = (): boolean => false;
  barIcon.textContent = "";
  // Safari can pan the entire page up to the input, leaving no covered pixels
  // at the bottom. Use the height loss to detect the keyboard and the gap to place the form.
  function syncKb(): void {
    const v = window.visualViewport;
    const typing = !say.hidden || document.activeElement?.matches('textarea,input:not([type]),input[type=text],input[type=search],[contenteditable=true]');
    const gap = v && typing ? Math.max(0, Math.round(window.innerHeight - v.height - v.offsetTop)) : 0;
    const lostHeight = v && !say.hidden ? window.innerHeight - v.height * v.scale : gap;
    document.documentElement.style.setProperty("--kb-b", gap + "px");
    document.body.classList.toggle("kb-open", lostHeight > 80);
    document.body.classList.toggle("talk-compact", !!v && !say.hidden && lostHeight > 80 && v.height < 400);
  }
  window.visualViewport?.addEventListener("resize", syncKb); window.visualViewport?.addEventListener("scroll", syncKb); window.addEventListener("resize", syncKb);
  document.addEventListener("focusin", syncKb);
  document.addEventListener("focusout", syncKb);
  syncKb();

  // ---------------- camera mimic ----------------
  let camState: "off" | "starting" | "on" = "off";
  let cameraRequest: symbol | null = null;
  // Undefined means Copy face has not taken over the mood. Null is a cleared mood.
  let priorMood: FeelingId | null | undefined;
  const hub = new CamHub(video);
  const shoulders = new ShoulderTracker();
  let seenFace = false, lostSince = 0;
  const mimic = new Mimic();
  const readMouth = mouthReader();
  let lastOut: MimicOut | null = null, domCur: MimicFeeling | null = null;
  const recalBtn = $<HTMLButtonElement>("camrecal"), freeze = $<HTMLButtonElement>("camfreeze");
  const fit = new PortraitFit();
  let frozen = false, direct = false;
  let transition: { from: Record<string, number>; start: number } | null = null;
  function setDirectFit(on: boolean): void {
    const from = scene.rawFace();
    if (on !== direct && from && !frozen) transition = { from, start: 0 };
    direct = on;
    $("camdirect").setAttribute("aria-pressed", String(on));
    $("camblend").setAttribute("aria-pressed", String(!on));
    fit.stats = null;
  }
  const smoothing = $<HTMLInputElement>("camsmooth");
  syncRange(smoothing);
  function setSmoothing(value: number): void {
    if (!Number.isFinite(value)) return;
    mimic.smoothing = Math.min(100, Math.max(0, value));
    smoothing.value = String(mimic.smoothing);
    syncRange(smoothing);
  }
  $("camdirect").onclick = () => setDirectFit(true);
  $("camblend").onclick = () => setDirectFit(false);
  smoothing.oninput = () => setSmoothing(smoothing.valueAsNumber);
  freeze.onclick = () => { frozen = !frozen; setCamUi(); };
  let replyBusy = false;   // while Broski is thinking/speaking a reply, the camera does not change feelings
  const PREV_KEY = "broski-campreview";
  // 1.13.1: the self view is hidden by default. Older saved values are migrated to hidden once.
  const PREV_MIG = "broski-campreview-v131";
  let showPrev = false;
  try {
    if (localStorage.getItem(PREV_MIG)) showPrev = localStorage.getItem(PREV_KEY) === "on";
    else { localStorage.setItem(PREV_KEY, "off"); localStorage.setItem(PREV_MIG, "1"); }
  } catch { /* storage blocked */ }
  const prevToggle = document.getElementById("camprevtoggle") as HTMLInputElement | null;

  // Camera status must leave a live transcript, spoken reply and its sources intact.
  function cameraCaption(text: string, kind: "info" | "warn" = "info", ms = 0): void {
    if (earOn || speaking || replyBusy || say.classList.contains("on")) {
      if (kind === "warn") toast(text);
      return;
    }
    caption(text, kind, ms);
    cameraOwnsCaption = true;
  }
  function releaseCameraMood(): void {
    if (priorMood !== undefined && !replyBusy && scene.feelingMix()) scene.setFeeling(priorMood);
    priorMood = undefined;
  }
  const endCopy = $("endcopy");
  endCopy.addEventListener("click", () => {
    stopCamera();
    cameraCaption("Copy face off.", "info", 1600);
  });
  function setCamUi(): void {
    endCopy.hidden = camState === "off";
    endCopy.textContent = camState === "starting" ? "Cancel" : "End Copy face";
    camBtn.setAttribute("aria-pressed", String(camState !== "off"));
    camBtn.classList.toggle("live", camState === "on"); camBtn.classList.toggle("busy", camState === "starting");
    prev.hidden = camState !== "on" && !hub.active;
    // Hidden = invisible but still laid out and playing (no display:none), so the tracker keeps getting frames.
    prev.classList.toggle("hidden-view", !showPrev || (camState !== "on" && !hub.active));
    prev.setAttribute("aria-hidden", String(!showPrev));
    prevHide.tabIndex = showPrev ? 0 : -1;
    prevHide.setAttribute("aria-label", "Hide camera preview");
    if (prevToggle) prevToggle.checked = showPrev;
    const calibrating = camState === "on" && mimic.calibrating;
    recalBtn.disabled = camState !== "on" || calibrating;
    recalBtn.setAttribute("aria-pressed", String(calibrating));
    recalBtn.textContent = calibrating ? "Calibrating…" : "Set neutral";
    freeze.disabled = recalBtn.disabled || !seenFace;
    freeze.setAttribute("aria-pressed", String(frozen));
    freeze.textContent = frozen ? "Resume" : "Freeze";
    $("camhint").textContent = camState !== "on" ? "Turn on Copy face to set neutral or freeze a pose."
      : frozen ? "Pose frozen. The camera is still on." : calibrating ? "Relax your face and hold still."
      : "Set neutral with relaxed lips. Increase smoothing to reduce jitter.";
  }
  function setShowPrev(on: boolean, announce = true): void {
    showPrev = on;
    try { localStorage.setItem(PREV_KEY, on ? "on" : "off"); localStorage.setItem(PREV_MIG, "1"); } catch { /* storage blocked */ }
    setCamUi();
    if (announce && camState === "on") cameraCaption(on ? "Self view on." : "Self view hidden. Hold the camera button, or use settings, to show it again.", "info", 2600);
  }
  async function startCamera(): Promise<void> {
    if (!window.isSecureContext) { cameraCaption("The camera needs a secure (https) page.", "warn", 4200); return; }
    if (!navigator.mediaDevices?.getUserMedia) { cameraCaption("This browser has no camera access.", "warn", 4200); return; }
    const request = cameraRequest = Symbol();
    camState = "starting"; setCamUi(); cameraCaption("Starting the camera. Video stays on this device.");
    try {
      await hub.acquire("mimic");
    } catch (e) {
      if (request !== cameraRequest) return;
      cameraRequest = null; camState = "off"; setCamUi();
      const n = (e as DOMException).name;
      cameraCaption(n === "NotAllowedError" || n === "SecurityError" ? "Camera permission was denied. Allow it in your browser settings to try mimic." : n === "NotFoundError" || n === "OverconstrainedError" ? "No camera found on this device." : "The camera could not start.", "warn", 5200);
      return;
    }
    // All starts share one CamHub owner. A late grant must not release a newer start.
    if (request !== cameraRequest) {
      if (!cameraRequest) hub.release("mimic");
      return;
    }
    cameraCaption("Loading face tracking…");
    try { await hub.loadLandmarker(); }
    catch {
      if (request !== cameraRequest) return;
      stopCamera(); cameraCaption("Couldn't load face tracking. Check your connection and try again.", "warn", 5200); return;
    }
    if (request !== cameraRequest) return;
    if (!earOn && !speaking) { scene.clearPreview(); scene.setAssist(null); }
    camState = "on"; seenFace = false; lostSince = performance.now();
    beginCalibration();
    hub.subscribe("mimic", onFace);
  }
  const CAL_TEXT = "Hold still, calibrating. Relax your face.";
  function beginCalibration(): void {
    shoulders.reset(); frozen = false; transition = null; fit.reset();
    scene.setRawFace(null);
    mimic.reset(); mimic.startCalibration(); lastOut = null; domCur = null;
    releaseCameraMood();
    setCamUi(); cameraCaption(CAL_TEXT);
  }
  function recalibrate(): void {
    if (camState !== "on") return;
    beginCalibration(); seenFace = false; lostSince = performance.now();
  }
  function stopCamera(): void {
    cameraRequest = null;
    clearTimeout(lpTimer);
    shoulders.stop(); frozen = false; transition = null; fit.reset();
    hub.release("mimic");
    camState = "off"; mimic.reset(); lastOut = null; setCamUi(); scene.setTracking(null); scene.setRawFace(null); lastRaw = null; camEmotion = null;
    releaseCameraMood();
    domCur = null; if (cameraOwnsCaption) hideCaption();
  }
  const bs = (cats: Category[], n: string): number => { for (const c of cats) if (c.categoryName === n) return c.score; return 0; };
  const dist = (a: { x: number; y: number }, b: { x: number; y: number }, w: number, h: number): number => Math.hypot((a.x - b.x) * w, (a.y - b.y) * h);
  /** One raw reading: head angles from the transformation matrix, blendshapes, and lip gap / eyelid gap measured from landmarks in pixel units. */
  /** 1.25.13: the MediaPipe scores for the blendshapes that drive the avatar directly. */
  function readRaw(cats: Category[]): Record<string, number> { const o: Record<string, number> = {}; for (const k of CAMERA_KEYS) o[k] = bs(cats, k); return o; }
  let lastRaw: Record<string, number> | null = null, camEmotion: Emotion | null = null, emoAt = 0, faceSeenAt = 0;
  function readSample(m: ArrayLike<number>, cats: Category[], lm: Pt[] | undefined): CameraSample {
    // Column-major 4x4 rotation, R = Rz * Ry * Rx, in the camera's own (unmirrored) frame. Mirroring happens in Mimic.
    const yaw = Math.asin(Math.max(-1, Math.min(1, -m[2]))), pitch = Math.atan2(m[6], m[10]), roll = Math.atan2(m[1], m[0]);
    let lip: number | undefined, eye = 0.3, aligned: CameraSample["aligned"];
    if (lm && lm.length > 380) {
      const w = video.videoWidth || 640, h = video.videoHeight || 480;
      lip = lipGap(lm, w, h);
      aligned = alignFace(lm, w, h, m);
      const ew = (dist(lm[33], lm[133], w, h) + dist(lm[362], lm[263], w, h)) / 2;
      if (ew > 0) eye = (dist(lm[159], lm[145], w, h) + dist(lm[386], lm[374], w, h)) / 2 / ew;   // eyelid gap / eye width
    }
    const A = (a: string, b: string): number => (bs(cats, a) + bs(cats, b)) / 2;
    return {
      yaw, pitch, roll, jaw: bs(cats, "jawOpen"), lip, eye, aligned, eyeWide: A("eyeWideLeft", "eyeWideRight"), squint: A("eyeSquintLeft", "eyeSquintRight"),
      blinkL: bs(cats, "eyeBlinkLeft"), blinkR: bs(cats, "eyeBlinkRight"), smile: A("mouthSmileLeft", "mouthSmileRight"),
      browUp: Math.max(bs(cats, "browInnerUp"), A("browOuterUpLeft", "browOuterUpRight")), browDown: A("browDownLeft", "browDownRight"), frown: A("mouthFrownLeft", "mouthFrownRight"),
    };
  }
  function onFace(res: FLResult | null, now: number): void {
    if (camState !== "on") return;
    const m = res?.facialTransformationMatrixes?.[0]?.data, cats = res?.faceBlendshapes?.[0]?.categories;
    if (!m || !cats) {
      if (seenFace && now - lostSince > 900) {
        scene.setTracking(null); scene.setRawFace(null);
        seenFace = false; frozen = false; lastRaw = null; fit.stats = null; transition = null;
        releaseCameraMood(); domCur = null;
        setCamUi(); cameraCaption("Looking for your face…", "info", 2000);
      }
      if (!seenFace && now - lostSince > 4000 && bar.hidden) cameraCaption("Looking for your face…", "info", 2000);
      return;
    }
    lostSince = now;
    if (!seenFace) { seenFace = true; setCamUi(); if (mimic.calibrating) cameraCaption(CAL_TEXT); else if (cameraOwnsCaption) hideCaption(); }
    if (frozen) return;
    mimic.directFit = direct && !!scene.portraitRig;
    const wasCal = mimic.calibrating;
    lastRaw = readRaw(cats);
    const sample = readSample(m, cats, res?.faceLandmarks?.[0]);
    const points = res?.faceLandmarks?.[0];
    if (scene.styleId === "person" && points && sample.lip !== undefined &&
        Math.abs(sample.yaw - mimic.cal.yaw) < .44 && !scene.isTalking()) {
      // The bitten side can keep the centre landmarks together.
      if (sample.lip < .19)
        lastRaw.incisors = readMouth(video, points, "incisors");
      if (!wasCal && sample.lip > .035)
        lastRaw.tongueOut = Math.max(lastRaw.tongueOut, readMouth(video, points, "tongue"));
    }
    const out = mimic.step(sample, now, lastRaw);
    if (wasCal) {
      if (!mimic.calProgress) fit.reset();
      else if (Math.max(sample.blinkL, sample.blinkR) < .4) fit.calibrate(sample.aligned, !out.calibrating);
    }
    fit.stats = null;
    if (mimic.directFit && out.face) {
      const turn = Math.hypot(sample.yaw - mimic.cal.yaw, sample.pitch - mimic.cal.pitch);
      fit.refine(scene.portraitRig, sample.aligned, out.face, turn, now, mimic.smoothing);
    }
    // A/B changes keep the same stream and neutral. Ease through a few
    // frames so the correction does not pop on a held expression.
    if (transition && out.face) {
      transition.start ||= now;
      const blend = Math.min(1, (now - transition.start) / 120);
      const from = transition.from;
      for (const key of Object.keys({ ...from, ...out.face })) {
        out.face[key] = (from[key] ?? 0) * (1-blend) + (out.face[key] ?? 0) * blend;
      }
      if (blend === 1) transition = null;
    }
    const elapsedMs = lastOut ? now - faceSeenAt : 0;
    lastOut = out; faceSeenAt = now;
    scene.setTracking(out.track);
    scene.setShoulders(scene.isPortrait ? shoulders.sample(video, now) : null);
    scene.setRawFace(out.face, elapsedMs);
    if (out.face) emotionFromFace(out, now);
    if (wasCal && !out.calibrating) { setCamUi(); cameraCaption("Calibrated. Now move, blink and make faces.", "info", 2200); }
    if (!replyBusy) mimicFeeling(out);
  }
  // 1.25.13: the face as one PAD point (half from the four-feeling mix, half from the calibrated blendshapes), a plain label, and a
  // broski:emotion event when it changes (at most 5 a second). Only these words and numbers ever leave this function.
  function emotionFromFace(out: MimicOut, now: number): void {
    const f = out.face!; const fp = padFromFace(f), mp = padOfMix(out.mix);
    const pad: Pad = { p: (fp.p + mp.p) / 2, a: (fp.a + mp.a) / 2, d: (fp.d + mp.d) / 2 };
    const label = faceLabel(f), strength = Math.max(0, ...Object.values(out.strength));
    const feeling: FeelingId = out.dominant ?? (label === "neutral" ? "calm" : nearestFeeling(pad));
    const prev = camEmotion;
    const moved = !prev || prev.label !== label || prev.feeling !== feeling || Math.hypot(prev.pad.p - pad.p, prev.pad.a - pad.a, prev.pad.d - pad.d) > 0.12;
    if (moved && now - emoAt > 200) { emoAt = now; camEmotion = emitEmotion({ source: "camera", feeling, pad, label, confidence: Math.min(1, 0.35 + strength * 0.65) }); }
  }
  /** What Chat may hear about the user's face: a few words, only while Copy face sees a face (last 3 s) and sharing is on. */
  const shareBox = document.getElementById("camsharetoggle") as HTMLInputElement | null;
  const SHARE_KEY = "broski-shareface";
  try { if (shareBox) shareBox.checked = localStorage.getItem(SHARE_KEY) !== "off"; } catch { /* storage blocked */ }
  shareBox?.addEventListener("change", () => { try { localStorage.setItem(SHARE_KEY, shareBox.checked ? "on" : "off"); } catch { /* storage blocked */ } });
  const shareFace = (): boolean => !shareBox || shareBox.checked;
  function userFace(): string {
    if (camState !== "on" || !camEmotion || !shareFace() || performance.now() - faceSeenAt > 3000) return "";
    return (camEmotion.label + "; looks " + camEmotion.feeling).slice(0, 80);
  }
  let lastChatBody = "";
  // 5) Blended expression: the face is a weighted mix of the feelings. The dominant one is named in the caption.
  function mimicFeeling(out: MimicOut): void {
    if (out.calibrating) return;
    if (priorMood === undefined) priorMood = scene.selectedMood;
    scene.setFeelingMix(out.mix);
    if (out.dominant === domCur) return;
    domCur = out.dominant;
    if (domCur) {
      const label = FEELINGS.find((f) => f.id === domCur)?.label ?? domCur;
      cameraCaption("Feeling: " + label);
      // Portraits already follow the measured lids and brows. An added
      // surprise gesture opens a closed mouth and throws the head back.
      if (domCur === "startled" && !scene.isPortrait) scene.perform("surprised");
    } else if (cameraOwnsCaption) hideCaption();
  }
  camBtn.addEventListener("click", () => { if (camState === "off") { claimMode("copyface"); void startCamera(); } else { stopCamera(); cameraCaption("Camera off.", "info", 1600); } });
  recalBtn?.addEventListener("click", () => { if (camState === "on") recalibrate(); });
  prevHide.addEventListener("click", () => setShowPrev(false));
  prevToggle?.addEventListener("change", () => setShowPrev(prevToggle.checked, false));
  // Long-press (or right-click) the camera button toggles the self view without switching the camera.
  let lpTimer = 0, lpFired = false, lpX = 0, lpY = 0;
  camBtn.addEventListener("pointerdown", (e) => {
    lpFired = false; lpX = e.clientX; lpY = e.clientY;
    if (camState === "off") return;
    lpTimer = window.setTimeout(() => { lpFired = true; setShowPrev(!showPrev); }, 600);
  });
  camBtn.addEventListener("pointermove", (e) => { if (Math.hypot(e.clientX - lpX, e.clientY - lpY) > 10) clearTimeout(lpTimer); });
  for (const ev of ["pointerup", "pointercancel", "pointerleave"]) camBtn.addEventListener(ev, () => clearTimeout(lpTimer));
  camBtn.addEventListener("click", (e) => { if (lpFired) { lpFired = false; e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  camBtn.addEventListener("contextmenu", (e) => { e.preventDefault(); if (camState !== "off" && !lpFired) { lpFired = true; setShowPrev(!showPrev); } });

  // ---------------- listen and reply ----------------
  const SR = ((window as unknown as { SpeechRecognition?: SRCtor }).SpeechRecognition ?? (window as unknown as { webkitSpeechRecognition?: SRCtor }).webkitSpeechRecognition) as SRCtor | undefined;
  const synth: SpeechSynthesis | undefined = "speechSynthesis" in window ? window.speechSynthesis : undefined;
  // 1.25.1: iPhone only lets speechSynthesis talk after it was used inside a tap, and it drops an utterance nobody holds on to (garbage
  // collected before it ends) or one spoken right after cancel(). So every tap primes it, and every utterance is kept until it ends.
  const keepU: SpeechSynthesisUtterance[] = [];
  function primeSynth(): void {
    if (!synth) return;
    try { if (synth.paused) synth.resume(); const u = new SpeechSynthesisUtterance(""); u.volume = 0; keepU.push(u); const drop = (): void => { const i = keepU.indexOf(u); if (i >= 0) keepU.splice(i, 1); }; u.onend = drop; u.onerror = drop; window.setTimeout(drop, 4000); synth.speak(u); } catch { /* unlock for iOS */ }
  }
  let recMade = 0, recRecycles = 0, recAlive = false, recSince = 0, deniedCount = 0, unstuck = 0, phaseSince = 0, turnsDone = 0;
  let earOn = false, rec: SpeechRec | null = null, recRunning = false, speaking = false, heard = false, failCount = 0, lastReply = "";
  const voice = new Voice();   // 1.19.0: ElevenLabs voice through /api/tts, with the browser voice as the fallback
  // 1.19.1: one turn at a time. The recogniser only runs while listening, never while Broski thinks or speaks, so he can't hear
  // himself and the iPhone's audio session is not flipped back to the quiet record mode right before he talks.
  type Phase = "off" | "listening" | "thinking" | "speaking" | "tap";   // 1.25.6: "tap" = your turn, the mic is idle until you tap Tap to talk (iPhone cannot restart it by itself)
  let phase: Phase = "off";
  // 1.25.14: hold to talk. pttHold = finger or Space is down, pttConcluding = released and waiting for the last words, pttLatch = a quick tap started
  // a listening turn that a second tap sends. While pttHold is true nothing may end the turn but the release.
  let pttHold = false, pttConcluding = false, pttLatch = false, pttCancel = false, pttDown = 0, pttRestarts = 0, pttTimer = 0, pttPid = -1, pttSeen = -Infinity, pttKey = false;
  // A touch grants user activation on release. Never move this start to a timer.
  let pttDownRefused = false, startOnRelease = false;
  let turn = 0;                       // bumped by Stop or the ear, so a reply that is still loading never speaks
  const look = talkLook(scene, editor, () => voice.mode === "device" ? "the device voice" : voice.pick().name);
  let replyRequest = new AbortController();
  // Restore only the expression owned by the pending lookup, including on Stop.
  let beforeSearch: FeelingId | null | undefined;
  function endSearch(): void {
    if (beforeSearch === undefined) return;
    if (scene.selectedMood === "curious" && !scene.feelingMix()) scene.setFeeling(beforeSearch);
    beforeSearch = undefined;
    if (ownedAssist === "searching") releaseState();
  }
  function nextTurn(): number {
    scene.react(null);
    endSearch();
    replyRequest.abort();
    replyRequest = new AbortController();
    return ++turn;
  }
  let endTimer = 0, lastInterim = "";
  const ENDPOINT_MS = 1300;           // 1.25.11: this long without new words = you finished (850 ms cut people off mid-sentence; iOS often never sends a final result)
  const FINAL_GRACE_MS = 600;         // 1.25.11: after a final result, wait this long for more words before answering (Chrome finalises each phrase)
  /** 1.25.11: iPhone Safari (continuous) can repeat the whole phrase so far in each new result, so joining results doubled the words
   *  ("hi avatar hi avatar how are you"). Keep a result that only repeats or extends what came before as a replacement, not an addition. */
  function joinResults(parts: string[]): string {
    let acc = "";
    for (const raw of parts) {
      const t = raw.trim(); if (!t) continue;
      const a = acc.toLowerCase(), b = t.toLowerCase();
      if (!acc || b.startsWith(a)) acc = t; else if (a.endsWith(b) || a.includes(b)) continue; else acc += " " + t;
    }
    return acc;
  }
  /** 1.25.11: a safety net so Avatar ignores 4+ words repeated from its last reply to avoid answering itself.
   *  (Only an exact run counts, so "tell me a joke" after "Ask me for a joke" is still a real turn.) */
  function isEcho(text: string): boolean {
    if (!lastReply) return false;
    const norm = (x: string): string => " " + x.toLowerCase().replace(/[^a-z0-9' ]/g, " ").replace(/\s+/g, " ").trim() + " ";
    const t = norm(text), reply = norm(lastReply);
    if (t === reply && t.trim() && performance.now() - (timing.replyDone ?? -Infinity) < 3500) return true;
    return t.trim().split(" ").length >= 4 && reply.includes(t);
  }
  const RELISTEN_MS = 320;            // gap after Broski stops so the tail of his voice isn't picked up
  const timing: Record<string, number> = {};
  const stamp = (k: string): void => { timing[k] = Math.round(performance.now()); };
  convOn = (): boolean => earOn && phase !== "off";
  const phaseEl = document.getElementById("livephase"), stopBtn = document.getElementById("livestop") as HTMLButtonElement | null;
  const PHASE_TEXT: Record<Phase, string> = { off: "", listening: "Listening", thinking: "Thinking", speaking: "Speaking", tap: "Your turn" };
  const micBtn = document.getElementById("livemic") as HTMLButtonElement | null;
  // 1.25.6: iPhone and iPad Safari only start speech recognition from a tap. After a reply (and after any failure) the mic waits for Tap to talk.
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const tapOnly = isIOS || /[?&]taptalk\b/.test(location.search);
  let deadRecycles = 0, startFails = 0, quickEnds = 0, audioWaits = 0, lastRecErr = "";
  // 1.25.11: one visible state machine. The internal phase stays as before (tests read it); the state the screen shows is
  // idle, listening, thinking, speaking, your-turn (iPhone, mic resting until a tap) or error (mic stopped after a failure, Tap to try again).
  type VState = "idle" | "listening" | "thinking" | "speaking" | "your-turn" | "error";
  const mute = $<HTMLButtonElement>("livemute");
  const browserMicOnly = !navigator.mediaDevices?.getUserMedia || !window.AudioContext;
  let handsFree = !browserMicOnly && !/[?&]legacyMic\b/.test(location.search);
  // A shared look must never opt someone into a microphone shortcut.
  const spaceTalk = $<HTMLInputElement>("talkspace");
  const SPACE_TALK_KEY = "avatar-space-talk";
  try { spaceTalk.checked = localStorage.getItem(SPACE_TALK_KEY) === "on"; } catch { /* session only */ }
  spaceTalk.addEventListener("change", () => {
    try { localStorage.setItem(SPACE_TALK_KEY, spaceTalk.checked ? "on" : "off"); } catch { /* session only */ }
    refreshMic();
  });
  let mic: Conversation | null = null, pending: AbortController | null = null;
  let micStatus = "", muted = false, hidden = false, ready = false;
  let vstate: VState = "idle", phaseWarn = false;
  const vlog: string[] = [];
  const vdebug = /[?&]voicedebug=1\b/.test(location.search);
  let vdEl: HTMLElement | null = null;
  function logV(msg: string): void {
    vlog.push((performance.now() / 1000).toFixed(1) + "s " + msg); if (vlog.length > 150) vlog.shift();
    if (!vdebug) return;
    if (!vdEl) { vdEl = document.createElement("pre"); vdEl.id = "voicedebug"; vdEl.setAttribute("aria-hidden", "true"); document.body.appendChild(vdEl); }
    vdEl.textContent = "voice debug  (" + vstate + ")\n" + vlog.slice(-14).join("\n");
  }
  function setPhase(p: Phase, why = ""): void {
    if (p !== phase) phaseSince = performance.now();
    if (p !== "tap") phaseWarn = false;
    if (p !== "listening") pttLatch = false;
    phase = p;
    const vs: VState = p === "off" ? "idle" : p === "tap" ? (phaseWarn ? "error" : "your-turn") : p;
    if (vs !== vstate || why) { const old = vstate; vstate = vs; logV(old + " > " + vs + (why ? "  (" + why + ")" : "")); }
    bar.dataset.phase = p; earBtn.dataset.phase = p; bar.dataset.vstate = vs; earBtn.dataset.vstate = vs;
    if (phaseEl) phaseEl.textContent = p === "tap" && phaseWarn ? "Mic paused" : PHASE_TEXT[p];
    if (stopBtn) stopBtn.hidden = !(p === "thinking" || p === "speaking" || speaking);
    refreshMic();
  }
  /** Keep the Talk button and its shortcut hint in sync with the current mic. */
  function refreshMic(): void {
    if (!micBtn) return;
    spaceTalk.disabled = !handsFree && !SR;
    const shortcut = spaceTalk.checked && !spaceTalk.disabled;
    if (shortcut) micBtn.setAttribute("aria-keyshortcuts", "Space");
    else micBtn.removeAttribute("aria-keyshortcuts");
    micBtn.hidden = false;
    micBtn.toggleAttribute("data-handsfree", handsFree);
    mute.hidden = !mic || !ready;
    mute.textContent = muted ? "Unmute" : "Mute";
    mute.setAttribute("aria-pressed", String(muted));
    if (handsFree) {
      const active = !!mic;
      const status = micStatus || (hidden ? "Paused" : muted && phase === "listening" ? "Muted" : PHASE_TEXT[phase]);
      const name = status.toLowerCase().replaceAll(" ", "-");
      bar.dataset.vstate = earBtn.dataset.vstate = !earOn ? "idle" : name || "mic-off";
      if (phaseEl) phaseEl.textContent = status;
      micBtn.dataset.ptt = active ? "live" : "ready";
      micBtn.classList.toggle("held", active);
      micBtn.setAttribute("aria-pressed", String(active));
      const label = active ? "End" : micStatus === "Tap to resume" ? "Resume" : "Talk";
      const hint = active ? "End conversation" : label === "Resume" ? "Resume conversation" : "Start talking";
      micBtn.setAttribute("aria-label", hint + ". " + (status || "Mic off"));
      micBtn.title = active ? "Tap to end the conversation" : "Talk hands-free. Speech clips go to ElevenLabs for transcription.";
      micBtn.querySelector(".mic-lab")!.textContent = label;
      micBtn.querySelector(".mic-sub")!.textContent = hint;
      return;
    }
    micBtn.removeAttribute("title");
    const tap = isIOS || pttDownRefused;
    let st = "ready", lab = tap ? "Tap to talk" : "Hold to talk", sub = tap ? "Tap, speak, then tap again to send" : shortcut ? "Hold the button or Space" : "Hold while you talk";
    if (!tap && phase === "listening") sub += ". Or just talk";
    if (!SR && phase !== "speaking" && phase !== "thinking") { lab = "Chat"; sub = "Type a message to Avatar"; }
    else if (pttHold && startOnRelease && !pttCancel) { st = "held"; lab = "Let go to start"; sub = "Then speak and tap again to send"; }
    else if (pttHold) { if (pttCancel) { st = "cancel"; lab = "Release to cancel"; sub = "Slide back to keep talking"; } else { st = "held"; lab = "Release to send"; sub = "Slide away to cancel"; } }
    else if (pttConcluding) { st = "sending"; lab = "Sending"; sub = "Getting your last words"; }
    else if (pttLatch) { st = "latched"; lab = "Tap to send"; sub = "Tap again when you're done speaking"; }
    else if (phase === "thinking" || phase === "speaking") { st = "busy"; lab = tap ? "Tap to interrupt" : "Hold to interrupt"; sub = phase === "thinking" ? "Avatar is thinking" : "Avatar is talking"; }
    else if (phase === "tap" && phaseWarn) { lab = tap ? "Tap to try again" : "Hold to try again"; sub = "Your turn"; }
    micBtn.dataset.ptt = st; micBtn.setAttribute("aria-pressed", String(pttHold)); micBtn.setAttribute("aria-label", lab + ". " + sub);
    const l = micBtn.querySelector<HTMLElement>(".mic-lab"), u = micBtn.querySelector(".mic-sub");
    micBtn.classList.toggle("held", st === "held");
    micBtn.dataset.release = String(lab === "Release to send");
    if (l) {
      l.textContent = lab;
      const short = st === "busy" ? "Interrupt" : st === "cancel" ? "Cancel" : st === "held" ? "Release" : phaseWarn && SR ? "Retry" : "";
      if (short) l.dataset.short = short; else delete l.dataset.short;
      l.dataset.compact = st === "busy" ? "Stop" : st === "held" ? "Lift" : !SR ? "Chat" : short || (st === "latched" ? "Send" : st === "sending" ? "Wait" : "Talk");
    }
    if (u && u.textContent !== sub) u.textContent = sub;
  }
  let ownedAssist: AssistState | null = null;
  // Talk must not hold Delighted as its resting face while waiting for the user.
  let commandedMood = false;
  let strongMood: FeelingId | null = null;   // one Auto picked for a single reply, such as Scream
  function clearWaitingDelighted(fallback: FeelingId = "calm"): void {
    const strong = strongMood; strongMood = null;
    if (commandedMood || scene.feelingMix()) return;
    if (strong && scene.selectedMood === strong) { scene.setFeeling(fallback); return; }
    if (scene.feeling === "delighted" || scene.selectedMood === "delighted") {
      scene.setFeeling(fallback);
      if (scene.activeGestures(false).includes("smile")) scene.clearPreview(true);
    }
  }
  // 1.22.8: a spoken state command (Loading, Idle, ...) holds for a few seconds so the reply's own Thinking/Speaking/Listening doesn't wipe it; a sleeping Broski stays asleep.
  let stateHold = 0, heldState: AssistState | null = null;
  const setState = (s: AssistState | null): void => {
    if (scene.isAsleep()) return;
    if (performance.now() < stateHold && s !== heldState) return;
    ownedAssist = s; scene.setAssist(s);
  };
  const releaseState = (): void => { if (ownedAssist && scene.assist === ownedAssist) scene.setAssist(null); ownedAssist = null; };

  function setEarUi(): void { document.body.classList.toggle("chat-on", earOn); kbBtn.hidden = !(earOn && phase !== "off" && !say.classList.contains("on")); earBtn.setAttribute("aria-pressed", String(earOn)); earBtn.classList.toggle("live", earOn); window.dispatchEvent(new CustomEvent("broski:ear", { detail: { on: earOn, speaking } })); }
  function setSay(on: boolean): void {
    say.classList.toggle("on", on); say.hidden = !on; document.body.classList.toggle("say-on", on);
    kbBtn.hidden = !(earOn && phase !== "off" && !on); refreshMic();
    if (!on) { sayIn.blur(); syncKb(); }
  }
  function openTextBox(note: string): void {
    // A pending voice draft must never follow the user into a typed turn.
    pauseRec(); pttReset(); lastInterim = "";
    if (phase !== "thinking" && bar.dataset.kind === "you") { hideCaption(); paintText("", "you"); }
    setSay(true); if (note) caption(note, "info"); else { bar.hidden = false; }
    sayIn.focus({ preventScroll: true });
  }
  /** Close the typing box but keep Chat going: back to listening by voice when the browser can hear, else just keep the box shut. */
  function closeTextBox(): void { setSay(false); if (mic) return; if (earOn && SR) { if (phase === "listening") startRec(); } else stopEar(); }
  // what you type shows live as a caption near the bottom
  sayIn.addEventListener("input", () => { const v = sayIn.value; if (v.trim()) caption(v, "you"); else { clearTimeout(fadeTimer); fadeCaption(); } });
  kbBtn.addEventListener("click", () => { voice.unlock(); primeSynth(); openTextBox(""); });
  function finishUtterance(text: string, explicit = false): void {
    clearTimeout(endTimer); lastInterim = "";
    if ((phase !== "listening" && !(explicit && phase === "tap")) || !text) return;
    if (!explicit && isEcho(text)) { logV("ignored echo of her own reply"); pauseRec(); if (tapOnly) goTap("Tap to talk."); else window.setTimeout(() => startRec(), 200); return; }
    stamp("heard"); logV("heard speech");
    setPhase("thinking"); pauseRec();
    void respond(text);
  }
  /** 1.25.6: the mic rests and the screen says so: "Your turn" and a Tap to talk button. Used after every reply on iPhone, and as the landing spot for
   *  every microphone failure on any browser (refused restart, network error, silent session), so Chat never ends in a dead state. */
  function goTap(note = "", warn = false): void {
    if (!earOn) return;
    clearTimeout(endTimer); lastInterim = ""; pauseRec(); pttReset();
    phaseWarn = warn; setPhase("tap", note ? note.slice(0, 48) : warn ? "failure" : "reply done"); releaseState(); clearWaitingDelighted("warm"); setEarUi();
    bar.hidden = false;
    if (note) caption(note, warn ? "warn" : "info");
  }
  function pttReset(): void { startOnRelease = false; pttPid = -1; pttHold = false; pttConcluding = false; pttLatch = false; pttCancel = false; pttKey = false; clearTimeout(pttTimer); delete bar.dataset.ptt; }
  const micMs = (): number => performance.now() - pttDown;
  /** Keep a live mic open through the press, or interrupt playback and start listening. */
  function pttStart(from: "touch" | "pointer" | "space"): void {
    if (pttHold || pttConcluding || !SR || !earOn || phase === "off" || say.classList.contains("on")) return;
    setSources();
    failCount = 0; deniedCount = 0; deadRecycles = 0; startFails = 0; quickEnds = 0; audioWaits = 0; pttRestarts = 0;
    if (speaking || phase === "thinking" || voice.playing || (synth && (synth.speaking || synth.pending))) {
      pending?.abort(); pending = null;
    nextTurn(); voice.stop(); devStop(); if (synth) { try { synth.cancel(); } catch { /* ignore */ } } scene.setVoiceSource(null); speaking = false; replyBusy = false; setEarUi();
    }
    // Aborting a live mic on press loses the first words and can block the next start.
    const reuse = phase === "listening" && rec && recRunning && !lastRecErr;
    if (!reuse) { pauseRec(); lastInterim = ""; }
    clearTimeout(endTimer); clearTimeout(pttTimer);
    startOnRelease = !reuse && ((isIOS && from === "touch") || (pttDownRefused && from !== "space"));
    if (bar.dataset.kind === "warn" || bar.dataset.kind === "info") hideCaption();
    pttHold = true; pttCancel = false; pttLatch = false; pttDown = performance.now();
    pttTimer = window.setTimeout(() => { if (pttHold) pttEnd(!pttCancel); }, 45000);   // a stuck finger or key never leaves the mic open
    bar.dataset.ptt = "held"; bar.hidden = false;
    setPhase("listening", "hold to talk (" + from + ")"); setState("listening"); setEarUi();
    if (reuse || startOnRelease) return;
    startRec(true, true);
  }
  /** A press the browser refused (or a press that only interrupts): start listening now, inside the release, and let a second tap send it. */
  function pttStartLatched(): void {
    if (!SR || !earOn || phase === "off" || say.classList.contains("on")) return;
    pauseRec(); clearTimeout(endTimer); lastInterim = "";
    setPhase("listening", "tap to talk"); pttLatch = true; setState("listening"); setEarUi(); bar.hidden = false;
    caption("Speak, then tap again to send.", "info"); refreshMic();
    startRec(true);
  }
  /** Ask the recogniser to flush its last words, then answer. The fallback timer answers with what we have if no end event comes (iPhone often sends none). */
  function pttBeginConclude(): void {
    clearTimeout(endTimer);
    pttLatch = false;
    pttConcluding = true; refreshMic(); clearTimeout(pttTimer);
    pttTimer = window.setTimeout(pttConclude, 2000);
    // stop() requests final results. Waiting before calling it dropped quick follow-up presses.
    if (!rec) pttConclude();
    else try { rec.stop(); } catch { pttConclude(); }
    // Prime reply audio in the send gesture, before the asynchronous final result.
    voice.unlock(); primeSynth();
  }
  function pttConclude(): void {
    if (!pttConcluding) return;
    pttConcluding = false; clearTimeout(pttTimer);
    const text = lastInterim.trim(); pauseRec();
    if (!text) { logV("hold: nothing heard"); refreshMic(); backToListening(0, false, "I didn't hear anything. Tap to try again."); return; }
    finishUtterance(text, true);
  }
  function pttEnd(send: boolean): void {
    if (!pttHold) return;
    // Cancel waits for a fresh gesture. Resuming desktop recognition here can
    // capture words spoken in the window that just received focus.
    if (!send) { goTap("Cancelled."); return; }
    pttHold = false; clearTimeout(pttTimer); delete bar.dataset.ptt;
    pttCancel = false;
    if (startOnRelease) { startOnRelease = false; pttStartLatched(); return; }
    // A permission prompt may still be open. Keep its recogniser instead of
    // aborting it and racing a second start against the original request.
    if (!lastInterim && (micMs() < 350 || (recRunning && !recAlive))) {
      if (!rec || !recRunning) { pttStartLatched(); return; }
      pttLatch = true; refreshMic(); return;
    }
    logV("hold released (" + Math.round(micMs()) + " ms)"); pttBeginConclude();
  }
  const inField = (t: EventTarget | null): boolean => { const e = t as HTMLElement | null; return !!e && (e.tagName === "INPUT" || e.tagName === "TEXTAREA" || e.tagName === "SELECT" || e.isContentEditable); };
  // Start the first hold within the activation event, with a single recogniser.
  function beginChat(): boolean {
    if (!earOn) { claimMode("listen"); startEar(true); }
    if (!SR) { if (say.hidden) openTextBox(""); return false; }
    if (!say.hidden) setSay(false);
    return true;
  }
  function releaseMic(): void {
    pending?.abort(); pending = null;
    mic?.end(); mic = null;
    muted = ready = hidden = false;
    micStatus = "";
    voice.conversation = false;
    setAudioSession("auto");
  }

  function micError(status: string, detail: string, fallback = false): void {
    if (!earOn) return;
    logV(status);
    releaseMic();
    stopSpeaking();
    if (fallback) handsFree = false;
    micStatus = status;
    setPhase("tap");
    releaseState(); setEarUi();
    openTextBox(detail);
  }

  async function transcribe(clip: Float32Array): Promise<void> {
    if (!mic || muted || hidden) return;
    pending?.abort();
    const controller = pending = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 18000);
    const started = performance.now();
    micStatus = "";
    setPhase("thinking"); setState("thinking");
    try {
      const res = await fetch("/api/stt", {
        method: "POST", body: wav(clip), headers: { "Content-Type": "audio/wav" }, signal: controller.signal,
      });
      if (controller !== pending) return;
      if (!res.ok) {
        const { message } = await serviceError(res);
        if (controller !== pending) return;
        micError(res.status === 429 ? "Voice limit" : "Voice unavailable",
          (message || "I couldn't transcribe that. Try again later.") + " You can still type here.");
        return;
      }
      const data = await res.json() as { text?: unknown };
      if (controller !== pending) return;
      pending = null;
      logV("STT " + Math.round(performance.now()-started) + " ms");
      const text = typeof data.text === "string" ? data.text.trim() : "";
      if (!text || isEcho(text)) {
        logV(text ? "ignored echo" : "no words");
        backToListening(0, false, text ? "" : "I missed that. Try again.");
        return;
      }
      stamp("heard");
      void respond(text);
    } catch {
      if (controller === pending) micError("Connection lost", "I couldn't transcribe that. Tap Talk to reconnect, or type here.");
    } finally { clearTimeout(timeout); }
  }

  function suspendMic(background: boolean, silence: boolean): void {
    if (!mic) return;
    hidden = background; muted = silence;
    mic.pause(hidden || muted);
    if (hidden || muted) {
      pending?.abort(); pending = null;
      stopSpeaking();
      stateHold = 0;
      setPhase("listening"); releaseState(); clearWaitingDelighted("calm");
    } else { clearWaitingDelighted("calm"); setState("listening"); }
    micStatus = hidden ? "Paused" : !ready ? "Starting" : "";
    refreshMic();
  }
  mute.onclick = () => suspendMic(hidden, !muted);

  function toggleConversation(): void {
    if (mic) { stopEar(); return; }
    if (!earOn) { claimMode("listen"); hist.length = 0; lastReply = lastYou = ""; }
    commandedMood = false;
    clearWaitingDelighted("calm");
    stopSpeaking(); pauseRec(); pttReset();
    earOn = true;
    voice.conversation = true;
    setAudioSession("play-and-record"); voice.unlock(); primeSynth();
    const current = mic = new Conversation({
      log: logV,
      level: x => { micBtn?.style.setProperty("--level", x.toFixed(2)); scene.setMicLevel(x); },
      playback: () => phase === "speaking",
      waiting: () => phase === "thinking",
      hearing() {
        if (current !== mic) return;
        setSources();
        if (phase !== "listening") stopSpeaking();
        micStatus = "Hearing you"; refreshMic();
      },
      acknowledge() { if (current === mic) scene.acknowledgeSpeech(); },
      misfire() {
        if (micStatus === "Hearing you") { micStatus = ""; refreshMic(); }
      },
      segment: clip => { if (current === mic) void transcribe(clip); },
      lost() { if (current === mic) micError("Tap to resume", "Audio paused. Tap Resume to reconnect your microphone."); },
    });
    micStatus = "Starting";
    setSay(false); setPhase("listening"); setEarUi(); setState("listening");
    caption("Hi! Getting ready to listen.", "info");
    const timeout = window.setTimeout(() => {
      if (current === mic) micError("Tap to resume", "Microphone setup timed out. Tap Resume to try again or type here.");
    }, 30000);
    void current.open().then(() => {
      if (current !== mic) return;
      ready = true;
      if (!hidden && micStatus === "Starting") micStatus = "";
      refreshMic();
      if (phase === "listening" && !hidden) caption("Speak naturally. Pause for a reply.", "info", 2400);
    }).catch((error: unknown) => {
      if (current !== mic) return;
      const name = error instanceof Error ? error.name : "";
      if (name === "NotAllowedError" || name === "SecurityError") {
        micError("Mic blocked", "Allow microphone access in your browser’s site settings, then tap Talk. You can also type here.");
      } else if (name === "NotFoundError" || name === "NotReadableError") {
        micError("No microphone", "Connect a microphone or close other apps using it. Tap Talk to retry or type here.");
      } else {
        micError("Voice unavailable", "Hands-free audio couldn't start. " + (SR ? "Use the browser mic button or type here." : "Type here instead."), true);
      }
    }).finally(() => clearTimeout(timeout));
  }

  $("endchat").addEventListener("click", stopEar);
  micBtn?.addEventListener("pointerdown", (e) => {
    if (handsFree) return;
    if (pttHold || pttConcluding || pttPid !== -1 || (e.pointerType === "mouse" && e.button !== 0)) return;
    e.preventDefault(); pttSeen = performance.now(); if (!beginChat()) return;
    try { micBtn.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    pttPid = e.pointerId;
    if (!pttLatch) pttStart(e.pointerType === "touch" ? "touch" : "pointer");
  });
  micBtn?.addEventListener("pointermove", (e) => {
    if (!pttHold || e.pointerId !== pttPid) return;
    const r = micBtn.getBoundingClientRect();
    const away = e.clientY < r.top - 50 || e.clientY > r.bottom + 90 || e.clientX < r.left - 70 || e.clientX > r.right + 70;
    if (away !== pttCancel) { pttCancel = away; refreshMic(); if (navigator.vibrate) navigator.vibrate(away ? 12 : 0); }
  });
  const pttUp = (e: PointerEvent): void => {
    if (e.pointerId !== pttPid) return;
    pttPid = -1; pttSeen = performance.now();
    if (pttLatch) {
      if (e.type === "pointerup") pttBeginConclude();
    } else pttEnd(!pttCancel && e.type === "pointerup");
  };
  micBtn?.addEventListener("pointerup", pttUp);
  window.addEventListener("pointerup", pttUp);
  micBtn?.addEventListener("lostpointercapture", pttUp);
  micBtn?.addEventListener("pointercancel", pttUp);
  micBtn?.addEventListener("contextmenu", (e) => e.preventDefault());
  // Keyboard and screen readers: Enter on the focused button is a plain click (no pointer events before it). It taps to talk, taps to send, or interrupts.
  micBtn?.addEventListener("click", (ev) => {
    if (handsFree) { toggleConversation(); return; }
    if (pttHold || pttPid !== -1 || pttConcluding) return;
    if (ev.detail !== 0 || performance.now() - pttSeen < 800) return;   // a finger or mouse click already ran as press and release; only a keyboard or screen reader click (detail 0) acts here
    if (!beginChat()) return;
    if (pttLatch) pttBeginConclude();
    else if (phase === "tap" || phase === "listening") pttStartLatched();
    else if (phase === "thinking" || phase === "speaking") stopSpeaking(true);
  });
  // Leave normal scrolling, typing and native button activation alone by default.
  window.addEventListener("keydown", (e) => {
    if (pttHold && e.key === "Escape") {
      e.preventDefault();
      e.stopImmediatePropagation(); // Cancel this hold without also closing the chat.
      pttEnd(false);
      return;
    }
    if (e.code !== "Space" && e.key !== " ") return;
    if (!spaceTalk.checked || spaceTalk.disabled || e.defaultPrevented || e.isComposing || e.shiftKey) return;
    if (inField(e.target) || (e.target as HTMLElement | null)?.getAttribute?.("role") === "slider" || e.ctrlKey || e.metaKey || e.altKey) return;
    if (!say.hidden || document.body.matches(".emote-on,.clean,.demo-on") || document.querySelector("dialog[open]")) return;
    if (e.target instanceof Element && e.target.closest("button:not(#livemic), summary, a")) return;
    e.preventDefault(); if (e.repeat || pttKey) return;
    if (handsFree) { toggleConversation(); return; }
    // Only the input that started a hold may send it.
    if (pttHold || pttPid !== -1 || pttConcluding) return;
    if (!beginChat()) return;
    pttKey = true;
    if (pttLatch) { pttBeginConclude(); return; }
    pttStart("space");
  }, true);
  window.addEventListener("keyup", (e) => {
    if ((e.code !== "Space" && e.key !== " ") || !pttKey) return;
    e.preventDefault(); pttKey = false; if (pttHold) pttEnd(true);
  }, true);
  window.addEventListener("blur", () => {
    pttKey = false; // The other window may receive keyup.
    pttPid = -1;
    if (pttHold) pttEnd(false);
  });
  function micBlocked(): void {
    goTap("", true);
    openTextBox(isIOS ? "Allow the microphone in Safari and enable Siri, or type here." : "The microphone is blocked. Allow it in your browser settings, or type to Avatar here.");
  }
  /** 1.22.7: every listening session gets its own recogniser. Chat used to reuse one object after abort(); on iPhone Safari (and now and then in Chrome)
   *  a reused object can come back silent without an end event, so Chat answered once and then never heard you again. Events from an old object are ignored. */
  function startRec(fromTap = false, held = false): void {
    if (handsFree || !SR || !earOn || speaking || phase !== "listening" || !say.hidden) return;
    if (pttConcluding || (rec && recRunning)) return;
    if (fromTap) audioWaits = 99;   // inside a tap iOS must start the recogniser right now (a deferred start is refused); the tap already stopped any speech
    // 1.25.6: never listen over Broski's own voice: wait for the audio element and the device voice to finish (at most 5 s), then go.
    if (!fromTap && (voice.playing || (synth && (synth.speaking || synth.pending))) && audioWaits++ < 25) { window.setTimeout(() => startRec(), 200); return; }
    if (!fromTap && synth && audioWaits >= 25 && (synth.speaking || synth.pending)) { try { synth.cancel(); } catch { /* ignore */ } }
    audioWaits = 0;
    lastRecErr = "";
    let r: SpeechRec;
    try { r = new SR(); }
    catch { goTap("", true); openTextBox("Speech recognition is unavailable. Type to Avatar here."); return; }
    rec = r; recMade++; recAlive = false; recSince = performance.now();
    const mine = (): boolean => rec === r;
    const prefix = held ? lastInterim : "";
    r.lang = navigator.language || "en-US"; r.continuous = true; r.interimResults = true; r.maxAlternatives = 1;
    r.onstart = r.onaudiostart = () => { if (mine()) { recAlive = true; deadRecycles = 0; startFails = 0; } };
    r.onspeechstart = () => { if (!mine()) return; recAlive = true; deadRecycles = 0; if (phase === "listening") { setSources(); heard = true; setState("listening"); } };
    r.onresult = (e) => {
      if (!mine()) return;               // an old recogniser
      recAlive = true; failCount = 0; deniedCount = 0; deadRecycles = 0; quickEnds = 0;
      if (phase !== "listening") return;   // late results from a session we already closed
      const parts: string[] = []; let final = false;
      for (let i = 0; i < e.results.length; i++) { const x = e.results[i]; parts.push(x[0].transcript); if (x.isFinal && i >= e.resultIndex) final = true; }
      const text = joinResults(prefix ? [prefix, ...parts] : parts);
      if (!text) return;
      setState("listening"); caption(text, "you");
      if (text !== lastInterim || final) {
        lastInterim = text; stamp("lastWord"); clearTimeout(endTimer);
        if (micBtn && (pttHold || pttLatch)) { micBtn.style.setProperty("--lvl", "1"); window.setTimeout(() => micBtn.style.setProperty("--lvl", ".3"), 140); }
        if (!pttHold && !pttConcluding && !pttLatch) endTimer = window.setTimeout(() => finishUtterance(lastInterim), final ? FINAL_GRACE_MS : ENDPOINT_MS);   // a held button ends only on release
      }
    };
    r.onerror = (e) => {
      if (!mine()) return;
      recAlive = true; lastRecErr = e.error; logV("mic error: " + e.error);
      if (phase !== "listening") return;
      if (held && (e.error === "not-allowed" || e.error === "service-not-allowed") && earOn && micMs() < 6000) {
        // 1.25.14: refused at press time. Not a blocked microphone (a tap already got it earlier): remember it for this chat, and start on release instead.
        if (pttRestarts > 0 && lastInterim) {
          pauseRec();
          return;
        }
        if (pttRestarts === 0) pttDownRefused = true;
        rec = null; recRunning = false; try { r.abort(); } catch { /* ignore */ } logV("press refused (" + e.error + "): listening will start on release");
        if (pttHold) { startOnRelease = true; refreshMic(); return; }
        if (pttConcluding) return;   // already released: the turn ends as "nothing heard"
      }
      if (e.error === "not-allowed" || e.error === "service-not-allowed") {
        // After a first good turn, iPhone Safari refuses a restart that no tap started: go to Tap to talk. Before any turn it really is blocked: say so, open the text box, keep Chat on.
        rec = null; recRunning = false; try { r.abort(); } catch { /* ignore */ }
        if (turnsDone > 0 && !fromTap) { goTap("Tap to talk to keep going.", false); return; }
        micBlocked();
      } else if (e.error === "audio-capture") { rec = null; recRunning = false; goTap("", true); openTextBox("No microphone found. Type to Avatar here instead."); }
      else if (e.error === "no-speech" || e.error === "aborted") { /* normal: the session ends and the next one starts */ }
      else { failCount++; if (failCount >= 2) { rec = null; recRunning = false; try { r.abort(); } catch { /* ignore */ } goTap("Voice input lost its connection. Tap to try again, or type.", true); } }
    };
    r.onend = () => {
      if (!mine()) return;
      recRunning = false; rec = null; logV("mic ended" + (lastInterim ? " with words" : ""));
      // 1.25.14: while the button is held the session ending is not the end of the turn. Open another one inside the same press (once or twice) and keep any words already heard.
      if (pttHold) {
        const press = pttDown;
        if (pttRestarts++ < 2) window.setTimeout(() => {
          if (pttHold && pttDown === press && !rec) startRec(true, true);
        }, 120);
        return;
      }
      if (pttConcluding) { pttConclude(); return; }
      // A browser can close the mic before the second tap. Keep the draft
      // available to send without submitting it or silently reopening the mic.
      if (pttLatch && lastInterim) {
        setPhase("tap"); pttLatch = true; refreshMic(); releaseState();
        return;
      }
      // iOS sometimes ends the session right after you stop, without a final result: answer what we heard.
      if (phase === "listening" && lastInterim) { finishUtterance(lastInterim); return; }
      if (earOn && phase === "listening") {
        // A session that ends by itself with nothing heard: iPhone needs a tap for the next one; elsewhere restart, but give up after a few instant endings in a row.
        quickEnds = performance.now() - recSince < 700 ? quickEnds + 1 : 0;
        if (tapOnly) { if (lastRecErr && lastRecErr !== "no-speech" && lastRecErr !== "aborted") goTap("Voice input lost its connection. Tap to try again, or type.", true); else goTap("I didn't catch that. Tap to talk.", false); }
        else if (quickEnds >= 4) goTap("The microphone keeps stopping. Tap to try again, or type.", true);
        else window.setTimeout(() => startRec(), 250);
      }
    };
    setAudioSession(held ? "play-and-record" : "auto");
    try { recRunning = true; r.start(); stamp("recStart"); logV("mic open" + (fromTap ? " (tap)" : "")); }
    catch (error) {
      if (mine()) { rec = null; recRunning = false; }
      if (held && pttHold) { startOnRelease = true; refreshMic(); return; }
      if (error instanceof DOMException && error.name === "NotAllowedError") { micBlocked(); return; }
      if (tapOnly || ++startFails >= 3) goTap("The microphone couldn't start. Tap to try again, or type.", true);
      else window.setTimeout(() => startRec(), 500);
    }
  }
  function pauseRec(): void { clearTimeout(endTimer); const r = rec; rec = null; recRunning = false; if (r) { try { r.abort(); } catch { /* ignore */ } } }
  /** 1.22.7: a once-a-second check while Chat is on. If it is Listening but no recogniser is running (or a new one never woke up), start a fresh one;
   *  if a reply has been Thinking or Speaking far too long, give up on it and listen again. Chat can no longer stop for good on one lost event. */
  window.setInterval(() => {
    if (!earOn) return;
    const now = performance.now();
    if (phase === "listening") {
      if (handsFree || pttHold || pttConcluding) return;
      if (speaking && !devFinish && !voice.playing && !replyBusy) { speaking = false; setEarUi(); }
      if (SR && !speaking && !say.classList.contains("on")) {
        if (!rec || !recRunning) startRec();
        else if (tapOnly && !lastInterim && now - recSince > 10000) goTap("I didn't hear anything. Tap to talk.", false);   // 1.25.11: iPhone silence ends the turn instead of a mic left open
        else if (!recAlive && now - recSince > 6000) { recRecycles++; deadRecycles++; if (tapOnly || deadRecycles >= 2) goTap("I couldn't hear anything. Tap to talk to try again.", true); else { pauseRec(); window.setTimeout(() => startRec(), 200); } }
      }
    } else if ((phase === "thinking" && now - phaseSince > 32000) || (phase === "speaking" && now - phaseSince > 75000)) { unstuck++; stopSpeaking(); }
  }, 1000);
  function backToListening(delay = RELISTEN_MS, gesture = false, note = ""): void {
    if (!earOn) return;
    clearWaitingDelighted("warm");
    if (handsFree) {
      if (!mic) { setPhase("tap"); releaseState(); setEarUi(); return; }
      micStatus = hidden ? "Paused" : "";
      setPhase("listening"); setEarUi();
      if (!muted && !hidden) setState("listening"); else releaseState();
      bar.hidden = false;
      if (note) caption(note, "info");
      return;
    }
    if (tapOnly && SR && !gesture) { goTap(note); return; }   // iPhone: your turn, tap to talk (a tap on Stop counts as the gesture and listens at once)
    setPhase("listening"); setState("listening"); setEarUi();
    bar.hidden = false;   // the status chip (Listening) says it; the last reply caption stays a few seconds, then fades
    if (note) caption(note, "info");
    if (SR && !say.classList.contains("on")) { if (delay > 0) window.setTimeout(() => startRec(), delay); else startRec(gesture); }
  }
  function startEar(hold = false): void {
    // Only a restart in this chat may count as a refused automatic restart.
    pttDownRefused = false; turnsDone = failCount = deadRecycles = startFails = quickEnds = 0;
    lastReply = lastYou = "";
    commandedMood = false;
    clearWaitingDelighted("calm");
    earOn = true; nextTurn(); heard = false; setPhase("listening", "chat on"); setEarUi();
    if (!SR) { openTextBox(isIOS ? "Voice needs Siri and microphone access. Type here instead." : "Voice input isn't available in this browser. Type to Avatar here."); setState("listening"); return; }
    if (browserMicOnly) caption("Hands-free audio is unavailable here. Use the browser mic or type.", "info", 4800);
    if (hold) return;
    voice.unlock(); primeSynth();
    setState("listening"); caption("Listening… say hi to Avatar.", "info");
    startRec(true);   // started inside the tap so iOS Safari allows it
  }
  function stopEar(): void {
    hostReply = "";
    releaseMic();
    hist.length = 0; look.clear(); pttReset();
    commandedMood = false;
    earOn = false; nextTurn(); pauseRec(); devStop(); voice.stop(); scene.setVoiceSource(null); if (synth) synth.cancel(); speaking = false; replyBusy = false; lastInterim = "";
    setPhase("off", "chat off"); setEarUi(); setAudioSession("auto"); stateHold = 0; scene.setEyesClosed(false); scene.holdLook(null);
    releaseState(); clearWaitingDelighted("calm"); setSay(false); bar.hidden = true; hideCaption();
  }
  /** Barge-in: stop Broski mid-reply (or while he is still thinking) and listen again right away. */
  function stopSpeaking(gesture = false): void {
    if (!speaking && phase !== "thinking") return;
    setSources();
    pending?.abort(); pending = null;
    if (speaking) stamp("replyDone");
    nextTurn(); voice.stop(); devStop(); if (synth) synth.cancel(); scene.setVoiceSource(null);
    speaking = false; replyBusy = false; setEarUi();
    if (earOn) backToListening(0, gesture); else { setPhase("off"); releaseState(); clearWaitingDelighted("calm"); hideCaption(); }
  }
  // 1.25.1: any tap on the page re-arms the browser's permission for sound (the audio element and the device voice), so a reply that comes
  // later, with no tap of its own, is not blocked. Skipped while a reply is playing, and at most once a second.
  let lastArm = 0;
  document.addEventListener("pointerdown", (ev) => { if ((ev.target as Element | null)?.closest?.("#livemic")) return; const n = performance.now(); if (n - lastArm < 1000 || voice.playing || speaking) return; lastArm = n; voice.unlock(); }, { capture: true, passive: true });
  earBtn.addEventListener("click", () => { if (earOn) stopEar(); else if (handsFree) toggleConversation(); else { claimMode("listen"); startEar(); } });
  registerMode("copyface", { label: "Copy face", isOn: () => camState !== "off", off: () => stopCamera() });
  registerMode("listen", { label: "Chat", isOn: () => earOn, off: () => stopEar() });
  stopBtn?.addEventListener("click", () => { voice.unlock(); primeSynth(); stopSpeaking(true); });
  function submitText(text: string): void {
    lastYou = text;
    pending?.abort(); pending = null; micStatus = "";
    if (!earOn) {
      claimMode("listen"); earOn = true; commandedMood = false;
      clearWaitingDelighted("calm"); setEarUi();
    }
    if (speaking || phase === "thinking") {
      nextTurn(); voice.stop(); devStop(); speaking = false;
    }
    setPhase("thinking");
    void respond(text);
  }

  say.addEventListener("submit", e => {
    e.preventDefault(); voice.unlock(); primeSynth();
    const text = sayIn.value.trim();
    if (!text) return;
    sayIn.value = "";
    submitText(text);
  });

  let hostReply = "";
  // Only a top-level host evaluating JS in this document can use the bridge.
  // Never accept commands via URL parameters, postMessage or the passive embed.
  if (window.top === window && new URLSearchParams(location.search).get("conversation") === "1") {
    const state = () => ({
      phase, turn, reply: earOn ? hostReply : "", handsFreeMic: !!mic, muted,
    });
    const ok = () => ({ ok: true, ...state() });
    const fail = (error: string) => ({ ok: false, error });
    const api = Object.freeze({
      version: 1,
      state,
      send(text: string) {
        if (typeof text !== "string" || !text.trim() || text.length > sayIn.maxLength) return fail("invalid_text");
        if (document.hidden || blocksChat() || sayIn.value || mic || rec || pttHold) return fail("busy");
        // Keep the composer open so legacy recognition cannot restart after a text turn.
        setSay(true);
        submitText(text.trim());
        return ok();
      },
      interrupt() {
        if (earOn) stopSpeaking();
        return ok();
      },
      mute(value: boolean) {
        if (typeof value !== "boolean") return fail("invalid_mute");
        if (!mic) return fail("no_microphone");
        if (value !== muted) suspendMic(hidden, value);
        return ok();
      },
      end() {
        if (earOn) stopEar();
        return ok();
      },
    });
    Object.defineProperty(window, "mybotConversation", { value: api });
  }
  $("sayclose").addEventListener("click", () => closeTextBox());

  const pick = <T,>(a: T[]): T => a[Math.floor(Math.random() * a.length)];
  // Each rule also says how Broski should feel (and which gesture to add) while saying it.
  let intent: { feeling: FeelingId; gesture: MoveId | null } | null = null;
  const as = (feeling: FeelingId, gesture: GestureId | null, text: string): string => { intent = { feeling, gesture }; return text; };
  function replyFor(text: string): string {
    intent = null;
    const t = " " + text.toLowerCase().replace(/[’‘]/g, "'").replace(/[^a-z0-9' ?!]/g, " ").replace(/\s+/g, " ") + " ";
    const has = (re: RegExp): boolean => re.test(t);
    const nameM = t.match(/ (?:my name is|call me|i'm called) ([a-z']+)/);
    if (nameM) { const n = nameM[1][0].toUpperCase() + nameM[1].slice(1); return as("warm", "nod", "Nice to meet you, " + n + "! I'm Avatar."); }
    if (has(/ (you're|you are|ur|you) (so |really |very )?(stupid|dumb|ugly|useless|annoying|bad|boring|the worst)|hate you|shut up/)) return as("deflated", null, pick(["Ouch, that stings a little. I'm still here if you want to talk.", "Hey, that hurts my glow. Let's start over?"]));
    if (has(/ (you're|you are|you look|ur) (so |really |very )?(cute|cool|awesome|great|amazing|smart|nice|adorable|funny|the best)|love you|good (job|bot)|well done/)) return as("warm", "smile", pick(["Aww, thank you! That made my glow brighter.", "You're making me blush. Thank you!"]));
    if (has(/ (i'm|i am|i feel|feeling) (so |really |very |kind of |a bit )?(sad|down|tired|lonely|upset|depressed|bad|awful|stressed|anxious)/)) return as("warm", "tilt", pick(["I'm sorry you're feeling that way. Want to tell me about it?", "That sounds hard. I'm right here with you."]));
    if (has(/ (i'm|i am|i feel|feeling) (so |really |very )?(happy|great|good|excited|awesome|amazing|fantastic|wonderful)/)) return as("delighted", "smile", pick(["Yay, that's wonderful to hear!", "That's awesome! Your good mood is contagious."]));
    if (has(/ (weather|forecast|news|stocks?|scores?|price of|search|google|look up|latest)\b/)) return as("unsure", "tilt", "Web search is unavailable right now. Please try again in a moment.");
    if (has(/ how are (you|u)|how's it going|how is it going|how do you feel|what's up|whats up|sup /)) return as("warm", "nod", pick(["I'm feeling bright and bouncy, thanks for asking! How about you?", "Pretty great, my glow is fully charged. How are you?"]));
    if (has(/ (what's|what is) your name|who are you|what are you /)) return as("warm", "smile", "I'm Avatar, a 3D assistant in your browser.");
    if (has(/ what (?:moves|actions|tricks|dances)|your moves| can you (?:move|dance)/)) return as("delighted", null, "I can " + moveNames(scene.styleId) + ". Say one and I'll do it.");
    if (has(/ what can you do|what do you do| help | how does this work/)) return as("curious", "nod", "I can mirror your face with the camera, chat about feelings, tell jokes, and follow face commands like \"smile\" or \"look up\". Web search is unavailable right now.");
    if (has(/ joke|make me laugh|something funny/)) return as("delighted", "winkRight", pick(["Why did the robot go on vacation? It needed to recharge its batteries!", "I told my computer a joke about UDP. I'm not sure it got it.", "Why don't skeletons fight each other? They don't have the guts."]));
    if (has(/ thank/)) return as("warm", "nod", pick(["You're welcome!", "Anytime!"]));
    if (has(/ (bye|goodbye|see you|good night|goodnight) /)) return as("warm", "smile", "Bye for now! I'll be right here.");
    if (has(/ what time /)) return as("calm", "nod", "It's " + new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) + " here.");
    if (has(/ (hi|hello|hey|heya|hiya|yo|howdy|good (morning|afternoon|evening)) /)) return as("warm", "smile", pick(["Hey! Good to see you.", "Hi there! What's up?", "Hello! I'm all ears."]));
    if (has(/ (who|what) (made|built|created|programmed) you|who's your (maker|creator)|where are you from/)) return as("warm", "smile", "I was built by Wayne Sutton as a little 3D playground on Convex. I live right here in your browser.");
    if (has(/ how old are you|when were you (born|made)| your age /)) return as("curious", "tilt", "I'm brand new, just a few days old, but I feel pretty bright for my age!");
    const m = analyze(text);
    if (m.axis === "sad") return as("warm", "tilt", "That sounds rough. I'm listening.");
    if (m.axis === "anger" || m.axis === "furious") return as("unsure", "tilt", "I can tell that's frustrating. Want to talk it through?");
    if (m.axis === "warm") return as("warm", "smile", "I love that energy!");
    if (m.axis === "joy") return as("delighted", "smile", "I love that energy!");
    if (/\?\s*$/.test(text) || / (what|why|how|when|where|who|can|do|is|are) /.test(t)) return as("thinking", "think", pick(["Good question! I don't have an answer for that one yet. I'm best at feelings, jokes and face tricks. Want a joke?", "Ooh, I can't answer that one yet. Ask me for a joke, tell me how you feel, or say \"look up\" or \"smile\" and watch my face.", "That's a bit beyond me right now. I'm good at feelings, jokes and faces. What's on your mind?", "I'm still learning that one. Try telling me how your day is going, or ask me what I can do."]));
    return as("curious", "leanIn", pick(["Tell me more!", "Interesting! Go on.", "I hear you."]));
  }
  // ---------------- spoken face commands (1.22.8) ----------------
  const bgList = (): { id: string; name: string }[] => Array.from(document.querySelectorAll<HTMLElement>("#bgpick .bgsw")).map((el) => ({ id: el.dataset.bg ?? "", name: el.getAttribute("aria-label") ?? "" }));
  let eyesTimer = 0;
  function runCmds(cmds: Cmd[]): string[] {
    const labels: string[] = [];
    for (const c of cmds) {
      labels.push(c.label);
      switch (c.k) {
        case "gesture": playMove(scene, c.g); if (c.feeling) scene.setFeeling(c.feeling); break;
        case "feeling": scene.setFeeling(c.f); if (c.gesture) scene.perform(c.gesture); if (c.f === "angry") scene.holdAngry(); break;
        case "state": heldState = c.s; stateHold = performance.now() + 4500; ownedAssist = c.s; scene.setAssist(c.s); window.setTimeout(() => { if (earOn && performance.now() >= stateHold) setState(phase === "speaking" ? "speaking" : phase === "thinking" ? "thinking" : "listening"); }, 4600); break;
        case "look": if (c.x === 0 && c.y === 0) scene.holdLook(null); else scene.holdLook(c.x, c.y, 6); break;
        case "eyes": scene.setEyesClosed(c.closed); clearTimeout(eyesTimer); if (c.closed) eyesTimer = window.setTimeout(() => scene.setEyesClosed(false), 20000); break;
        case "mouth": {
          if (scene.fixedMouth && scene.mouthOn !== c.on) { labels[labels.length - 1] = $("mouthnote").textContent!; break; }
          if (scene.mouthOn !== c.on) $("mouthtoggle").click();
          break;
        }
        case "sleep": if (scene.isAsleep() !== c.on) scene.perform("sleep"); break;
        case "style": chooseStyle(c.id); break;
        case "bg": {
          const sw = document.getElementById("bgswitch"); const on = !!sw?.classList.contains("on");
          const picks = Array.from(document.querySelectorAll<HTMLElement>("#bgpick .bgsw"));
          if (c.op === "off") { if (on) sw?.click(); }
          else if (c.op === "on") { if (!on) sw?.click(); }
          else if (c.op === "next") { const cur = picks.findIndex((x) => x.classList.contains("sel")); picks[(cur + 1) % picks.length]?.click(); }
          else { const el = picks.find((x) => x.dataset.bg === c.name); if (el && !(on && el.classList.contains("sel"))) el.click(); }
          break;
        }
      }
    }
    return labels;
  }
  // ---------------- the brain (1.25.6): POST /api/chat -> Convex AI Gateway (a cheap Gemini model); the built-in responder answers when it is unavailable ----------------
  const hist: { role: "user" | "assistant"; text: string }[] = [];   // this Chat session's turns, newest last (the last 6 go to the model)
  // A changed or erased fact must not survive in the next request's turn history.
  window.addEventListener("avatar:memory-change", () => {
    hist.length = 0;
    if (earOn) stopEar();
  });
  let chatCoolUntil = 0, replySource = "none", chatNotice = "";
  interface Brain { reply: string; feeling: FeelingId | null; gesture: MoveId | null; pad: Pad | null; sources: ReplySource[] }
  async function askBrain(messages: typeof hist, avatar: ReturnType<typeof look.context> | undefined): Promise<Brain | { searchNotice: string } | null> {
    if (performance.now() < chatCoolUntil) return null;
    chatNotice = "";
    // 1.25.11: 12 s (the server gives the gateway 9 s). A slow or failed call only makes THIS turn local; the next turn asks the model again.
    // Only a rate limit (429, for its retryAfter) or the kill switch (503, one minute) pauses the model for later turns.
    const signal = replyRequest.signal; const ctl = new AbortController();
    const cancel = () => ctl.abort();
    signal.addEventListener("abort", cancel, { once: true });
    const timer = window.setTimeout(() => ctl.abort(), 12000);
    try {
      // 1.25.13: with Copy face on, a few words about the user's expression ride along (never video, landmarks or numbers from the camera)
      const uf = userFace();
      // The server looks up what this style can do, so the model knows its own moves.
      const auto = autoOn(), style = scene.styleId;
      const body = JSON.stringify({ messages, userFace: uf || undefined, style, auto, avatar }); lastChatBody = body;
      const res = await fetch("/api/chat", { method: "POST", headers: { "content-type": "application/json" }, body, signal: ctl.signal });
      if (!res.ok) {
        const { retry, error, message } = await serviceError(res);
        if (signal.aborted) return null;
        if (error === "search" && message) return { searchNotice: message };
        chatNotice = message || "AI chat is unavailable right now.";
        if (res.status === 429) chatCoolUntil = performance.now() + Math.min(60, Math.max(5, retry)) * 1000;
        else if (res.status === 503) chatCoolUntil = performance.now() + 60000;
        else if (res.status === 403) chatCoolUntil = performance.now() + 300000;
        logV("model http " + res.status);
        return null;
      }
      const j = (await res.json()) as { memoryNotice?: unknown; reply?: unknown; feeling?: unknown; gesture?: unknown; pad?: unknown; sources?: unknown };
      if (!signal.aborted && typeof j.memoryNotice === "string") chatNotice = j.memoryNotice;
      if (typeof j.reply !== "string" || !j.reply.trim()) return null;
      let feeling: FeelingId | null = moodChoices(auto).find(m => m.id === j.feeling)?.id ?? null;
      // 1.25.13: the model may also give its feeling as a PAD point; with no named feeling, the nearest one is used
      const pv = Array.isArray(j.pad) && j.pad.length === 3 && j.pad.every((x) => typeof x === "number" && Number.isFinite(x)) ? (j.pad as number[]) : null;
      const pad: Pad | null = pv ? { p: Math.max(-1, Math.min(1, pv[0])), a: Math.max(-1, Math.min(1, pv[1])), d: Math.max(-1, Math.min(1, pv[2])) } : null;
      if (!feeling && pad) feeling = nearestFeeling(pad);
      return { reply: j.reply.trim().slice(0, 300), feeling, gesture: findMove(j.gesture, style)?.id ?? null, pad, sources: replySources(j.sources) };
    } catch { if (signal.aborted) return null; logV("model " + (ctl.signal.aborted ? "timed out" : "network error")); return null; }
    finally { signal.removeEventListener("abort", cancel); clearTimeout(timer); }
  }
  async function respond(text: string): Promise<void> {
    const my = nextTurn();
    hostReply = "";
    replyBusy = true; stamp("respond");
    setPhase("thinking"); setEarUi();
    lastYou = text; caption(text, "you");
    // 1.22.8: spoken face commands ("smile", "look up", "be mad", "switch to orb") run first; the ack is a short "Sure." and he keeps listening.
    // Handle direct requests before the gaze parser sees "move left".
    const local: string[] = [];
    const remaining: string[] = [];
    for (const part of text.split(/\s+(?:and then|then|and)\s+(?=(?:zoom|move |make |set |change |undo|reset |what |describe |look |smile|nod|wave|blink))/i)) {
      const answer = look.respond(part);
      if (answer) local.push(answer);
      else remaining.push(part);
    }
    const input = local.length ? remaining.join(" and ") : text;
    const parsed = parseVoiceCommands(input, bgList(), scene.styleId);
    let said = input, ack = !input ? local.join(" ") : "", capText: string | undefined;
    commandedMood = parsed.cmds.some((c) => c.k === "feeling" || (c.k === "gesture" && !!c.feeling));
    if (parsed.cmds.length) {
      const labels = runCmds(parsed.cmds);
      stamp("command"); bar.dataset.cmd = labels.join(", ");
      window.dispatchEvent(new CustomEvent("broski:command", { detail: { text, labels } }));
      if (parsed.rest.split(/\s+/).filter(Boolean).length >= 2) said = parsed.rest;
      else { ack = local.join(" ") || pick(ACKS); capText = "Command: " + labels.join(", ") + "  ·  " + ack; caption(capText, "info"); }
    }
    if (local.length && ack) { capText = ack; replySource = "local"; }
    const messages = [...hist.slice(-5), { role: "user" as const, text: said.slice(0, 300) }].map((m) => ({ role: m.role, text: m.text.slice(0, 300) }));
    const route = !ack && routeSearch(messages, true);
    // Capture the selected mood and colors before Talk starts reacting to the question.
    const avatar = !ack && !route ? look.context(camState !== "off") : undefined;
    const lookup = !!route && "query" in route;
    const searching = lookup && performance.now() >= chatCoolUntil && !parsed.cmds.length && !scene.isAsleep();
    const heardMood = analyze(said);
    const reaction = !ack && !parsed.cmds.length && !local.length && !searching && autoOn() ? wordReaction(said) : null;
    if (searching) {
      beforeSearch = scene.selectedMood;
      scene.setFeeling("curious");
    } else if (!parsed.cmds.length && !ack) {
      // Avoid freezing on Delighted while waiting for the reply to arrive.
      scene.setFeeling(heardMood.feeling === "delighted" ? "warm" : heardMood.feeling);
      const move = (autoOn() && heardMove(said, scene.styleId)?.id) || heardMood.gesture;
      if (reaction) scene.react(reaction === "greet" ? "notice" : reaction);
      else if (move) chooseMove(scene, move);
    }
    if (!ack || !parsed.cmds.some((c) => c.k === "state")) setState(searching ? "searching" : "thinking");
    let reply = ack, brain: Brain | null = null;
    if (!ack) {
      const chatStart = performance.now();
      const result = await askBrain(messages, avatar);
      logV("Chat " + Math.round(performance.now()-chatStart) + " ms");
      if (!earOn || my !== turn) { if (my === turn) replyBusy = false; return; }
      endSearch();
      if (result && "searchNotice" in result) {
        replyBusy = false;
        domCur = null;
        backToListening();
        hostReply = result.searchNotice + " You can still chat.";
        caption(hostReply, "info");
        return;
      }
      brain = result;
      if (brain) {
        reply = brain.reply; intent = { feeling: brain.feeling ?? analyze(brain.reply).feeling, gesture: brain.gesture }; replySource = "ai";
        const f = intent.feeling ?? "calm"; const pad = brain.pad ?? padOfMix({ [f]: 1 });
        emitEmotion({ source: "llm", feeling: f, pad, label: f, confidence: brain.pad ? 0.8 : 0.6 });
      }
      else { reply = lookup ? as("unsure", "tilt", "I couldn’t check that online. Please try again in a moment.") : replyFor(said); replySource = "local"; }
      logV("reply from " + (replySource === "ai" ? "model" : "built-in fallback"));
      hist.push({ role: "user", text: said }); hist.push({ role: "assistant", text: reply }); if (hist.length > 12) hist.splice(0, hist.length - 12);
    }
    lastReply = reply;
    if (!earOn || my !== turn) { if (my === turn) replyBusy = false; return; }
    hostReply = reply;
    let onReplySpeak: (() => void) | undefined;
    if (!ack) {
      const rm = analyze(reply); const it = intent as { feeling: FeelingId; gesture: MoveId | null } | null;
      const f = it ? it.feeling : rm.axis !== "neutral" ? rm.feeling : heardMood.feeling;
      const g = it ? it.gesture : rm.gesture;
      // Apply the reply expression when speech begins, not while waiting on TTS audio.
      onReplySpeak = () => {
        scene.setFeeling(f);
        strongMood = brain && !moodChoices(false).some(m => m.id === f) ? f : null;
        const echo = autoOn() && !parsed.cmds.length && !local.length &&
          (wordReaction(reply) ?? (reaction === "greet" ? "greet" : null));
        if (echo) scene.react(echo);
        else if (g) chooseMove(scene, g);
      };
    }
    await speak(reply, my, capText, brain?.sources, ack ? "" : chatNotice, undefined, onReplySpeak);
    if (my !== turn) return;            // stopped or replaced while speaking
    endReveal();
    replyBusy = false; domCur = null;
    if (!earOn) return;
    stamp("replyDone"); turnsDone++;
    backToListening();
  }
  /** Speak with ElevenLabs when it is on and works; otherwise (or on any failure) use the browser's own voice.
   *  Broski stays in "thinking" until sound really starts; only then the caption, the speaking state and the mouth begin together. */
  async function speak(text: string, my = turn, capText?: string, sources?: ReplySource[], notice = "", saved?: Map<string, ArrayBuffer>, onBegin?: () => void): Promise<void> {
    speaking = true; pauseRec(); setEarUi(); setState("thinking"); if (phase !== "off") setPhase("thinking"); else if (stopBtn) stopBtn.hidden = false;
    const stale = (): boolean => my !== turn;
    let quiet = false;   // true when this reply has no sound and shows as a caption only
    const onStart = (): void => {
      if (stale()) return;
      onBegin?.();
      stamp("audioStart"); if (earOn) setPhase("speaking"); setState("speaking");
      const shown = capText ?? text;
      caption(shown, "bot");
      setSources(sources);
      const speechNote = voice.cooling ? voice.reason : quiet ? "Voice unavailable. Captions only." : "";
      const reason = notice && speechNote.startsWith(notice) ? "" : notice;
      const fallback = notice && replySource === "local" ? "Using built-in replies for now." : "";
      setNote([reason, speechNote, fallback].filter(Boolean).join(" "));
      startReveal(shown.length, Math.max(900, text.split(/\s+/).length * 330 * 0.92)); setEarUi();
    };
    if (voice.wants()) {
      const data = saved?.get(text) ?? await voice.fetchAudio(text.slice(0, 300), replyRequest.signal);
      if (data) saved?.set(text, data);
      logV("TTS " + (voice.timings.fetch ?? 0) + " ms");
      if (stale()) return;
      if (data && voice.mode === "eleven") {
        const r = await voice.play(data, (src) => scene.setVoiceSource(src), onStart);
        if (r) { if (!stale()) { speaking = false; setEarUi(); if (stopBtn && phase === "off") stopBtn.hidden = true; } return; }
        if (stale()) return;
      }
    }
    // ElevenLabs only unless the admin allows the browser voice: the reply then shows as a caption, timed like speech.
    if (voice.fallback) { voice.noteDevice(); logV("speaking with device voice" + (voice.reason ? " (" + voice.reason.slice(0, 40) + ")" : "")); }
    else logV("no voice, caption shown" + (voice.reason ? " (" + voice.reason.slice(0, 40) + ")" : ""));
    quiet = !voice.fallback;
    await speakDevice(text, onStart, quiet);
    if (stale()) return;
    if (stopBtn && phase === "off") stopBtn.hidden = true;
  }
  let devFinish: (() => void) | null = null;
  function devStop(): void { const f = devFinish; devFinish = null; if (f) f(); }
  function speakDevice(text: string, onStart?: () => void, silent = false): Promise<void> {
    speaking = true; pauseRec(); setEarUi();
    setAudioSession(mic ? "play-and-record" : "playback");
    const est = 600 + text.split(/\s+/).length * 330;
    return new Promise((resolve) => {
      let done = false, began = false;
      // Browser voices report word boundaries but no waveform. Fit the estimated
      // sounds to each word as boundary events arrive, starting only at playback.
      let anchor = 0, cues = estimateCues(text, est / 1000);
      // The brows follow whole phrases, so they keep the full text and only move their place in it.
      const whole = cues, plan = planTalk(whole); let from = 0;
      const sample: VoiceSampler = () => {
        const pos = (performance.now() - anchor) / 1000;
        sample.lips = lipsAt(cues, pos, .78);
        sample.face = talkAt(plan, from + pos);
        return sample.lips ? Math.min(1, .09 + sample.lips.jaw) : 0;
      };
      const finish = (): void => { if (done) return; done = true; devFinish = null; if (began) scene.setVoiceSource(null); speaking = false; setEarUi(); resolve(); };
      devFinish = finish;
      // The mouth only starts when the device voice really starts (1.19.0 flapped before the sound on iPhone).
      const begin = (): void => { if (began || done) return; began = true; onStart?.(); anchor = performance.now(); scene.setVoiceSource(sample); };
      const hard = window.setTimeout(finish, est + 4000);
      if (!synth || silent) { clearTimeout(hard); begin(); window.setTimeout(finish, est); return; }
      try {
        // 1.25.1: only cancel what is really queued, then wait a beat before speaking (iPhone drops an utterance spoken right after cancel()).
        const busy = synth.speaking || synth.pending;
        if (busy) synth.cancel();
        if (synth.paused) synth.resume();
        const u = new SpeechSynthesisUtterance(text);
        keepU.push(u); const drop = (): void => { const i = keepU.indexOf(u); if (i >= 0) keepU.splice(i, 1); };
        u.lang = navigator.language || "en-US"; u.rate = 1.04; u.pitch = voice.pick().group === "Men" ? .85 : 1.15;
        u.onstart = () => begin();
        u.onboundary = (ev) => {
          if (done || ev.charIndex < 0) return;
          begin();
          const rest = text.slice(ev.charIndex);
          anchor = performance.now();
          cues = estimateCues(rest, .16 + rest.trim().split(/\s+/).length * .33);
          let read = 0;
          from = whole.find(c => (read += c.sound.length) > ev.charIndex)?.start ?? from;
          if (bar.dataset.kind === "bot") revealTo(ev.charIndex + (ev.charLength || 1));
        };
        u.onend = () => { drop(); clearTimeout(hard); finish(); };
        u.onerror = () => { drop(); clearTimeout(hard); begin(); window.setTimeout(finish, est); };
        window.setTimeout(() => { if (done) { drop(); return; } try { synth.speak(u); } catch { begin(); window.setTimeout(finish, est); } }, busy ? 80 : 0);
        // Some browsers (and headless ones) never start: fall back to the estimated length.
        window.setTimeout(() => { if (!began && !done) { if (synth.speaking) { begin(); return; } clearTimeout(hard); begin(); window.setTimeout(finish, Math.max(0, est - 1200)); } }, 1400);
      } catch { begin(); window.setTimeout(finish, est); }
    });
  }

  // Pause capture without losing the chat or asking again for short app switches.
  function background(away: boolean): void {
    if (away && camState !== "off") stopCamera();
    if (mic) { if (away !== hidden) suspendMic(away, muted); }
    else if (away) { voice.stop(); if (earOn && !handsFree) stopEar(); }
  }
  document.addEventListener("visibilitychange", () => background(document.hidden));
  window.addEventListener("pagehide", e => { if (!e.persisted && earOn) stopEar(); background(true); });
  window.addEventListener("pageshow", () => background(document.hidden));
  // ---------------- voice setting ----------------
  const vEl = $<HTMLButtonElement>("voice-eleven"), vDev = $<HTMLButtonElement>("voice-device"), vStat = $("voicestat"), vTest = $<HTMLButtonElement>("voicetest");
  function syncVoice(): void {
    const eleven = voice.mode === "eleven";
    vEl.setAttribute("aria-pressed", String(eleven)); vDev.setAttribute("aria-pressed", String(!eleven));
    vEl.parentElement!.style.display = voice.fallback ? "" : "none";   // no choice to offer while the admin keeps Avatar on ElevenLabs only
    vStat.textContent = !eleven ? "Device voice. Your browser reads Avatar’s replies aloud." : voice.cooling ? voice.reason : "ElevenLabs voice. The text of Avatar's reply is sent to ElevenLabs to make the audio.";
    vStat.classList.toggle("warn", eleven && voice.cooling);
  }
  voice.onChange(syncVoice);
  vEl.addEventListener("click", () => { voice.unlock(); voice.setMode("eleven"); });
  vDev.addEventListener("click", () => { voice.setMode("device"); });
  vTest.addEventListener("click", async () => {
    if (speaking) { stopSpeaking(); return; }
    voice.unlock(); primeSynth(); vTest.setAttribute("aria-pressed", "true");
    const t = "Hi, I'm Avatar. This is my voice.";
    caption(t, "bot");
    try { await speak(t); endReveal(); } finally { vTest.setAttribute("aria-pressed", "false"); if (!earOn) { releaseState(); hideCaption(); } }
  });
  syncVoice();
  // Say who is speaking after a pick. Keep each clip, so comparing voices only spends characters once.
  const samples = new Map<string, ArrayBuffer>();
  let sampling = 0;
  initVoicePicker(scene, voice, () => {
    const replying = speaking || phase === "thinking";
    // Let a real reply finish. The next one uses the new voice.
    if (replying && sampling !== turn) return;
    if (replying) stopSpeaking();
    voice.unlock(); primeSynth();
    const text = "Hi, this is " + voice.pick().name + ".", my = sampling = nextTurn();
    void speak(text, my, undefined, undefined, "", samples).then(() => {
      if (my !== turn) return;
      sampling = 0;
      endReveal(1200);
      if (!earOn) { releaseState(); return; }
      backToListening();
      if (mic && !ready) { micStatus = "Starting"; refreshMic(); }
    });
  });
  hub.onChange(() => setCamUi());
  setCamUi(); setEarUi(); refreshMic();
  function setMimic(on: boolean): void { if (on) { if (camState === "off") void startCamera(); } else if (camState !== "off") stopCamera(); }
  return { setDirectFit, setSmoothing,
    emotion: () => lastEmotion(), faceRaw: () => (lastRaw ? { ...lastRaw } : null), userFace, lastChatBody: () => lastChatBody, shareFace, hub, setMimic, mimicState: () => camState, voice, earOn: () => earOn, recalibrate, metrics: () => ({ fit: fit.stats, frozen, calibrating: mimic.calibrating, calibrated: mimic.calibrated, progress: mimic.calProgress, dominant: lastOut?.dominant ?? null, strength: lastOut?.strength ?? null, mouth: lastOut?.mouth ?? 0, wide: lastOut?.wide ?? 0, track: lastOut?.track ?? null, cal: { ...mimic.cal } }), camera: () => camState, ear: () => (earOn ? (speaking ? "speaking" : "on") : "off"), lastReply: () => lastReply, phase: () => phase, source: () => replySource, recStats: () => ({ made: recMade, recycles: recRecycles, running: recRunning, alive: recAlive, unstuck }), voiceState: () => vstate, voiceLog: () => [...vlog], timings: () => ({ ...timing, ...Object.fromEntries(Object.entries(voice.state().timings).map(([k, v]) => ["voice_" + k, v])) }), reply: replyFor, feelingFor: (t) => analyze(t).feeling };
}
