// Run against a local preview. BrowserBear owns the test tab and leaves the clipboard alone.
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";

const origin = new URL(process.argv[2] || "http://127.0.0.1:4173");
const browser = (...args) => execFileSync("browserbear", [...args, "--profile", "agent"], {
  encoding: "utf8", timeout: 60000,
}).trim();

async function verify() {
  const check = (ok, label) => { if (!ok) throw Error(label); };
  const byId = id => document.getElementById(id);
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  for (let i = 0; i < 100 && !window.broskiPerson; i++) await wait(50);
  const scene = window.broski;
  check(scene?.styleId === "person", "People did not load");
  let copied;
  Object.defineProperty(navigator, "clipboard", {
    configurable: true, value: { writeText: async text => { copied = text; } },
  });
  const {layer, BGS} = window.broskiBg;
  layer.set(true, BGS.findIndex(b => b.id === "chroma"));
  layer.opts.chroma = {key: 1};
  byId("copy-look").click();
  await wait(0);
  check(byId("copy-look").textContent === "Copied", "Missing button confirmation");
  await wait(2150);
  check(byId("copy-look").textContent === "Copy look link", "Copy label did not reset");
  const link = new URL(copied);
  check(link.origin === location.origin && link.pathname === "/", "Wrong editor origin");
  check(!link.searchParams.has("unrelated") && link.searchParams.get("mood") === "delighted", "Unexpected URL state");
  check(link.hash === new URL(window.broskiPerson.link()).hash, "Portrait does not match its saved parameters");
  check(link.searchParams.get("b_key") === "1", "Missing blue chroma key");

  const container = document.createElement("div");
  container.style.cssText = "position:fixed;left:0;top:0;width:320px;z-index:9999";
  document.body.append(container);
  const frame = document.createElement("iframe");
  frame.src = link.href;
  frame.width = "320";
  frame.height = "640";
  container.append(frame);
  for (let i = 0; i < 100 && !frame.contentWindow.broskiPerson; i++) await wait(50);
  const editor = frame.contentWindow;
  check(editor.broskiBg.layer.num("key", 0) === 1, "Changed chroma key");
  check(editor.broski?.selectedMood === "delighted" && editor.broskiPerson?.link() === window.broskiPerson.link(), "Editable link changed");
  frame.remove();

  // Visi has its own expressions and a separate three-colour palette for each.
  const control = (doc, name) => [...doc.querySelectorAll(".visi-set label")]
    .find(label => label.firstChild.textContent === name)?.lastElementChild;
  const setVisi = (doc, name, value) => {
    const field = control(doc, name);
    field.value = value;
    field.dispatchEvent(new Event("change"));
  };
  async function checkVisi() {
    for (let i = 0; i < 100 && !scene.visi; i++) await wait(50);
    setVisi(document, "Resting mood", "docile");
    // Disdainful has no Mood button. Copy face and replies can still reach it.
    window.dispatchEvent(new CustomEvent("broski:emotion", { detail: { pad: { p: -1, a: -1, d: 1 }, feeling: scene.selectedMood } }));
    setVisi(document, "Edit colours", "disdainful");
    control(document, "Custom colours").click();
    setVisi(document, "Crown", "#123456");
    byId("copy-look").click();
    const url = new URL(copied);
    check(url.searchParams.get("v_disdainful") === "123456ea7351488c85", "Missing Visi palette");
    url.searchParams.set("v_calm", "invalid");
    frame.src = url.href;
    container.append(frame);
    for (let i = 0; i < 100 && !frame.contentWindow.broski?.visi; i++) await wait(50);
    const doc = frame.contentDocument;
    check(control(doc, "Edit colours").value === "disdainful" && control(doc, "Resting mood").value === "docile", "Visi moods changed");
    setVisi(doc, "Edit colours", "calm");
    check(!control(doc, "Custom colours").checked, "Invalid Visi palette was accepted");
    setVisi(doc, "Edit colours", "disdainful");
    check(control(doc, "Custom colours").checked && control(doc, "Crown").value === "#123456", "Visi colour changed");
    frame.remove();
  }

  // Exercise real copy handlers, then sample the WebGL output inside each iframe.
  const styles = [...document.querySelectorAll("#styles button")].map(b => b.dataset.style).concat("orb");
  for (const style of styles) {
    scene.setStyle(style);
    if (style === "sila") {
      check(!layer.on, "Sila should reveal its own chamber");
      // Explicitly restore the backdrop under test after the style switch.
      layer.set(true, BGS.findIndex(b => b.id === "chroma"));
    }
    if (style === "visi") await checkVisi();
    byId("copy-embed").click();
    container.innerHTML = copied;
    const iframe = container.querySelector("iframe");
    const url = new URL(iframe.src);
    check(url.origin === location.origin && url.pathname === "/embed.html", "Wrong embed target");
    check(url.searchParams.get("b_key") === "1", "Changed embed backdrop");
    if (style === "visi") check(url.searchParams.get("vfeel") === "disdainful" &&
      url.searchParams.get("v_disdainful") === "123456ea7351488c85", "Visi embed changed");
    check(iframe.allow.includes("camera 'none'") && iframe.allow.includes("microphone 'none'"), "Media permissions");
    await Promise.race([new Promise(resolve => iframe.onload = resolve), wait(3000)]);
    const win = iframe.contentWindow;
    const doc = win.document;
    check(doc.querySelector("#embed-error")?.hidden && !doc.querySelector("button,input,#hud"), style + " UI");
    const view = doc.getElementById("view");
    check(view.clientWidth === 320 && view.clientHeight === 400, style + " dimensions");
    const sample = doc.createElement("canvas");
    const ctx = sample.getContext("2d");
    let colors = 0;
    for (let i = 0; i < 100 && colors < 12; i++) {
      await new Promise(resolve => win.requestAnimationFrame(resolve));
      ctx.drawImage(view, 0, 0, 36, 40);
      colors = new Set(new Uint32Array(ctx.getImageData(0, 0, 36, 40).data.buffer)).size;
    }
    check(colors >= 12, style + " did not render");
    const requests = win.performance.getEntriesByType("resource").map(entry => new URL(entry.name));
    check(requests.every(r => r.origin === location.origin && !/^\/(?:api|vad)\//.test(r.pathname)), style + " network");
    iframe.remove();
  }
  Object.defineProperty(navigator, "clipboard", { value: undefined });
  byId("copy-embed").click();
  const field = byId("share-output");
  check(!field.hidden && field.value === copied && field.selectionEnd === copied.length, "Manual copy fallback");
  byId("copy-look").click();
  await wait(0);
  check(byId("copy-look").textContent === "Copy look link" &&
    !byId("share-look").querySelector("textarea").hidden, "Blocked copy showed success");
  return styles;
}

const tab = browser("open", origin.origin + "/?style=people&mood=delighted&bg=off&unrelated=1", "--id");
try {
  // One call may take 20 seconds at most. Leave the check running in the page and ask for its result.
  browser("eval", tab, "window.embedCheck = null; (" + verify.toString() + ")().then(styles => embedCheck = { styles }, error => embedCheck = { error: error.message }); 1");
  let result = null;
  for (let i = 0; i < 90 && !result; i++) {
    await new Promise(resolve => setTimeout(resolve, 1000));
    result = JSON.parse(browser("eval", tab, "JSON.stringify(window.embedCheck)"));
  }
  assert.ok(result && !result.error, result?.error ?? "Embed check did not finish");
  const { styles } = result;
  assert.equal(styles.length, 13);
  console.log("Editable link, manual copy, view-only embeds passed for " + styles.join(", "));
} finally {
  browser("close", tab);
}
