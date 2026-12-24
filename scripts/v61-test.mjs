// npm run build && npm run preview -- --port 4521
// node scripts/v61-test.mjs http://localhost:4521/ [desktop|iphone|both] [ui|avatars|voice]
// BrowserBear drives the real build in isolated, same-origin viewport frames.
// Simulate device APIs and the voice gateway. Nothing goes to a live account.
import { execFile } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { createServer } from "node:http";
import { resolve } from "node:path";
import { promisify } from "node:util";
import { setTimeout as sleep } from "node:timers/promises";
import { checkExpressions, checkVoice } from "./controls-regression.mjs";
const run = promisify(execFile);
const base = new URL(process.argv[2] ?? "http://localhost:4521/");
if (!["localhost","127.0.0.1"].includes(base.hostname)) throw Error("Use a local preview");
const out = resolve(process.env.SHOTS || "../broski-3d-site-shots");
await mkdir(out,{recursive:true});

function fixtures() {
  if (location.search.includes("safariInput")) Object.defineProperty(navigator,"userAgent",{value:"iPhone Safari"});
  window.errors = [];
  addEventListener("error", e => errors.push(e.message));
  addEventListener("unhandledrejection", e => errors.push(String(e.reason)));
  window.__broskiStubLandmarker = { detectForVideo: () => ({faceLandmarks:[],faceBlendshapes:[]}) };
  window.recQueue = [];
  window.SpeechRecognition = window.webkitSpeechRecognition = class {
    start() {
      if (window.speech) throw new DOMException("Already listening","InvalidStateError");
      const mode=recQueue.shift();
      if(mode==="denied")throw new DOMException("Permission denied","NotAllowedError");
      window.speech = this;
      if(mode==="silent")return;
      setTimeout(()=>{
        if(window.speech!==this)return;
        if(mode){this.onerror?.({error:mode});this.stop();}
        else this.onstart?.();
      },10);
    }
    stop() { if(window.speech!==this)return; window.speech=null; setTimeout(()=>this.onend?.(),10); }
    abort() { this.stop(); }
  };
  if(location.search.includes("nospeech")) window.SpeechRecognition=window.webkitSpeechRecognition=undefined;
  // The audio element plays real WAV fixtures. Keep device-voice fallback quiet.
  Object.defineProperty(window,"speechSynthesis",{value:{
    speak(u){if(u.text){window.deviceSpoken=u.text;u.onstart?.();} setTimeout(()=>u.onend?.(),250);},
    cancel(){},getVoices(){return [];}
  }});
  window.say = text => speech.onresult({ resultIndex:0,results:[{isFinal:false,0:{transcript:text}}] });
  navigator.mediaDevices.getUserMedia = async opts => {
    if (opts.video) return document.querySelector("#view").captureStream(12);
    const ac = new AudioContext();
    return ac.createMediaStreamDestination().stream;
  };
  Object.defineProperty(window,"documentPictureInPicture",{value:{async requestWindow(){
    const frame = document.createElement("iframe");
    frame.hidden=true;document.body.append(frame);
    return frame.contentWindow;
  }}});
  window.el = id => document.getElementById(id);
  window.click = id => el(id).click();
  window.box = id => el(id).getBoundingClientRect();
  window.canTap = target => {
    const r=target.getBoundingClientRect();
    return r.width>=44 && r.height>=44 && target.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
  };
  window.vis = id => !!el(id)?.offsetWidth && !el(id).closest("[inert]") && getComputedStyle(el(id)).visibility!=="hidden";
  window.css = id => getComputedStyle(el(id));
  window.listsAll = (found,wanted) => new Set(found).size===found.length && wanted.every(x=>found.includes(x));
  window.key = (key,type="keydown") => document.body.dispatchEvent(new KeyboardEvent(type,{key,code:key===" "?"Space":key,bubbles:true,cancelable:true}));
  window.dragSheet = distance => {
    const y=box("handle").top+10;
    for (const kind of ["down","move","up"]) {
      el("handle").dispatchEvent(new PointerEvent("pointer"+kind,{pointerId:44,pointerType:"touch",bubbles:true,clientY:kind==="down"?y:y-distance}));
    }
  };
  window.ptr = (type,away=false) => {
    const r=box("livemic");
    el("livemic").dispatchEvent(new PointerEvent("pointer"+type,{pointerId:73, pointerType:"touch",bubbles:true,cancelable:true,clientX:r.x+r.width/2,clientY:r.y+(away?-160:22)}));
  };
}
// Adding a mood, action or portrait is fine. Losing one of these, or listing one twice, is a break.
const MOODS="calm warm listening curious thinking unsure delighted startled angry cry deflated stern furious scream skeptical afraid bashful flirty smitten softSmile smirk amazed indignant".split(" ");
const ACTIONS="smile nod angry winkRight blink doubleBlink tilt shake lookAround surprised think squint listen leanIn".split(" ");
const PORTRAITS="Robin Mei Mina Darius Zuri Vera Romy Imani Nia Amara Zola Sylvie Nola June Theo Kofi Miles Leon Ezra Andre Malik Iris Tess Noa Simone Dev Mara Jade Ellis Sam Hana Sienna John".split(" ");
// Each size gets its own server, tab and sent messages, so both can run at once.
const serve=sent=>createServer(async (req,res)=>{
  try {
    const url = new URL(req.url,base);
    if(url.origin!==base.origin) return res.writeHead(400).end();
    const html = body => res.writeHead(200,{"content-type":"text/html; charset=utf-8"}).end(body);
    if(url.pathname==="/suite") return html(`<!doctype html><body style="margin:0;overflow:hidden"><iframe id="app" style="border:none;transform-origin:top left;display:block"></iframe>
    <script>window.setup=(w,h)=>{const scale=Math.min(1,innerWidth/w,innerHeight/h);app.width=w;app.height=h;app.style.transform="scale("+scale+")";return [Math.round(w*scale*devicePixelRatio),Math.round(h*scale*devicePixelRatio)]}</script>`);
    if(url.pathname==="/api/chat"){
      let body="";for await (const part of req) body+=part;
      sent.push(JSON.parse(body).messages.at(-1).text);
      await sleep(1800);
      return res.writeHead(200,{"content-type":"application/json"}).end(JSON.stringify({reply:"I can hear you.",feeling:"warm"}));
    }
    // An admin can let the browser's own voice answer when ElevenLabs fails.
    if(url.pathname==="/api/voice") return res.writeHead(200,{"content-type":"application/json"}).end(JSON.stringify({device:/devicevoice/.test(req.headers.referer)}));
    if(url.pathname==="/api/tts"){
      const wav=Buffer.alloc(8044);
      wav.write("RIFF");wav.writeUInt32LE(8036,4);wav.write("WAVEfmt ",8);wav.writeUInt32LE(16,16);
      wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(16000,24);wav.writeUInt32LE(32000,28);
      wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write("data",36);wav.writeUInt32LE(8000,40);
      return res.writeHead(200,{"content-type":"audio/wav"}).end(wav);
    }
    const source=await fetch(url);
    if(url.pathname==="/") return html((await source.text()).replace("<head>",`<head><script>(${fixtures})()</script>`));
    res.writeHead(source.status,{"content-type":source.headers.get("content-type")||"application/octet-stream"}).end(Buffer.from(await source.arrayBuffer()));
  } catch(e){res.writeHead(500).end(String(e));}
});
const bear=async(...args)=>(await run("browserbear",[...args,"--profile","agent"],{timeout:30000})).stdout.trim();
let passed=0,failed=0;
async function suite(phone){
  const tag=phone?"iphone":"desktop";
  const sent=[], server=serve(sent);
  await new Promise(r=>server.listen(0,"127.0.0.1",r));
  const id=await bear("open","http://127.0.0.1:"+server.address().port+"/suite","--id");
  const outer=expr=>bear("eval",id,expr);
  const js=expr=>outer("app.contentWindow.eval("+JSON.stringify(expr)+")");
  const until=async expr=>{for(let i=0;i<32;i++){if(await js("!!("+expr+")")==="true")return true; await sleep(125);}return false;};
  const check=async(name,expr)=>{
    const ok=typeof expr==="string"?await js("!!("+expr+")")==="true":expr;
    if(ok)passed++;else {failed++; console.error("FAIL",tag,name);}
  };
  const act=async(expr,ms=310)=>{await js(expr+";void 0");await sleep(ms);};
  // Dispatch both ends in Chrome. A second CLI launch under CPU load can
  // stretch a short tap beyond the microphone's 350 ms hold threshold.
  const micTap=async duration=>{
    const elapsed=await js(`(async()=>{const start=performance.now(); ptr("down");
      await new Promise(r=>setTimeout(r,${duration})); ptr("up");
      return Math.round(performance.now()-start);})()`);
    console.log(tag,"mic tap",elapsed,"ms");
  };
  const click=(name,ms)=>act("click("+JSON.stringify(name)+")",ms);
  const menu=async name=>{if(phone)await click("morebtn"); await click(name);};
  let size;
  const resize=async(w,h)=>{size=JSON.parse(await outer("setup("+w+","+h+")"));await sleep(400);};
  async function regression(test, query) {
    if(test===checkVoice) query += "&legacyMic"; // Keep exercising browser-recognition fallback.
    await outer("localStorage.clear();app.src='/"+query+"'");
    if(!await until("location.search==='"+query+"' && window.broskiLive && window.__personReal?.ready")) throw Error("People not ready");
    // A real click is needed to authorize HTML audio in Chrome.
    if(test===checkVoice) await bear("click",id,"--css","#wheelbtn");
    await js("window.result=null;("+test+")().then(data=>window.result={data},e=>window.result={error:String(e),log:broskiLive.voiceLog().slice(-8)});void 0");
    for(let i=0;i<240;i++) {
      const raw=await js("window.result||false");
      if(raw!=="false"){
        const result=JSON.parse(raw);
        if(result.error) throw Error(tag+" "+JSON.stringify(result));
        for(const [label,ok,measurement] of result.data){
          console.log(tag,ok?"PASS":"FAIL",label,measurement??"");
          await check(label,ok);
        }
        return;
      }
      await sleep(400);
    }
    throw Error(test.name+" timed out");
  }
  const shot=async(name)=>{
    const path=resolve(out,"pick-a-v2-build-"+name+"-"+tag+".png");
    await bear("shot",id,path);
    await run("magick",[path,"-crop",size.join("x")+"+0+0","+repage",path]);
  };
  try {
    await resize(...(phone?[390,844]:[1440,900]));
    const group=process.argv[4];
    if(group && !["avatars","voice","ui"].includes(group))throw Error("Unknown test group "+group);
    if(!group || group==="avatars") await regression(checkExpressions,"?style=person");
    if(!group || group==="voice"){
      await regression(checkVoice,"?style=person&voice"+(phone?"&taptalk":""));
      await regression(checkVoice,"?style=person&nospeech&devicevoice");
      await check("text-only browsers leave the shortcut unavailable",
        "el('talkspace').disabled && key(' ') && !broskiLive.earOn() && !livemic.hasAttribute('aria-keyshortcuts')");
      if(phone){
        // The iOS touch path starts on pointerup, even if the browser never sends click.
        await outer("app.src='/?safariInput&legacyMic'");
        if(!await until("location.search==='?safariInput&legacyMic' && window.broskiLive")) throw Error("iOS fixture not ready");
        await check("iPhone prompts for tap","/Tap to talk/.test(livemic.ariaLabel) && canTap(livemic)");
        await act("ptr('down');ptr('cancel')");
        await check("cancel cannot activate mic","!window.speech && broskiLive.recStats().made===0");
        await act("ptr('down')",450);
        await check("no request before touch activation","!window.speech && broskiLive.recStats().made===0");
        // Phones send the click straight after the release. Sent later, it counts as a second tap.
        await check("start inside release","(ptr('up'),click('livemic'),window.speech && livemic.dataset.ptt==='latched')");
        await act("say('Can you hear me now');speech.stop()",1400);
        await check("no duplicate request or automatic send","broskiLive.recStats().made===1 && !window.speech && livemic.dataset.ptt==='latched'");
        const n=sent.length;
        await act("ptr('down');ptr('up');click('livemic')",400);
        await check("touch send once",sent.length===n+1 && sent.at(-1)==="Can you hear me now");
        await act("click('endchat');recQueue.push('not-allowed');ptr('down');ptr('up')");
        await check("iOS permission help and typing","vis('sayin') && /Siri/.test(livetext.textContent) && !window.speech");
        await act("click('sayclose');recQueue.push('denied');ptr('down');ptr('up')");
        await check("iOS immediate denial opens typing","vis('sayin') && /Siri/.test(livetext.textContent) && !window.speech");
        await act("click('sayclose');ptr('down');ptr('up')");
        await check("iOS retry","!!window.speech && livemic.dataset.ptt==='latched'");
        await act("click('endchat')");
        await check("iOS ends cleanly","!window.speech && !errors.length");
      }
    }
    if(group && group!=="ui")return;
    await outer("localStorage.clear(); app.src='"+(phone?"/?taptalk&legacyMic":"/?legacyMic")+"'");
    if(!await until("window.broskiLive && window.el && document.fonts.status==='loaded'")) throw Error("Studio not ready");
    await sleep(800);
    await check("fresh visitor","broski.styleId==='person' && broskiPerson.wears('Iris')");
    await check("reselecting People preserves the current mood and background",`(()=>{
      const mood=broski.selectedMood, bg=broski.bgOn;
      el('styles').querySelector('[data-style=person]').click();
      return broski.selectedMood===mood && broski.bgOn===bg && !vis('tray');
    })()`);
    await check("dock",`[...dock.children].filter(b=>b.offsetWidth).map(b=>b.id).join()==='lookbtn,${phone?"wheelbtn,actbtn,livemic,callbtn,morebtn":"wheelbtn,actbtn,livemic,callbtn,scopebtn,cambtn,gear"},dockhide'`);
    await check("touchable dock","[...dock.children].filter(b=>b.offsetWidth).every(canTap) && livemic.querySelector('svg').getBoundingClientRect().width===20 && box('livemic').height===52");
    await check("rest","!['tray','acttray','panel','joywrap','moremenu','livebar','campreview','dockshow'].some(vis) && box('dock').bottom<=innerHeight");
    await check("mybot.wtf branding",`document.title === 'mybot.wtf | Give your bot a face' && !/Emily|Emaily|Broski/i.test(document.body.innerText)`);
    await check("mybot.wtf share cards",`(() => {
      const meta = key => document.querySelector('meta[property="'+key+'"],meta[name="'+key+'"]')?.content;
      return meta('og:url') === document.querySelector('link[rel=canonical]').href
        && meta('description').includes(wheelstrip.children.length + ' moods')
        && meta('twitter:card') === 'summary_large_image'
        && ['og','twitter'].every(prefix =>
          meta(prefix+':title') === document.title && meta(prefix+':description') === meta('description')
          && meta(prefix+':image') === meta('og:image') && meta(prefix+':image:alt') === meta('og:image:alt'))
        && meta('og:image').startsWith(meta('og:url') + 'og.png')
        && meta('og:image:alt').includes('mybot.wtf') && meta('og:site_name') === 'mybot.wtf';
    })()`);
    await check("status only","!topbar.innerText.includes('Avatar') && vis('statusword') && Math.abs(box('status').left + box('status').width/2 - innerWidth/2)<2");
    await check("quiet Idle",`(()=>{
      const word=css('statusword'), [r,g,b,alpha]=word.color.match(/[0-9.]+/g).map(Number);
      return el('statusword').textContent==='Idle' && word.fontWeight==='400' && parseFloat(word.fontSize)<=13 &&
        r===g && g===b && alpha>0 && alpha<=0.3 && !vis('statusicon');
    })()`);
    await check("neutral mic","css('livemic').backgroundColor==='rgba(0, 0, 0, 0)' && css('livemic').fontWeight==='400'");
    await check("corner controls",`[...document.querySelectorAll("button:not([hidden]),input")].filter(b=>b.offsetWidth && !b.closest("[inert]") && getComputedStyle(b).visibility!=="hidden").every(b=>{
      const r=b.getBoundingClientRect();
      return r.top>=innerHeight || r.bottom<0 || r.top>=60 && r.bottom<=innerHeight-60 ||
        r.left>=60 && r.right<=innerWidth-60 || !!b.closest("#dock") || b.id==="aboutfab" && canTap(b);
    })`);
    await shot(phone?"m1-rest":"d1-rest");
    await click("lookbtn");
    await check("all styles at launch","styles.closest('#looktray') && styles.children.length===12 && [...styles.children,lookedit].every(b=>b.dataset.style==='alloy' ? !b.offsetParent : canTap(b))");
    await check("finish names",`[['broski','Gloss'],['lumi','Lumi'],['visor','Visor'],['baymax','Baymax']].every(([id,name])=>{
      const button=styles.querySelector('[data-style='+id+']');
      return button.textContent===name && button.getAttribute('aria-label')===name;
    })`);
    await shot(phone?"m-look":"d-look");
    await bear("click",id,"--css","#looktray button[data-style=clay]");
    await check("direct style choice","!vis('looktray') && broski.styleId==='clay' && localStorage.getItem('broski-style')==='clay' && styles.closest('#pane-look')");
    await click("lookbtn");await click("lookedit");
    await check("open editor directly","vis('style-toggle') && !vis('styles') && vis('pane-look') && styles.closest('#pane-look')");
    await click("style-toggle");
    await check("style disclosure","vis('styles') && el('style-name').textContent==='Clay' && el('style-toggle').ariaExpanded==='true'");
    await bear("click",id,"--css","#styles [data-style=feelings]");
    await check("choosing a style folds the grid","!vis('styles') && el('style-name').textContent==='Feelings' && document.activeElement===el('style-toggle')");
    await act("key('Escape')");
    await click("wheelbtn");
    await check("emotes","vis('tray') && listsAll([...wheelstrip.children].map(b=>b.dataset.feeling),"+JSON.stringify(MOODS)+") && [...wheelstrip.children].every(b=>b.offsetWidth && b.textContent.trim()) && !tray.querySelector('[data-gesture]') && !/\\p{Extended_Pictographic}/u.test(tray.textContent)");
    await shot(phone?"m9-emote":"d2-emote");
    await click("dockhide");
    await check("hide closes tray","!vis('tray') && !vis('dock') && canTap(dockshow) && vis('statusword')");
    await act("key('q')");
    await check("Q","vis('tray') && vis('dock') && !vis('dockshow')");
    await act("key('Escape');window.played=[];window.original=broski.perform.bind(broski);broski.perform=g=>{played.push(g);original(g)};['1','2','3','4'].forEach(k=>key(k))");
    await check("1 to 4","played.join()==='smile,nod,angry,winkRight' && !broski.activeGestures().includes('angry') && !vis('tray')");
    await act("key('Escape');broski.setFeeling('calm');if(bgswitch.getAttribute('aria-pressed')==='true')click('bgswitch');click('actbtn')");
    if(!phone)await shot("d3-act");
    for(const group of ["quickacts","panelacts"]){
      if(group==="panelacts")await click("tab-act");
      await act(`played.length=0;window.offered=[...el('${group}').children].filter(b=>b.offsetWidth);offered.forEach(b=>b.click())`,80);
      await check(group,`played.join()===offered.map(b=>b.dataset.gesture).join() && listsAll(played,${JSON.stringify(ACTIONS)})`);
      await check(group+" leaves People and Lumi actions out",`el('${group}').querySelectorAll('.people-act,.lumi-act').length===5 && !offered.some(b=>b.matches('.people-act,.lumi-act'))`);
      await act("if(broski.isAsleep())original('sleep');key('Escape')");
      if(group==="quickacts"){
        if(phone){
          await click("morebtn");
          await check("More","[...moremenu.children].filter(b=>b.offsetWidth).length===7 && vis('tiltbtn')");
          await shot("m2-more");
        }
        await click("gear");
        await check("Panel","vis('panel') && gear.getAttribute('aria-pressed')==='true'");
        if(phone){
          await check("middle on open","innerHeight-box('panel').top===540 && !vis('peek') && canTap(el('handle'))");
          await shot("m4-half");
          await act("dragSheet(-240)");
          await check("drag down","innerHeight-box('panel').top===218 && vis('peek') && !vis('style-toggle')");
          await shot("m3-peek");
          // With momentum a 250px flick from peek can skip straight to full.
          await act("dragSheet(195)");
          await check("drag up","innerHeight-box('panel').top===540");
          await click("handle");
          await check("full","innerHeight-box('panel').top===633 && document.elementFromPoint(195,780)?.closest('#dock')");
        }else{
          await check("center","Math.abs(box('dock').x+box('dock').width/2-508)<2 && Math.abs(broski.sideShift-424)<5");
          await shot("d4-look");
          await resize(900,720);
          await check("compact desktop","box('dock').left>=0 && box('dock').right<=box('panel').left && livemic.scrollWidth<=livemic.clientWidth+1");
          await resize(390,844);
          await check("change to phone","gear.parentElement===moremenu && dock.scrollWidth<=dock.clientWidth+1");
          await resize(1440,900);
          await check("return to desktop","gear.parentElement===dock && box('panel').width===392");
        }
      }
    }
    await menu("gear");await click("tab-state");if(phone)await click("handle");
    await act("el('pane-state').querySelector('[data-state=thinking]').click()");
    await check("active status stays prominent","el('statusword').textContent==='Thinking' && vis('statusicon') && css('statusword').fontWeight==='700'");
    await shot(phone?"m5-state":"d5-state");
    await check("13 states","[...el('pane-state').querySelectorAll('button')].filter(b=>{b.click();return (broski.assist??'idle')===b.dataset.state}).length===13");
    await act("el('staterow').firstElementChild.click();click('tab-settings')");
    await shot(phone?"m6-settings":"d6-settings");
    await act("click('tab-look')");
    await check("Mouth","(()=>{const old=broski.mouthOn;if(!vis('mouthtoggle')||el('mouthtoggle').closest('[role=tabpanel]').id!=='pane-look')return false;click('mouthtoggle');return old!==broski.mouthOn})()");
    await act("click('mouthtoggle')");
    await check("Background sits above Camera view with its choices hidden","!vis('bgpick') && !vis('bgseed') && el('look-background').nextElementSibling.id==='look-camera' && !el('pane-settings').querySelector('#bgrow,#bgseed')");
    await act("click('bgswitch');el('look-background').scrollIntoView()");
    await shot(phone?"m6-background":"d6-background");
    await check("Background placement","box('bghead').top>=box('tabs').bottom && box('bghead').bottom<=box('bgpick').top");
    await check("background options stay inside Edit","canTap(el('bgopt')) && box('bgopt').right<=box('panel').right");
    await check("backgrounds","[...bgpick.children].filter(b=>{if(b.getAttribute('aria-checked')!=='true')b.click();return b.getAttribute('aria-checked')==='true'}).length===13");
    await act("click('bgopt')"); await check("background options","document.body.classList.contains('bgo-open')");
    await act("click('bgswitch')");
    await check("turning Background off closes its options","!document.body.classList.contains('bgo-open') && !vis('bgpick')");
    for (const style of ["broski","visi","lumi","person","clay","sila","alloy","visor","baymax","2x","aumi","feelings"]){
      await act(`click("style-toggle");document.querySelector('[data-style="${style}"]').click();click("style-toggle")`,350);
      await check(style,`broski.styleId==='${style}'`);
      if(style==="visi"){
        await act("click('tab-act')");
        await check("Visi preview ready",await until("!!el('visi-accent') && !el('visi-accent').disabled"));
        await check("repeating an accent stops the preview",`(()=>{
          const b=el("visi-accent");b.click();const on=b.ariaPressed==="true";
          b.click();return on && b.ariaPressed==="false";
        })()`);
        await act("click('visi-accent');click('tab-look')");
        await check("leaving Act releases the accent","el('visi-accent').ariaPressed==='false'");
        await act("click('tab-act');click('visi-accent')");
        await check("accent expires",await until("el('visi-accent').ariaPressed==='false'"));
        await act("click('tab-look')");
      }
      if(style==="person"){
        await check("People",await until("window.__personReal?.ready && vis('personedit') && !vis('person') && broskiPerson.link().includes('#p=')"));
        await check("featured portraits and moods",`(()=>{
          const visible=id=>[...el(id).children].filter(b=>!b.hidden).map(b=>b.textContent).join();
          const names=id=>[...el(id).children].map(b=>b.textContent.trim());
          return visible('portrait-grid')==='Iris,Robin,Mei,Mina,Darius' &&
            ['portrait-grid','portraits'].every(id=>listsAll(names(id),${JSON.stringify(PORTRAITS)}) &&
              !names(id).some(name=>['Inez','Cora'].includes(name))) &&
            names('portrait-grid').sort().join()===names('portraits').sort().join() &&
            visible('feelbtns')==='Calm,Warm,Curious,Delighted,Thinking,Startled,Angry,Bashful';
        })()`);
        await check("folded lists retain an outside choice",`[
          ['portrait-toggle','portrait-grid','[data-model=Hana]'],
          ['mood-toggle','feelbtns','[data-feeling=smitten]']
        ].every(([toggle,id,selector])=>{
          const grid=el(id), choice=grid.querySelector(selector);
          if(!choice.hidden || el(toggle).textContent!=='All '+grid.children.length)return false;
          click(toggle);
          if(choice.hidden || el(toggle).textContent!=='Show less')return false;
          choice.click();click(toggle);
          return choice.ariaPressed==='true' && !choice.hidden && el(toggle).ariaExpanded==='false';
        })`);
        await act("feelbtns.querySelector('[data-feeling=smitten]').click();views.querySelector('[data-view=eyes]').click();click('personedit')");
        await check("camera and selection carry into Edit People","vis('person') && !broski.selectedMood && el('person').querySelector('[data-focus=eyes]').ariaChecked==='true'");
        await check("shuffle and undo restore the selected portrait",`(()=>{
          const code=broskiPerson.link();
          document.querySelector('[data-act=random]').click();
          if(el('custom-portrait').hidden || broskiPerson.link()===code)return false;
          document.querySelector('[data-act=undo]').click();
          return el('custom-portrait').hidden && broskiPerson.link()===code;
        })()`);
        await act("document.querySelector('#person [data-focus=full]').click()");
        await act("document.querySelector('#person [data-focus=eyes]').click()",650);
        await check("eyes centred","broski.focusId==='eyes' && Math.abs(broski.camT.c[0])<.001");
        await act("document.querySelector('#person [data-focus=full]').click()");
        await act("document.querySelector('#person [data-act=done]').click()");
      }
    }
    await click("mood-toggle");
    await check("Edit exposes every dock mood",`(()=>{
      const moods = new Set([...wheelstrip.children].map(b=>b.dataset.feeling));
      return moods.has("cry") && feelbtns.children.length===moods.size && [...feelbtns.children].every(b=>{
        b.click();
        return !b.hidden && moods.delete(b.dataset.feeling) && broski.selectedMood===b.dataset.feeling;
      });
    })()`);
    await click("mood-toggle");
    const pressSwatches="[...swatches.children].filter(b=>b.offsetWidth).filter(b=>{b.click();return b.getAttribute('aria-pressed')==='true'}).length";
    await check("colours","swatches.children.length===5 && "+pressSwatches+"===4 && pickers.children.length===9");
    await act("document.querySelector('#styles [data-style=broski]').click()");
    await check("Gloss adds the dotted colour",pressSwatches+"===5");
    await act("document.querySelector('#styles [data-style=feelings]').click()");
    await act("broski.setFeeling('calm');swatches.firstElementChild.click();click('tab-settings');click('camprevtoggle');click('cleanbtn')");
    await check("Clean","document.body.classList.contains('clean') && !vis('dock')");
    await act("broskiClean.set(false)");
    await menu("gear");await click("tab-settings");await click("movebtn");
    await check("Move at lower left",`vis('joy') && box('joywrap').left>=0 && box('joywrap').left<=24 &&
      ${phone?"box('joywrap').bottom < box('dock').top":"box('joywrap').right < box('dock').left && box('joywrap').bottom===box('dock').bottom"}`);
    await shot("move");
    await click("dockhide");
    await check("minimize keeps Move",`!vis('dock') && vis('joy') && canTap(dockshow) && document.activeElement===dockshow &&
      box('joywrap').right < box('dockshow').left && box('joywrap').bottom >= innerHeight-26 && box('dockshow').height>=44`);
    await shot("move-minimized");
    await js("window.trustedRestore=false;dockshow.addEventListener('click',e=>window.trustedRestore=e.isTrusted,{once:true});void 0");
    await bear("click",id,"--css","#dockshow");
    await check("pointer reached Controls","window.trustedRestore");
    await check("restore keeps Move","vis('dock') && !vis('dockshow') && vis('joy') && document.activeElement===dockhide && movebtn.getAttribute('aria-pressed')==='true'");
    await act("click('dockhide');key('Escape')");
    await check("Escape restores dock","vis('dock') && !vis('dockshow') && vis('joy')");
    await act("key('Escape');broski.setFeeling(null);click('emotebtn')");
    await check("Type","vis('emote') && vis('em-input')");
    const typeHappy = "el('em-input').value='I am happy!';el('em-input').dispatchEvent(new Event('input',{bubbles:true}))";
    await act(typeHappy);
    await check("Type drives the face","broski.faceState().id==='joy'");
    await click("em-close");
    await check("Type restores a cleared mood","broski.selectedMood===null && broski.faceState().id==='neutral' && !feelbtns.querySelector('[aria-pressed=true]')");
    await act("broski.setFeeling('warm');click('emotebtn');"+typeHappy+";key('Escape')");
    await check("Type restores the selected pose","!vis('emote') && broski.selectedMood==='warm' && broski.faceState().id==='warm' && feelbtns.querySelector('[data-feeling=warm]').ariaPressed==='true'");

    // Hold the first permission result until a new Copy face session owns the camera.
    // Capture the real listener so calibration can run on a fixed clock without a webcam.
    await act(`(() => {
      const hub=broskiLive.hub;
      hub.acquire=user=>{
        delete hub.acquire;
        return new Promise(resolve=>{window.grantOldCamera=()=>resolve(hub.acquire(user));});
      };
      hub.subscribe=(user,listener)=>{
        delete hub.subscribe;
        window.copyFrame=listener;
        hub.subscribe(user,listener);
      };
      click('cambtn');click('cambtn');
    })()`,0);
    await check("Copy face cancels a pending start","!!window.grantOldCamera && broskiLive.camera()==='off' && cambtn.ariaPressed==='false'");
    await menu("cambtn");
    await check("Copy face",await until("broskiLive.camera()==='on'"));
    await check("self-view toggle","el('cambtn').getAttribute('aria-pressed')==='true' && statusnote.textContent.includes('mirrors')");
    await act("grantOldCamera()");
    await check("late permission keeps the new session","broskiLive.camera()==='on' && broskiLive.hub.stream?.active && broskiLive.hub.userList.join()==='mimic'");
    await click("wheelbtn");
    await check("a manual mood takes over from Copy face in one tap",`(() => {
      const neutral={facialTransformationMatrixes:[{data:[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]}],faceBlendshapes:[{categories:[]}]};
      const now=performance.now();
      for(let i=20;i>=0;i--)copyFrame(neutral,now-100*i);
      const warm=wheelstrip.querySelector('[data-feeling=warm]');
      const tracking=broski.isTracking() && broskiLive.metrics().calibrated && broski.selectedMood==='calm' && warm.ariaPressed==='false';
      warm.click();
      return tracking && broskiLive.camera()==='off' && !broskiLive.hub.active && !broski.isTracking()
        && broski.selectedMood==='warm' && broski.faceState().id==='warm' && warm.ariaPressed==='true';
    })()`);
    await click("trayclose");
    // Complete an earlier microphone prompt only after its replacement has started.
    await act(`(window.startDelayedScope=()=>{
      delete window.oldMic;
      const devices=navigator.mediaDevices, acquire=devices.getUserMedia.bind(devices);
      devices.getUserMedia=opts=>{
        if(opts.video)return acquire(opts);
        devices.getUserMedia=acquire;
        return new Promise(resolve=>{window.oldMic=async()=>{
          window.cancelledMic=await acquire(opts);resolve(cancelledMic);
        }});
      };
      click("scopebtn");
    })()`,0);
    await check("Scope has a pending mic request",await until("!!window.oldMic && broskiScope.phase()==='starting'"));
    await click("scopebtn");
    await check("Scope cancels startup","broskiScope.phase()==='off' && !broskiLive.hub.active");
    await menu("scopebtn");
    await check("Scope",await until("vis('scope') && vis('campreview') && css('campreview').opacity!=='0'"));
    await act("oldMic()");
    await check("late Scope mic is released without stopping its replacement",
      "!cancelledMic.active && broskiScope.phase()==='on' && broskiLive.hub.userList.includes('scope')");
    if(!phone){
      await check("self view","box('campreview').left===36 && box('campreview').width===208 && box('campreview').bottom<box('dock').top");
      await shot("d8-scope");
    }
    await click("wheelbtn");
    await check("Scope keeps tracking with a usable Moods tray",await until("broskiScope.phase()==='on' && broskiLive.hub.userList.includes('scope') && vis('tray') && canTap(wheelstrip.querySelector('[data-feeling=warm]'))"));
    await click("trayclose");
    await act(`click('reportsopen');broskiReplay.load({durationSec:4,moments:[{t:0,end:3,kind:'smile_asym'}]},'test')`);
    await check("browsing reports leaves Scope running","broskiScope.phase()==='on' && !vis('scope') && vis('reports') && broskiReplay.state().open");
    await act("click('rp-play');broskiReplay.seek(.6);click('rp-play')");
    await check("replay saves Scope and controls the pose while paused",
      "broskiScope.phase()==='off' && !broskiLive.hub.active && broskiReplay.library().length>=2 && !broskiReplay.state().playing && broski.isTracking() && !!broski.feelingMix()");
    await click("rp-tab-compare");
    await check("Compare releases the pose","!broski.isTracking() && !broski.feelingMix() && broski.selectedMood==='warm'");
    await act("broski.setFeeling(null);click('rp-tab-replay');broskiReplay.seek(.6)");
    await check("scrubbing previews a recorded face","broski.isTracking() && broski.selectedMood==='warm'");
    await click("actbtn");
    await check("switching to Act releases a paused replay","vis('acttray') && !broskiReplay.state().open && !broski.isTracking() && broski.selectedMood===null");
    await click("actbtn");
    await act("startDelayedScope()",0);
    await check("Scope waits for permission",await until("!!window.oldMic && broskiScope.phase()==='starting'"));
    await click("wheelbtn");
    await act("wheelstrip.querySelector('[data-feeling=warm]').click();oldMic()");
    await check("late Scope startup respects a manual expression",await until(
      "broskiScope.phase()==='on' && broskiLive.hub.userList.includes('scope') && broskiLive.camera()==='off' && broski.selectedMood==='warm'"));
    await act("click('trayclose');click('sc-stop');click('sc-stop');broski.setFeeling(null)");
    await check("fallback leaves Space alone by default",
      "!el('talkspace').checked && !livemic.ariaLabel.includes('Space') && key(' ') && key(' ','keyup') && !window.speech && !broskiLive.earOn()");
    await act("ptr('down')");
    await check("hold","css('livemic').backgroundColor==='rgb(24, 25, 29)' && css('livemic').boxShadow.includes('inset') && livemic.dataset.release==='true'");
    await act("say('Tell me something about the ocean')",120);
    await shot(phone?"m7-hold":"d7-chat");
    await js("window.states=[];new MutationObserver(()=>states.push(livebar.dataset.vstate)).observe(livebar,{attributeFilter:['data-vstate']});void 0");
    await act("ptr('up')",500);
    await check("release",await until("states.includes('thinking')"));
    if(phone)await shot("m8-thinking");
    const n=sent.length;
    await check("send",sent.at(-1)==="Tell me something about the ocean");
    await act("ptr('down');ptr('move',true);ptr('up',true)",550);
    await check("cancel",n===sent.length && livemicReady(await js("livemic.dataset.ptt")));
    await act("click('talkspace');key(' ')");
    await check("opted-in Space holds the fallback mic","livemic.dataset.ptt==='held'");
    await act("say('What about the moon');key(' ','keyup')",750);
    await check("second turn",sent.length===n+1 && sent.at(-1)==="What about the moon");
    await act("click('talkspace')");
    await click("livekb");await check("text","vis('sayin')");
    await act("click('sayclose');click('endchat')");
    await check("Chat off","broskiLive.phase()==='off' && !window.speech && vis('livemic')");
    // A quick tap waits for a second tap. Test a broken connection before
    // the next utterance, including the iPhone path that requires a gesture.
    const drop="speech.onerror({error:'network'}); speech?.stop()";
    await micTap(70);
    await sleep(310);
    await check("tap to send","livemic.dataset.ptt==='latched' && !!window.speech");
    await act(drop,500);
    if(!phone){
      await check("desktop reconnect",await until("!!window.speech"));
      await act(drop,500);
    }
    await check("retry available",await until("broskiLive.phase()==='tap' && !window.speech && /try again/i.test(livemic.ariaLabel)"));
    const beforeRetry=sent.length;
    await micTap(80);
    await act("say('Tell me about the tide')",1550);
    await check("wait for second tap",sent.length===beforeRetry && await js("livemic.dataset.ptt")==="latched");
    await act("ptr('down');ptr('up')",600);
    await check("retry sends once",sent.length===beforeRetry+1 && sent.at(-1)==="Tell me about the tide");
    await check("reply completed",await until(phone?"broskiLive.phase()==='tap' && !window.speech":"broskiLive.phase()==='listening' && !!window.speech"));
    await click("endchat");
    await menu("gear");await click("tab-settings");await click("recordbtn");
    await check("Record","document.querySelector('dialog[open]')");await act("document.querySelector('dialog[open]')?.close()");
    await menu("gear");await click("tab-settings");await click("pipbtn");
    await check("PiP",await until("broskiPip.mode()==='doc'"));
    await act("broskiPip.close()");
    await menu("gear");await click("tab-settings");await click("demobtn");
    await check("Demo","vis('demobar')");await act("click('demobtn');click('resetbtn')");
    await check("reset","!vis('demobar') && broski.cam.tYaw===0");
    await act("click('demobtn');click('wheelbtn')");
    await check("Moods takes over from Demo","!vis('demobar') && vis('tray')");
    await click("trayclose");
    if(phone){
      await resize(844,390);await menu("gear");
      await check("landscape","box('panel').width===310 && box('dock').right<box('panel').left");
      await shot("m10-landscape");
      await resize(710,375);
      await check("compact landscape","box('dock').right<box('panel').left && box('dockhide').right<box('dock').right");
      for(const [w,h] of [[667,375],[568,320]]) {
        await resize(w,h);
        await check("short landscape "+w,`box('dock').right<box('panel').left &&
          document.querySelector('.panel-scroll').clientHeight>=200 && [...dock.children].filter(b=>b.offsetWidth).every(canTap)`);
      }
    }
    // Exercise the built reduced-motion rules in this isolated tab only.
    await act(`for(const sheet of document.styleSheets) for(const r of sheet.cssRules) if(r instanceof CSSMediaRule && r.conditionText.includes('prefers-reduced-motion')) r.media.mediaText='all'`);
    await check("reduced motion","css('panel').transitionProperty==='opacity' && css('statusicon').animationName==='none' && css('dock').transitionProperty==='opacity'");
    if(phone){
      await act("key('Escape')");
      await resize(320,640);
      await check("narrow phone","box('dock').left>=0 && box('dock').right<=320 && box('dockhide').right<=320 && box('wheelbtn').left>=0 && livemic.scrollWidth<=livemic.clientWidth+1 && livemic.scrollHeight<=livemic.clientHeight+1");
      await menu("gear");await click("tab-settings");await click("movebtn");await click("dockhide");
      await check("narrow phone pad and restore","box('joywrap').right<box('dockshow').left && box('dockshow').right<=innerWidth && canTap(dockshow)");
      await click("dockshow");await act("key('Escape')");
    }
    await check("errors","!errors.length && view.getContext('webgl2').getError()===0");
    console.log(tag,await js("errors.slice(0,4)"));
    // Docs are separate pages. Each button leaves the app, and Back returns to the address it came from.
    const app="window.broskiLive && window.el && document.fonts.status==='loaded'";
    const from=await js("location.href");
    for(const [place,open] of [
      ["Edit",async()=>{await menu("gear");await click("edit-guide",0);}],
      ["Settings",async()=>{await menu("gear");await click("tab-settings");await click("info",0);}],
      ["the stage",async()=>{
        if(phone)await click("morebtn");
        await js("window.docsButton="+(phone?"[...moremenu.children].find(b=>b.textContent.trim()==='Docs')":"aboutfab")+";void 0");
        await check("Docs button","canTap(docsButton)");
        await act("docsButton.click()",0);
      }],
    ]){
      await open();
      await check("Docs open from "+place,await until("location.pathname==='/docs.html' && document.readyState==='complete' && document.querySelector('article h1')"));
      await check("Docs came from "+place,`document.querySelector('#back').href===${JSON.stringify(from)}`);
      if(place==="Edit"){
        await check("Docs list six pages",`document.querySelectorAll('.side .links a').length===6 && document.querySelector('.menu').open===${!phone} &&
          document.querySelector('.side [aria-current=page]').pathname==='/docs.html' && document.documentElement.scrollWidth<=innerWidth`);
        await check("every Docs page loads",await js(`(async()=>(await Promise.all([...document.querySelectorAll('.side .links a')].map(async a=>{
          const page=new DOMParser().parseFromString(await (await fetch(a.href)).text(),'text/html');
          return !!page.querySelector('article h1') && page.querySelector('.side [aria-current=page]')?.getAttribute('href')===a.getAttribute('href');
        }))).every(Boolean))()`)==="true");
      }
      await js("document.querySelector('#back').click();void 0");
      if(!await until(app)) throw Error("The app did not return from Docs");
      await sleep(500);
    }
    // Links to the old About window still reach the right page and section.
    for (const [hash,page] of [["share","/docs/share.html"],["costs","/docs/share.html"],["credits","/docs/credits.html"]]) {
      await outer(`app.src='/?article=${hash}#${hash}'`);
      await check("old link to "+hash,await until(`location.pathname==='${page}' && document.readyState==='complete' && document.querySelector('article h1') &&
        ('${hash}'!=='costs' || location.hash==='#costs' && document.getElementById('costs')?.open && document.getElementById('costs').getBoundingClientRect().top<innerHeight)`));
    }
    await js("localStorage.setItem('broski-style','clay')");
    await outer("app.src='/?returning=1'");
    await check("saved choice",await until("window.broski?.styleId==='clay'"));
    await outer("app.src='/?style=person'");
    await check("link overrides saved choice",await until("window.broski?.styleId==='person' && window.__personReal?.ready"));
  }finally{await bear("close",id);server.close();}
}
function livemicReady(s){return /ready|busy/.test(s);}
const modes=process.argv[3] && process.argv[3]!=="both"?[process.argv[3]]:["desktop","iphone"];
// Count a crash as a failure, so one stale step can't hide the other size.
await Promise.all(modes.map(mode=>suite(mode==="iphone").catch(e=>{failed++;console.error("FAIL",mode,"stopped early:",e.message);})));
console.log({passed,failed,out});
if(failed)process.exitCode=1;
