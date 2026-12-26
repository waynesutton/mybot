import type { BroskiScene } from "./engine";
import type { PersonDebug } from "./person-ui";
import { initTilt } from "./tilt";
import { openRing, preloadRing } from "./ring";

const byId = (id: string) => document.getElementById(id)!;
const mobile = matchMedia("(max-width: 899px)");
// Below 440px tall, the dock and sheet header would leave less than two rows.
const landscape = matchMedia("(min-width: 710px) and (max-height: 500px), (min-width: 540px) and (max-height: 439px)");
const sideExpressions = matchMedia("(min-width: 540px) and (max-height: 500px)");
const sheet = () => mobile.matches && !landscape.matches;
const paths: Record<string, string> = {
  lookbtn: "M15 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM3 21v-2a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v2M17 4.5a4 4 0 0 1 0 7M20 15.5a4 4 0 0 1 2 3.5v2",
  movebtn: "M12 16V9m3-3a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM7 13H5l-3 5v2h20v-2l-3-5h-2",
  wheelbtn: "M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM8.5 10v.3m7-.3v.3M8 14q4 5 8 0",
  actbtn: "m12 2 2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5ZM19 2v4m-2-2h4",
  talkchoice: "M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0ZM5 11a7 7 0 0 0 14 0M12 18v4",
  callbtn: "M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.12.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.58 2.81.7A2 2 0 0 1 22 16.92Z",
  emotebtn: "M4 7V4h16v3m-8-3v16m-4 0h8",
  cambtn: "M3 8V4h5m8 0h5v4m0 8v4h-5m-8 0H3v-4m12-6a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM7 17q5-6 10 0",
  gear: "M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm9 0v16",
  morebtn: "M5 12h.2m6.7 0h.2m6.7 0h.2",
  dockhide: "m6 9 6 6 6-6",
  listening: "M6 12a7 7 0 1 1 12 2l-3 3c-1 2 0 4-4 4a3 3 0 0 1-3-3M10 12c-3-5 6-7 6-1m-6 1q4 1 2 3",
  thinking: "M21 12a9 9 0 1 1-9-9",
};
const icon = (id: string) => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${id === "morebtn" ? 3.3 : 1.8}" stroke-linejoin="round" stroke-linecap="round"><path d="${paths[id]}"/></svg>`;

const pops = { voicemenu: "voicebtn", looktray: "lookbtn", tray: "wheelbtn", acttray: "actbtn", moremenu: "morebtn", joywrap: "movebtn" };
type Pop = keyof typeof pops;
function pressed(el: HTMLElement, on: boolean) {
  el.setAttribute("aria-pressed", String(on));
  el.setAttribute("aria-expanded", String(on));
}

export function initStudio(scene: BroskiScene, editor: PersonDebug) {
  const { body } = document;
  const panel = byId("panel"), dock = byId("dock"), more = byId("moremenu"), handle = byId("handle");
  const head = panel.querySelector<HTMLElement>(".panel-head")!;
  const move = byId("move-editor");
  let left = false;
  let slide: { id: number; x: number; origin: number; moved: boolean } | undefined;
  const edge = byId("editor-width");
  let preferredWidth: number | undefined;
  let resizing: { id: number; x: number; width: number } | undefined;
  function editorWidth(request?: number) {
    const small = mobile.matches;
    const min = small ? 288 : 336;
    // Leave room for the dock, including its compact layout on short screens.
    const max = small ? Math.max(310, Math.min(440, innerWidth - 360)) : Math.min(640, innerWidth - 508);
    const width = Math.round(Math.max(min, Math.min(max, request ?? preferredWidth ?? (small ? 310 : 392))));
    if (request !== undefined) preferredWidth = width;
    body.style.setProperty("--editor-width", width + "px");
    body.classList.toggle("compact-dock", !small && innerWidth - width < 708);
    body.classList.toggle("tight-dock", !small && innerWidth - width < 564);
    edge.setAttribute("aria-valuemin", String(min));
    edge.setAttribute("aria-valuemax", String(max));
    edge.setAttribute("aria-valuenow", String(width));
    edge.setAttribute("aria-valuetext", width + " pixels");
  }
  function resetWidth() {
    preferredWidth = undefined;
    editorWidth();
  }
  edge.onpointerdown = e => {
    if (e.button !== 0 || !e.isPrimary || slide || resizing) return;
    resizing = { id:e.pointerId, x:e.clientX, width:panel.offsetWidth };
    if (e.isTrusted) edge.setPointerCapture(e.pointerId);
    body.classList.add("resizing-editor");
  };
  edge.onpointermove = e => {
    if (resizing?.id === e.pointerId) editorWidth(resizing.width + (left ? 1 : -1) * (e.clientX - resizing.x));
  };
  function stopResize() {
    resizing = undefined;
    body.classList.remove("resizing-editor");
  }
  edge.onpointerup = edge.onpointercancel = edge.onlostpointercapture = e => {
    if (resizing?.id === e.pointerId) stopResize();
  };
  edge.ondblclick = resetWidth;
  edge.onkeydown = e => {
    const direction = left ? 1 : -1;
    const step = e.shiftKey ? 32 : 8;
    const widths: Record<string, number> = {
      ArrowLeft: panel.offsetWidth - direction * step, ArrowRight: panel.offsetWidth + direction * step,
      Home: 0, End: innerWidth,
    };
    if (e.key !== "Enter" && widths[e.key] === undefined) return;
    e.preventDefault(); e.stopPropagation();
    if (e.key === "Enter") resetWidth();
    else editorWidth(widths[e.key]);
  };
  editorWidth();
  function placeEditor(onLeft: boolean) {
    // Keep the release position when switching from a right to a left anchor.
    const releaseX = slide?.moved ? panel.getBoundingClientRect().left : undefined;
    left = onLeft;
    body.classList.toggle("editor-left", left && !sheet());
    move.setAttribute("aria-label", left ? "Move editor right" : "Move editor left");
    if (releaseX !== undefined && !sheet()) {
      panel.style.transform = `translateX(${releaseX - panel.offsetLeft}px)`;
      void panel.offsetWidth;
    }
    panel.classList.remove("sliding");
    panel.style.removeProperty("transform");
    slide = undefined;
  }
  head.onpointerdown = e => {
    const button = (e.target as Element).closest("button");
    if (sheet() || slide || resizing || e.button !== 0 || !e.isPrimary || (button && button !== move)) return;
    slide = { id:e.pointerId, x:e.clientX, origin:panel.getBoundingClientRect().left, moved:false };
    if (e.isTrusted) head.setPointerCapture(e.pointerId);
  };
  head.onpointermove = e => {
    if (slide?.id !== e.pointerId) return;
    const dx = e.clientX - slide.x;
    if (!slide.moved && Math.abs(dx) < 5) return;
    slide.moved = true;
    panel.classList.add("sliding");
    const x = Math.max(0, Math.min(innerWidth - panel.offsetWidth, slide.origin + dx));
    panel.style.transform = `translateX(${x - panel.offsetLeft}px)`;
  };
  head.onpointerup = e => {
    if (slide?.id !== e.pointerId) return;
    const center = panel.getBoundingClientRect().left + panel.offsetWidth / 2;
    placeEditor(slide.moved ? center < innerWidth / 2 : !left);
  };
  head.onlostpointercapture = head.onpointercancel = e => {
    if (slide?.id === e.pointerId) placeEditor(left);
  };
  move.onclick = e => { if (!e.detail) placeEditor(!left); };
  move.onkeydown = e => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault(); e.stopPropagation(); placeEditor(e.key === "ArrowLeft");
  };
  const minimize = byId("dockhide"), restore = byId("dockshow");
  const styles = byId("styles"), look = byId("lookbtn");
  const scroll = panel.querySelector<HTMLElement>(".panel-scroll")!;
  const tabs = [...panel.querySelectorAll<HTMLButtonElement>("#tabs button")];
  const person = byId("person"), gear = byId("gear");
  const tilt = byId("tiltbtn");
  let pop: Pop | null = null, open = false, snap = 1;
  scroll.append(person);
  const styleList = byId("style-list"), styleToggle = byId("style-toggle");
  const editPeople = byId("personedit");
  function discloseStyles(show: boolean) {
    styleList.hidden = !show;
    styleToggle.setAttribute("aria-expanded", String(show));
  }
  styleToggle.onclick = () => discloseStyles(styleList.hidden);
  for (const b of document.querySelectorAll<HTMLButtonElement>("#dock button, #voicemenu button, #movebtn")) {
    if (!paths[b.id]) continue;
    b.innerHTML = icon(b.id) + '<span>' + b.textContent!.trim() + '</span>';
  }
  const shortcuts = ["demobtn","resetbtn","info"].map(id => {
    const target = byId(id), shortcut = document.createElement("button");
    shortcut.innerHTML = target.innerHTML;
    if (id === "demobtn") {
      const label = shortcut.querySelector(".tb-l")!;
      const sync = () => {
        const running = body.classList.contains("demo-on");
        shortcut.setAttribute("aria-pressed", String(running));
        label.textContent = running ? "Stop demo" : "Demo";
      };
      shortcut.setAttribute("aria-controls", "demobar");
      addEventListener("broski:demo", sync);
      sync();
    }
    shortcut.addEventListener("click", () => {
      hidePop();
      if (id === "info") byId("morebtn").focus({preventScroll:true});
      target.click();
    });
    return shortcut;
  });
  function layout() {
    if (pop !== "joywrap") hidePop();
    // Match tab order to the visible placement of the portrait editor button.
    (mobile.matches ? styleToggle : byId("portrait-library")).after(editPeople);
    byId("voicebtn").setAttribute("aria-label", mobile.matches ? "Choose Talk, Call or Mirror" : "Choose Talk or Call");
    // Move the live buttons so long presses, camera status and focus stay intact.
    if (mobile.matches) more.append(gear,tilt,byId("cambtn"),...shortcuts);
    else {
      byId("stage-tools").after(tilt);
      byId("morebtn").before(byId("cambtn"),gear);
    }
    settle(snap);
  }
  function manualControl() {
    if (body.classList.contains("demo-on")) byId("demo-stop").click();
  }
  function panelState(on: boolean) {
    if (on) { manualControl(); showDock(); hidePop(); }
    if (!on) {
      if (editor.isOpen()) editor.close();
      if (body.classList.contains("bgo-open")) byId("bgo-close").click();
    }
    open = on;
    body.classList.toggle("panel-open", on);
    panel.inert = !on;
    panel.setAttribute("aria-hidden", String(!on));
    pressed(gear, on);
    if (on) { settle(snap); scroll.scrollTop = 0; }
    syncMore();
  }
  function syncMore() {
    pressed(byId("morebtn"), pop === "moremenu" || open);
    byId("morebtn").setAttribute("aria-controls", open ? "panel" : "moremenu");
  }
  function hidePop() {
    if (!pop) return;
    if (pop === "acttray") scene.releaseAngry();
    byId(pop).hidden = true;
    if (pop === "looktray") styleList.append(styles);
    if (pop === "voicemenu" && byId("voicemenu").contains(byId("cambtn"))) tilt.after(byId("cambtn"));
    pressed(byId(pops[pop]),false);
    pop = null;
    delete body.dataset.pop;
    syncMore();
  }
  // The joystick is independent of the dock, so it stays usable in a clear view.
  function showDock() {
    if (!dock.hidden) return;
    dock.hidden = false;
    restore.hidden = true;
    minimize.focus({ preventScroll: true });
  }
  minimize.onclick = () => {
    if (pop !== "joywrap") hidePop();
    if (open) panelState(false);
    dock.hidden = true;
    restore.hidden = false;
    restore.focus({ preventScroll: true });
  };
  restore.onclick = showDock;
  function show(id: Pop) {
    // More is also how phone users reach the running Demo's toggle.
    if (id !== "moremenu" && id !== "voicemenu") manualControl();
    showDock();
    hidePop();
    if (open) panelState(false);
    pop = id;
    body.dataset.pop = id;
    const box = byId(id), trigger = byId(pops[id]);
    // Share the editor's style radios, including the current selection and shortcuts.
    if (id === "looktray") {
      cards.after(styles);
      // The cards would cover your friend, and the Duo preview would cover the cards.
      cards.disabled = body.classList.contains("call-on") || body.classList.contains("duo-preview");
    }
    if (id === "voicemenu") {
      // Only one menu can open at a time. Share the camera button so hold and Cancel still work.
      if (mobile.matches) box.append(byId("cambtn"));
      const mic = byId("livemic");
      byId("talkchoice").querySelector("span")!.textContent = mic.querySelector(".mic-lab")!.textContent;
      const rect = trigger.getBoundingClientRect();
      box.style.left = Math.max(118, Math.min(innerWidth - 118, rect.left + rect.width / 2)) + "px";
    }
    box.hidden = false;
    pressed(trigger,true);
    if (id === "voicemenu") byId("talkchoice").focus({preventScroll:true});
    if (id === "tray" || id === "acttray") box.scrollTop = 0;
    const anchor = id === "joywrap" ? (mobile.matches ? byId("morebtn") : gear) : trigger;
    const r = anchor.getBoundingClientRect(), p = box.getBoundingClientRect();
    box.style.transformOrigin = Math.min(p.width, Math.max(0, r.left + r.width/2 - p.left)) + "px bottom";
  }
  for (const id of ["voicemenu","moremenu","joywrap","looktray"] as const) {
    byId(pops[id]).addEventListener("click", () => {
      if (id === "moremenu" && open) panelState(false);
      else if (pop === id) hidePop();
      else show(id);
    });
  }
  const cards = byId("lookcards") as HTMLButtonElement;
  cards.onpointerdown = () => { if (!cards.disabled) preloadRing(); };
  cards.onclick = () => {
    hidePop();
    if (open) panelState(false);
    openRing(picked => { if (!picked) look.focus({ preventScroll: true }); }, true);
  };
  look.addEventListener("click", e => {
    if (pop === "looktray" && !e.detail) styles.querySelector<HTMLElement>('[tabindex="0"]')?.focus({preventScroll:true});
  });
  // Edit opens by itself once per browser, after the first avatar someone chooses. The default on stage is not a choice.
  // Read this before a choice saves a style. Older visits stored a list of styles under the same key.
  const pickKey = "avatar-pick-editors";
  let guidePick = true;
  try {
    const saved = localStorage.getItem(pickKey);
    guidePick = saved === null ? !localStorage.getItem("broski-style") : !saved;
    if (saved === null && guidePick) localStorage.setItem(pickKey, "");
  } catch { /* Keep the first pick in memory when storage is blocked. */ }
  styles.addEventListener("click", e => {
    // Arrow keys preview via a programmatic click. Only a direct choice dismisses the tray.
    if (!e.isTrusted || !(e.target as Element).closest("button")) return;
    if (pop !== "looktray") {
      discloseStyles(false);
      styleToggle.focus({preventScroll:true});
      return;
    }
    pickLook(e);
  });
  // Pick and the homepage ring share the one automatic opening. Edit in Pick always opens.
  function pickLook(e: { detail: number }, always = false) {
    if (!guidePick && !always) {
      hidePop();
      look.focus({preventScroll:true});
      return;
    }
    guidePick = false;
    try { localStorage.setItem(pickKey, "done"); } catch { /* Tab only. */ }
    openLook(e);
  }
  byId("lookedit").onclick = openLook;
  function openLook(e: { detail: number }) {
    snap = 1;
    select(tabs[0]);
    panelState(true);
    if (scene.styleId === "person") editor.open();
    if (!e.detail) (editor.isOpen() ? person.querySelector<HTMLElement>(".pc-done")! : tabs[0]).focus({preventScroll:true});
  }
  byId("actclose").onclick = () => hidePop();
  tilt.addEventListener("click", () => hidePop());
  byId("trayclose").onclick = () => hidePop();
  gear.addEventListener("click", e => {
    if (!open) snap = 1;
    panelState(!open);
    if (open && e.isTrusted && !e.detail) tabs.find(b=>b.tabIndex===0)?.focus({preventScroll:true});
  });
  byId("panelclose").onclick = () => {
    panelState(false);
    (mobile.matches ? byId("morebtn") : gear).focus({preventScroll:true});
  };
  function select(tab: HTMLButtonElement) {
    if (editor.isOpen()) editor.close();
    if (body.classList.contains("bgo-open")) byId("bgo-close").click();
    for (const b of tabs) {
      const active = tab === b;
      b.setAttribute("aria-selected", String(active));
      b.tabIndex = active ? 0 : -1;
      byId(b.getAttribute("aria-controls")!).hidden = !active;
    }
    scroll.scrollTop = 0;
    if (open && sheet() && snap === 0) settle(1);
  }
  tabs.forEach((b,i) => {
    b.onclick = () => select(b);
    b.onkeydown = e => {
      const to = ({ ArrowRight: (i+1)%tabs.length, ArrowLeft: (i+tabs.length-1)%tabs.length, Home: 0, End: tabs.length-1 } as Record<string, number>)[e.key];
      if (to === undefined) return;
      e.stopPropagation(); e.preventDefault(); select(tabs[to]); tabs[to].focus();
    };
  });
  select(tabs[0]);
  // Preserve the tab and its scroll position when returning from the editor.
  let previousScroll = 0;
  person.addEventListener("editoropen", () => {
    if (!open) panelState(true);
    previousScroll = scroll.scrollTop;
    scroll.scrollTop = 0;
    person.querySelector<HTMLElement>(".pc-done")!.focus({preventScroll:true});
    if (sheet() && snap === 0) settle(1);
  });

  person.addEventListener("editorclose", () => {
    scroll.scrollTop = previousScroll;
    if (person.contains(document.activeElement) || document.activeElement === body) editPeople.focus({preventScroll:true});
  });

  // The full-height sheet slides by transform. Scroll only the exposed content.
  const levels = () => {
    const full = panel.offsetHeight;
    const middle = Math.min(540, Math.round(byId("stage").clientHeight * .64), full);
    return [Math.min(218, middle), middle, full];
  };
  function settle(n: number) {
    snap = Math.max(0,Math.min(2,n));
    const heights = levels(), height = heights[snap];
    panel.dataset.snap = String(snap);
    panel.style.setProperty("--offset", (heights[2]-height)+"px");
    handle.setAttribute("aria-label", ["Expand editor","Expand editor fully","Collapse editor"][snap]);
    scroll.inert = sheet() && snap === 0;
  }
  byId("peek").onclick = () => settle(1);
  let drag: {id:number; start:number; height:number; last:number; time:number; v:number} | undefined;
  handle.onpointerdown = e => {
    if (drag || e.button !== 0) return;
    drag = {id:e.pointerId,start:e.clientY,height:innerHeight-panel.getBoundingClientRect().top,last:e.clientY,time:e.timeStamp,v:0};
    if (e.isTrusted) handle.setPointerCapture(e.pointerId);
    panel.classList.add("dragging");
    panel.style.setProperty("--offset", (panel.offsetHeight-drag.height)+"px");
  };
  handle.onpointermove = e => {
    if (!drag || drag.id !== e.pointerId) return;
    const dt = e.timeStamp-drag.time;
    if (dt>0) drag.v = (drag.last-e.clientY)/dt;
    drag.last = e.clientY; drag.time = e.timeStamp;
    panel.style.setProperty("--offset", Math.max(0,panel.offsetHeight-drag.height+e.clientY-drag.start)+"px");
  };
  function release(e: PointerEvent) {
    if (!drag || drag.id !== e.pointerId) return;
    const d = drag; drag = undefined;
    panel.classList.remove("dragging");
    if (e.type !== "pointerup") return settle(snap);
    const distance = d.start-e.clientY;
    if (Math.abs(distance)<5) return settle((snap+1)%3);
    const projected = d.height+distance+(e.timeStamp-d.time<90 ? Math.max(-120,Math.min(120,d.v*125)) : 0);
    // Momentum can advance a snap, but only a drag below the peek closes it.
    if (projected < 115 && d.height + distance < 170) { panelState(false); return; }
    const h = levels();
    const target = h.reduce((best,v,i) => Math.abs(projected-v)<Math.abs(projected-h[best]) ? i : best,0);
    settle(target === snap && Math.abs(d.v)>0.11 && e.timeStamp-d.time<90 ? snap+Math.sign(d.v) : target);
  }
  handle.onpointerup = handle.onpointercancel = handle.onlostpointercapture = release;
  handle.onclick = e => { if (!e.detail) settle((snap+1)%3); };
  handle.onkeydown = e => {
    if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      e.preventDefault(); e.stopPropagation(); settle(snap+(e.key === "ArrowUp" ? 1 : -1));
    }
  };
  addEventListener("resize", () => {
    if (pop === "voicemenu") hidePop();
    stopResize();
    editorWidth();
    placeEditor(left);
    if (drag) {
      panel.classList.remove("dragging");
      drag = undefined;
    }
    if (mobile.matches !== (gear.parentElement === more)) layout();
    else settle(snap);
  });
  layout();
  const closeTools = () => {
    hidePop();
    if (open) panelState(false);
  };
  for (const id of ["callbtn","emotebtn","cambtn","recordbtn","cleanbtn","pipbtn","demobtn","resetbtn","earbtn","livemic"]) {
    byId(id).addEventListener("click",closeTools,true);
  }
  // Use the same activation path as keyboard Talk, including its stop behavior.
  byId("talkchoice").onclick = () => {
    byId("livemic").focus({preventScroll:true});
    byId("livemic").click();
  };
  byId("voicemenu").onkeydown = e => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      hidePop();
      byId("voicebtn").focus({preventScroll:true});
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const items = [...byId("voicemenu").querySelectorAll<HTMLButtonElement>("button:not(:disabled)")];
      const current = items.findIndex(item => item === document.activeElement);
      const step = e.key === "ArrowDown" ? 1 : -1;
      items[(current + step + items.length) % items.length]?.focus();
    }
  };
  document.addEventListener("pointerdown", e => {
    if (pop === "voicemenu" && !(e.target as Element).closest("#voicebtn,#voicemenu")) hidePop();
  }, true);
  document.addEventListener("focusin", e => {
    if (pop === "voicemenu" && !(e.target as Element).closest("#voicebtn,#voicemenu")) hidePop();
  });
  byId("livemic").addEventListener("pointerdown",closeTools,true);
  byId("view").addEventListener("pointerdown", () => hidePop());
  addEventListener("keydown",e=>{
    // Live consumes Space in capture before a focused Talk button can click.
    if (!e.repeat && e.defaultPrevented && (e.code === "Space" || e.key === " ")) return closeTools();
    if (e.key !== "Escape" || body.matches(".clean,.emote-on,.duo-preview") || document.querySelector("dialog[open]") || byId("livemic").getAttribute("aria-pressed")==="true") return;
    if (dock.hidden && !body.matches(".say-on,.kb-open")) showDock();
    else if (body.classList.contains("bgo-open")) byId("bgo-close").click();
    else if (pop) {
      const id = pops[pop]; hidePop();
      byId(id==="movebtn" ? (mobile.matches ? "morebtn" : "gear") : id).focus({preventScroll:true});
    } else if (editor.isOpen()) editor.close();
    else if (open) byId("panelclose").click();
    else if (body.classList.contains("say-on")) byId("sayclose").click();
    else if (body.classList.contains("chat-on")) byId("endchat").click();
    else if (byId("pick-dismiss").offsetWidth) byId("pick-dismiss").click();
    else return;
    e.preventDefault(); e.stopImmediatePropagation();
  },true);
  initStatus(scene);
  initTilt(scene);
  initPageZoom(scene);
  frameStage(scene);
  return { show, hidePop, pickLook };
}

// Page zoom and the 3D camera are independent. Double-tapping the avatar fits
// the page again when native pinch zoom has pushed the dock away.
function initPageZoom(scene: BroskiScene) {
  const viewport = window.visualViewport;
  const body = document.body;
  let fittedScale = 1;
  function sync() {
    const scale = viewport?.scale ?? 1;
    const zoomed = mobile.matches && scale > 1.02;
    if (!zoomed || Math.abs(fittedScale - scale) > .01) fittedScale = 1;
    body.classList.toggle("page-zoom", zoomed);
    body.classList.toggle("fit-page", fittedScale > 1);
    if (!zoomed || !viewport) return;
    // Only compensate after an explicit reset. A new pinch returns control
    // to the browser without editing the viewport meta tag or blocking zoom.
    body.style.setProperty("--zoom-left", viewport.offsetLeft + "px");
    body.style.setProperty("--zoom-top", viewport.offsetTop + "px");
    body.style.setProperty("--zoom-fit", String(1 / scale));
  }
  scene.canvas.addEventListener("broski-viewreset", () => {
    fittedScale = viewport?.scale ?? 1;
    window.scrollTo(0, 0);
    sync();
  });
  viewport?.addEventListener("resize", sync);
  viewport?.addEventListener("scroll", sync);
  sync();
}

function initStatus(scene: BroskiScene) {
  const status = byId("status"), live = byId("livebar"), camera = byId("cambtn");
  function update() {
    const chat = document.body.classList.contains("chat-on");
    const copy = camera.getAttribute("aria-pressed") === "true";
    const state = chat ? live.dataset.vstate || "listening" : copy ? "copy" : scene.assist ?? "idle";
    const label = ({"mic-off":"Mic off","hearing-you":"Hearing you","tap-to-resume":"Tap to resume","no-microphone":"No microphone","mic-blocked":"Mic blocked","connection-lost":"Connection lost","voice-limit":"Voice limit",copy:camera.classList.contains("busy") ? "Starting camera" : "Mirror on","your-turn":"Your turn",error:"Error"} as Record<string,string>)[state] ?? state[0].toUpperCase()+state.slice(1);
    if (status.dataset.state === state && byId("statusword").textContent === label) return;
    status.dataset.state = state;
    byId("statusword").textContent = label;
    byId("statusnote").textContent = state === "copy" ? "Avatar mirrors your face" : "";
    byId("statusicon").innerHTML = state === "copy" ? icon("cambtn") : paths[state] ? icon(state) : "";
    if (state === "listening" && byId("livemic").dataset.ptt !== "live") status.append(byId("livemic").querySelector(".wave")!.cloneNode(true));
    else status.querySelector(".wave")?.remove();
  }
  const observe = new MutationObserver(update);
  for (const el of [document.body,live,camera,byId("staterow"),byId("morestates")]) {
    observe.observe(el,{attributes:true,attributeFilter:["class","data-vstate","aria-pressed"],subtree:el.id.endsWith("row") || el.id==="morestates"});
  }
  update();
}

// Keep the renderer's original zoom, framing and pointer math for Type and recording.
function frameStage(scene: BroskiScene) {
  const body = document.body;
  const stage = byId("stage"), moodTray = byId("tray"), topbar = byId("topbar");
  const actions = byId("acttray"), dock = byId("dock"), panel = byId("panel");
  const viewport = window.visualViewport, live = byId("livebar");
  let ownsFrame = false;
  // A keyboard pan moves the visible part of the canvas without resizing it.
  function frameTyping() {
    if (!viewport || !body.matches(".say-on.kb-open") || !live.offsetHeight) return false;
    const canvas = stage.getBoundingClientRect(), controls = live.getBoundingClientRect();
    const beside = sideExpressions.matches && body.classList.contains("talk-compact");
    if (beside) scene.setSideInset(canvas.right - controls.left, true);
    const top = Math.max(viewport.offsetTop + topbar.offsetTop, topbar.getBoundingClientRect().bottom + 16);
    const bottom = (beside ? viewport.offsetTop + viewport.height : controls.top) - 8;
    scene.setHeadRegion(Math.max(viewport.offsetTop, Math.min(top, bottom - 60)) - canvas.top, bottom - canvas.top);
    ownsFrame = true;
    return true;
  }
  function frame() {
    const sideTray = body.dataset.pop === "tray" && (!mobile.matches || sideExpressions.matches);
    const baymax = scene.styleId === "baymax";
    const sideAct = body.dataset.pop === "acttray" && (!mobile.matches || sideExpressions.matches);
    const inset = body.matches(".panel-open:not(.clean)") && !sheet() ? panel.offsetWidth + (mobile.matches ? 24 : 32) :
      sideAct || sideTray ? (mobile.matches ? stage.clientWidth - (sideAct ? actions : moodTray).offsetLeft : Math.max(0, 1240 - innerWidth)) : 0;
    const onLeft = body.matches(".panel-open.editor-left:not(.clean)");
    scene.setSideInset(onLeft ? -inset : inset, matchMedia("(prefers-reduced-motion: reduce)").matches);
    if (body.matches(".typing,.emote-on")) { ownsFrame = false; return; }
    if (frameTyping()) return;
    const sheetOpen = sheet() && body.classList.contains("panel-open");
    const tray = ["looktray","tray","acttray","demobar","livebar"].map(byId).find(el=>!(sideTray && el === moodTray || sideAct && el === actions) && !el.hidden && el.offsetHeight);
    // Measure the open space in canvas coordinates, independent of page scroll
    // and the scale animation used when a tray first opens.
    const bottom = sheetOpen ? stage.clientHeight - panel.offsetHeight + parseFloat(panel.style.getPropertyValue("--offset")) :
      body.matches(".panel-open") && mobile.matches && dock.offsetHeight > 80 ? dock.offsetTop :
      tray?.offsetParent === byId("hud") ? tray.offsetTop : tray?.getBoundingClientRect().top ??
        (baymax ? (dock.hidden ? stage.clientHeight - 40 : dock.offsetTop) : 0);
    if (bottom && !body.matches(".clean") && bottom>100) {
      const top = mobile.matches ? Math.max(48, topbar.offsetTop + topbar.offsetHeight + 10) : 60;
      scene.setHeadRegion(top, Math.max(180,bottom-8)); ownsFrame = true;
    } else if (ownsFrame) { scene.setHeadRegion(null); ownsFrame = false; }
  }
  addEventListener("resize",frame);
  viewport?.addEventListener("resize",frameTyping);
  viewport?.addEventListener("scroll",frameTyping);
  matchMedia("(prefers-reduced-motion: reduce)").addEventListener("change",frame);
  const resize = new ResizeObserver(frame);
  for (const id of ["stage","topbar","dock","looktray","tray","acttray","demobar","livebar","panel"]) resize.observe(byId(id));
  new MutationObserver(frame).observe(actions.querySelector(".baymax-actions")!,{attributes:true,attributeFilter:["hidden"]});
  // Track the handle between stops too. The transform is the only inline layout style.
  new MutationObserver(frame).observe(panel,{attributes:true,attributeFilter:["style","data-snap"]});
  new MutationObserver(frame).observe(body,{attributes:true,attributeFilter:["class","data-pop"]});
  frame();
}
