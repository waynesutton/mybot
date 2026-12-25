// Run against a local preview. Synthetic pixels and landmarks only.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";

const base = new URL(process.argv[2] ?? "http://127.0.0.1:4173");
assert.ok(["localhost", "127.0.0.1"].includes(base.hostname));
const bear = (...args) => execFileSync("browserbear", [...args, "--profile", "agent"],
  { encoding: "utf8", timeout: 90000 }).trim();

async function replay(width) {
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  async function until(check, state) {
    for (let i = 0; i < 160; i++) {
      if (check()) return;
      await wait(80);
    }
    throw Error("Timeout during " + state);
  }
  const frame = document.createElement("iframe");
  frame.width = width;
  frame.height = 820;
  frame.src = "/?style=person";
  document.body.replaceChildren(frame);
  const w = frame.contentWindow;
  await until(() => w.broskiLive && w.__personReal?.ready, "startup");
  const el = id => w.document.getElementById(id);
  const canvas = w.document.createElement("canvas");
  canvas.width = 640;
  canvas.height = 480;
  const ctx = canvas.getContext("2d");
  let extended = false;
  const timer = setInterval(() => {
    ctx.fillStyle = "rgb(170,118,83)";
    ctx.fillRect(0, 0, 640, 480);
    if (extended) {
      ctx.fillStyle = "rgb(185,83,106)";
      ctx.fillRect(326, 275, 32, 58);
    }
  }, 40);
  const stream = canvas.captureStream(25);
  try {
    w.navigator.mediaDevices.getUserMedia = async () => stream;
    const points = Array.from({length:478}, () => ({x:.5, y:.5, z:0}));
    for (const [i,x,y] of [[78,256,270],[308,384,270],[13,320,270],[17,320,292]])
      points[i] = {x:x/640, y:y/480, z:0};
    w.__broskiStubLandmarker = {
      detectForVideo() {
        points[14].y = (extended ? 277 : 270) / 480;
        return { faceLandmarks:[points], faceBlendshapes:[{categories:[]}],
          facialTransformationMatrixes:[{data:[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]}] };
      }
    };
    el("cambtn").click();
    const end = el("endcopy");
    const cancel = !end.hidden && end.textContent === "Cancel";
    await until(() => w.broski.rawFace()?.tongueOut === 0, "neutral");
    extended = true;
    await until(() => w.broski.fw.tongueOut > .75, "extension");
    extended = false;
    await until(() => (w.broski.fw.tongueOut ?? 0) < .05 && w.broski.rawFace()?.tongueOut === 0, "release");
    el("camfreeze").click();
    const frozen = w.broskiLive.metrics().frozen;
    const r = end.getBoundingClientRect();
    const hit = w.document.elementFromPoint(r.x + r.width/2, r.y + r.height/2);
    const visible = hit === end && end.innerText === "End Copy face" && r.height >= 44;
    end.click();
    await until(() => stream.getTracks()[0].readyState === "ended", "camera stop");
    return { cancel, frozen, visible, stopped:end.hidden && el("cambtn").ariaPressed === "false" && !w.broski.rawFace() };
  } finally {
    clearInterval(timer);
    stream.getTracks().forEach(track => track.stop());
    frame.remove();
  }
}

const tab = bear("open", new URL("/visi-license.txt", base).href, "--id");
try {
  for (const width of [375, 1280]) {
    const result = JSON.parse(bear("eval", tab, `(${replay})(${width})`));
    assert.deepEqual(result, {cancel:true, frozen:true, visible:true, stopped:true});
    console.log(width, "px Copy face startup, extension, release, Freeze and End passed");
  }
} finally {
  bear("close", tab);
}
