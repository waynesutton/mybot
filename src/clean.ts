// 1.23.0 Clean view (Wayne): a tab on the rail hides every control so the avatar fills the screen like a screensaver. One small glass pill stays and brings
// everything back. The pill shows what is running (Chat phase, Demo), can be dragged out of the way or minimised to a dot, and Esc restores.
// Modes keep running underneath: only CSS hides the UI (body.clean), nothing is stopped. The state lives in sessionStorage, so it is remembered for the session only.
import { toast } from "./modes";

const K_ON = "broski-clean", K_MIN = "broski-clean-min", K_POS = "broski-clean-pos";
export interface CleanDebug { on: () => boolean; set: (v: boolean) => void; minimized: () => boolean }

export function initClean(): CleanDebug {
  const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
  const btn = $<HTMLButtonElement>("cleanbtn"), pill = $("cleanpill"), show = $<HTMLButtonElement>("cleanshow"), min = $<HTMLButtonElement>("cleanmin"), st = $("cleanst");
  const ss = {
    get: (k: string): string | null => { try { return sessionStorage.getItem(k); } catch { return null; } },
    set: (k: string, v: string): void => { try { sessionStorage.setItem(k, v); } catch { /* storage blocked */ } },
  };
  let on = false, mini = ss.get(K_MIN) === "1", poll = 0;
  let pos: { fx: number; fy: number } | null = null;
  try { const p = JSON.parse(ss.get(K_POS) ?? "null"); if (p && typeof p.fx === "number" && typeof p.fy === "number") pos = p; } catch { /* ignore */ }

  // safe-area insets in px, measured once through a probe element
  const probe = document.createElement("div");
  probe.style.cssText = "position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)";
  document.body.appendChild(probe);
  const insets = (): { t: number; r: number; b: number; l: number } => { const c = getComputedStyle(probe); return { t: parseFloat(c.paddingTop) || 0, r: parseFloat(c.paddingRight) || 0, b: parseFloat(c.paddingBottom) || 0, l: parseFloat(c.paddingLeft) || 0 }; };

  function status(): { text: string; kind: string } {
    const b = document.body;
    if (b.classList.contains("demo-on")) {
      const paused = document.getElementById("demobar")?.dataset.state === "paused";
      return { text: paused ? "Demo paused" : "Demo " + (document.getElementById("demo-left")?.textContent ?? "").replace(/ left$/, ""), kind: "demo" };
    }
    if ($("earbtn").getAttribute("aria-pressed") === "true") {
      const ph = document.getElementById("livebar")?.dataset.phase ?? "";
      return { text: ph === "listening" ? "Listening" : ph === "thinking" ? "Thinking" : ph === "speaking" ? "Speaking" : "Chat", kind: ph || "chat" };
    }
    if ($("cambtn").getAttribute("aria-pressed") === "true") return { text: "Copy face", kind: "copy" };
    return { text: "", kind: "" };
  }
  function paintStatus(): void {
    const s = status();
    st.textContent = s.text; pill.dataset.status = s.kind;
    show.setAttribute("aria-label", s.text ? s.text + ". Show controls" : "Show controls");
  }
  function place(): void {
    if (!pos) { pill.classList.remove("free"); pill.style.left = pill.style.top = ""; return; }
    pill.classList.add("free");
    const r = pill.getBoundingClientRect(), i = insets(), m = 8;
    const w = r.width || 160, h = r.height || 48;
    const cx = Math.min(Math.max(pos.fx * innerWidth, i.l + m + w / 2), innerWidth - i.r - m - w / 2);
    const cy = Math.min(Math.max(pos.fy * innerHeight, i.t + m + h / 2), innerHeight - i.b - m - h / 2);
    pill.style.left = cx + "px"; pill.style.top = cy + "px";
  }
  function paintMin(): void {
    pill.classList.toggle("min", mini);
    min.setAttribute("aria-expanded", String(!mini));
    show.title = mini ? "Show controls" : "";
    place();
  }
  function set(v: boolean, fromKey = false): void {
    if (v === on) return;
    if (v && document.body.classList.contains("emote-on")) { toast("Type is open. Close it first, then use Clean view."); return; }
    on = v; ss.set(K_ON, v ? "1" : "0");
    document.body.classList.toggle("clean", v);
    pill.hidden = !v; btn.setAttribute("aria-pressed", String(v));
    clearInterval(poll);
    if (v) {
      window.scrollTo(0, 0);
      paintMin(); paintStatus(); poll = window.setInterval(paintStatus, 400);
      pill.classList.remove("in"); void pill.offsetWidth; pill.classList.add("in");
      requestAnimationFrame(() => { place(); show.focus({ preventScroll: true }); });
    } else if (!fromKey) requestAnimationFrame(() => btn.focus({ preventScroll: true }));
    else requestAnimationFrame(() => btn.focus({ preventScroll: true }));
  }

  btn.addEventListener("click", () => set(true));
  show.addEventListener("click", () => { if (!dragged) set(false); });
  min.addEventListener("click", () => { if (dragged) return; mini = true; ss.set(K_MIN, "1"); paintMin(); show.focus({ preventScroll: true }); });
  // Esc comes back first (registered before the demo and tooltips, so one Esc only restores the controls)
  window.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || !on) return;
    e.preventDefault(); e.stopImmediatePropagation(); set(false, true);
  }, true);

  // drag the pill out of the way (a tap still activates the button)
  let dragged = false, sx = 0, sy = 0, ox = 0, oy = 0, pid = -1;
  pill.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    pid = e.pointerId; dragged = false; sx = e.clientX; sy = e.clientY;
    const r = pill.getBoundingClientRect(); ox = r.left + r.width / 2; oy = r.top + r.height / 2;
  });
  pill.addEventListener("pointermove", (e) => {
    if (e.pointerId !== pid) return;
    const dx = e.clientX - sx, dy = e.clientY - sy;
    if (!dragged && Math.hypot(dx, dy) < 8) return;
    if (!dragged) { dragged = true; pill.classList.add("drag"); try { pill.setPointerCapture(pid); } catch { /* ignore */ } }
    pos = { fx: (ox + dx) / innerWidth, fy: (oy + dy) / innerHeight }; place();
  });
  const endDrag = (e: PointerEvent): void => {
    if (e.pointerId !== pid) return;
    pid = -1; pill.classList.remove("drag");
    if (dragged) { ss.set(K_POS, JSON.stringify(pos)); window.setTimeout(() => { dragged = false; }, 60); }
  };
  pill.addEventListener("pointerup", endDrag); pill.addEventListener("pointercancel", endDrag);
  window.addEventListener("resize", () => { if (on) place(); });
  window.addEventListener("orientationchange", () => { if (on) window.setTimeout(place, 250); });

  if (ss.get(K_ON) === "1") requestAnimationFrame(() => set(true));
  return { on: () => on, set: (v) => set(v), minimized: () => mini };
}
