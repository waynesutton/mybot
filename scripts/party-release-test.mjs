// Run against a local preview or the published site with BrowserBear's agent profile.
// Exercise the rendered app in a disposable frame without camera or microphone access.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";

const base = new URL(process.argv[2] ?? "http://127.0.0.1:4173/");
const bear = (...args) => execFileSync("browserbear", [...args, "--profile", "agent"],
  { encoding: "utf8", timeout: 90000 }).trim();

async function check(width, height) {
  const wait = ms => new Promise(ok => setTimeout(ok, ms));
  const frame = document.createElement("iframe");
  frame.width = width;
  frame.height = height;
  const saved = new Map(["broski-style", "broski-lumi", "broski-person"].map(k => [k, localStorage.getItem(k)]));
  const expect = (value, msg) => { if (!value) throw Error(msg); };
  frame.src = "/?style=person";
  document.body.replaceChildren(frame);
  try {
    for (let i = 0; i < 200 && !frame.contentWindow.__personReal?.ready; i++) await wait(75);
    const w = frame.contentWindow, b = w.broski;
    expect(b?.realActive(), "People failed to start");
    const el = s => frame.contentDocument.querySelector(s);
    const all = s => [...frame.contentDocument.querySelectorAll(s)];
    const moves = [["headBob", "pitch", .1], ["sway", "roll", .1], ["bounce", "lift", .022]];
    const picker = ["broski", "visi", "lumi", "person", "orrivu", "feelings", "sila", "visor", "baymax", "2x", "aumi"];
    const styles = [...picker, "alloy"];
    const action = (menu, move) => el("#" + menu + " ~ .party-actions [data-gesture=" + move + "]");
    function fits(button) {
      button.scrollIntoView({block:"nearest", behavior:"instant"});
      const r = button.getBoundingClientRect();
      const hit = frame.contentDocument.elementFromPoint(r.x + r.width/2, r.y + r.height/2);
      return r.width > 0 && r.height >= 40 && button.contains(hit) && button.scrollWidth <= button.clientWidth + 1;
    }
    await wait(350);
    el("#lookbtn").click();
    await wait(300);
    expect(all("#looktray [data-style]").filter(x => x.offsetWidth).map(x => x.dataset.style).join() === picker.join(), "Pick order");
    el("#actbtn").click();
    await wait(350);
    b.debugStill = b.debugFreeze = true;
    b.setFeeling("warm");
    let loops = 0;
    for (const style of styles) {
      el('[data-style="' + style + '"]').click();
      expect(b.styleId === style, "Select " + style);
      if (style === "person" || style === "alloy") {
        for (let i = 0; i < 120 && !b.realActive(); i++) await wait(50);
        expect(b.realActive(), style + " unavailable");
      }
      await wait(100);
      const spin = el("#quickacts .lumi-act");
      expect(spin.hidden === (style !== "lumi"), "Spin visibility for " + style);
      if (style === "lumi") {
        expect(fits(spin), "Spin does not fit");
        spin.click();
        b.debugAdvance(.3);
        expect(b.lumiState().spinning && b.lumiState().spin > 0, "Lumi spin");
        b.debugAdvance(3);
        expect(!b.lumiState().spinning, "Spin did not stop");
      }
      for (const [move, axis, minimum] of moves) {
        const name = style + " " + move;
        const quick = action("quickacts", move), panel = action("panelacts", move);
        expect(fits(quick), name + " does not fit Act");
        const mood = b.selectedMood;
        quick.click();
        const samples = [];
        for (let i=0; i<38; i++) {
          b.debugAdvance(.1);
          if (i >= 5) samples.push(b.pose[axis]);
        }
        b.pump();
        expect(!b.gl.getError(), name + " GL error");
        expect(Math.max(...samples) - Math.min(...samples) > minimum, name + " missing pose change");
        expect(b.activeGestures(false).includes(move) && b.selectedMood === mood, name + " interrupted");
        expect([quick,panel].every(btn => btn.getAttribute("aria-pressed")==="true"), name + " control mismatch");
        quick.click();
        expect(!b.activeGestures(false).includes(move), name + " repeat tap");
        loops++;
      }
    }
    el('[data-style="person"]').click();
    el("#actclose").click();
    if (width < 700) el("#morebtn").click();
    el("#gear").click();
    await wait(450);
    if (el("#panel").dataset.snap === "0") el("#peek").click();
    el("#tab-act").click();
    await wait(350);
    for (const [move] of moves) {
      const button = action("panelacts", move);
      expect(fits(button), move + " does not fit the panel");
      button.click();
      const active = b.activeGestures(false);
      expect(active.includes(move) && active.length === 1, move + " did not take over");
    }
    action("panelacts","bounce").click();
    expect(!b.activeGestures(false).length, "Panel stop");
    el("#tab-look").click();
    expect(all("#styles [data-style]").map(x => x.dataset.style).join() === styles.join(), "Panel order");
    el('[data-style="broski"]').click();
    el('[data-finish="flat"]').click();
    expect(b.flatOn && b.savedStyle === "joystick", "Flat finish");
    el('[data-finish="glossy"]').click();
    expect(!b.flatOn && b.savedStyle === "broski", "Glossy finish");
    el('[data-style="lumi"]').click();
    el("#lumi-options [data-shape=square]").click();
    el("#lumi-options [data-colour=coral]").click();
    const glow = b.lumiOptions.glow;
    el("#lumi-glow").click();
    b.debugAdvance(2);
    b.pump();
    expect(b.lumiOptions.glow !== glow && b.lumiOptions.shape === "square" && b.lumiOptions.colour === "coral", "Lumi controls");
    expect(!b.gl.getError(), "GL error after style changes");
    return {width, height, loops, panelSwitches:moves.length, spin:true, finishes:true, options:true};
  } finally {
    frame.remove();
    for (const [k,v] of saved) if (v === null) localStorage.removeItem(k); else localStorage.setItem(k,v);
  }
}

for (const [width,height] of [[390,844],[1280,800]]) {
  const tab = bear("open",new URL("/visi-license.txt",base).href,"--id");
  try {
    const result = JSON.parse(bear("eval",tab,"(" + check + ")(" + width + "," + height + ").then(JSON.stringify,e=>JSON.stringify({error:String(e),stack:e.stack}))"));
    assert.ifError(result.error);
    assert.equal(result.loops,36);
    console.log(result);
  } finally { bear("close",tab); }
}
