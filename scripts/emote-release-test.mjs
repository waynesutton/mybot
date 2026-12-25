// node scripts/emote-release-test.mjs http://127.0.0.1:45878/
// Inspect a real app frame with BrowserBear. No mic, camera or conversation requests.
import { setTimeout as sleep } from "node:timers/promises";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";

const origin = new URL(process.argv[2] || "http://127.0.0.1:45878/");
if (!["localhost", "127.0.0.1"].includes(origin.hostname)) throw Error("Use a local preview");
const bear = (...args) => execFileSync("browserbear", [...args, "--profile", "agent"], { encoding: "utf8", timeout: 45000 }).trim();

async function checkEmotes(phone) {
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  const find = selector => document.querySelector(selector);
  const b = window.broski, tray = find("#tray"), act = find("#acttray");
  const quick = find("#quickacts [data-gesture=angry]");
  const held = () => b.activeGestures().includes("angry");
  const face = () => b.faceState().id;
  const pressed = () => quick.matches(".press,.sel,.playing,[aria-pressed=true]");
  const key = (key, repeat = false) => document.body.dispatchEvent(new KeyboardEvent("keydown", {key,repeat,bubbles:true}));
  const check = (name, condition) => { if (!condition) throw Error(name); count++; };
  let count = 0;

  // Look and Moods share a toggle state. Calm is a real mood too.
  const moods = {calm:"calm", warm:"warm", listening:"listen", curious:"curious", thinking:"think",
    unsure:"unsure", delighted:"joy", startled:"surprise", angry:"anger", deflated:"sad",
    stern:"stern", furious:"furious", scream:"scream", skeptical:"skeptical", afraid:"afraid", bashful:"bashful", flirty:"flirty", smitten:"smitten", cry:"cry", softSmile:"softSmile", smirk:"smirk", amazed:"amazed", indignant:"indignant",
    confused:"confused", sleepy:"sleepy", excited:"excited", bored:"bored", laughing:"laughing", proud:"proud", relieved:"relieved", worried:"worried", disgusted:"disgusted", unimpressed:"unimpressed",
    realHappy:"realHappy", happyPlus:"happyPlus"};
  const rows = [find("#feelbtns"),find("#wheelstrip")];
  const selectedMood = mood => b.selectedMood===mood && rows.every((row,i) =>
    row.children.length===Object.keys(moods).length && [...row.children].every(btn => {
      const on = mood===btn.dataset.feeling;
      return btn.getAttribute("aria-pressed")===String(on) && btn.classList.contains(i ? "sel" : "on")===on;
    }));
  const panel = () => {
    if (phone) find("#morebtn").click();
    find("#gear").click();
    find("#tab-look").click();
  };
  const trayReady = menu => Promise.all(menu.getAnimations().map(animation => animation.finished));
  const openMoods = () => find("#wheelbtn").click();
  const openAct = () => find("#actbtn").click();
  check("Separate dock labels", find("#wheelbtn").textContent.trim()==="Moods" && find("#actbtn").textContent.trim()==="Act");
  check("Each command has one dock location", !tray.querySelector("[data-gesture]") && !act.querySelector("[data-feeling]") &&
    new Set([...act.querySelectorAll("[data-gesture]")].map(b=>b.dataset.gesture)).size===act.querySelectorAll("[data-gesture]").length);
  b.setFeeling(null);
  for (const [i,row] of rows.entries()) {
    if (i) openMoods(); else panel();
    check(row.id+" is available", row.offsetWidth>0);
    const labels = [...row.children].map(button => button.textContent.trim());
    check(row.id+" sorted by label", labels.every((label, index) =>
      !index || labels[index - 1].localeCompare(label, "en") < 0));
    const toggle = find("#mood-toggle");
    const collapsed = !i && toggle.getAttribute("aria-expanded") === "false";
    if (collapsed) toggle.click();
    const first = row.firstElementChild.getBoundingClientRect();
    check(row.id+" equal cells including the last row", [...row.children].every(button => {
      const rect = button.getBoundingClientRect();
      return Math.abs(rect.width-first.width)<.1 && Math.abs(rect.height-first.height)<.1 &&
        button.scrollWidth<=button.clientWidth+1 && button.scrollHeight<=button.clientHeight+1;
    }));
    if (collapsed) toggle.click();
    for (const [mood,expression] of Object.entries(moods)) {
      const button = row.querySelector("[data-feeling="+mood+"]");
      button.click();
      check(row.id+" selects "+mood, selectedMood(mood) && face()===expression);
      button.click();
      check(row.id+" clears "+mood, selectedMood(null) && face()==="neutral");
    }
    find(i ? "#trayclose" : "#panelclose").click();
  }
  panel();
  find("#feelbtns [data-feeling=startled]").click();
  openMoods();
  find("#wheelstrip [data-feeling=startled]").click();
  check("Switching surfaces can clear Startled", selectedMood(null) && face()==="neutral");
  find("#trayclose").click();

  // Reset framing without resetting the current look or any saved slots.
  // Edit → Camera view → Full and a double tap are the two ways back.
  check("No Reset view button on the stage", !find("#fitview"));
  const full = find(".pc-focus [data-focus=full]"), dock = find("#dock");
  const doubleTap = () => {
    const c = b.canvas, r = c.getBoundingClientRect();
    c.setPointerCapture = () => {};
    try {
      for (let i = 0; i < 2; i++) for (const type of ["down","up"]) c.dispatchEvent(new PointerEvent("pointer"+type,
        {pointerType:"touch",pointerId:81,clientX:r.left+r.width/2,clientY:r.top+r.height*.3,bubbles:true}));
    } finally { delete c.setPointerCapture; }
  };
  const centered = () => {
    const c = b.cameraState();
    return c.yaw===0 && c.pitch===.06 && c.dist===5.2 && b.focusId==="full" && !b.canRecenter;
  };
  panel();
  find("#personedit").click();
  await wait(350);
  const scroll = find(".panel-scroll"), pane = find(".pc-pane");
  const inPanel = el => {
    const r = el.getBoundingClientRect(), box = scroll.getBoundingClientRect();
    return r.top >= box.top-1 && r.bottom <= box.bottom+1;
  };
  check("Editor hands vertical scrolling to the panel", getComputedStyle(pane).overflowY==="visible" &&
    getComputedStyle(pane).overscrollBehaviorY==="auto" && !scroll.inert);
  scroll.scrollTop = scroll.scrollHeight;
  check("Panel reaches saved looks", scroll.scrollTop>0 && inPanel(find(".pc-slots .pc-slot:last-child")));
  scroll.scrollTop = 0;
  check("Panel returns to camera controls", inPanel(find(".pc-focus")));
  const person = window.broskiPerson;
  person.set({hair:3,hairColor:5,glasses:4,frame:0});
  const empty = person.slots().indexOf(null);
  if (empty!==-1) find('.pc-slot button[data-op=save][data-slot="'+empty+'"]').click();
  await wait(350); // Let the editor persist its current look.
  check("Custom People look saved", person.slots().some(Boolean) && localStorage.getItem("broski-person"));
  const appearance = () => JSON.stringify([b.styleId,b.getPerson(),person.slots(),localStorage.getItem("broski-person")]);
  const before = appearance();
  const focusOn = id => b.focusId===id && find(".pc-focus [aria-checked=true]").dataset.focus===id;
  if (phone) for (const tab of find(".pc-tabs").children) {
    tab.click();
    check("Editing "+tab.dataset.tab+" keeps full framing", centered() && focusOn("full"));
  }
  const mouth = find(".pc-focus [data-focus=mouth]");
  mouth.click();
  check("Mouth zooms in", focusOn("mouth") && b.canRecenter && b.cameraState().dist<5.2);
  // Exercise the actual projection with the sheet open. The old auto-fit
  // silently undid each pinch even though the camera distance changed.
  {
    // Measure from a settled frame even when the portrait renders slowly.
    const settleZoom = async () => {
      for (let i=0;i<60;i++) {
        await wait(50);
        if (Math.abs(b.cameraNow().dist/b.cameraState().dist-1)<.002) return;
      }
      throw Error("Camera zoom did not settle");
    };
    await settleZoom();
    const c = b.canvas, rect = c.getBoundingClientRect();
    const x = rect.left + b.anchor.x * rect.width / c.width;
    const y = rect.top + (phone ? rect.height*.2 : rect.height*.5);
    const unit = b.anchor.unit;
    const touch = (event, id, dx) => c.dispatchEvent(new PointerEvent("pointer"+event,
      {pointerType:"touch",pointerId:id,clientX:x+dx,clientY:y,bubbles:true}));
    c.setPointerCapture = () => {};
    try {
      touch("down",71,-35); touch("down",72,35);
      touch("move",71,-60); touch("move",72,80);
      touch("up",71,-60); touch("move",72,96); touch("up",72,96);
    } finally { delete c.setPointerCapture; }
    await settleZoom();
    check("Two-finger pinch doubles visible size", Math.abs(b.anchor.unit/unit-2)<.05);
    check("Pinch follows the midpoint without stray orbit", Math.abs(rect.left+b.anchor.x*rect.width/c.width-x-10)<3 &&
      b.cameraState().yaw===0 && b.cameraState().pitch===-.02);
    c.dispatchEvent(new WheelEvent("wheel",{clientX:x,clientY:y,deltaY:-1800,cancelable:true}));
    await settleZoom();
    check("Close inspection with the panel open", Math.abs(5.2/b.cameraNow().dist-16)<.2 &&
      b.realActive() && b.gl.getError()===0);
  }
  mouth.click();
  check("Second tap restores Full", centered() && focusOn("full"));
  mouth.click();
  full.click();
  check("Full resets with the editor open", centered() && focusOn("full") && !find("#person").hidden);
  find("#panelclose").click();
  await wait(300);
  find("#dockhide").click();
  b.orbit(180,-60);
  check("Orbit works with the dock hidden", dock.hidden && b.canRecenter && b.cameraState().yaw!==0);
  doubleTap();
  check("Double tap recenters with the dock hidden", dock.hidden && centered());
  find("#dockshow").click();
  b.zoom(.5);
  check("Zoom moves the view", b.canRecenter && b.cameraState().dist<5.2);
  b.zoom(.05);
  check("Full view also reaches close-up range", Math.abs(5.2/b.cameraState().dist-16)<.01);
  doubleTap();
  check("Double tap undoes zoom", centered());

  if (phone) {
    const vp = window.visualViewport;
    const resize = scale => {
      for (const [key,value] of Object.entries({scale,offsetLeft:77,offsetTop:93}))
        Object.defineProperty(vp,key,{configurable:true,value});
      vp.dispatchEvent(new Event("resize"));
    };
    try {
      resize(2);
      check("Page pinch is noticed", document.body.classList.contains("page-zoom"));
      doubleTap();
      const bar = dock.getBoundingClientRect();
      check("Fitted dock inside the pinched viewport", centered() && !dock.hidden && document.body.classList.contains("fit-page") &&
        bar.left>=77 && bar.right<=77+innerWidth/2 && bar.top>=93 && bar.bottom<=93+innerHeight/2);
      resize(1.5);
      check("Another pinch restores native zoom", !document.body.classList.contains("fit-page"));
      doubleTap();
    } finally {
      for (const key of ["scale","offsetLeft","offsetTop"]) delete vp[key];
      vp.dispatchEvent(new Event("resize"));
    }
    check("Unzoom removes page compensation", centered() && !document.body.matches(".page-zoom,.fit-page") && getComputedStyle(document.body).transform==="none");
  }
  check("Framing leaves People and saved looks intact", appearance()===before);

  b.setFeeling("warm");
  openAct();
  check("Scowl has a separate name and shortcut", quick.textContent==="Scowl" && quick.getAttribute("aria-keyshortcuts")==="3");
  quick.click();
  await wait(300);
  check("Scowl is active", held() && pressed() && face()==="anger" && b.faceState().brow > .5);
  check("No permanent mood change", b.feeling==="warm" && find("#wheelstrip .sel")?.dataset.feeling==="warm");
  check("Act shows the selected mood", !act.hidden && tray.hidden && find("#act-mood").textContent.includes("Warm"));
  await wait(1600);
  check("Button and face release", !pressed() && !held() && face()==="warm");
  // The gesture expires on the clock. The brow eases back on rendered frames.
  for (let i=0;i<20 && b.faceState().brow>=.1;i++) await wait(50);
  check("The brow returns to Warm", b.faceState().brow < .1);

  find("#acttray [data-gesture=sway]").click();
  openMoods();
  const stop = find("#tray .stop-action");
  check("Sway continues under Moods", !stop.hidden && stop.textContent==="Stop Sway" && act.hidden && !tray.hidden);
  stop.click();
  check("Stop leaves the mood alone", stop.hidden && selectedMood("warm") && !b.activeGestures(false).length);
  openAct();
  find("#acttray [data-gesture=sleep]").click();
  find("#acttray [data-gesture=headBob]").click();
  check("Head bob takes over from sleep", !b.isAsleep() && b.activeGestures(false).join()==="headBob");
  openMoods();
  find("#wheelstrip [data-feeling=cry]").click();
  check("Choosing Cry stops the loop", selectedMood("cry") && stop.hidden && !b.activeGestures(false).length);

  if (phone) {
    // Exercise Safari-sized viewports, including a changing bottom inset.
    for (const [width,height,top=0,bottom=0,side=0] of [
      [430,823],[390,740,47,34],[375,667],[320,568],
      [568,320],[667,375],[844,390,0,21,47],[390,844],
    ]) {
      frameElement.width = width;
      frameElement.height = height;
      const style = document.documentElement.style;
      for (const [key,value] of Object.entries({t:top,b:bottom,l:side,r:side})) style.setProperty("--safe-"+key,value+"px");
      await wait(450);
      window.scrollTo(0,117);
      const label = width+"×"+height+" ";
      check(label+"footer stays clear", scrollY===0 && !find("#below") && document.documentElement.scrollHeight===innerHeight && find("#stage").offsetHeight===innerHeight);
      for (const [menu,trigger,selector,total] of [[act,openAct,"[data-gesture]",b.styleId==="person"?24:18],[tray,openMoods,"[data-feeling]",Object.keys(moods).length]]) {
        if (menu.hidden) trigger();
        await wait(480);
        await trayReady(menu);
        const box = menu.getBoundingClientRect(), dock = find("#dock").getBoundingClientRect();
        check(label+menu.id+" safe dock", box.bottom<=dock.top && dock.bottom<=innerHeight-bottom+1);
        // After rotation the portrait eases into the space above or beside the tray.
        const visible = () => {
          const head = b.headBox();
          return head.y-head.ry>=top && (width>height ? head.x+head.rx<box.left : head.y+head.ry<box.top);
        };
        for (let i=0;i<24 && !visible();i++) await wait(50);
        check(label+menu.id+" portrait visible", visible());
        if (menu===act) {
          b.setFeeling("delighted");
          find("#quickacts [data-gesture=lookAround]").click();
          const close = find("#actclose");
          check(label+" long labels fit", close.offsetWidth>=44 && close.offsetHeight>=44 &&
            find("#act-mood").offsetWidth && menu.scrollWidth<=menu.clientWidth+1);
          find("#acttray .stop-action").click();
        }
        const tiles = [...menu.querySelectorAll(selector)].filter(b=>b.offsetWidth);
        check(label+menu.id+" complete", tiles.length===total && menu.scrollWidth<=menu.clientWidth+1);
        for (const button of tiles) {
          button.scrollIntoView({block:"nearest"});
          const r = button.getBoundingClientRect();
          check(label+menu.id+" "+button.innerText, r.width>=44 && r.height>=44 &&
            r.left>=box.left && r.right<=box.right && r.top>=box.top && r.bottom<=box.bottom &&
            button.scrollWidth<=button.clientWidth+1 && button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)));
        }
      }
    }
  }

  b.setFeeling("deflated");
  const selected = find("#wheelstrip .sel");
  const chip = selected.getBoundingClientRect(), row = find("#wheelstrip").getBoundingClientRect();
  check("External mood updates the open tray", selected.dataset.feeling==="deflated" && selected.getAttribute("aria-pressed")==="true");
  check("Selected mood is in view", chip.left>=row.left-1 && chip.right<=row.right+1);
  b.setFeeling("warm");

  openAct();
  quick.click();
  quick.click();
  check("Second tap releases immediately", !held() && face()==="warm");
  quick.click();
  find("#quickacts [data-gesture=smile]").click();
  check("Next gesture replaces Angry", !held() && b.activeGestures().includes("smile"));
  find("#quickacts [data-gesture=nod]").click();
  openMoods();
  find("#wheelstrip [data-feeling=curious]").click();
  check("Mood choice wins", !b.activeGestures(false).length && b.feeling==="curious" && face()==="curious");
  openAct();
  quick.click();
  find("#actclose").click();
  check("Close releases Scowl", act.hidden && !held() && face()==="curious");

  // Synthetic pointers are not registered with the OS, so stub acquisition only.
  let wheel = find("#wheelbtn");
  wheel.setPointerCapture = () => {};
  const drag = (type, point) => wheel.dispatchEvent(new PointerEvent(type, {
    pointerType: "touch", pointerId: 80, isPrimary: true, ...point,
  }));
  drag("pointerdown");
  await trayReady(tray);
  const warm = find("#wheelstrip [data-feeling=warm]");
  const rect = warm.getBoundingClientRect();
  drag("pointermove", {clientX: rect.left + rect.width / 2, clientY: rect.top + rect.height / 2});
  check("Drag highlights mood", warm.matches(".hot"));
  drag("pointercancel");
  check("Cancelled drag clears highlight without picking a mood", !find("#tray .hot") && b.feeling==="curious");
  delete wheel.setPointerCapture;
  find("#trayclose").click();
  wheel = find("#actbtn");
  wheel.setPointerCapture = () => {};
  drag("pointerdown");
  await trayReady(act);
  const sway = find("#acttray [data-gesture=sway]").getBoundingClientRect();
  const point = {clientX:sway.x+sway.width/2,clientY:sway.y+sway.height/2};
  drag("pointermove",point);
  drag("pointerup",point);
  delete wheel.setPointerCapture;
  check("Drag from Act plays Sway once", b.activeGestures(false).join()==="sway" && !find("#acttray .hot"));
  find("#acttray .stop-action").click();
  find("#actclose").click();
  key("q");
  check("Q opens the full mood list", !tray.hidden && find("#wheelstrip [data-feeling=cry]").offsetWidth>0);
  key("q");

  key("3");
  key("3", true);
  check("Key 3 ignores autorepeat and leaves tray closed", held() && tray.hidden);
  window.dispatchEvent(new Event("blur"));
  check("Blur cancels the emote", !held());
  key("3");
  Object.defineProperty(document,"hidden",{configurable:true,value:true});
  document.dispatchEvent(new Event("visibilitychange"));
  delete document.hidden;
  document.dispatchEvent(new Event("visibilitychange"));
  check("Switching apps releases Angry", !held());

  openAct();
  quick.dispatchEvent(new PointerEvent("pointerdown",{pointerType:"touch",pointerId:81}));
  quick.dispatchEvent(new PointerEvent("pointercancel",{pointerType:"touch",pointerId:81}));
  await wait(160);
  check("Cancelled touches stay off", !held() && !pressed());
  openMoods();
  find("#wheelstrip [data-feeling=angry]").click();
  await wait(1700);
  check("Persistent Angry mood is distinct", b.feeling==="angry" && face()==="anger" && !pressed() && !held());
  find("#wheelstrip [data-feeling=calm]").click();
  check("Calm clears a deliberate Angry mood", face()==="calm");

  for (const owner of ["demo","camera"]) {
    const lock = on => {
      if (owner==="demo") document.body.classList.toggle("demo-on",on);
      else find("#cambtn").setAttribute("aria-pressed",String(on));
    };
    if (owner==="camera") quick.click();
    lock(true);
    await wait(70);
    key("3");
    if (owner === "demo") check("Demo blocks a conflicting gesture", quick.disabled && !held());
    else check("Camera button state allows a repeat tap to release", !quick.disabled && !held());
    lock(false);
    await wait(70);
    check(owner+" releases control", !quick.disabled);
  }
  const styles = [...find("#styles").children].map(el=>el.dataset.style);
  for (const style of styles) {
    b.setStyle(style);
    quick.click();
    check("Keep "+style+" while angry", b.styleId===style && face()==="anger" && b.feeling==="calm");
    quick.click();
    check("Return to calm in "+style, b.styleId===style && face()==="calm" && !held());
  }
  // Sample the rendered pose with the glasses and bob from the phone report.
  b.setStyle("person");
  b.debugFreeze = b.blinkHold = true;
  const render = async () => {
    b.debugAdvance(1.2);
    await new Promise(resolve => {
      b.onClipFrame = () => { b.onClipFrame = null; resolve(); };
    });
  };
  for (const eyeShape of [0,1,2]) {
    b.setPerson({...b.getPerson(), eyeShape, hair:3, hairColor:5, glasses:4, tint:0, frame:0});
    await render();
    quick.click();
    await render();
    const [,left,right] = window.__realExpr;
    check("Gentle head tilt", face()==="anger" && Math.abs(b.pose.pitch)<.08 && Math.abs(b.pose.lean)<.05);
    check("Eyes forward, lids slightly narrowed", b.eyeContact>.98 && [left,right].every(v=>v>.08 && v<.28));
    quick.click();
    await render();
    check("Brow relaxes with the face", face()==="calm" && window.__realExpr[8]<.01);
  }
  b.setFeeling("angry");
  b.joystick(.7,.45);
  await render();
  check("Joystick overrides gaze during Angry", b.eyeContact<.01 && b.pose.yaw>.3 && b.pose.pitch>.08);
  return count;
}

for (const [width,height] of [[390,844],[1440,900]]) {
  const id = bear("open", new URL("/visi-license.txt",origin).href, "--id");
  try {
    const run = expr => bear("eval",id,expr);
    const ready = run(`(async()=>{
      const frame=document.createElement("iframe");
      frame.width=${width}; frame.height=${height}; frame.id="app";
      frame.src="/?style=person";
      document.body.replaceChildren(frame);
      for(let k=0;k<160;k++){
        if(frame.contentWindow.broski && frame.contentWindow.__personReal?.ready)return true;
        await new Promise(r=>setTimeout(r,80));
      }
      return false;
    })()`);
    assert.equal(ready,"true","People is unavailable");
    const test = JSON.stringify("("+checkEmotes+")("+(width===390)+")");
    // The phone matrix takes longer than a single BrowserBear evaluation.
    run(`window.outcome=null; (async()=>{
      const saved=["broski-person","broski-person-slots"].map(k=>[k,localStorage.getItem(k)]);
      try { return await app.contentWindow.eval(${test}); }
      finally {
        app.remove();
        for (const [k,value] of saved) if (value===null) localStorage.removeItem(k); else localStorage.setItem(k,value);
      }
    })().then(count=>window.outcome={count},err=>window.outcome={error:String(err)});void 0`);
    let outcome;
    for (let i=0;i<90 && !outcome;i++) {
      await sleep(500);
      outcome = JSON.parse(run("window.outcome || false"));
    }
    assert.ok(outcome, "Browser checks timed out");
    assert.ifError(outcome.error);
    const { count } = outcome;
    assert.ok(count>=32);
    console.log(width+"×"+height, count, "mood and action checks passed");
  } finally { bear("close",id); }
}
