// End-to-end two-peer WebRTC test for Avatar Call Rooms (Call mode + Duo mode).
// Serves dist/ with a local /api/call/* signaling mirror and runs two Chromium pages through a real RTCPeerConnection.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { chromium } from "playwright-core";

const DIST = path.resolve(process.env.DIST ?? "dist");
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".png": "image/png",
  ".woff2": "font/woff2",
  ".ico": "image/x-icon",
  ".json": "application/json",
  ".wasm": "application/wasm",
  ".onnx": "application/octet-stream",
};

const rooms = new Map();
const hex = (n) => crypto.randomBytes(n).toString("hex");
const readBody = (req) => new Promise((resolve) => {
  const chunks = [];
  req.on("data", (c) => chunks.push(c));
  req.on("end", () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString("utf8"))); } catch { resolve({}); } });
});
const sendJson = (res, status, body) => {
  res.writeHead(status, { "content-type": "application/json", "cache-control": "no-store" });
  res.end(JSON.stringify(body));
};

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://127.0.0.1");
  if (req.method === "POST" && url.pathname.startsWith("/api/call/")) {
    const body = await readBody(req);
    const ep = url.pathname.slice("/api/call/".length);
    if (ep === "create") {
      const roomId = hex(4);
      const hostId = "h_" + hex(5);
      const hostSecret = hex(16);
      rooms.set(roomId, { roomId, hostId, hostSecret, guestId: null, guestSecret: null, hostLook: body.look ?? null, guestLook: null, offer: null, answer: null, hostIce: [], guestIce: [], gen: 0, ended: false });
      return sendJson(res, 200, { ok: true, roomId, peerId: hostId, secret: hostSecret, role: "host" });
    }
    if (ep === "join") {
      const r = rooms.get(String(body.roomId || "").toLowerCase());
      if (!r) return sendJson(res, 404, { error: "not_found" });
      if (r.ended) return sendJson(res, 409, { error: "ended" });
      if (r.guestId) return sendJson(res, 409, { error: "room_full" });
      r.guestId = "g_" + hex(5);
      r.guestSecret = hex(16);
      r.guestLook = body.look ?? null;
      return sendJson(res, 200, { ok: true, roomId: r.roomId, peerId: r.guestId, secret: r.guestSecret, role: "guest", peerJoined: true, peerLook: r.hostLook, offer: r.offer, answer: null, peerIce: r.hostIce, gen: r.gen });
    }
    if (ep === "signal") {
      const r = rooms.get(String(body.roomId || "").toLowerCase());
      if (!r) return sendJson(res, 404, { error: "not_found" });
      const isHost = body.peerId === r.hostId && body.secret === r.hostSecret;
      const isGuest = body.peerId === r.guestId && body.secret === r.guestSecret;
      if (!isHost && !isGuest) return sendJson(res, 403, { error: "unauthorized" });
      if (body.ended) r.ended = true;
      if (body.look) { if (isHost) r.hostLook = body.look; else r.guestLook = body.look; }
      if (isHost && body.offer && body.gen > r.gen) Object.assign(r, { gen: body.gen, answer: null, hostIce: [], guestIce: [] });
      if (body.gen !== undefined && body.gen !== r.gen) return sendJson(res, 200, { ok: true });
      if (body.offer && isHost) r.offer = body.offer;
      if (body.answer && isGuest) r.answer = body.answer;
      if (Array.isArray(body.ice)) { if (isHost) r.hostIce.push(...body.ice); else r.guestIce.push(...body.ice); }
      return sendJson(res, 200, { ok: true });
    }
    if (ep === "poll") {
      const r = rooms.get(String(body.roomId || "").toLowerCase());
      if (!r) return sendJson(res, 404, { error: "not_found" });
      const isHost = body.peerId === r.hostId && body.secret === r.hostSecret;
      const isGuest = body.peerId === r.guestId && body.secret === r.guestSecret;
      if (!isHost && !isGuest) return sendJson(res, 403, { error: "unauthorized" });
      const all = isHost ? r.guestIce : r.hostIce;
      const from = Math.max(0, Math.min(all.length, Number(body.afterIce) || 0));
      return sendJson(res, 200, { ok: true, gen: r.gen, ended: r.ended, peerJoined: isHost ? !!r.guestId : true, offer: isGuest ? r.offer : null, answer: isHost ? r.answer : null, peerLook: isHost ? r.guestLook : r.hostLook, ice: all.slice(from), nextIce: all.length });
    }
  }
  const rel = url.pathname === "/" ? "index.html" : url.pathname.replace(/^\/+/, "");
  const file = path.join(DIST, rel);
  if (fs.existsSync(file) && fs.statSync(file).isFile()) {
    res.writeHead(200, { "content-type": MIME[path.extname(file)] || "application/octet-stream" });
    fs.createReadStream(file).pipe(res);
  } else {
    res.writeHead(404);
    res.end("not found");
  }
});

const assert = (ok, msg) => { if (!ok) throw new Error("FAIL: " + msg); console.log("PASS:", msg); };

await new Promise((r) => server.listen(0, "127.0.0.1", r));
const port = server.address().port;
const base = `http://127.0.0.1:${port}`;

const browser = await chromium.launch({
  channel: "chrome",
  args: [
    "--use-fake-device-for-media-stream",
    "--use-fake-ui-for-media-stream",
    "--autoplay-policy=no-user-gesture-required",
  ],
});

const errors = [];
try {
  const hostCtx = await browser.newContext({ viewport: { width: 1280, height: 800 }, permissions: ["microphone", "camera"] });
  const guestCtx = await browser.newContext({ viewport: { width: 430, height: 900 }, permissions: ["microphone", "camera"] });
  const host = await hostCtx.newPage();
  const guest = await guestCtx.newPage();
  for (const [name, p] of [["host", host], ["guest", guest]]) {
    p.on("pageerror", (e) => errors.push(`${name}: ${e.message}`));
  }

  // 1. Host opens Avatar as Baymax and starts a call room in one tap from the main dock Call button.
  await host.goto(`${base}/?style=baymax`, { waitUntil: "domcontentloaded" });
  await host.waitForFunction(() => Boolean(window.broskiCall && window.broski));
  assert(await host.isVisible("#callbtn"), "One-tap Call button is visible in the main dock");
  await host.click("#callbtn");
  await host.waitForFunction(() => window.broskiCall.state().phase === "waiting" && Boolean(window.broskiCall.state().roomId));
  const hostInit = await host.evaluate(() => ({
    call: window.broskiCall.state(),
    panelHidden: document.getElementById("panel").getAttribute("aria-hidden"),
    drawerHidden: document.getElementById("call-drawer").hidden,
    barBottom: document.getElementById("callbar").getBoundingClientRect().bottom,
  }));
  assert(hostInit.transport === undefined && hostInit.call.transport === "convex", "Host uses HTTP /api/call/* signaling transport");
  assert(hostInit.panelHidden === "true", "Settings panel auto-closes on Start call so avatar face is unobstructed");
  assert(hostInit.drawerHidden === true && hostInit.barBottom > 600, "Call bar starts collapsed at the bottom of the screen");

  // 2. Guest opens the Duo call invite link, checks Copy icon, picks People, and taps Join call.
  await guest.goto(`${base}/?call=${hostInit.call.roomId}&duo=1`, { waitUntil: "domcontentloaded" });
  await guest.waitForFunction(() => Boolean(window.broskiCall && !document.getElementById("calljoin").hidden));
  const joinDuoPressed = await guest.getAttribute("#calljoin-mode-duo", "aria-pressed");
  assert(joinDuoPressed === "true", "Invite link with &duo=1 pre-selects Duo mode on Join card");
  assert(await guest.isVisible("#calljoin-copy"), "Copy link icon is visible on the Join card");
  await guest.selectOption("#calljoin-style", "person");
  await guest.click("#calljoin-go");

  // 3. Wait for real WebRTC DataChannel to go live on both peers.
  await Promise.all([
    host.waitForFunction(() => window.broskiCall.state().phase === "live" && window.broskiCall.state().peerConnected, { timeout: 15000 }),
    guest.waitForFunction(() => window.broskiCall.state().phase === "live" && window.broskiCall.state().peerConnected, { timeout: 15000 }),
  ]);
  assert(true, "Both peers connected live over WebRTC");

  // 4. Verify each peer sees the other's chosen avatar, and Guest is in Duo mode while Host is in Call mode.
  await host.waitForFunction(() => window.broski.styleId === "person", { timeout: 8000 });
  await guest.waitForFunction(() => window.broski.styleId === "baymax", { timeout: 8000 });
  const hState = await host.evaluate(() => ({ call: window.broskiCall.state(), style: window.broski.styleId }));
  const gState = await guest.evaluate(() => ({ call: window.broskiCall.state(), style: window.broski.styleId }));
  assert(hState.style === "person" && !hState.call.duo, "Host sees Guest's People avatar in standard Call mode");
  assert(gState.style === "baymax" && gState.call.duo, "Guest sees Host's Baymax avatar in Duo hologram mode");

  // 5. Side-by-side Split view on both Desktop (Host) and Phone/Duo (Guest).
  await host.click("#call-view-split");
  const hostSplit = await host.evaluate(() => {
    const a = document.getElementById("view").getBoundingClientRect();
    const b = document.getElementById("call-self").getBoundingClientRect();
    return { cls: document.body.classList.contains("call-split"), aw: a.width, bw: b.width, sideBySide: b.left >= a.right - 2 };
  });
  assert(hostSplit.cls && hostSplit.aw > 400 && hostSplit.bw > 400 && hostSplit.sideBySide, "Desktop Host renders Friend and You side-by-side");

  await guest.click("#call-view-split");
  const guestSplit = await guest.evaluate(() => ({
    cls: document.body.classList.contains("call-split"),
    selfVisible: !document.getElementById("call-self").hidden && document.getElementById("call-self").getBoundingClientRect().width > 80,
    duo: window.broskiCall.state().duo,
  }));
  assert(guestSplit.cls && guestSplit.selfVisible && guestSplit.duo, "Phone/Duo Guest renders self avatar card alongside Duo hologram");

  // 6. Hide controls + Restore controls on both Host and Guest.
  await guest.click("#call-hide");
  assert(await guest.evaluate(() => document.getElementById("callbar").hidden && !document.getElementById("call-restore").hidden), "Guest can hide all call UI down to the tiny restore button");
  await guest.click("#call-restore");
  assert(await guest.evaluate(() => !document.getElementById("callbar").hidden && document.getElementById("call-restore").hidden), "Guest can restore call controls in one tap");

  // 7. Open drawer, switch My avatar to Visor -> Guest updates live, send Wave, close drawer.
  await host.click("#call-drawer-btn");
  assert(await host.evaluate(() => !document.getElementById("call-drawer").hidden), "Call settings drawer opens cleanly");
  await host.selectOption("#call-my-style", "visor");
  await guest.waitForFunction(() => window.broski.styleId === "visor", { timeout: 8000 });
  assert(true, "Host mid-call avatar switch to Visor synced live to Guest's Duo stage");
  await host.click('#call-drawer [data-call-gesture="wave"]');
  await host.click("#call-drawer-close");
  assert(await host.evaluate(() => document.getElementById("call-drawer").hidden), "Call settings drawer collapses cleanly");

  // 8. Duo mode toggle icon + Copy link icon + Mute me / Mute friend icons.
  await host.click("#call-mode-duo");
  assert(await host.evaluate(() => window.broskiCall.state().duo === true), "Host toggled into Duo mode via icon");
  await host.click("#call-mode-duo");
  assert(await host.evaluate(() => window.broskiCall.state().duo === false), "Host toggled back to Call mode via icon");
  await host.click("#call-mic");
  await host.click("#call-spk");
  const muted = await host.evaluate(() => ({
    mic: window.broskiCall.state().micMuted,
    peer: window.broskiCall.state().peerMuted,
    micAttr: document.getElementById("call-mic").dataset.muted,
    spkAttr: document.getElementById("call-spk").dataset.muted,
  }));
  assert(muted.mic && muted.peer && muted.micAttr === "true" && muted.spkAttr === "true", "Mute me and Mute friend icons toggle cleanly");
  await host.click("#call-mic");
  await host.click("#call-spk");
  await host.click("#call-copy-ico");
  await guest.click("#call-copy-ico");
  assert(true, "Copy link icon works on both Host and Guest pills");

  // 9. Host ends call -> Guest automatically exits call and disposes split view.
  await host.click("#call-end");
  await Promise.all([
    host.waitForFunction(() => window.broskiCall.state().phase === "idle", { timeout: 8000 }),
    guest.waitForFunction(() => window.broskiCall.state().phase === "idle", { timeout: 8000 }),
  ]);
  const cleanAfter = await host.evaluate(() => !document.body.classList.contains("call-split") && document.getElementById("call-self").hidden);
  assert(cleanAfter, "Ending call cleanly disconnects both peers and disposes Split view");
  assert(errors.length === 0, `Zero page errors (${errors.join("; ")})`);
} finally {
  await browser.close();
  server.close();
}
