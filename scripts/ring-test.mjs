// Run after npm run build: node scripts/ring-test.mjs [folder]
// Checks the homepage ring in same-origin frames at phone, tablet and desktop sizes. No backend.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { readFileSync } from "node:fs";
import { promisify } from "node:util";
import { preview } from "vite";

const folder = process.argv[2] ?? "dist";
const serve = () => preview({
  configFile: false, build: { outDir: folder }, preview: { host: "127.0.0.1", port: 0 },
  plugins: [{ name: "ring-fixtures", configurePreviewServer(app) {
    app.middlewares.use((req, res, next) => {
      const url = new URL(req.url, "http://x");
      if (url.pathname === "/host") { res.setHeader("Content-Type", "text/html"); return res.end("<!doctype html><body style=margin:0>"); }
      if (/^\/assets\/index-.*\.js$/.test(url.pathname)) {
        // The film and ring skip embedded views. Only the test copy lets them run in a frame.
        const code = readFileSync(folder + url.pathname, "utf8"), open = code.replace(/window\.top!==window(?=\|\|!\["\/","\/index\.html"\])/, "false");
        assert.notEqual(open, code, "The first-visit check moved");
        res.setHeader("Content-Type", "text/javascript");
        return res.end(open);
      }
      if (/^\/ring\//.test(url.pathname) && req.headers.cookie?.includes("ring=broken")) { res.statusCode = 503; return res.end(); }
      if (url.pathname.startsWith("/ring/")) res.setHeader("Cache-Control", "no-store");
      next();
    });
  } }],
});

async function suite(w, h) {
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const passed = [], failed = [];
  const ok = (name, value, more = "") => (value ? passed : failed).push(name + (value ? "" : " " + JSON.stringify(more)));
  let frame, win, doc, $;
  async function until(test, ms = 15000) {
    for (const end = performance.now() + ms; performance.now() < end; await wait(30)) { try { if (test()) return true; } catch { /* still loading */ } }
    return false;
  }
  async function visit(path = "/", { keep = false, reduce = false } = {}) {
    if (!keep) localStorage.clear();
    // A new frame each time, so a slow load can never be mistaken for the page before it.
    frame = document.createElement("iframe");
    frame.width = w; frame.height = h; frame.style.border = 0; frame.src = path;
    document.body.replaceChildren(frame);
    if (reduce) {
      for (;;) { const c = frame.contentWindow; if (c.location.href !== "about:blank" && c.document.documentElement) break; await new Promise(r => setTimeout(r)); }
      const c = frame.contentWindow, real = c.matchMedia.bind(c);
      c.matchMedia = q => real(q.includes("prefers-reduced-motion: reduce") ? "all" : q);
    }
    await until(() => frame.contentWindow.broskiCall && frame.contentDocument.readyState === "complete", 20000);
    win = frame.contentWindow; doc = win.document; $ = s => doc.querySelector(s);
  }
  const name = () => $("#ring-name").textContent;
  const shown = () => [...doc.querySelectorAll(".ring-card")].filter(c => c.style.visibility === "visible");
  const card = () => { const c = shown().sort((a, b) => b.style.zIndex - a.style.zIndex)[0]; return Number(c?.dataset.card); };
  /** Wait until the cards hold still for eight drawn frames. Counting frames keeps this honest on a busy machine. */
  async function rested() {
    let last = "", same = 0;
    for (const end = performance.now() + 15000; same < 8 && performance.now() < end;) {
      await new Promise(r => win.requestAnimationFrame(r));
      const now = shown().map(c => c.style.transform).join();
      same = now === last ? same + 1 : 0;
      last = now;
    }
  }
  const key = (k, el = doc.activeElement ?? doc.body) => { const e = new win.KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true }); el.dispatchEvent(e); return e; };
  const track = () => $("#ring-track");
  const pointer = (type, x, el = track(), type2 = "touch") => el.dispatchEvent(new win.PointerEvent(type, { clientX: x, clientY: h / 2.4, pointerId: 7, isPrimary: true, bubbles: true, cancelable: true, button: 0, pointerType: type2 }));
  async function swipe(by, ms) {
    const from = w / 2 - by / 2, steps = Math.max(2, Math.round(ms / 12));
    pointer("pointerdown", from);
    for (let i = 1; i <= steps; i++) { await wait(ms / steps); pointer("pointermove", from + by * i / steps); }
    pointer("pointerup", from + by);
  }
  const box = el => el.getBoundingClientRect();
  const order = ["Iris", "Gloss", "Aumi", "Visi", "Imani", "Lumi", "Orrivu", "Andre", "Feelings", "Sila", "Robin", "Visor", "Baymax", "2x"];
  const N = order.length, pictureCount = N * 2 - 1; // Only Sila has no turn sheet.
  const goTo = async target => {
    key("Home"); await rested();
    for (let i = 0; i < order.indexOf(target); i++) key("ArrowRight");
    await rested();
  };

  await visit();
  ok("first visit skips the film and its poster", !$("#intro")?.open && !$("#intro video")?.poster && !$("#intro video")?.src);
  const seen = [name()].filter(Boolean);
  new win.MutationObserver(() => { if (seen.at(-1) !== name()) seen.push(name()); }).observe($("#ring-name") ?? doc.body, { childList: true, subtree: true });
  ok("first visit opens the cards directly", doc.body.classList.contains("ring-on") && !$("#ring").hidden);
  ok("the live stage rests", win.broski.covered === true);
  ok("focus lands on the ring", doc.activeElement === track(), doc.activeElement?.id);
  await until(() => seen.length >= N && name() === order[0] && card() === 0, 12000);
  await rested();
  const names = seen.filter((n, i) => n && n !== seen[i - 1]);
  ok("opening runs past everyone and lands on Iris", names.join() === [...order, order[0]].join(), names);
  const people = names.slice(0, -1).map(n => !!doc.querySelector(`[data-model="${n}"]`));
  ok("no adjacent portraits, including the wrap", people.filter(Boolean).length === 4 && people.every((p, i) => !p || !people[(i + 1) % people.length]), names);
  const files = () => win.performance.getEntriesByType("resource").filter(e => e.name.includes("/ring/")).length;
  const drawn = () => [...doc.querySelectorAll(".ring-card canvas")].every(c => c.getContext("2d").getImageData(324, 600, 1, 1).data[3] > 200);
  ok("all pictures loaded and every card drawn", await until(() => files() === pictureCount && drawn(), 9000), [files(), drawn()]);
  const cards = shown(), front = box(cards.find(c => c.dataset.card === "0")), dock = box($("#dock"));
  ok("front card, head and name fit above the dock", front.top - front.height * .2 >= 0 && front.bottom <= box($("#ring-name")).top + 4 && box($("#ring-name")).bottom <= dock.top + 1, [front.top, front.bottom, box($("#ring-name")).top, box($("#ring-name")).bottom, dock.top]);
  ok("no sideways page scroll", doc.scrollingElement.scrollWidth <= w, doc.scrollingElement.scrollWidth);
  ok("44 px targets", [$("#ring-name"), $("#ring-close")].every(b => box(b).width >= 44 && box(b).height >= 44));
  ok("neighbours show", cards.length >= 3, cards.length);

  const previous = $("#ring-prev"), next = $("#ring-next");
  ok("Gallery controls fit", [previous, next].every(b => box(b).width >= 44 && box(b).height >= 44 && box(b).left >= 0 && box(b).right <= w && box(b).bottom <= dock.top));
  previous.click(); await rested();
  ok("previous wraps without choosing", name() === order.at(-1) && $("#ring-count").textContent === N + " / " + N && win.broski.covered);
  next.click(); await rested();
  ok("next wraps to Iris", name() === order[0] && $("#ring-count").textContent === "01 / " + N);
  key("ArrowRight"); await rested(); ok("right arrow", name() === "Gloss", name());
  key("ArrowLeft"); key("ArrowLeft"); await rested(); ok("two quick left arrows", name() === "2x", name());
  key("Home"); await rested(); ok("Home", card() === 0, card());
  key("End"); await rested(); ok("End", name() === "2x", name());
  key("Home"); await rested();
  // Count the cards that go by. On a short screen a hard throw can go once around and stop near where it began.
  let threw = 0, before = card();
  const count = win.setInterval(() => { const now = card(); threw += (now - before + N) % N; before = now; }, 4);
  await swipe(-w * .3, 60); await rested(); win.clearInterval(count);
  ok("fast swipe passes several cards", threw >= 2 && threw <= N * 1.5 + 2, threw);
  key("Home"); await rested(); await swipe(-34, 40); await rested(); ok("short flick moves on", card() >= 1 && card() <= 2, card());
  key("Home"); await rested(); await swipe(w * .3, 160); await rested(); ok("swipe back wraps round", card() >= 4, card());
  key("Home"); await rested(); pointer("pointerdown", 200); pointer("pointermove", 180); pointer("pointercancel", 180); await rested(); ok("cancelled drag settles", card() === 0, card());
  const wheel = (x, y) => { const e = new win.WheelEvent("wheel", { deltaX: x, deltaY: y, bubbles: true, cancelable: true }); track().dispatchEvent(e); return e; };
  for (let i = 0; i < 24; i++) { wheel(34, 0); await wait(12); }
  await rested(); ok("trackpad swipe", card() >= 1 && card() <= 7, card());
  key("Home"); await rested(); const notch = wheel(0, 100); await wait(200); await rested(); ok("one mouse wheel notch", card() === 1 && notch.defaultPrevented, card());
  key("Home"); await rested();
  const side = doc.querySelector('.ring-card[data-card="1"]');
  pointer("pointerdown", 0, side); pointer("pointerup", 0, side); await rested();
  ok("tap a side card to bring it forward", name() === "Gloss" && doc.body.classList.contains("ring-on"), name());
  key("q"); key("1"); ok("mood shortcuts wait", $("#tray").hidden && win.broski.selectedMood !== "angry");

  const stage = win.broski.styleId;
  $("#lookbtn").click(); await wait(400);
  ok("Pick opens over the ring", !$("#looktray").hidden && doc.body.classList.contains("ring-on"));
  ok("name clears the open tray", box($("#ring-name")).bottom <= box($("#looktray")).top + 1, [box($("#ring-name")).bottom, box($("#looktray")).top]);
  ok("tray marks the front bot", $("#looktray .on").dataset.style === "broski" && $('#looktray [aria-checked="true"]').dataset.style === "broski");
  $('#looktray [data-style="visor"]').click(); await rested();
  ok("Pick turns the ring", name() === "Visor" && win.broski.styleId === stage && $("#looktray .on").dataset.style === "visor", [name(), win.broski.styleId]);
  $("#looktray .on").focus(); key("ArrowRight"); await rested(); ok("arrows in the tray", name() === "Baymax" && doc.activeElement.dataset.style === "baymax", [name(), doc.activeElement.id]);
  key("Escape", $("#looktray .on")); await wait(60); ok("Escape closes the tray first", $("#looktray").hidden && doc.body.classList.contains("ring-on"));
  track().focus(); key("Enter");
  ok("the first pick opens Edit for the front bot", await until(() => win.broski.styleId === "baymax" && !$("#panel").inert && $("#ring").hidden) && !win.broski.covered && localStorage.getItem("broski-style") === "baymax");
  ok("pictures are freed after the ring leaves", await until(() => [...doc.querySelectorAll(".ring-card canvas")].every(c => c.width === 0)));
  ok("no arrow after a pick", $("#pick-hint").hidden);
  ok("tray mark returns to the stage", $("#styles .on").dataset.style === "baymax");
  $("#panelclose").click();

  const quiet = () => $("#panel").inert && !doc.body.classList.contains("panel-open") && doc.activeElement.id === "lookbtn";
  const again = async target => { $("#lookbtn").click(); await wait(100); $("#lookcards").click(); await until(() => doc.body.classList.contains("ring-on")); await goTo(target); };
  await again("Imani"); key("Enter"); await until(() => $("#ring").hidden, 9000);
  ok("the next pick switches without Edit", quiet() && win.broskiPerson.wears("Imani"), [doc.activeElement.id]);

  await visit("/", { keep: true });
  await wait(300); ok("closed on the next visit", !$("#intro")?.open && !doc.body.classList.contains("ring-on"));
  await again("Visor"); $("#ring-name").click(); await until(() => $("#ring").hidden, 9000);
  ok("a pick after a reload stays quiet", quiet() && win.broski.styleId === "visor", [doc.activeElement.id]);
  await again("Orrivu"); $("#lookbtn").click(); await wait(100); $("#lookedit").click(); await until(() => $("#ring").hidden, 9000);
  ok("Edit in Pick still opens over the cards", !$("#panel").inert && win.broski.styleId === "orrivu");

  const robot = win.broski;
  ok("Orrivu starts with a white body and blank visor", !robot.orrivuEyes && !robot.mouthOn && robot.getColors().body === "#ffffff" && $("#orrivu-body").offsetWidth > 0);
  $("#orrivu-eyes").click();
  ok("Eyes alone", robot.orrivuEyes && !robot.mouthOn);
  $("#mouthtoggle").click(); $("#orrivu-eyes").click();
  ok("Mouth alone", !robot.orrivuEyes && robot.mouthOn);
  $("#orrivu-eyes").click();
  for (const [key, value] of [["body", "#cdab80"], ["glow", "#3bcfff"]]) {
    const input = $("#orrivu-" + key);
    input.value = value;
    input.dispatchEvent(new win.Event("input"));
  }
  const moodPick = id => $('#feelbtns [data-feeling="' + id + '"]').click();
  const line = () => $("#orrivu-glow").value;
  moodPick("curious");
  ok("Curious uses cyan without changing the saved line", line() === "#27eaff" && robot.getColors().glow === "#3bcfff");
  moodPick("angry");
  ok("Angry uses red", line() === "#ff3038");
  let link;
  Object.defineProperty(win.navigator, "clipboard", { configurable: true, value: { writeText: async text => { link = new URL(text); } } });
  $("#copy-look").click(); await wait(150);
  ok("Share mood and base color", link?.searchParams.get("line") === "mood" && link.searchParams.get("c_glow") === "3bcfff" && link.searchParams.get("mood") === "angry");
  moodPick("angry");
  ok("Deselect restores the base color", line() === "#3bcfff" && robot.selectedMood === null);
  moodPick("relieved");
  ok("Relieved uses mint", line() === "#44edac");
  moodPick("calm");
  ok("Calm restores the base color", line() === "#3bcfff");
  moodPick("excited");
  $("#orrivu-line").click();
  ok("Fixed keeps the expression", line() === "#3bcfff" && robot.selectedMood === "excited");
  $("#orrivu-line").click();
  ok("Resume colors", line() === "#ff641f");
  $("#orrivu-glow").value = "#3bcfff";
  $("#orrivu-glow").dispatchEvent(new win.Event("input"));
  ok("Editing an accent pins the custom color", !robot.orrivuMoodLine && line() === "#3bcfff");
  await visit("/", { keep: true });
  const saved = win.broski;
  ok("Fixed line survives reload", !saved.orrivuMoodLine);
  ok("Both features and colors survive reload", saved.orrivuEyes && saved.mouthOn && saved.getColors().body === "#cdab80" && saved.getColors().glow === "#3bcfff");
  $('[data-style="broski"]').click();
  ok("Clay is a Gloss finish only", !$('[data-style="clay"]') && !$("#gloss-finish").hidden);
  for (const [finish, id] of [["flat","joystick"],["clay","clay"],["glossy","broski"]]) {
    const b = $('[data-finish="' + finish + '"]');
    b.click();
    ok("Gloss finish " + finish, saved.savedStyle === id && b.ariaPressed === "true" && $('[data-style="broski"]').ariaChecked === "true");
  }
  await visit(); await goTo("Iris"); key("Enter"); await until(() => $("#ring").hidden, 9000);
  ok("choosing the default Iris counts as the first pick", !$("#panel").inert && win.broskiPerson.isOpen());
  await visit(); await wait(300); $("#ring-close").click(); await until(() => $("#ring").hidden);
  ok("closing the cards is not a pick", $("#panel").inert && !localStorage.getItem("avatar-pick-editors"));
  await visit("/", { keep: true }); await again("Lumi"); key("Enter"); await until(() => $("#ring").hidden, 9000);
  ok("the first pick can come on a later visit", !$("#panel").inert && win.broski.styleId === "lumi", localStorage.getItem("avatar-pick-editors"));
  for (const path of ["/?style=clay", "/#memory", "/?call=invite"]) { await visit(path); await wait(150); ok("closed for " + path, !doc.body.classList.contains("ring-on")); }

  await visit(); await wait(700);
  key("ArrowRight"); await rested(); ok("an arrow takes over the opening", card() !== 0 || name() !== "", card());
  await goTo("Andre");
  ok("Andre has his own card", name() === "Andre", card());
  $("#ring-name").click();
  await until(() => win.broski.styleId === "person" && $("#ring").hidden, 9000);
  const p = win.broskiPerson.get();
  ok("Andre arrives in black, with Undo", p.shirt === 2 && p.beard > 0 && win.broskiPerson.isOpen() && !$('#person [data-act="undo"]').hidden, [p.shirt, p.beard]);
  ok("People is drawn when the ring leaves", win.broski.realActive());
  $('#person [data-act="undo"]').click(); ok("Undo restores Iris", win.broskiPerson.wears("Iris"));

  await visit(); await wait(300); key("ArrowRight"); await rested();
  $("#wheelbtn").click(); await wait(100);
  ok("Moods acts on the front bot", win.broski.styleId !== "feelings" && !$("#tray").hidden && !doc.body.classList.contains("ring-on"), [win.broski.styleId, $("#tray").hidden]);

  await visit(); await wait(300); $("#ring-close").click();
  ok("Close leaves Iris on the homepage", await until(() => $("#ring").hidden) && win.broski.styleId === "person" && win.broskiPerson.wears("Iris") && !$("#pick-hint").hidden && doc.activeElement.id === "lookbtn" && !win.broski.covered, [win.broski.styleId, doc.activeElement?.id]);

  await visit("/?intro=1", { keep: true });
  if ($("#intro")) {
    ok("explicit replay opens the film", $("#intro").open);
    $("#intro-skip").click();
  }
  await until(() => doc.body.classList.contains("ring-on"));
  key("Escape");
  ok("Escape closes a replayed ring without the arrow", await until(() => $("#ring").hidden) && $("#pick-hint").hidden);

  // ---- Cards in Pick opens the ring again on the bot that is on stage.
  const cards2 = async () => { $("#lookbtn").click(); await wait(250); $("#lookcards").click(); await until(() => doc.body.classList.contains("ring-on")); };
  const wearing = () => JSON.stringify(win.broskiPerson.get());
  await visit("/?style=clay");
  $("#lookbtn").click(); await wait(400);
  const picks = [...doc.querySelectorAll("#looktray button")].filter(b => b.offsetWidth), last = box($("#lookedit")), trayBox = box($("#looktray"));
  ok("Cards is first in Pick and every bot follows", picks[0].id === "lookcards" && picks.length === 13 && picks.at(-1).id === "lookedit", picks.map(b => b.id || b.dataset.style));
  ok("Pick has two rows and an Edit button on phones, one row above", new Set(picks.map(b => Math.round(box(b).top))).size === (w <= 710 ? 3 : 1), picks.map(b => Math.round(box(b).top)));
  ok("Pick labels fit", picks.every(b => box(b).width >= 44 && box(b).height >= 44 && b.scrollWidth <= b.clientWidth + 1), picks.map(b => [b.textContent, Math.round(box(b).width), b.scrollWidth]));
  ok("Pick stays on screen above the dock", trayBox.left >= 0 && trayBox.right <= w && trayBox.top >= 0 && trayBox.bottom <= box($("#dock")).top && last.right <= trayBox.right, [trayBox.left, trayBox.right, trayBox.top]);
  $("#lookbtn").click();
  await cards2(); const first = [name()]; await rested(); first.push(name());
  ok("Cards opens on the bot you have on, with no tour", first.join() === "Gloss,Gloss" && $("#looktray").hidden && !$("#intro")?.open && win.broski.covered, first);
  ok("reopened cards are drawn", await until(() => files() === pictureCount && drawn(), 9000), [files(), drawn()]);
  key("ArrowRight"); await rested(); key("Escape");
  ok("closing keeps your bot and returns to Pick", await until(() => $("#ring").hidden) && win.broski.styleId === "clay" && doc.activeElement.id === "lookbtn" && $("#pick-hint").hidden && !win.broski.covered, [win.broski.styleId, doc.activeElement?.id]);
  await until(() => $(".ring-card canvas").width === 0);
  await cards2(); await rested(); ok("opens a second time, drawn", name() === "Gloss" && await until(drawn, 9000), name());
  await goTo("Feelings"); key("Enter");
  ok("Cards picks the front bot", await until(() => win.broski.styleId === "feelings" && $("#ring").hidden), win.broski.styleId);
  $("#panelclose").click(); await until(() => $(".ring-card canvas").width === 0);
  for (let i = 0; i < 4; i++) { await cards2(); await wait(40); key("Escape"); await wait(i % 2 ? 320 : 20); }
  await cards2(); await rested(); ok("quick open and close still ends with cards", name() === "Feelings" && await until(drawn, 9000) && !$("#ring").hidden, name());
  key("Escape"); await until(() => $("#ring").hidden);

  await visit("/?style=person"); await until(() => win.broski.realActive(), 9000);
  ok("People opens on Iris in the first tile", win.broskiPerson.wears("Iris") && $("#portrait-grid [data-model]").dataset.model === "Iris");
  await cards2(); await goTo("Imani"); key("Enter"); await until(() => $("#ring").hidden);
  ok("Imani opens her portrait", win.broskiPerson.wears("Imani"));
  const shared = win.broskiPerson.link();
  await until(() => localStorage.getItem("broski-person"));
  await visit("/?style=person", { keep: true });
  ok("a saved portrait wins over Iris", win.broskiPerson.wears("Imani"));
  await cards2(); await rested();
  ok("Cards reopens on Imani", name() === "Imani");
  await goTo("Robin"); key("Enter"); await until(() => $("#ring").hidden);
  ok("Robin is still selectable", win.broskiPerson.wears("Robin"));
  const reset = $('#person [data-act="reset"]');
  reset.click(); reset.click();
  ok("Reset returns to Iris", win.broskiPerson.wears("Iris"));
  const resetCode = new URL(win.broskiPerson.link()).hash.split("&")[0].slice(3);
  ok("Reset saves Iris before opening the shared look", await until(() => localStorage.getItem("broski-person") === resetCode));
  await visit(shared, { keep: true });
  ok("the shared portrait opens directly", win.broskiPerson.wears("Imani") && !doc.body.classList.contains("ring-on"));
  win.broskiPerson.wear("Andre", { shirt: 2 }); await cards2(); await rested();
  ok("Andre opens on his own card", name() === "Andre", card());
  key("Home"); await rested(); key("Enter"); await until(() => $("#ring").hidden, 9000);
  const iris = wearing(); ok("Iris replaces a stock portrait", win.broskiPerson.wears("Iris"));
  win.broskiPerson.set({ hairColor: 9, noseSize: 77, jaw: 12 }); const own = wearing();
  await cards2(); await rested(); const at = card(); key("Enter"); await until(() => $("#ring").hidden, 9000);
  ok("your edited look survives the first People card", own !== iris && at === 0 && wearing() === own, [at, own === iris]);
  await cards2(); await rested(); key("ArrowRight"); await rested(); key("Enter"); await until(() => win.broski.styleId === "broski" && $("#ring").hidden, 9000);
  await cards2(); await rested(); key("Home"); await rested(); key("Enter"); await until(() => win.broski.styleId === "person" && $("#ring").hidden, 9000);
  ok("it also survives a trip to another bot", wearing() === own);
  doc.body.classList.add("call-on"); $("#panelclose").click(); $("#lookbtn").click(); await wait(100); $("#lookcards").click(); await wait(100);
  ok("Cards rests during a call", $("#lookcards").disabled && !doc.body.classList.contains("ring-on")); doc.body.classList.remove("call-on");
  $("#lookbtn").click(); doc.body.classList.add("duo-preview"); $("#lookbtn").click(); await wait(100);
  ok("Cards rests under the Duo preview", $("#lookcards").disabled); doc.body.classList.remove("duo-preview");

  await visit("/", { reduce: true }); await wait(300);
  const calm = card() === 0; key("ArrowRight"); ok("reduced motion skips the opening and jumps", calm && name() === "Gloss", [card(), name()]);

  document.cookie = "ring=broken;path=/";
  await visit(); await wait(1500); key("End"); await rested(); key("Enter");
  ok("works without its pictures", await until(() => win.broski.styleId === "2x" && $("#ring").hidden));
  document.cookie = "ring=;path=/;max-age=0";
  return { passed: passed.length, failed };
}

const run = promisify(execFile);
const bear = async (...args) => (await run("browserbear", [...args, "--profile", "agent"], { timeout: 60000 })).stdout.trim();
const sizes = [[1280, 800], [390, 844], [320, 568], [844, 390], [768, 1024]];
// Each size gets its own origin and tab, so they share no storage and can run together.
async function check([w, h]) {
  const server = await serve(), size = w + " x " + h;
  let tab;
  try {
    tab = await bear("open", "http://127.0.0.1:" + server.httpServer.address().port + "/host", "--id");
    await bear("eval", tab, `window.out=null;(${suite})(${w},${h}).then(r=>window.out=r,e=>window.out={passed:0,failed:[e.stack]});1`);
    for (const end = Date.now() + 240000; Date.now() < end;) {
      await new Promise(r => setTimeout(r, 1500));
      const result = JSON.parse(await bear("eval", tab, "window.out"));
      if (!result) continue;
      console.log([size + ": " + result.passed + " passed, " + result.failed.length + " failed", ...result.failed.map(f => "  FAIL " + f)].join("\n"));
      return result.failed.length;
    }
    throw Error("No result for " + size);
  } finally { if (tab) await bear("close", tab); await server.close(); }
}
const failed = (await Promise.all(sizes.map(check))).reduce((a, b) => a + b);
process.exitCode = failed ? 1 : 0;
