// 1.22.1 tooltips for the top bar buttons (1.22.2: the buttons carry a word now, so the tooltip is only the description).
// Hover: shown after a short delay, with no delay when moving between neighbouring buttons. Keyboard focus shows it at once,
// Escape hides it. Touch: a long press shows it without firing the button, and the tap still works as usual.

const TIPS: Record<string, string> = {
  callbtn: "Start a live browser call with your avatar. Works in Call mode or Duo mode.",
  emotebtn: "Type a line and Avatar acts it out. Turns off Copy face and Chat.",
  recordbtn: "Create a voiced video of your character with optional captions.",
  resetbtn: "Reset your character and the view.",
  gear: "Appearance, actions, states and settings",
  cambtn: "Use your camera to mirror head movements and expressions. Turns off Type.",
  earbtn: "Talk to Avatar and hear the reply. Turns off Type.",
  demobtn: "Take a short tour of Avatar’s styles, expressions and backgrounds. Pause or stop any time. Turns off Chat, Type and Copy face.",
  info: "Guide, credits and sources",
};
const OPEN_DELAY = 450, SKIP_WINDOW = 400, LONG_PRESS = 450, TOUCH_HIDE = 1800;

export function initTooltips(): void {
  const tip = document.createElement("div");
  tip.id = "tooltip"; tip.setAttribute("role", "tooltip"); tip.hidden = true;
  tip.innerHTML = '<strong></strong><span></span>';
  document.body.appendChild(tip);
  const strong = tip.querySelector("strong")!, sub = tip.querySelector("span")!;
  const targets = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>("#dock button:not(#livemic), #panel .utility button")].filter((b) => (b.id in TIPS) || (!b.textContent!.trim() && !!b.getAttribute("aria-label")));

  for (const b of targets()) {
    b.removeAttribute("title");           // the custom tooltip replaces the native one
    b.dataset.tip = "1";
  }
  // titles can be rewritten later by other code; keep them off so no native tooltip doubles ours
  new MutationObserver((ms) => { for (const m of ms) { const e = m.target as HTMLElement; if (e.dataset?.tip && e.hasAttribute("title")) e.removeAttribute("title"); } })
    .observe(document.body, { attributes: true, attributeFilter: ["title"], subtree: true });

  let current: HTMLElement | null = null;
  let openTimer = 0, hideTimer = 0, lastHidden = -1e9;
  let pressTimer = 0, pressBtn: HTMLElement | null = null, pressX = 0, pressY = 0, suppressClick: HTMLElement | null = null;
  const fine = matchMedia("(hover: hover) and (pointer: fine)");

  function label(b: HTMLElement): string {
    return TIPS[b.id] ?? b.getAttribute("aria-label") ?? "";
  }
  function place(b: HTMLElement): void {
    const r = b.getBoundingClientRect(); const w = tip.offsetWidth, h = tip.offsetHeight;
    const vw = document.documentElement.clientWidth;
    let x = r.left + r.width / 2 - w / 2;
    x = Math.max(8, Math.min(vw - w - 8, x));
    let y = r.bottom + 8, side = "top";
    if (y + h > window.innerHeight - 8) { y = r.top - h - 8; side = "bottom"; }
    tip.style.transform = "translate(" + Math.round(x) + "px," + Math.round(y) + "px)";
    tip.style.transformOrigin = Math.round(r.left + r.width / 2 - x) + "px " + (side === "top" ? "0%" : "100%");
    tip.dataset.side = side;
  }
  function show(b: HTMLElement): void {
    clearTimeout(openTimer); clearTimeout(hideTimer);
    const named = b.id === "gear";   // 1.22.4: the gear is icon-only, so its tooltip names it
    strong.textContent = named ? "Settings" : ""; strong.hidden = !named;
    sub.textContent = label(b);
    if (current && current !== b) current.removeAttribute("aria-describedby");
    current = b; b.setAttribute("aria-describedby", "tooltip");
    tip.hidden = false; place(b);
    tip.classList.remove("on"); void tip.offsetWidth; tip.classList.add("on");
  }
  function hide(): void {
    clearTimeout(openTimer); clearTimeout(hideTimer);
    if (!current) return;
    current.removeAttribute("aria-describedby"); current = null;
    tip.classList.remove("on"); tip.hidden = true; lastHidden = performance.now();
  }
  const btnOf = (t: EventTarget | null): HTMLElement | null => { const e = (t as HTMLElement | null)?.closest?.("button") as HTMLElement | null; return e && e.dataset.tip ? e : null; };

  document.addEventListener("pointerover", (e) => {
    if (e.pointerType !== "mouse" || !fine.matches) return;
    const b = btnOf(e.target); if (!b || b === current) return;
    clearTimeout(openTimer);
    const warm = !!current || performance.now() - lastHidden < SKIP_WINDOW;
    if (warm) show(b); else openTimer = window.setTimeout(() => show(b), OPEN_DELAY);
  });
  document.addEventListener("pointerout", (e) => {
    if (e.pointerType !== "mouse") return;
    const b = btnOf(e.target); if (!b) return;
    const to = btnOf(e.relatedTarget); if (to === b) return;
    clearTimeout(openTimer);
    if (current === b && document.activeElement !== b) hide();
  });
  document.addEventListener("focusin", (e) => {
    const b = btnOf(e.target); if (!b) return;
    if (b.matches(":focus-visible")) show(b);
  });
  document.addEventListener("focusout", (e) => { const b = btnOf(e.target); if (b && current === b) hide(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && current) { hide(); e.stopPropagation(); } }, true); // first Escape only closes the tooltip
  document.addEventListener("click", (e) => {
    const b = btnOf(e.target);
    if (suppressClick && b === suppressClick) { suppressClick = null; e.preventDefault(); e.stopImmediatePropagation(); return; }
    if (current) hide();
  }, true);
  window.addEventListener("scroll", () => hide(), { passive: true, capture: true });
  window.addEventListener("resize", () => hide());

  // touch long press
  document.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse") return;
    const b = btnOf(e.target); if (!b) return;
    pressBtn = b; pressX = e.clientX; pressY = e.clientY; suppressClick = null;
    clearTimeout(pressTimer);
    pressTimer = window.setTimeout(() => {
      if (!pressBtn) return;
      show(pressBtn); suppressClick = pressBtn;
      hideTimer = window.setTimeout(hide, TOUCH_HIDE);
    }, LONG_PRESS);
  }, { passive: true });
  document.addEventListener("pointermove", (e) => {
    if (pressBtn && Math.hypot(e.clientX - pressX, e.clientY - pressY) > 10) { clearTimeout(pressTimer); pressBtn = null; }
  }, { passive: true });
  const endPress = (): void => { clearTimeout(pressTimer); pressBtn = null; };
  document.addEventListener("pointerup", endPress, { passive: true });
  document.addEventListener("pointercancel", endPress, { passive: true });
  document.addEventListener("contextmenu", (e) => { if (btnOf(e.target) && (pressBtn || suppressClick)) e.preventDefault(); });
}
