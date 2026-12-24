// In-page checks for v61-test. The isolated BrowserBear frame supplies the device APIs.
export async function checkExpressions() {
  const b = window.broski;
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  const results = [];
  b.debugStill = b.debugFreeze = b.blinkHold = true;
  b.debugScale = 1;
  b.focus("face");
  await wait(1500); // Camera easing runs on wall time, even with a stepped pose clock.
  const ctx = new OffscreenCanvas(480, 540).getContext("2d", { willReadFrequently:true });
  // Sample the rendered face, independent of the dock, DPR and viewport. The old screen
  // crop missed parts of the face on mobile and included the open inspector on desktop.
  async function frame(seconds) {
    b.debugAdvance(seconds);
    await new Promise(resolve => {
      b.onClipFrame = () => {
        const width = b.canvas.width * 540 / b.canvas.height;
        ctx.drawImage(b.canvas,(480-width)/2,0,width,540);
        b.onClipFrame = null;
        resolve();
      };
    });
    return ctx.getImageData(0,0,480,540).data;
  }
  function diff(a,c,x0=140,y0=150,x1=340,y1=395) {
    let n=0;
    for(let y=y0;y<y1;y++) for(let x=x0;x<x1;x++) {
      const i = (480*y+x)*4;
      if (Math.max(...[0,1,2].map(j=>Math.abs(a[i+j]-c[i+j])))>12) n++;
    }
    return n;
  }
  async function reset() {
    if (b.isAsleep()) b.perform("sleep");
    b.clips=[]; b.angryHoldUntil=-1;
    b.setFeelingMix(null); b.setFeeling("calm"); b.setAssist(null); b.setFace(null);
    b.setTracking(null); b.setVoiceLevel(null); b.holdLook(null); b.setEyesClosed(false);
    return frame(4);
  }
  // The camera eases by drawn frame, so a busy machine needs longer. A face that never rests still fails.
  let calm = await reset(), noise = Infinity;
  for(const end=performance.now()+12000; noise>=100 && performance.now()<end;) {
    await wait(250);
    const next = await reset();
    noise = diff(calm, next); calm = next;
  }
  results.push(["calm", noise<100, noise]);
  // Copy face supplies the same lip gap to the generic and calibrated paths.
  // A fast closure should reach the rendered jaw on the next frame.
  const tracked = { yaw:0, pitch:0, roll:0, blinkL:0, blinkR:0, jaw:1 };
  b.setTracking(tracked);
  b.setRawFace({ jawOpen:1 }, 40);
  await frame(2);
  results.push(["tracked jaw opens", window.__realExpr[0] > .98]);
  b.setTracking({ ...tracked, jaw:0 });
  b.setRawFace({ jawOpen:0 }, 40);
  await frame(.05);
  results.push(["tracked jaw closes promptly", window.__realExpr[0] < .05, window.__realExpr[0]]);
  b.setRawFace(null);
  b.setTracking(tracked);
  await frame(1);
  results.push(["jaw with tracking alone", window.__realExpr[0] > .98]);
  await reset();
  const groups = {
    setFeeling:"warm listening curious thinking unsure delighted startled angry deflated",
    setFace:"joy playful warm agree listen anger sad surprise curious think unsure",
    perform:"angry blink doubleBlink winkLeft winkRight smile tilt nod shake lookAround surprised squint think listen sleep",
    setAssist:"loading searching thinking enter listening speaking typing reading done error waiting offline",
  };
  const peaks = {blink:.1,doubleBlink:.1,winkLeft:.34,winkRight:.34,smile:.81,tilt:.765,nod:.54,shake:.585,lookAround:1.35,surprised:.63,squint:.72,think:1.17,listen:1.35};
  for(const [action,values] of Object.entries(groups)) {
    for(const name of values.split(" ")) {
      const before = await reset();
      b[action](name);
      if(action==="perform" && name==="angry") b.holdAngry(60);
      const intervals = action==="setAssist" ? [1.2,1.1,1.3] : [action==="perform" ? peaks[name]??3 : 3];
      let best=0;
      for(const t of intervals) best=Math.max(best,diff(before,await frame(t)));
      results.push([action+" "+name,best>Math.max(300,noise*3),best]);
    }
  }
  await reset();
  async function change(key,value) {
    const count=b.personStats().builds;
    b.setPerson({...b.getPerson(),[key]:value});
    for(let i=0;i<100 && b.personStats().builds===count;i++) await wait(30);
    if(b.getPerson()[key]!==value) throw Error("Failed to change "+key);
    return frame(3);
  }
  b.focus("eyes");
  await wait(1500);
  const brown = await change("eyeColor",0);
  const blue = await change("eyeColor",6);
  const bold = await change("brow",3);
  for (const [a,c,label] of [[brown,blue,"eye colour"],[blue,bold,"brow"]]) {
    // Ensure the change reaches both eyes, not just the selected swatch.
    const counts=[diff(a,c,0,0,240,540),diff(a,c,240,0,480,540)];
    results.push([label,Math.min(...counts)>100,counts]);
  }
  b.focus("full");
  // The tie and the bun are behind the skull. Compare their silhouettes from the side.
  b.setCamera(1.22,0,3.9);
  await wait(1500);
  const pony=await change("hair",5);
  const bun=await change("hair",6);
  const count=diff(pony,bun,0,0,480,480);
  results.push(["bun and ponytail",count>200 && window.__cards?.style==="bun",count]);
  results.push(["WebGL", b.canvas.getContext("webgl2").getError()===0 && !window.errors.length]);
  return results;
}

// Exercise real Chat handlers. Inject recognizer events and HTTP outcomes rather
// than contacting a user's microphone or consuming live voice quota.
export async function checkVoice() {
  const live=window.broskiLive;
  const phone=location.search.includes("taptalk");
  const results=[], requests=[], replies=[], issues=[];
  const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const check=(label,ok,detail)=>results.push([label,!!ok,detail]);
  async function until(test,label,ms=6000){
    const end=performance.now()+ms;
    while (!test()) {
      if(performance.now()>=end)throw Error(label+" in "+live.phase()+" / "+livemic.dataset.ptt);
      await wait(30);
    }
  }
  let chatStatus=200, audioStatus=200;
  const fetchFixture=window.fetch;
  window.fetch=async (url,options)=>{
    if(url==="/api/chat"){
      const text=JSON.parse(options.body).messages.at(-1).text;
      requests.push(text);
      await wait(125);
      return Response.json({reply:"A reply to "+text,feeling:"warm"},{status:chatStatus});
    }
    if(url==="/api/tts" && audioStatus!==200) return Response.json({error:"upstream"},{status:audioStatus});
    return fetchFixture(url,options);
  };
  const mic=()=>window.speech && live.recStats().alive;
  const ready=()=>live.phase()==="tap" || (live.phase()==="listening" && mic());
  const noOverlap=setInterval(()=>{
    if(window.speech && (["speaking","thinking"].includes(live.phase()) || vis("sayin"))) issues.push(live.phase());
  },20);
  const submit=text=>{sayin.value=text;saybox.requestSubmit();};
  const tap=async()=>{ptr("down");await wait(70);ptr("up");click("livemic");};
  const hear=async()=>until(mic,"mic");
  const answer=async()=>{
    await until(()=>live.phase()==="speaking","reply");
    replies.push(live.lastReply());
    check("interrupt available",vis("livestop") && /interrupt/i.test(livemic.ariaLabel));
    await until(()=>ready() || (vis("sayin") && live.phase()==="listening"),"reply complete");
  };
  const hold=async text=>{
    const n=requests.length;
    ptr("down");await hear();say(text);ptr("up");
    await answer();
    check(text+" sent once",requests.length===n+1 && requests.at(-1)===text,requests.at(-1));
  };
  if(!window.SpeechRecognition){
    await tap();
    check("no recognition opens text",vis("sayin") && live.earOn());
    check("chat uses regular local type",["sayin","liveyou","livetext"].every(id=>{
      const style=getComputedStyle(document.getElementById(id));
      // Notices are smaller than replies. The text box stays at 16 px, or iPhone zooms in on it.
      const least=id==="livetext" && livebar.dataset.kind==="info" ? 14 : 16;
      return style.fontFamily.startsWith("Arial") && style.fontWeight==="400" && parseFloat(style.fontSize)>=least;
    }));
    submit("how does sound travel");
    await answer();
    check("text without recognition",live.source()==="ai" && vis("sayin") && !window.speech);
    audioStatus=502;
    submit("what makes thunder");
    await answer();
    check("device voice answers when an admin allows it",live.voice.state().last==="device" && window.deviceSpoken===live.lastReply(),[live.voice.state().last,window.deviceSpoken]);
    audioStatus=200;
    click("sayclose");
    check("exit text-only chat",!live.earOn() && !vis("sayin") && !issues.length && !errors.length);
    clearInterval(noOverlap);
    return results;
  }

  // The release can land in a different window. Also deliver an old recognition
  // result after cancellation and wait through the microphone watchdog.
  click("talkspace");
  key(" ");await hear();say("discard this hold");
  const cancelled=window.speech, opened=live.recStats().made;
  click("livemic");
  check("another activation preserves a Space hold",window.speech===cancelled && livemic.dataset.ptt==="held");
  window.dispatchEvent(new Event("blur"));
  cancelled.onresult({resultIndex:0,results:[{isFinal:true,0:{transcript:"late words"}}]});
  await wait(1200);
  check("losing focus cancels without restarting recognition",
    live.phase()==="tap" && !window.speech && live.recStats().made===opened && !requests.length);
  key(" ");
  check("next Space works without the lost keyup",livemic.dataset.ptt==="held" && !!window.speech);
  key("Escape");key(" ","keyup");
  await wait(120);
  check("Escape discards the hold and keeps the mic idle",
    live.phase()==="tap" && !window.speech && !requests.length);

  // A second input must not release a hold that belongs to the pointer.
  ptr("down");await hear();say("keep holding");
  key(" ");key(" ","keyup");
  check("Space cannot send a pointer hold",livemic.dataset.ptt==="held" && !!window.speech);
  ptr("cancel");await wait(180);
  check("pointer cancellation waits for a new press",
    live.phase()==="tap" && !window.speech && !requests.length);

  // Exercise the 45-second limit while the pointer is in the cancel region.
  const timer=window.setTimeout;
  let expire;
  window.setTimeout=(fn,ms,...args)=>{
    if(ms===45000) expire=fn;
    return timer(fn,ms,...args);
  };
  try { ptr("down"); } finally { window.setTimeout=timer; }
  await hear();say("discard this too");ptr("move",true);
  expire();ptr("up",true);await wait(180);
  check("time limit respects slide to cancel",
    live.phase()==="tap" && !window.speech && !requests.length);
  click("talkspace");click("endchat");

  recQueue.push("not-allowed");
  click("earbtn");
  await until(()=>vis("sayin"),"blocked mic");
  check("blocked mic explains typing",live.phase()==="tap" && /microphone/i.test(livetext.textContent) && /type/i.test(livetext.textContent));
  click("sayclose");
  check("permission retry",vis("livemic") && /try again/i.test(livemic.ariaLabel));
  await hold("what is an ocean");
  await hold("what is a lake");
  await hold("what is a river");
  await hold("what is a stream");
  check("four distinct replies",new Set(replies).size===4);
  check("ready between turns",phone ? live.phase()==="tap" && !window.speech : !!mic());
  if(!phone) {
    // Hands-free desktop still submits final speech after a pause.
    recQueue.push("not-allowed");
    speech.onresult({resultIndex:0,results:[{isFinal:true,0:{transcript:"tell me about birds"}}]});
    await answer();
    await until(()=>live.phase()==="tap","refused auto-restart");
    check("retry after auto-restart refused",!vis("sayin") && vis("livemic") && requests.at(-1)==="tell me about birds");
  }
  // Keep the first recogniser through a slow permission prompt. No click restart.
  const starts=live.recStats().made;
  recQueue.push("silent");
  await tap();
  check("one pending start after tap",live.recStats().made===starts+1 && livemic.dataset.ptt==="latched" && !!window.speech);
  await until(ready,"silent mic watchdog",16000);
  check("silent session recovered",live.recStats().recycles>0 && (phone ? live.phase()==="tap" : !!mic()));
  await hold("can you hear this");
  click("livekb");
  await wait(650);
  check("typing keeps microphone off",vis("sayin") && !window.speech);
  submit("tell me about flowers");
  await answer();
  check("typing returns a reply",live.source()==="ai" && requests.at(-1)==="tell me about flowers" && vis("sayin"));
  click("sayclose");await until(ready,"voice after typing");

  let before=requests.length;
  ptr("down");await hear();say("discard these words");ptr("move",true);ptr("up",true);
  await until(ready,"cancel");
  check("slide cancels",requests.length===before && !livemic.classList.contains("held") && !window.speech);
  ptr("down");await hear();say("are you there");ptr("up");
  await until(()=>live.phase()==="speaking","interrupt");
  click("livestop");await hear();
  check("stop resumes listening immediately",live.phase()==="listening" && !live.voice.playing);
  await hold("is that a mountain");

  // Switching to a keyboard or getting an unsolicited recognition end is not a send gesture.
  await tap();await hear();say("unfinished dictation");
  click("livekb");await wait(400);click("sayclose");await wait(400);
  check("switch to text clears pending speech",livemic.dataset.ptt!=="latched" && !/unfinished dictation/i.test(livetext.textContent));
  click("endchat");
  await tap();await hear();before=requests.length;
  say("keep this until I tap");speech.stop();await wait(1500);
  check("recognition end waits for Send",requests.length===before && livemic.dataset.ptt==="latched");
  if(livemic.dataset.ptt==="latched"){await tap();await answer();}
  check("send retained transcript once",requests.length===before+1 && requests.at(-1)==="keep this until I tap");
  click("endchat");
  // A deliberate second press can interrupt the pending request immediately.
  await tap();await hear();say("let me rephrase");await tap();
  await until(()=>live.phase()==="thinking","tap send");
  ptr("down");await hear();say("what is a forest");ptr("up");
  await answer();
  check("immediate interruption replaces pending reply",live.lastReply().includes("what is a forest"));
  click("endchat");
  recQueue.push("service-not-allowed");
  click("earbtn");await wait(350);
  check("blocked mic in a fresh chat",vis("sayin") && /microphone/i.test(livetext.textContent));
  click("endchat");

  audioStatus=502;
  await hold("tell me about rain");
  check("failed voice shows a caption and stays silent",!window.deviceSpoken && live.voice.state().last!=="device" &&
    livetext.textContent.trim()===live.lastReply(),[window.deviceSpoken,livetext.textContent]);
  audioStatus=200;chatStatus=502;
  await hold("tell me about clouds");
  check("transient chat error uses local reply",live.source()==="local" && live.voice.state().last==="eleven",[live.source(),live.voice.state()]);
  chatStatus=200;
  await hold("tell me about storms");
  check("AI returns on next turn",live.source()==="ai");
  chatStatus=503;
  await hold("tell me about wind");
  before=requests.length;
  ptr("down");await hear();say("tell me a joke");ptr("up");await answer();
  check("service cooldown preserves chat",live.source()==="local" && requests.length===before && live.lastReply().length>4);
  click("endchat");
  clearInterval(noOverlap);
  check("end releases mic and keeps dock",!live.earOn() && !window.speech && live.phase()==="off" && !vis("livebar") && vis("livemic"));
  check("no microphone during typing or replies",!issues.length,issues.slice(0,3));
  check("no errors",!errors.length,errors);
  return results;
}
