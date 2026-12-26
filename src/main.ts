import { syncRange } from "./range";
import "./pageView";
import { initMemory } from "./memory";
import { initIntro } from "./intro";
import { CARDS, initRing, ringStyle } from "./ring";
import { compactPicker } from "./inspector";
import { initStudio } from "./studio";
import { initClips } from "./clips";
import { initTrackHud } from "./trackhud";
import { FEELING_PAD, faceLabel, lastEmotion, mixAt, nearestFeeling, padFromFace, padOfMix } from "./pad";
import { initTooltips } from "./tooltips";
import { initClean } from "./clean";
import { initPip } from "./pip";
import { initBackgrounds } from "./backgrounds";
import { initDemo } from "./demo";
import { ASSIST_STATES, BAYMAX_ACTIONS, BREATH_ACTIONS, PEOPLE_ACTIONS, BroskiScene, COLOR_KEYS, MOOD_OPTIONS, STYLES, SWATCHES } from "./engine";
import type { AssistState, BreathLevel } from "./engine";
import { initEmote } from "./emote";
import { readLumi, type LumiOptions } from "./lumi";
import { readSila, type SilaOptions } from "./sila";
import { readTwox, type TwoxOptions } from "./twox";
import { initLive } from "./live";
import { initToast, toast } from "./modes";
import { initPanelAvailability } from "./panel";
import { initPortraitLight } from "./portrait-light";
import { initPerson } from "./person-ui";
import { STARTING_PORTRAIT } from "./person-params";
import { applyFinish, applyLook, finishParams, initShareLook, sharedStyle } from "./share-look";
import { initAbout } from "./about";
import { initDuo } from "./duo";
import { initCall } from "./call";
import type { ColorKey, FeelingId, GestureId, StyleId } from "./engine";
import { MOVES, type Move } from "../shared/moves";
import { initAuto } from "./moves";

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>("view");
let scene: BroskiScene;
try {
  scene = new BroskiScene(canvas);
} catch (e) {
  document.body.innerHTML = '<p style="padding:24px;font:16px system-ui">This demo needs WebGL2, which this browser does not provide.</p>';
  throw e;
}
(window as unknown as { broski: BroskiScene }).broski = scene;
initIntro();
// The film covers the stage until the ring takes over. Wait to draw the portrait.
scene.covered = !!document.querySelector("#intro[open]");
// Shared links take precedence over the saved style. Keep the original IDs for compatibility.
const STYLE_KEY = "broski-style";
// 'orb' remains a valid saved look and link, but is now a colour of Feelings.
const lookParams = new URLSearchParams(location.search);
function saveStyle(): void {
  try { localStorage.setItem(STYLE_KEY, scene.savedStyle); } catch { /* storage blocked */ }
  saveFinish();
}
// Colors and surface come back after a reload or an invite link. Picking another style still starts it fresh.
const FINISH_KEY = "broski-finish";
function saveFinish(): void {
  const call = (window as unknown as { broskiCall?: { state(): { viewTarget: string } } }).broskiCall;
  if (call && call.state().viewTarget !== "me") return;   // the stage is showing a friend
  const params = new URLSearchParams();
  finishParams(scene, params);
  // Moods paint Feelings, so only its canvas is a choice.
  if (scene.moodColoursOn) for (const key of [...params.keys()]) if (key !== "c_bg") params.delete(key);
  try { localStorage.setItem(FINISH_KEY, JSON.stringify({ style: scene.savedStyle, finish: params.toString() })); } catch { /* storage blocked */ }
}
function restoreFinish(): void {
  if (lookParams.has("style")) return;
  try {
    const saved = JSON.parse(localStorage.getItem(FINISH_KEY) ?? "null");
    if (saved?.style === scene.savedStyle && typeof saved.finish === "string") applyFinish(scene, new URLSearchParams(saved.finish));
  } catch { /* storage blocked or damaged */ }
}
function initialStyle(): StyleId {
  const style = sharedStyle(lookParams.get("style"));
  if (style) return style;
  try { return sharedStyle(localStorage.getItem(STYLE_KEY)) ?? "person"; } catch { /* storage blocked */ }
  return "person";
}
// Lumi remembers its own options. A shared link still wins, in applyLook below.
const LUMI_KEY = "broski-lumi";
try { scene.setLumi(readLumi(JSON.parse(localStorage.getItem(LUMI_KEY) ?? "{}") ?? {})); } catch { /* storage blocked or damaged */ }
const SILA_KEY = "broski-sila";
try { scene.setSila(readSila(JSON.parse(localStorage.getItem(SILA_KEY) ?? "{}") ?? {})); } catch { /* storage blocked or damaged */ }
const TWOX_KEY = "broski-2x";
try { scene.setTwox(readTwox(JSON.parse(localStorage.getItem(TWOX_KEY) ?? "{}") ?? {})); } catch { /* storage blocked or damaged */ }
// Restore the shared preference before selecting Orrivu, which starts with a blank visor.
const MOUTH_KEY = "broski-mouth";
let mouthDefault = true;
try { mouthDefault = localStorage.getItem(MOUTH_KEY) !== "off"; } catch { /* storage blocked */ }
scene.setMouth(mouthDefault);
const initial = initialStyle();
if (scene.savedStyle !== initial) scene.setStyle(initial);
const moodColour = $("mood-colour"), orbColour = $("orb-colour");
moodColour.onclick = () => { scene.setOrb(false); saveStyle(); };
orbColour.onclick = () => { scene.setOrb(!scene.orbOn); saveStyle(); };
const pickers = new Map<ColorKey, HTMLInputElement>();
for (const { key, label } of COLOR_KEYS) {
  const l = document.createElement("label"); l.textContent = label;
  const i = document.createElement("input"); i.type = "color"; i.dataset.key = key; i.title = label;
  i.addEventListener("input", () => {
    scene.setColor(key, i.value);
    if (scene.styleId === "feelings") saveStyle(); else saveFinish();
    syncControls();
  });
  l.appendChild(i); $("pickers").appendChild(l); pickers.set(key, i);
}
for (const s of SWATCHES) {
  const b = document.createElement("button"); b.setAttribute("aria-label", s.name); b.title = s.name;
  if (s.points) b.className = "dots";
  else b.style.backgroundImage = `linear-gradient(150deg, ${s.colors.headStart}, ${s.colors.headMid}, ${s.colors.headEnd})`;
  b.addEventListener("click", () => {
    scene.applySwatch(s);
    if (scene.styleId === "feelings") saveStyle(); else saveFinish();
    syncControls();
  });
  $("swatches").appendChild(b);
}
const styleBtns = new Map<StyleId, HTMLButtonElement>();
const railOrder: StyleId[] = ["broski", "visi", "lumi", "person", "orrivu", "feelings", "sila", "visor", "baymax", "2x", "aumi"];
// Still a full style for links, saved looks, voice, Duo and calls. The quick tray leaves it to the editor.
const editorOnly: StyleId[] = ["alloy"];
const allStyles = [...railOrder, ...editorOnly];
const RAIL = allStyles.map(id => STYLES.find(style => style.id === id)!);
// Clay keeps its saved ID and shares the Gloss button in both pickers.
const pickedStyle = () => scene.styleId === "clay" ? "broski" : scene.styleId;
function chooseStyle(id: StyleId | "next"): void {
  const style = id === "next" ? railOrder[(railOrder.indexOf(pickedStyle()) + 1) % railOrder.length] : id;
  // A selected radio must not reset colours or open a different tool.
  if (style === pickedStyle() || style === scene.savedStyle) return;
  scene.clearPreview(true);
  scene.setStyle(style);
  saveStyle();
}
const finishes = document.querySelectorAll<HTMLButtonElement>("#gloss-finish [data-finish]");
for (const b of finishes) b.onclick = () => {
  const finish = b.dataset.finish;
  if (finish === "clay") chooseStyle("clay");
  else {
    if (scene.styleId === "clay") scene.setStyle("broski");
    scene.setFlat(finish === "flat");
    saveStyle();
  }
};
const moodLine = $("orrivu-line");
moodLine.onclick = () => {
  scene.orrivuMoodLine = !scene.orrivuMoodLine;
  syncControls();
  saveFinish();
};
const eyes = $("orrivu-eyes");
eyes.onclick = () => {
  scene.orrivuEyes = !scene.orrivuEyes;
  syncControls();
  saveFinish();
};
for (const key of ["body", "glow"] as const) {
  const input = $<HTMLInputElement>("orrivu-" + key);
  input.oninput = () => {
    if (key === "glow" && scene.orrivuAccent) scene.orrivuMoodLine = false;
    scene.setColor(key, input.value);
    syncControls();
    saveFinish();
  };
}
const lumiChoices = document.querySelectorAll<HTMLButtonElement>("#lumi-options [data-shape], #lumi-options [data-colour]");
const lumiGlow = $("lumi-glow");
function chooseLumi(options: Partial<LumiOptions>): void {
  scene.setLumi(options);
  try { localStorage.setItem(LUMI_KEY, JSON.stringify(scene.lumiOptions)); } catch { /* storage blocked */ }
}
for (const b of lumiChoices) b.onclick = () => chooseLumi(readLumi(b.dataset));
lumiGlow.onclick = () => chooseLumi({ glow: !scene.lumiOptions.glow });
const silaChoices = document.querySelectorAll<HTMLButtonElement>("#sila-options button");
function chooseSila(options: Partial<SilaOptions>): void {
  scene.setSila(options);
  try { localStorage.setItem(SILA_KEY, JSON.stringify(scene.silaOptions)); } catch { /* storage blocked */ }
}
for (const b of silaChoices) b.onclick = () => chooseSila(readSila(b.dataset));
const twoxChoices = document.querySelectorAll<HTMLButtonElement>("#twox-options button");
for (const b of twoxChoices) b.onclick = () => {
  scene.setTwox(readTwox(b.dataset));
  try { localStorage.setItem(TWOX_KEY, JSON.stringify(scene.twoxOptions)); } catch { /* storage blocked */ }
};
$("lumi-spin").onclick = () => fire("spin");
for (const s of RAIL) {
  const b = document.createElement("button"); b.textContent = s.id === "person" ? "People" : s.name; b.dataset.style = s.id;
  b.addEventListener("click", () => chooseStyle(s.id));
  $("styles").appendChild(b); styleBtns.set(s.id, b);
}
$("looktray").style.setProperty("--picks", String(railOrder.length + 1));
function takeFaceControl(): void {
  if (document.body.classList.contains("emote-on")) $("em-close").click();
  if (document.body.classList.contains("demo-on")) $("demo-stop").click();
  if (live.mimicState() !== "off") {
    live.setMimic(false);
    toast("Copy face off. You control the expression.");
  }
  // A call still owns speech, even while the user chooses a different mood.
  if (!document.body.classList.contains("chat-on")) scene.setAssist(null);
}
function chooseMood(id: FeelingId): void {
  const next = scene.selectedMood === id ? null : id;
  takeFaceControl();
  scene.clearPreview(true);
  scene.setFeeling(next);
  // Visi times a mood you pick. Replies and camera moods keep their own pace.
  dispatchEvent(new Event("broski:mood"));
  syncActions();
}
const feelBtns = new Map<FeelingId, HTMLButtonElement>();
const moods = new Map(MOOD_OPTIONS.map(f => [f.id, f]));
for (const f of MOOD_OPTIONS) {
  const b = document.createElement("button"); b.textContent = f.label; b.dataset.feeling = f.id;
  b.addEventListener("click", () => { chooseMood(f.id); }); $("feelbtns").appendChild(b); feelBtns.set(f.id, b);
}
const syncMoodGrid = compactPicker($("mood-toggle"), [...feelBtns.values()], 8, "moods");
let lastMood: FeelingId | null | undefined;
for (const k of ["shading", "gloss", "glowAmt"] as const) {
  const input = $<HTMLInputElement>(k);
  input.addEventListener("input", () => { syncRange(input); scene.setNum(k, input.valueAsNumber); saveFinish(); });
}
$("melt").addEventListener("click", () => { scene.setMeltHold(!scene.isMeltHeld()); syncControls(); });
$("task").addEventListener("click", () => { scene.runTask(scene.taskActive ? 0 : 3); syncControls(); });
$<HTMLInputElement>("meltThink").addEventListener("change", (e) => { scene.meltOnThinking = (e.target as HTMLInputElement).checked; });

// Visor has a fixed shell. Only its display and glass are adjustable.
const displayLights = $("visor-light").querySelectorAll<HTMLButtonElement>("button");
const polish = $<HTMLInputElement>("visor-polish");
for (const light of displayLights) {
  light.style.setProperty("--light", light.dataset.light!);
  light.onclick = () => { scene.setColor("eye", light.dataset.light!); saveFinish(); syncControls(); };
}
polish.oninput = () => { syncRange(polish); scene.setNum("gloss", polish.valueAsNumber); saveFinish(); };

// Keep the arm gestures and the shot selector within reach in Look and Act.
const baymaxRows = ["blurb", "quickacts", "panelacts"].map(id => {
  const row = document.createElement("div");
  row.className = "baymax-actions";
  row.setAttribute("role", "group");
  row.setAttribute("aria-label", "Baymax");
  for (const { id, label } of BAYMAX_ACTIONS) {
    const b = document.createElement("button");
    b.type = "button"; b.dataset.gesture = id;
    b.textContent = label;
    b.onclick = () => fire(id);
    row.append(b);
  }
  const body = document.createElement("button");
  body.type = "button"; body.textContent = "Full body";
  body.onclick = () => scene.showBody(!scene.showingBody);
  row.append(body);
  (id === "quickacts" ? $("acttray").querySelector(".action-label")! : $(id)).before(row);
  return { row, body };
});

let visiLoading = false;
let shareVisi: ((params: URLSearchParams, mode?: "talk") => void) | undefined;
// Pick marks the bot on stage, or the front card while the homepage ring is open.
function syncStyleButtons(): void {
  const style = ringStyle() ?? pickedStyle();
  for (const [id, b] of styleBtns) {
    const on = id === style;
    b.classList.toggle("on", on);
    b.setAttribute("aria-checked", String(on));
    b.tabIndex = on ? 0 : -1;
  }
  // With an editor-only style active, the tray still needs a button the keyboard can land on.
  if (editorOnly.includes(style)) styleBtns.get(railOrder[0])!.tabIndex = 0;
  const edit = $("lookedit"), label = style === "person" ? "Edit People" : "Edit look";
  edit.lastChild!.textContent = label;
  edit.setAttribute("aria-label", label);
  edit.classList.toggle("people", style === "person");
}
function syncControls(): void {
  const panel = $("visi-options");
  panel.hidden = $("visi-mood").hidden = $("visi-act").hidden = scene.styleId !== "visi";
  $("stillbtn").setAttribute("aria-pressed", String(scene.still));
  const people = scene.styleId === "person";
  const visor = scene.styleId === "visor";
  const baymax = scene.styleId === "baymax";
  const lumi = scene.styleId === "lumi";
  const sila = scene.styleId === "sila";
  const twox = scene.styleId === "2x";
  $("surface-controls").hidden = !panel.hidden || scene.isPortrait || visor || baymax || lumi || sila || twox || scene.styleId === "aumi" || scene.styleId === "orrivu";
  $("orrivu-options").hidden = scene.styleId !== "orrivu";
  if (scene.styleId === "orrivu") {
    $<HTMLInputElement>("orrivu-body").value = scene.getColors().body;
    $<HTMLInputElement>("orrivu-glow").value = scene.orrivuLine;
    moodLine.textContent = scene.orrivuMoodLine ? "Mood colors on" : "Mood colors off";
    moodLine.setAttribute("aria-pressed", String(scene.orrivuMoodLine));
    eyes.textContent = scene.orrivuEyes ? "Eyes on" : "Eyes off";
    eyes.setAttribute("aria-pressed", String(scene.orrivuEyes));
  }
  $("gloss-finish").hidden = pickedStyle() !== "broski";
  const finish = scene.styleId === "clay" ? "clay" : scene.flatOn ? "flat" : "glossy";
  for (const b of finishes) b.setAttribute("aria-pressed", String(b.dataset.finish === finish));
  $("lumi-options").hidden = !lumi;
  for (const b of document.querySelectorAll<HTMLButtonElement>(".lumi-act")) b.hidden = !lumi;
  for (const b of document.querySelectorAll<HTMLButtonElement>(".people-act")) b.hidden = scene.styleId !== "person";
  if (lumi) {
    const { shape, colour, glow } = scene.lumiOptions;
    for (const b of lumiChoices) b.setAttribute("aria-pressed", String(b.dataset.shape ? b.dataset.shape === shape : b.dataset.colour === colour));
    lumiGlow.setAttribute("aria-pressed", String(glow));
  }
  $("sila-options").hidden = !sila;
  document.body.classList.toggle("sila", sila);
  if (sila) {
    const picked = scene.silaOptions;
    for (const b of silaChoices) {
      const choice = readSila(b.dataset), key = Object.keys(choice)[0] as keyof SilaOptions;
      b.setAttribute("aria-pressed", String(choice[key] === picked[key]));
      // The waves are light on the walls, so they need a chamber to land on.
      if (key === "waves") b.disabled = picked.chamber === "off";
    }
  }
  $("twox-options").hidden = !twox;
  if (twox) {
    const picked = scene.twoxOptions;
    for (const b of twoxChoices) {
      const choice = readTwox(b.dataset), key = Object.keys(choice)[0] as keyof TwoxOptions;
      b.setAttribute("aria-pressed", String(choice[key] === picked[key]));
    }
  }
  for (const {row, body} of baymaxRows) {
    if (row.hidden === baymax) row.hidden = !baymax;
    body.setAttribute("aria-pressed", String(scene.showingBody));
  }
  $("feelings-colour").hidden = scene.styleId !== "feelings";
  moodColour.setAttribute("aria-pressed", String(scene.moodColoursOn));
  orbColour.setAttribute("aria-pressed", String(scene.orbOn));
  $("visor-options").hidden = !visor;
  if (visor) {
    const eye = scene.getColors().eye;
    for (const light of displayLights) light.setAttribute("aria-pressed", String(light.dataset.light === eye));
    polish.value = String(scene.getNum("gloss"));
    syncRange(polish);
  }
  $("portrait-light").hidden = !scene.isPortrait;
  const materials = $("materials");
  if (materials.dataset.style !== scene.styleId) materials.dataset.style = scene.styleId;
  $("camfit").hidden = !scene.isPortrait;
  if (!panel.hidden && !visiLoading) {
    visiLoading = true;
    void import("./visi-ui").then(({ initVisi }) => {
      shareVisi = initVisi(scene, { look: panel, mood: $("visi-mood"), act: $("visi-act") }, takeFaceControl);
    }).catch(error => {
      console.warn(error); panel.textContent = "Visi could not load. Reload to retry.";
    });
  }
  const c = scene.getColors();
  // A solid canvas has no backdrop preset to supply its contrast information.
  const rgb = parseInt(c.bg.slice(1), 16);
  const brightness = .299 * (rgb >> 16) + .587 * ((rgb >> 8) & 255) + .114 * (rgb & 255);
  // Duo view's hologram look paints its own black stage over the canvas colour.
  const black = document.body.classList.contains("duo-black");
  $("topbar").classList.toggle("dark-canvas", black || brightness < 132);
  $("topbar").classList.toggle("mid-canvas", !black && brightness >= 132 && brightness < 212);
  const loading = $("person-load"), message = people ? "Loading People…" : "Loading Alloy…";
  if (scene.isPortrait && loading.textContent !== message) loading.textContent = message;
  const swatch = scene.swatch;
  [...$("swatches").querySelectorAll("button")].forEach((b,i) => {
    b.setAttribute("aria-pressed", String(SWATCHES[i] === swatch));
    b.hidden = !!SWATCHES[i].points && scene.styleId !== "broski";
  });
  for (const [k, i] of pickers) i.value = c[k];
  for (const k of ["shading", "gloss", "glowAmt"] as const) {
    const input = $<HTMLInputElement>(k);
    input.value = String(scene.getNum(k));
    syncRange(input);
  }
  syncStyleButtons();
  for (const [id, b] of feelBtns) {
    b.classList.toggle("on", id === scene.selectedMood);
    b.setAttribute("aria-pressed", String(id === scene.selectedMood));
  }
  if (lastMood !== scene.selectedMood) {
    lastMood = scene.selectedMood;
    $("act-mood").textContent = "Mood · " + (lastMood ? moods.get(lastMood)!.label : "None");
    syncMoodGrid();
  }
  const name = styleBtns.get(pickedStyle())!.textContent!;
  if ($("style-name").textContent !== name) {
    $("style-name").textContent = name;
    $("peek").querySelector("b")!.textContent = name;
  }
  $("portrait-library").hidden = $("look-camera").hidden = !people;
  $("melt").setAttribute("aria-pressed", String(scene.isMeltHeld()));
  $("task").setAttribute("aria-pressed", String(scene.taskActive));
  $("blurb").textContent = scene.styleDef.blurb;
  $("feel").hidden = scene.styleId !== "feelings";
  $("melt").classList.toggle("on", scene.isMeltHeld());
}
syncControls();

// Joystick: one stick turns the head and moves the body (look target + locomotion, -1..1).
// Pointer events cover touch, mouse and pen; pointer capture keeps the drag while the pointer leaves the pad.
const joy = $("joy"), knob = $("knob");
let joyPointer: number | null = null;
const JOY_RANGE = 0.32; // knob travel as a fraction of pad width
const joyMove = (e: PointerEvent): void => {
  const r = joy.getBoundingClientRect();
  let x = ((e.clientX - r.left) / r.width) * 2 - 1, y = ((e.clientY - r.top) / r.height) * 2 - 1;
  const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
  knob.classList.remove("spring");
  knob.style.transform = "translate(" + x * r.width * JOY_RANGE + "px," + y * r.width * JOY_RANGE + "px)";
  scene.joystick(x * 1.1, -y * 1.1);
};
const joyUp = (e: PointerEvent): void => {
  if (joyPointer === null || e.pointerId !== joyPointer) return;
  joyPointer = null;
  if (joy.hasPointerCapture(e.pointerId)) joy.releasePointerCapture(e.pointerId);
  knob.classList.add("spring");
  knob.style.transform = "";
  scene.joystickRelease();
};
joy.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  if (joyPointer !== null) return;
  joyPointer = e.pointerId;
  joy.setPointerCapture(e.pointerId);
  joyMove(e);
});
joy.addEventListener("pointermove", (e) => { if (e.pointerId === joyPointer) { e.preventDefault(); joyMove(e); } });
joy.addEventListener("pointerup", joyUp); joy.addEventListener("pointercancel", joyUp); joy.addEventListener("lostpointercapture", joyUp);
joy.addEventListener("contextmenu", (e) => e.preventDefault());

// Give each look its own swatch.
for (const [id, b] of styleBtns) {
  const sw = document.createElement("span"); sw.className = "swatch sw-" + id; sw.setAttribute("aria-hidden", "true");
  if (id === "baymax") {
    sw.innerHTML = `<svg viewBox="0 0 40 40" fill="#f9fbff">
      <path d="M1 41Q3 24 20 21Q37 24 39 41"/>
      <ellipse cx="20" cy="17" rx="14.7" ry="10.3" fill="#c4ceda"/>
      <ellipse cx="20" cy="15.7" rx="14.5" ry="10"/>
      <path d="M13.5 17h13" stroke="#111317" stroke-width="1.1"/>
      <g fill="#111317"><circle cx="13.5" cy="17" r="2.1"/><circle cx="26.5" cy="17" r="2.1"/></g>
      <circle cx="27" cy="32" r="3.1" stroke="#c4ceda"/>
    </svg>`.replace(/>\s+</g, "><");
  }
  if (id === "lumi") {
    sw.innerHTML = '<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="20" fill="#b5ebff"/><circle cx="20" cy="20" r="16" fill="#36ccff"/><circle cx="20" cy="20" r="13.5" fill="#0a70ff"/><g fill="#fff"><rect x="13" y="14.5" width="4" height="8" rx="2"/><rect x="23" y="14.5" width="4" height="8" rx="2"/></g><path d="M17 26q3 2 6 0" fill="none" stroke="#fff" stroke-width="1.5" stroke-linecap="round"/></svg>';
  }
  if (id !== "baymax" && id !== "lumi") {
    sw.classList.add("style-preview");
    sw.style.backgroundImage = "url(/styles/" + id + ".webp)";
  }
  const lab = document.createElement("span"); lab.className = "rlab"; lab.textContent = b.textContent;
  b.textContent = ""; b.append(sw, lab);
  b.setAttribute("role", "radio"); b.setAttribute("aria-label", lab.textContent ?? "");
}

initAbout();

// Quick actions light up only while the gesture plays. The mood row owns lasting selections.
const KEYS: Partial<Record<GestureId, string>> = { smile: "1", nod: "2", angry: "3", winkRight: "4" };
const listed = MOVES as readonly (Move & { id: GestureId })[];
// Baymax and Lumi add their own buttons.
const ACTIONS = listed.filter(m => m.kind === "once" && !m.hidden && (!m.only || m.only === "person"))
  .map(m => ({ id: m.id, label: m.label, key: KEYS[m.id] }));
const sustained = listed.filter(m => m.kind === "loop");
const breathLabels = new Map<BreathLevel, string>(BREATH_ACTIONS.map(b => [b.id, b.label + " breath"]));
const stopButtons = document.querySelectorAll<HTMLButtonElement>(".stop-action");
// Only offer Stop for a manual action. Speech and automatic blinks can also drive the face.
let manualAction: GestureId | null = null;
function fire(g: GestureId): void {
  if (g !== "spin" && !BAYMAX_ACTIONS.some(action => action.id === g)) takeFaceControl();
  scene.toggleGesture(g);
  if (g !== "spin") manualAction = g;
  syncActions();
}
function fireBreath(level: BreathLevel): void {
  takeFaceControl();
  scene.toggleBreath(level);
  syncActions();
}
for (const button of stopButtons) button.onclick = () => {
  if (manualAction && scene.activeGestures(false).includes(manualAction)) fire(manualAction);
  else if (scene.breath) { scene.setBreath(null); syncActions(); }
};
function syncActions(): void {
  const active = new Set(scene.activeGestures(false));
  if (manualAction && !active.has(manualAction)) manualAction = null;
  const activeBreath = scene.breath;
  const current = (manualAction && actionLabels.get(manualAction)) || (activeBreath && breathLabels.get(activeBreath)) || null;
  for (const button of stopButtons) {
    if (button.hidden !== !current) button.hidden = !current;
    if (current && button.textContent !== "Stop " + current) button.textContent = "Stop " + current;
  }
  for (const b of actionButtons) {
    const on = active.has(b.dataset.gesture!);
    if (b.getAttribute("aria-pressed") === String(on)) continue;
    b.setAttribute("aria-pressed", String(on));
    b.classList.toggle("playing", on);
  }
  for (const b of breathButtons) {
    const on = activeBreath === b.dataset.breath;
    if (b.getAttribute("aria-pressed") === String(on)) continue;
    b.setAttribute("aria-pressed", String(on));
    b.classList.toggle("playing", on);
  }
  const task = $("task");
  if (task.getAttribute("aria-pressed") !== String(scene.taskActive)) task.setAttribute("aria-pressed", String(scene.taskActive));
}

// Mood tokens for the feelings bar: a small face glyph (eyes + mouth) per feeling, drawn in currentColor.
const eye = (cx: number, kind: "dot" | "happy" | "wide" | "angry" | "sad" | "half" | "up" | "raised"): string => {
  if (kind === "happy") return '<path d="M' + (cx - 3.2) + ' 12.2q3.2 -4.4 6.4 0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>';
  if (kind === "angry" || kind === "sad") {
    const down = (kind === "angry") === (cx < 20);
    return `<path d="M${cx - 3.2} ${down ? "10l6.4 3" : "13l6.4 -3"}" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>`;
  }
  if (kind === "raised") return `<path d="M${cx - 3} 9q3-3 6 0" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="${cx + 1}" cy="13" r="2.1" fill="currentColor"/>`;
  if (kind === "wide") return '<circle cx="' + cx + '" cy="11" r="3.3" fill="none" stroke="currentColor" stroke-width="1.8"/>';
  if (kind === "half") return '<path d="M' + (cx - 3.2) + ' 11.4h6.4" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>';
  if (kind === "up") return '<circle cx="' + (cx + 1) + '" cy="9.4" r="2.1" fill="currentColor"/>';
  return '<circle cx="' + cx + '" cy="11" r="2.1" fill="currentColor"/>';
};
const face = (l: Parameters<typeof eye>[1], r: Parameters<typeof eye>[1], mouth: string): string =>
  '<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="18.2" fill="none" stroke="currentColor" stroke-width="1.6"/>' + eye(13.5, l) + eye(26.5, r) + mouth + "</svg>";
const M = {
  smile: '<path d="M14 24.5q6 5.5 12 0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  soft: '<path d="M15.5 25q4.5 3 9 0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  flat: '<path d="M15.5 25.5h9" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  frown: '<path d="M14 27.5q6 -5 12 0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  o: '<circle cx="20" cy="26" r="2.6" fill="none" stroke="currentColor" stroke-width="2"/>',
  wavy: '<path d="M15 26q2.5 -2.4 5 0t5 0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  teeth: '<rect x="12" y="22" width="16" height="7" rx="3.5" stroke="currentColor" stroke-width="2" fill="none"/><path d="M17 22v7m6-7v7" stroke="currentColor" stroke-width="1.5"/>',
  open: '<ellipse cx="20" cy="25" rx="6" ry="8" fill="currentColor"/>',
  smirk: '<path d="M14.5 26.5q7 1.5 11-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  grin: '<path d="M14 23.5h12q-1 7.5-6 7.5t-6-7.5z" fill="currentColor"/>',
  slant: '<path d="M14 27l11-3" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
};
const FEEL_GLYPH: Record<FeelingId, string> = {
  calm: face("half", "half", M.soft), warm: face("happy", "happy", M.soft), listening: face("dot", "dot", M.flat),
  curious: face("dot", "wide", M.o), thinking: face("up", "up", M.flat), unsure: face("dot", "half", M.wavy),
  delighted: face("happy", "happy", M.smile), startled: face("wide", "wide", M.o), angry: face("angry", "angry", M.frown),
  deflated: face("sad", "sad", M.frown),
  stern: face("angry", "angry", M.flat), furious: face("angry", "angry", M.teeth),
  scream: face("angry", "angry", M.open), skeptical: face("raised", "half", M.slant),
  afraid: face("wide", "wide", M.frown),
  cry: face("half", "half", M.frown + '<path d="M27 16q-4 5 0 5t0-5" fill="currentColor"/>'),
  bashful: face("half", "happy", M.soft), flirty: face("raised", "dot", M.smile), smitten: face("up", "up", M.smile),
  softSmile: face("dot", "dot", M.soft), smirk: face("dot", "raised", M.smirk),
  amazed: face("wide", "wide", M.grin), indignant: face("angry", "angry", M.o),
  confused: face("raised", "angry", M.wavy), sleepy: face("half", "half", M.o),
  excited: face("wide", "happy", M.grin), bored: face("half", "half", M.flat),
  laughing: face("happy", "happy", M.grin), proud: face("up", "up", M.smirk),
  realHappy: face("happy", "happy", M.o), happyPlus: face("happy", "happy", M.open),
  relieved: face("half", "half", M.smile), worried: face("sad", "sad", M.wavy),
  disgusted: face("angry", "half", M.slant), unimpressed: face("half", "raised", M.flat),
};
const moodButtons: HTMLButtonElement[] = [];
const actionLabels = new Map([...ACTIONS, ...sustained, ...BAYMAX_ACTIONS].map(a => [a.id, a.label]));
function actionButton(id: GestureId, label: string, key?: string): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  button.dataset.gesture = id;
  button.textContent = label;
  if (key) {
    button.setAttribute("aria-keyshortcuts", key);
    button.title = label + " (" + key + ")";
  }
  button.onclick = () => fire(id);
  return button;
}
function buildBreath(forPanel: boolean): HTMLElement {
  const wrap = document.createElement("div");
  wrap.className = "breath-section";
  if (forPanel) {
    const h = document.createElement("h2");
    h.textContent = "Breathing";
    wrap.append(h);
  } else {
    const head = document.createElement("div");
    head.className = "action-label breath-head";
    const title = document.createElement("span");
    title.textContent = "Breathing";
    const hint = document.createElement("small");
    hint.textContent = "Body + face, stays on";
    head.append(title, hint);
    wrap.append(head);
  }
  const row = document.createElement("div");
  row.className = "breath-row";
  row.setAttribute("role", "group");
  row.setAttribute("aria-label", "Breathing");
  for (const item of BREATH_ACTIONS) {
    const b = document.createElement("button");
    b.type = "button";
    b.dataset.breath = item.id;
    b.setAttribute("aria-pressed", "false");
    const name = document.createElement("span");
    name.textContent = item.label;
    const sub = document.createElement("small");
    sub.textContent = forPanel ? item.panelSub : item.dockSub;
    b.append(name, sub);
    b.onclick = () => fireBreath(item.id);
    row.append(b);
  }
  wrap.append(row);
  return wrap;
}
// The dock and inspector share the same commands and playback state.
for (const id of ["quickacts", "panelacts"]) {
  const group = $(id);
  for (const action of ACTIONS) {
    const button = actionButton(action.id, action.label, action.key);
    if (PEOPLE_ACTIONS.includes(action.id)) {
      button.className = "people-act";
      button.hidden = scene.styleId !== "person";
    }
    group.append(button);
  }
  const spin = actionButton("spin", "Spin");
  spin.className = "lumi-act";
  spin.hidden = scene.styleId !== "lumi";
  group.append(spin);
  const row = document.createElement("div");
  row.className = "action-grid party-actions";
  row.setAttribute("role", "group");
  row.setAttribute("aria-label", "Stays on");
  const label = document.createElement("strong");
  label.textContent = "Stays on until stopped or replaced";
  row.append(label);
  for (const action of sustained) row.append(actionButton(action.id, action.label));
  if (id === "quickacts") {
    const breath = buildBreath(false);
    group.after(breath, row);
  } else {
    $("stillbtn").after(buildBreath(true));
    group.after(row);
  }
}
const actionButtons = document.querySelectorAll<HTMLButtonElement>("#acttray [data-gesture], #pane-act [data-gesture], #pane-look [data-gesture]");
$("stillbtn").onclick = () => { scene.setStill(!scene.still); dispatchEvent(new Event("broski:still")); };
const breathButtons = document.querySelectorAll<HTMLButtonElement>("#acttray [data-breath], #pane-act [data-breath]");
initAuto();
syncActions();
setInterval(syncActions, 80); // Also update when a timed gesture finishes on its own.
for (const f of MOOD_OPTIONS) {
  const b = document.createElement("button");
  b.className = "wi feel"; b.dataset.feeling = f.id; b.setAttribute("aria-pressed", "false");
  b.innerHTML = FEEL_GLYPH[f.id] + "<span>" + f.label + "</span>";
  b.addEventListener("click", () => chooseMood(f.id));
  $("wheelstrip").append(b); moodButtons.push(b);
  const chip = feelBtns.get(f.id)!;
  chip.insertAdjacentHTML("afterbegin", FEEL_GLYPH[f.id]);
}
const strip = $("wheelstrip");
let selTok: HTMLButtonElement | null = null;
function syncWheel(): void {
  const current = moodButtons.find(button => button.dataset.feeling === scene.selectedMood) ?? null;
  if (current === selTok) return;
  selTok?.classList.remove("sel");
  selTok?.setAttribute("aria-pressed", "false");
  selTok = current;
  current?.classList.add("sel");
  current?.setAttribute("aria-pressed", "true");
}
syncWheel();
// Voice and camera input can change the mood while the tray is open.
scene.onChange = () => {
  syncControls();
  syncWheel();
  syncActions();
};
window.addEventListener("keydown", (e) => {
  if (!strip.offsetWidth || document.body.classList.contains("emote-on")) return;
  const t = e.target as HTMLElement;
  if (t && (t.tagName === "INPUT" || t.tagName === "SELECT" || t.tagName === "TEXTAREA")) return;
  const k = e.key;
  const toks = moodButtons;
  const cur = toks.indexOf(t instanceof HTMLButtonElement && strip.contains(t) ? t : selTok ?? toks[0]);
  const step = k === "ArrowLeft" || k === "[" ? -1 : k === "ArrowRight" || k === "]" ? 1 : 0;
  if (step) {
    e.preventDefault(); e.stopImmediatePropagation();
    const next = toks[Math.max(0, Math.min(toks.length - 1, cur + step))];
    next.focus({preventScroll:true});
    next.scrollIntoView({ block: "nearest" });
  }
}, true);
// Drag from either dock button or tap to browse. A cancelled drag never selects a tile.
let dragPointer: number | null = null;
let hot: HTMLButtonElement | null = null;
function setHot(button: HTMLButtonElement | null): void {
  hot?.classList.remove("hot");
  hot = button;
  hot?.classList.add("hot");
}
function expressionTray(trigger: HTMLElement, id: "tray" | "acttray"): void {
  const tray = $(id);
  const toggle = () => tray.hidden ? studio.show(id) : studio.hidePop();
  trigger.addEventListener("pointerdown", e => {
    if (!e.isPrimary || e.button !== 0 || dragPointer !== null) return;
    e.preventDefault();
    dragPointer = e.pointerId;
    trigger.setPointerCapture(e.pointerId);
    toggle();
  });
  trigger.addEventListener("pointermove", e => {
    if (dragPointer !== e.pointerId || tray.hidden) return;
    const target = document.elementFromPoint(e.clientX, e.clientY)
      ?.closest<HTMLButtonElement>("button[data-feeling], button[data-gesture], button[data-breath]");
    setHot(target && tray.contains(target) && !target.disabled ? target : null);
  });
  const finish = (e: PointerEvent) => {
    if (dragPointer !== e.pointerId) return;
    dragPointer = null;
    if (trigger.hasPointerCapture(e.pointerId)) trigger.releasePointerCapture(e.pointerId);
    const target = hot;
    setHot(null);
    if (e.type === "pointerup" && !tray.hidden && target && tray.contains(target)) target.click();
  };
  trigger.addEventListener("pointerup", finish);
  trigger.addEventListener("pointercancel", finish);
  trigger.addEventListener("lostpointercapture", finish);
  trigger.addEventListener("click", e => { if (e.detail === 0) toggle(); });
}
expressionTray($("wheelbtn"), "tray");
expressionTray($("actbtn"), "acttray");

// Desktop keyboard: WASD / arrows = joystick, 1-4 = actions, Q = wheel, Esc = close
const held = new Set<string>();
const KEYMAP: Record<string, [number, number]> = { w: [0, 1], arrowup: [0, 1], s: [0, -1], arrowdown: [0, -1], a: [-1, 0], arrowleft: [-1, 0], d: [1, 0], arrowright: [1, 0] };
function applyKeys(): void {
  let x = 0, y = 0;
  for (const k of held) { const v = KEYMAP[k]; if (v) { x += v[0]; y += v[1]; } }
  const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
  if (x === 0 && y === 0) scene.joystickRelease(); else scene.joystick(x * 1.1, y * 1.1);
  knob.style.transform = "translate(" + x * 36 + "px," + (-y * 36) + "px)";
}
window.addEventListener("keydown", (e) => {
  const t = e.target as HTMLElement;
  if (t && (t.tagName === "INPUT" || t.tagName === "SELECT" || t.tagName === "TEXTAREA")) return;
  if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || document.body.classList.contains("emote-on") || document.querySelector("dialog[open]")) return;
  const k = e.key.toLowerCase();
  if (k in KEYMAP) { e.preventDefault(); if (!held.has(k)) { held.add(k); applyKeys(); } return; }
  const act = ACTIONS.find((a) => a.key === k);
  if (act) { if (!e.repeat && !document.body.classList.contains("demo-on")) fire(act.id); return; }
  if (k === "q" && !e.repeat) $("wheelbtn").click();

});
window.addEventListener("keyup", (e) => { const k = e.key.toLowerCase(); if (held.delete(k)) applyKeys(); });
function releaseInputs(): void {
  scene.releaseAngry();
  if (held.size) { held.clear(); applyKeys(); }
  dragPointer = null;
  setHot(null);
}
window.addEventListener("blur", releaseInputs);
document.addEventListener("visibilitychange", () => { if (document.hidden) releaseInputs(); });

// 1.17.0: on desktop, resting the mouse on any control turns Broski to face forward and pauses cursor tracking.
// Hover never starts an emote or a state.
const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const CONTROL_SEL = "button, input, select, textarea, label, a, summary, [role=radio], #topbar, #dock, #acttray, #moremenu, #joywrap, #tray, #bgopts, #panel, #emote, #livebar, #saybox, #campreview, #callbar, #calljoin, #call-restore";
const view = document.getElementById("view");
document.addEventListener("pointerover", (e) => {
  if (e.pointerType !== "mouse" || !finePointer.matches) return;
  const t = e.target as Element | null;
  const onControl = !!t && t !== view && !!t.closest && !!t.closest(CONTROL_SEL);
  scene.setUiFace(onControl, reduceMotion.matches);
}, true);
document.documentElement.addEventListener("pointerleave", () => scene.setUiFace(false, reduceMotion.matches));

// Emote with me mode (type a line, the avatar reacts, replay with captions, save a clip)
initToast();
initEmote(scene);

// 1.24.1: subtle cue when a double click / double tap resets the view (visible in Clean view too).
{
  const cue = document.createElement("div");
  cue.id = "resetcue"; cue.setAttribute("role", "status"); cue.setAttribute("aria-live", "polite");
  document.body.appendChild(cue);
  let cueTimer = 0;
  scene.canvas.addEventListener("broski-viewreset", () => {
    const bar = document.getElementById("topbar"); const b = bar && !document.body.classList.contains("clean") ? bar.getBoundingClientRect().bottom : 0;
    cue.style.top = Math.round(Math.max(8, b + 8)) + "px";
    cue.textContent = "View reset";
    cue.classList.remove("on"); void cue.offsetWidth; cue.classList.add("on");
    clearTimeout(cueTimer); cueTimer = window.setTimeout(() => cue.classList.remove("on"), 1100);
  });
}

// Radios keep the current style in reach from either the tray or the inspector.
$("styles").addEventListener("keydown", (e) => {
  const ids = $("styles").closest("#looktray") ? railOrder : allStyles; const i = ids.indexOf(pickedStyle());
  let n = -1;
  if (e.key === "ArrowDown" || e.key === "ArrowRight") n = (i + 1) % ids.length;
  else if (e.key === "ArrowUp" || e.key === "ArrowLeft") n = i < 0 ? ids.length - 1 : (i - 1 + ids.length) % ids.length;
  else if (e.key === "Home") n = 0;
  else if (e.key === "End") n = ids.length - 1;
  if (n < 0) return;
  e.preventDefault(); e.stopPropagation();
  const b = styleBtns.get(ids[n]);
  b?.click();
  b?.focus({ preventScroll: true });
  b?.scrollIntoView({ block: "nearest", inline: "nearest" });
});

// ---------------- 1.12.0 assistant states row, mouth toggle, state caption ----------------
const SI = (d: string, fill = false): string => '<svg viewBox="0 0 24 24" aria-hidden="true"' + (fill ? ' fill="currentColor" stroke="none"' : ' fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"') + ">" + d + "</svg>";
const STATE_ICON: Record<AssistState | "idle", string> = {
  idle: SI('<circle cx="12" cy="12" r="7.5" stroke-dasharray="2.2 2.8"/>'),
  loading: SI('<path d="M12 3.5a8.5 8.5 0 1 0 8.5 8.5"/>'),
  searching: SI('<circle cx="10.5" cy="10.5" r="6"/><path d="M19.5 19.5l-4.6-4.6"/>'),
  thinking: SI('<circle cx="6.5" cy="15.5" r="1.7"/><circle cx="12" cy="10.5" r="2.4"/><circle cx="18" cy="5.8" r="1.3"/>', true),
  enter: SI('<path d="M4 12h15M13.5 6l6 6-6 6"/>'),
  listening: SI('<rect x="9" y="3.5" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v2.5"/>'),
  speaking: SI('<path d="M4.5 10v4M8.5 7v10M12.5 4v16M16.5 8v8M20.5 10.5v3"/>'),
  typing: SI('<circle cx="6" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="18" cy="12" r="1.8"/>', true),
  reading: SI('<path d="M5 6h14M5 10h14M5 14h10M5 18h6.5"/>'),
  done: SI('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
  error: SI('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5v5.5M12 16.4v.1"/>'),
  waiting: SI('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5v4.8l3 1.9"/>'),
  offline: SI('<path d="M19.5 14.6A8 8 0 1 1 9.4 4.5a6.3 6.3 0 0 0 10.1 10.1z"/>'),
};
const stateRow = $("staterow");
const stateBtns = new Map<string, HTMLButtonElement>();
for (const st of [{ id: "idle", label: "Idle" }, ...ASSIST_STATES] as { id: AssistState | "idle"; label: string }[]) {
  const b = document.createElement("button");
  b.type = "button"; b.className = "wi st st-" + st.id; b.dataset.state = st.id;
  b.innerHTML = STATE_ICON[st.id] + '<span class="st-l">' + st.label + "</span>";
  b.setAttribute("aria-pressed", "false");
  b.addEventListener("click", () => {
    const next = st.id === "idle" || scene.assist === st.id ? null : st.id;
    takeFaceControl();
    scene.clearPreview();
    scene.setAssist(next);
    syncActions();
  });
  (stateBtns.size < 6 ? stateRow : $("morestates")).appendChild(b); stateBtns.set(st.id, b);
}
const capEl = $("statecap");
let capFor: string | null = null;
function syncStates(): void {
  const cur = scene.assist ?? "idle";
  for (const [id, b] of stateBtns) { const on = id === cur; b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); }
  const s = scene.assist;
  $("captionnow").textContent = ASSIST_STATES.find(x=>x.id === s)?.caption ?? "Idle";
  if (s !== capFor) {
    capFor = s;
    if (s) {
      const def = ASSIST_STATES.find((x) => x.id === s)!;
      capEl.querySelector(".sc-i")!.innerHTML = STATE_ICON[s];
      capEl.querySelector(".sc-t")!.textContent = def.caption;
      capEl.dataset.state = s; capEl.hidden = false;
      capEl.classList.remove("in"); void capEl.offsetWidth; capEl.classList.add("in");
    } else { capEl.classList.remove("in"); capEl.hidden = true; delete capEl.dataset.state; }
  }
}
const prevChange3 = scene.onChange;
scene.onChange = () => { prevChange3?.(); syncStates(); syncMouth(); };
// Mouth toggle (persisted). Default on.
const mouthBtn = $("mouthtoggle");
function syncMouth(): void {
  const fixed = scene.fixedMouth;
  (mouthBtn as HTMLButtonElement).disabled = fixed;
  // Voice replies still read the note when the row is hidden.
  $("look-mouth").hidden = fixed;
  $("mouthnote").hidden = !fixed;
  if (fixed) $("mouthnote").textContent = scene.styleId === "baymax" ? "Baymax’s chest lights up when speaking." :
    scene.styleId === "sila" ? "Sila speaks in light, so it has no mouth." :
    scene.styleId === "aumi" ? "Aumi’s eyes and speaker slots light up when speaking." :
    scene.styleId === "2x" ? "2x has no mouth. Its ear rings light up when speaking." :
    scene.styleId === "alloy" ? "Alloy always shows the mouth." : "People always shows the mouth.";
  mouthBtn.title = fixed ? $("mouthnote").textContent! : "Show or hide the mouth";
  mouthBtn.setAttribute("aria-pressed", String(scene.mouthOn)); mouthBtn.classList.toggle("on", scene.mouthOn); }
restoreFinish();
applyLook(scene, lookParams);
syncControls();
mouthBtn.addEventListener("click", () => {
  scene.setMouth(!scene.mouthOn);
  if (scene.styleId === "orrivu") return saveFinish();
  try { localStorage.setItem(MOUTH_KEY, scene.mouthOn ? "on" : "off"); } catch { /* storage blocked */ }
});
syncStates(); syncMouth();
// 1.13.0 camera mimic + listen-and-reply
const live = initLive(scene, id => {
  // Asking for Gloss by name means the glossy finish.
  if (id === "broski") { if (scene.styleId === "clay") scene.setStyle("broski"); scene.setFlat(false); saveStyle(); }
  chooseStyle(id);
}, {
  visi: () => { const params = new URLSearchParams(); shareVisi?.(params, "talk"); return params; },
  person: p => personEditor.edit(p),
  colors: (colors, mood) => {
    if (mood) scene.setOrb(false);
    for (const key of Object.keys(colors) as ColorKey[]) scene.setColor(key, colors[key]!);
    if (scene.styleId === "feelings") saveStyle(); else saveFinish();
    syncControls();
  },
});
(window as unknown as { broskiLive: unknown }).broskiLive = live;
// 1.25.13: ?trackdebug=1 tracker HUD and the shared PAD emotion helpers (window.broskiPad, for agents and tests)
initTrackHud(live, scene);
(window as unknown as { broskiPad: unknown }).broskiPad = { FEELING_PAD, nearestFeeling, mixAt, padOfMix, padFromFace, faceLabel, lastEmotion };

const background = initBackgrounds(scene);
initShareLook(scene, background, params => shareVisi?.(params));
// 1.22.8 Demo mode
(window as unknown as { broskiClean: unknown }).broskiClean = initClean();   /* before the demo and tooltips so Esc restores the controls first */
initPip(scene);   /* 1.25.4 */
(window as unknown as { broskiDemo: unknown }).broskiDemo = initDemo(scene, live.voice);
// 1.22.1 tooltips
initTooltips();
// 1.25.0 Person creator
const personEditor = initPerson(scene);
const studio = initStudio(scene, personEditor);
initMemory(chooseStyle);
initPanelAvailability(scene);
initPortraitLight(scene);
initClips(scene, live.voice, personEditor);
// Needs the dock and panel in place: it measures them to keep controls off the fold.
const duo = initDuo(scene, live.hub, {
  styles: allStyles, chooseStyle, chooseMood, sync: syncControls,
});
(window as unknown as { broskiDuo: unknown }).broskiDuo = duo;
// Live peer-to-peer Avatar call rooms (standard Call mode + iPhone Duo mode).
(window as unknown as { broskiCall: unknown }).broskiCall = initCall(scene, live.hub, {
  styles: allStyles,
  duo,
  shareVisi: () => shareVisi,
  openLookEditor: () => {
    if ($("panel").getAttribute("aria-hidden") === "true") $("gear").click();
    $("tab-look").click();
  },
  closePanel: () => {
    if ($("panel").getAttribute("aria-hidden") === "false") $("panelclose").click();
  },
  sync: syncControls,
});
// A stock portrait can be picked again. Any other look is the visitor's own work.
const ownLook = () => personEditor.edited() && !CARDS.some(card => card.portrait && personEditor.wears(card.portrait, card.changes));
initRing({
  cover: on => { scene.covered = on; },
  choose: ({ style, portrait, changes }) => {
    chooseStyle(style);
    // The first People card stands for your own look once you have edited one.
    if (portrait && !(portrait === STARTING_PORTRAIT && ownLook())) personEditor.wear(portrait, changes);
  },
  worn: ({ style, portrait, changes }) => style === pickedStyle() && (!portrait || portrait === STARTING_PORTRAIT && ownLook() || personEditor.wears(portrait, changes)),
  picked: (keyboard, edit) => studio.pickLook({ detail: keyboard ? 0 : 1 }, edit),
  ready: async style => {
    const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
    const late = performance.now() + 2500;
    do await frame(); while (style === "person" && !scene.realActive() && performance.now() < late);
    // One more frame, so the new bot has been drawn before the card fades.
    await frame();
  },
  warm: () => scene.preparePeople(),
  mark: syncStyleButtons,
});
