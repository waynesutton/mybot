// 1.19.0 ElevenLabs voice. Desktop + iPhone 13 emulation.
// usage: node scripts/v26-test.mjs [base] [live]
//   local (default): /api/tts is mocked with a generated WAV, so no credits are spent.
//   "live": the site's real /api/tts is used for exactly 2 short calls; the limit checks use requests that are rejected before ElevenLabs.
import { chromium, devices } from "playwright-core"; import https from "https";
const base = process.argv[2] ?? "http://localhost:4205/";
const LIVE = process.argv[3] === "live";
const SH = "/workspace/broski-3d-site-shots/v26-";
let fails = 0, passes = 0;
const ok = (name, cond, info = "") => { if (cond) passes++; else fails++; console.log((cond ? "PASS " : "FAIL ") + name + (info ? "  " + info : "")); };
const launch = () => chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required"] });

// A 2 s mono WAV: three voiced bursts at different loudness with silence between, like syllables.
function wav() {
  const sr = 24000, n = Math.floor(sr * 2.1), pcm = Buffer.alloc(44 + n * 2);
  pcm.write("RIFF", 0); pcm.writeUInt32LE(36 + n * 2, 4); pcm.write("WAVEfmt ", 8); pcm.writeUInt32LE(16, 16); pcm.writeUInt16LE(1, 20); pcm.writeUInt16LE(1, 22);
  pcm.writeUInt32LE(sr, 24); pcm.writeUInt32LE(sr * 2, 28); pcm.writeUInt16LE(2, 32); pcm.writeUInt16LE(16, 34); pcm.write("data", 36); pcm.writeUInt32LE(n * 2, 40);
  const bursts = [[0.1, 0.45, 0.32], [0.75, 1.05, 0.14], [1.3, 1.75, 0.24]];
  for (let i = 0; i < n; i++) {
    const t = i / sr; let a = 0;
    for (const [s, e, amp] of bursts) if (t >= s && t < e) a = amp * Math.sin(Math.PI * (t - s) / (e - s)) ** 0.5;
    const v = a * (Math.sin(2 * Math.PI * 190 * t) + 0.5 * Math.sin(2 * Math.PI * 380 * t) + 0.25 * Math.sin(2 * Math.PI * 760 * t)) / 1.75;
    pcm.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(v * 32767))), 44 + i * 2);
  }
  return pcm;
}
const WAV = wav();
const pearson = (a, b) => { const n = a.length; if (n < 4) return 0; const ma = a.reduce((x, y) => x + y, 0) / n, mb = b.reduce((x, y) => x + y, 0) / n; let sab = 0, saa = 0, sbb = 0; for (let i = 0; i < n; i++) { sab += (a[i] - ma) * (b[i] - mb); saa += (a[i] - ma) ** 2; sbb += (b[i] - mb) ** 2; } return saa && sbb ? sab / Math.sqrt(saa * sbb) : 0; };
const rawPost = (u, headers, body) => new Promise((res, rej) => { const q = https.request(u, { method: "POST", headers }, (r) => { let d = ""; r.on("data", (c) => (d += c)); r.on("end", () => res({ status: r.statusCode, body: d, headers: r.headers })); }); q.on("error", rej); q.end(body); });

for (const vp of ["desktop", "iphone"]) {
  const mobile = vp === "iphone";
  const b = await launch();
  const ctx = await b.newContext({ ...(mobile ? { ...devices["iPhone 13"], defaultBrowserType: undefined } : { viewport: { width: 1280, height: 800 } }) });
  // No browser speech recognition, so the ear opens its text box (the same on both viewports). Record the ear events.
  await ctx.addInitScript(() => { window.webkitSpeechRecognition = undefined; window.SpeechRecognition = undefined; window.__ear = []; window.addEventListener("broski:ear", (e) => window.__ear.push(!!e.detail.speaking)); });
  const page = await ctx.newPage(); const errs = [];
  page.on("pageerror", (e) => errs.push("pageerror: " + e.message));
  const reqs = []; let mode = "ok";
  page.on("console", (m) => { const x = m.text(); if (m.type() !== "error") return; if (x.includes("INFO:") || x.includes("TensorFlow Lite")) return; if (/Failed to load resource/.test(x) && /(429|500|502|503|ERR_FAILED)/.test(x)) return; errs.push("console: " + x); });
  if (!LIVE) await page.route("**/api/tts", async (route) => {
    const req = route.request(); reqs.push({ text: JSON.parse(req.postData() || "{}").text, origin: req.headers()["origin"] ?? null, ct: req.headers()["content-type"] });
    if (mode === "ok") return route.fulfill({ status: 200, contentType: "audio/wav", body: WAV });
    if (mode === "daily") return route.fulfill({ status: 429, contentType: "application/json", body: JSON.stringify({ error: "daily", retryAfter: 3600 }) });
    if (mode === "rate") return route.fulfill({ status: 429, contentType: "application/json", body: JSON.stringify({ error: "rate", retryAfter: 20 }) });
    if (mode === "500") return route.fulfill({ status: 502, contentType: "application/json", body: JSON.stringify({ error: "upstream" }) });
    if (mode === "garbage") return route.fulfill({ status: 200, contentType: "audio/mpeg", body: Buffer.from("not audio at all") });
    return route.abort("failed");
  });
  else { page.on("request", (r) => { if (r.url().endsWith("/api/tts")) reqs.push({ text: JSON.parse(r.postData() || "{}").text, origin: new URL(base).origin }); }); page.on("response", (r) => { if (r.url().endsWith("/api/tts")) (globalThis.__resp ??= []).push(r.status() + " " + r.headers()["content-type"]); }); }   // the browser adds Origin itself; the server accepting the call (200 audio/mpeg) is the proof
  const tap = (s) => (mobile ? page.tap(s) : page.click(s));
  const tag = (s) => vp + ": " + s;
  const V = () => page.evaluate(() => window.broskiLive.voice.state());
  const gearOpen = async () => { if (!(await page.evaluate(() => document.body.classList.contains("panel-open")))) { await tap("#gear"); await page.waitForTimeout(300); } };
  const say = async (t) => { await page.fill("#sayin", t); await page.press("#sayin", "Enter"); };
  const sampler = () => page.evaluate(() => { window.__s = []; window.__si = setInterval(() => { const v = window.broskiLive.voice.state(); window.__s.push({ open: window.broski.mouthState().open, lvl: v.level, assist: window.broski.assist }); }, 40); });
  const sampled = () => page.evaluate(() => { clearInterval(window.__si); return window.__s; });
  const waitSpoke = async (n0, ms = 25000) => { const t = Date.now(); let stable = 0, len = -1; while (Date.now() - t < ms) { const e = (await page.evaluate(() => window.__ear)).slice(n0); const done = e.includes(true) && e[e.length - 1] === false; if (done && e.length === len) { if (++stable >= 4) return true; } else stable = 0; len = e.length; await page.waitForTimeout(150); } return false; };
  const earN = () => page.evaluate(() => window.__ear.length);
  const waitIdle = async (ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms) { const sp = await page.evaluate(() => window.broskiLive.ear()); if (sp !== "speaking") { const l = await page.evaluate(() => window.broskiLive.lastReply()); if (l) return true; } await page.waitForTimeout(150); } return false; };
  const lastSrc = async () => (await V()).last;
  const reply = (t) => page.evaluate(async (x) => { window.broskiLive.__t = x; return window.broskiLive.lastReply(); }, t);

  await page.goto(base, { waitUntil: "networkidle" }); await page.waitForTimeout(900);
  ok(tag("Feelings is still the default style"), await page.evaluate(() => window.broski.styleId === "feelings"));
  let v = await V();
  ok(tag("on load: no voice request and no audio context (zero cost until Broski speaks)"), reqs.length === 0 && v.ctx === "none" && v.calls === 0, JSON.stringify(v));
  ok(tag("ElevenLabs is the default voice"), v.mode === "eleven");

  // ---- setting states ----
  await gearOpen();
  const ui = () => page.evaluate(() => ({ e: document.getElementById("voice-eleven").getAttribute("aria-pressed"), d: document.getElementById("voice-device").getAttribute("aria-pressed"), stat: document.getElementById("voicestat").textContent, eBg: getComputedStyle(document.getElementById("voice-eleven")).backgroundColor, dBg: getComputedStyle(document.getElementById("voice-device")).backgroundColor, eSh: getComputedStyle(document.getElementById("voice-eleven")).boxShadow }));
  let u = await ui();
  ok(tag("Voice setting shows ElevenLabs pressed in, Device not, and says what is sent"), u.e === "true" && u.d === "false" && /ElevenLabs/.test(u.stat) && /text of Broski's reply is sent/.test(u.stat) && u.eBg !== u.dBg && u.eSh !== "none", JSON.stringify(u));
  await page.screenshot({ path: SH + "setting-eleven-" + vp + ".png" });

  // ---- ElevenLabs reply: ear text box, request, audio, mouth ----
  await tap("#gear"); await page.waitForTimeout(250);
  await tap("#earbtn"); await page.waitForTimeout(500);
  ok(tag("ear tap unlocks sound: audio context is running"), (await V()).ctx === "running", JSON.stringify(await V()));
  await sampler();
  await say("hello broski");
  const got = await (async () => { const t = Date.now(); while (Date.now() - t < 25000) { if ((await lastSrc()) === "eleven") return true; await page.waitForTimeout(100); } return false; })();
  ok(tag("reply is spoken with the ElevenLabs voice"), got, JSON.stringify(await V()));
  await page.waitForTimeout(LIVE ? 2500 : 2600);
  await waitIdle(8000);
  const S = await sampled();
  const inPlay = S.filter((s) => s.lvl > 0.0001 || s.assist === "speaking");
  const opens = S.filter((s) => s.assist === "speaking").map((s) => s.open);
  const lv = S.filter((s) => s.assist === "speaking");
  const corr = pearson(lv.map((s) => s.lvl), lv.map((s) => s.open));
  console.log(vp, "mouth samples", lv.length, "open min/max", Math.min(...opens).toFixed(2), Math.max(...opens).toFixed(2), "corr(level, open)", corr.toFixed(2));
  ok(tag("mouth opens and closes in time with the audio loudness"), lv.length > 10 && Math.max(...opens) > 0.5 && Math.min(...opens) < 0.25 && corr > 0.4, "n " + lv.length + " min " + Math.min(...opens).toFixed(2) + " max " + Math.max(...opens).toFixed(2) + " corr " + corr.toFixed(2));
  ok(tag("request sent once with the reply text, same origin"), reqs.length === 1 && typeof reqs[0].text === "string" && reqs[0].text.length > 0 && reqs[0].text.length <= 300 && reqs[0].origin === new URL(base).origin, JSON.stringify(reqs[0]));
  const earEv = await page.evaluate(() => window.__ear);
  ok(tag("ear reports speaking true then false"), earEv.includes(true) && earEv[earEv.length - 1] === false, JSON.stringify(earEv.slice(-6)));
  await page.waitForTimeout(1200);
  ok(tag("after the audio the mouth settles and level returns to none"), (await page.evaluate(() => window.broski.mouthState().open)) < 0.3 && (await V()).level === 0 && (await page.evaluate(() => window.broski.assist)) !== "speaking");
  if (!mobile) await page.screenshot({ path: SH + "speaking-eleven-" + vp + ".png" });

  if (!LIVE) {
    // ---- fallbacks ----
    const before = reqs.length;
    mode = "daily"; { const n = await earN(); await say("tell me a joke"); await waitSpoke(n); }
    v = await V();
    ok(tag("daily limit (429): reply still spoken, with the device voice"), reqs.length === before + 1 && v.last === "device" && v.cooldownMs > 60000, JSON.stringify(v));
    await gearOpen(); u = await ui();
    ok(tag("setting explains the limit and stays on ElevenLabs"), u.e === "true" && /limit reached/.test(u.stat), u.stat);
    await page.screenshot({ path: SH + "setting-limit-" + vp + ".png" }); await tap("#gear"); await page.waitForTimeout(250);
    mode = "ok"; { const n = await earN(); await say("how are you"); await waitSpoke(n); }
    ok(tag("while cooling down it does not call the server again"), reqs.length === before + 1 && (await V()).last === "device", reqs.length + " requests");
    await gearOpen(); await tap("#voice-device"); await page.waitForTimeout(150); await tap("#voice-eleven"); await page.waitForTimeout(250); await tap("#gear"); await page.waitForTimeout(250);
    ok(tag("choosing ElevenLabs again clears the cooldown"), (await V()).cooldownMs === 0);
    { const n = await earN(); await say("thank you"); await waitSpoke(n); }
    ok(tag("and the next reply uses ElevenLabs again"), reqs.length === before + 2 && (await lastSrc()) === "eleven", reqs.length + " requests, last " + (await lastSrc()));
    for (const [m, name] of [["500", "server error (502)"], ["abort", "network failure"], ["garbage", "audio that cannot be decoded"], ["rate", "rate limit (429)"]]) {
      mode = m; const n0 = reqs.length;
      await gearOpen(); await tap("#voice-device"); await tap("#voice-eleven"); await tap("#gear"); await page.waitForTimeout(250);
      { const n = await earN(); await say("hello"); await waitSpoke(n); }
      const vv = await V();
      ok(tag(name + ": falls back to the device voice, reply still spoken"), reqs.length === n0 + 1 && vv.last === "device", JSON.stringify({ n: reqs.length - n0, last: vv.last, cool: vv.cooldownMs }));
    }
    mode = "ok";
  }

  // ---- device mode ----
  await tap("#earbtn"); await page.waitForTimeout(300);   // ear off
  await gearOpen(); await tap("#voice-device"); await page.waitForTimeout(250);
  u = await ui();
  ok(tag("Device pressed in, ElevenLabs not, and it says nothing leaves the device"), u.d === "true" && u.e === "false" && /nothing leaves this device/.test(u.stat), JSON.stringify(u));
  await page.screenshot({ path: SH + "setting-device-" + vp + ".png" });
  ok(tag("choice is saved"), (await page.evaluate(() => localStorage.getItem("broski-voice"))) === "device");
  await tap("#gear"); await page.waitForTimeout(250);
  const n1 = reqs.length;
  await tap("#earbtn"); await page.waitForTimeout(400); { const n = await earN(); await say("hello again"); await waitSpoke(n); }
  ok(tag("Device mode makes no /api/tts request"), reqs.length === n1 && (await V()).last === "device", reqs.length - n1 + " new requests");
  await tap("#earbtn"); await page.waitForTimeout(300);
  await page.reload({ waitUntil: "networkidle" }); await page.waitForTimeout(700);
  ok(tag("Device choice survives a reload"), (await V()).mode === "device");
  await gearOpen(); await tap("#voice-eleven"); await page.waitForTimeout(250);
  ok(tag("switching back to ElevenLabs works and is saved"), (await V()).mode === "eleven" && (await page.evaluate(() => localStorage.getItem("broski-voice"))) === "eleven");

  // ---- Hear Broski ----
  const n2 = reqs.length;
  await page.evaluate(() => { window.__pr = []; window.__pri = setInterval(() => window.__pr.push(document.getElementById("voicetest").getAttribute("aria-pressed")), 60); });
  await tap("#voicetest");
  await page.waitForTimeout(600);
  const pressedMid = await page.evaluate(() => document.getElementById("voicetest").getAttribute("aria-pressed"));
  const t0 = Date.now(); while (Date.now() - t0 < 12000 && (await page.evaluate(() => window.broskiLive.ear())) === "speaking") await page.waitForTimeout(150);
  await page.waitForTimeout(2800);
  const pr = await page.evaluate(() => { clearInterval(window.__pri); return window.__pr; });
  ok(tag("Hear Broski speaks the short sample, looks pressed in while playing"), reqs.length === n2 + 1 && reqs[reqs.length - 1].text === "Hi, I'm Broski. This is my voice." && pr.includes("true") && pr[pr.length - 1] === "false", JSON.stringify({ n: reqs.length - n2, pressedMid, last: pr[pr.length - 1], text: reqs[reqs.length - 1]?.text }));
  await tap("#gear"); await page.waitForTimeout(250);

  // ---- other features still work ----
  await tap("#emotebtn"); await page.waitForTimeout(500);
  ok(tag("Emote with me still opens"), await page.evaluate(() => !document.getElementById("emote").hidden));
  await tap("#em-close"); await page.waitForTimeout(300);
  for (const id of ["glow", "clay", "feelings"]) { await tap('#styles button[data-style="' + id + '"]'); await page.waitForTimeout(250); }
  ok(tag("styles still switch"), await page.evaluate(() => window.broski.styleId === "feelings"));

  if (LIVE && !mobile) {
    // limits and origin checks that are rejected before ElevenLabs is called (no credits)
    const U = new URL("/api/tts", base); const okOrigin = new URL(base).origin;
    const post = (h, body) => rawPost(U, { "content-type": "application/json", ...h }, body);
    const r1 = await post({ origin: "https://evil.example" }, JSON.stringify({ text: "hi" }));
    ok("live: a foreign origin is rejected (403)", r1.status === 403, r1.status + " " + r1.body);
    const r2 = await post({}, JSON.stringify({ text: "hi" }));
    ok("live: no Origin header is rejected (403)", r2.status === 403, r2.status + " " + r2.body);
    const r3 = await rawPost(U, { origin: okOrigin, "content-type": "text/plain" }, JSON.stringify({ text: "hi" }));
    ok("live: wrong content type is rejected (415)", r3.status === 415, r3.status + " " + r3.body);
    const r4 = await post({ origin: okOrigin }, JSON.stringify({ text: "x".repeat(301) }));
    ok("live: text over 300 characters is rejected (413)", r4.status === 413, r4.status + " " + r4.body);
    const r5 = await post({ origin: okOrigin }, JSON.stringify({ text: "   " }));
    ok("live: empty text is rejected (400)", r5.status === 400, r5.status + " " + r5.body);
    const r6 = await post({ origin: okOrigin }, "{not json");
    ok("live: bad JSON is rejected (400)", r6.status === 400, r6.status + " " + r6.body);
    const g = await new Promise((res, rej) => { const q = https.request(U, { method: "GET" }, (r) => { r.resume(); res(r.headers["content-type"] ?? ""); }); q.on("error", rej); q.end(); });
    ok("live: GET does not return audio (SPA page)", !/audio/.test(g), String(g));
    ok("live: the page real calls got 200 audio/mpeg", (globalThis.__resp ?? []).length >= 2 && globalThis.__resp.every((x) => /^200 audio\/mpeg/.test(x)), JSON.stringify(globalThis.__resp));
  }
  if (LIVE) ok(tag("live: exactly 2 real voice calls made by the page"), reqs.length === 2, reqs.length + " calls");
  ok(tag("no console errors"), errs.length === 0, errs.slice(0, 4).join(" || "));
  await b.close();
}
console.log("\n" + passes + "/" + (passes + fails) + " passed");
process.exit(fails ? 1 : 0);
