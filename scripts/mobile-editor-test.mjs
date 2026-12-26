// Run against a local build with BrowserBear. Keep the same portrait throughout.
import { execFileSync } from "node:child_process";

const origin = new URL(process.argv[2] ?? "http://127.0.0.1:5173").origin;
const bear = (...args) => execFileSync("browserbear", [...args, "--profile", "agent"], {
  encoding: "utf8", timeout: 60000,
}).trim();

async function verify(width, height) {
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  const check = (ok, message) => { if (!ok) throw Error(width + "px: " + message); };
  const frame = document.createElement("iframe");
  frame.width = width;
  frame.height = height;
  frame.src = "/?style=person";
  document.body.replaceChildren(frame);
  const win = frame.contentWindow;
  for (let i = 0; i < 150 && !win.broskiPerson; i++) await wait(80);
  check(win.broskiPerson, "People unavailable");
  const doc = win.document;
  const get = selector => doc.querySelector(selector);
  // Rows that don't apply to the hairstyle are hidden.
  const all = selector => [...doc.querySelectorAll(selector)].filter(el => !el.closest(".pc-pane>[hidden]"));
  const box = element => element.getBoundingClientRect();
  const color = element => win.getComputedStyle(element).color;
  const fits = element => element.scrollWidth <= element.clientWidth + 1;
  function checkSwitchContrast() {
    // Dark readers can lighten the label while leaving ink backgrounds black.
    // Sample the composited grays so a translucent off track counts too.
    const ctx = doc.createElement("canvas").getContext("2d");
    function contrastTerm(...colors) {
      for (const fill of colors) {
        ctx.fillStyle = fill;
        ctx.fillRect(0, 0, 1, 1);
      }
      const v = ctx.getImageData(0, 0, 1, 1).data[0] / 255;
      return (v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4) + .05;
    }
    for (const id of ["autobtn", "stillbtn"]) {
      const button = get("#" + id);
      const track = button.querySelector(".mt-sw");
      const saved = button.ariaPressed;
      const style = button.style.cssText;
      button.style.transition = "none";
      for (const [label, paper, panel] of [["#171717","#fff","#fff"], ["#ebebeb","#202020","#2b2b2b"]]) {
        button.style.color = label;
        button.style.setProperty("--paper", paper);
        for (const on of ["true", "false"]) {
          button.ariaPressed = on;
          const fill = win.getComputedStyle(track).backgroundColor;
          const rail = contrastTerm(panel, fill);
          const thumb = contrastTerm(panel, fill, win.getComputedStyle(track.firstElementChild).backgroundColor);
          for (const adjacent of [thumb, contrastTerm(panel)]) {
            check(Math.max(rail / adjacent, adjacent / rail) >= 3, id + " contrast on " + panel + " pressed=" + on);
          }
        }
      }
      button.ariaPressed = saved;
      button.style.cssText = style;
    }
  }
  const errors = [];
  win.addEventListener("error", e => errors.push(e.message));
  win.addEventListener("unhandledrejection", e => errors.push(String(e.reason)));
  if (width < 900) get("#morebtn").click();
  get("#gear").click();
  get("#tab-look").click();
  await doc.fonts.ready;
  await wait(350);
  if (width < 900 && get("#editor-width").offsetWidth) {
    get("#editor-width").dispatchEvent(new win.KeyboardEvent("keydown", { key: "Home" }));
  }
  const scroll = get(".panel-scroll");
  check(fits(get("#style-toggle")) && fits(scroll), "Style runs into Customize");
  get("#personedit").click();
  await wait(250);
  // A coil fade with a beard uses most of the hair settings.
  win.broskiPerson.set({ hair: 10, beard: 3 });
  const categories = all(".pc-tabs button");
  check(categories.length === 10 && get("#person").offsetWidth, "Missing categories");
  let sliders = 0;
  for (const tab of categories) {
    tab.click();
    check(fits(scroll) && fits(get(".pc-tabs")), tab.innerText + " overflow");
    for (const fold of all(".pc-folds summary")) check(fold.offsetHeight >= 44 && fits(fold), fold.innerText);
    if (tab.dataset.tab === "hair") {
      check(all(".pc-folds details[open]").length === 1 && get(".pc-folds .on").offsetHeight >= 44, "Hairstyle family closed");
      check(!all("[data-key=edges]").length && get(".pc-mix input").offsetHeight >= 44, "Hair settings");
    }
    for (const label of all("#person .pc-lab")) {
      check(label.offsetHeight && color(label) === color(get("#panel")) && fits(label), label.innerText);
    }
    for (const row of all(".pc-slider")) {
      const input = row.querySelector("input");
      const label = row.querySelector(".pc-lab");
      const ends = row.querySelector(".pc-ends");
      const name = input.getAttribute("aria-label");
      // offsetHeight is the layout size. The painted box can read 43.9999 at a fractional position.
      check(label.firstChild.textContent === name && input.offsetHeight >= 44, name);
      const gap = box(input).top - box(label).bottom;
      check(gap > -0.01 && gap < 4.01 && box(row).height < 100, name + " spacing");
      if (input.disabled) {
        check(label.querySelector("small")?.offsetWidth, name + " disabled reason");
      } else {
        const value = label.querySelector("output");
        check(value.offsetWidth && value.textContent.includes(input.value), name + " value");
        // Gallery uses secondary text for endpoints and ink for the live value.
        if (ends) check(ends.offsetHeight && color(ends) === "rgb(86, 86, 86)" && color(value) === color(label), name + " endpoints");
      }
      // An input can be in the DOM but behind the fixed dock or tabs.
      input.scrollIntoView({ block: "center" });
      const r = box(input);
      check(doc.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === input, name + " covered");
      sliders++;
    }
    scroll.scrollTop = scroll.scrollHeight;
    check(box(get(".pc-slot:last-child")).bottom <= box(scroll).bottom + 1, "Saved looks clipped");
  }
  check(sliders === 87, "Expected 87 People sliders, found " + sliders);
  get(".pc-done").click();
  const tabs = all("#tabs button");
  const bounds = tabs.map(box);
  check(tabs.length === 5 && fits(get("#tabs")), "Edit sections fit one row");
  for (const [i, tab] of tabs.entries()) {
    const r = bounds[i];
    check(r.width >= 44 && r.height >= 44 && fits(tab), tab.innerText + " target");
    check(!i || (r.top === bounds[0].top && r.left === bounds[i-1].right), tab.innerText + " divider");
    check(tab === doc.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2), tab.innerText + " covered");
    tab.click();
    check(tab.ariaSelected === "true" && tab.tabIndex === 0 && tabs.every((t,j) => box(t).width === bounds[j].width), tab.innerText + " selection");
    // Sample before the next frame to catch a flash on either side of the switch.
    check(tabs.every(t => !t.getAnimations().length) && win.getComputedStyle(tab).backgroundColor === "rgb(23, 23, 23)",
      tab.innerText + " should switch to solid ink immediately");
    if (tab.id === "tab-act") checkSwitchContrast();
    for (const details of all("#panel details")) details.open = true;
    check(get("#" + tab.getAttribute("aria-controls")).offsetWidth && fits(scroll), tab.innerText);
  }
  check(get("#camsmooth").offsetHeight >= 44, "Camera slider");
  for (const [key, index] of [["ArrowRight",0],["ArrowLeft",4],["Home",0],["End",4]]) {
    get("#tabs [aria-selected=true]").dispatchEvent(new win.KeyboardEvent("keydown", {key, bubbles:true}));
    check(doc.activeElement === tabs[index] && tabs[index].ariaSelected === "true", "Edit sections " + key);
  }
  await wait(100);
  check(!errors.length, errors.join(", "));
  return sliders;
}

const tab = bear("open", origin + "/docs.html", "--id");
try {
  bear("eval", tab, 'window.prior = localStorage.getItem("broski-person"); true');
  for (const [width, height] of [[320, 568], [390, 740], [440, 752], [844, 390], [1280, 800]]) {
    const count = Number(bear("eval", tab, `(${verify})(${width},${height})`));
    if (!count) throw Error("Missing editor results");
    console.log(width + "x" + height, count, "People sliders passed");
  }
} finally {
  // Let the last edit save before putting the visitor's look back.
  bear("eval", tab, 'document.body.replaceChildren(); new Promise(done => setTimeout(() => { if (prior === null) localStorage.removeItem("broski-person"); else localStorage.setItem("broski-person", prior); done(true); }, 400))');
  bear("close", tab);
}
