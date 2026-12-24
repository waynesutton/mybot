import type { BroskiScene } from "./engine";
import type { Voice } from "./voice";
import { matchVoice, nearestPortrait } from "./voice-match";
import { VOICES, defaultVoice, findVoice, type AvatarVoice, type VoiceId } from "../shared/voices";

const KEY = "avatar-voices";

/** Give each avatar a voice and let the visitor change it. A choice stays with that avatar on this device. */
export function initVoicePicker(scene: BroskiScene, voice: Voice, sample: () => void): void {
  const box = document.getElementById("voices")!, list = document.getElementById("voice-list")!;
  let chosen: Record<string, unknown> = {};
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    if (saved && typeof saved === "object") chosen = saved as Record<string, unknown>;
  } catch { /* storage blocked or damaged */ }

  const avatar = () => scene.styleId === "person" ? "person:" + nearestPortrait(scene.getPerson()) : scene.styleId;
  const matched = (): AvatarVoice => findVoice(matchVoice(scene.styleId, scene.getPerson())) ?? defaultVoice;
  voice.pick = () => findVoice(chosen[avatar()]) ?? matched();

  const rows = new Map<VoiceId | "match", HTMLButtonElement>();
  function row(id: VoiceId | "match", name: string, note: string, parent: HTMLElement) {
    const button = document.createElement("button"), detail = document.createElement("span");
    button.type = "button";
    button.dataset.voice = id;
    detail.textContent = note;
    button.append(name, detail);
    button.onclick = () => {
      if (id === "match") delete chosen[avatar()];
      else chosen[avatar()] = id;
      try { localStorage.setItem(KEY, JSON.stringify(chosen)); } catch { /* session only */ }
      if (voice.mode === "device") voice.setMode("eleven");
      sync();
      sample();
    };
    parent.append(button);
    rows.set(id, button);
  }
  row("match", "Match avatar", "", list);
  for (const group of new Set(VOICES.map(v => v.group))) {
    const section = document.createElement("div"), title = document.createElement("h3");
    section.setAttribute("role", "group");
    section.setAttribute("aria-label", group);
    title.textContent = group;
    section.append(title);
    for (const v of VOICES) if (v.group === group) row(v.id, v.name, v.note, section);
    list.append(section);
  }
  function sync() {
    const current = findVoice(chosen[avatar()])?.id ?? "match";
    for (const [id, button] of rows) button.setAttribute("aria-pressed", String(id === current));
    rows.get("match")!.querySelector("span")!.textContent = matched().name;
  }
  box.addEventListener("toggle", e => {
    if ((e as ToggleEvent).newState !== "open") return;
    sync();
    list.querySelector<HTMLElement>("[aria-pressed=true]")?.focus();
  });
  // Typing here must not reach the page's shortcuts. The browser still closes the list on Escape.
  box.addEventListener("keydown", e => e.stopPropagation());
}
