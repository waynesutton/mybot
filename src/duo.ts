// Duo view: the avatar as a small hologram that holds its place while you move your head. This file owns the controls,
// the eye input (camera, pointer, touch, keys), the fold (segments, posture, motion sensor) and the on-page preview.
// The drawing is in duo-stage.ts and the geometry in duo-math.ts.
import { FEELINGS, STYLES } from "./engine";
import type { BroskiScene, FeelingId, StyleId } from "./engine";
import type { CamHub, FLResult } from "./camhub";
import { cameraMove, clamp, eyeFromIris, foldLine, restTilt } from "./duo-math";
import type { Eye } from "./duo-math";
import { DuoView, dollyEye } from "./duo-stage";
import { toast } from "./modes";
import { OneEuro } from "./oneeuro";

type EyeMode = "camera" | "drag";
type Posture = "auto" | "flat" | "folded";
type Screen = "flat" | "folded" | "closed";
type FoldSource = "segments" | "posture" | "middle" | "estimate";
interface Box { top: number; bottom: number; left: number; right: number }
interface Saved { posture: Posture; angle: number; hologram: boolean }
interface Hooks { styles: StyleId[]; chooseStyle(id: StyleId): void; chooseMood(id: FeelingId): void; sync(): void }
type MotionAccess = typeof DeviceOrientationEvent & { requestPermission?: () => Promise<PermissionState> };
// Both APIs are previews, so neither is in TypeScript's DOM types yet.
type FoldWindow = Window & { viewport?: { segments?: Box[] | null } };
type FoldNavigator = Navigator & { devicePosture?: EventTarget & { type: string }; standalone?: boolean };

const KEY = "broski-duo", USER = "duo", REACH = { x: .62, y: .42 };
const SCREENS = { portrait: [669, 902], landscape: [951, 620], closed: [382, 618] } as const;
const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };

const el = <T extends Element = HTMLElement>(id: string): T => document.getElementById(id) as unknown as T;
const press = (b: Element, on: boolean): void => b.setAttribute("aria-pressed", String(on));

function load(): Saved {
  const made: Saved = { posture: "auto", angle: 105, hologram: true };
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Saved>;
    if (s.posture === "flat" || s.posture === "folded") made.posture = s.posture;
    if (typeof s.angle === "number" && s.angle >= 90 && s.angle <= 180) made.angle = s.angle;
    if (s.hologram === false) made.hologram = false;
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
    if (eyeMode !== "drag" || reduced.matches || orbiting) return;
    view.glide = .12; aim({ x: x * REACH.x, y: y * REACH.y });
  };
  view.onDrag = (dx, dy) => {
    if (cameraState === "on" && !reduced.matches) return;
    stopOrbit(); view.glide = .05;
    const box = scene.canvas.getBoundingClientRect();
    aim({ x: view.aim.x + dx / box.width * 2 * REACH.x, y: view.aim.y - dy / box.height * 2 * REACH.y });
    held(true);
  };
  view.onDolly = factor => { if (cameraState === "on" && !reduced.matches) return; view.glide = .08; aim({ z: dollyEye(view.aim.z, factor) }); held(true); };
  function nudge(key: string): boolean {
    const step = ARROWS[key];
    if (!step || !view.active) return false;
    stopOrbit(); view.glide = .1;
    aim({ x: view.aim.x + step[0] * .07, y: view.aim.y + step[1] * .07 }); held(true);
    return true;
  }
  // Ahead of the joystick's own key handler, and only when no control wants the arrows for itself.
  addEventListener("keydown", e => {
    const t = e.target as HTMLElement | null;
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || !view.active || body.classList.contains("emote-on")) return;
    if (t?.closest?.("input,textarea,select,[role=radiogroup],[role=tablist],[role=menu],#panel,dialog,#handle")) return;
    if (nudge(e.key)) { e.preventDefault(); e.stopPropagation(); }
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
      tracker.reset(); lost = false; tracker.seen = performance.now(); stopOrbit();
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
    sync();
  }

  // ----- the fold -----
  function segments(): Box[] | null {
    if (preview.open) return preview.segments && preview.screen === "folded" ? preview.boxes() : null;
    const list = (window as FoldWindow).viewport?.segments;
    return list && list.length === 2 ? [...list] : null;
  }
  function findFold(): { layout: "laptop" | "window"; fold: number } {
    const box = preview.open ? { top: 0 } : stageEl.getBoundingClientRect();
    const height = scene.canvas.clientHeight, width = scene.canvas.clientWidth, two = segments();
    // Two pieces stacked one above the other: a half-folded phone on a desk. Side by side is a book, which is one window.
    const stacked = two && two[1].top >= two[0].bottom - 1;
    const full = preview.open || nav.standalone === true || matchMedia("(display-mode: standalone), (display-mode: fullscreen)").matches;
    const touch = matchMedia("(pointer: coarse)").matches;
    // Toolbars are only worth correcting for on a phone. A desktop screen has no fold to line up with.
    const line = foldLine({ height, screen: touch ? window.screen.height : height, offset: Math.min(62, Math.max(0, window.screen.height - innerHeight)), full: full || !touch });
    source = stacked ? "segments" : full || !touch ? "middle" : "estimate";
    const fold = stacked ? (two[0].bottom + two[1].top) / 2 - box.top : line;
    const posture = preview.open ? (preview.screen === "folded" ? "folded" : "flat") : saved.posture;
    if (posture !== "auto") return { layout: posture === "folded" ? "laptop" : "window", fold };
    if (stacked) return { layout: "laptop", fold };
    if (!two && nav.devicePosture?.type === "folded" && height > width) { source = source === "middle" ? "posture" : source; return { layout: "laptop", fold }; }
    return { layout: "window", fold };
  }
  function place(): void {
    if (!view.active) return;
    const { layout, fold: detected } = findFold(), changed = layout !== view.layout;
    const height = scene.canvas.clientHeight;
    const fold = layout === "laptop" ? clamp(detected + trim * height / 100, height * .3, height * .7) : detected;
    for (const id of ["duo-trim", "dp-trim"]) el<HTMLInputElement>(id).disabled = layout !== "laptop";
    view.layout = layout; view.fold = fold; view.angle = preview.open ? preview.angle : saved.angle;
    view.hologram = saved.hologram; view.still = reduced.matches;
    const laptop = layout === "laptop" && !preview.open;
    body.style.setProperty("--duo-fold", Math.round(fold) + "px");
    if (body.classList.toggle("duo-laptop", laptop) !== laptopWas) { laptopWas = laptop; dispatchEvent(new Event("resize")); }
    if (changed && cameraState === "on") tracker.reset();
    notes();
  }
  let laptopWas = false;
  addEventListener("resize", place);
  new ResizeObserver(place).observe(scene.canvas);
  nav.devicePosture?.addEventListener("change", place);
  for (const q of ["(vertical-viewport-segments: 2)", "(horizontal-viewport-segments: 2)"]) matchMedia(q).addEventListener("change", place);
  reduced.addEventListener("change", () => { stopOrbit(); place(); sync(); });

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

  // ----- auto-orbit (preview) -----
  let orbiting = false, orbitFrame = 0;
  function stopOrbit(): void { if (!orbiting) return; orbiting = false; cancelAnimationFrame(orbitFrame); press(el("dp-orbit"), false); }
  function startOrbit(): void {
    if (reduced.matches) { toast("Auto-orbit is off because your device asks for less motion."); return; }
    orbiting = true; press(el("dp-orbit"), true);
    const from = performance.now();
    const turn = (now: number): void => {
      if (!orbiting) return;
      const t = (now - from) / 1000; view.glide = .1;
      aim({ x: .45 * Math.sin(t * .8), y: .14 * Math.sin(t * .53), z: 1 });
      orbitFrame = requestAnimationFrame(turn);
    };
    orbitFrame = requestAnimationFrame(turn);
  }

  // ----- controls -----
  function save(): void { try { localStorage.setItem(KEY, JSON.stringify({ ...saved, angle: Math.round(saved.angle) })); } catch { /* storage blocked */ } }
  function angleText(): void {
    const text = Math.round(saved.angle) + "°";
    el("duo-angle-value").textContent = text; angle.value = String(Math.round(saved.angle)); angle.setAttribute("aria-valuetext", text);
  }
  function setText(node: Element, text: string): void { if (node.textContent !== text) node.textContent = text; }
  function notes(): void {
    setText(eyeNote, reduced.matches && eyeMode === "camera" ? "Your device asks for less motion, so the stage only moves when you drag it." :
      cameraState === "starting" ? "Starting the camera. Frames stay on this device." :
      cameraState === "on" ? (lost ? "Looking for your face." : "Following your eyes. Frames stay on this device.") :
      "Move the mouse, drag the avatar or use the arrow keys.");
    const where = source === "segments" ? "Fold position read from the screen." : source === "estimate" ? "Fold position is estimated in a browser tab." : "Fold position is the middle of the screen.";
    setText(layoutNote, view.layout === "laptop" ? "Showing Laptop: the avatar stands on the fold. " + where : "Showing Window: the avatar stands behind the glass. Choose Half-folded for a folded phone on a desk.");
  }
  function sync(): void {
    for (const id of ["duotoggle", "look-duotoggle"]) press(el(id), view.active);
    lookAdjust.hidden = !view.active; lookAdjust.setAttribute("aria-expanded", String(lookOpen));
    // Only Look can fold the controls away. Interact always shows them while Duo view is on.
    options.hidden = !view.active || (!lookPane.hidden && !lookOpen);
    for (const b of document.querySelectorAll<HTMLElement>("[data-duo-eye]")) { press(b, b.dataset.duoEye === eyeMode); b.toggleAttribute("aria-busy", b.dataset.duoEye === "camera" && cameraState === "starting"); }
    for (const b of document.querySelectorAll<HTMLElement>("[data-duo-posture]")) press(b, b.dataset.duoPosture === saved.posture);
    press(el("duo-motion"), motion.on || motion.pending); el("duo-flip").hidden = !motion.on; press(el("duo-flip"), motion.sign < 0);
    for (const id of ["duo-hologram", "dp-hologram"]) press(el(id), saved.hologram);
    press(el("dp-webcam"), eyeMode === "camera");
    el("duo-home").hidden = source !== "estimate";
    body.classList.toggle("duo-on", view.active);
    const black = view.active && saved.hologram;
    if (body.classList.contains("duo-black") !== black) { body.classList.toggle("duo-black", black); hooks.sync(); }
    angleText(); notes();
  }
  // Keep the address shareable without adding a Back step for each toggle.
  function syncLink(): void {
    const url = new URL(location.href);
    const mode = preview.open ? "preview" : view.active ? "1" : null;
    if (mode) view.sharePlacement(url.searchParams);
    else { url.searchParams.delete("duoY"); url.searchParams.delete("duoSize"); }
    if (mode) url.searchParams.set("duo", mode);
    else url.searchParams.delete("duo");
    if (url.href === location.href) return;
    try { history.replaceState(history.state, "", url); }
    catch { /* A restricted frame can still render Duo. */ }
  }
  function setActive(on: boolean): void {
    if (on === view.active) return;
    if (!on) { if (preview.open) closePreview(); stopOrbit(); stopCamera(); stopMotion(); eyeMode = "drag"; scene.duoMoved = false; }
    view.active = on;
    syncLink();
    if (on) {
      // Start from the plain front view, so leaving puts the stage back exactly there.
      scene.resetView(); view.aim = { x: 0, y: 0, z: 1 }; view.eye = { ...view.aim }; place();
    } else {
      view.release(); body.classList.remove("duo-laptop");
      if (laptopWas) { laptopWas = false; dispatchEvent(new Event("resize")); }
    }
    scene.syncView(); sync();
  }
  el("duotoggle").onclick = () => setActive(!view.active);
  // Turning it on from Look opens the controls. A shared link leaves them closed.
  el("look-duotoggle").onclick = () => { lookOpen = !view.active; setActive(!view.active); };
  lookAdjust.onclick = () => { lookOpen = !lookOpen; sync(); };
  // Look and Interact share one set of controls, so the two tabs can never disagree.
  const shareOptions = (): void => { if (lookPane.hidden) el("duo-preview-open").before(options); else lookAdjust.after(options); };
  new MutationObserver(() => { shareOptions(); sync(); }).observe(lookPane, { attributes: true, attributeFilter: ["hidden"] });
  shareOptions();
  for (const b of document.querySelectorAll<HTMLElement>("[data-duo-eye]")) b.onclick = () => setEye(b.dataset.duoEye as EyeMode);
  for (const b of document.querySelectorAll<HTMLElement>("[data-duo-posture]")) b.onclick = () => { saved.posture = b.dataset.duoPosture as Posture; save(); place(); sync(); };
  angle.oninput = () => {
    saved.angle = angle.valueAsNumber;
    // While the sensor runs, the slider says "it is really this", which corrects every later reading.
    if (motion.on && motion.raw !== null) motion.offset = saved.angle - motion.raw;
    save(); angleText(); place();
  };
  el("duo-motion").onclick = () => motion.on || motion.pending ? stopMotion() : void startMotion();
  el("duo-flip").onclick = () => { motion.sign *= -1; motion.offset = 0; sync(); };
  const flipLook = (): void => { saved.hologram = !saved.hologram; save(); place(); sync(); };
  el("duo-hologram").onclick = flipLook; el("dp-hologram").onclick = flipLook;
  el("duo-center").onclick = () => scene.recenterView();

  // ----- iPhone Duo preview -----
  const root = el("duopreview"), pad = el("dp-pad"), picks = { style: el<HTMLSelectElement>("dp-style"), mood: el<HTMLSelectElement>("dp-mood") };
  const preview = {
    open: false, screen: "folded" as Screen, turned: false, angle: 105, segments: true, wasOn: false, timer: 0, back: null as HTMLElement | null,
    size(): readonly [number, number] { return SCREENS[this.screen === "closed" ? "closed" : this.screen === "flat" && this.turned ? "landscape" : "portrait"]; },
    boxes(): Box[] { const [w, h] = this.size(); return [{ left: 0, right: w, top: 0, bottom: h / 2 }, { left: 0, right: w, top: h / 2, bottom: h }]; },
  };
  for (const id of hooks.styles) picks.style.add(new Option(id === "person" ? "People" : STYLES.find(s => s.id === id)!.name, id));
  picks.mood.add(new Option("None", ""));
  for (const f of FEELINGS) picks.mood.add(new Option(f.label, f.id));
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
    root.dataset.screen = preview.screen; root.dataset.turned = String(preview.screen === "flat" && preview.turned);
    place();
  }
  function drawSide(): void {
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
      `screen ${w} x ${h} px`, `layout ${r.layout}${r.layout === "laptop" ? `  fold ${Math.round(r.fold)} px (${source})` : ""}`,
      `eye   x${n(r.eye[0])} y${n(r.eye[1])} z${n(r.eye[2])}`,
      ...r.panes.flatMap(p => [`${p.id}`, `  l${n(p.frustum.l)} r${n(p.frustum.r)}`, `  b${n(p.frustum.b)} t${n(p.frustum.t)} n${n(p.frustum.n)}`]),
    ].join("\n"));
    const dot = el("dp-dot"); dot.style.left = clamp(50 + view.aim.x / .95 * 50, 0, 100) + "%"; dot.style.top = clamp(50 - view.aim.y / .8 * 50, 0, 100) + "%";
    if (document.activeElement !== picks.style) picks.style.value = scene.styleId;
    if (document.activeElement !== picks.mood) picks.mood.value = scene.selectedMood ?? "";
    drawSide();
  }
  function syncPreview(): void {
    for (const b of document.querySelectorAll<HTMLElement>("[data-dp]")) press(b, b.dataset.dp === preview.screen);
    el("dp-turn").hidden = preview.screen !== "flat"; el("dp-turn").textContent = preview.turned ? "Turn upright" : "Turn sideways";
    const slider = el<HTMLInputElement>("dp-angle"); slider.disabled = preview.screen !== "folded"; slider.value = String(preview.angle);
    el("dp-angle-value").textContent = preview.angle + "°"; slider.setAttribute("aria-valuetext", preview.angle + "°");
    press(el("dp-segments"), preview.segments); fit(); tick();
  }
  function openPreview(): void {
    if (preview.open) return;
    preview.wasOn = view.active; preview.back = document.activeElement as HTMLElement | null; preview.angle = Math.round(saved.angle); preview.open = true;
    if (view.active) syncLink(); else setActive(true);
    root.hidden = false; body.classList.add("duo-preview");
    // The page behind must not take focus or scroll while the preview covers it.
    for (const id of ["hud", "panel", "aboutfab"]) { const n = document.getElementById(id); if (n) n.inert = true; }
    sync(); syncPreview(); el("duo-done").focus({ preventScroll: true });
    preview.timer = window.setInterval(tick, 100);
  }
  function closePreview(): void {
    if (!preview.open) return;
    preview.open = false; clearInterval(preview.timer); stopOrbit(); root.hidden = true; body.classList.remove("duo-preview");
    for (const id of ["hud", "panel", "aboutfab"]) { const n = document.getElementById(id); if (n) n.inert = false; }
    if (eyeMode === "camera") setEye("drag");
    center();
    if (!preview.wasOn) setActive(false); else { syncLink(); place(); sync(); }
    if (preview.back?.isConnected) preview.back.focus({ preventScroll: true });
  }
  el("duo-preview-open").onclick = openPreview; el("duo-done").onclick = closePreview;
  addEventListener("keydown", e => { if (preview.open && e.key === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); closePreview(); } }, true);
  for (const b of document.querySelectorAll<HTMLElement>("[data-dp]")) b.onclick = () => { preview.screen = b.dataset.dp as Screen; syncPreview(); };
  el("dp-turn").onclick = () => { preview.turned = !preview.turned; syncPreview(); };
  el<HTMLInputElement>("dp-angle").oninput = e => { preview.angle = (e.target as HTMLInputElement).valueAsNumber; syncPreview(); };
  el("dp-orbit").onclick = () => { if (orbiting) stopOrbit(); else { if (eyeMode === "camera") setEye("drag"); startOrbit(); } };
  el("dp-webcam").onclick = () => { stopOrbit(); setEye(eyeMode === "camera" ? "drag" : "camera"); };
  el("dp-segments").onclick = () => { preview.segments = !preview.segments; syncPreview(); };
  const steer = (e: PointerEvent): void => {
    const r = pad.getBoundingClientRect(); stopOrbit(); view.glide = .05;
    aim({ x: ((e.clientX - r.left) / r.width * 2 - 1) * .95, y: (1 - (e.clientY - r.top) / r.height * 2) * .8 }); tick();
  };
  pad.onpointerdown = e => { if (eyeMode === "camera") setEye("drag"); if (e.isTrusted) pad.setPointerCapture(e.pointerId); steer(e); };
  pad.onpointermove = e => { if (e.buttons) steer(e); };
  addEventListener("resize", fit);

  // The physical crease depends on browser chrome. Only avatar framing travels with a link.
  const params = new URLSearchParams(location.search);
  const readPercent = (key: string, fallback: number, low: number, high: number): number => {
    const raw = params.get(key);
    return raw && /^-?\d+$/.test(raw) ? clamp(Number(raw), low, high) : fallback;
  };
  view.rise = readPercent("duoY", 0, -40, 40);
  view.size = readPercent("duoSize", 100, 45, 150);
  let trim = 0;
  try { trim = clamp(Number(localStorage.getItem("duo-fold-offset")) || 0, -12, 12); } catch { /* private storage */ }
  const panels = ["duo", "dp"];
  const keys = ["rise", "size", "trim"] as const;
  function showPlacement(): void {
    for (const panel of panels) for (const key of keys) {
      const id = panel + "-" + key, value = key === "trim" ? trim : view[key];
      const text = (key !== "size" && value > 0 ? "+" : "") + value + "%";
      const input = el<HTMLInputElement>(id);
      input.value = String(value);
      input.setAttribute("aria-valuetext", text);
      el(id + "-value").textContent = text;
    }
  }
  function commitPlacement(): void {
    syncLink();
    try { localStorage.setItem("duo-fold-offset", String(trim)); } catch { /* private storage */ }
  }
  for (const panel of panels) {
    for (const key of keys) {
      const slider = el<HTMLInputElement>(panel + "-" + key);
      slider.oninput = () => {
        if (key === "trim") { trim = slider.valueAsNumber; place(); }
        else view[key] = slider.valueAsNumber;
        showPlacement();
      };
      // Avoid Safari's history rate limit during a long drag.
      slider.onchange = commitPlacement;
    }
    el(panel + "-above").onclick = () => {
      view.rise = 13; view.size = 80;
      showPlacement(); commitPlacement();
    };
    el(panel + "-reset-frame").onclick = () => {
      view.rise = trim = 0; view.size = 100;
      showPlacement(); place(); commitPlacement();
    };
  }
  showPlacement();

  // ----- links -----
  const asked = params.get("duo");
  if (asked === "preview") openPreview(); else if (asked === "1") setActive(true); else sync();

  return {
    view, setActive, setEye, center, openPreview, closePreview,
    state: () => ({ active: view.active, eyeMode, camera: cameraState, source, layout: view.layout, fold: view.fold, angle: view.angle, lost, preview: preview.open, screen: preview.screen, aim: { ...view.aim }, eye: { ...view.eye }, readout: view.readout }),
  };
}
