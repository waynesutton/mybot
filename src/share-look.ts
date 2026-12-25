import { COLOR_KEYS, FEELINGS, STYLES, SWATCHES, type AvatarScene, type StyleId } from "./engine";
import { readLumi } from "./lumi";
import { readSila, silaParams } from "./sila";
import { readTwox, twoxParams } from "./twox";
import { decodePerson, encodePerson } from "./person-params";
import type { BgLayer } from "./backgrounds";

// Keep existing links and saved style IDs working alongside the public names.
export function sharedStyle(name: string | null): StyleId | undefined {
  if (name === "gloss") return "broski";
  if (name === "flat" || name === "joystick") return "joystick";
  if (name === "people") return "person";
  if (name === "glow") return "visi";
  if (name === "orb") return "orb";
  return STYLES.find(style => style.id === name)?.id;
}

const surface = ["gloss", "shading", "glowAmt"] as const;
type ShareVisi = (params: URLSearchParams) => void;

/** Restore visual settings from saved finishes and shared looks. */
export function applyFinish(scene: AvatarScene, params: URLSearchParams): void {
  if (scene.styleId === "orrivu") {
    if (params.has("line")) scene.orrivuMoodLine = params.get("line") !== "fixed";
    if (params.has("eyes")) scene.orrivuEyes = params.get("eyes") === "on";
  }
  const mouth = params.get("mouth");
  if (!scene.fixedMouth && (mouth === "on" || mouth === "off")) scene.setMouth(mouth === "on");
  const swatch = SWATCHES.find(s => s.name === params.get("swatch"));
  if (swatch && !scene.orbOn) scene.applySwatch(swatch);
  if (params.get("dots") === "on") scene.setPoints(true);
  for (const { key } of COLOR_KEYS) {
    const hex = params.get("c_" + key);
    if (hex && /^[0-9a-f]{6}$/i.test(hex) && (!scene.orbOn || key === "bg")) scene.setColor(key, "#" + hex);
  }
  for (const key of surface) {
    const raw = params.get(key);
    if (!raw || !/^\d(\.\d{1,2})?$/.test(raw)) continue;
    const value = Number(raw);
    if (value <= (key === "glowAmt" ? 1.4 : 1)) scene.setNum(key, value);
  }
}

// Apply only known visual controls. A shared look never starts a live mode.
export function applyLook(scene: AvatarScene, params: URLSearchParams): void {
  const mood = params.get("mood");
  const feeling = FEELINGS.find(f => f.id === mood);
  if (feeling || mood === "none") scene.setFeeling(feeling?.id ?? null);
  if (scene.styleId === "lumi") {
    const glow = params.get("edge");
    scene.setLumi(readLumi({ shape: params.get("shape"), colour: params.get("colour"), glow: glow === "on" ? true : glow === "off" ? false : undefined }));
  }
  if (scene.styleId === "sila") scene.setSila(readSila(Object.fromEntries(params)));
  if (scene.styleId === "2x") scene.setTwox(readTwox(Object.fromEntries(params)));
  if (params.get("view") === "full") scene.showBody(true);
  applyFinish(scene, params);
}

/** What the colors and surface change from the style's own. */
export function finishParams(scene: AvatarScene, params: URLSearchParams): void {
  if (scene.styleId === "orrivu") {
    params.set("line", scene.orrivuMoodLine ? "mood" : "fixed");
    params.set("eyes", scene.orrivuEyes ? "on" : "off");
    params.set("mouth", scene.mouthOn ? "on" : "off");
  }
  const def = scene.styleDef;
  const colors = scene.getColors();
  const defaults = { ...def.colors, headStart: def.colors.s0, headMid: def.colors.s2, headEnd: def.colors.s4 };
  // Applying a swatch also recalculates gradient stops, so leave the original finish intact.
  const custom = scene.styleId === "feelings" && !scene.moodColoursOn && !scene.orbOn;
  const changed = custom || COLOR_KEYS.some(({ key }) => colors[key] !== defaults[key]);
  const swatch = changed && scene.swatch;
  if (swatch && !scene.moodColoursOn && !scene.orbOn) {
    params.set("swatch", swatch.name);
  } else {
    for (const { key } of COLOR_KEYS) {
      if (scene.orbOn && key !== "bg") continue;
      if (scene.moodColoursOn && key.startsWith("head")) continue;
      if (custom || colors[key] !== defaults[key]) params.set("c_" + key, colors[key].slice(1));
    }
    if (scene.pointsOn) params.set("dots", "on");
  }
  for (const key of surface) {
    const value = scene.getNum(key);
    if (scene.orbOn || value !== (def.nums[key] ?? 0)) params.set(key, String(value));
  }
}

function lookUrl(scene: AvatarScene, bg: BgLayer, embed: boolean, shareVisi: ShareVisi): URL {
  // Start fresh so the host page's URL, debug flags, chat and free text never carry over.
  const url = new URL(embed ? "/embed.html" : "/", location.origin);
  const def = scene.styleDef;
  const params = url.searchParams;
  params.set("style", scene.orbOn ? "orb" : scene.styleId === "person" ? "people" : def.name.toLowerCase());
  if (!embed && scene.duo?.active) {
    params.set("duo", document.body.classList.contains("duo-preview") ? "preview" : "1");
    scene.duo.sharePlacement(params);
  }
  params.set("mood", scene.selectedMood ?? "none");
  params.set("bg", bg.on ? bg.def.id : "off");
  if (bg.on) bg.shareOptions(params);
  if (!scene.fixedMouth) params.set("mouth", scene.mouthOn ? "on" : "off");
  if (scene.showingBody) params.set("view", "full");
  if (scene.styleId === "person") url.hash = "p=" + encodePerson(scene.getPerson()) + "&l=r";
  if (scene.styleId === "visi") shareVisi(params);
  if (scene.styleId === "lumi") {
    const { shape, colour, glow } = scene.lumiOptions;
    params.set("shape", shape); params.set("colour", colour); params.set("edge", glow ? "on" : "off");
  }
  if (scene.styleId === "sila") silaParams(params, scene.silaOptions);
  if (scene.styleId === "2x") twoxParams(params, scene.twoxOptions);

  finishParams(scene, params);
  return url;
}

function embedCode(url: URL): string {
  const frame = document.createElement("iframe");
  frame.title = "mybot.wtf avatar";
  frame.src = url.href;
  frame.loading = "lazy";
  frame.referrerPolicy = "no-referrer";
  frame.allow = "camera 'none'; microphone 'none'";
  frame.style.cssText = "border:0;width:100%;height:400px";
  return frame.outerHTML;
}

export function serializeLook(scene: AvatarScene, shareVisi?: ShareVisi): string {
  const def = scene.styleDef;
  const params = new URLSearchParams();
  params.set("style", scene.orbOn ? "orb" : scene.styleId === "person" ? "people" : def.name.toLowerCase());
  params.set("mood", scene.selectedMood ?? "none");
  if (!scene.fixedMouth) params.set("mouth", scene.mouthOn ? "on" : "off");
  if (scene.showingBody) params.set("view", "full");
  if (scene.styleId === "visi") shareVisi?.(params);
  if (scene.styleId === "lumi") {
    const { shape, colour, glow } = scene.lumiOptions;
    params.set("shape", shape); params.set("colour", colour); params.set("edge", glow ? "on" : "off");
  }
  if (scene.styleId === "sila") silaParams(params, scene.silaOptions);
  if (scene.styleId === "2x") twoxParams(params, scene.twoxOptions);
  finishParams(scene, params);
  const person = scene.styleId === "person" ? encodePerson(scene.getPerson()) : "";
  return person ? params.toString() + "#p=" + person : params.toString();
}

export function applyLookSnapshot(scene: AvatarScene, raw: string): void {
  const [qs, hash = ""] = raw.split("#");
  const params = new URLSearchParams(qs);
  const style = sharedStyle(params.get("style"));
  // A snapshot lists only what differs from the style, so start from the style's own colors and surface.
  if (style && (style !== "person" || scene.savedStyle !== style)) scene.setStyle(style);
  if (params.get("view") !== "full") scene.showBody(false);
  if (style === "person") {
    const m = hash.match(/(?:^|&)p=([A-Za-z0-9_-]+)/);
    const person = m ? decodePerson(m[1]) : null;
    if (person) scene.setPerson(person);
  }
  applyLook(scene, params);
}

export function initShareLook(scene: AvatarScene, bg: BgLayer, shareVisi: ShareVisi): void {
  const lookButton = document.querySelector<HTMLButtonElement>("#copy-look")!;
  const label = lookButton.textContent;
  let resetLabel: number | undefined;

  async function copy(embed: boolean) {
    const controls = document.getElementById(embed ? "share-embed" : "share-look")!;
    const status = controls.querySelector('[role="status"]')!;
    const output = controls.querySelector("textarea")!;
    const url = lookUrl(scene, bg, embed, shareVisi);
    const text = embed ? embedCode(url) : url.href;
    output.hidden = true;
    status.textContent = "";
    try {
      await navigator.clipboard.writeText(text);
      if (!embed) {
        // The mobile dock can cover the status below the button.
        lookButton.textContent = "Copied";
        resetLabel = window.setTimeout(() => { lookButton.textContent = label; }, 2000);
      }
      status.textContent = embed ? "Embed code copied." : "Look link copied.";
    } catch {
      status.textContent = "Select and copy the text below.";
      output.value = text;
      output.hidden = false;
      output.focus();
      output.select();
    }
  }
  lookButton.onclick = async () => {
    window.clearTimeout(resetLabel);
    lookButton.textContent = label;
    lookButton.disabled = true;
    try {
      await copy(false);
    } finally {
      lookButton.disabled = false;
    }
  };
  document.getElementById("copy-embed")!.onclick = () => copy(true);
}
