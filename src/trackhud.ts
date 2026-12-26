// 1.25.13 ?trackdebug=1: a small tracker HUD for tuning Mirror and measuring speed on a real device.
// Detect time per frame, tracker rate, capture-to-result lag (when the browser gives a capture time), which frame path runs,
// the label and PAD point sent as broski:emotion, and the active blendshapes (MediaPipe score and the calibrated weight Avatar uses).
// Updates 10 times a second, only while the tab is visible. Nothing is drawn or measured without the query flag.
import type { BroskiScene } from "./engine";
import type { LiveDebug } from "./live";
import { padText } from "./pad";

const ROWS = 9;
export function initTrackHud(live: LiveDebug, scene: BroskiScene): void {
  if (!/[?&]trackdebug=1\b/.test(location.search)) return;
  const el = document.createElement("section");
  el.id = "trackhud"; el.setAttribute("aria-label", "Tracking debug");
  el.innerHTML = '<h3>Tracker debug</h3><p class="th-state" data-k="state"></p><dl>' +
    ["Detect", "Rate", "Lag", "Path", "Looks", "PAD", "Fit"].map((k) => '<dt>' + k + '</dt><dd data-k="' + k + '"></dd>').join("") + '</dl><ol class="th-bars"></ol>';
  document.body.appendChild(el);
  const q = (k: string): HTMLElement => el.querySelector('[data-k="' + k + '"]') as HTMLElement;
  const bars = el.querySelector(".th-bars") as HTMLOListElement;
  const items: { li: HTMLLIElement; name: HTMLSpanElement; fill: HTMLSpanElement; num: HTMLSpanElement }[] = [];
  for (let i = 0; i < ROWS; i++) {
    const li = document.createElement("li"); li.innerHTML = '<span class="th-n"></span><span class="th-bar"><span class="th-fill"></span></span><span class="th-v"></span>';
    bars.appendChild(li); items.push({ li, name: li.children[0] as HTMLSpanElement, fill: li.querySelector(".th-fill") as HTMLSpanElement, num: li.children[2] as HTMLSpanElement });
  }
  const tick = (): void => {
    if (document.hidden) return;
    const st = live.hub.stats, cam = live.mimicState(), m = live.metrics(), raw = live.faceRaw(), w = scene.rawFace(), e = live.emotion();
    const state = cam === "off" ? "Camera off. Turn on Mirror." : cam === "starting" ? "Starting the camera" : st.paused ? "Paused (tab hidden)" : m.calibrating ? "Calibrating " + Math.round(m.progress * 100) + "%, hold still" : raw ? "Tracking" : "Looking for your face";
    el.dataset.state = cam === "off" ? "off" : m.calibrating ? "cal" : raw ? "on" : "wait";
    q("state").textContent = m.frozen ? "Frozen" : state;
    q("Fit").textContent = m.fit ? m.fit.ms.toFixed(2) + " ms · " +
      Object.entries(m.fit.error).map(([k,v]) => k + " " + v.toFixed(1)).join(" · ") + " mm" : "off";
    q("Detect").textContent = st.frames ? st.lastMs.toFixed(1) + " ms (avg " + st.avgMs.toFixed(1) + ")" : "none yet";
    q("Rate").textContent = st.fps + " fps, " + st.frames + " frames";
    q("Lag").textContent = st.lagMs === null ? "no capture time" : Math.round(st.lagMs) + " ms capture to result";
    const vc = live.hub.viaCount;
    q("Path").textContent = (live.hub.via || st.mode) + (st.delegate ? ", " + st.delegate : "") + (vc.raf ? " (" + vc.rvfc + " video frame, " + vc.raf + " fallback)" : "");
    q("Looks").textContent = e && e.source === "camera" ? e.label + " (" + e.feeling + ")" : "none";
    q("PAD").textContent = e && e.source === "camera" ? padText(e.pad) : "none";
    const act = w ? Object.entries(w).filter(([, v]) => v > 0.05).sort((a, b) => b[1] - a[1]).slice(0, ROWS) : [];
    items.forEach((it, i) => {
      const a = act[i]; it.li.hidden = !a; if (!a) return;
      const mirrored = a[0].endsWith("Left") ? a[0].slice(0, -4) + "Right" : a[0].endsWith("Right") ? a[0].slice(0, -5) + "Left" : a[0];
      it.name.textContent = a[0]; it.fill.style.transform = "scaleX(" + a[1].toFixed(3) + ")";
      it.num.textContent = a[1].toFixed(2) + " (mp " + (raw?.[mirrored] ?? 0).toFixed(2) + ")";
    });
    bars.hidden = !act.length;
  };
  tick(); window.setInterval(tick, 100);
}
