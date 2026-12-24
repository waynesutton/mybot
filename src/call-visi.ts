import type { BroskiScene } from "./engine";

/** Draws a friend's Visi from the look they sent. The editor keeps its own character for when the view comes back. */
export function createCallVisi(scene: BroskiScene): (look: string | null) => void {
  let shown = "", request = 0, stop: (() => void) | undefined;
  return look => {
    const params = new URLSearchParams(look?.split("#")[0]);
    // The scene carries the mood, so a change of mood keeps the character.
    params.delete("mood");
    const next = params.get("style") === "visi" ? params.toString() : "";
    if (next === shown) return;
    shown = next;
    const id = ++request;
    if (!next) { stop?.(); stop = undefined; scene.guestVisi = undefined; return; }
    // Keep the last character up while an edit loads, and never show our own in its place.
    scene.guestVisi ??= () => {};
    void Promise.all([import("./share-visi"), import("./visi/render")]).then(([{ sharedVisi, visiMood }, { mount }]) => {
      if (id !== request) return;
      stop?.();
      let mood = scene.selectedMood;
      const { store, framing } = sharedVisi(params, false, mood);
      const renderer = mount(scene.canvas, store);
      const reduced = matchMedia("(prefers-reduced-motion: reduce)");
      stop = () => renderer.destroy();
      scene.guestVisi = (width, height, level, mouth, pose, projection) => {
        if (scene.selectedMood !== mood) {
          mood = scene.selectedMood;
          const feeling = visiMood(mood);
          store.feel(feeling === "rest" ? null : feeling);
        }
        store.voice(level);
        renderer.update({ mouth, pose, framing, still: reduced.matches });
        renderer.draw(width, height, projection[0], projection[12], projection[13]);
      };
    }).catch(() => { if (id === request) { shown = ""; scene.guestVisi = undefined; } });
  };
}
