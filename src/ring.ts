import type { StyleId } from "./engine";
import { STARTING_PORTRAIT, type PersonParams } from "./person-params";

interface Card {
  /** File name in public/ring. scripts/ring-cards.mjs renders them. */
  id: string;
  style: StyleId;
  name: string;
  color: string;
  /** The front view only. Sila is a room, so there is no head to turn. */
  still?: boolean;
  /** Keep the art inside the card instead of rising above it. */
  inside?: boolean;
  portrait?: string;
  changes?: Partial<PersonParams>;
}

function portraitCard(portrait: string, color: string, changes?: Partial<PersonParams>): Card {
  return { id: portrait.toLowerCase(), style: "person", name: portrait, color, portrait, changes };
}

// Space portraits around the whole ring, including the gap from last to first.
export const CARDS: Card[] = [
  portraitCard(STARTING_PORTRAIT, "#e4e2df"),
  { id: "broski", style: "broski", name: "Gloss", color: "#2b1745" },
  { id: "aumi", style: "aumi", name: "Aumi", color: "#d3d3d3" },
  { id: "visi", style: "visi", name: "Visi", color: "#05060f" },
  portraitCard("Imani", "#f7d790"),
  { id: "lumi", style: "lumi", name: "Lumi", color: "#d3d3d3", inside: true },
  { id: "orrivu", style: "orrivu", name: "Orrivu", color: "#d3d3d3" },
  portraitCard("Andre", "#eebb4d", { shirt: 2 }),
  { id: "feelings", style: "feelings", name: "Feelings", color: "#e4f2a4" },
  { id: "sila", style: "sila", name: "Sila", color: "#060a13", still: true, inside: true },
  portraitCard("Robin", "#f6dacf"),
  { id: "visor", style: "visor", name: "Visor", color: "#d3d3d3" },
  { id: "baymax", style: "baymax", name: "Baymax", color: "#ad1024" },
  { id: "2x", style: "2x", name: "2x", color: "#d3d3d3" },
];
// Column, row and half size of each head angle in <id>-turn.webp. Written by scripts/ring-cards.mjs.
const SHEET: Record<number, [number, number, boolean?]> = {
  4: [0, 0], 5: [1, 0], 7: [2, 0], 8: [3, 0], 1: [0, 1], 11: [1, 1],
  0: [4, 2, true], 2: [5, 2, true], 3: [6, 2, true], 9: [4, 3, true], 10: [5, 3, true], 12: [6, 3, true],
};
const N = CARDS.length, ANGLE = 32, FRONT = 6, WIDE = 648, TALL = 864, VERSION = "?v=2";

interface Hooks {
  /** Rest the live scene while the ring covers it. */
  cover(on: boolean): void;
  /** Put this bot on stage and remember it. */
  choose(card: Card): void;
  /** Open Edit after the first pick in this browser, or whenever edit is true. */
  picked(keyboard: boolean, edit: boolean): void;
  /** True if this card shows exactly what is on stage. */
  worn(card: Card): boolean;
  /** Resolves once the new bot can be drawn. */
  ready(style: StyleId): Promise<void>;
  /** Load the shared People renderer early, since the ring opens on People. */
  warm(): void;
  /** Mark the front card in the Pick tray. */
  mark(): void;
}

const byId = (id: string) => document.getElementById(id)!;
const still = matchMedia("(prefers-reduced-motion: reduce)");
const wrap = (n: number) => ((n % N) + N) % N;
/** Shortest signed distance from the ring position to a card. */
const gap = (i: number, at: number) => wrap(i - at + N / 2) - N / 2;

let hooks: Hooks | undefined;
let waiting: (() => void) | undefined;
let active = false;
let current = 0;
let view: ReturnType<typeof build> | undefined;

export function initRing(h: Hooks): void {
  hooks = h;
  waiting?.();
  waiting = undefined;
}

/** The style at the front of the ring, or null while the ring is closed. */
export const ringStyle = (): StyleId | null => active ? CARDS[current].style : null;

/** Fetch the cards while the film plays, so the ring opens ready to turn. */
export function preloadRing(): void {
  (view ??= build()).load();
}

/** `browse` reopens the cards on the bot you have on, without the opening turn. */
export function openRing(closed: (picked: boolean) => void, browse = false): void {
  const start = () => (view ??= build()).open(closed, browse);
  // Without a film this runs before the dock and editor exist.
  if (hooks) start();
  else waiting = start;
}

function build() {
  const root = document.createElement("section");
  root.id = "ring";
  root.hidden = true;
  root.setAttribute("aria-label", "Pick your bot");
  root.innerHTML =
    '<span class="brand-stamp" aria-hidden="true">mybot.wtf</span>' +
    '<div id="ring-track" tabindex="0" role="group" aria-roledescription="carousel" aria-label="Bots. Use the arrow keys to browse and Enter to choose"><div id="ring-world"></div></div>' +
    '<span id="ring-count" aria-hidden="true"></span>' +
    '<div id="ring-controls">' +
      '<button id="ring-prev" aria-label="Previous bot" type="button"></button>' +
      '<button id="ring-name" type="button"></button>' +
      '<button id="ring-next" aria-label="Next bot" type="button"></button>' +
    '</div><span id="ring-said" class="sr-only" role="status"></span>' +
    '<button id="ring-close" type="button" aria-label="Close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg></button>';
  byId("hud").before(root);
  const track = byId("ring-track"), world = byId("ring-world"), name = byId("ring-name"), said = byId("ring-said");
  const controls = byId("ring-controls"), count = byId("ring-count");
  const dock = byId("dock"), tray = byId("looktray");

  const cards = CARDS.map((card, i) => {
    const el = document.createElement("div");
    el.className = "ring-card" + (card.inside ? " inside" : "") + (card.still ? " still" : "");
    el.style.setProperty("--card", card.color);
    el.dataset.card = String(i);
    const clip = document.createElement("div"), art = document.createElement("canvas");
    clip.className = "ring-clip";
    art.width = WIDE;
    art.height = TALL;
    clip.append(art);
    el.append(clip);
    world.append(el);
    return { el, art, ink: art.getContext("2d")!, frames: [] as ImageBitmap[], frame: -1 };
  });

  // ---- Images: every front first, then the turning heads from the nearest card out.
  // Each angle is decoded once and kept ready. Leaving it to <img> decodes a sheet again whenever its card returns.
  // Leaving frees them all and starts a new load number, so a late picture from the last visit is dropped.
  let fronts: Promise<unknown> | undefined, visit = 0;
  const fetchImage = async (file: string, priority: "auto" | "low") => {
    const response = await fetch("/ring/" + file + ".webp" + VERSION, { priority } as RequestInit);
    if (!response.ok) throw new Error("Could not load " + file);
    return createImageBitmap(await response.blob());
  };
  const paint = (c: (typeof cards)[number], frame: number) => {
    const picture = c.frames[frame] ?? c.frames[FRONT], drawn = c.frames[frame] ? frame : FRONT;
    if (!picture || drawn === c.frame) return;
    c.frame = drawn;
    c.ink.clearRect(0, 0, WIDE, TALL);
    c.ink.drawImage(picture, 0, 0, WIDE, TALL);
  };
  async function loadFront(i: number, id: number) {
    let picture: ImageBitmap;
    try { picture = await fetchImage(CARDS[i].id, "auto"); } catch { return; }   // The card keeps its color and name.
    if (id !== visit) return picture.close();
    cards[i].frames[FRONT] = picture;
    paint(cards[i], FRONT);
  }
  async function loadTurns(i: number, id: number) {
    let sheet: ImageBitmap;
    try { sheet = await fetchImage(CARDS[i].id + "-turn", "low"); } catch { return; }
    // A phone never rests on a turned head, so smaller frames save memory there.
    const small = matchMedia("(pointer: coarse)").matches;
    for (const [frame, [x, y, half]] of Object.entries(SHEET)) {
      const w = half ? WIDE / 2 : WIDE, h = half ? TALL / 2 : TALL, k = small && !half ? 2 : 1;
      if (id !== visit) break;
      const picture = await createImageBitmap(sheet, x * w, y * h, w, h, { resizeWidth: w / k, resizeHeight: h / k, resizeQuality: "medium" });
      if (id === visit) cards[i].frames[Number(frame)] = picture;
      else picture.close();
    }
    sheet.close();
    if (id === visit && active && !raf) draw();
  }
  function load(): Promise<unknown> {
    if (fronts) return fronts;
    const id = visit;
    for (const c of cards) if (!c.art.width) { c.art.width = WIDE; c.art.height = TALL; }
    fronts = Promise.all(CARDS.map((_, i) => loadFront(i, id)));
    const lite = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    if (!still.matches && !lite) void fronts.then(async () => {
      const order = CARDS.map((_, i) => i).filter(i => !CARDS[i].still).sort((a, b) => Math.abs(gap(a, pos)) - Math.abs(gap(b, pos)));
      const next = async (): Promise<void> => {
        const i = order.shift();
        if (i === undefined || id !== visit) return;
        await loadTurns(i, id);
        return next();
      };
      await Promise.all([next(), next(), next()]);
    });
    return fronts;
  }
  /** Give back the pictures when the ring leaves. Opening it again fetches them from the browser's cache. */
  function release() {
    visit++;
    fronts = undefined;
    for (const c of cards) {
      for (const frame of c.frames) frame?.close();
      c.frames.length = 0;
      c.frame = -1;
      c.art.width = c.art.height = 0;
    }
  }

  // ---- Drawing
  let pos = 0, vel = 0, goal = 0, raf = 0, spread = 1, width = 300, radius = 600, gaze = 0, marked = -1;
  let settled = 0, wheelTimer = 0, wheelFrom: number | null = null, wheelLock = 0;
  let drag: { id: number; x: number; from: number; log: [number, number][]; moved: boolean; hit: number | null } | null = null;
  let closed: ((picked: boolean) => void) | undefined;

  function layout() {
    const vw = innerWidth, vh = innerHeight, phone = vw <= 640, short = vh < 520;
    let low = vh;
    // Offsets ignore the scale animation of a tray that is still opening.
    for (const el of [dock, tray, byId("dockshow")]) if (!el.hidden && el.offsetHeight) low = Math.min(low, el.offsetTop);
    // Reserve the actual control height above the dock, even while Pick is open.
    const tight = short || low < 300;
    root.classList.toggle("compact", tight);
    const top = tight ? 18 : phone ? 62 : 72;
    const space = tight ? 4 : phone ? 24 : 32;
    const below = space + controls.offsetHeight + (tight ? 2 : 22);
    const room = Math.max(48, low - top - below), rise = 1.2;
    // Heads rise a fifth above the card.
    const height = Math.min(room / rise, 480, (phone ? vw * .7 : Math.max(vw * .3, Math.min(vw * .7, 300))) / .75);
    width = height * .75;
    radius = width * (phone ? 1.87 : 2);
    root.style.setProperty("--ring-w", width + "px");
    root.style.setProperty("--ring-low", vh - low + "px");
    // Centre the head, card and name as one group.
    const middle = top + (room - height * rise) / 2 + height * (rise - .5);
    world.style.top = middle + "px";
    track.style.perspectiveOrigin = "50% " + middle + "px";
    controls.style.top = middle + height / 2 + space + "px";
    draw();
  }

  function draw() {
    cards.forEach((c, i) => {
      const d = gap(i, pos), angle = d * ANGLE * spread, shown = Math.abs(angle) < 92 && (spread > .02 || i === wrap(Math.round(pos)));
      c.el.style.visibility = shown ? "visible" : "hidden";
      if (!shown) return;
      c.el.style.transform = `translateZ(${-radius}px) rotateY(${angle}deg) translateZ(${radius}px)`;
      c.el.style.zIndex = String(200 - Math.round(Math.abs(angle)));
      // As its card swings away, each head turns back to face you. The front head follows the mouse.
      paint(c, Math.max(0, Math.min(12, Math.round(FRONT - angle / 6.2 + (Math.abs(d) < .5 ? gaze * 3.2 : 0)))));
    });
    const at = wrap(Math.round(pos));
    if (at !== marked) {
      marked = current = at;
      name.textContent = CARDS[at].name;
      count.textContent = String(at + 1).padStart(2, "0") + " / " + N;
      name.setAttribute("aria-label", "Choose " + CARDS[at].name);
      if (active) {
        const inTray = tray.contains(document.activeElement);
        hooks!.mark();
        if (inTray) tray.querySelector<HTMLElement>('[data-style][tabindex="0"]')?.focus({ preventScroll: true });
      }
    }
  }

  /** Runs once the ring rests: announce the bot and get People ready. */
  function rest() {
    clearTimeout(settled);
    settled = window.setTimeout(() => {
      if (!active) return;
      said.textContent = CARDS[current].name;
      if (CARDS[current].style === "person") hooks!.warm();
    }, 350);
  }

  // ---- Movement. Critically damped, so a second flick carries on from the current speed.
  function stop() {
    cancelAnimationFrame(raf);
    clearTimeout(wheelTimer);
    clearTimeout(settled);
    raf = 0;
    if (spread !== 1) { spread = 1; draw(); }
  }
  function finish() {
    pos = goal = wrap(goal);
    vel = 0;
    raf = 0;
    draw();
    rest();
  }
  function go(to: number, speed = vel) {
    stop();
    goal = Math.round(to);
    if (still.matches) return finish();
    vel = speed;
    let last = performance.now();
    const pull = Math.abs(goal - pos) > 2.5 ? 6.2 : 11;
    const tick = (now: number) => {
      let dt = Math.min(.05, Math.max(0, now - last) / 1000);
      last = now;
      while (dt > 0) {
        const h = Math.min(dt, .008);
        vel += (-2 * pull * vel - pull * pull * (pos - goal)) * h;
        pos += vel * h;
        dt -= h;
      }
      if (Math.abs(pos - goal) < .002 && Math.abs(vel) < .02) return finish();
      draw();
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  }
  const step = (n: number) => go((raf ? goal : Math.round(pos)) + n);
  const perCard = () => width * .8;

  /** Deal out the cards, then go once around past everyone else. Browsing again only deals. Any input takes over. */
  function parade(browse: boolean) {
    stop();
    vel = 0;
    if (still.matches) return finish();
    const start = performance.now(), hold = browse ? 60 : 260, deal = 520, turn = 2600;
    spread = 0;
    draw();
    const tick = (now: number) => {
      const t = now - start, x = Math.max(0, Math.min(1, (t - hold - deal - 160) / turn));
      spread = 1 - Math.pow(1 - Math.max(0, Math.min(1, (t - hold) / deal)), 3);
      if (browse) {
        if (spread === 1) return finish();
      } else {
        // A slow frame in the fastest part of the turn must still show each name.
        const target = N * (x < .5 ? 4 * x * x * x : 1 - Math.pow(2 - 2 * x, 3) / 2);
        pos = Math.min(pos + 1, target);
        if (pos >= N) { goal = 0; return finish(); }
      }
      draw();
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  }

  track.onpointerdown = e => {
    if (!active || !e.isPrimary || e.button || e.ctrlKey) return;
    root.classList.remove("keys");
    stop();
    vel = 0;
    const hit = (e.target as Element).closest<HTMLElement>(".ring-card");
    drag = { id: e.pointerId, x: e.clientX, from: pos, log: [[e.timeStamp, e.clientX]], moved: false, hit: hit ? Number(hit.dataset.card) : null };
    if (e.isTrusted) track.setPointerCapture(e.pointerId);
  };
  track.onpointermove = e => {
    if (!drag) {
      if (e.pointerType === "mouse") { gaze = (e.clientX / innerWidth - .5) * 2; if (active && !raf) draw(); }
      return;
    }
    if (e.pointerId !== drag.id || !drag.moved && Math.abs(e.clientX - drag.x) < 6) return;
    drag.moved = true;
    drag.log.push([e.timeStamp, e.clientX]);
    while (drag.log.length > 2 && e.timeStamp - drag.log[0][0] > 90) drag.log.shift();
    pos = drag.from - (e.clientX - drag.x) / perCard();
    draw();
  };
  track.onpointerup = e => {
    const d = drag;
    if (!d || d.id !== e.pointerId) return;
    drag = null;
    if (!d.moved) {
      if (d.hit === null) return go(pos, 0);
      const away = gap(d.hit, pos);
      if (Math.abs(away) >= .5) return go(pos + away, 0);
      goal = Math.round(pos);
      finish();
      return pick(true, false);
    }
    // Throw the ring by the speed of the last 90 ms. A short, quick flick always moves one card.
    const [t0, x0] = d.log[0], rested = e.timeStamp - d.log[d.log.length - 1][0] > 80;
    const speed = rested ? 0 : (x0 - e.clientX) / Math.max(16, e.timeStamp - t0) * 1000 / perCard();
    let to = pos + Math.max(-N * 1.5, Math.min(N * 1.5, speed * .34));
    if (Math.abs(speed) > 1.1 && Math.round(to) === Math.round(d.from)) to = d.from + Math.sign(speed);
    go(to, speed);
  };
  track.onpointercancel = () => { if (drag) { drag = null; go(pos, 0); } };

  // Trackpad momentum arrives as more wheel events. Follow it, then settle when it fades.
  root.addEventListener("wheel", e => {
    if (e.ctrlKey) return;
    e.preventDefault();
    if (!active || drag) return;
    const by = (Math.abs(e.deltaX) >= Math.abs(e.deltaY) ? e.deltaX : e.deltaY) * (e.deltaMode === 1 ? 18 : 1);
    if (still.matches) {
      if (Math.abs(by) > 4 && e.timeStamp - wheelLock > 260) { wheelLock = e.timeStamp; step(Math.sign(by)); }
      return;
    }
    stop();
    vel = 0;
    wheelFrom ??= Math.round(pos);
    pos += by / perCard() * .72;
    draw();
    wheelTimer = window.setTimeout(() => {
      // One notch of a mouse wheel is less than half a card. Honour its direction.
      const from = wheelFrom!, moved = pos - from;
      wheelFrom = null;
      go(Math.round(pos) === from && Math.abs(moved) > .12 ? from + Math.sign(moved) : pos, 0);
    }, 110);
  }, { passive: false });

  // ---- Leaving
  function pick(chosen: boolean, keyboard: boolean, edit = false) {
    if (!active) return;
    if (raf) { pos = goal; draw(); }
    const card = CARDS[current];
    leave(true);
    hooks!.choose(card);
    if (chosen) hooks!.picked(keyboard, edit);
    // Hold the card until the live bot is on stage behind it.
    void hooks!.ready(card.style).then(fade);
  }
  function leave(picked: boolean) {
    stop();
    pos = goal = wrap(Math.round(pos));
    vel = 0;
    drag = null;
    wheelFrom = null;
    draw();
    active = false;
    root.inert = true;
    document.body.classList.remove("ring-on");
    hooks!.cover(false);
    hooks!.mark();
    closed?.(picked);
  }
  function fade() {
    if (active) return;
    root.classList.add("leaving");
    setTimeout(() => { if (!active) { root.hidden = true; sizes.disconnect(); release(); } }, still.matches ? 0 : 260);
  }

  byId("ring-prev").onclick = () => step(-1);
  byId("ring-next").onclick = () => step(1);
  name.onclick = e => pick(true, !e.detail);
  byId("ring-close").onclick = () => { leave(false); fade(); };

  // Pick turns the ring instead of switching the hidden stage. The other dock tools act on the front bot.
  const dockTool = (target: EventTarget | null) => {
    const button = (target as Element | null)?.closest?.("#dock button");
    return button && !["lookbtn", "dockhide"].includes(button.id) ? button : null;
  };
  document.addEventListener("pointerdown", e => { if (active && !e.button && dockTool(e.target)) pick(false, false); }, true);
  document.addEventListener("click", e => {
    if (!active) return;
    const target = e.target as Element, style = target.closest<HTMLElement>("#looktray [data-style]")?.dataset.style;
    if (style) {
      e.preventDefault();
      e.stopImmediatePropagation();
      // All portraits share the People button. Stay on the one in front.
      if (style !== CARDS[current].style || raf) {
        const nearest = CARDS.map((c, i) => c.style === style ? gap(i, pos) : N).reduce((a, b) => Math.abs(b) < Math.abs(a) ? b : a);
        go(pos + nearest);
      }
    } else if (target.closest("#lookedit")) {
      e.preventDefault();
      e.stopImmediatePropagation();
      pick(true, !e.detail, true);
    } else if (dockTool(target)) pick(false, false);
  }, true);

  const keys = (e: KeyboardEvent) => {
    if (!active || e.metaKey || e.ctrlKey || e.altKey) return;
    root.classList.add("keys");
    if (e.key === "Tab") return;
    const button = (e.target as Element).closest?.("button");
    const trayOpen = document.body.dataset.pop === "looktray";
    if (e.key === "Escape") {
      if (trayOpen) return;   // The dock closes its own tray first.
      if (!e.repeat) { leave(false); fade(); }
    } else if (button && (e.key === "Enter" || e.key === " ")) return;
    else if (e.key === "ArrowLeft" || e.key === "ArrowRight") step(e.key === "ArrowLeft" ? -1 : 1);
    else if (e.key === "Home" || e.key === "End") go(pos + gap(e.key === "Home" ? 0 : N - 1, pos));
    else if (e.key === "Enter" || e.key === " ") { if (!e.repeat) pick(true, true); }
    else { e.stopImmediatePropagation(); return; }   // Move and mood shortcuts would act on a hidden bot.
    e.preventDefault();
    e.stopImmediatePropagation();
  };
  onKey = keys;

  const sizes = new ResizeObserver(() => { if (active) layout(); });
  addEventListener("resize", () => { if (active) layout(); });

  function open(done: (picked: boolean) => void, browse: boolean) {
    if (active) return;
    closed = done;
    active = true;
    marked = -1;
    root.hidden = root.inert = false;
    root.classList.remove("leaving", "keys");
    document.body.classList.add("ring-on");
    hooks!.cover(true);
    vel = gaze = 0;
    pos = goal = browse ? Math.max(0, CARDS.findIndex(hooks!.worn)) : 0;
    spread = still.matches ? 1 : 0;
    layout();
    for (const el of [dock, tray]) sizes.observe(el);
    track.focus({ preventScroll: true });
    // Start on time even if a slow connection still owes us a few cards.
    const wait = new Promise(r => setTimeout(r, 1200));
    void Promise.race([load(), wait]).then(() => { if (active && !raf && !drag && spread === 0) parade(browse); });
  }
  return { load, open };
}

// Registered before the app's own shortcuts, which would otherwise see the keys first.
let onKey: ((e: KeyboardEvent) => void) | undefined;
addEventListener("keydown", e => onKey?.(e), true);
