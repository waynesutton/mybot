// Two real pages in a WebRTC call. Each must see the other's saved avatar and get its own back afterwards.
//   node scripts/call-look-test.mjs <preview url>
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { CUSTOM_EYE, decodePerson, defaultPerson, encodePerson, portraits } from "../src/person-params.ts";

const base = process.argv[2] ?? "http://127.0.0.1:4173/";
const zuri = { ...defaultPerson(), ...portraits.Zuri, eyeColor: CUSTOM_EYE, eyeRed: 24, eyeGreen: 208, eyeBlue: 192, lipNatural: 25 };
const darius = { ...defaultPerson(), ...portraits.Darius };
const browser = await chromium.launch({ channel: "chrome", args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", "--autoplay-policy=no-user-gesture-required"] });
const errors = [];

async function call(name, hostSetup, guestSetup, check) {
  const ctx = await browser.newContext({ viewport: { width: 900, height: 700 }, permissions: ["microphone", "camera"] });
  const open = async ({ style, person, setup }) => {
    const page = await ctx.newPage();
    page.on("pageerror", e => errors.push(name + ": " + e.message));
    // Load the way a returning visitor does: from what this browser saved.
    await page.goto(base + "voice-licenses.txt");
    await page.evaluate(([s, p]) => { localStorage.setItem("broski-style", s); if (p) localStorage.setItem("broski-person", p); else localStorage.removeItem("broski-person"); }, [style, person && encodePerson(person)]);
    await page.goto(base + "?call=local-none");
    await page.waitForFunction(() => window.broskiCall);
    await page.click("#calljoin-cancel");
    if (style === "visi") await page.waitForFunction(() => window.broski.visi);
    if (setup) await page.evaluate(setup);
    return page;
  };
  try {
    const host = await open(hostSetup), guest = await open(guestSetup);
    const room = await host.evaluate(() => window.broskiCall.startRoom({ local: true }));
    await guest.evaluate(id => window.broskiCall.joinRoom(id), room);
    for (const p of [host, guest]) await p.waitForFunction(() => window.broskiCall.state().phase === "live" && window.broskiCall.state().viewTarget === "peer", null, { timeout: 20000 });
    await check(host, guest);
    assert.equal(errors.length, 0, errors.join("; "));
    console.log("ok", name);
  } finally { await ctx.close(); }
}
const seen = p => p.evaluate(() => ({ style: window.broski.savedStyle, person: window.broski.getPerson(), colors: window.broski.getColors(), lumi: window.broski.lumiOptions, sila: window.broski.silaOptions }));
const end = async (...pages) => { await pages[0].evaluate(() => window.broskiCall.endCall()); for (const p of pages) await p.waitForFunction(() => window.broskiCall.state().phase === "idle"); };
const tint = () => { for (const [k, v] of [["headStart", "#112233"], ["headMid", "#223344"], ["body", "#334455"]]) window.broski.setColor(k, v); };

const jobs = [
  // Edits survive a reload, so an invite link opens with them. Another style, or a shared look, does not inherit them.
  async () => {
    const page = await (await browser.newContext()).newPage();
    page.on("pageerror", e => errors.push("Reload: " + e.message));
    const go = async query => { await page.goto(base + query); await page.waitForFunction(() => window.broskiCall); };
    const color = () => page.evaluate(() => window.broski.getColors().body);
    await page.goto(base + "voice-licenses.txt");
    await page.evaluate(() => localStorage.setItem("broski-style", "clay"));
    await go("?call=local-none"); const plain = await color();
    await page.evaluate(() => { const i = document.querySelector("#pickers [data-key=body]"); i.value = "#123456"; i.dispatchEvent(new Event("input")); });
    await go("?call=local-none"); assert.equal(await color(), "#123456");
    await go("?style=clay"); assert.equal(await color(), plain, "a shared look keeps its own colors");
    await go("?call=local-none");
    await page.evaluate(() => { document.querySelector("#styles [data-style=visor]").click(); document.querySelector("#styles [data-style=broski]").click(); document.querySelector("[data-finish=clay]").click(); });
    assert.equal(await color(), plain, "picking a style starts it fresh");
    await go("?call=local-none"); assert.equal(await color(), plain);
    // Feelings takes its colors from the mood, which a reload must not freeze.
    await page.evaluate(() => { document.querySelector("#styles [data-style=feelings]").click(); window.broski.setFeeling("angry"); const i = document.querySelector("#pickers [data-key=bg]"); i.value = "#abcdef"; i.dispatchEvent(new Event("input")); });
    await go("?call=local-none");
    const feelings = await page.evaluate(() => { const at = window.broski.getColors(); window.broski.setStyle("feelings"); return [at, window.broski.getColors()]; });
    assert.equal(feelings[0].bg, "#abcdef"); assert.equal(feelings[0].headStart, feelings[1].headStart); assert.equal(feelings[0].body, feelings[1].body);
    await page.evaluate(() => document.querySelector("#styles [data-style=visi]").click());
    await page.waitForFunction(() => window.broski.visi);
    const pick = i => page.evaluate(i => { const s = document.querySelector("#visi-options select"); if (i !== null) { s.selectedIndex = i; s.dispatchEvent(new Event("change", { bubbles: true })); } return s.value; }, i);
    const chosen = await pick(3);
    await go("?call=local-none"); await page.waitForFunction(() => window.broski.visi);
    assert.equal(await pick(null), chosen);
    await go("?style=visi"); await page.waitForFunction(() => window.broski.visi);
    assert.equal(await pick(null), "visitor");
    console.log("ok Reload");
  },
  () => call("People", { style: "person", person: zuri }, { style: "person", person: darius }, async (host, guest) => {
    assert.deepEqual((await seen(guest)).person, zuri);
    assert.deepEqual((await seen(host)).person, darius);
    // An edit during the call reaches the friend.
    await host.evaluate(() => { window.broskiCall.setViewTarget("me"); window.broskiPerson.set({ eyeRed: 250 }); });
    await guest.waitForFunction(() => window.broski.getPerson().eyeRed === 250);
    await host.evaluate(() => window.broskiCall.setViewTarget("peer"));
    // Trying another style and coming back keeps the portrait.
    await host.evaluate(() => window.broskiCall.setMyStyle("lumi"));
    await guest.waitForFunction(() => window.broski.styleId === "lumi");
    await host.evaluate(() => window.broskiCall.setMyStyle("person"));
    await guest.waitForFunction(() => window.broski.styleId === "person");
    assert.deepEqual((await seen(guest)).person, { ...zuri, eyeRed: 250 });
    await end(host, guest);
    assert.deepEqual((await seen(host)).person, { ...zuri, eyeRed: 250 });
    assert.deepEqual((await seen(guest)).person, darius);
    assert.equal(decodePerson(await host.evaluate(() => localStorage.getItem("broski-person"))).eyeRed, 250);
  }),
  () => call("Colors", { style: "broski", setup: tint }, { style: "broski" }, async (host, guest) => {
    const plain = await seen(host), mine = await seen(guest);
    assert.equal(mine.colors.headStart, "#112233"); assert.equal(mine.colors.body, "#334455");
    assert.notEqual(plain.colors.headStart, "#112233", "a friend's default finish must not borrow my colors");
    await end(host, guest);
    assert.equal((await seen(host)).colors.body, "#334455");
    assert.equal((await seen(guest)).colors.headStart, plain.colors.headStart);
  }),
  () => call("A People friend leaves a Lumi host's own settings alone", { style: "lumi", person: zuri, setup: () => window.broski.setLumi({ colour: "coral" }) }, { style: "person", person: darius }, async (host, guest) => {
    assert.equal((await seen(guest)).lumi.colour, "coral");
    assert.deepEqual((await seen(host)).person, darius);
    await end(host, guest);
    const after = await seen(host);
    assert.equal(after.style, "lumi"); assert.equal(after.lumi.colour, "coral");
    assert.deepEqual(after.person, zuri, "my portrait is still mine");
    assert.notEqual((await seen(guest)).lumi.colour, "coral");
  }),
  () => call("Visi", { style: "visi", setup: () => {
    const pick = [...document.querySelectorAll("#visi-options select")][0];
    pick.selectedIndex = 3; pick.onchange();
  } }, { style: "visi" }, async (host, guest) => {
    const wait = p => p.waitForFunction(() => window.broski.guestVisi && window.broski.guestVisi.length === 6);
    await wait(host); await wait(guest);
    const shot = p => p.evaluate(() => new URLSearchParams(window.broskiCall.state().peerLook).get("head"));
    const own = p => p.evaluate(() => new URLSearchParams(window.broskiCall.state().myLook).get("head"));
    assert.equal(await shot(guest), await own(host)); assert.notEqual(await own(host), await own(guest));
    if (process.argv[3]) { await guest.waitForTimeout(800); await guest.screenshot({ path: process.argv[3] + "/visi-guest-sees.png" }); await host.screenshot({ path: process.argv[3] + "/visi-host-sees.png" }); }
    await end(host, guest);
    assert.equal(await host.evaluate(() => window.broski.guestVisi === undefined), true);
  }),
];
// Two at a time. Every page drawing at once starves the others, and a call then stalls.
const results = [];
const lane = async () => { for (let job; (job = jobs.shift());) results.push(...await Promise.allSettled([job()])); };
await Promise.all([lane(), lane()]);
await browser.close();
const failed = results.filter(r => r.status === "rejected");
for (const f of failed) console.error(f.reason);
process.exit(failed.length ? 1 : 0);
