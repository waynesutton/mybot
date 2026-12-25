// BrowserBear measures rendered frames at a fixed viewport. No camera, mic or voice calls.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { currentPersonKey, encodePerson, startingPerson } from "../src/person-params.ts";

const args = process.argv.slice(2).filter(arg => arg !== "--verify");
const base = new URL(args[0] ?? "http://127.0.0.1:4173");
const runs = Number(args[1] ?? 3);
assert.ok(["localhost", "127.0.0.1", "mybot.wtf"].includes(base.hostname));
assert.ok(Number.isInteger(runs) && runs > 0 && runs <= 30);
const bear = (...args) => execFileSync("browserbear", [...args, "--profile", "agent"],
  { encoding: "utf8", timeout: 60000 }).trim();

async function sample(look, personKey) {
  const phone = document.createElement("iframe");
  phone.style.cssText = "width:390px;height:844px;border:0;display:block";
  phone.src = "/?style=person#p=" + look;
  const saved = [personKey, "broski-style", "broski-finish"].map(key => [key, localStorage.getItem(key)]);
  const next = () => new Promise(r => requestAnimationFrame(r));
  const now = () => performance.now();
  const start = now();
  document.body.style.cssText = "margin:0;padding:0";
  document.body.replaceChildren(phone);
  phone.style.transformOrigin = "top left";
  phone.style.transform = "scale(" + Math.min(1, innerHeight / 844) + ")";
  const w = phone.contentWindow;
  try {
    const until = async (check, stage) => {
      window.perfStage = stage;
      const deadline = now() + 30000;
      while (!check()) {
        if (now() > deadline || document.hidden) throw Error("No active portrait frame during " + stage);
        await next();
      }
    };
    await until(() => w.broski, "editor");
    let first = 0;
    // The outer page can observe the inner frame a full refresh late.
    const firstDraw = () => {
      if (!first && w.__personReal?.builds && w.__realExpr && w.broski.realActive()) first = now() - start;
    };
    w.broski.onClipFrame = firstDraw;
    firstDraw();
    await until(() => first, "startup");
    const scene = w.broski, editor = w.broskiPerson, state = w.__personReal;
    let frames = 0, drawn = 0, renderedAt = 0, renderedFrame = 0;
    scene.onClipFrame = () => {
      frames++;
      if (state.builds !== drawn) {
        drawn = state.builds;
        renderedAt = now();
        renderedFrame = frames;
      }
    };
    editor.open();
    editor.tab("face");
    const input = w.document.querySelector('[data-key="jaw"] input[type=range]');
    const initial = editor.get().jaw;
    await until(() => frames >= 12, "opening face controls");
    const original = scene.portraitRig.position.slice();
    const edits = [], compute = [], waitFrames = [];
    for (const value of [24, 71, 35, 66, 45].filter(v => v !== initial).concat(initial)) {
      const before = state.builds;
      // Replay one coalesced burst so GPU stalls cannot insert pauses between inputs.
      for (let i = 3; i >= 0; i--) {
        input.value = String(value + i);
        input.dispatchEvent(new w.Event("input", { bubbles: true }));
      }
      const released = now(), frame = frames;
      input.dispatchEvent(new w.Event("change", { bubbles: true }));
      await until(() => drawn > before, "jaw " + value + " after build " + before + ", actual " + editor.get().jaw);
      if (state.builds !== before + 1 || editor.get().jaw !== value) throw Error("Drag did not commit exactly once");
      if (renderedAt < released) throw Error("Rebuild ran before release. Repeat on an idle machine.");
      const same = scene.portraitRig.position.every((v, i) => v === original[i]);
      if (same !== (value === initial)) throw Error("Final mesh does not match slider state");
      edits.push(renderedAt - released);
      waitFrames.push(renderedFrame - frame);
      compute.push(state.lastBuildMs);
    }
    const completed = state.builds;
    editor.close();
    // Drive the renderer with controlled tracking input. Camera inference is excluded.
    const times = [];
    scene.onClipFrame = () => {
      const t = now();
      times.push(t);
      const jaw = .4 + .3 * Math.sin(t / 160);
      scene.setTracking({ yaw: .2 * Math.sin(t / 270), pitch: 0, roll: 0, blinkL: 0, blinkR: 0, jaw });
      scene.setRawFace({ jawOpen: jaw });
    };
    await until(() => times.length >= 133, "tracking");
    scene.onClipFrame = null;
    const frame = times.slice(13, 133).map((t, i) => t - times[i + 12]);
    if (state.builds !== completed) throw Error("Unexpected rebuild after release");
    if (scene.gl.getError() || !frame.length) throw Error("Tracking render failed");
    return { first, edits, compute, waitFrames, frame, dpr: w.devicePixelRatio };
  } finally {
    phone.remove();
    for (const [key, value] of saved) {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    }
  }
}

function stats(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const n = sorted.length;
  const median = (sorted[Math.floor((n - 1) / 2)] + sorted[Math.floor(n / 2)]) / 2;
  return { n, median: +median.toFixed(2), p95: +sorted[Math.ceil(n * .95) - 1].toFixed(2) };
}
const tab = bear("open", new URL("/docs.html", base).href, "--id");
const samples = [];
try {
  for (let i = 0; i < runs; i++) {
    const script = '(' + sample + ')(' + JSON.stringify(encodePerson(startingPerson())) + "," + JSON.stringify(currentPersonKey) + ')';
    bear("eval", tab, "window.perfResult=null; " + script + ".then(data=>window.perfResult={data},e=>window.perfResult={error:String(e)}); true");
    for (let attempt = 0; ; attempt++) {
      await new Promise(r => setTimeout(r, 500));
      const result = JSON.parse(bear("eval", tab, "window.perfResult || {stage:window.perfStage}"));
      if (result.error) throw Error(result.error);
      if (result.data) { samples.push(result.data); break; }
      if (attempt >= 90) throw Error("Timeout during " + result.stage);
    }
  }
} finally {
  bear("close", tab);
}
const all = key => samples.flatMap(row => row[key]);
console.log(JSON.stringify({
  origin: base.origin, viewport: "390x844", dpr: samples[0].dpr,
  firstFrameMs: stats(all("first")), releaseToFrameMs: stats(all("edits")),
  releaseFrames: stats(all("waitFrames")), rebuildMs: stats(all("compute")), trackedFrameMs: stats(all("frame")),
  over60HzBudget: all("frame").filter(ms => ms > 1000 / 60).length,
}, null, 2));
if (process.argv.includes("--verify")) {
  assert.ok(all("waitFrames").every(n => n === 1), "Every release must update the next rendered frame");
}
