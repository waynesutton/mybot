// Run after npm run build. The temporary preview has its own origin and no backend.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { promisify } from "node:util";
import { preview } from "vite";

const run = promisify(execFile);
const folder = process.argv[2] ?? "dist";
const guide = readFileSync(folder + "/about.md", "utf8");
const hasFilm = ["too-close", "too-close-wide"].every(name =>
  ["mp4", "webp"].every(ext => existsSync(`${folder}/demo/${name}.${ext}`))
);
const tracks = [];
for (const [suffix, width] of [
  ["", 720],
  ["-wide", 1280],
]) {
  if (!hasFilm) break;
  const path = "/demo/too-close" + suffix + ".mp4";
  const film = folder + path;
  const { stdout } = await run("ffprobe", ["-v", "error", "-show_streams", "-of", "json", film]);
  const [video, audio] = JSON.parse(stdout).streams;
  assert.deepEqual(
    [
      video.codec_name,
      video.width,
      video.height,
      video.r_frame_rate,
      video.nb_frames,
      +video.duration,
      audio.codec_name,
      +audio.duration,
    ],
    ["h264", width, 720, "30/1", "1020", 34, "aac", 34],
  );
  const bytes = readFileSync(film);
  assert.ok(bytes.indexOf("moov") > 0 && bytes.indexOf("moov") < bytes.indexOf("mdat"));
  assert.ok(guide.includes(path));
  tracks.push(
    (await run("ffmpeg", ["-v", "error", "-i", film, "-map", "0:a", "-c", "copy", "-f", "hash", "-"])).stdout,
  );
}
if (hasFilm) assert.equal(tracks[0], tracks[1], "Both versions should have the same audio");
const index = readFileSync(folder + "/index.html", "utf8");
let setup = "";
const server = await preview({
  configFile: false,
  build: { outDir: folder },
  preview: { host: "127.0.0.1", port: 0 },
  plugins: [
    {
      name: "intro-fixtures",
      configurePreviewServer(app) {
        app.middlewares.use((req, res, next) => {
          if (req.url.split("?")[0] !== "/") return next();
          res.setHeader("Content-Type", "text/html");
          res.setHeader("Cache-Control", "no-store");
          res.end(index.replace("<head>", "<head><script>" + setup + "</script>"));
        });
      },
    },
  ],
});
const base = "http://127.0.0.1:" + server.httpServer.address().port;
const bear = async (...args) =>
  (
    await run("browserbear", [...args, "--profile", "agent"], { encoding: "utf8", timeout: 60000, maxBuffer: 2e6 })
  ).stdout.trim();
let tab,
  checked = 0;
const evaluate = (js) => bear("eval", tab, js);
async function check(condition) {
  const result = await evaluate(`(async()=>{
    const dialog=document.querySelector("#intro"), film=document.querySelector("#intro video");
    for(let n=0;n<100;n++){
      if(${condition})return true;
      await new Promise(r=>setTimeout(r,50));
    }
    return false;
  })()`);
  assert.equal(result, "true", condition);
  checked++;
}
async function visit(path = "", before = "") {
  // Only touch storage on the disposable preview origin.
  setup =
    'localStorage.removeItem("avatar-intro-seen");sessionStorage.removeItem("avatar-intro-seen");localStorage.removeItem("broski-campreview-v131");' +
    before;
  await bear("goto", tab, base + "/" + path);
  await check("!!window.broski && !!window.broskiLive");
}
const click = (id) => bear("click", tab, "--css", "#" + id);
const phone = `
  Object.defineProperty(navigator, "userAgent", {value:"iPhone"});
  const mq = window.matchMedia.bind(window);
  window.matchMedia = q => mq(q.includes("min-aspect-ratio") ? "not all" : q);
`;
// First visits open the cards directly. Replay opens them after the film.
const ring = 'document.body.classList.contains("ring-on")';
const noFilm = '!dialog?.open && !film?.src && !film?.poster && !performance.getEntriesByType("resource").some(e=>e.name.includes("too-close"))';
const replay = (before = "") => visit("?intro=1", before);
async function leaveRing() {
  await check(`${ring} && ${hint}.hidden && document.activeElement.id==="ring-track"`);
  await click("ring-close");
  await check(`!${ring} && document.getElementById("ring").hidden && document.activeElement.id==="lookbtn"`);
}
const reduceMotion = `const media = matchMedia.bind(window);
  window.matchMedia = q => q.includes("prefers-reduced-motion: reduce") ? media("all") : media(q);`;
const seen = 'localStorage.getItem("avatar-intro-seen")';
const hint = 'document.getElementById("pick-hint")';
const sound = 'document.getElementById("intro-sound").textContent';
const blockAttempts = (count) => `
  window.attempts=[];
  const nativePlay=HTMLVideoElement.prototype.play;
  HTMLVideoElement.prototype.play=function(){
    window.attempts.push(this.muted);
    if (window.attempts.length<=${count}) {
      return Promise.reject(new DOMException("Audio blocked","NotAllowedError"));
    }
    return nativePlay.call(this);
  };`;
async function checkPreview() {
  assert.ok(!guide.includes("/demo/too-close"));
  await check('document.querySelector("#launch-film img")?.naturalWidth===1200');
  await check('!!document.querySelector(\'a[href="https://mybot.wtf/?intro=1"]\')');
  await visit();
  await leaveRing();
  await check(`!dialog && !${hint}.hidden && !performance.getEntriesByType("resource").some(e=>e.name.includes("too-close"))`);
  await click("pick-start");
  await check(`${hint}.hidden && !document.getElementById("looktray").hidden`);
  await check('document.querySelectorAll("#looktray [data-style]:not([data-style=alloy])").length===11');
  await click("looktray [data-style=orrivu]");
  await check('window.broski.styleId==="orrivu" && !document.getElementById("panel").inert');
  setup = "";
  await bear("goto", tab, base + "/");
  await check(`window.broskiLive && ${hint}.hidden && !dialog`);
  await click("lookbtn");
  await click("looktray [data-style=orrivu]");
  await check('document.getElementById("panel").inert && document.getElementById("looktray").hidden');
  console.log("Passed", checked, "browser assertions for the image-only build and Pick.");
}

async function checkFilm() {
  await check(
    'document.querySelector(".doc-film video")?.controls && !document.querySelector(".doc-film video").autoplay',
  );
  await check('document.querySelector(".doc-film figcaption")?.textContent.includes("34 seconds")');
  await check("!!document.querySelector('a[href=\"/?intro=1\"]')");
  await check('document.querySelector("#launch-film ~ details")?.textContent.includes("No, I’m mad!")');
  await check(
    'document.querySelector(".doc-film video").poster.endsWith(innerWidth/innerHeight>=1.2?"too-close-wide.webp":"too-close.webp")',
  );
  await check('!performance.getEntriesByType("resource").some(e=>e.name.endsWith(".mp4"))');
  await evaluate('const v=document.querySelector(".doc-film video");v.muted=true;v.play().then(()=>true)');
  await check('document.querySelector(".doc-film video").currentTime>0');
  await check('document.querySelector(".doc-film video").videoWidth===(innerWidth/innerHeight>=1.2?1280:720)');
  for (const [path, before] of [["", ""], ["?utm_source=x", phone], ["?ref=share", reduceMotion]]) {
    await visit(path, before + blockAttempts(2));
    await check(`${ring} && !!${seen} && window.attempts.length===0 && ${noFilm}`);
    await leaveRing();
    await check(`!${hint}.hidden && ${noFilm}`);
  }
  await click("pick-start");
  await check(`${hint}.hidden && !document.getElementById("looktray").hidden`);
  await replay(`
    const nativePlay=HTMLVideoElement.prototype.play;
    HTMLVideoElement.prototype.play=function(){
      window.firstMuted ??= this.muted;
      return nativePlay.call(this);
    };`);
  await check('dialog.open && film.currentTime>0 && window.firstMuted===false');
  await check(`${sound}===(film.muted?"Sound on":"Mute")`);
  await replay(blockAttempts(1));
  await check("dialog.open && film.currentTime>0 && film.playsInline && film.muted");
  await check(`window.attempts.join()==="false,true" && ${sound}==="Sound on"`);
  await check(`${hint}.hidden && document.getElementById("lookbtn").textContent==="Pick"`);
  await check('film.duration===34 && dialog.getAttribute("aria-label")?.includes("34 seconds")');
  await check("film.videoWidth===(innerWidth/innerHeight>=1.2?1280:720) && film.videoHeight===720");
  await check("Math.abs(film.clientWidth/film.clientHeight-film.videoWidth/film.videoHeight)<0.01");
  await check('film.poster===film.currentSrc.replace(".mp4",".webp")');
  await check(
    '!performance.getEntriesByType("resource").some(e=>e.name.includes("too-close") && e.name!==film.currentSrc && e.name!==film.poster)',
  );
  await check(
    'Array.from(dialog.querySelectorAll("button")).every(b=>{const r=b.getBoundingClientRect();return r.top>=0 && r.bottom<=innerHeight && r.left>=0 && r.right<=innerWidth && r.height>=44 && r.width>=44})',
  );
  await check(
    'document.activeElement.id==="intro-skip" && document.activeElement.getAttribute("aria-keyshortcuts")==="Escape"',
  );
  await click("intro-sound");
  await check(`!film.muted && !film.paused && ${sound}==="Mute"`);
  await click("intro-sound");
  await click("intro-play");
  await check("film.paused");
  await click("intro-play");
  await check(`!film.paused && film.muted && ${sound}==="Sound on"`);
  await click("intro-skip");
  await check('!dialog.open && !film.hasAttribute("src") && film.paused');
  await leaveRing();
  await check(`${hint}.hidden`);
  await visit();
  await leaveRing();
  await check(`!${hint}.hidden && [...${hint}.querySelectorAll("button")].every(b=>b.offsetWidth>=44 && b.offsetHeight>=44)`);
  await click("lookbtn");
  await check(`${hint}.hidden && !document.querySelector("#looktray").hidden`);
  setup = "";
  await bear("goto", tab, base + "/");
  await check(
    'window.broskiLive && !dialog.open && !performance.getEntriesByType("resource").some(e=>e.name.includes("too-close"))',
  );
  await check(`${hint}.hidden`);
  await visit();
  await leaveRing();
  await click("pick-dismiss");
  await check(`${hint}.hidden && document.activeElement.id==="lookbtn" && document.getElementById("looktray").hidden`);
  setup = "";
  await bear("goto", tab, base + "/");
  await check(`window.broskiLive && !${ring} && ${hint}.hidden && ${noFilm}`);
  // Exercise each source independently of the host browser window size.
  for (const [query, suffix, width] of [
    ["not all", "", 720],
    ["all", "-wide", 1280],
  ]) {
    await replay(
      `const mq=matchMedia.bind(window);window.matchMedia=q=>mq(q.includes("min-aspect-ratio")?"${query}":q);`,
    );
    await check(
      `film.currentTime>0 && film.currentSrc.endsWith("too-close${suffix}.mp4") && film.videoWidth===${width}`,
    );
    await evaluate('window.matchMedia=mq;window.dispatchEvent(new Event("resize"));true');
    await check(`film.currentTime>0 && film.currentSrc.endsWith("too-close${suffix}.mp4")`);
    await click("intro-close");
    await check('!dialog.open && !film.hasAttribute("src") && film.paused');
  }
  for (const path of ["?style=person", "?duo=preview", "#memory", "?call=invite", "?intro=1&style=person"]) {
    await visit(path);
    await check(`!${ring} && ${hint}.hidden && ${noFilm}`);
  }
  // A previous shared look writes the camera setting without ever showing the film.
  await check(`!${seen} && !!localStorage.getItem("broski-campreview-v131")`);
  setup = "";
  await bear("goto", tab, base + "/");
  await check(`${ring} && !!${seen} && ${noFilm}`);
  await visit("", 'localStorage.setItem("broski-campreview-v131","1")');
  await check(`${ring} && ${noFilm}`);
  await replay(reduceMotion);
  await check(`dialog.open && film.paused && !!film.poster && !${seen}`);
  await check('!performance.getEntriesByType("resource").some(e=>e.name.endsWith(".mp4"))');
  await click("intro-close");
  await check(`!dialog.open && !!${seen}`);
  await leaveRing();
  await check(`${hint}.hidden`);
  await visit();
  await leaveRing();
  await check(`!${hint}.hidden`);
  await bear("key", tab, "Escape");
  await check(`${hint}.hidden && document.activeElement.id==="lookbtn"`);
  setup = "";
  await bear("goto", tab, base + "/?intro=1&utm_source=test");
  await check('dialog.open && film.currentTime>0 && location.search==="?utm_source=test"');
  await click("intro-skip");
  await leaveRing();
  await check(`!dialog.open && ${hint}.hidden`);
  await bear("goto", tab, base + "/?utm_source=test");
  await check(`!!window.broskiLive && !${ring} && ${noFilm}`);
  await replay();
  await bear("key", tab, "Escape");
  await check("!dialog.open && film.paused");
  await replay();
  await check("dialog.open && film.readyState>=2");
  await evaluate("const v=document.querySelector('#intro video');v.currentTime=v.duration-0.2");
  await check("!dialog.open && film.paused");
  await leaveRing();
  await check(`${hint}.hidden`);
  await replay();
  // preload="none" leaves a replaced source idle until playback is requested.
  await evaluate(
    "const v=document.querySelector('#intro video');v.src='data:video/mp4,broken';v.play().catch(e=>e.name)",
  );
  await check(
    'dialog.open && !film.hasAttribute("src") && document.getElementById("intro-play").textContent==="Retry"',
  );
  await click("intro-play");
  await check("dialog.open && film.currentTime>0 && !film.error");
  await replay(blockAttempts(2));
  await check(`dialog.open && film.paused && !${seen} && document.getElementById("intro-play").textContent==="Play" && window.attempts.length===2 && !film.muted`);
  await click("intro-play");
  await check(`film.currentTime>0 && !film.muted && ${sound}==="Mute"`);
  await click("intro-skip");
  await check(`!!${seen}`);
  await replay('Object.defineProperty(window,"localStorage",{get(){throw new DOMException("Unavailable")}});');
  await check('dialog.open && film.currentTime>0 && !!sessionStorage.getItem("avatar-intro-seen")');
  await click("intro-close");
  setup = "";
  await bear("goto", tab, base + "/");
  await check("!!window.broskiLive && !dialog.open");
  await replay(
    phone + blockAttempts(1) +
      `
    const revoke=URL.revokeObjectURL.bind(URL);
    URL.revokeObjectURL=url=>{window.released=url;revoke(url)};
  `,
  );
  await check(
    'dialog.open && film.currentTime>0 && film.playsInline && film.muted && film.currentSrc.startsWith("blob:") && film.videoWidth===720',
  );
  await check(
    'performance.getEntriesByType("resource").filter(e=>e.name.endsWith(".mp4")).length===1 && film.poster.endsWith("too-close.webp")',
  );
  await evaluate('window.playingUrl=document.querySelector("#intro video").src;true');
  await click("intro-skip");
  await check('!dialog.open && !film.hasAttribute("src") && window.released===window.playingUrl');
  await replay(phone + reduceMotion);
  await check(
    'dialog.open && film.paused && !film.hasAttribute("src") && !performance.getEntriesByType("resource").some(e=>e.name.endsWith(".mp4"))',
  );
  await click("intro-play");
  await check('film.currentTime>0 && !film.muted && film.currentSrc.startsWith("blob:")');
  await replay(
    phone +
      `
    const request=window.fetch.bind(window);
    window.fetch=(url,opts)=>String(url).endsWith(".mp4") ? (window.fetch=request, Promise.resolve(new Response("",{status:503}))) : request(url,opts);
  `,
  );
  await check(
    `dialog.open && !${seen} && !!film.poster && document.getElementById("intro-play").textContent==="Retry"`,
  );
  await click("intro-play");
  await check(`film.currentTime>0 && !!${seen} && film.currentSrc.startsWith("blob:")`);
  await replay(
    phone +
      `
    const request=window.fetch.bind(window);
    window.fetch=(url,opts)=>String(url).endsWith(".mp4") ? Promise.reject(new TypeError("Offline")) : request(url,opts);
  `,
  );
  await check('dialog.open && document.getElementById("intro-play").textContent==="Retry"');
  await click("intro-close");
  await check(`!dialog.open && !${seen} && ${ring}`);
  await replay(
    phone +
      `
    const request=window.fetch.bind(window);
    window.fetch=(url,opts)=>String(url).endsWith(".mp4") ? new Promise((resolve,reject)=>{
      opts.signal.addEventListener("abort",()=>{window.aborted=true;reject(opts.signal.reason)});
    }) : request(url,opts);
    `,
  );
  await check('dialog.open && document.getElementById("intro-play").disabled');
  await click("intro-skip");
  await check(`!dialog.open && window.aborted && !!${seen} && !film.hasAttribute("src")`);
  console.log(
    "Passed",
    checked,
    "browser assertions plus media formats, identical audio, fast start and Markdown checks.",
  );
}

try {
  tab = await bear("open", base + "/docs.html", "--id");
  if (hasFilm) await checkFilm();
  else await checkPreview();
} finally {
  if (tab) await bear("close", tab);
  await server.close();
}
