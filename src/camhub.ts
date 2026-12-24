// 1.18.0: one camera stream and one MediaPipe FaceLandmarker for camera tracking.
// Each feature acquires the camera under its own name; the tracks stop when the last one releases it.
// Detection runs once per new video frame, only while at least one feature is subscribed.
// 1.25.13: frames come from requestVideoFrameCallback where the browser has it (rAF polling otherwise), detection pauses while the tab
// is hidden, and every detect is timed for the ?trackdebug=1 HUD (stats).
const MP_VERSION = "0.10.14";
export const MP_BASE = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@" + MP_VERSION;
const MP_MODEL = "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";

export interface Category { categoryName: string; score: number }
export interface Pt { x: number; y: number; z?: number }
export interface FLResult { faceLandmarks?: Pt[][]; faceBlendshapes?: { categories: Category[] }[]; facialTransformationMatrixes?: { data: number[] | Float32Array }[] }
interface FaceLandmarker { detectForVideo(v: HTMLVideoElement, t: number): FLResult; close(): void }
interface VisionModule {
  FilesetResolver: { forVisionTasks(base: string): Promise<unknown> };
  FaceLandmarker: { createFromOptions(fs: unknown, o: Record<string, unknown>): Promise<FaceLandmarker> };
}
export type FaceListener = (res: FLResult | null, now: number) => void;
export interface TrackStats { mode: "rvfc" | "raf"; delegate: "GPU" | "CPU" | "stub" | ""; lastMs: number; avgMs: number; fps: number; lagMs: number | null; paused: boolean; frames: number }
type VFCMeta = { captureTime?: number; presentationTime?: number; expectedDisplayTime?: number };
type VFCVideo = HTMLVideoElement & { requestVideoFrameCallback?: (cb: (now: number, meta: VFCMeta) => void) => number; cancelVideoFrameCallback?: (id: number) => void };

export class CamHub {
  readonly video: HTMLVideoElement;
  stream: MediaStream | null = null;
  private users = new Set<string>();
  private pending: Promise<MediaStream> | null = null;
  private landmarker: FaceLandmarker | null = null;
  private loadP: Promise<FaceLandmarker> | null = null;
  private listeners = new Map<string, FaceListener>();
  private raf = 0; private lastT = -1; private vfc = 0;
  /** 1.25.13: timing for the tracker HUD. */
  stats: TrackStats = { mode: "raf", delegate: "", lastMs: 0, avgMs: 0, fps: 0, lagMs: null, paused: false, frames: 0 };
  private fpsT: number[] = [];
  /** Frames analysed since the stream started (test hook). */
  frames = 0;
  last: FLResult | null = null;
  private changeCbs: (() => void)[] = [];
  constructor(video: HTMLVideoElement) {
    this.video = video;
    this.stats.mode = typeof (video as VFCVideo).requestVideoFrameCallback === "function" ? "rvfc" : "raf";
    document.addEventListener("visibilitychange", () => {
      this.stats.paused = document.hidden;
      if (document.hidden) this.stop(); else this.kick();
    });
  }
  private stop(): void {
    cancelAnimationFrame(this.raf); this.raf = 0;
    if (this.vfc) { (this.video as VFCVideo).cancelVideoFrameCallback?.(this.vfc); this.vfc = 0; }
  }
  get active(): boolean { return !!this.stream; }
  get userList(): string[] { return [...this.users]; }
  onChange(cb: () => void): void { this.changeCbs.push(cb); }
  private changed(): void { for (const cb of this.changeCbs) cb(); }

  /** Get the shared camera stream for a feature. Reuses the live stream if there is one. */
  async acquire(user: string): Promise<MediaStream> {
    if (this.stream) { this.users.add(user); this.changed(); return this.stream; }
    if (!this.pending) {
      this.pending = navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } }, audio: false });
    }
    let s: MediaStream;
    try { s = await this.pending; } finally { this.pending = null; }
    if (!this.stream) {
      this.stream = s; this.frames = 0; this.lastT = -1;
      const v = this.video; v.srcObject = s; v.muted = true; v.playsInline = true;
      try { await v.play(); } catch { /* muted autoplay is allowed */ }
    } else if (s !== this.stream) { for (const t of s.getTracks()) t.stop(); }
    this.users.add(user); this.changed(); this.kick();
    return this.stream;
  }
  /** Drop a feature's hold on the camera. The tracks stop when nobody holds it. */
  release(user: string): void {
    this.users.delete(user); this.listeners.delete(user);
    if (this.users.size === 0 && this.stream) {
      for (const t of this.stream.getTracks()) t.stop();
      this.stream = null; this.video.srcObject = null; this.last = null;
    }
    if (this.listeners.size === 0 || !this.stream) this.stop();
    this.changed();
  }
  loadLandmarker(): Promise<FaceLandmarker> {
    if (this.landmarker) return Promise.resolve(this.landmarker);
    if (!this.loadP) {
      this.loadP = (async () => {
        // test hook: scripts/v58-test.mjs installs a stub landmarker so blendshapes can be scripted without the CDN model
        const stub = (window as unknown as { __broskiStubLandmarker?: FaceLandmarker }).__broskiStubLandmarker;
        if (stub) { this.stats.delegate = "stub"; this.landmarker = stub; return stub; }
        const mod = (await import(/* @vite-ignore */ MP_BASE + "/vision_bundle.mjs")) as VisionModule;
        const fs = await mod.FilesetResolver.forVisionTasks(MP_BASE + "/wasm");
        const opts = (delegate: "GPU" | "CPU"): Record<string, unknown> => ({ baseOptions: { modelAssetPath: MP_MODEL, delegate }, runningMode: "VIDEO", numFaces: 1, outputFaceBlendshapes: true, outputFacialTransformationMatrixes: true });
        let lm: FaceLandmarker;
        try { lm = await mod.FaceLandmarker.createFromOptions(fs, opts("GPU")); this.stats.delegate = "GPU"; } catch { lm = await mod.FaceLandmarker.createFromOptions(fs, opts("CPU")); this.stats.delegate = "CPU"; }
        this.landmarker = lm; return lm;
      })();
      this.loadP.catch(() => { this.loadP = null; });
    }
    return this.loadP;
  }
  subscribe(user: string, cb: FaceListener): void { this.listeners.set(user, cb); this.kick(); }
  unsubscribe(user: string): void { this.listeners.delete(user); if (this.listeners.size === 0) this.stop(); }
  private kick(): void {
    if (!this.stream || !this.landmarker || !this.listeners.size || document.hidden) return;
    const v = this.video as VFCVideo;
    if (!this.vfc && this.stats.mode === "rvfc" && v.requestVideoFrameCallback) this.vfc = v.requestVideoFrameCallback(this.onFrame);
    // the rAF loop always runs as a watchdog: some browsers stop video frame callbacks for a video that is offscreen (our hidden self view)
    if (!this.raf) this.raf = requestAnimationFrame(this.loop);
  }
  private lastVfc = -1;
  /** Which path delivered the newest frame (test hook). */
  via: "rvfc" | "raf" | "" = "";
  /** Frames detected through each path (test hook and HUD). */
  viaCount = { rvfc: 0, raf: 0 };
  /** requestVideoFrameCallback: runs once per new camera frame, with its capture time when the browser knows it. */
  private onFrame = (_now: number, meta: VFCMeta): void => {
    this.vfc = 0;
    if (!this.stream || !this.landmarker || this.listeners.size === 0 || document.hidden) return;
    this.kick();
    this.lastVfc = performance.now(); this.lastT = this.video.currentTime; this.via = "rvfc"; this.viaCount.rvfc++;
    this.detect(meta.captureTime ?? null);
  };
  private loop = (): void => {
    this.raf = 0;
    if (!this.stream || !this.landmarker || this.listeners.size === 0 || document.hidden) return;
    this.kick();
    const v = this.video;
    if (this.stats.mode === "rvfc" && performance.now() - this.lastVfc < 500) return;   // frame callbacks are flowing (a 30 fps camera sends one every 33 ms)
    if (v.readyState < 2 || v.currentTime === this.lastT) return;
    this.lastT = v.currentTime; this.via = "raf"; this.viaCount.raf++;
    this.detect(null);
  };
  private detect(captured: number | null): void {
    const v = this.video;
    if (v.readyState < 2) return;
    let res: FLResult | null = null;
    const t0 = performance.now();
    try { res = this.landmarker!.detectForVideo(v, t0); } catch { return; }
    this.frames++;
    const now = performance.now(), st = this.stats;
    st.lastMs = now - t0; st.avgMs = st.frames ? st.avgMs + (st.lastMs - st.avgMs) * 0.1 : st.lastMs; st.frames = this.frames;
    this.fpsT.push(now); while (this.fpsT.length && now - this.fpsT[0] > 1000) this.fpsT.shift(); st.fps = this.fpsT.length;
    st.lagMs = captured !== null && captured > 0 && now - captured < 5000 ? now - captured : null;
    const hasFace = !!res && !!res.facialTransformationMatrixes?.[0]?.data && !!res.faceBlendshapes?.[0]?.categories;
    this.last = hasFace ? res : null;
    for (const cb of this.listeners.values()) { try { cb(this.last, now); } catch (e) { console.warn(e); } }
  };
}

export const bs = (cats: Category[], n: string): number => { for (const c of cats) if (c.categoryName === n) return c.score; return 0; };
