// 1.27.0: Live peer-to-peer Avatar Call Rooms (standard Call mode + iPhone Duo hologram mode + side-by-side Split view).
// Voice audio travels over WebRTC MediaStream; avatar look, moods, gestures and 30 calibrated Copy face weights
// travel over a lightweight RTCDataChannel. Convex (/api/call/*) handles only the initial SDP/ICE handshake.
import { BroskiScene, STYLES } from "./engine";
import type { FeelingId, StyleId } from "./engine";
import type { CamHub, FLResult } from "./camhub";
import { Mimic, RAW_KEYS, alignFace, lipGap, type CameraSample } from "./mimic";
import { claimMode, registerMode, toast } from "./modes";
import { applyLookSnapshot, serializeLook } from "./share-look";
import { createCallVisi } from "./call-visi";
import { encodePerson } from "./person-params";
import { silaParams } from "./sila";
import { twoxParams } from "./twox";
import { setAudioSession } from "./voice";
import { findMove, movesFor, type MoveId } from "../shared/moves";
import { autoOn, playMove } from "./moves";
import { CallEar, CallReactions } from "./call-auto";
import { isReaction, type Reaction } from "./reaction";

export interface DuoBridge {
  view: { active: boolean };
  setActive(on: boolean): void;
  setEye(mode: "camera" | "drag"): void;
  state(): { active: boolean; eyeMode: "camera" | "drag" | "drift"; layout: string };
}

export interface CallHooks {
  styles: StyleId[];
  duo: DuoBridge;
  shareVisi: () => ((params: URLSearchParams) => void) | undefined;
  openLookEditor: () => void;
  closePanel: () => void;
  sync: () => void;
}

export type ViewTarget = "me" | "peer" | "split";

export interface CallDebug {
  state: () => {
    phase: CallPhase;
    roomId: string | null;
    role: Role | null;
    viewTarget: ViewTarget;
    duo: boolean;
    uiHidden: boolean;
    drawerOpen: boolean;
    micMuted: boolean;
    peerMuted: boolean;
    faceOn: boolean;
    peerConnected: boolean;
    attempt: number;
    peerLook: string | null;
    myLook: string;
    transport: "convex" | "local" | null;
    sentPoses: number;
    recvPoses: number;
    remoteLevel: number;
  };
  startRoom: (opts?: { duo?: boolean; local?: boolean }) => Promise<string | null>;
  joinRoom: (roomId: string, opts?: { duo?: boolean }) => Promise<boolean>;
  endCall: () => void;
  setViewTarget: (target: ViewTarget) => void;
  setCallMode: (duo: boolean) => void;
  setUiHidden: (hidden: boolean) => void;
  setDrawerOpen: (open: boolean) => void;
  setMyStyle: (id: StyleId) => void;
  sendGesture: (g: MoveId) => void;
  /** Test hooks: say a sentence, or feed both voices' loudness. */
  hear: (text: string) => void;
  levels: (now: number, mine: number, friend: number) => void;
}

type CallPhase = "idle" | "creating" | "waiting" | "joining" | "connecting" | "live" | "ended";
type Role = "host" | "guest";

type DataMsg =
  | { t: "look"; v: string }
  | { t: "pose"; n?: number; k: number[]; f?: number[]; m?: Record<string, number> }
  | { t: "gesture"; g: MoveId }
  | { t: "reaction"; id: Reaction | null; n: number }
  | { t: "mood"; m: FeelingId | null }
  | { t: "mode"; duo: boolean }
  | { t: "bye" };

interface SignalTransport {
  kind: "convex" | "local";
  create(look: string): Promise<{ ok: true; roomId: string; peerId: string; secret: string; role: Role; iceServers?: RTCIceServer[] } | { ok: false; error: string }>;
  // gen counts connection attempts. Offers, answers and candidates from an older attempt are ignored.
  join(roomId: string, look: string): Promise<{ ok: true; roomId: string; peerId: string; secret: string; role: Role; peerLook: string | null; offer: string | null; peerIce: string[]; gen: number; iceServers?: RTCIceServer[] } | { ok: false; error: string }>;
  signal(payload: { roomId: string; peerId: string; secret: string; gen?: number; offer?: string; answer?: string; ice?: string[]; look?: string; ended?: boolean }): Promise<boolean>;
  poll(roomId: string, peerId: string, secret: string, afterIce: number): Promise<{ ok: true; ended: boolean; peerJoined: boolean; offer: string | null; answer: string | null; peerLook: string | null; ice: string[]; nextIce: number; gen: number } | { ok: false; error: string }>;
  report?(payload: { roomId: string; peerId: string; secret: string; seconds: number; reconnects: number; relayed: boolean; failed: boolean }, leaving: boolean): Promise<boolean>;
  close(): void;
}

const ICE_SERVERS: RTCIceServer[] = [
  { urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302", "stun:stun.cloudflare.com:3478"] },
];
const USER = "call";
// How long a drop may heal by itself, then how long each new attempt gets.
const HEAL_MS = 4000, TRY_MS = 12000, SLOW_TRY_MS = 30000;
// A waiting phone changes networks and sleeps, so an old offer often points nowhere.
const STALE_OFFER_MS = 120000;
const ROOM_RE = /^[a-z0-9-]{4,24}$/i;
const ROUND = (n: number): number => Math.round(n * 1000) / 1000;
const $ = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;

// Build a face sample from MediaPipe output, matching src/live.ts so Copy face expressions match identically.
function sampleFromResult(res: FLResult, w: number, h: number): { sample: CameraSample; raw: Record<string, number> | null } | null {
  const m = res.facialTransformationMatrixes?.[0]?.data;
  const pts = res.faceLandmarks?.[0];
  const cats = res.faceBlendshapes?.[0]?.categories;
  if (!m || !pts || !cats) return null;
  const bs = (n: string): number => { for (const c of cats) if (c.categoryName === n) return c.score; return 0; };
  const yaw = Math.atan2(m[8], m[10]);
  const pitch = Math.asin(Math.max(-1, Math.min(1, -m[9])));
  const roll = Math.atan2(m[1], m[5]);
  const eyeL = bs("eyeBlinkLeft"), eyeR = bs("eyeBlinkRight");
  const wide = Math.max(bs("eyeWideLeft"), bs("eyeWideRight"));
  const squint = Math.max(bs("eyeSquintLeft"), bs("eyeSquintRight"));
  const smile = (bs("mouthSmileLeft") + bs("mouthSmileRight")) * 0.5;
  const frown = (bs("mouthFrownLeft") + bs("mouthFrownRight")) * 0.5;
  const browUp = Math.max(bs("browInnerUp"), (bs("browOuterUpLeft") + bs("browOuterUpRight")) * 0.5);
  const browDown = (bs("browDownLeft") + bs("browDownRight")) * 0.5;
  const jaw = bs("jawOpen");
  const lip = lipGap(pts, w, h);
  const aligned = alignFace(pts, w, h, m);
  const raw: Record<string, number> = {};
  for (const k of RAW_KEYS) raw[k] = bs(k);
  return {
    sample: { yaw, pitch, roll, jaw, lip, eye: 1 - Math.max(eyeL, eyeR), eyeWide: wide, squint, blinkL: eyeL, blinkR: eyeR, smile, browUp, browDown, frown, aligned },
    raw,
  };
}

// Same-origin Convex HTTP signaling (/api/call/*).
function convexTransport(): SignalTransport {
  async function post<T>(path: string, body: Record<string, unknown>, leaving = false): Promise<{ status: number; data: T | null }> {
    const ctl = new AbortController();
    const timer = window.setTimeout(() => ctl.abort(), 10000);
    try {
      const res = await fetch("/api/call/" + path, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
        signal: ctl.signal,
        // Hanging up often closes the page too.
        keepalive: leaving,
      });
      let data: T | null = null;
      try { data = (await res.json()) as T; } catch { /* non-json */ }
      return { status: res.status, data };
    } catch { return { status: 0, data: null }; } // Offline or timed out.
    finally { clearTimeout(timer); }
  }
  return {
    kind: "convex",
    async create(look) {
      const { status, data } = await post<{ ok: boolean; roomId?: string; peerId?: string; secret?: string; role?: Role; iceServers?: RTCIceServer[]; error?: string }>("create", { look });
      if (status === 200 && data?.ok && data.roomId && data.peerId && data.secret) {
        return { ok: true, roomId: data.roomId, peerId: data.peerId, secret: data.secret, role: "host", iceServers: Array.isArray(data.iceServers) && data.iceServers.length ? data.iceServers : undefined };
      }
      return { ok: false, error: data?.error ?? "http_" + status };
    },
    async join(roomId, look) {
      const { status, data } = await post<{ ok: boolean; roomId?: string; peerId?: string; secret?: string; role?: Role; peerLook?: string | null; offer?: string | null; peerIce?: string[]; gen?: number; iceServers?: RTCIceServer[]; error?: string }>("join", { roomId, look });
      if (status === 200 && data?.ok && data.roomId && data.peerId && data.secret) {
        return { ok: true, roomId: data.roomId, peerId: data.peerId, secret: data.secret, role: data.role ?? "guest", peerLook: data.peerLook ?? null, offer: data.offer ?? null, peerIce: data.peerIce ?? [], gen: data.gen ?? 0, iceServers: Array.isArray(data.iceServers) && data.iceServers.length ? data.iceServers : undefined };
      }
      return { ok: false, error: data?.error ?? "http_" + status };
    },
    async signal(payload) {
      const { status } = await post("signal", payload, payload.ended === true);
      return status === 200;
    },
    async poll(roomId, peerId, secret, afterIce) {
      const { status, data } = await post<{ ok: boolean; ended?: boolean; peerJoined?: boolean; offer?: string | null; answer?: string | null; peerLook?: string | null; ice?: string[]; nextIce?: number; gen?: number; error?: string }>("poll", { roomId, peerId, secret, afterIce });
      if (status === 200 && data?.ok) {
        return { ok: true, ended: !!data.ended, peerJoined: !!data.peerJoined, offer: data.offer ?? null, answer: data.answer ?? null, peerLook: data.peerLook ?? null, ice: data.ice ?? [], nextIce: data.nextIce ?? afterIce, gen: data.gen ?? 0 };
      }
      return { ok: false, error: data?.error ?? "http_" + status };
    },
    async report(payload, leaving) {
      const { status } = await post("report", payload, leaving);
      return status === 200;
    },
    close() { /* stateless HTTP */ },
  };
}

// Local same-browser fallback via BroadcastChannel when running Vite without a Convex backend (or for ?call=local-...).
function localTransport(): SignalTransport {
  let ch: BroadcastChannel | null = null;
  let state = { ended: false, peerJoined: false, offer: null as string | null, answer: null as string | null, peerLook: null as string | null, ice: [] as string[], gen: 0 };
  let role: Role = "host";
  let myLook = "";
  let myOffer: string | null = null;
  let myAnswer: string | null = null;
  let myIce: string[] = [];

  function open(roomId: string, r: Role, look: string): void {
    ch?.close();
    role = r; myLook = look; myOffer = null; myAnswer = null; myIce = [];
    state = { ended: false, peerJoined: false, offer: null, answer: null, peerLook: null, ice: [], gen: 0 };
    ch = new BroadcastChannel("avatar-call-" + roomId);
    ch.onmessage = (e) => {
      const d = e.data as { from?: Role; type?: string; offer?: string; answer?: string; ice?: string[]; look?: string; ended?: boolean; gen?: number };
      if (!d || d.from === role) return;
      if (d.gen !== undefined && d.gen < state.gen) return;
      if (d.offer && d.gen && d.gen > state.gen) { state.gen = d.gen; state.answer = null; state.ice = []; myAnswer = null; myIce = []; }
      if (d.type === "hello") {
        state.peerJoined = true;
        if (d.look) state.peerLook = d.look;
        ch?.postMessage({ from: role, type: "sync", look: myLook, offer: myOffer ?? undefined, answer: myAnswer ?? undefined, ice: myIce, gen: state.gen });
      } else if (d.type === "sync" || d.type === "sig") {
        state.peerJoined = true;
        if (d.look) state.peerLook = d.look;
        if (d.offer) state.offer = d.offer;
        if (d.answer) state.answer = d.answer;
        if (d.ice?.length) state.ice.push(...d.ice);
        if (d.ended) state.ended = true;
      }
    };
    ch.postMessage({ from: role, type: "hello", look: myLook });
  }

  return {
    kind: "local",
    async create(look) {
      const roomId = "local-" + Math.random().toString(36).slice(2, 8);
      open(roomId, "host", look);
      return { ok: true, roomId, peerId: "h_local00001", secret: "0".repeat(32), role: "host" };
    },
    async join(roomId, look) {
      open(roomId, "guest", look);
      await new Promise((r) => window.setTimeout(r, 120));
      return { ok: true, roomId, peerId: "g_local00002", secret: "1".repeat(32), role: "guest", peerLook: state.peerLook, offer: state.offer, peerIce: [...state.ice], gen: state.gen };
    },
    async signal(payload) {
      if (payload.look) myLook = payload.look;
      if (payload.offer && payload.gen && payload.gen > state.gen) { state.gen = payload.gen; state.answer = null; state.ice = []; myIce = []; }
      if (payload.offer) myOffer = payload.offer;
      if (payload.answer) myAnswer = payload.answer;
      if (payload.ice?.length) myIce.push(...payload.ice);
      ch?.postMessage({ from: role, type: "sig", offer: payload.offer, answer: payload.answer, ice: payload.ice, look: payload.look, ended: payload.ended, gen: payload.gen });
      return true;
    },
    async poll(_roomId, _peerId, _secret, afterIce) {
      return { ok: true, ended: state.ended, peerJoined: state.peerJoined, offer: state.offer, answer: state.answer, peerLook: state.peerLook, ice: state.ice.slice(afterIce), nextIce: state.ice.length, gen: state.gen };
    },
    close() { ch?.close(); ch = null; },
  };
}

export function initCall(scene: BroskiScene, hub: CamHub, hooks: CallHooks): CallDebug {
  let phase: CallPhase = "idle";
  let roomId: string | null = null;
  let peerId: string | null = null;
  let secret: string | null = null;
  let role: Role | null = null;
  let transport: SignalTransport | null = null;
  let pc: RTCPeerConnection | null = null;
  let dc: RTCDataChannel | null = null;
  let poseDc: RTCDataChannel | null = null;
  let iceServers: RTCIceServer[] | undefined;
  let micStream: MediaStream | null = null;
  let micMuted = false;
  let peerMuted = false;
  let faceOn = false, faceRequested = false, faceRequest = 0;
  let startedDuoCamera = false;
  let callSession = 0;
  let viewTarget: ViewTarget = "me";
  let uiHidden = false;
  let drawerOpen = false;
  let peerConnected = false;
  let peerDuo = false;
  let peerLook: string | null = null;
  let myLook = serializeLook(scene, hooks.shareVisi());
  let applyingRemote = false;
  let pollTimer = 0, polling = false, fastUntil = 0;
  let gen = 0, tries = 0, offerAt = 0, repairAt = Infinity, lostAt = 0;
  let everLive = false, peerSeen = false, warned = false;
  let talkMs = 0, liveAt = 0, reconnects = 0, reportTimer = 0;
  let counted = false, relayed = false;
  let poseSeq = 0, lastPeerPose = 0;
  let peerTracked = false;
  let wakeLock: WakeLockSentinel | null = null;
  let afterIce = 0;
  let remoteDescSet = false;
  let pendingIce: RTCIceCandidateInit[] = [];
  let pendingOutIce: string[] = [];
  let descSent = false;
  let iceFlushTimer = 0;
  let sentPoses = 0;
  let recvPoses = 0;
  let lastPoseSent = 0;
  let lastLocalFaceTs = 0;

  // Optional second WebGL2 scene for side-by-side Split view (your own live avatar next to Friend).
  const selfWrap = $("call-self");
  const selfCanvas = $<HTMLCanvasElement>("call-self-view");
  let selfScene: BroskiScene | null = null;
  const stageVisi = createCallVisi(scene);
  let selfVisi: ReturnType<typeof createCallVisi> | null = null;
  // The stage borrows these settings to draw a friend. Keep ours to send and to put back.
  const settings = () => ({ person: scene.getPerson(), lumi: scene.lumiOptions, sila: scene.silaOptions, twox: scene.twoxOptions });
  let mine = settings();
  let borrowed = false;

  // Remote + local audio loudness samplers for live voice lip sync.
  const remoteAudio = document.createElement("audio");
  remoteAudio.autoplay = true;
  remoteAudio.setAttribute("playsinline", "");
  (remoteAudio as unknown as { playsInline: boolean }).playsInline = true;
  let audioCtx: AudioContext | null = null;
  let remoteSource: MediaStreamAudioSourceNode | null = null;
  let remoteAnalyser: AnalyserNode | null = null;
  let remoteData: Uint8Array<ArrayBuffer> | null = null;
  let localAnalyser: AnalyserNode | null = null;
  let localData: Uint8Array<ArrayBuffer> | null = null;
  let remoteLevel = 0;
  let localLevel = 0;
  let levelRaf = 0;

  // Local Copy face tracker dedicated to the call (keeps working even while viewing Friend's avatar).
  const mimic = new Mimic();

  // ---- DOM references ----
  const callBar = $("callbar");
  const callRestore = $<HTMLButtonElement>("call-restore");
  const callRestoreDot = $("call-restore-dot");
  const callDrawer = $("call-drawer");
  const callDrawerBtn = $<HTMLButtonElement>("call-drawer-btn");
  const callDrawerClose = $<HTMLButtonElement>("call-drawer-close");
  const callHideBtn = $<HTMLButtonElement>("call-hide");
  const callDot = $("call-dot");
  const callStatus = $("call-status");
  const callCode = $("call-code");
  const inviteCopy = $<HTMLButtonElement>("call-invite-copy");
  const callCopyIco = $<HTMLButtonElement>("call-copy-ico");
  const callViewPeer = $<HTMLButtonElement>("call-view-peer");
  const callViewSplit = $<HTMLButtonElement>("call-view-split");
  const callViewMe = $<HTMLButtonElement>("call-view-me");
  const callModeDuo = $<HTMLButtonElement>("call-mode-duo");
  const callMyStyle = $<HTMLSelectElement>("call-my-style");
  const callEditMe = $<HTMLButtonElement>("call-edit-me");
  const callMicBtn = $<HTMLButtonElement>("call-mic");
  const callSpkBtn = $<HTMLButtonElement>("call-spk");
  const callFaceBtn = $<HTMLButtonElement>("call-face");
  const callCopyBtn = $<HTMLButtonElement>("call-copy");
  const callCopyDuoBtn = $<HTMLButtonElement>("call-copy-duo");
  const callEndBtn = $<HTMLButtonElement>("call-end");

  const joinCard = $("calljoin");
  const joinCodeEl = $("calljoin-code");
  const joinCopyBtn = $<HTMLButtonElement>("calljoin-copy");
  const joinStyleSel = $<HTMLSelectElement>("calljoin-style");
  const joinModeStd = $<HTMLButtonElement>("calljoin-mode-std");
  const joinModeDuo = $<HTMLButtonElement>("calljoin-mode-duo");
  const joinGoBtn = $<HTMLButtonElement>("calljoin-go");
  const joinCancelBtn = $<HTMLButtonElement>("calljoin-cancel");
  const joinNote = $("calljoin-note");

  const startBtn = $<HTMLButtonElement>("call-start");
  const startDuoBtn = $<HTMLButtonElement>("call-start-duo");
  const dockCallBtn = document.getElementById("callbtn") as HTMLButtonElement | null;
  const joinInput = $<HTMLInputElement>("call-code-in");
  const joinBtn = $<HTMLButtonElement>("call-join-btn");
  const settingsNote = $("call-settings-note");

  // The everyday three come first, then the moves only your style has.
  const reacts = $("call-reacts"), autoNote = $("call-auto-note"), autoWords = $<HTMLButtonElement>("call-auto-words");
  let reactsFor = "";
  function showReactions(style: StyleId): void {
    if (style === reactsFor) return;
    reactsFor = style;
    const rank = (m: { id: MoveId; only?: string }): number => ["smile", "nod", "winkRight"].includes(m.id) ? 0 : m.only ? 1 : 2;
    const moves = movesFor(style).filter((m) => !m.hidden && !m.ask).sort((a, b) => rank(a) - rank(b));
    reacts.replaceChildren(...moves.map((m) => {
      const b = document.createElement("button");
      b.type = "button"; b.dataset.callGesture = m.id; b.textContent = m.label;
      b.onclick = () => sendGesture(m.id);
      return b;
    }));
  }

  // Populate style pickers with every Avatar style.
  for (const sel of [callMyStyle, joinStyleSel]) {
    sel.replaceChildren();
    for (const id of hooks.styles) {
      const label = id === "person" ? "People" : STYLES.find((s) => s.id === id)!.name;
      sel.add(new Option(label, id));
    }
    sel.value = scene.styleId;
  }

  function unlockAudio(): void {
    try {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AC && !audioCtx) audioCtx = new AC();
      if (audioCtx?.state === "suspended") void audioCtx.resume();
    } catch { /* ignore */ }
    setAudioSession("play-and-record");
  }

  function measureRms(an: AnalyserNode, buf: Uint8Array<ArrayBuffer>): number {
    an.getByteTimeDomainData(buf);
    let sum = 0;
    for (let i = 0; i < buf.length; i++) {
      const v = (buf[i] - 128) / 128;
      sum += v * v;
    }
    const rms = Math.sqrt(sum / buf.length);
    return Math.min(1, Math.max(0, (rms - 0.015) / 0.16));
  }

  function ensureLevelLoop(): void {
    if (levelRaf) return;
    const tick = (): void => {
      if (phase === "idle" || (!remoteAnalyser && !localAnalyser)) {
        remoteLevel = 0; localLevel = 0; levelRaf = 0; return;
      }
      if (remoteAnalyser && remoteData) remoteLevel += (measureRms(remoteAnalyser, remoteData) - remoteLevel) * 0.35;
      else remoteLevel = 0;
      if (localAnalyser && localData && !micMuted) localLevel += (measureRms(localAnalyser, localData) - localLevel) * 0.35;
      else localLevel = 0;
      if (peerConnected && autoOn()) reactions.step(performance.now(), localLevel, peerMuted ? 0 : remoteLevel);
      levelRaf = requestAnimationFrame(tick);
    };
    levelRaf = requestAnimationFrame(tick);
  }

  function startRemoteAudio(stream: MediaStream): void {
    remoteAudio.srcObject = stream;
    void remoteAudio.play().catch(() => { /* user gesture already handled on join */ });
    try {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      if (!audioCtx) audioCtx = new AC();
      if (audioCtx.state === "suspended") void audioCtx.resume();
      remoteSource?.disconnect();
      const src = remoteSource = audioCtx.createMediaStreamSource(stream);
      remoteAnalyser = audioCtx.createAnalyser();
      remoteAnalyser.fftSize = 256;
      remoteData = new Uint8Array(remoteAnalyser.fftSize);
      src.connect(remoteAnalyser);
      ensureLevelLoop();
    } catch { /* audio analysis optional */ }
    applyVoiceBinding();
  }

  function startLocalAudioMeter(stream: MediaStream): void {
    try {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      if (!audioCtx) audioCtx = new AC();
      if (audioCtx.state === "suspended") void audioCtx.resume();
      const src = audioCtx.createMediaStreamSource(stream);
      localAnalyser = audioCtx.createAnalyser();
      localAnalyser.fftSize = 256;
      localData = new Uint8Array(localAnalyser.fftSize);
      src.connect(localAnalyser);
      ensureLevelLoop();
    } catch { /* optional */ }
  }

  function applyVoiceBinding(): void {
    if (phase === "idle") {
      scene.setVoiceSource(null);
      selfScene?.setVoiceSource(null);
      return;
    }
    if (viewTarget === "peer" || viewTarget === "split") {
      scene.setVoiceSource(() => remoteLevel);
    } else {
      scene.setVoiceSource(() => localLevel);
    }
    if (selfScene) {
      selfScene.setVoiceSource(() => localLevel);
    }
  }

  function ensureSelfScene(on: boolean): void {
    if (!on) {
      if (selfScene) { selfVisi?.(null); selfVisi = null; selfScene.dispose(); selfScene = null; }
      selfWrap.hidden = true;
      document.body.classList.remove("call-split");
      dispatchEvent(new Event("resize"));
      return;
    }
    selfWrap.hidden = false;
    document.body.classList.add("call-split");
    if (!selfScene) {
      try {
        selfScene = new BroskiScene(selfCanvas);
        selfScene.setStill(scene.still);
        selfVisi = createCallVisi(selfScene);
      } catch {
        selfWrap.hidden = true;
        document.body.classList.remove("call-split");
        toast("Side-by-side preview needs a second WebGL context.");
        return;
      }
    }
    applyLookSnapshot(selfScene, myLook);
    selfVisi?.(myLook);
    if (selfScene.feeling === "delighted" || selfScene.selectedMood === "delighted") selfScene.setFeeling("calm");
    applyVoiceBinding();
    dispatchEvent(new Event("resize"));
  }

  function sendData(msg: DataMsg): void {
    if (dc && dc.readyState === "open") {
      try { dc.send(JSON.stringify(msg)); } catch { /* channel closing */ }
    }
  }

  // Call mode waits with a resting face instead of holding Delighted.
  function clearWaitingDelighted(target: BroskiScene): void {
    target.setFeelingMix(null);
    if (target.feeling === "delighted" || target.selectedMood === "delighted") target.setFeeling("calm");
  }

  function saveMine(): void {
    myLook = serializeLook(scene, hooks.shareVisi());
    mine = settings();
  }

  function applyStageLook(look: string, friend = false): void {
    applyingRemote = true;
    try {
      if (friend) borrowed = true;
      else if (borrowed) {
        borrowed = false;
        scene.setPerson(mine.person); scene.setLumi(mine.lumi); scene.setSila(mine.sila); scene.setTwox(mine.twox);
      }
      stageVisi(friend ? look : null);
      applyLookSnapshot(scene, look);
      if (scene.feeling === "delighted" || scene.selectedMood === "delighted") scene.setFeeling("calm");
      hooks.sync();
    } finally {
      applyingRemote = false;
    }
  }

  function setViewTarget(target: ViewTarget): void {
    if (target === "peer" && !peerLook && !peerConnected) return;
    scene.react(null);
    if (viewTarget === "me" && !scene.feelingMix()) saveMine();
    viewTarget = target;
    peerTracked = false;
    scene.setTracking(null);
    scene.setRawFace(null);
    clearWaitingDelighted(scene);
    if (target === "split") {
      if (peerLook) applyStageLook(peerLook, true);
      else applyStageLook(myLook);
      ensureSelfScene(true);
    } else {
      ensureSelfScene(false);
      if (target === "peer" && peerLook) applyStageLook(peerLook, true);
      else applyStageLook(myLook);
    }
    applyVoiceBinding();
    syncUi();
  }

  function setUiHidden(hidden: boolean): void {
    uiHidden = hidden;
    if (hidden) drawerOpen = false;
    syncUi();
  }

  function setDrawerOpen(open: boolean): void {
    drawerOpen = open;
    if (open) uiHidden = false;
    syncUi();
  }

  function setCallMode(duo: boolean): void {
    resetCopy();
    hooks.duo.setActive(duo);
    if (duo && faceOn) followCallEyes();
    sendData({ t: "mode", duo });
    syncUrl();
    syncUi();
    dispatchEvent(new Event("resize"));
  }

  function setMyStyle(id: StyleId): void {
    if (viewTarget === "me") {
      scene.clearPreview();
      scene.setStyle(id);
      saveMine();
    } else {
      // The stage is showing a friend, so build the look from our own settings. The old style's colors stay behind.
      const old = new URLSearchParams(myLook.split("#")[0]), params = new URLSearchParams();
      params.set("style", id === "person" ? "people" : STYLES.find((s) => s.id === id)!.name.toLowerCase());
      for (const key of ["mood", "mouth"]) { const v = old.get(key); if (v) params.set(key, v); }
      if (id === "visi") hooks.shareVisi()?.(params);
      if (id === "lumi") { const { shape, colour, glow } = mine.lumi; params.set("shape", shape); params.set("colour", colour); params.set("edge", glow ? "on" : "off"); }
      if (id === "sila") silaParams(params, mine.sila);
      if (id === "2x") twoxParams(params, mine.twox);
      myLook = params.toString() + (id === "person" ? "#p=" + encodePerson(mine.person) : "");
      if (selfScene) { applyLookSnapshot(selfScene, myLook); selfVisi?.(myLook); }
    }
    broadcastLook();
    syncUi();
  }

  function broadcastLook(): void {
    sendData({ t: "look", v: myLook });
    if (transport && roomId && peerId && secret) {
      void transport.signal({ roomId, peerId, secret, look: myLook });
    }
  }

  function sendGesture(g: MoveId): void {
    if (viewTarget === "me") playMove(scene, g);
    if (selfScene) playMove(selfScene, g);
    sendData({ t: "gesture", g });
  }

  // ---- Auto: your avatar reacts to the call ----
  function myStyleId(): StyleId {
    const style = new URLSearchParams(myLook.split("#")[0]).get("style");
    return STYLES.find((s) => (s.id === "person" ? "people" : s.name.toLowerCase()) === style)?.id ?? scene.styleId;
  }
  let faceSeenAt = -Infinity;
  const reactions = new CallReactions({
    // With Still on, a move your avatar chose only reaches the face, for both of you.
    play: (id, asked) => { if (asked || !scene.still || findMove(id)?.face) sendGesture(id); },
    react: id => {
      if (scene.still || !autoOn()) return;
      if (viewTarget === "me") scene.react(id);
      selfScene?.react(id);
      // Share the pose counter so a delayed camera packet cannot replace the
      // reaction after tracking stops. No words or samples travel with it.
      sendData({ t: "reaction", id, n: ++poseSeq });
    },
    style: myStyleId,
    camera: () => faceOn && performance.now() - faceSeenAt < 1500,
  });
  const hear = (text: string): void => { if (phase !== "idle" && autoOn()) reactions.words(text, performance.now()); };
  const ear = new CallEar(hear, () => syncUi());
  function syncEar(): void {
    const track = micStream?.getAudioTracks()[0] ?? null;
    ear.listen(phase === "live" && autoOn() && !micMuted ? track : null);
  }
  addEventListener("avatar:auto", () => {
    if (!autoOn()) {
      reactions.reset(); scene.react(null); selfScene?.react(null);
      if (peerConnected) sendData({ t: "reaction", id: null, n: ++poseSeq });
    }
    syncUi();
  });

  // Watch local edits while in "Me" view and stream them live to the friend.
  let lookDebounce = 0;
  const prevOnChange = scene.onChange;
  scene.onChange = () => {
    prevOnChange?.();
    if (phase === "idle" || applyingRemote) return;
    if (viewTarget === "me" && !scene.feelingMix()) {
      clearTimeout(lookDebounce);
      lookDebounce = window.setTimeout(() => {
        const next = serializeLook(scene, hooks.shareVisi());
        if (next !== myLook) {
          saveMine();
          broadcastLook();
          syncUi();
        }
      }, 120);
    }
  };

  // ---- Local face tracking for the call ----
  function onFace(res: FLResult | null, now: number): void {
    if (!faceOn || phase === "idle") return;
    if (!res) {
      if (viewTarget === "me") { scene.setTracking(null); scene.setRawFace(null); clearWaitingDelighted(scene); }
      if (selfScene) { selfScene.setTracking(null); selfScene.setRawFace(null); clearWaitingDelighted(selfScene); }
      return;
    }
    const v = hub.video;
    const got = sampleFromResult(res, v.videoWidth || 640, v.videoHeight || 480);
    if (!got) return;
    faceSeenAt = performance.now();
    const out = mimic.step(got.sample, now, got.raw);
    const dt = lastLocalFaceTs ? Math.min(100, now - lastLocalFaceTs) : 33;
    lastLocalFaceTs = now;
    if (viewTarget === "me") {
      scene.setTracking(out.track);
      scene.setRawFace(out.face, dt);
      if (out.mix) scene.setFeelingMix(out.mix);
    }
    if (selfScene) {
      selfScene.setTracking(out.track);
      selfScene.setRawFace(out.face, dt);
      if (out.mix) selfScene.setFeelingMix(out.mix);
    }
    const lane = poseDc?.readyState === "open" ? poseDc : dc;
    // Skip a frame when the network is behind. A late face is worse than a missed one.
    if (lane?.readyState === "open" && lane.bufferedAmount < 4096 && now - lastPoseSent >= 33) {
      lastPoseSent = now;
      const k = [out.track.yaw, out.track.pitch, out.track.roll, out.track.blinkL, out.track.blinkR, out.track.jaw].map(ROUND);
      const f = out.face ? RAW_KEYS.map((key) => ROUND(out.face![key] ?? 0)) : undefined;
      try {
        lane.send(JSON.stringify({ t: "pose", n: ++poseSeq, k, f, m: out.mix } satisfies DataMsg));
        sentPoses++;
      } catch { /* channel closing */ }
    }
  }

  function followCallEyes(): void {
    if (hooks.duo.state().eyeMode === "camera") return;
    startedDuoCamera = true;
    hooks.duo.setEye("camera");
  }

  async function setFaceTracking(on: boolean): Promise<void> {
    if (on === faceRequested || (on && !roomId)) return;
    const request = ++faceRequest;
    faceRequested = on;
    if (!on) {
      faceOn = false;
      if (startedDuoCamera) hooks.duo.setEye("drag");
      startedDuoCamera = false;
      hub.release(USER);
      mimic.reset();
      if (viewTarget === "me") { scene.setTracking(null); scene.setRawFace(null); clearWaitingDelighted(scene); }
      if (selfScene) { selfScene.setTracking(null); selfScene.setRawFace(null); clearWaitingDelighted(selfScene); }
      syncUi();
      return;
    }
    syncUi();
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("no camera");
      await hub.acquire(USER);
      // Permission can arrive after the caller turns tracking off or hangs up.
      if (request !== faceRequest) {
        if (!faceRequested) hub.release(USER);
        return;
      }
      await hub.loadLandmarker();
      if (request !== faceRequest) return;
      mimic.reset();
      mimic.startCalibration();
      faceOn = true;
      hub.subscribe(USER, onFace);
      if (hooks.duo.view.active) followCallEyes();
      syncUi();
    } catch {
      if (request !== faceRequest) return;
      faceRequested = faceOn = false;
      hub.release(USER);
      toast("Camera unavailable. Your voice and chosen avatar still work.");
      syncUi();
    }
  }

  async function acquireMic(): Promise<void> {
    if (micStream) return;
    const session = callSession;
    try {
      if (!navigator.mediaDevices?.getUserMedia) return;
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        video: false,
      });
      if (session !== callSession) {
        for (const track of stream.getTracks()) track.stop();
        return;
      }
      micStream = stream;
      micMuted = false;
      startLocalAudioMeter(micStream);
    } catch {
      if (session !== callSession) return;
      micStream = null;
      toast("Mic unavailable. You can still listen and control your avatar.");
    }
  }

  function setMicMuted(muted: boolean): void {
    micMuted = muted;
    if (micStream) {
      for (const track of micStream.getAudioTracks()) track.enabled = !muted;
    }
    syncUi();
  }

  function setPeerMuted(muted: boolean): void {
    peerMuted = muted;
    remoteAudio.muted = muted;
    syncUi();
  }

  // ---- Incoming DataChannel handler ----
  function handleData(raw: string): void {
    let msg: DataMsg;
    try { msg = JSON.parse(raw) as DataMsg; } catch { return; }
    if (msg.t === "look" && typeof msg.v === "string") {
      peerLook = msg.v;
      if (viewTarget === "peer" || viewTarget === "split") applyStageLook(peerLook, true);
      else if (peerConnected && !recvPoses) setViewTarget("peer");
      syncUi();
    } else if (msg.t === "pose" && Array.isArray(msg.k) && msg.k.length === 6) {
      if (msg.n !== undefined) {
        if (msg.n <= lastPeerPose) return;
        lastPeerPose = msg.n;
      }
      recvPoses++;
      if (viewTarget === "peer" || viewTarget === "split") {
        const [yaw, pitch, roll, blinkL, blinkR, jaw] = msg.k;
        peerTracked = true;
        scene.setTracking({ yaw, pitch, roll, blinkL, blinkR, jaw });
        if (Array.isArray(msg.f) && msg.f.length === RAW_KEYS.length) {
          const face: Record<string, number> = {};
          for (let i = 0; i < RAW_KEYS.length; i++) face[RAW_KEYS[i]] = msg.f[i];
          scene.setRawFace(face, 33);
        }
        if (msg.m && typeof msg.m === "object") scene.setFeelingMix(msg.m as Partial<Record<FeelingId, number>>);
      }
    } else if (msg.t === "reaction") {
      if (!Number.isSafeInteger(msg.n) || msg.n <= lastPeerPose || !(msg.id === null || isReaction(msg.id))) return;
      lastPeerPose = msg.n;
      if (viewTarget !== "me" && autoOn()) {
        // A new reaction only comes from an untracked face. Release the last
        // frame left behind when the other caller turned their camera off.
        if (msg.id && peerTracked) {
          peerTracked = false;
          scene.setTracking(null); scene.setRawFace(null); clearWaitingDelighted(scene);
        }
        scene.react(msg.id);
      }
    } else if (msg.t === "gesture") {
      const move = findMove(msg.g);
      if (move && (viewTarget === "peer" || viewTarget === "split")) playMove(scene, move.id);
    } else if (msg.t === "mood") {
      if (viewTarget === "peer" || viewTarget === "split") scene.setFeeling(msg.m ?? null);
    } else if (msg.t === "mode") {
      peerDuo = !!msg.duo;
      syncUi();
    } else if (msg.t === "bye") {
      toast("Your friend left the call.");
      endCall(false);
    }
  }

  // Daily call totals for /admin: how long, how many reconnects and whether the relay carried it. Nothing said or shown.
  function report(leaving = false): void {
    if (!transport?.report || !roomId || !peerId || !secret) return;
    const failed = !counted && lostAt > 0 && Date.now() - lostAt > 10000;
    if (failed ? !leaving : !counted || role !== "host") return;
    const seconds = Math.floor((talkMs + (liveAt ? Date.now() - liveAt : 0)) / 1000);
    void transport.report({ roomId, peerId, secret, seconds, reconnects, relayed, failed }, leaving);
  }

  function reportSoon(ms: number): void {
    clearTimeout(reportTimer);
    if (role !== "host") return;
    reportTimer = window.setTimeout(async () => {
      const conn = pc;
      try {
        const stats = await conn?.getStats();
        let pair: { localCandidateId?: string; remoteCandidateId?: string } | undefined;
        stats?.forEach((s) => { if (s.type === "candidate-pair" && s.nominated && s.state === "succeeded") pair = s; });
        for (const id of [pair?.localCandidateId, pair?.remoteCandidateId])
          if (id && stats?.get(id)?.candidateType === "relay") relayed = true;
      } catch { /* The connection was replaced. */ }
      if (pc !== conn || phase !== "live") return;
      report();
      reportSoon(60000);
    }, ms);
  }

  function markLive(): void {
    if (!liveAt) {
      liveAt = Date.now();
      if (counted) reconnects++;
      counted = true;
      reportSoon(1500);
    }
    peerConnected = true;
    phase = "live";
    repairAt = Infinity;
    tries = 0;
    lostAt = 0;
    warned = false;
    syncUi();
  }

  // Keep the last face on screen and give the network a moment. The host then starts a new attempt.
  function markLost(wait: number): void {
    if (liveAt) { talkMs += Date.now() - liveAt; liveAt = 0; }
    peerConnected = false;
    if (!lostAt) lostAt = Date.now();
    phase = "connecting";
    repairAt = Math.min(repairAt, Date.now() + wait);
    fastUntil = Date.now() + 60000;
    pollSoon(0);
    syncUi();
  }

  function wireChannel(channel: RTCDataChannel, conn: RTCPeerConnection): void {
    const receive = (e: MessageEvent): void => {
      if (pc === conn && typeof e.data === "string") handleData(e.data);
    };
    channel.onmessage = receive;
    if (channel.label === "pose") { poseDc = channel; return; }
    dc = channel;
    channel.onopen = () => {
      if (pc !== conn) return;
      const first = !everLive;
      everLive = true;
      markLive();
      sendData({ t: "look", v: myLook });
      sendData({ t: "mode", duo: hooks.duo.view.active });
      // A reconnect must not move someone off the view they chose.
      if (first && viewTarget === "me") {
        if (peerLook) setViewTarget("peer");
        else { viewTarget = "peer"; applyVoiceBinding(); }
      } else if (viewTarget !== "me" && peerLook) {
        applyStageLook(peerLook, true);
      }
      syncUi();
    };
    channel.onclose = () => {
      if (pc === conn && phase === "live") markLost(HEAL_MS / 2);
    };
  }

  function queueOutIce(candidate: RTCIceCandidate): void {
    pendingOutIce.push(JSON.stringify(candidate.toJSON()));
    flushOutIce();
  }

  // Send in batches until none are left. Candidates wait for their offer or answer to land first,
  // because the server clears old ones when a new offer arrives.
  function flushOutIce(delay = 120): void {
    if (iceFlushTimer || !descSent || !pendingOutIce.length) return;
    const conn = pc;
    iceFlushTimer = window.setTimeout(async () => {
      iceFlushTimer = 0;
      if (!transport || !roomId || !peerId || !secret || pc !== conn) return;
      const batch = pendingOutIce.splice(0, 16);
      if (!batch.length) return;
      const sent = await transport.signal({ roomId, peerId, secret, gen, ice: batch });
      if (pc !== conn) return;
      if (!sent) pendingOutIce.unshift(...batch);
      flushOutIce(sent ? 20 : 1000);
    }, delay);
  }

  async function addRemoteIce(list: string[]): Promise<void> {
    for (const raw of list) {
      try {
        const init = JSON.parse(raw) as RTCIceCandidateInit;
        if (remoteDescSet && pc) await pc.addIceCandidate(init);
        else pendingIce.push(init);
      } catch { /* ignore stale candidate */ }
    }
  }

  async function flushPendingIce(): Promise<void> {
    if (!pc || !remoteDescSet) return;
    const list = pendingIce.splice(0);
    for (const init of list) {
      try { await pc.addIceCandidate(init); } catch { /* ignore */ }
    }
  }

  function audioLane(conn: RTCPeerConnection): RTCRtpTransceiver | undefined {
    return conn.getTransceivers().find((t) => t.receiver.track.kind === "audio");
  }

  function setupPeerConnection(): RTCPeerConnection {
    const old = pc;
    remoteDescSet = descSent = false;
    pendingIce = [];
    pendingOutIce = [];
    clearTimeout(iceFlushTimer); iceFlushTimer = 0;
    afterIce = 0;
    poseSeq = lastPeerPose = 0;
    dc = poseDc = null;
    const conn = new RTCPeerConnection({ iceServers: iceServers?.length ? iceServers : ICE_SERVERS });
    pc = conn;
    old?.close();

    conn.onicecandidate = (e) => {
      if (pc === conn && e.candidate) queueOutIce(e.candidate);
    };
    conn.ontrack = (e) => {
      if (pc === conn) startRemoteAudio(e.streams[0] ?? new MediaStream([e.track]));
    };
    conn.ondatachannel = (e) => { if (pc === conn) wireChannel(e.channel, conn); };
    conn.onconnectionstatechange = () => {
      if (pc !== conn) return;
      const s = conn.connectionState;
      if (s === "connected") markLive();
      else if (s === "disconnected") markLost(HEAL_MS);
      else if (s === "failed") markLost(0);
    };
    return conn;
  }

  // Host only. Every call, first or repaired, starts from a new connection and a new offer.
  async function sendOffer(): Promise<void> {
    if (!transport || !roomId || !peerId || !secret) return;
    gen++;
    offerAt = Date.now();
    repairAt = peerSeen ? offerAt + (tries < 3 ? TRY_MS : SLOW_TRY_MS) : Infinity;
    const attempt = gen;
    const conn = setupPeerConnection();
    const track = micStream?.getAudioTracks()[0];
    // Always offer two-way audio, so a mic allowed later needs no new handshake.
    if (track && micStream) conn.addTrack(track, micStream);
    else conn.addTransceiver("audio", { direction: "sendrecv" });
    wireChannel(conn.createDataChannel("avatar", { ordered: true }), conn);
    wireChannel(conn.createDataChannel("pose", { ordered: false, maxRetransmits: 0 }), conn);
    try {
      const offer = await conn.createOffer();
      if (pc !== conn) return;
      await conn.setLocalDescription(offer);
      await deliver(conn, { gen: attempt, offer: JSON.stringify(offer), look: myLook });
    } catch { /* Replaced or closed while negotiating. The next attempt starts over. */ }
  }

  async function answerOffer(offer: string, attempt: number, ice: string[] = []): Promise<void> {
    gen = attempt;
    const conn = setupPeerConnection();
    afterIce = ice.length;
    const track = micStream?.getAudioTracks()[0];
    if (track && micStream) conn.addTrack(track, micStream);
    try {
      await conn.setRemoteDescription(JSON.parse(offer) as RTCSessionDescriptionInit);
      if (pc !== conn) return;
      remoteDescSet = true;
      await addRemoteIce(ice);
      const lane = audioLane(conn);
      if (!track && lane) lane.direction = "sendrecv";
      const answer = await conn.createAnswer();
      if (pc !== conn) return;
      await conn.setLocalDescription(answer);
      await deliver(conn, { gen: attempt, answer: JSON.stringify(answer), look: myLook });
    } catch { /* The host offers again when this attempt fails. */ }
  }

  async function deliver(conn: RTCPeerConnection, payload: { gen: number; offer?: string; answer?: string; look: string }): Promise<void> {
    for (let i = 0; i < 4; i++) {
      if (pc !== conn || !transport || !roomId || !peerId || !secret) return;
      if (await transport.signal({ roomId, peerId, secret, ...payload })) {
        if (pc !== conn) return;
        descSent = true;
        flushOutIce();
        return;
      }
      await new Promise((r) => window.setTimeout(r, 700 * (i + 1)));
    }
  }

  async function step(): Promise<void> {
    if (!transport || !roomId || !peerId || !secret) return;
    const session = callSession;
    const asked = gen;
    const res = await transport.poll(roomId, peerId, secret, afterIce);
    if (session !== callSession) return;
    if (!res.ok) {
      // The room has a time limit. A live call may outlast it but cannot reconnect after it.
      if (res.error === "not_found" && phase !== "live") {
        toast("This call has expired. Start a new one.");
        endCall(false);
      }
      return;
    }
    if (res.ended) {
      toast("Call ended.");
      endCall(false);
      return;
    }
    if (res.peerLook && res.peerLook !== peerLook) {
      peerLook = res.peerLook;
      if (viewTarget === "peer" || viewTarget === "split") applyStageLook(peerLook, true);
      syncUi();
    }
    if (role === "guest" && res.offer && (res.gen > gen || !pc)) {
      await answerOffer(res.offer, res.gen);
      pollSoon(0);
      return;
    }
    // Anything left belongs to an attempt we have already replaced.
    if (asked !== gen || res.gen !== gen) return;
    if (role === "host" && res.answer && pc && !remoteDescSet) {
      const conn = pc;
      try {
        await conn.setRemoteDescription(JSON.parse(res.answer) as RTCSessionDescriptionInit);
        if (pc !== conn) return;
        remoteDescSet = true;
        await flushPendingIce();
        if (phase === "waiting") { phase = "connecting"; syncUi(); }
      } catch { /* ignore duplicate */ }
    }
    if (res.ice.length) {
      afterIce = res.nextIce;
      await addRemoteIce(res.ice);
    }
    if (role === "host" && res.peerJoined && !peerConnected) {
      const now = Date.now();
      if (!peerSeen) {
        peerSeen = true;
        lostAt = now;
        repairAt = now - offerAt > STALE_OFFER_MS ? now : now + TRY_MS;
        fastUntil = now + 60000;
      }
      if (now >= repairAt) {
        tries++;
        phase = "connecting";
        syncUi();
        void sendOffer();
      }
    }
  }

  // One request at a time, so a slow network never applies the same candidates twice.
  function pollSoon(ms: number): void {
    clearTimeout(pollTimer);
    pollTimer = window.setTimeout(async () => {
      if (polling) return pollSoon(100);
      if (!transport || phase === "idle") return;
      polling = true;
      try { await step(); } finally { polling = false; }
      if (!transport) return;
      if (!warned && phase === "connecting" && lostAt && Date.now() - lostAt > 20000) {
        warned = true;
        toast(everLive ? "Lost the connection. Still trying to reconnect." : "Taking longer than usual. Still trying to connect.");
      }
      pollSoon(phase === "live" ? 4000 : Date.now() < fastUntil ? 650 : 2000);
    }, ms);
  }

  function startPolling(): void {
    fastUntil = Date.now() + 120000;
    pollSoon(0);
  }

  // Phones lock during a hands-free call, which stops the camera and mic.
  async function keepAwake(): Promise<void> {
    if (wakeLock || phase === "idle" || document.hidden) return;
    try {
      const lock = await navigator.wakeLock?.request("screen");
      if (!lock) return;
      if ((phase as CallPhase) === "idle") { void lock.release(); return; }
      wakeLock = lock;
      lock.addEventListener("release", () => { if (wakeLock === lock) wakeLock = null; });
    } catch { /* Low power mode or an older browser. */ }
  }

  function recheck(): void {
    if (phase === "idle") return;
    void keepAwake();
    if (audioCtx?.state === "suspended") void audioCtx.resume();
    if (phase === "live") return;
    fastUntil = Date.now() + 60000;
    // The old route is probably dead after coming back online or from the background.
    if (role === "host") {
      if (peerSeen) repairAt = Math.min(repairAt, Date.now() + 500);
      else if (Date.now() - offerAt > 15000) offerAt = 0; // Offer again as soon as a friend joins.
    }
    pollSoon(0);
    syncUi();
  }
  addEventListener("online", recheck);
  addEventListener("broski:still", () => selfScene?.setStill(scene.still));
  addEventListener("offline", () => { if (phase !== "idle") syncUi(); });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) recheck(); });

  function resetAttempt(): void {
    gen = tries = offerAt = lostAt = 0;
    repairAt = Infinity;
    everLive = peerSeen = warned = false;
    clearTimeout(reportTimer);
    talkMs = liveAt = reconnects = 0;
    counted = relayed = false;
    iceServers = undefined;
    afterIce = sentPoses = recvPoses = 0;
  }

  function callLink(duo: boolean, explicitId?: string): string {
    const url = new URL("/", location.origin);
    const id = explicitId ?? roomId;
    if (id) url.searchParams.set("call", id);
    if (duo) url.searchParams.set("duo", "1");
    return url.href;
  }

  function syncUrl(): void {
    const url = new URL(location.href);
    if (roomId && phase !== "idle") url.searchParams.set("call", roomId);
    else url.searchParams.delete("call");
    try { history.replaceState(history.state, "", url); } catch { /* restricted frame */ }
  }

  async function startRoom(opts?: { duo?: boolean; local?: boolean }): Promise<string | null> {
    claimMode("call");
    const session = ++callSession;
    hooks.closePanel();
    unlockAudio();
    hideInvite();
    scene.clearPreview();
    clearWaitingDelighted(scene);
    saveMine();
    viewTarget = "me";
    uiHidden = false;
    drawerOpen = false;
    peerMuted = false;
    remoteAudio.muted = false;
    peerLook = null;
    peerConnected = false;
    peerDuo = false;
    resetAttempt();
    reactions.reset();
    void ear.check();
    phase = "creating";
    if (opts?.duo !== undefined) hooks.duo.setActive(opts.duo);
    syncUi();

    await acquireMic();
    if (session !== callSession) return null;
    let tr: SignalTransport = opts?.local ? localTransport() : convexTransport();
    let created = await tr.create(myLook);
    if (!created.ok && tr.kind === "convex" && (created.error.startsWith("http_404") || created.error.startsWith("http_502"))) {
      tr = localTransport();
      created = await tr.create(myLook);
    }
    if (session !== callSession) { tr.close(); return null; }
    if (!created.ok) {
      phase = "idle";
      toast(created.error === "rate_limited" ? "Too many new calls. Wait up to 10 minutes and try again." : "Could not start a call room. Try again.");
      syncUi();
      return null;
    }

    transport = tr;
    roomId = created.roomId;
    peerId = created.peerId;
    secret = created.secret;
    role = "host";
    phase = "waiting";
    syncUrl();
    void setFaceTracking(true);
    void keepAwake();

    iceServers = created.iceServers;
    await sendOffer();
    if (session !== callSession) return null;
    startPolling();
    applyVoiceBinding();
    syncUi();
    toast(tr.kind === "local" ? "Local test room ready. Tap Copy to share." : "Call room ready. Send the link to your friend.");
    return roomId;
  }

  async function joinRoom(id: string, opts?: { duo?: boolean }): Promise<boolean> {
    const cleanId = id.trim().toLowerCase();
    if (!ROOM_RE.test(cleanId)) {
      toast("Enter a valid call code.");
      return false;
    }
    claimMode("call");
    const session = ++callSession;
    hooks.closePanel();
    unlockAudio();
    hideInvite();
    scene.clearPreview();
    clearWaitingDelighted(scene);
    saveMine();
    viewTarget = "me";
    uiHidden = false;
    drawerOpen = false;
    peerMuted = false;
    remoteAudio.muted = false;
    peerLook = null;
    peerConnected = false;
    peerDuo = false;
    resetAttempt();
    reactions.reset();
    void ear.check();
    phase = "joining";
    if (opts?.duo !== undefined) hooks.duo.setActive(opts.duo);
    syncUi();

    await acquireMic();
    if (session !== callSession) return false;
    const tr: SignalTransport = cleanId.startsWith("local-") ? localTransport() : convexTransport();
    const joined = await tr.join(cleanId, myLook);
    if (session !== callSession) { tr.close(); return false; }
    if (!joined.ok) {
      phase = "idle";
      const msg = joined.error === "room_full" ? "That call room already has two people."
        : joined.error === "ended" ? "That call has already ended."
        : joined.error === "http_0" ? "Can't reach the call. Check your connection and try again."
        : "Call room not found or expired.";
      toast(msg);
      syncUi();
      return false;
    }

    transport = tr;
    roomId = joined.roomId;
    peerId = joined.peerId;
    secret = joined.secret;
    role = joined.role;
    peerLook = joined.peerLook;
    phase = "connecting";
    lostAt = Date.now();
    syncUrl();
    void setFaceTracking(true);
    void keepAwake();

    iceServers = joined.iceServers;
    if (joined.offer) await answerOffer(joined.offer, joined.gen, joined.peerIce);
    if (session !== callSession) return false;
    startPolling();
    applyVoiceBinding();
    syncUi();
    return true;
  }

  function endCall(notify = true): void {
    if (phase === "idle") return;
    reactions.reset(); scene.react(null);
    peerTracked = false;
    resetCopy();
    callSession++;
    report(true);
    if (notify) {
      sendData({ t: "bye" });
      if (transport && roomId && peerId && secret) {
        void transport.signal({ roomId, peerId, secret, ended: true });
      }
    }
    clearTimeout(pollTimer); pollTimer = 0;
    clearTimeout(iceFlushTimer); iceFlushTimer = 0;
    clearTimeout(lookDebounce); lookDebounce = 0;
    cancelAnimationFrame(levelRaf); levelRaf = 0;
    remoteLevel = 0; localLevel = 0;
    remoteSource?.disconnect(); remoteSource = null;
    remoteAnalyser = null; remoteData = null;
    localAnalyser = null; localData = null;
    ensureSelfScene(false);
    void setFaceTracking(false);
    if (micStream) { for (const t of micStream.getTracks()) t.stop(); micStream = null; }
    try { dc?.close(); } catch { /* ignore */ } dc = poseDc = null;
    const conn = pc; pc = null;
    try { conn?.close(); } catch { /* ignore */ }
    void wakeLock?.release(); wakeLock = null;
    resetAttempt();
    transport?.close(); transport = null;
    remoteAudio.srcObject = null;
    scene.setVoiceSource(null);
    scene.setTracking(null);
    scene.setRawFace(null);
    clearWaitingDelighted(scene);
    setAudioSession("auto");

    const wasNotMe = viewTarget !== "me";
    phase = "idle";
    roomId = null; peerId = null; secret = null; role = null;
    peerConnected = false; peerLook = null; peerDuo = false;
    peerMuted = false; remoteAudio.muted = false;
    viewTarget = "me"; uiHidden = false; drawerOpen = false;
    syncUrl();
    if (wasNotMe) applyStageLook(myLook);
    syncUi();
  }

  function syncUi(): void {
    const active = phase !== "idle";
    document.body.classList.toggle("call-on", active);
    document.body.classList.toggle("call-minimal", active && uiHidden);
    callBar.hidden = !active || uiHidden;
    inviteCopy.hidden = role !== "host" || phase !== "waiting" || !roomId;
    callCopyIco.hidden = !inviteCopy.hidden;
    callCopyIco.disabled = !roomId;
    callCopyBtn.disabled = callCopyDuoBtn.disabled = !roomId;
    callRestore.hidden = !active || !uiHidden;
    callDrawer.hidden = !active || !drawerOpen || uiHidden;
    callDrawerBtn.setAttribute("aria-expanded", String(drawerOpen));
    const duoOn = hooks.duo.view.active;

    if (active) {
      callCode.textContent = roomId ?? "";
      const label = phase === "live"
        ? (peerDuo ? "Live · Friend in Duo" : "Live")
        : phase === "waiting" ? "Waiting for friend…"
        : phase === "creating" ? "Creating room…"
        : !navigator.onLine ? "You're offline"
        : everLive ? "Reconnecting…"
        : "Connecting…";
      callStatus.textContent = label;
      const dotState = phase === "live" ? "live" : "wait";
      callDot.dataset.state = dotState;
      callRestoreDot.dataset.state = dotState;
      callViewPeer.disabled = !peerConnected && !peerLook;
      callViewPeer.setAttribute("aria-pressed", String(viewTarget === "peer"));
      callViewSplit.setAttribute("aria-pressed", String(viewTarget === "split"));
      callViewMe.setAttribute("aria-pressed", String(viewTarget === "me"));
      callModeDuo.setAttribute("aria-pressed", String(duoOn));
      const micOff = micMuted || !micStream;
      callMicBtn.setAttribute("aria-pressed", String(!micOff));
      callMicBtn.dataset.muted = String(micOff);
      callMicBtn.setAttribute("aria-label", !micStream ? "No microphone" : micMuted ? "Unmute me" : "Mute me");
      callSpkBtn.setAttribute("aria-pressed", String(!peerMuted));
      callSpkBtn.dataset.muted = String(peerMuted);
      callSpkBtn.setAttribute("aria-label", peerMuted ? "Unmute friend" : "Mute friend");
      callFaceBtn.disabled = !roomId;
      callFaceBtn.setAttribute("aria-pressed", String(faceRequested));
      callFaceBtn.setAttribute("aria-label", faceRequested ? "Turn off face tracking" : "Turn on face tracking");
      const match = myStyleId();
      if (document.activeElement !== callMyStyle) callMyStyle.value = match;
      showReactions(match);
      autoNote.textContent = !autoOn() ? "Your avatar only plays the moves you tap."
        : ear.state === "ready" ? "Your avatar reacts to what you say and when your friend pauses. Your words are read on this device."
        : "Your avatar reacts when your friend pauses.";
      autoWords.hidden = !autoOn() || (ear.state !== "setup" && ear.state !== "installing");
      autoWords.disabled = ear.state === "installing";
      autoWords.textContent = ear.state === "installing" ? "Setting up…" : "React to my words too";
    }

    syncEar();

    settingsNote.textContent = active
      ? `In call room ${roomId}. Copy the link so a friend can join in Call or Duo mode.`
      : "Start a live browser call. Both people pick any avatar and can switch between Call mode and Duo hologram mode.";
    startBtn.disabled = active;
    startDuoBtn.disabled = active;
    joinBtn.disabled = active;
    dockCallBtn?.setAttribute("aria-pressed", String(active));
  }

  const manualLink = document.createElement("input");
  manualLink.className = "cb-manual";
  manualLink.readOnly = true;
  manualLink.setAttribute("aria-label", "Call link to copy");
  manualLink.onclick = () => manualLink.select();
  let copyRequest = 0;
  let copyTimer = 0;
  let copiedButton: HTMLButtonElement | null = null;
  let originalLabel = "";

  function resetCopy(): void {
    copyRequest++;
    clearTimeout(copyTimer);
    manualLink.remove();
    if (!copiedButton) return;
    delete copiedButton.dataset.copied;
    const label = copiedButton.querySelector("span");
    if (label) label.textContent = originalLabel;
    copiedButton = null;
  }

  async function copyLink(button: HTMLButtonElement, duo: boolean, explicitId?: string): Promise<void> {
    if (!explicitId && !roomId) return;
    resetCopy();
    const request = copyRequest;
    const href = callLink(duo, explicitId);
    try {
      // Start the write in the tap handler while Safari still has user activation.
      await navigator.clipboard.writeText(href);
    } catch {
      if (request !== copyRequest) return;
      manualLink.value = href;
      if (button === joinCopyBtn) joinNote.before(manualLink);
      else inviteCopy.before(manualLink);
      manualLink.focus({ preventScroll: true });
      manualLink.select();
      manualLink.setSelectionRange(0, href.length);
      let copied = false;
      try { copied = document.execCommand("copy"); } catch { /* Keep the link selected. */ }
      if (!copied) {
        toast("Touch and hold the link, then choose Copy.");
        return;
      }
      manualLink.remove();
      button.focus({ preventScroll: true });
    }
    if (request !== copyRequest) return;
    copiedButton = button;
    button.dataset.copied = "true";
    const label = button.querySelector("span");
    if (label) {
      originalLabel = label.textContent ?? "";
      label.textContent = "Copied";
    }
    toast(duo ? "Duo call link copied." : "Call link copied.");
    copyTimer = window.setTimeout(resetCopy, 2200);
  }

  // ---- Wire DOM controls ----
  startBtn.onclick = () => void startRoom({ duo: false });
  startDuoBtn.onclick = () => void startRoom({ duo: true });
  if (dockCallBtn) dockCallBtn.onclick = () => {
    if (phase === "idle") void startRoom({ duo: hooks.duo.view.active });
    else setUiHidden(false);
  };
  function previewCode(): void {
    const code = joinInput.value.trim().toLowerCase();
    if (!ROOM_RE.test(code)) { toast("Enter a valid call code."); return; }
    if (phase === "idle") openInvite(code, hooks.duo.view.active);
  }
  joinBtn.onclick = previewCode;
  joinInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); previewCode(); }
  });

  callViewPeer.onclick = () => setViewTarget("peer");
  callViewSplit.onclick = () => setViewTarget("split");
  callViewMe.onclick = () => setViewTarget("me");
  callModeDuo.onclick = () => setCallMode(!hooks.duo.view.active);
  callDrawerBtn.onclick = () => setDrawerOpen(!drawerOpen);
  callDrawerClose.onclick = () => setDrawerOpen(false);
  callHideBtn.onclick = () => setUiHidden(true);
  callRestore.onclick = () => setUiHidden(false);
  for (const button of [inviteCopy, callCopyIco]) {
    button.onclick = () => void copyLink(button, hooks.duo.view.active);
  }
  callCopyBtn.onclick = () => void copyLink(callCopyBtn, false);
  callCopyDuoBtn.onclick = () => void copyLink(callCopyDuoBtn, true);
  callMyStyle.onchange = () => setMyStyle(callMyStyle.value as StyleId);
  callEditMe.onclick = () => {
    setDrawerOpen(false);
    if (viewTarget !== "me") setViewTarget("me");
    hooks.openLookEditor();
  };
  callMicBtn.onclick = () => {
    if (!micStream) {
      void acquireMic().then(() => {
        const track = micStream?.getAudioTracks()[0];
        if (track && pc) void audioLane(pc)?.sender.replaceTrack(track);
        syncUi();
      });
      return;
    }
    setMicMuted(!micMuted);
  };
  callSpkBtn.onclick = () => setPeerMuted(!peerMuted);
  callFaceBtn.onclick = () => void setFaceTracking(!faceRequested);
  callEndBtn.onclick = () => endCall(true);

  autoWords.onclick = () => void ear.install().then((ok) => {
    if (!ok) toast("This browser couldn't set up speech on your device.");
  });

  // Join invite card (when someone opens ?call=<roomId>).
  let inviteRoom = "";
  let inviteDuo = false;
  const preview = $<HTMLCanvasElement>("calljoin-preview");
  const ctx = preview.getContext("2d");
  const count = $("calljoin-count");
  let previousDuo = false, nextFrame = 0;

  // Copy before WebGL discards the frame. The picker needs no second scene or media stream.
  function drawInvite(): void {
    const now = performance.now(), source = scene.canvas;
    if (!ctx || now < nextFrame || !source.width || !source.height) return;
    nextFrame = now + 1000 / 15;
    const side = Math.min(source.width, source.height);
    // Tall phone stages put the eyes above centre. Leave room for hair in the square crop.
    const headroom = inviteDuo || scene.styleId === "visi" || scene.styleId === "lumi" || scene.styleId === "sila" || scene.styleId === "baymax" ? 0 : side * .23;
    const top = Math.max(0, (source.height - side) / 2 - headroom);
    ctx.clearRect(0, 0, preview.width, preview.height);
    ctx.drawImage(source, (source.width - side) / 2, top, side, side, 0, 0, preview.width, preview.height);
    if (joinStyleSel.value !== scene.styleId) syncPicker();
  }
  function syncPicker(): void {
    joinStyleSel.value = scene.styleId;
    const index = joinStyleSel.selectedIndex;
    count.textContent = (index + 1) + " of " + joinStyleSel.length;
    count.setAttribute("aria-label", joinStyleSel.options[index].text + ", " + count.textContent);
  }
  function hideInvite(): void {
    resetCopy();
    scene.onInviteFrame = null;
    joinCard.hidden = true;
  }
  function previewMode(duo: boolean): void {
    resetCopy();
    inviteDuo = duo;
    hooks.duo.setActive(duo);
    joinModeStd.setAttribute("aria-pressed", String(!duo));
    joinModeDuo.setAttribute("aria-pressed", String(duo));
    joinNote.textContent = duo
      ? "Duo shows your avatar as a hologram. Face tracking starts after you join."
      : "Only you can see this preview. Face tracking starts after you join.";
  }
  function openInvite(code: string, duo: boolean): void {
    hooks.closePanel();
    clearWaitingDelighted(scene);
    inviteRoom = code;
    previousDuo = hooks.duo.view.active;
    joinCodeEl.textContent = code;
    syncPicker();
    previewMode(duo);
    joinCard.hidden = false;
    nextFrame = 0;
    scene.onInviteFrame = drawInvite;
    joinStyleSel.focus({ preventScroll: true });
  }
  joinCopyBtn.onclick = () => void copyLink(joinCopyBtn, inviteDuo, inviteRoom);
  function chooseAvatar(): void {
    scene.clearPreview();
    scene.setStyle(joinStyleSel.value as StyleId);
    myLook = serializeLook(scene, hooks.shareVisi());
    hooks.sync();
    syncPicker();
    nextFrame = 0;
  }
  joinStyleSel.onchange = chooseAvatar;
  function stepAvatar(delta: number): void {
    const n = joinStyleSel.length;
    joinStyleSel.selectedIndex = (joinStyleSel.selectedIndex + delta + n) % n;
    chooseAvatar();
  }
  $("calljoin-prev").onclick = () => stepAvatar(-1);
  $("calljoin-next").onclick = () => stepAvatar(1);
  joinModeStd.onclick = () => previewMode(false);
  joinModeDuo.onclick = () => previewMode(true);
  joinGoBtn.onclick = () => {
    void joinRoom(inviteRoom, { duo: inviteDuo });
  };
  joinCancelBtn.onclick = () => {
    hideInvite();
    hooks.duo.setActive(previousDuo);
    const url = new URL(location.href);
    url.searchParams.delete("call");
    try { history.replaceState(history.state, "", url); } catch { /* ignore */ }
  };

  registerMode("call", { label: "Call room", isOn: () => phase !== "idle", off: () => endCall(true) });
  addEventListener("pagehide", () => { if (phase !== "idle") endCall(true); });

  const params = new URLSearchParams(location.search);
  const invited = params.get("call")?.trim().toLowerCase() ?? "";
  if (invited && ROOM_RE.test(invited)) {
    openInvite(invited, params.get("duo") === "1");
  }

  syncUi();

  return {
    state: () => ({
      phase, roomId, role, viewTarget, duo: hooks.duo.view.active, uiHidden, drawerOpen, micMuted, peerMuted, faceOn,
      peerConnected, attempt: gen, peerLook, myLook, transport: transport?.kind ?? null, sentPoses, recvPoses, remoteLevel,
    }),
    startRoom,
    joinRoom,
    endCall: () => endCall(true),
    setViewTarget,
    setCallMode,
    setUiHidden,
    setDrawerOpen,
    setMyStyle,
    sendGesture,
    hear,
    levels: (now, mine, friend) => { if (autoOn()) reactions.step(now, mine, friend); },
  };
}
