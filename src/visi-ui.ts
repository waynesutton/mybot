import { syncRange } from "./range";
import type { Emotion } from "./pad";
import type { BroskiScene, FeelingId } from "./engine";
import { createVisi } from "./visi/state";
import { sharedVisi, visiMood } from "./share-visi";
import { nearestFeeling } from "./visi/pad";
import { mount } from "./visi/render";
import { FIGURES, FIGURE_NAMES, allowed } from "./visi/parts/figure";
import { HEAD_NAMES } from "./visi/parts/heads";
import { BODY_NAMES } from "./visi/parts/bodies";
import { FEELING_NAMES, type FeelingName } from "./visi/feelings";
import type { Activity } from "./visi/activities";
import { ACCENT_NAMES } from "./visi/accents";

/** Look holds how Visi looks, Mood how it feels and Act how it moves. */
interface VisiPanels { look: HTMLElement; mood: HTMLElement; act: HTMLElement }

export function initVisi(scene: BroskiScene, panels: VisiPanels, takeFaceControl: () => void): (params: URLSearchParams, mode?: "talk") => void {
  // A shared look wins over the last character edited in this browser.
  const link = new URLSearchParams(location.search);
  let last = "";
  try { last = localStorage.getItem("emily.visi.last") ?? ""; } catch { /* storage blocked */ }
  const initial = sharedVisi(link.has("style") ? link : new URLSearchParams(last), true, scene.selectedMood);
  let store = initial.store;
  let renderer = mount(scene.canvas, store);
  const hosts = Object.values(panels) as HTMLElement[];
  let host = panels.look;
  let group: HTMLDetailsElement;
  function section(name: string, description = "") {
    group = document.createElement("details");
    group.open = name === "Character";
    const title = document.createElement("summary");
    title.textContent = name;
    group.append(title);
    if (description) {
      const note = document.createElement("p");
      note.className = "note";
      note.textContent = description;
      group.append(note);
    }
    host.append(group);
  }
  function row(name: string, control: HTMLElement) {
    const label = document.createElement("label");
    label.append(name, control);
    group.append(label);
    return label;
  }
  function choice<T extends string>(name: string, options: readonly T[], initial: T, change: (v: T) => void) {
    const select = document.createElement("select");
    for (const value of options) select.add(new Option(value.replaceAll("-", " "), value));
    select.value = initial;
    select.onchange = () => change(options.find(x => x === select.value)!);
    row(name, select);
    return select;
  }
  function range(name: string, value: number, min: number, max: number, change?: (n: number) => void) {
    const input = document.createElement("input");
    Object.assign(input, { type: "range", min, max, step: name === "Hue" ? 1 : 0.01, value });
    const label = row(name, input);
    const valueText = document.createElement("span");
    valueText.className = "visi-value";
    label.insertBefore(valueText, input);
    function display() {
      syncRange(input);
      const seconds = name === "Hold" || name === "Transition" || name === "Lead";
      const suffix = seconds ? " s" : name === "Hue" ? "°" : name === "Spikes" ? "" : "×";
      const text = name === "Hold" && !input.valueAsNumber ? "Keep" : Number(input.valueAsNumber.toFixed(2)) + suffix;
      valueText.textContent = text;
      input.setAttribute("aria-valuetext", text);
    }
    input.oninput = () => { display(); change?.(input.valueAsNumber); };
    display();
    return input;
  }
  function toggle(name: string, checked: boolean, change?: () => void) {
    const input = document.createElement("input");
    Object.assign(input, { type: "checkbox", checked });
    input.onchange = change ?? null;
    row(name, input);
    return input;
  }
  function title() {
    const header = document.createElement("div");
    header.className = "picker-title";
    const heading = document.createElement("h2");
    heading.textContent = "Visi";
    header.append(heading);
    host.append(header);
    return header;
  }
  title();
  section("Character");
  const figure = choice("Character", FIGURE_NAMES, "visitor", figure => { store.character({figure}); syncParts(); });
  figure.id = "visi-character";
  const custom = new Option("Custom", "");
  custom.disabled = true;
  figure.add(custom);
  const head = choice("Head", HEAD_NAMES, store.state.head, head => { store.character({head}); syncParts(); });
  const body = choice("Body", BODY_NAMES, store.state.body, body => { store.character({body}); syncParts(); });
  function syncParts() {
    const s = store.state;
    figure.value = FIGURE_NAMES.find(k => FIGURES[k].head === s.head && FIGURES[k].body === s.body) ?? "";
    head.value = s.head;
    body.value = s.body;
    HEAD_NAMES.forEach((h,i) => head.options[i].disabled = !allowed(h,s.body));
    BODY_NAMES.forEach((b,i) => body.options[i].disabled = !allowed(s.head,b));
  }
  syncParts();
  const form = choice("Form", ["figure","ball"] as const, store.state.form, v => store.form(v));
  const frame = choice("Framing", ["bust","face"] as const, initial.framing, () => {});
  const spikes = range("Spikes", store.state.spikiness, 0, 1, v => store.setSpikiness(v));
  host = panels.mood;
  section("Resting mood and timing", "Visi returns to its resting mood when you clear a mood or its hold ends. Hold and transition apply to the next mood you pick.");
  function manualMood() {
    takeFaceControl();
    scene.clearPreview();
  }
  let lastFeeling: FeelingId | null = scene.selectedMood;
  let playing: FeelingName | "rest" = initial.feeling;
  // Visi owns the colour and timing. Keep the shared jaw and head pose in
  // sync when a saved character loads or a timed hold ends.
  function syncPose(value: FeelingName | "rest") {
    const current = value === "rest" ? "neutral" : value;
    lastFeeling = current === "docile" || current === "disdainful" || current === "neutral" ? null : current;
    if (scene.selectedMood !== lastFeeling) scene.setFeeling(lastFeeling);
  }
  const resting = choice("Resting mood", FEELING_NAMES, initial.restingMood, v => {
    // An expression from a saved character or a link may match no Mood button, so
    // there is nothing to tap to clear it. Let the resting mood replace it.
    if (!scene.selectedMood) {
      manualMood();
      store.feel(null);
      playing = "rest";
      syncPose("rest");
    }
    store.setRestingMood(v);
    followPalette();
  });
  const hold = range("Hold", 0, 0, 10);
  const fade = range("Transition", 0.6, 0.1, 3);
  window.addEventListener("broski:mood", () => {
    if (scene.styleId !== "visi") return;
    stopAccent();
    lastFeeling = scene.selectedMood;
    playing = visiMood(lastFeeling);
    store.feel(playing === "rest" ? null : playing, { hold: hold.valueAsNumber || undefined, over: fade.valueAsNumber });
    followPalette();
  });
  host = panels.look;
  section("Colours", "Edit colours follows the mood you pick, so you see each change on Visi.");
  const turn = range("Hue", initial.colours.turn, -180, 180);
  turn.onchange = recolour;
  const tint = document.createElement("input");
  tint.type = "color"; tint.value = initial.colours.tint ?? "#ff9955"; tint.onchange = recolour;
  const tinted = toggle("Apply tint", !!initial.colours.tint, recolour);
  row("Tint", tint);
  const palettes = initial.colours.feelings;
  const palette = choice("Edit colours", FEELING_NAMES, "calm", syncPalette);
  const own = toggle("Custom colours", false, changePalette);
  const stops = ["Crown", "Chin", "Body"].map((name, i) => {
    const input = document.createElement("input");
    input.type = "color";
    input.defaultValue = ["#ffca77", "#ea7351", "#488c85"][i];
    input.onchange = changePalette;
    row(name, input);
    return input;
  });
  function syncPalette() {
    const list = palettes[FEELING_NAMES[palette.selectedIndex]];
    own.checked = !!list;
    stops.forEach((input,i) => {
      input.disabled = !list;
      input.value = list?.[i] ?? input.defaultValue;
    });
  }
  function changePalette() {
    const key = FEELING_NAMES[palette.selectedIndex];
    if (own.checked) palettes[key] = stops.map(input => input.value);
    else delete palettes[key];
    syncPalette();
    recolour();
  }
  function followPalette() {
    palette.value = playing === "rest" ? nearestFeeling(store.state.restingMood) : playing;
    syncPalette();
  }
  followPalette();
  function recolour() {
    const previous = store.state;
    const next = createVisi({ head: previous.head, body: previous.body, ballWhileWorking: ball.checked,
      colours: {feelings: palettes, turn: turn.valueAsNumber, tint: tinted.checked ? tint.value : undefined} });
    next.load(previous);
    renderer.destroy();
    store = next;
    renderer = mount(scene.canvas, store);
    watchOutline();
    scene.onChange?.();   // a call sends the new colours on
  }
  host = panels.act;
  const activity = document.createElement("span");
  activity.id = "visi-activity";
  title().append(activity);
  section("Movement");
  const follow = toggle("Follow pointer", true);
  const ball = toggle("Ball while working", true, recolour);
  section("Speech accents", "Preview a silent gesture. This does not change your voice or how Visi moves in Talk.");
  const accents = group!;
  const accent = choice("Accent", ACCENT_NAMES, "soft-nod", () => {});
  const size = range("Size", 1, 0, 2);
  const speed = range("Speed", 1, 0.25, 2);
  const lead = range("Lead", 0, 0, 2);
  const side = choice("Side", ["auto","left","right"] as const, "auto", () => {});
  const play = document.createElement("button");
  play.id = "visi-accent";
  let priorActivity: Activity | null = null;
  function previewBlock() {
    if (document.getElementById("cambtn")?.getAttribute("aria-pressed") === "true") return "Turn off Copy face to preview";
    if (document.body.matches(".chat-on,.call-on,.demo-on,.emote-on")) return "Finish the current session to preview";
    if (scene.assist || scene.isTalking()) return "Return to Idle to preview";
    return scene.activeGestures(false).length ? "Finish the action to preview" : "";
  }
  let blocked = "", still = scene.still;
  function updateAccent() {
    const unavailable = scene.still ? "Turn off Still to preview" : store.state.form !== "figure" ? "Choose Figure in Look to preview" : blocked;
    play.disabled = !!unavailable;
    play.textContent = unavailable || (priorActivity ? "Stop accent" : "Preview accent");
    play.setAttribute("aria-pressed", String(!!priorActivity));
  }
  function stopAccent() {
    if (!priorActivity) return;
    renderer.stopAccent();
    store.load({activity: priorActivity});
    priorActivity = null;
    updateAccent();
  }
  // Changing a setting or leaving Act should never leave Visi speaking.
  for (const panel of hosts) {
    panel.addEventListener("change", stopAccent, true);
    panel.addEventListener("change", updateAccent);
  }
  const pane = document.getElementById("pane-act")!;
  const observer = new MutationObserver(() => {
    if (panels.act.hidden || pane.hidden || !document.body.classList.contains("panel-open")) stopAccent();
  });
  observer.observe(panels.act, {attributes:true, attributeFilter:["hidden"]});
  observer.observe(pane, {attributes:true, attributeFilter:["hidden"]});
  observer.observe(document.body, {attributes:true, attributeFilter:["class"]});
  updateAccent();
  play.onclick = () => {
    if (priorActivity) { stopAccent(); return; }
    if (previewBlock()) return;
    priorActivity = store.state.activity;
    store.speak();
    store.accent(ACCENT_NAMES[accent.selectedIndex], {size:size.valueAsNumber, speed:speed.valueAsNumber,
      lead:lead.valueAsNumber, side:side.value === "auto" ? undefined : side.value === "left" ? "left" : "right"});
    updateAccent();
  };
  accents.append(play);
  accents.ontoggle = () => { if (!accents.open) stopAccent(); };

  host = panels.look;
  section("Saved characters", "Save a character and its mood in this browser. Load restores the look without replaying speech.");
  const result = document.createElement("p");
  result.className = "note";
  result.setAttribute("role", "status");
  for (const slot of [1, 2, 3]) {
    const key = "emily.visi." + slot;
    const buttons = document.createElement("div");
    const save = document.createElement("button"), load = document.createElement("button");
    save.textContent = "Save"; load.textContent = "Load";
    for (const button of [save, load]) {
      button.type = "button";
      button.setAttribute("aria-label", button.textContent + " slot " + slot);
    }
    try { load.disabled = !localStorage.getItem(key); } catch { load.disabled = save.disabled = true; }
    save.onclick = () => {
      try {
        const {head, body, form, spikiness, restingMood, feeling} = store.state;
        localStorage.setItem(key, JSON.stringify({head, body, form, spikiness, restingMood, feeling}));
        result.textContent = "Saved slot " + slot + ".";
        load.disabled = false;
      } catch { save.textContent = "Storage full"; }
    };
    load.onclick = () => {
      try {
        stopAccent();
        // Older slots included transient activity. Never replay a saved speaking state.
        const snapshot = JSON.parse(localStorage.getItem(key) ?? "null");
        delete snapshot.activity;
        store.load(snapshot);
        manualMood();
        result.textContent = "Loaded slot " + slot + ".";
        syncParts();
        spikes.value = String(store.state.spikiness);
        spikes.dispatchEvent(new Event("input"));
        const saved = store.state.feeling ? nearestFeeling(store.state.feeling) : "rest";
        playing = saved;
        syncPose(saved);
        resting.value = nearestFeeling(store.state.restingMood);
        followPalette();
        saveLast();
      } catch { load.textContent = "Unavailable"; }
    };
    buttons.append(save,load);
    const line = document.createElement("div");
    line.className = "visi-slot";
    line.append("Slot " + slot, buttons);
    group!.append(line);
  }

  group!.append(result);
  let lastActivity: Activity | undefined;
  // Use the continuous emotion point when Chat, Type or Copy face provides one.
  window.addEventListener("broski:emotion", event => {
    if (scene.styleId !== "visi") return;
    const {pad, feeling: label} = (event as CustomEvent<Emotion>).detail;
    const point = { pleasure: pad.p, arousal: pad.a, dominance: pad.d };
    lastFeeling = label;
    playing = nearestFeeling(point);
    store.feel(point);
  });
  // A new character has a new outline, so Duo view's Auto has to measure it again.
  // A call sends it on as well.
  let outline = "";
  function watchOutline() { store.subscribe(() => {
    const { head, body, form, spikiness } = store.state, now = [head, body, form, spikiness].join();
    if (now !== outline) { outline = now; scene.duo?.refit(); scene.onChange?.(); }
  }); }
  watchOutline();
  scene.visi = (width, height, level, mouth, pose, projection) => {
    const a = scene.assist;
    const current = scene.isTalking() ? "speaking" : a === "listening" || a === "thinking" ? a :
      a === "loading" || a === "typing" || a === "searching" || a === "reading" ? "working" : "idle";
    // Still sits above these settings and works for every bot.
    if (still !== scene.still) { still = scene.still; stopAccent(); updateAccent(); }
    if (accents.open || priorActivity) {
      const reason = previewBlock();
      if (priorActivity && (reason || current !== lastActivity || !renderer.hasAccent())) stopAccent();
      if (blocked !== reason) { blocked = reason; updateAccent(); }
    }
    if (current !== lastActivity) { store.load({ activity: current }); lastActivity = current; }
    if (scene.selectedMood !== lastFeeling) {
      stopAccent();
      lastFeeling = scene.selectedMood;
      playing = visiMood(lastFeeling);
      store.feel(playing === "rest" ? null : playing);
    }
    if (!store.state.feeling && playing !== "rest") {
      playing = "rest";
      syncPose("rest");
    }
    const label = priorActivity ? "Preview" : current === "idle" && a ? a : current;
    if (activity.textContent !== label) activity.textContent = label;
    if (form.value !== store.state.form) { form.value = store.state.form; updateAccent(); }
    store.voice(level);
    const cam = scene.cameraNow();
    const gaze = scene.visiGaze();
    const target = gaze ? {x:gaze[0], y:gaze[1]} : !follow.checked || Math.abs(cam.yaw)+Math.abs(cam.pitch-0.06)>0.03
      ? {x: Math.sin(cam.yaw), y: Math.sin(cam.pitch-0.06)} : null;
    renderer.update({ mouth, pose, parts: scene.material.parts, framing: frame.value === "face" ? "face" : "bust", still: scene.still, target });
    renderer.draw(width, height, projection[0], projection[12], projection[13]);
  };
  function saveLast(): void {
    const params = new URLSearchParams();
    share(params);
    params.delete("vfeel");
    try { localStorage.setItem("emily.visi.last", params.toString()); } catch { /* storage blocked */ }
  }
  for (const panel of hosts) panel.addEventListener("change", saveLast);
  return share;
  function share(params: URLSearchParams, mode?: "talk"): void {
    const { head, body, form, spikiness } = store.state;
    params.set("head", head);
    params.set("body", body);
    params.set("spikes", String(spikiness));
    if (form === "ball") params.set("form", form);
    if (frame.value === "face") params.set("frame", frame.value);
    if (turn.valueAsNumber) params.set("hue", turn.value);
    if (tinted.checked) params.set("tint", tint.value.slice(1));
    // Share named expressions only. Never include camera or voice measurements.
    const rest = nearestFeeling(store.state.restingMood);
    const active = store.state.feeling ? nearestFeeling(store.state.feeling) : "rest";
    if (mode === "talk") {
      // Only the active custom colors belong in Talk. Keep share links unchanged.
      const custom = palettes[active === "rest" ? rest : active];
      if (custom) params.set("palette", custom.join(","));
      return;
    }
    if (rest !== "neutral") params.set("vrest", rest);
    if (scene.selectedMood === lastFeeling && active !== visiMood(lastFeeling)) params.set("vfeel", active);
    for (const name of FEELING_NAMES) {
      const list = palettes[name];
      if (list) params.set("v_" + name, list.map(hex => hex.slice(1)).join(""));
    }
  }
}
