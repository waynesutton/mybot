// Duo view in a real browser, through BrowserBear's agent profile. Never opens a real camera: getUserMedia and the
// face tracker are replaced inside a disposable frame.
// node scripts/duo-test.mjs [url] [part ...]   parts: styles auto touch input placement poses phone live links preview look sizes reduced (each runs in its own tab, all at once)
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const run = promisify(execFile), [url = "http://127.0.0.1:4173/", ...only] = process.argv.slice(2);
const bear = async (...args) => (await run("browserbear", [...args, "--profile", "agent"], { encoding: "utf8", timeout: 110000, maxBuffer: 2e7 })).stdout.trim();

// ----- everything below runs in the page -----
const kit = async (path, width, height, opts = {}) => {
  const wait = ms => new Promise(ok => setTimeout(ok, ms));
  const frame = document.createElement("iframe");
  frame.width = width; frame.height = height; frame.style.border = "0"; frame.src = "/voice-licenses.txt";
  document.body.replaceChildren(frame);
  await new Promise(ok => frame.onload = ok);
  frame.onload = null;
  const html = await (await fetch("/")).text(), w = frame.contentWindow;
  w.history.replaceState(null, "", path);
  // Installed before any page script, so nothing can slip past.
  const patch = `(() => {
    const T = window.__t = { errors: [], cams: 0, face: null, stopped: 0 };
    // Parts run at the same time on one origin, so each gets its own storage.
    const kept = new Map(Object.entries(${JSON.stringify(opts.storage ?? {})}));
    Object.defineProperty(window, "localStorage", { value: { getItem: k => kept.get(k) ?? null, setItem: (k, v) => void kept.set(k, String(v)), removeItem: k => void kept.delete(k) } });
    addEventListener("error", e => T.errors.push(String(e.message)));
    addEventListener("unhandledrejection", e => T.errors.push(String(e.reason)));
    const was = console.error; console.error = (...a) => { T.errors.push(a.join(" ")); was(...a); };
    const c = document.createElement("canvas"); c.width = 640; c.height = 480; const x = c.getContext("2d"); let n = 0;
    navigator.mediaDevices.getUserMedia = async () => { T.cams++; ${opts.deny ? 'throw new DOMException("no", "NotAllowedError");' : ""}
      setInterval(() => { x.fillStyle = "rgb(" + (n++ % 255) + ",40,40)"; x.fillRect(0, 0, 640, 480); }, 33);
      const s = c.captureStream(30); for (const t of s.getTracks()) { const stop = t.stop.bind(t); t.stop = () => { T.stopped++; stop(); }; } return s; };
    window.__broskiStubLandmarker = { close() {}, detectForVideo() {
      if (!T.face) return {};
      const marks = Array.from({ length: 478 }, () => ({ x: .5, y: .5, z: 0 })), [fx, fy, gap] = T.face;
      marks[468] = { x: fx - gap / 2, y: fy }; marks[473] = { x: fx + gap / 2, y: fy };
      return { faceLandmarks: [marks], faceBlendshapes: [{ categories: [] }], facialTransformationMatrixes: [{ data: [1,0,0,0,0,1,0,0,0,0,1,0,0,0,-40,1] }] };
    } };
    const mm = matchMedia.bind(window), force = ${JSON.stringify([opts.reduced && "reduced-motion", opts.phone && "pointer: coarse"].filter(Boolean))};
    window.matchMedia = q => force.some(f => q.includes(f)) ? { matches: true, media: q, addEventListener() {}, removeEventListener() {} } : mm(q);
    // Safari on an iPhone Duo reports the open screen as the window's outer size, and keeps the closed size in screen.
    ${opts.phone ? `window.__outer = ${JSON.stringify(opts.phone)}; for (const [k, i] of [["outerWidth", 0], ["outerHeight", 1]]) Object.defineProperty(window, k, { get: () => window.__outer[i] });
    // Chrome has both fold APIs. Safari 27.3 has neither.
    for (const [on, k] of [[window, "viewport"], [navigator, "devicePosture"]]) Object.defineProperty(on, k, { value: undefined });` : ""}
  })()`;
  w.document.open();
  w.history.replaceState(null, "", path);   // open() resets the address
  w.document.write(html.replace("<head>", "<head><script>" + patch + "<\/script>"));
  w.document.close();
  for (let i = 0; i < 200 && !w.broskiDuo; i++) await wait(50);
  const expect = (ok, msg) => { if (!ok) throw Error(msg); };
  expect(w.broskiDuo, "Duo view did not start");
  const until = async (fn, msg, ms = 6000) => { for (const end = performance.now() + ms; performance.now() < end; await wait(30)) if (fn()) return; throw Error(msg); };
  const q = s => w.document.querySelector(s);
  const slide = (id, value) => { const e = q(id); e.value = String(value); for (const type of ["input", "change"]) e.dispatchEvent(new w.Event(type, { bubbles: true })); };
  w.broski.canvas.setPointerCapture = () => {};
  const finger = (type, id, x, y) => w.broski.canvas.dispatchEvent(new w.PointerEvent(type, { clientX: x, clientY: y, pointerId: id, pointerType: "touch", bubbles: true }));
  /** Two fingers: from `a` px apart to `b` px apart, while their middle moves by dx, dy. */
  const pinch = async (a, b, dx = 0, dy = 0) => {
    const cx = width / 2, cy = height * .3;
    finger("pointerdown", 1, cx - a / 2, cy); finger("pointerdown", 2, cx + a / 2, cy);
    for (let i = 1; i <= 10; i++) { const g = a + (b - a) * i / 10, x = cx + dx * i / 10, y = cy + dy * i / 10; finger("pointermove", 1, x - g / 2, y); finger("pointermove", 2, x + g / 2, y); await wait(16); }
    finger("pointerup", 1, cx, cy); finger("pointerup", 2, cx, cy); await wait(250);
  };
  const finish = () => {
    const gl = w.broski.gl.getError(), errors = w.__t.errors;
    frame.remove();
    expect(!gl, "WebGL error " + gl); expect(!errors.length, "Console errors: " + errors.join("; "));
  };
  return { w, q, wait, until, expect, finish, slide, finger, pinch, b: w.broski, d: w.broskiDuo, t: w.__t };
};

const parts = {
  styles: async () => {
    const { w, b, d, t, wait, until, expect, finish } = await kit("/?duo=preview", 1280, 813);
    const ids = ["broski", "visi", "lumi", "person", "clay", "feelings", "sila", "alloy", "visor", "baymax", "2x", "aumi"], out = [];
    d.view.hologram = true;
    // Bright pixels above and below the fold, and the jump between the two rows that touch it.
    const read = async () => {
      const { px, w: W, h: H } = await b.capture(), fold = H - Math.round(d.state().fold / b.canvas.clientHeight * H);
      let wall = 0, floor = 0, seam = 0;
      for (let y = 0; y < H; y += 4) for (let x = 0; x < W; x += 4) { const i = (y * W + x) * 4; if (px[i] + px[i + 1] + px[i + 2] > 200) y >= fold ? wall++ : floor++; }
      for (let x = 0; x < W; x++) for (let c = 0; c < 3; c++) seam += Math.abs(px[(fold * W + x) * 4 + c] - px[((fold - 1) * W + x) * 4 + c]);
      return { wall, floor, seam: seam / W / 3 };
    };
    for (const id of ids) {
      b.setStyle(id);
      if (id === "person" || id === "alloy") await until(() => b.realActive(), id + " did not load", 12000);
      // Sila starts in darkness. Wait for its entrance before measuring lit pixels.
      if (id === "sila") await until(() => b.silaState().enter > .9, "Sila did not light up");
      for (const x of [-.5, .5]) {
        d.view.aim = { x, y: .05, z: 1 }; d.view.eye = { ...d.view.aim };
        await wait(id === "visi" ? 700 : 260);
        const r = await read();
        expect(r.wall > 150, `${id} is missing from the upright half (${r.wall})`);
        expect(r.seam < 9, `${id} breaks at the fold (${r.seam.toFixed(1)})`);
        out.push(id + " " + r.seam.toFixed(1));
      }
    }
    // Moods, tears, a Party loop, an assistant state and speech all run through the same two passes.
    b.setStyle("person"); b.setFeeling("cry"); await wait(300); expect((await read()).wall > 150, "Cry is missing");
    b.setFeeling(null); b.perform("sway"); b.setAssist("speaking"); await wait(400); expect((await read()).wall > 150, "Party or speaking is missing");
    expect(b.activeGestures(false).includes("sway"), "Party loop did not run"); b.setAssist(null);
    expect(t.cams === 0, "Styles opened a camera");
    finish();
    return ids.length + " styles on both halves, fold seam per style and side: " + out.join(", ");
  },

  // Two styles to a tab, because each one is watched through five poses.
  auto: [[["broski", "visi"], ["lumi", "person"], ["clay", "feelings"], ["sila", "alloy"], ["visor", "baymax"], ["2x", "aumi"]], async ids => {
    const out = [];
    const { w, q, b, d, t, wait, until, expect, finish } = await kit("/?duo=preview", 1280, 813);
    for (const id of ids) {
      b.setStyle(id); if (id === "person" || id === "alloy") await until(() => b.realActive(), id + " did not load", 12000);
      const sizes = [];
      for (const [pose, turned] of [["half", false], ["quarter", false], ["half", true], ["flat", true], ["closed", false]]) {
        q(`[data-dp=${pose}]`).click(); if (pose !== "closed" && (q("#duopreview").dataset.turned === "true") !== turned) q("#dp-turn").click();
        await until(() => d.view.measured, id + " was never measured"); await wait(sizes.length ? 450 : 2500);
        const s = d.state(), box = b.headBox(), wide = b.canvas.clientWidth, tall = b.canvas.clientHeight, at = `${id} ${pose}${turned ? " sideways" : ""}: `;
        expect(d.view.auto && d.view.size >= 40 && d.view.size <= 200, at + "size " + d.view.size);
        // Sila draws a whole room, so its frame has no head to find.
        if (id !== "sila") {
          expect(box.y - box.ry * .8 > 0 && box.y + box.ry * .6 < tall, `${at}head is off screen (${Math.round(box.y)} ± ${Math.round(box.ry)} of ${tall})`);
          if (s.layout === "laptop" && id !== "lumi") expect(box.y + box.ry * .5 < s.fold - 20, `${at}the face is on the fold`);
          if (s.layout === "book") expect(Math.abs(box.x - wide / 4) < 3 && box.x + box.rx * .6 < s.fold - 20, `${at}not on its page (${Math.round(box.x)})`);
        }
        sizes.push(Math.round(d.view.size));
      }
      out.push(id + " " + sizes.join("/"));
    }
    expect(t.cams === 0, "Auto opened a camera"); finish();
    return "sizes for half, quarter, book, flat sideways, closed: " + out.join(", ");
  }],

  touch: async () => {
    const out = [];
    for (const [width, height, pose, style] of [[669, 871, "half", "broski"], [390, 664, "flat", "clay"], [951, 589, "flat", "baymax"]]) {
      const { w, q, b, d, t, wait, until, expect, finish, finger, pinch } = await kit("/?duo=1&style=" + style, width, height), v = d.view, at = `${width} ${pose}: `;
      q(`[data-duo-posture=${pose}]`).click(); await wait(2600);
      const head = () => ({ ...b.headBox() }), near = (a, c, by) => Math.abs(a - c) <= by;
      expect(v.auto, at + "Auto should start on"); const a = head(); await pinch(120, 156); const z = head();
      expect(!v.auto && near(z.ry / a.ry, 1.3, .1), `${at}fingers x1.30 made the head x${(z.ry / a.ry).toFixed(2)}`);
      const m = head(); await pinch(140, 140, 40, -40); const n = head();
      expect(near(n.x - m.x, 40, 9) && near(n.y - m.y, -40, 12), `${at}two fingers moved the head ${Math.round(n.x - m.x)}, ${Math.round(n.y - m.y)}`);
      const shift = v.shift, look = d.state().aim.x; finger("pointerdown", 1, 150, 200); finger("pointermove", 1, 210, 200); finger("pointerup", 1, 210, 200);
      expect(v.shift === shift && d.state().aim.x > look, at + "one finger should look around");
      await wait(450); const link = w.location.search; expect(/duoSize=\d+/.test(link) && /duoX=/.test(link), at + "placement is missing from the link " + link);
      // Place: one finger moves, the keys move and size, Escape leaves.
      q("#db-place").click(); expect(!q("#db-placing").hidden && !q("#duoguides").hidden, at + "Place did not open");
      const s0 = v.shift; finger("pointerdown", 1, 200, 200); finger("pointermove", 1, 160, 200); finger("pointerup", 1, 160, 200); expect(v.shift < s0, at + "Place did not move with one finger");
      const key = k => w.document.body.dispatchEvent(new w.KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true }));
      const s1 = v.shift, z1 = v.size; key("ArrowRight"); key("ArrowRight"); expect(v.shift > s1, at + "arrow keys did not move it"); key("+"); expect(v.size > z1, at + "+ did not grow it");
      key("Escape"); expect(q("#db-placing").hidden && d.state().active, at + "Escape did not leave Place");
      // With the camera on, the head looks and a finger moves the avatar.
      t.face = [.5, .5, .1]; q("#db-track").click(); await until(() => d.state().camera === "on", at + "camera"); expect(q("#db-track").textContent.trim() === "Stop tracking", at + "button text");
      const s2 = v.shift; finger("pointerdown", 1, 150, 200); finger("pointermove", 1, 200, 200); finger("pointerup", 1, 200, 200); expect(v.shift > s2, at + "a finger should move the avatar while tracking");
      q("#db-track").click(); expect(d.state().camera === "off" && t.stopped > 0, at + "tracking did not stop");
      q("#db-auto").click(); await wait(900); expect(v.auto && v.shift === 0 && !/duo(Size|X|Y)=/.test(w.location.search), at + "Auto did not take over"); finish();
      const again = await kit("/" + link, width, height); await again.wait(200);
      expect(!again.d.view.auto && link.includes("duoSize=" + again.d.view.size) && link.includes("duoX=" + again.d.view.shift), at + "the link opened differently"); again.finish(); out.push(`${width}x${height} ${pose}`);
    }
    const old = await kit("/?duo=1&duoY=13&duoSize=80", 669, 902); old.expect(!old.d.view.auto && old.d.view.rise === 13 && old.d.view.size === 80 && old.d.view.shift === 0, "An old link changed"); old.finish();
    return "pinch, two fingers, Place, keys, tracking, back to Auto, links: " + out.join(", ");
  },

  poses: async () => {
    const { w, q, b, d, wait, until, expect, finish } = await kit("/?duo=preview&style=visor", 1280, 813), s = () => d.state();
    q("#dp-turn").click(); await wait(700);
    expect(s().layout === "book" && s().source === "segments" && s().fold === 475.5, "Half and sideways should be a book, got " + s().layout + " " + s().fold);
    expect(s().readout.panes.map(p => p.id).join() === "left,right", "A book needs two pages");
    // The picture has to run through the upright fold without a step, wherever the viewer is.
    const seams = []; d.view.auto = false; d.view.shift = 41;
    for (const angle of [90, 135, 170]) for (const x of [-.4, .4]) {
      const a = q("#dp-angle"); a.value = angle; a.dispatchEvent(new w.Event("input", { bubbles: true })); d.view.aim = { x, y: 0, z: 1 }; d.view.eye = { ...d.view.aim }; await wait(260);
      const { px, w: W, h: H } = await b.capture(), at = Math.round(s().fold / b.canvas.clientWidth * W); let seam = 0, lit = 0;
      for (let y = 0; y < H; y++) for (let c = 0; c < 3; c++) { seam += Math.abs(px[(y * W + at) * 4 + c] - px[(y * W + at - 1) * 4 + c]); lit += px[(y * W + at) * 4 + c]; }
      seam /= H * 3; expect(lit / H / 3 > 20, "Nothing crosses the fold at " + angle); expect(seam < 9, `The book breaks at the fold at ${angle} (${seam.toFixed(1)})`); seams.push(seam.toFixed(1));
    }
    d.view.auto = true; const frusta = [];
    for (const pose of ["quarter", "half"]) { q(`[data-dp=${pose}]`).click(); await wait(120); expect(q(`[data-dp=${pose}]`).getAttribute("aria-pressed") === "true", pose + " is not marked"); frusta.push(s().readout.panes[0].frustum.l.toFixed(4)); }
    expect(frusta[0] !== frusta[1], "Quarter and Half drew the same"); expect(/From above/.test(q("#dp-label").textContent), "The drawing did not turn"); finish();
    return "book from segments, upright fold steps " + seams.join(", ") + ", quarter and half";
  },

  phone: async () => {
    // Sizes read from Safari 27.3 on Apple's iPhone Duo simulator: page, then window.outer.
    const out = [];
    for (const [width, height, phone, fold] of [[669, 819, [669, 951], 343.5], [669, 867, [669, 951], 391.5]]) {
      const { q, b, d, wait, expect, finish } = await kit("/?duo=1&style=broski", width, height, { phone }), s = () => d.state(), btn = q("#db-fold");
      expect(!btn.hidden && btn.textContent.trim() === "Flat" && s().layout === "window", "The open phone should start flat with a fold button");
      expect(/Tap Flat/.test(q("#db-hint").textContent), "The hint does not explain the button");
      btn.click(); await wait(60); expect(btn.textContent.trim() === "Quarter" && s().layout === "laptop" && s().angle === 135 && s().fold === fold && s().source === "screen", `Quarter: ${s().layout} fold ${s().fold}, expected ${fold}`);
      expect(q("[data-duo-posture=quarter]").getAttribute("aria-pressed") === "true", "Settings did not follow the button");
      btn.click(); await wait(60); expect(btn.textContent.trim() === "Half" && s().angle === 105, "Half"); btn.click(); expect(btn.textContent.trim() === "Flat" && s().layout === "window", "Back to flat");
      finish(); out.push(`fold ${fold} at ${width}x${height}`);
    }
    const kept = { "broski-duo": '{"posture":"folded","angle":105}' };
    const book = await kit("/?duo=1&style=broski", 951, 537, { phone: [951, 669], storage: kept }); await book.wait(2600);
    book.expect(book.d.state().layout === "book" && book.d.state().fold === 475.5, "Sideways and folded should be a book");
    for (const id of ["#dock", "#duobar>div:not([hidden])"]) { const r = book.q(id).getBoundingClientRect(); book.expect(r.left >= 475.5 + 19 && r.right <= 951, `${id} is not on the other page (${Math.round(r.left)} to ${Math.round(r.right)})`); }
    const head = book.b.headBox(); book.expect(Math.abs(head.x - 237.75) < 3, "The avatar is not on its page");
    book.q("#db-place").click(); book.q("#db-above").click(); await book.wait(200); book.expect(Math.abs(book.b.headBox().x - 475.5) < 12, "On fold should sit across both pages, at " + Math.round(book.b.headBox().x)); book.finish();
    const closed = await kit("/?duo=1&style=broski", 382, 580, { phone: [466, 678], storage: kept });
    closed.expect(closed.d.state().layout === "window" && closed.q("#db-fold").hidden, "The closed phone has no fold"); closed.finish();
    return out.join(", ") + ", book with controls on the other page, closed ignores a saved fold";
  },

  input: async () => {
    const { w, q, b, d, t, wait, until, expect, finish } = await kit("/?duo=1&style=broski", 669, 902);
    const s = () => d.state(), c = b.canvas;
    expect(s().active && s().layout === "window" && t.cams === 0, "?duo=1 should open Window without asking for a camera");
    q("[data-duo-posture=half]").click(); expect(s().layout === "laptop", "Half did not choose Laptop");
    // Mouse, drag, keys, wheel.
    const ptr = (type, x, y, extra = {}) => c.dispatchEvent(new w.PointerEvent(type, { clientX: x, clientY: y, pointerId: 7, pointerType: "mouse", bubbles: true, ...extra }));
    c.setPointerCapture = () => {};
    ptr("pointermove", 600, 300); expect(s().aim.x > .3 && s().aim.y > 0, "Mouse did not move the eye");
    d.center(); ptr("pointerdown", 300, 500); ptr("pointermove", 200, 450); ptr("pointerup", 200, 450);
    expect(s().aim.x < -.1 && s().aim.y > .02, "Drag did not move the eye"); expect(b.canRecenter, "Drag did not mark the view as moved");
    const yaw = b.cameraState().yaw; expect(yaw === 0, "Drag moved the orbit camera too");
    const x = s().aim.x; w.document.body.dispatchEvent(new w.KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, cancelable: true }));
    expect(s().aim.x > x, "Arrow key did not move the eye"); expect(b.activeGestures().length >= 0 && b.move[0] === 0, "Arrow key moved the joystick too");
    const big = d.view.size; c.dispatchEvent(new w.WheelEvent("wheel", { deltaY: 200, cancelable: true })); expect(d.view.size < big && s().aim.z === 1, "Wheel did not change the size");
    expect(!q("#fitview"), "Reset view is back on the stage"); q("#views [data-view=full]").click(); expect(s().aim.x === 0 && s().aim.z === 1, "Full did not recenter");
    // Camera: one stream, shared with Copy face.
    t.face = [.5, .5, .1]; q("[data-duo-eye=camera]").click();
    await until(() => s().camera === "on", "Camera did not start"); expect(t.cams === 1, "Expected one camera request");
    d.view.auto = false; d.view.rise = 13; d.view.size = 80;
    await wait(700); t.face = [.4, .5, .1];
    await until(() => s().aim.x > .1, "Eyes moving right did not move the view right");
    t.face = [.5, .5, .13]; await until(() => s().aim.z < .9, "Leaning in did not bring the eye closer");
    void w.broskiLive.setMimic(true); await until(() => w.broskiLive.mimicState() === "on", "Copy face did not start");
    expect(t.cams === 1, "Copy face opened a second camera"); expect(w.broskiLive.hub.userList.length === 2, "Camera is not shared");
    w.broskiLive.setMimic(false); await wait(100); expect(t.stopped === 0 && s().camera === "on", "Copy face closed Duo's camera");
    t.face = null; await until(() => s().lost && s().aim.x === 0 && s().aim.z === 1, "A lost face did not recenter");
    q("[data-duo-eye=drag]").click(); expect(t.stopped > 0 && !w.broskiLive.hub.active, "Camera stayed on");
    expect(d.view.rise === 13 && d.view.size === 80, "Tracking changed placement");
    q("#duo-reset-frame").click();
    // Leaving puts the original stage back, pixel for pixel.
    const shot = async () => { b.debugPose = { yaw: .1, pitch: 0, roll: 0 }; b.debugFreeze = true; b.debugScale = 1; await wait(1600); return (await b.capture()).px; };
    q("#duotoggle").click(); expect(!s().active && !w.document.body.className.includes("duo-"), "Duo view did not turn off");
    const after = await shot(); q("#duotoggle").click(); await wait(100); const during = (await b.capture()).px; q("#duotoggle").click(); const again = await shot();
    let moved = 0, differs = 0; for (let i = 0; i < after.length; i++) { if (Math.abs(after[i] - again[i]) > 2) moved++; if (Math.abs(after[i] - during[i]) > 2) differs++; }
    expect(moved === 0, `Exit changed ${moved} values`); expect(differs > 1000, "Duo view looked the same as the normal stage");
    finish();
    const no = await kit("/?duo=1", 390, 664, { deny: true });
    no.q("[data-duo-eye=camera]").click(); await no.until(() => no.d.state().eyeMode === "drag" && no.d.state().camera === "off", "A blocked camera did not fall back to drag");
    no.finish();
    return "mouse, drag, keys, wheel, reset, stubbed camera, shared stream, lost face, blocked camera, exact exit restore";
  },

  placement: async () => {
    const { w, q, d, b, wait, expect, finish, slide } = await kit("/?duo=preview&style=broski&duoSize=100", 390, 844);
    // Measure the coloured silhouette, excluding the dim reflection.
    const centre = async () => {
      await wait(150);
      const { px, w: width, h } = await b.capture();
      let sum = 0, count = 0;
      for (let y = 0; y < h; y += 3) for (let x = 0; x < width; x += 3) {
        const i = (y * width + x) * 4;
        if (Math.max(px[i], px[i+1], px[i+2]) > 135) { sum += y; count++; }
      }
      return sum / count / h;
    };
    const normal = await centre();
    slide("#duo-rise", -25); const low = await centre();
    slide("#duo-rise", 15); const high = await centre();
    expect(high > normal + .05 && low < normal - .05, "No vertical travel " + [low, normal, high]);
    slide("#duo-trim", 5);
    expect(Math.abs(d.state().fold - 496.1) < 1, "Fold adjustment");
    slide("#duo-rise", 13); slide("#duo-size", 80); slide("#duo-shift", -9);
    const link = w.location.search;
    expect(link.includes("duoY=13") && link.includes("duoSize=80") && link.includes("duoX=-9") && !link.includes("trim"), "Bad framing URL");
    q("#duo-reset-frame").click(); await wait(1200);
    expect(d.state().fold === 451 && !/duo(Y|X|Size)/.test(w.location.search) && d.view.auto && d.view.shift === 0, "Reset failed");
    finish();
    const next = await kit("/" + link, 669, 902);
    expect(next.d.view.rise === 13 && next.d.view.size === 80 && next.d.view.shift === -9 && next.d.state().fold === 451, "Placement link did not reopen");
    next.finish();
    return "rendered centre from bottom " + [low, normal, high].map(n => Math.round(n * 100)) + "%, fold, reset and reopen";
  },

  // Copy face, captions and Call share the space above the dock with the Duo bar.
  live: [[[669, 871, null], [390, 664, null], [382, 580, null], [951, 537, [951, 669]]], async ([width, height, phone]) => {
    const { w, q, d, t, wait, until, expect, finish } = await kit("/?duo=1&style=broski", width, height, { phone, storage: { "broski-duo": '{"posture":"folded","angle":105}', "broski-campreview": "on", "broski-campreview-v131": "1" } });
    const box = s => q(s).getBoundingClientRect(), shown = s => q(s).checkVisibility({ visibilityProperty: true }), bar = "#duobar>div:not([hidden])", at = `${width}x${height}: `, book = d.state().layout === "book";
    const apart = (a, c) => a.right <= c.left || a.left >= c.right || a.bottom <= c.top || a.top >= c.bottom;
    await wait(2200); const before = d.view.size; t.face = [.5, .5, .1];
    w.broskiLive.setMimic(true); await until(() => w.broskiLive.mimicState() === "on", at + "Copy face did not start"); await until(() => q("#livebar").hidden, at + "The caption stayed up", 12000);
    for (const place of [false, true]) {
      if (place) q("#db-place").click(); await wait(200);
      expect(shown("#campreview") && shown(bar), at + "The camera preview or the Duo bar is missing"); expect(apart(box("#campreview"), box(bar)), at + "The Duo bar covers the camera preview");
      expect(box(bar).left >= 0 && box(bar).right <= width, at + "The Duo bar runs off the screen");
    }
    q("#db-done").click(); w.broskiLive.setMimic(false); await wait(300);
    const size = d.view.size; q("#livebar").hidden = false; await wait(400); expect(!shown("#duobar") && Math.abs(d.view.size - size) < 4, at + "A caption should cover the bar and leave the avatar alone"); q("#livebar").hidden = true;
    await w.broskiCall.startRoom({ duo: true, local: true }); await wait(500);
    expect(d.state().active && !shown("#duobar"), at + "Call should keep Duo view and hide its bar"); const pill = box("#call-pill"); expect(pill.left >= (book ? 475.5 + 19 : 0) && pill.right <= width, `${at}Call controls at ${Math.round(pill.left)} to ${Math.round(pill.right)}`);
    w.broskiCall.endCall(); await wait(400); expect(d.state().active, at + "Duo view ended with the call"); await until(() => shown("#duobar"), at + "The Duo bar did not come back");
    finish(); return `${width}x${height} ${d.state().layout}, size ${Math.round(before)}`;
  }],

  links: async () => {
    const { w, q, t, expect, finish, slide } = await kit("/?style=lumi&seed=42", 390, 664);
    const h = w.history, count = h.length;
    h.replaceState({ keep: true }, "", "#p=portrait&l=r");
    const check = mode => {
      const url = new URL(w.location.href);
      expect(url.searchParams.get("duo") === mode, "Wrong Duo mode in " + url);
      expect(url.searchParams.get("style") === "lumi" && url.searchParams.get("seed") === "42" && url.hash === "#p=portrait&l=r", "Lost a link setting");
      expect(h.length === count && h.state.keep, "Changed navigation history");
    };
    let copied = "";
    Object.defineProperty(w.navigator, "clipboard", { value: { writeText: async text => { copied = text; } } });
    q("#duotoggle").click(); check("1");
    slide("#duo-rise", 13); slide("#duo-size", 80); q("#copy-look").click();
    const link = new URL(copied);
    expect(link.searchParams.get("duo") === "1" && link.searchParams.get("style") === "lumi", "Missing Duo look");
    q("#copy-embed").click(); expect(!copied.includes("duo="), "Embed inherited Duo");
    q("#duo-preview-open").click(); check("preview");
    q("#duo-done").click(); check("1");
    q("#duotoggle").click(); check(null);
    q("#copy-look").click(); expect(!new URL(copied).searchParams.has("duo"), "Stale Duo look");
    q("#duo-preview-open").click(); check("preview");
    w.dispatchEvent(new w.KeyboardEvent("keydown", { key: "Escape" })); check(null);
    expect(!t.cams, "Sharing opened a camera"); finish();
    const opened = await kit(link.pathname + link.search + link.hash, 390, 664);
    expect(opened.d.state().active && opened.d.view.rise === 13 && opened.d.view.size === 80 && opened.b.styleId === "lumi" && !opened.t.cams, "Shared look did not reopen");
    opened.finish();
    return "toggle, preview, Done, Escape, history, portrait, copied Lumi link, embed and reopen";
  },

  preview: async () => {
    const { w, q, b, d, t, wait, until, expect, finish } = await kit("/", 1280, 813);
    const s = () => d.state(), size = () => b.canvas.clientWidth + "x" + b.canvas.clientHeight;
    q("#gear").click(); q("#tab-interact").click(); q("#duo-preview-open").click();
    await wait(200);
    expect(s().preview && s().layout === "laptop" && size() === "669x902", "Preview did not open half-folded at 669x902, got " + size());
    expect(s().source === "segments" && s().fold === 451, "Fake segments were not used");
    q("#dp-segments").click(); expect(s().source === "middle" && s().fold === 451, "Without segments the fold should be the middle");
    q("#dp-segments").click();
    const set = v => { const a = q("#dp-angle"); a.value = v; a.dispatchEvent(new w.Event("input", { bubbles: true })); };
    const frusta = []; for (const a of [45, 105, 180]) { set(a); await wait(160); expect(s().angle === a, "Angle " + a); frusta.push(s().readout.panes[0].frustum.t.toFixed(4)); }
    expect(new Set(frusta).size === 3, "The wall frustum ignored the angle"); expect(/wall[\s\S]+floor/.test(q("#dp-readout").textContent), "Readout is missing a half");
    const pad = q("#dp-pad"), r = pad.getBoundingClientRect(); pad.setPointerCapture = () => {};
    pad.dispatchEvent(new w.PointerEvent("pointerdown", { clientX: r.right - 20, clientY: r.top + 20, pointerId: 3, buttons: 1 }));
    expect(s().aim.x > .5 && s().aim.y > .3, "Eye pad did not steer");
    const eye = mode => q(`#duopad-panel [data-duo-eye=${mode}]`);
    eye("drift").click(); const x0 = s().aim.x; await wait(500); expect(s().aim.x !== x0, "Drift is still"); eye("drag").click();
    q("[data-dp=flat]").click(); await wait(80); expect(size() === "669x902" && s().layout === "window", "Flat is wrong: " + size());
    q("#dp-turn").click(); await wait(80); expect(size() === "951x620", "Landscape is wrong: " + size());
    q("[data-dp=closed]").click(); await wait(80); expect(size() === "382x618", "Closed is wrong: " + size());
    q("#dp-style").value = "lumi"; q("#dp-style").dispatchEvent(new w.Event("change")); expect(b.styleId === "lumi", "Style picker");
    expect(t.cams === 0, "Preview asked for the camera on its own");
    expect(q("#duo-phone").hidden, "The preview has its own posture controls"); q("#duo-place").click(); expect(!q("#duoguides").hidden && q("#duoguides").parentElement.id === "duoframe", "Place guides are not on the drawn phone");
    t.face = [.5, .5, .1]; eye("camera").click(); await until(() => s().camera === "on", "Camera did nothing"); expect(t.cams === 1, "Camera asked twice");
    // The first Escape finishes placing, the second closes the preview.
    for (let i = 0; i < 2; i++) w.dispatchEvent(new w.KeyboardEvent("keydown", { key: "Escape", cancelable: true }));
    expect(!s().preview && !s().active && s().camera === "off" && q("#duopreview").hidden, "Escape did not close everything");
    await wait(80); expect(size() === "1280x813" && !q("#hud").inert, "The stage did not return"); finish();
    return "entry, three screens, angles, segments, eye pad, drift, camera only when asked, escape";
  },

  look: async () => {
    const out = [];
    for (const [width, height] of [[1280, 813], [390, 664], [320, 568]]) {
      const { w, q, d, t, wait, expect, finish } = await kit("/", width, height);
      const on = () => d.state().active, shown = s => q(s).checkVisibility(), at = `${width}: `;
      q("#gear").click(); q("#tab-look").click(); await wait(650);
      expect(shown("#look-duotoggle") && !shown("#look-duo-adjust") && !shown("#duo-options"), at + "Look should start with only the switch");
      q("#look-duotoggle").click(); await wait(60);
      expect(on() && q("#look-duo-adjust").getAttribute("aria-expanded") === "true" && shown("#duo-auto") && !shown("#duo-size"), at + "Turning it on did not open the controls");
      q("#duo-fine").click(); expect(shown("#duo-size") && shown("#duo-shift") && q("#duo-fine").getAttribute("aria-expanded") === "true", at + "Fine tune did not open");
      const panel = q("#panel").getBoundingClientRect();
      for (const el of w.document.querySelectorAll("#look-duo button,#look-duo input,#look-duo p")) {
        if (!el.offsetParent) continue;
        const r = el.getBoundingClientRect();
        expect(r.left >= panel.left - 1 && r.right <= panel.right + 1 && el.scrollWidth <= el.clientWidth + 2, at + (el.id || el.textContent) + " overflows");
        if (el.tagName !== "INPUT" && el.tagName !== "P") expect(el.offsetHeight >= 43, at + el.textContent.trim() + " is too short");
      }
      const size = q("#duo-size"); size.value = 70; size.dispatchEvent(new w.Event("input", { bubbles: true })); expect(d.view.size === 70, at + "Size did nothing");
      q("#look-duo-adjust").click(); await wait(30); expect(on() && !shown("#duo-auto"), at + "The controls did not close");
      q("#tab-interact").click(); await wait(30);
      expect(shown("#duo-size") && q("#duo-size").value === "70" && q("#duo-options").nextElementSibling.id === "duo-preview-open" && q("#duotoggle").getAttribute("aria-pressed") === "true", at + "Interact lost its controls");
      q("#duotoggle").click(); q("#tab-look").click(); await wait(30);
      expect(!on() && q("#look-duotoggle").getAttribute("aria-pressed") === "false" && !shown("#look-duo-adjust"), at + "Look did not follow Interact");
      expect(!t.cams, at + "The camera started on its own"); finish(); out.push(width);
      const link = await kit("/?duo=1", width, height);
      link.q("#gear").click(); link.q("#tab-look").click(); await link.wait(60);
      link.expect(link.q("#look-duo-adjust").offsetParent && !link.q("#duo-options").checkVisibility(), at + "A Duo link should leave the controls closed");
      link.finish();
    }
    return "switch, controls, closing, Interact and Duo links at " + out.join(", ");
  },

  sizes: async () => {
    const out = [];
    for (const [width, height, name] of [[1280, 800, "desktop"], [390, 664, "iPhone 13"], [844, 390, "iPhone 13 sideways"], [669, 902, "Duo open"], [951, 620, "Duo open sideways"], [382, 618, "Duo closed"]]) {
      const { w, q, b, d, t, wait, expect, finish } = await kit("/?duo=1", width, height, { storage: { "broski-duo": '{"posture":"folded"}' } });
      const fold = d.state().fold; expect(d.state().layout === "laptop", name + ": saved posture was ignored");
      expect(Math.abs(fold - b.canvas.clientHeight / 2) <= height * .2, name + ": fold is off");
      // Touch height estimates depend on the real screen, so check the sheet against whatever fold it chose.
      q("#gear").click(); q("#tab-interact").click(); await wait(650);
      const panel = q("#panel").getBoundingClientRect(), sheet = width < 900 && !(height <= 500 && width >= 710);
      if (sheet) expect(panel.top >= fold + 19, `${name}: the sheet is ${Math.round(panel.top - fold)} px from the fold`);
      q("#duo").scrollIntoView({ block: "start", behavior: "instant" });
      for (const el of w.document.querySelectorAll("#duo button,#duo input,#duo p")) {
        if (!el.offsetParent) continue;
        const r = el.getBoundingClientRect();
        expect(r.left >= panel.left - 1 && r.right <= panel.right + 1 && el.scrollWidth <= el.clientWidth + 2, `${name}: ${el.id || el.textContent} overflows`);
        if (el.tagName === "BUTTON") expect(r.height >= 43, `${name}: ${el.textContent.trim()} is only ${r.height} px tall`);
      }
      q("#panelclose").click(); await wait(250);
      const bar = q("#duobar>div:not([hidden])").getBoundingClientRect(), dock = q("#dock").getBoundingClientRect();
      expect(bar.left >= 0 && bar.right <= width && bar.bottom <= dock.top && bar.height > 43, `${name}: the Duo bar does not fit (${Math.round(bar.left)} to ${Math.round(bar.right)}, ${Math.round(bar.bottom)} over ${Math.round(dock.top)})`);
      q("#db-place").click(); const placer = q("#db-placing").getBoundingClientRect(); expect(placer.left >= 0 && placer.right <= width, name + ": the Place bar does not fit"); q("#db-done").click();
      if (sheet) for (const [button, tray] of [["#wheelbtn", "#tray"], ["#actbtn", "#acttray"], ["#lookbtn", "#looktray"]]) {
        q(button).click();
        await wait(450); const top = q(tray).getBoundingClientRect().top;
        expect(top >= fold + 19, `${name}: ${tray} is ${Math.round(top - fold)} px from the fold`);
      }
      q("[data-duo-posture=flat]").click(); await wait(350);
      expect(d.state().layout === "window", name + ": Flat is not Window");
      const head = b.headBox(); expect(head.x > 0 && head.x < width && head.y > 0 && head.y < height, name + ": the head is off screen");
      expect(w.document.documentElement.scrollWidth <= width, name + ": the page scrolls sideways");
      finish(); out.push(`${name} ${width}x${height}`);
    }
    return out.join(", ");
  },

  reduced: async () => {
    const { w, q, b, d, t, wait, until, expect, finish } = await kit("/?duo=1", 669, 902, { reduced: true });
    const c = b.canvas, s = () => d.state();
    c.dispatchEvent(new w.PointerEvent("pointermove", { clientX: 640, clientY: 100, pointerId: 7, pointerType: "mouse" }));
    expect(s().aim.x === 0, "Hover moved the stage with reduced motion");
    t.face = [.5, .5, .1]; q("[data-duo-eye=camera]").click(); await until(() => s().camera === "on", "Camera"); await wait(500); t.face = [.3, .5, .1]; await wait(400);
    expect(s().aim.x === 0, "The camera moved the stage with reduced motion");
    c.setPointerCapture = () => {};
    for (const [type, x] of [["pointerdown", 300], ["pointermove", 400], ["pointerup", 400]]) c.dispatchEvent(new w.PointerEvent(type, { clientX: x, clientY: 400, pointerId: 7, pointerType: "touch" }));
    expect(s().aim.x > .1, "Drag should still work"); await wait(60); expect(s().eye.x === s().aim.x, "Drag should not glide");
    q("#duo-preview-open").click(); q("[data-duo-eye=drift]").click(); await wait(100); expect(s().eyeMode === "drag" && q("[data-duo-eye=drift]").getAttribute("aria-pressed") === "false", "Drift ran");
    finish();
    return "hover, camera and drift stay still, drag still works";
  },
};

const wanted = only.length ? only : Object.keys(parts);
const jobs = wanted.flatMap(name => Array.isArray(parts[name]) ? parts[name][0].map(arg => [name, parts[name][1], arg]) : [[name, parts[name]]]);
const results = await Promise.allSettled(jobs.map(async ([, part, arg]) => {
  const tab = await bear("open", new URL("voice-licenses.txt", url).href, "--id");
  try {
    // Capturing both sides of every style can outlast one 20-second BrowserBear command.
    await bear("eval", tab, `(async () => { const kit = ${kit}; return (${part})(${JSON.stringify(arg) ?? ""}); })()
      .then(value => window.result = {value}, error => window.result = {error: String(error.stack || error)}); 1`);
    for (const end = Date.now() + 110000; Date.now() < end;) {
      await new Promise(resolve => setTimeout(resolve, 750));
      const result = JSON.parse(await bear("eval", tab, "window.result ?? null"));
      if (!result) continue;
      if (result.error) throw Error(result.error);
      return result.value;
    }
    throw Error("Duo check timed out");
  }
  finally { await bear("close", tab).catch(() => {}); }
}));
results.forEach((r, i) => console.log(r.status === "fulfilled" ? "ok   " : "FAIL ", jobs[i][0] + ":", r.status === "fulfilled" ? r.value : String(r.reason.stderr || r.reason).trim()));
if (results.some(r => r.status === "rejected")) process.exitCode = 1;
