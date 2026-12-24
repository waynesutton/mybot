// Drive the rendered blendshapes with the same voice sampler used during playback.
// No audio, network API calls, camera access or changes to saved portraits.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { defaultPerson, portraits } from "../src/person-params.ts";
import { estimateCues, lipsAt } from "../src/speech-shapes.ts";

const run=promisify(execFile), bear=async(...args)=>(await run("browserbear",[...args,"--profile","agent"],{encoding:"utf8",timeout:90000,maxBuffer:1e7})).stdout.trim();
const port=process.argv[2]||"47430";
const base=port==="prod"?"https://secret-bass-765.convex.site":"http://127.0.0.1:"+Number(port);
// Sweeps the named looks, or runs everything that needs one face when there are none.
async function verify(looks, sounds, names){
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  for(let i=0;i<150&&!window.__personReal?.ready;i++)await wait(60);
  if(!window.__personReal?.ready)throw Error("Renderer unavailable");
  const scene=window.broski;
  scene.debugFreeze=scene.debugStill=scene.blinkHold=true;
  let maxJaw=0,maxSeal=0,minVowel=1,views=0;
  const gl=()=>scene.canvas.getContext("webgl2").getError();
  async function frame(dt=.15){
    scene.debugAdvance(dt);
    return new Promise(resolve=>{
      scene.onClipFrame=()=>{
        scene.onClipFrame=null;
        resolve(window.__realExpr[0]);
      };
    });
  }
  scene.setFeeling("startled");
  scene.setAssist("speaking");
  // Chrome can report "playing" well before currentTime advances. A held
  // audio clock must not animate the first vowel and then replay it.
  const voice=window.broskiLive.voice;
  const audio=voice.el, envelope=voice.envelope;
  const data=new ArrayBuffer(4);
  voice.speech.set(data,{text:"ma",cues:[{sound:"m",start:0,end:.16},{sound:"a",start:.16,end:.4}]});
  voice.envelope=async()=>({step:.02,v:new Float32Array(20).fill(1),bands:new Float32Array(80)});
  const player=voice.el={
    currentTime:.04,duration:.4,paused:true,
    pause(){this.paused=true;},
    async play(){this.paused=false;this.onplaying();}
  };
  let started;
  const ready=new Promise(resolve=>{started=resolve;});
  const playback=voice.play(data,src=>{scene.setVoiceSource(src);if(src)started();});
  await ready;
  const initial=await frame();
  await wait(180);
  const held=await frame();
  player.currentTime=.24;
  const resumed=await frame();
  voice.stop();
  const stopped=await playback;
  voice.el=audio;
  voice.envelope=envelope;
  if(initial>.005 || held>.005 || resumed<.2 || stopped!=="stopped" || scene.voiceSrc) {
    throw Error("Playback clock "+JSON.stringify({initial,held,resumed,stopped}));
  }
  let amplitude=1;
  const sample=()=>amplitude;
  scene.setVoiceSource(sample);
  for (const name of names){
    const look=looks[name], previous=scene.personStats().builds;
    scene.setPerson(look);
    for(let k=0;k<50&&scene.personStats().builds===previous;k++)await wait(30);
    if(scene.personStats().builds===previous)throw Error("Look failed to load "+name);
    for (const [crop,yaw] of [["full",0],["face",.53],["eyes",-.55],["mouth",.2]]){
      scene.focus(crop);
      scene.setCamera(yaw,.02,crop==="full"?4:3);
      sample.lips={jaw:1,round:0,stretch:.25,press:0};
      amplitude=1;
      const vowel=await frame();
      minVowel=Math.min(minVowel,vowel);
      maxJaw=Math.max(maxJaw,vowel);
      sample.lips={jaw:.8,round:0,stretch:0,press:1};
      const seal=await frame(.05);
      sample.lips=undefined;
      amplitude=0;
      const gap=await frame(.05);
      maxSeal=Math.max(maxSeal,seal,gap);
      views++;
    }
  }
  scene.setVoiceSource(null);
  if(names.length)return {views,minVowel,maxJaw,maxSeal,gl:gl()};
  scene.setFeeling("calm");
  let previewPeak=0,previewMin=1;
  for(let i=0;i<42;i++){
    const jaw=await frame(.1);
    previewPeak=Math.max(previewPeak,jaw);
    previewMin=Math.min(previewMin,jaw);
  }
  scene.setAssist(null);
  scene.setFeeling("delighted");
  const smile=await frame(1.4);
  scene.setFeeling("warm");
  const warm=await frame(1.4);
  scene.setFeeling(null);
  const articulation=[], spoken=[];
  scene.setFeeling("thinking");
  for (const speech of [0,1,2]) {
    scene.setPerson({...looks.Nola,speech});
    sample.lips={jaw:.74,round:.75,stretch:0,press:0,bite:0,tongue:0};
    amplitude=1;
    scene.setVoiceSource(sample);
    const vowel=await frame(.25);
    const round=scene.faceWeights().mouthFunnel;
    sample.lips={jaw:.8,round:0,stretch:0,press:1,bite:0,tongue:0};
    const closed=await frame(.05);
    articulation.push({vowel,round,closed});
    // Inspect the actual jaw and lip morphs. Thinking normally purses the
    // lips, but it must yield to speech and return when the voice stops.
    const poses={};
    for (const [sound,pose] of Object.entries(sounds)) {
      sample.lips=pose;
      const jaw=await frame(.12);
      const weights=scene.faceWeights();
      poses[sound]={jaw,round:window.__realExpr[10],pucker:weights.mouthPucker??0,
        bite:weights.lowerLipBite,tongue:weights.tongueUp,press:weights.lipPress};
    }
    spoken.push(poses);
  }
  scene.setVoiceSource(null);
  await frame(.8);
  const restingPucker=scene.faceWeights().mouthPucker??0;
  scene.setFeeling(null);
  // An M can have a closed jaw and still fold the lips too far inward.
  // Compare visible lipstick against the same face at rest.
  scene.debugScale=1;
  scene.setPerson({...looks.Hana,lipColor:9,lipCoverage:100,lipGloss:0});
  scene.focus("mouth","detail");
  scene.setCamera(0,-.02,.72);
  // Framing eases on real display frames even when the pose clock is frozen.
  await wait(950);
  scene.setVoiceSource(sample);
  async function lipstickArea(pose) {
    sample.lips=pose;
    await frame(1.5);
    const {px}=await scene.capture();
    let red=0;
    for(let i=0;i<px.length;i+=4) if(px[i]-px[i+1]>85 && px[i]-px[i+2]>55) red++;
    return red;
  }
  const neutral=await lipstickArea(sounds[" "]);
  const pressed=await lipstickArea(sounds.m);
  const retained=pressed/neutral;
  scene.setVoiceSource(null);
  scene.setTracking({yaw:0,pitch:0,roll:0,blinkL:0,blinkR:0,jaw:0});
  const lipShapes=[];
  for (const [jawOpen,mouthPucker,mouthFunnel] of [[0,1,0],[.27,0,1],[0,0,0]]) {
    scene.setRawFace({jawOpen,mouthPucker,mouthFunnel});
    const jaw=await frame(1.5);
    lipShapes.push({jaw,round:window.__realExpr[10]});
  }
  return {previewPeak,previewMin,smile,warm,articulation,spoken,restingPucker,retained,lipShapes,gl:gl()};
}
const looks=Object.fromEntries(Object.entries(portraits).map(([name,look])=>[name,{...defaultPerson(),...look}]));
const sounds=Object.fromEntries(["oh","oo","w","sh","ee","m","b","p","f","v","l"," "].map(s=>[s,lipsAt(estimateCues(s,.16),0,1)]));
async function measure(names){
  const id=await bear("open",base+"/?style=person","--id");
  try{return JSON.parse(await bear("eval",id,"("+verify+")("+JSON.stringify(looks)+","+JSON.stringify(sounds)+","+JSON.stringify(names)+")"));}
  finally{await bear("close",id);}
}
// One browser call can last 20 seconds, so three tabs share the portraits in small batches.
const all=Object.keys(looks), batches=Array.from({length:Math.ceil(all.length/6)},(_,i)=>all.slice(i*6,i*6+6)), sweeps=[];
await Promise.all([0,1,2].map(async()=>{for(let names;(names=batches.shift());)sweeps.push(await measure(names));}));
{
  const result=await measure([]);
  console.log(result);
  assert.equal(sweeps.reduce((n,s)=>n+s.views,0),4*all.length);
  for(const s of sweeps)assert.ok(s.minVowel>.45 && s.maxJaw<.6 && s.maxSeal<.03 && s.gl===0,JSON.stringify(s));
  assert.ok(result.previewPeak>.16 && result.previewPeak<.6 && result.previewMin<.03);
  assert.ok(result.smile>.045 && result.smile<.12 && result.warm<.01);
  const [soft,normal,strong]=result.articulation;
  assert.ok(soft.vowel<normal.vowel && normal.vowel<strong.vowel && strong.vowel<.6);
  assert.ok(soft.round<normal.round && normal.round<strong.round && result.articulation.every(p=>p.closed<.005));
  for(const poses of result.spoken){
    const {oh,oo,w,sh,ee,m}=poses;
    assert.ok(oh.jaw>oo.jaw+.07 && oo.jaw>w.jaw+.07 && w.jaw>0);
    assert.ok(oo.round>=oh.round && oh.round>sh.round && sh.round>ee.round && w.round>.55);
    assert.ok([m,poses.b,poses.p].every(p=>p.jaw<.005 && p.round<.005 && p.press===1));
    assert.ok([poses.f,poses.v].every(p=>p.bite>.85 && p.jaw>0 && p.jaw<ee.jaw));
    assert.ok(poses.l.tongue>.5 && poses[" "].tongue===0 && poses[" "].bite===0);
    assert.ok(Object.values(poses).every(p=>p.pucker===0));
  }
  assert.ok(result.retained>.75 && result.retained<1,"M should gently compress the lips");
  assert.ok(result.restingPucker>.1,"Thinking resumes after speech");
  const [kiss,open,rest]=result.lipShapes;
  assert.ok(kiss.jaw<.01 && kiss.round>.85 && open.jaw>.25 && open.round>.7 && rest.jaw<.01 && rest.round<.01);
  assert.equal(result.gl,0);
  console.log("All starting looks and crops passed the jaw, lip closure and quiet gap checks");
}
