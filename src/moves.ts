// Plays a move from shared/moves.ts on a scene, and remembers whether the avatar may choose its own.
import { findMove, HOLD, type BreathMove, type MoveId } from "../shared/moves";
import type { BreathLevel } from "./breath";
import type { BroskiScene, GestureId } from "./engine";

const BREATHS: Record<BreathMove, BreathLevel> = { breathLight: "light", breathMid: "mid", breathHeavy: "heavy" };

/** Loops and breaths stop by themselves here, because nobody pressed a button they could press again. */
export function playMove(scene: BroskiScene, id: MoveId): void {
  if (id in BREATHS) { scene.setBreath(BREATHS[id as BreathMove], HOLD); return; }
  const loop = id !== "sleep" && findMove(id)?.kind === "loop";
  scene.perform(id as GestureId, false, loop ? HOLD : undefined);
}
/** Play a move the avatar chose. With Still on, only the face reacts. */
export function chooseMove(scene: BroskiScene, id: MoveId): void {
  if (!scene.still || findMove(id)?.face) playMove(scene, id);
}

const KEY = "avatar.auto";
let on = true;
try { on = localStorage.getItem(KEY) !== "off"; } catch { /* Private window. */ }
export const autoOn = (): boolean => on;
export function setAuto(value: boolean): void {
  on = value;
  try { localStorage.setItem(KEY, value ? "on" : "off"); } catch { /* Lasts until the page reloads. */ }
  dispatchEvent(new Event("avatar:auto"));
}
/** Every switch with data-auto shows and changes the same setting. */
export function initAuto(): void {
  const switches = document.querySelectorAll<HTMLButtonElement>("[data-auto]");
  const sync = (): void => { for (const b of switches) b.setAttribute("aria-pressed", String(on)); };
  for (const b of switches) b.onclick = () => setAuto(!on);
  addEventListener("avatar:auto", sync);
  addEventListener("storage", e => { if (e.key === KEY) { on = e.newValue !== "off"; dispatchEvent(new Event("avatar:auto")); } });
  sync();
}
