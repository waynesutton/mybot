// Automated checks for human breathing biomechanics and the U1 Breathing row in Act.
// Run against a built preview (default http://127.0.0.1:4173/) using BrowserBear's agent profile.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

const base = new URL(process.argv[2] ?? "http://127.0.0.1:4173/");
const shotDir = process.argv[3] || "/tmp/breath-verify/shots";
mkdirSync(shotDir, { recursive: true });
const bear = (...args) => execFileSync("browserbear", [...args, "--profile", "agent"],
  { encoding: "utf8", timeout: 90000, maxBuffer: 50 * 1024 * 1024 }).trim();

async function verifyInBrowser(width, height, tag) {
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const frame = document.createElement("iframe");
  frame.width = width;
  frame.height = height;
  frame.style.border = "0";
  const saved = new Map(["broski-style", "broski-person"].map(k => [k, localStorage.getItem(k)]));
  frame.src = "/?style=person";
  document.body.replaceChildren(frame);
  const expect = (v, msg) => { if (!v) throw Error(`${tag}: ${msg}`); };
  // A slow frame can leave a tray sliding or a button fading after a fixed wait. Measure once that ends.
  const settled = el => Promise.race([Promise.allSettled(el.getAnimations().map(a => a.finished)), wait(3000)]);

  try {
    for (let i = 0; i < 200 && !frame.contentWindow.__personReal?.ready; i++) await wait(60);
    const w = frame.contentWindow, d = frame.contentDocument, b = w.broski;
    expect(b?.realActive(), "People failed to initialize");
    const el = s => d.querySelector(s);
    const all = s => [...d.querySelectorAll(s)];

    // Select Robin for visual checks and freeze clock for deterministic stepping.
    el('[data-portrait="Robin"]')?.click();
    await wait(240);
    b.debugStill = b.debugFreeze = b.blinkHold = true;
    b.setFeeling("calm");

    // 1. Open dock Act tray and verify U1 layout and placement.
    el("#actbtn").click();
    await wait(260);
    const tray = el("#acttray");
    await settled(tray);
    const quick = el("#quickacts");
    const breathSec = el("#acttray .breath-section");
    const party = el("#acttray .party-actions");
    expect(!tray.hidden && breathSec && party, "Breathing section missing in #acttray");
    const qR = quick.getBoundingClientRect();
    const bR = breathSec.getBoundingClientRect();
    const pR = party.getBoundingClientRect();
    expect(bR.top >= qR.bottom - 2 && pR.top >= bR.bottom - 2, "Breathing row not between Plays once and Stays on");

    const trayR = tray.getBoundingClientRect();
    const head = b.headBox();
    expect(trayR.left >= 0 && trayR.right <= width + 1 && trayR.bottom <= height + 1, "Act tray overflows viewport");
    if (width >= 900) {
      expect(head.x + head.rx < trayR.left + 20, "Desktop Act tray overlaps head");
    }

    const dockBtns = all("#acttray [data-breath]");
    const panelBtns = all("#pane-act [data-breath]");
    expect(dockBtns.map(x => x.dataset.breath).join() === "light,mid,heavy", "Dock breathing order");
    expect(panelBtns.map(x => x.dataset.breath).join() === "light,mid,heavy", "Panel breathing order");
    for (const btn of dockBtns) {
      const r = btn.getBoundingClientRect();
      expect(r.width > 55 && r.height >= 36 && btn.scrollWidth <= btn.clientWidth + 1, `${btn.dataset.breath} dock button clipped`);
    }

    // 2. Verify all three paces: Light (closed lip nasal), Mid (parted), Heavy (workout open + blow-out).
    const sampleCycle = async (level, period) => {
      const dockBtn = el(`#acttray [data-breath="${level}"]`);
      dockBtn.click();
      expect(b.breath === level, `${level} did not activate`);
      expect(dockBtn.getAttribute("aria-pressed") === "true", `${level} dock pressed`);
      await wait(240);
      await settled(dockBtn);
      const cs = w.getComputedStyle(dockBtn);
      const bg = cs.backgroundColor.match(/\d+/g)?.map(Number) ?? [255];
      const fg = cs.color.match(/\d+/g)?.map(Number) ?? [0];
      expect(bg[0] < 45 && fg[0] > 230, `${level} dock active contrast wrong: ${cs.backgroundColor} / ${cs.color}`);
      expect(el(`#pane-act [data-breath="${level}"]`).getAttribute("aria-pressed") === "true", `${level} panel pressed`);
      const stop = el("#acttray .stop-action");
      const label = level[0].toUpperCase() + level.slice(1) + " breath";
      expect(!stop.hidden && stop.textContent === `Stop ${label}`, `Stop button mismatch: ${stop.textContent}`);

      let maxChest = 0, maxShoulder = 0, maxNostril = 0, maxJaw = 0, maxFunnel = 0, maxBrow = 0, minPitch = 9, maxPitch = -9;
      let peakNostrilAt = -1, peakChestAt = -1;
      const steps = Math.ceil((period * 1.15) / 0.05);
      for (let i = 0; i < steps; i++) {
        b.debugAdvance(0.05);
        const s = b.breathState();
        if (s.chest > maxChest) { maxChest = s.chest; peakChestAt = i * 0.05; }
        if (s.shoulder > maxShoulder) maxShoulder = s.shoulder;
        if (s.nostril > maxNostril) { maxNostril = s.nostril; peakNostrilAt = i * 0.05; }
        if (s.jaw > maxJaw) maxJaw = s.jaw;
        if (s.funnel > maxFunnel) maxFunnel = s.funnel;
        if (s.browIn > maxBrow) maxBrow = s.browIn;
        if (b.pose.pitch < minPitch) minPitch = b.pose.pitch;
        if (b.pose.pitch > maxPitch) maxPitch = b.pose.pitch;
      }
      b.pump();
      expect(!b.gl.getError(), `${level} WebGL error`);
      return { maxChest, maxShoulder, maxNostril, maxJaw, maxFunnel, maxBrow, pitchSpan: maxPitch - minPitch, peakNostrilAt, peakChestAt };
    };

    const light = await sampleCycle("light", 4.8);
    const mid = await sampleCycle("mid", 2.5);
    const heavy = await sampleCycle("heavy", 1.4);

    expect(light.maxChest > 0.35 && light.maxNostril > 0.28 && light.maxJaw < 0.005, `Light metrics wrong: ${JSON.stringify(light)}`);
    expect(mid.maxChest > light.maxChest && mid.maxJaw > 0.10 && mid.maxFunnel > 0.15, `Mid metrics wrong: ${JSON.stringify(mid)}`);
    expect(heavy.maxChest > mid.maxChest && heavy.maxShoulder > mid.maxShoulder && heavy.maxJaw > mid.maxJaw && heavy.maxBrow > 0.14 && heavy.pitchSpan > 0.03, `Heavy metrics wrong: ${JSON.stringify(heavy)}`);
    expect(light.peakNostrilAt < light.peakChestAt, `Nostril flare should precede chest peak: ${light.peakNostrilAt} vs ${light.peakChestAt}`);

    // 3. Layering: Moods and one-shot gestures preserve Breathing; Sleep clears Breathing; Breathing wakes Sleep.
    el("#acttray [data-breath='mid']").click();
    expect(b.breath === "mid", "Mid should be active before layering");
    el("#quickacts [data-gesture='nod']").click();
    expect(b.breath === "mid" && b.activeGestures(false).includes("nod"), "Nod should layer over Mid breath");
    el("#wheelbtn").click();
    await wait(160);
    el("#wheelstrip [data-feeling='warm']").click();
    expect(b.breath === "mid" && b.selectedMood === "warm", "Mood switch should preserve Breathing");

    el("#actbtn").click();
    await wait(200);
    el("#acttray [data-gesture='sleep']").click();
    expect(b.isAsleep() && b.breath === null, "Sleep should stop Breathing");
    el("#acttray [data-breath='heavy']").click();
    expect(!b.isAsleep() && b.breath === "heavy", "Heavy breath should wake from Sleep");

    // 4. Drag from Act dock button onto Light breath activates Light.
    el("#actclose").click();
    await wait(150);
    const actbtn = el("#actbtn");
    actbtn.setPointerCapture = () => {};
    actbtn.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, isPrimary: true, button: 0, pointerId: 91 }));
    await wait(220);
    await settled(el("#acttray"));
    const lr = el("#acttray [data-breath='light']").getBoundingClientRect();
    actbtn.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, isPrimary: true, pointerId: 91, clientX: lr.x + lr.width / 2, clientY: lr.y + lr.height / 2 }));
    expect(el("#acttray [data-breath='light']").classList.contains("hot"), "Drag from Act should highlight Light breath");
    actbtn.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, isPrimary: true, pointerId: 91, clientX: lr.x + lr.width / 2, clientY: lr.y + lr.height / 2 }));
    delete actbtn.setPointerCapture;
    expect(b.breath === "light", "Drag release should select Light breath");

    // 5. Speech yields mouth while keeping chest moving.
    el("#acttray [data-breath='heavy']").click();
    b.debugAdvance(0.4);
    b.setVoiceSource(() => 0.05);
    b.debugAdvance(0.15);
    b.pump();
    expect(b.breathState().chest > 0.3 && (b.fw.mouthFunnel ?? 0) < 0.01, "Speech should suppress breath funnel while chest moves");
    b.setVoiceSource(null);

    // 6. Stop button and repeat-tap clear breathing cleanly.
    el("#acttray .stop-action").click();
    expect(b.breath === null, "Stop button did not clear breathing");
    for (let i = 0; i < 16; i++) b.debugAdvance(0.05);
    expect(b.breathState().chest < 0.02, "Breath chest did not decay to rest");

    // 7. Cross-style sanity (Baymax, Feelings, Broski, Alloy): zero GL errors and chest pulse moves.
    el("#acttray [data-breath='heavy']").click();
    for (const style of ["alloy", "baymax", "feelings", "broski"]) {
      el(`[data-style="${style}"]`).click();
      if (style === "alloy") for (let i = 0; i < 100 && !b.realActive(); i++) await wait(40);
      let lo = 9, hi = -9;
      for (let i = 0; i < 32; i++) {
        b.debugAdvance(0.05);
        lo = Math.min(lo, b.pose.breath);
        hi = Math.max(hi, b.pose.breath);
      }
      b.pump();
      expect(!b.gl.getError(), `${style} GL error while breathing`);
      expect(hi - lo > 3.0, `${style} body breath pulse too small: ${hi - lo}`);
    }
    el('[data-style="person"]').click();
    for (let i = 0; i < 100 && !b.realActive(); i++) await wait(40);

    // 8. Edit inspector Act tab shows Breathing above Actions and stays synced.
    el("#actclose").click();
    if (width < 700) el("#morebtn").click();
    el("#gear").click();
    await wait(350);
    if (el("#panel").dataset.snap === "0") el("#peek").click();
    el("#tab-act").click();
    await wait(250);
    const pBreath = el("#pane-act .breath-section");
    const pActs = el("#panelacts");
    expect(pBreath && pBreath.getBoundingClientRect().bottom <= pActs.getBoundingClientRect().top + 4, "Panel Breathing should sit above Actions");
    el("#pane-act [data-breath='mid']").click();
    expect(b.breath === "mid" && el("#acttray [data-breath='mid']").getAttribute("aria-pressed") === "true", "Panel Mid did not sync to dock");
    el("#pane-act [data-breath='mid']").click();
    expect(b.breath === null, "Panel repeat tap did not clear");

    return { tag, width, height, light: { chest: +light.maxChest.toFixed(2), jaw: +light.maxJaw.toFixed(3) }, mid: { chest: +mid.maxChest.toFixed(2), jaw: +mid.maxJaw.toFixed(2) }, heavy: { chest: +heavy.maxChest.toFixed(2), shoulder: +heavy.maxShoulder.toFixed(2), jaw: +heavy.maxJaw.toFixed(2), funnel: +heavy.maxFunnel.toFixed(2) } };
  } finally {
    frame.remove();
    for (const [k, v] of saved) if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v);
  }
}

const tab = bear("open", base.href, "--id");
try {
  for (const [w, h, tag] of [[1280, 800, "desktop"], [390, 844, "iphone"], [375, 667, "iphone-se"]]) {
    const out = JSON.parse(bear("eval", tab, `(${verifyInBrowser})(${w}, ${h}, ${JSON.stringify(tag)})`));
    console.log("PASS", out.tag, JSON.stringify(out));
  }
} finally {
  try { bear("close", tab); } catch {}
}

// Capture real visual screenshots of the dock Act tray (desktop + iPhone) and Edit > Act inspector.
async function captureShots() {
  const shotTab = bear("open", new URL("/visi-license.txt", base).href, "--id");
  const dpr = Number(bear("eval", shotTab, "window.devicePixelRatio || 1")) || 1;
  async function grab(name, w, h, setup) {
    bear("eval", shotTab, `(async () => {
      document.body.style.margin = "0";
      document.body.style.background = "#ffffff";
      const frame = document.createElement("iframe");
      frame.width = ${w}; frame.height = ${h}; frame.style.border = "0"; frame.style.display = "block";
      frame.src = "/?style=person";
      document.body.replaceChildren(frame);
      for (let i = 0; i < 200 && !frame.contentWindow.__personReal?.ready; i++) await new Promise(r => setTimeout(r, 50));
      const fw = frame.contentWindow, fd = frame.contentDocument, b = fw.broski;
      fd.querySelector('[data-portrait="Robin"]')?.click();
      await new Promise(r => setTimeout(r, 260));
      b.debugStill = b.debugFreeze = b.blinkHold = true;
      b.setFeeling("calm");
      await (${setup})(fw, fd, b);
      await new Promise(r => setTimeout(r, 260));
      b.pump();
      return "ok";
    })()`);
    const raw = path.join(shotDir, name + ".raw.png");
    const out = path.join(shotDir, name + ".png");
    bear("shot", shotTab, raw);
    execFileSync("magick", [raw, "-crop", `${Math.round(w * dpr)}x${Math.round(h * dpr)}+0+0`, "+repage", out]);
  }
  try {
    await grab("desktop-act-heavy", 1100, 740, async (_fw, fd, b) => {
      fd.querySelector("#actbtn").click();
      await new Promise(r => setTimeout(r, 220));
      fd.querySelector('#acttray [data-breath="heavy"]').click();
      b.debugAdvance(0.45);
    });
    await grab("desktop-panel-mid", 1100, 740, async (_fw, fd, b) => {
      fd.querySelector("#gear").click();
      await new Promise(r => setTimeout(r, 320));
      fd.querySelector("#tab-act").click();
      await new Promise(r => setTimeout(r, 200));
      fd.querySelector('#pane-act [data-breath="mid"]').click();
      b.debugAdvance(0.75);
    });
    await grab("iphone-act-mid", 390, 760, async (_fw, fd, b) => {
      fd.querySelector("#actbtn").click();
      await new Promise(r => setTimeout(r, 240));
      fd.querySelector('#acttray [data-breath="mid"]').click();
      b.debugAdvance(0.75);
    });
    await grab("iphone-se-act-heavy", 320, 568, async (_fw, fd, b) => {
      fd.querySelector("#actbtn").click();
      await new Promise(r => setTimeout(r, 240));
      fd.querySelector('#acttray [data-breath="heavy"]').click();
      b.debugAdvance(0.45);
    });
  } finally {
    try { bear("close", shotTab); } catch {}
  }
}
await captureShots();
console.log("All breathing checks and screenshots passed ->", shotDir);
