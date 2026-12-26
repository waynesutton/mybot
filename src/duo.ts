// Duo view: the avatar as a small hologram that holds its place while you move your head. This file owns the controls,
// the eye input (camera, pointer, touch, keys), the fold (segments, posture, motion sensor) and the on-page preview.
// The drawing is in duo-stage.ts and the geometry in duo-math.ts.
import { syncRange } from "./range";
import { MOOD_OPTIONS, STYLES } from "./engine";
import type { BroskiScene, FeelingId, StyleId } from "./engine";
import type { CamHub, FLResult } from "./camhub";
import { cameraMove, clamp, eyeFromIris, foldLine, restTilt } from "./duo-math";
import type { Eye, Layout } from "./duo-math";
import { DuoView } from "./duo-stage";
import { toast } from "./modes";
import { OneEuro } from "./oneeuro";

type EyeMode = "camera" | "drag" | "drift";
type Posture = "auto" | "flat" | "folded";
/** What people pick. Quarter and Half are both folded, at different angles. */
type Pose = "auto" | "flat" | "quarter" | "half";
type Screen = "flat" | "folded" | "closed";
type FoldSource = "segments" | "screen" | "middle" | "estimate";
interface Box { top: number; bottom: number; left: number; right: number }
const STAGES = ["glow", "dots", "lines", "off"] as const;
type StageLook = typeof STAGES[number];
/** `learned` is set once someone has pinched or placed the avatar, so the hint can stop repeating itself. */
interface Saved { posture: Posture; angle: number; stage: StageLook; learned: boolean }
interface Hooks { styles: StyleId[]; chooseStyle(id: StyleId): void; chooseMood(id: FeelingId): void; sync(): void }
type MotionAccess = typeof DeviceOrientationEvent & { requestPermission?: () => Promise<PermissionState> };
// Both APIs are previews, so neither is in TypeScript's DOM types yet.
type FoldWindow = Window & { viewport?: { segments?: Box[] | null } };
type FoldNavigator = Navigator & { devicePosture?: EventTarget & { type: string }; standalone?: boolean };

const KEY = "broski-duo", USER = "duo", REACH = { x: .62, y: .42 };
const SCREENS = { portrait: [669, 902], landscape: [951, 620], closed: [382, 618] } as const;
/** How far Above lifts the avatar off the fold, in the same percent as Up / down. */
const ABOVE = 13;
/** Half-open on a desk, and a quarter open in the hand. Anything from 120 degrees up reads as a quarter. */
const FOLDS = { quarter: 135, half: 105 } as const, QUARTER = 120;
const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };

const el = <T extends Element = HTMLElement>(id: string): T => document.getElementById(id) as unknown as T;
const all = (selector: string): NodeListOf<HTMLElement> => document.querySelectorAll<HTMLElement>(selector);
const press = (b: Element, on: boolean): void => b.setAttribute("aria-pressed", String(on));

function load(): Saved {
  const made: Saved = { posture: "auto", angle: 105, stage: "lines", learned: false };
  try {
    // `hologram` was the on and off switch before the stage had four looks.
    const s = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Saved> & { hologram?: boolean };
    if (s.posture === "flat" || s.posture === "folded") made.posture = s.posture;
    if (typeof s.angle === "number" && s.angle >= 90 && s.angle <= 180) made.angle = s.angle;
    if (s.stage && STAGES.includes(s.stage)) made.stage = s.stage; else if (s.hologram === false) made.stage = "off";
    made.learned = s.learned === true;
  } catch { /* storage blocked or an old value */ }
  return made;
}

/** The viewer's position from the shared face tracker: filtered, and measured from wherever they first sat. */
class EyeCamera {
  private fx = new OneEuro(1.2, 1.4, 1); private fy = new OneEuro(1.2, 1.4, 1);
  // Distance comes from a few pixels of iris gap, so it is far noisier. A lower cutoff trades lag for a steady picture.
  private fz = new OneEuro(.5, .5, .7);
  private first: { x: number; y: number; z: number }[] = [];
  private rest: { x: number; y: number; z: number } | null = null;
  private at = 0; seen = 0;
  reset(): void { this.first = []; this.rest = null; this.fx.reset(); this.fy.reset(); this.fz.reset(); this.at = 0; }
  read(res: FLResult | null, width: number, height: number, now: number): { x: number; y: number; z: number } | null {
    const marks = res?.faceLandmarks?.[0], a = marks?.[468], b = marks?.[473];
    const raw = a && b ? eyeFromIris(a, b, width, height) : null;
    if (!raw) return null;
    this.seen = now;
    if (!this.rest) {
      this.first.push(raw);
      if (this.first.length < 8) return null;
      const mid = (k: "x" | "y" | "z"): number => this.first.map(v => v[k]).sort((p, q) => p - q)[4];
      this.rest = { x: mid("x"), y: mid("y"), z: mid("z") };
    }
    const dt = this.at ? (now - this.at) / 1000 : 0, r = this.rest; this.at = now;
    return { x: this.fx.step((raw.x - r.x) / r.z, dt), y: this.fy.step((raw.y - r.y) / r.z, dt), z: this.fz.step(raw.z / r.z - 1, dt) };
  }
}

export function initDuo(scene: BroskiScene, hub: CamHub, hooks: Hooks) {
  const view = new DuoView(scene.gl), saved = load(), nav = navigator as FoldNavigator;
  scene.duo = view;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)"), stageEl = el("stage"), body = document.body;
  const lookPane = el("pane-look"), lookAdjust = el("look-duo-adjust"), options = el("duo-options");
  let lookOpen = false;
  const angle = el<HTMLInputElement>("duo-angle"), eyeNote = el("duo-eye-note"), layoutNote = el("duo-layout-note");
  let eyeMode: EyeMode = "drag", cameraState: "off" | "starting" | "on" = "off", request = 0;
  let source: FoldSource = "middle", lost = false;
  const tracker = new EyeCamera();

  // ----- the virtual eye -----
  function aim(next: Partial<Eye>): void {
    view.aim.x = clamp(next.x ?? view.aim.x, -.95, .95);
    view.aim.y = clamp(next.y ?? view.aim.y, -.8, .8);
    view.aim.z = clamp(next.z ?? view.aim.z, .55, 1.7);
  }
  function held(on: boolean): void { scene.duoMoved = on; scene.syncView(); }
  function center(): void { view.glide = .12; aim({ x: 0, y: 0, z: 1 }); tracker.reset(); held(false); }
  view.onHover = (x, y) => {
    // Hovering is not asking: with reduced motion the stage only moves when it is dragged.
    if (eyeMode !== "drag" || reduced.matches || placing) return;
    view.glide = .12; aim({ x: x * REACH.x, y: y * REACH.y });
  };
  view.onDrag = (dx, dy) => {
    // Your head does the looking while the camera is on, so a finger is free to move the avatar.
    if (placing || (cameraState === "on" && !reduced.matches)) { moveAvatar(1, dx, dy); return; }
    if (eyeMode === "drift") setEye("drag");
    view.glide = .05;
    const box = scene.canvas.getBoundingClientRect();
    aim({ x: view.aim.x + dx / box.width * 2 * REACH.x, y: view.aim.y - dy / box.height * 2 * REACH.y });
    held(true);
  };
  view.setPlacement = p => {
    view.size = clamp(p.size, 40, 200);
    const reach = view.layout === "book" ? 100 : 40;
    view.shift = clamp(p.shift, -reach, reach); view.rise = clamp(p.rise, -40, 40);
    setAuto(p.auto);
  };
  view.onPinch = (factor, at) => moveAvatar(1 / factor, at?.dx ?? 0, at?.dy ?? 0);

  // ----- placement -----
  let placing = false, trim = 0, commitTimer = 0;
  // Where the fingers have really got to. What shows is rounded and settles onto the centre line and the fold.
  const grip = { size: 100, rise: 0, shift: 0 };
  function takeGrip(): void { grip.size = view.size; grip.rise = view.rise; grip.shift = view.shift; }
  /** Pinch, two fingers, Place, the wheel and the keys all end here. Distances are in page px. */
  function moveAvatar(scale: number, dx: number, dy: number): void {
    const c = scene.canvas, shrink = c.clientWidth / Math.max(1, c.getBoundingClientRect().width), short = Math.min(c.clientWidth, c.clientHeight);
    const settle = (v: number): number => Math.abs(v) < 2 ? 0 : Math.round(v);
    view.auto = false;
    grip.size = clamp(grip.size * scale, 40, 200);
    // A book is wide enough to carry the avatar from one page to the other.
    const reach = view.layout === "book" ? 100 : 40;
    grip.rise = clamp(grip.rise - dy * shrink / short * 100, -40, 40);
    grip.shift = clamp(grip.shift + dx * shrink / short * 100, -reach, reach);
    view.size = Math.round(grip.size); view.rise = settle(grip.rise); view.shift = settle(grip.shift);
    if (!saved.learned) { saved.learned = true; save(); }
    showPlacement(); syncBar(); commitSoon();
  }
  /** The shift that puts the avatar across the fold of a book. */
  const toSpine = (): number => { const c = scene.canvas; return Math.round((scene.sideOnLeft ? -1 : 1) * c.clientWidth / 4 / Math.min(c.clientWidth, c.clientHeight) * 100); };
  const pose = (): Pose => saved.posture === "folded" ? (saved.angle >= QUARTER ? "quarter" : "half") : saved.posture;
  view.onFit = () => { takeGrip(); showPlacement(); syncBar(); };
  function nudge(key: string): boolean {
    const step = ARROWS[key];
    if (!step || !view.active) return false;
    if (placing) { const c = scene.canvas.getBoundingClientRect(), px = Math.min(c.width, c.height) * .02; moveAvatar(1, step[0] * px, -step[1] * px); return true; }
    if (eyeMode === "drift") setEye("drag");
    view.glide = .1;
    aim({ x: view.aim.x + step[0] * .07, y: view.aim.y + step[1] * .07 }); held(true);
    return true;
  }
  // Ahead of the joystick's own key handler, and only when no control wants the arrows for itself.
  addEventListener("keydown", e => {
    const t = e.target as HTMLElement | null;
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || !view.active || body.classList.contains("emote-on")) return;
    if (t?.closest?.("input,textarea,select,[role=radiogroup],[role=tablist],[role=menu],#panel,dialog,#handle")) return;
    const grow = placing ? ({ "+": 1.05, "=": 1.05, "-": 1 / 1.05 } as Record<string, number>)[e.key] : 0;
    if (grow) moveAvatar(grow, 0, 0); else if (placing && e.key === "Escape") setPlacing(false); else if (!nudge(e.key)) return;
    e.preventDefault(); e.stopImmediatePropagation();
  }, true);
  scene.canvas.addEventListener("broski-viewreset", () => { if (view.active) center(); });

  // ----- camera -----
  function onFace(res: FLResult | null, now: number): void {
    const v = hub.video, at = tracker.read(res, v.videoWidth || 640, v.videoHeight || 480, now);
    if (reduced.matches) return;
    if (!at) {
      // A blink or a fast turn drops a frame or two. Only go home when the face has really gone.
      if (now - tracker.seen > 600 && !lost) { lost = true; view.glide = .5; aim({ x: 0, y: 0, z: 1 }); notes(); }
      return;
    }
    if (lost) { lost = false; notes(); }
    view.glide = .03;
    aim(cameraMove(at, view.layout, view.angle));
  }
  const holding = (): boolean => cameraState !== "off";
  async function startCamera(): Promise<void> {
    if (cameraState !== "off") return;
    const mine = ++request;
    cameraState = "starting"; sync();
    const stale = (): boolean => mine !== request;
    // Turned off while the browser was still asking: hand the camera straight back.
    const drop = (): void => { if (!holding()) hub.release(USER); };
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("no camera");
      await hub.acquire(USER);
      if (stale()) { drop(); return; }
      await hub.loadLandmarker();
      if (stale()) { drop(); return; }
      tracker.reset(); lost = false; tracker.seen = performance.now();
      hub.subscribe(USER, onFace); cameraState = "on"; held(false); sync();
    } catch (error) {
      if (stale()) return;
      const blocked = error instanceof DOMException && error.name === "NotAllowedError";
      stopCamera(); eyeMode = "drag"; sync();
      toast(blocked ? "Camera blocked. Drag or use your mouse instead." : "Eye tracking could not start. Drag or use your mouse instead.");
    }
  }
  function stopCamera(): void {
    request++;
    if (cameraState === "off") return;
    cameraState = "off"; hub.release(USER); lost = false;
    view.glide = .3; aim({ x: 0, y: 0, z: 1 });
  }
  function setEye(mode: EyeMode): void {
    eyeMode = mode;
    if (mode === "camera") void startCamera(); else stopCamera();
    cancelAnimationFrame(driftFrame);
    if (mode === "drift") startDrift();
    sync();
  }

  // ----- the fold -----
  function segments(): Box[] | null {
    if (preview.open) return preview.segments && preview.screen === "folded" ? preview.boxes() : null;
    const list = (window as FoldWindow).viewport?.segments;
    return list && list.length === 2 ? [...list] : null;
  }
  /** Which iPhone Duo screen the page is on. `screen` keeps the outer size after the phone opens, so read the window. */
  function duoScreen(): "inner" | "outer" | null {
    if (preview.open || !matchMedia("(pointer: coarse)").matches) return null;
    const short = Math.min(outerWidth, outerHeight), long = Math.max(outerWidth, outerHeight);
    return short === 669 && long === 951 ? "inner" : short === 466 && long === 678 ? "outer" : null;
  }
  /** True when this browser can say whether the phone is folded. Safari 27.3 leaves both answers out. */
  const tellsFold = (): boolean => (window as FoldWindow).viewport?.segments !== undefined || !!nav.devicePosture;
  function findFold(): { layout: Layout; fold: number } {
    const box = preview.open ? { top: 0, left: 0 } : stageEl.getBoundingClientRect();
    const height = scene.canvas.clientHeight, width = scene.canvas.clientWidth, two = segments(), on = duoScreen();
    // Two pieces stacked are a phone on a desk. Two side by side are a book.
    const stacked = two && two[1].top >= two[0].bottom - 1, pages = two && !stacked && two[1].left >= two[0].right - 1;
    const full = preview.open || nav.standalone === true || matchMedia("(display-mode: standalone), (display-mode: fullscreen)").matches;
    const touch = matchMedia("(pointer: coarse)").matches;
    // The open iPhone Duo puts every Safari bar above the page, so the gap is exact. Other phones have some below, and a
    // desktop has no fold to line up with.
    const tall = on === "inner" ? outerHeight : touch ? window.screen.height : height, gap = Math.max(0, tall - innerHeight);
    const across = stacked ? (two[0].bottom + two[1].top) / 2 - box.top : foldLine({ height, screen: tall, offset: on === "inner" ? gap : Math.min(62, gap), full: full || !touch });
    const down = pages ? (two[0].right + two[1].left) / 2 - box.left : width / 2;
    source = two && (stacked || pages) ? "segments" : on === "inner" ? "screen" : full || !touch ? "middle" : "estimate";
    const posture = preview.open ? (preview.screen === "folded" ? "folded" : "flat") : on === "outer" ? "flat" : saved.posture;
    // Folded and sideways is a book, on the one phone that opens like one.
    const bent: Layout = pages || (!stacked && width > height && (preview.open || on === "inner")) ? "book" : "laptop";
    const folded = posture === "folded" || (posture === "auto" && (!!stacked || !!pages || (!two && nav.devicePosture?.type === "folded")));
    const layout = folded ? bent : "window";
    return { layout, fold: layout === "book" ? down : across };
  }
  function place(): void {
    if (!view.active) return;
    const { layout, fold: detected } = findFold(), changed = layout !== view.layout;
    const height = scene.canvas.clientHeight;
    const fold = layout === "laptop" ? clamp(detected + trim * height / 100, height * .3, height * .7) : detected;
    // A page always spans the open screen, so a book's fold is exact and has nothing to correct.
    el<HTMLInputElement>("duo-trim").disabled = layout !== "laptop";
    view.layout = layout; view.fold = fold; view.angle = preview.open ? preview.angle : saved.angle;
    view.hologram = saved.stage !== "off"; view.grid = saved.stage === "dots" ? 1 : saved.stage === "lines" ? 2 : 0;
    view.still = reduced.matches; view.ownScreen = preview.open;
    const laptop = layout === "laptop" && !preview.open;
    body.style.setProperty("--duo-fold", Math.round(fold) + "px");
    body.classList.toggle("duo-crease", layout !== "window"); body.classList.toggle("duo-spine", layout === "book"); body.classList.toggle("duo-book", layout === "book" && !preview.open);
    if (body.classList.toggle("duo-laptop", laptop) !== laptopWas) { laptopWas = laptop; dispatchEvent(new Event("resize")); }
    if (changed && cameraState === "on") tracker.reset();
    notes(); syncBar();
  }
  let laptopWas = false;
  addEventListener("resize", place);
  new ResizeObserver(place).observe(scene.canvas);
  nav.devicePosture?.addEventListener("change", place);
  for (const q of ["(vertical-viewport-segments: 2)", "(horizontal-viewport-segments: 2)"]) matchMedia(q).addEventListener("change", place);
  reduced.addEventListener("change", () => { if (eyeMode === "drift") setEye("drag"); place(); sync(); });

  // ----- motion sensor -----
  const motion = { on: false, pending: false, sign: 1, offset: 0, raw: null as number | null, timer: 0 };
  function onMotion(e: DeviceOrientationEvent): void {
    if (e.beta == null || !Number.isFinite(e.beta)) return;
    clearTimeout(motion.timer);
    // Lying flat reads 0 and standing up reads 90, so on a desk the sensor gives the angle from straight.
    motion.raw = 180 - motion.sign * e.beta;
    const next = clamp(motion.raw + motion.offset, 90, 180);
    if (Math.abs(next - saved.angle) < .6) return;
    saved.angle += (next - saved.angle) * .25; angleText(); view.angle = preview.open ? preview.angle : saved.angle;
  }
  function stopMotion(message?: string): void {
    motion.on = motion.pending = false; clearTimeout(motion.timer); removeEventListener("deviceorientation", onMotion);
    if (message) toast(message);
    sync();
  }
  async function startMotion(): Promise<void> {
    const sensor: MotionAccess | undefined = window.DeviceOrientationEvent;
    if (!window.isSecureContext || !sensor) { toast("Reading the fold needs a phone with motion sensors and HTTPS."); return; }
    motion.pending = true; sync();
    try {
      // iOS only asks from inside the tap itself.
      const allowed = sensor.requestPermission ? await sensor.requestPermission() : "granted";
      if (!motion.pending) return;
      if (allowed !== "granted") { stopMotion("Motion access is off. Use the Fold angle slider."); return; }
      motion.on = true; motion.pending = false; motion.offset = 0;
      addEventListener("deviceorientation", onMotion);
      motion.timer = window.setTimeout(() => stopMotion("No motion data. Use the Fold angle slider."), 5000);
      sync();
    } catch { stopMotion("Motion access is off. Use the Fold angle slider."); }
  }

  // ----- drift: the view sways by itself, so the depth shows without a camera -----
  let driftFrame = 0;
  function startDrift(): void {
    if (reduced.matches) { eyeMode = "drag"; toast("Drift is off because your device asks for less motion."); return; }
    const from = performance.now();
    const sway = (now: number): void => {
      if (eyeMode !== "drift" || !view.active) return;
      const t = (now - from) / 1000; view.glide = .1;
      aim({ x: .45 * Math.sin(t * .8), y: .14 * Math.sin(t * .53), z: 1 });
      driftFrame = requestAnimationFrame(sway);
    };
    driftFrame = requestAnimationFrame(sway);
  }

  // ----- controls -----
  function save(): void { try { localStorage.setItem(KEY, JSON.stringify({ ...saved, angle: Math.round(saved.angle) })); } catch { /* storage blocked */ } }
  function angleText(): void {
    const text = Math.round(saved.angle) + "°";
    el("duo-angle-value").textContent = text; angle.value = String(Math.round(saved.angle)); syncRange(angle); angle.setAttribute("aria-valuetext", text);
  }
  function setText(node: Element, text: string): void { if (node.textContent !== text) node.textContent = text; }
  function notes(): void {
    setText(eyeNote, reduced.matches && eyeMode === "camera" ? "Your device asks for less motion, so the stage only moves when you drag it." :
      cameraState === "starting" ? "Starting the camera. Frames stay on this device." :
      cameraState === "on" ? (lost ? "Looking for your face." : "Following your eyes. Frames stay on this device.") :
      eyeMode === "drift" ? "The view moves slowly by itself." : "Move the mouse, drag the avatar or use the arrow keys.");
    const where = source === "segments" || source === "screen" ? "Fold position read from the screen." : source === "estimate" ? "Fold position is estimated in a browser tab." : "Fold position is the middle of the screen.";
    setText(layoutNote, view.layout === "laptop" ? "Showing Laptop: the avatar stands on the fold. " + where : view.layout === "book" ? "Showing Book: the avatar has one page and the controls have the other." :
      duoScreen() === "outer" ? "Showing Window on the outer screen. Open the phone to use the fold." : "Showing Window: the avatar stands behind the glass. Choose Quarter or Half for a folded phone.");
  }
  function sync(): void {
    for (const id of ["duotoggle", "look-duotoggle"]) press(el(id), view.active);
    lookAdjust.hidden = !view.active; lookAdjust.setAttribute("aria-expanded", String(lookOpen));
    // Only Look can fold the controls away. Interact and the preview always show them while Duo view is on.
    options.hidden = !view.active || (!preview.open && !lookPane.hidden && !lookOpen);
    // The preview has its own posture and angle, for the phone it draws.
    el("duo-phone").hidden = preview.open;
    for (const b of all("[data-duo-eye]")) { press(b, b.dataset.duoEye === eyeMode); b.toggleAttribute("aria-busy", b.dataset.duoEye === "camera" && cameraState === "starting"); }
    for (const b of all("[data-duo-posture]")) press(b, b.dataset.duoPosture === pose());
    for (const b of all("[data-duo-stage]")) press(b, b.dataset.duoStage === saved.stage);
    press(el("duo-motion"), motion.on || motion.pending); el("duo-flip").hidden = !motion.on; press(el("duo-flip"), motion.sign < 0);
    el("duo-home").hidden = source !== "estimate";
    body.classList.toggle("duo-on", view.active);
    const black = view.active && saved.stage !== "off";
    if (body.classList.contains("duo-black") !== black) { body.classList.toggle("duo-black", black); hooks.sync(); }
    angleText(); notes(); syncBar();
  }
  // ----- the bar on the stage -----
  const bar = el("duobar"), guides = el("duoguides"), hint = el("db-hint"), track = el("db-track");
  function syncBar(): void {
    const on = cameraState !== "off", folded = view.layout === "laptop", book = view.layout === "book", rise = Math.round(view.rise), shift = Math.round(view.shift);
    bar.hidden = !view.active || preview.open || scene.focusId !== "full"; guides.hidden = !view.active || !placing;
    el("db-main").hidden = placing; el("db-placing").hidden = !placing;
    press(track, on); track.toggleAttribute("aria-busy", cameraState === "starting");
    const says = cameraState === "on" ? "Stop tracking" : on ? "Starting" : "Start head tracking";
    setText(track.querySelector("span")!, says); track.setAttribute("aria-label", says);
    // Safari cannot tell the page how far the phone is folded, so the open iPhone Duo gets a button that says it.
    const asks = duoScreen() === "inner" && !tellsFold(), now = view.layout === "window" ? "Flat" : saved.angle >= QUARTER ? "Quarter" : "Half", fold = el("db-fold");
    fold.hidden = !asks; setText(fold.querySelector("span")!, now); fold.setAttribute("aria-label", `Fold: ${now}. Tap to change`);
    for (const id of ["db-auto", "duo-auto"]) press(el(id), view.auto);
    setText(el("db-size"), Math.round(view.size) + "%");
    // Two quick spots for each layout: on or above the crease, the middle of the glass, or one page and across both.
    setText(el("db-on"), folded ? "On fold" : book ? "Page" : "Center"); press(el("db-on"), rise === 0 && (folded || !shift));
    setText(el("db-above"), book ? "On fold" : "Above"); el("db-above").hidden = !folded && !book; press(el("db-above"), book ? shift === toSpine() : rise === ABOVE);
    setText(hint, placing ? "Drag to move. Pinch to size." : cameraState === "on" ? (lost ? "Look at the front camera." : "") :
      on ? "Allow the camera to follow your head. Video stays on this device." : asks && saved.posture === "auto" ? "Phone folded? Tap Flat to match it." : saved.learned ? "" : "Pinch to size. Two fingers to move.");
    setText(el("duo-auto-note"), view.auto ? `Sized to ${Math.round(view.size)}% for this avatar and screen.` : "Off. Your own size and position are in use.");
    setText(el("duo-place"), placing ? "Done placing" : "Place avatar");
    measureBar();
  }
  const measureBar = (): void => {
    view.barTop = bar.offsetHeight ? bar.offsetTop : null;
    view.statusEnd = el("statusnote").textContent ? el("status").getBoundingClientRect().bottom : 0;
  };
  const barSize = new ResizeObserver(measureBar); for (const e of [bar, stageEl, el("status")]) barSize.observe(e);
  scene.canvas.addEventListener("broski-viewchange", syncBar);
  function setPlacing(on: boolean): void {
    if (on === placing) return;
    const from = document.activeElement;
    placing = on; body.classList.toggle("duo-placing", on); syncBar();
    // The button that was pressed has just gone, so keep the keyboard in the bar.
    if (from === el("db-place")) el("db-done").focus({ preventScroll: true }); else if (from === el("db-done")) el("db-place").focus({ preventScroll: true });
  }
  function setAuto(on: boolean): void {
    view.auto = on;
    if (!on) { view.size = Math.round(view.size); view.rise = Math.round(view.rise); view.shift = Math.round(view.shift); }
    takeGrip(); showPlacement(); commitPlacement(); syncBar();
  }
  // Keep the address shareable without adding a Back step for each toggle.
  function syncLink(): void {
    const url = new URL(location.href);
    const mode = preview.open ? "preview" : view.active ? "1" : null;
    if (mode) view.sharePlacement(url.searchParams);
    else for (const key of ["duoY", "duoSize", "duoX"]) url.searchParams.delete(key);
    if (mode) url.searchParams.set("duo", mode);
    else url.searchParams.delete("duo");
    if (url.href === location.href) return;
    try { history.replaceState(history.state, "", url); }
    catch { /* A restricted frame can still render Duo. */ }
  }
  function setActive(on: boolean): void {
    if (on === view.active) return;
    if (!on) { if (preview.open) closePreview(); setPlacing(false); stopCamera(); stopMotion(); cancelAnimationFrame(driftFrame); eyeMode = "drag"; scene.duoMoved = false; }
    view.active = on;
    syncLink();
    if (on) {
      // Start from the plain front view, so leaving puts the stage back exactly there.
      scene.resetView(); view.aim = { x: 0, y: 0, z: 1 }; view.eye = { ...view.aim }; place();
    } else {
      view.release(); body.classList.remove("duo-laptop", "duo-book", "duo-crease", "duo-spine");
      if (laptopWas) { laptopWas = false; dispatchEvent(new Event("resize")); }
    }
    scene.syncView(); sync();
  }
  track.onclick = () => setEye(eyeMode === "camera" ? "drag" : "camera");
  el("db-place").onclick = () => setPlacing(true); el("db-done").onclick = () => setPlacing(false); el("duo-place").onclick = () => setPlacing(!placing);
  el("db-auto").onclick = el("duo-auto").onclick = () => setAuto(!view.auto);
  el("db-fold").onclick = () => setPose(view.layout === "window" ? "quarter" : saved.angle >= QUARTER ? "half" : "flat");
  el("db-less").onclick = () => moveAvatar(1 / 1.08, 0, 0); el("db-more").onclick = () => moveAvatar(1.08, 0, 0);
  el("db-on").onclick = () => { grip.rise = 0; if (view.layout !== "laptop") grip.shift = 0; moveAvatar(1, 0, 0); };
  el("db-above").onclick = () => { if (view.layout === "book") grip.shift = toSpine(); else grip.rise = ABOVE; moveAvatar(1, 0, 0); };
  for (const b of all("[data-duo-stage]")) b.onclick = () => { saved.stage = b.dataset.duoStage as StageLook; save(); place(); sync(); };
  const fine = el("duo-fine"), fineBox = el("duo-fine-box");
  fine.onclick = () => { fineBox.hidden = !fineBox.hidden; fine.setAttribute("aria-expanded", String(!fineBox.hidden)); };
  {
    // The line itself is the control: put it on the crease and let go. The Fold line slider does the same from the keyboard.
    const line = guides.querySelector<HTMLElement>(".dg-fold")!;
    let from: number | null = null;
    line.onpointerdown = e => { from = e.clientY; if (e.isTrusted) line.setPointerCapture(e.pointerId); };
    line.onpointermove = e => {
      if (from === null) return;
      trim = clamp(trim + (e.clientY - from) / Math.max(1, scene.canvas.getBoundingClientRect().height) * 100, -12, 12); from = e.clientY;
      showPlacement(); place();
    };
    line.onpointerup = line.onpointercancel = () => { if (from !== null) { from = null; commitPlacement(); } };
  }
  el("duotoggle").onclick = () => setActive(!view.active);
  // Turning it on from Look opens the controls. A shared link leaves them closed.
  el("look-duotoggle").onclick = () => { lookOpen = !view.active; setActive(!view.active); };
  lookAdjust.onclick = () => { lookOpen = !lookOpen; sync(); };
  // Look, Interact and the preview share one set of controls, so they can never disagree.
  const shareOptions = (): void => {
    if (preview.open) el("dp-options").append(options); else if (lookPane.hidden) el("duo-preview-open").before(options); else lookAdjust.after(options);
    // The guides follow the picture: over the page, or over the drawn phone.
    if (preview.open) el("duoframe").append(guides); else bar.before(guides);
  };
  new MutationObserver(() => { shareOptions(); sync(); }).observe(lookPane, { attributes: true, attributeFilter: ["hidden"] });
  function setPose(to: Pose): void {
    saved.posture = to === "quarter" || to === "half" ? "folded" : to;
    if (to === "quarter" || to === "half") { saved.angle = FOLDS[to]; if (motion.on && motion.raw !== null) motion.offset = saved.angle - motion.raw; }
    save(); place(); sync();
  }
  for (const b of all("[data-duo-eye]")) b.onclick = () => setEye(b.dataset.duoEye as EyeMode);
  for (const b of all("[data-duo-posture]")) b.onclick = () => setPose(b.dataset.duoPosture as Pose);
  angle.oninput = () => {
    saved.angle = angle.valueAsNumber;
    // While the sensor runs, the slider says "it is really this", which corrects every later reading.
    if (motion.on && motion.raw !== null) motion.offset = saved.angle - motion.raw;
    save(); place(); sync();
  };
  el("duo-motion").onclick = () => motion.on || motion.pending ? stopMotion() : void startMotion();
  el("duo-flip").onclick = () => { motion.sign *= -1; motion.offset = 0; sync(); };

  // ----- iPhone Duo preview -----
  const root = el("duopreview"), pad = el("dp-pad"), picks = { style: el<HTMLSelectElement>("dp-style"), mood: el<HTMLSelectElement>("dp-mood") };
  const preview = {
    open: false, screen: "folded" as Screen, turned: false, angle: 105, segments: true, wasOn: false, timer: 0, back: null as HTMLElement | null,
    size(): readonly [number, number] { return SCREENS[this.screen === "closed" ? "closed" : this.turned ? "landscape" : "portrait"]; },
    boxes(): Box[] {
      const [w, h] = this.size();
      return this.turned ? [{ left: 0, right: w / 2, top: 0, bottom: h }, { left: w / 2, right: w, top: 0, bottom: h }] : [{ left: 0, right: w, top: 0, bottom: h / 2 }, { left: 0, right: w, top: h / 2, bottom: h }];
    },
  };
  for (const id of hooks.styles) picks.style.add(new Option(id === "person" ? "People" : STYLES.find(s => s.id === id)!.name, id));
  picks.mood.add(new Option("None", ""));
  for (const f of MOOD_OPTIONS) picks.mood.add(new Option(f.label, f.id));
  picks.style.onchange = () => hooks.chooseStyle(picks.style.value as StyleId);
  picks.mood.onchange = () => {
    const mood = picks.mood.value as FeelingId | "";
    if (mood) { if (scene.selectedMood !== mood) hooks.chooseMood(mood); } else if (scene.selectedMood) hooks.chooseMood(scene.selectedMood);
  };
  /** The drawn phone keeps real iPhone Duo pixels and is only shrunk on screen, so the perspective matches the device. */
  function fit(): void {
    if (!preview.open) return;
    const [w, h] = preview.size(), side = el("duopad-panel").getBoundingClientRect(), wide = innerWidth >= 760;
    const room = wide ? { w: innerWidth - side.width - 72, h: innerHeight - 56 } : { w: innerWidth - 40, h: innerHeight * .46 - 36 };
    const scale = Math.min(1, room.w / (w + 28), room.h / (h + 28));
    const left = (wide ? (innerWidth - side.width) / 2 : innerWidth / 2) - w * scale / 2, top = (wide ? innerHeight / 2 : innerHeight * .23 + 4) - h * scale / 2;
    for (const [k, v] of [["w", w + "px"], ["h", h + "px"], ["x", left + "px"], ["y", top + "px"], ["s", String(scale)]]) body.style.setProperty("--dp-" + k, v);
    root.dataset.screen = preview.screen; root.dataset.turned = String(preview.screen !== "closed" && preview.turned);
    place();
  }
  function drawSide(): void {
    if (preview.screen === "folded" && preview.turned) {
      // A book reads best from above: the fold at the back, both pages coming toward the viewer.
      const half = preview.angle * Math.PI / 360, X = 120, Y = 34, ex = clamp(X + 96 * view.eye.x, 8, 232), ey = clamp(Y + 82 * view.eye.z, 8, 124);
      const side = (way: number): string => `${X + way * 62 * Math.sin(half)} ${Y + 62 * Math.cos(half)}`;
      el("dp-body").setAttribute("d", `M${side(-1)}L${X} ${Y}L${side(1)}`);
      for (const [id, cx, cy] of [["dp-hinge", X, Y], ["dp-eye", ex, ey]] as const) { el(id).setAttribute("cx", String(cx)); el(id).setAttribute("cy", String(cy)); }
      el("dp-sight").setAttribute("d", `M${ex} ${ey}L${side(-1)}M${ex} ${ey}L${side(1)}`); setText(el("dp-label"), "From above, " + Math.round(preview.angle) + "°");
      return;
    }
    const a = preview.angle * Math.PI / 180, folded = preview.screen === "folded", flat = folded ? a : Math.PI, L = 62, x = 92, y = 104;
    // Seen from the viewer's left: the lower half runs toward them and the upper half swings up from the hinge.
    const tip = [x + L * Math.cos(flat), y - L * Math.sin(flat)];
    el("dp-body").setAttribute("d", preview.screen === "closed" ? `M${x} ${y}v-${L}` : `M${x + L} ${y}L${x} ${y}L${tip[0]} ${tip[1]}`);
    const hinge = el("dp-hinge"); hinge.setAttribute("cx", String(x)); hinge.setAttribute("cy", String(y));
    const upright = preview.screen !== "folded", t = upright ? .07 + view.eye.y : restTilt(preview.angle) + Math.atan(view.eye.y / view.eye.z), R = 96 * Math.min(1.25, view.eye.z);
    const ex = clamp(x + R * Math.cos(t), 8, 232), ey = clamp(y - R * Math.sin(t) - (preview.screen === "closed" ? L / 2 : 0), 8, 124);
    const eye = el("dp-eye"); eye.setAttribute("cx", String(ex)); eye.setAttribute("cy", String(ey));
    el("dp-sight").setAttribute("d", `M${ex} ${ey}L${x} ${y}M${ex} ${ey}L${preview.screen === "closed" ? x : tip[0]} ${preview.screen === "closed" ? y - L : tip[1]}`);
    setText(el("dp-label"), preview.screen === "closed" ? "Closed, outer screen" : preview.screen === "flat" ? "Flat, 180°" : "Fold " + Math.round(preview.angle) + "°");
  }
  function tick(): void {
    const r = view.readout;
    if (!r) return;
    const n = (v: number): string => (v < 0 ? "" : " ") + v.toFixed(3), [w, h] = preview.size();
    setText(el("dp-readout"), [
      `screen ${w} x ${h} px`, `layout ${r.layout}${r.layout !== "window" ? `  fold ${Math.round(r.fold)} px (${source})` : ""}`,
      `eye   x${n(r.eye[0])} y${n(r.eye[1])} z${n(r.eye[2])}`,
      ...r.panes.flatMap(p => [`${p.id}`, `  l${n(p.frustum.l)} r${n(p.frustum.r)}`, `  b${n(p.frustum.b)} t${n(p.frustum.t)} n${n(p.frustum.n)}`]),
    ].join("\n"));
    const dot = el("dp-dot"); dot.style.left = clamp(50 + view.aim.x / .95 * 50, 0, 100) + "%"; dot.style.top = clamp(50 - view.aim.y / .8 * 50, 0, 100) + "%";
    if (document.activeElement !== picks.style) picks.style.value = scene.styleId;
    if (document.activeElement !== picks.mood) picks.mood.value = scene.selectedMood ?? "";
    drawSide();
  }
  function syncPreview(): void {
    const pose = preview.screen !== "folded" ? preview.screen : preview.angle >= QUARTER ? "quarter" : "half";
    for (const b of all("[data-dp]")) press(b, b.dataset.dp === pose);
    el("dp-turn").hidden = preview.screen === "closed"; el("dp-turn").textContent = preview.turned ? "Turn upright" : "Turn sideways";
    const slider = el<HTMLInputElement>("dp-angle"); slider.disabled = preview.screen !== "folded"; slider.value = String(preview.angle);
    syncRange(slider);
    el("dp-angle-value").textContent = preview.angle + "°"; slider.setAttribute("aria-valuetext", preview.angle + "°");
    press(el("dp-segments"), preview.segments); fit(); tick();
  }
  function openPreview(): void {
    if (preview.open) return;
    preview.wasOn = view.active; preview.back = document.activeElement as HTMLElement | null; preview.angle = Math.round(saved.angle); preview.open = true;
    setPlacing(false); shareOptions();
    if (view.active) syncLink(); else setActive(true);
    root.hidden = false; body.classList.add("duo-preview");
    // The page behind must not take focus or scroll while the preview covers it.
    for (const id of ["hud", "panel", "aboutfab"]) { const n = document.getElementById(id); if (n) n.inert = true; }
    sync(); syncPreview(); el("duo-done").focus({ preventScroll: true });
    preview.timer = window.setInterval(tick, 100);
  }
  function closePreview(): void {
    if (!preview.open) return;
    preview.open = false; clearInterval(preview.timer); setPlacing(false); shareOptions(); root.hidden = true; body.classList.remove("duo-preview");
    for (const id of ["hud", "panel", "aboutfab"]) { const n = document.getElementById(id); if (n) n.inert = false; }
    if (eyeMode !== "drag") setEye("drag");
    center();
    if (!preview.wasOn) setActive(false); else { syncLink(); place(); sync(); }
    if (preview.back?.isConnected) preview.back.focus({ preventScroll: true });
  }
  el("duo-preview-open").onclick = openPreview; el("duo-done").onclick = closePreview;
  addEventListener("keydown", e => { if (preview.open && e.key === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); closePreview(); } }, true);
  for (const b of all("[data-dp]")) b.onclick = () => {
    const to = b.dataset.dp as "flat" | "quarter" | "half" | "closed";
    if (to === "quarter" || to === "half") { preview.screen = "folded"; preview.angle = FOLDS[to]; } else preview.screen = to;
    syncPreview();
  };
  el("dp-turn").onclick = () => { preview.turned = !preview.turned; syncPreview(); };
  el<HTMLInputElement>("dp-angle").oninput = e => { preview.angle = (e.target as HTMLInputElement).valueAsNumber; syncPreview(); };
  el("dp-segments").onclick = () => { preview.segments = !preview.segments; syncPreview(); };
  const steer = (e: PointerEvent): void => {
    const r = pad.getBoundingClientRect(); view.glide = .05;
    aim({ x: ((e.clientX - r.left) / r.width * 2 - 1) * .95, y: (1 - (e.clientY - r.top) / r.height * 2) * .8 }); tick();
  };
  pad.onpointerdown = e => { if (eyeMode !== "drag") setEye("drag"); if (e.isTrusted) pad.setPointerCapture(e.pointerId); steer(e); };
  pad.onpointermove = e => { if (e.buttons) steer(e); };
  addEventListener("resize", fit);

  // The physical crease depends on browser chrome. Only avatar framing travels with a link.
  const params = new URLSearchParams(location.search);
  const readPercent = (key: string, fallback: number, low: number, high: number): number => {
    const raw = params.get(key);
    return raw && /^-?\d+$/.test(raw) ? clamp(Number(raw), low, high) : fallback;
  };
  view.rise = readPercent("duoY", 0, -40, 40);
  view.size = readPercent("duoSize", 100, 40, 200);
  view.shift = readPercent("duoX", 0, -100, 100);
  // A link that carries a placement means it. Any other visit starts on Auto.
  view.auto = !params.has("duoY") && !params.has("duoSize") && !params.has("duoX");
  takeGrip();
  try { trim = clamp(Number(localStorage.getItem("duo-fold-offset")) || 0, -12, 12); } catch { /* private storage */ }
  const keys = ["rise", "size", "shift", "trim"] as const;
  function showPlacement(): void {
    for (const key of keys) {
      const input = el<HTMLInputElement>("duo-" + key), value = key === "trim" ? Math.round(trim * 5) / 5 : Math.round(view[key]);
      const text = (key !== "size" && value > 0 ? "+" : "") + value + "%";
      input.value = String(value); syncRange(input); input.setAttribute("aria-valuetext", text); setText(el(`duo-${key}-value`), text);
    }
  }
  function commitPlacement(): void {
    clearTimeout(commitTimer); syncLink();
    try { localStorage.setItem("duo-fold-offset", String(trim)); } catch { /* private storage */ }
  }
  // Safari limits how often a page may change its address, so a drag or pinch writes it once it settles.
  function commitSoon(): void { clearTimeout(commitTimer); commitTimer = window.setTimeout(commitPlacement, 350); }
  for (const key of keys) {
    const slider = el<HTMLInputElement>("duo-" + key);
    slider.oninput = () => {
      if (key === "trim") { trim = slider.valueAsNumber; place(); }
      else { view.auto = false; view[key] = slider.valueAsNumber; takeGrip(); syncBar(); }
      showPlacement();
    };
    slider.onchange = commitPlacement;
  }
  el("duo-reset-frame").onclick = () => { trim = 0; view.rise = view.shift = 0; view.size = 100; place(); setAuto(true); };
  showPlacement();

  shareOptions();

  // ----- links -----
  const asked = params.get("duo");
  if (asked === "preview") openPreview(); else if (asked === "1") setActive(true); else sync();

  return {
    view, setActive, setEye, center, openPreview, closePreview,
    state: () => ({ active: view.active, eyeMode, camera: cameraState, source, layout: view.layout, fold: view.fold, angle: view.angle, lost, preview: preview.open, screen: preview.screen, aim: { ...view.aim }, eye: { ...view.eye }, readout: view.readout }),
  };
}
