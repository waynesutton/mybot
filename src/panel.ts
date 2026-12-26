import type { BroskiScene } from "./engine";

const el = (id: string) => document.getElementById(id)!;

// Face controls can take over from the camera. Live replies own assistant states.
export function initPanelAvailability(scene: BroskiScene): void {
  function update() {
    const camera = el("cambtn").getAttribute("aria-pressed") === "true";
    const chat = document.body.classList.contains("chat-on");
    const demo = document.body.classList.contains("demo-on");
    const note = demo ? "Stop the demo to preview expressions." : "Choosing an expression or state turns off Mirror.";
    for (const b of document.querySelectorAll<HTMLButtonElement>("#feelbtns button, #tray [data-feeling], #acttray [data-gesture], #pane-act [data-gesture]")) b.disabled = demo;
    el("moodnote").hidden = !camera && !demo;
    el("moodnote").textContent = note;
    for (const b of document.querySelectorAll<HTMLButtonElement>("#pane-state [data-state]")) b.disabled = demo || chat;
    el("statenote").hidden = !camera && !demo && !chat;
    el("statenote").textContent = chat ? "End chat to preview assistant states." : note;
    const bg = document.querySelector<HTMLInputElement>('#pickers [data-key="bg"]')!;
    bg.disabled = scene.bgOn;
    bg.title = scene.bgOn ? "Turn off Background to use the solid colour." : "Background colour";
    bg.parentElement!.title = bg.title;
    const test = el("voicetest") as HTMLButtonElement;
    test.disabled = chat;
    test.title = chat ? "End chat to preview a voice." : "";
  }
  const observer = new MutationObserver(update);
  for (const node of [document.body, el("cambtn"), el("bgswitch")]) {
    observer.observe(node, { attributes: true, attributeFilter: ["class", "aria-pressed"] });
  }
  update();
}
