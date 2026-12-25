// BrowserBear on a local preview. The microphone is silent and chat and speech stay offline.
import { execFileSync } from "node:child_process";

const url = new URL(process.argv[2] ?? "http://127.0.0.1:4173/");
if (!["localhost", "127.0.0.1"].includes(url.hostname)) throw Error("Local preview only");
const bear = (...args) => execFileSync("browserbear", [...args, "--profile", "agent"], { encoding: "utf8" }).trim();
const tab = bear("open", new URL("/docs.html", url).href, "--id");

async function setup() {
  const phone = document.createElement("iframe");
  phone.id = "phone";
  phone.width = 440;
  phone.height = 956;
  phone.style.cssText = "display:block;border:0;transform-origin:top left";
  phone.style.transform = "scale(" + Math.min(1, innerHeight / 956) + ")";
  phone.src = "/?style=person";
  document.body.replaceChildren(phone);
  document.body.style.cssText = "margin:0;padding:0";
  const w = phone.contentWindow;
  for (let i = 0; i < 200 && !w.__personReal?.ready; i++) await new Promise(r => setTimeout(r, 60));
  w.document.querySelector("[data-portrait=Imani]").click();
  w.navigator.mediaDevices.getUserMedia = async () => new w.AudioContext().createMediaStreamDestination().stream;
  w.broskiLive.voice.wants = () => false;
  w.broskiLive.voice.fallback = false;
  const fetch = w.fetch.bind(w);
  w.fetch = (url, init) => String(url).startsWith("/api/") ? Promise.resolve(w.Response.json({})) : fetch(url, init);
}

async function verify() {
  const phone = document.getElementById("phone"), w = phone.contentWindow, doc = w.document;
  const get = id => doc.getElementById(id);
  const check = (ok, reason) => { if (!ok) throw Error(reason); };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const viewport = w.visualViewport, scene = w.broski, live = w.broskiLive;
  const camera = JSON.stringify(scene.talkView());
  const question = "What color shirt do you have on?";
  const input = get("sayin");
  for (let i = 0; i < 200 && get("livemute").hidden; i++) await wait(60);
  check(!get("livemute").hidden, "Start hands-free Talk");
  get("livekb").click();
  function type(text) {
    input.focus({ preventScroll: true });
    input.value = text;
    input.dispatchEvent(new w.Event("input", { bubbles: true }));
  }
  // Safari may pan without sending a second resize, including all the way to the bottom.
  async function keyboard(height, offsetTop, event = "resize") {
    Object.defineProperties(viewport, {
      height: { value: height, configurable: true },
      offsetTop: { value: offsetTop, configurable: true },
    });
    viewport.dispatchEvent(new w.Event(event));
    await wait(100);
  }
  function visible(label) {
    const area = scene.frameRegion, bar = get("livebar").getBoundingClientRect();
    const top = viewport.offsetTop, bottom = top + viewport.height;
    check(area && area.top >= top && area.bottom - area.top >= 59, label + " face outside viewport");
    check(area.bottom <= bar.top || (scene.sideInset > 0 && scene.sideInset >= w.innerWidth - bar.left), label + " face behind controls");
    check(bar.top >= top && bar.bottom <= bottom && !get("dock").offsetHeight, label + " bar outside viewport");
    for (const id of ["endchat", "livemute", "sayin", "sayclose"]) check(get(id).offsetWidth, label + " missing " + id);
    check(doc.querySelector(".say-send").offsetWidth && !get("saybox").hidden, label + " missing Send");
  }
  type(question);
  for (const [width, height, open, safe] of [[440,956,541,62], [390,844,438,47], [320,568,270,0], [844,390,177,0]]) {
    phone.width = width;
    phone.height = height;
    doc.documentElement.style.setProperty("--safe-t", safe + "px");
    const pan = height - open;
    await keyboard(open, 0);
    visible(width + " resize");
    await keyboard(open, pan / 2, "scroll");
    visible(width + " partial pan");
    await keyboard(open, pan, "scroll");
    visible(width + " full pan");
    check(input.value === question && !get("livetext").offsetHeight, "Draft missing or duplicated");
    get("saybox").requestSubmit();
    await wait(180);
    check(!live.lastChatBody() && live.lastReply() === "My shirt is red.", "Answer did not come from the current shirt");
    check(get("livetext").textContent === live.lastReply() && get("livetext").offsetHeight, "Missing caption");
    visible(width + " reply");
    check(get("livestop").offsetWidth, "Missing Stop");
    get("livestop").click();
    check(live.earOn() && live.phase() !== "speaking", "Stop should leave Talk open");
    type(question);
  }
  await keyboard(390, 0);
  check(get("dock").offsetHeight && !doc.body.matches(".kb-open,.talk-compact"), "Dismiss keyboard");
  check(JSON.stringify(scene.talkView()) === camera && input.value === question, "Camera or draft changed");
  phone.width = 1280;
  phone.height = 800;
  await keyboard(800, 0);
  check(get("dock").offsetHeight && get("livetext").offsetHeight, "Desktop layout");
  phone.width = 440;
  phone.height = 956;
  await keyboard(541, 415);
  visible("reopen");
  get("endchat").click();
  check(!live.earOn() && get("saybox").hidden && !doc.body.matches(".chat-on,.say-on,.kb-open,.talk-compact"), "End chat");
  return "Talk passed at 440, 390, 320 and 844 px, including partial and full pans, local red shirt reply, Stop, restore and desktop";
}

try {
  bear("eval", tab, "(" + setup + ")()");
  bear("click", tab, "--css", "#livemic");
  console.log(bear("eval", tab, "(" + verify + ")()"));
} finally {
  bear("close", tab);
}
