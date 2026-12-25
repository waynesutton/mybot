// Run with a local Vite port. Grow every curl, braid and loc in Node, then draw
// each hairstyle, facial hair shape and color in the real renderer.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { CLIPPED, COIL_FLOATS, CARD_FLOATS, CORE_FLOATS, COIL_STYLES, growCoils, partAt } from "../src/person-coils.ts";
import { hairEdge } from "../src/person-groom.ts";
import * as P from "../src/person-params.ts";

const seeded = seed => () => (seed = (Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
const size = (a,b,c) => Math.hypot(a,b,c);

// The menu lists every style once, and names line up with the saved numbers.
const styles = P.pMax("hair")+1;
assert.equal(P.HAIR_STYLES.length,styles);
assert.equal(P.HAIR_KEYS.length,styles);
assert.deepEqual(P.HAIR_GROUPS.flatMap(g=>g.styles).sort((a,b)=>a-b),Array.from({length:styles},(_,i)=>i));
assert.equal(P.FACIAL_HAIR.length,P.pMax("beard")+1);
assert.equal(P.HAIR.length,P.HAIR_NAMES.length);
assert.equal(new Set(P.HAIR).size,P.HAIR.length);
for (const key of Object.keys(COIL_STYLES)) assert.ok(P.HAIR_KEYS.includes(key),key+" is not in the menu");

// Older links end before the new settings and keep every value they had.
const zuri = {...P.defaultPerson(),...P.portraits.Zuri}, code = Buffer.from(P.encodePerson(zuri),"base64url");
const older = P.decodePerson(code.subarray(0,1+P.P_KEYS.indexOf("hairVolume")).toString("base64url")), fresh = P.defaultPerson();
P.P_KEYS.forEach((key,i) => assert.equal(older[key],i<P.P_KEYS.indexOf("hairVolume") ? zuri[key] : fresh[key],key));
const custom = {...zuri,hairColor:P.CUSTOM_HAIR,hairRed:58,hairGreen:123,hairBlue:213};
assert.equal(P.hairHex(P.decodePerson(P.encodePerson(custom))),"#3a7bd5");

// Shuffle stays natural most of the time, and coily hair follows deeper skin.
const people = Array.from({length:1200},(_,i)=>P.randomPerson(seeded(i*7919+3)));
assert.deepEqual(P.HAIR_GROUPS.map(g=>g.label), ["Close cuts","Straight and wavy","Tied back","Braids and locs","Afros and curls"]);
const textured = P.HAIR_GROUPS.filter(g=>["Close cuts","Afros and curls","Braids and locs"].includes(g.label)).flatMap(g=>g.styles);
const share = (list,test) => list.filter(test).length/list.length;
const deep = people.filter(p=>p.skin>=8), pale = people.filter(p=>p.skin<=2);
assert.ok(share(deep,p=>textured.includes(p.hair))>.6 && share(pale,p=>textured.includes(p.hair))<.4);
assert.ok(share(people,p=>p.hairColor>=19)<.2 && people.every(p=>p.hairColor<P.CUSTOM_HAIR));
assert.ok(share(deep,p=>[5,6,7,8].includes(p.hairColor))<.05);
for (const p of people) assert.deepEqual(P.decodePerson(P.encodePerson(p)),P.clampPerson(p));

// A plain egg stands in for the scalp.
function head(width, line=0) {
  const pos = [], normal = [], indices = [];
  for (let i=0; i<=56; i++) for (let j=0; j<112; j++) {
    const t = i/56*2.9, a = j/112*Math.PI*2, n = [Math.sin(t)*Math.sin(a),Math.cos(t),Math.sin(t)*Math.cos(a)];
    pos.push(.075*width*n[0],.056+.094*n[1],-.010+.100*n[2]); normal.push(...n);
    const current = i*112+j, next = i*112+(j+1)%112;
    if (i) indices.push(current,next,next-112,next-112,current-112,current);
  }
  const edge = p => hairEdge(...p,.028,width,line);
  return {pos:new Float32Array(pos),normal:new Float32Array(normal),indices:new Uint32Array(indices),eyeY:.028,width,edge,fade:p=>p[1]-.06,tie:[0,.115,-.085]};
}
let grown = 0, slowest = 0;
for (const [name,style] of Object.entries({...COIL_STYLES,...CLIPPED})) {
  for (const [volume,curl,part,width] of [[50,50,0,1],[0,0,0,.82],[100,100,1,1.18],[51,50,3,1]]) {
    const look = {volume,curl,part,line:volume/100}, scalp = head(width,look.line), start = performance.now();
    if (name==="buzz") scalp.fade = () => 1;
    const hair = growCoils(style,scalp,look,seeded(9)), label = [name,volume,curl,part,width].join(" ");
    slowest = Math.max(slowest,performance.now()-start);
    for (const list of [hair.cards,hair.coils,hair.core]) assert.ok(list.every(Number.isFinite),label+" has a hole in it");
    assert.ok(hair.cards.length%CARD_FLOATS===0 && hair.coils.length%COIL_FLOATS===0 && hair.core.length%CORE_FLOATS===0,label);
    assert.ok(hair.cards.length/CARD_FLOATS>150,label+" is thin");
    if (style.kind==="clipped") {
      assert.ok(hair.coils.length/COIL_FLOATS>500,label+" missing short curls");
      assert.ok(hair.coils.length/COIL_FLOATS<12000,label+" too many individual strands");
      for (let i=0; i<hair.coils.length; i+=COIL_FLOATS) {
        const p = hair.coils.subarray(i,i+3);
        assert.ok(scalp.edge(p)>-.008,label+" grows on bare skin");
        if (part && p[2]>-.012 && p[1]>.048) assert.ok(Math.abs(p[0]-partAt(part,p[2]))>.00199,label+" crosses the part");
      }
    }
    // Curls cover the dark core from every side, or it shows as a black disc.
    const middle = [0,1,2].map(k => hair.core.reduce((sum,v,i) => sum+(i%CORE_FLOATS===k ? v : 0),0)/(hair.core.length/CORE_FLOATS || 1));
    const from = (x,y,z) => [x-middle[0],y-middle[1],z-middle[2]];
    const reach = new Map(), key = (x,y,z) => Math.round(Math.atan2(x,z)*3)+","+Math.round(Math.atan2(y,Math.hypot(x,z))*3);
    for (let i=0; i<hair.cards.length; i+=CARD_FLOATS) for (const k of [0,4,8,12]) {
      const [x,y,z] = from(...hair.cards.subarray(i+k,i+k+3)), d = size(x,y,z);
      reach.set(key(x,y,z),Math.max(reach.get(key(x,y,z)) ?? 0,d));
    }
    for (let i=0; i<hair.core.length; i+=CORE_FLOATS) {
      const [x,y,z] = from(...hair.core.subarray(i,i+3)), near = reach.get(key(x,y,z));
      if (near && y>0) assert.ok(size(x,y,z)<near+.012,label+" core shows at "+[x,y,z].map(v=>v.toFixed(3)));
    }
    grown++;
  }
  const again = () => growCoils(style,head(1),{volume:50,curl:50,part:0,line:0},seeded(9)).cards;
  assert.deepEqual(again(),again());
}
console.log(`${grown} heads of hair grew whole, covered their core and repeat exactly. Slowest ${slowest.toFixed(0)} ms`);

async function draw(looks) {
  const wait = ms => new Promise(r=>setTimeout(r,ms)), frame = document.createElement("iframe");
  frame.width = frame.height = 420; document.body.replaceChildren(frame); frame.src = "/?style=person";
  const win = frame.contentWindow;
  for (let i=0; i<200 && !win.__personReal?.ready; i++) await wait(60);
  if (!win.__personReal?.ready) throw Error("People renderer unavailable");
  const scene = win.broski, gl = scene.canvas.getContext("webgl2"), out = [];
  scene.debugFreeze = scene.debugStill = scene.blinkHold = true; scene.bgOn = true; scene.setFeeling(null);
  for (const [name,person] of looks) {
    const builds = scene.personStats().builds; scene.setPerson(person);
    for (let i=0; i<120 && scene.personStats().builds===builds; i++) await wait(25);
    if (scene.personStats().builds===builds) throw Error(name+" did not rebuild");
    const shots = [];
    // Above the forehead, how much lighter and how much redder than blue the hair is.
    scene.setCamera(0,0,4.6); scene.debugAdvance(1);
    const front = await scene.capture(), tone = [0,0]; let crown = 0;
    const row = y => (y*front.w+Math.round(front.w/2))*4, rows = Array.from({length:front.h},(_,y)=>y);
    const first = rows.findIndex(y=>front.px[row(y)+3]>200), last = rows.findLastIndex(y=>front.px[row(y)+3]>200);
    const [from,step] = last>front.h-4 ? [first,1] : [last,-1];
    for (let k=Math.round(front.h*.02); k<front.h*.055; k++) for (let x=-20; x<=20; x++) {
      const i = row(from+step*k)+x*4; tone[0] += (front.px[i]+front.px[i+1]+front.px[i+2])/3; tone[1] += front.px[i]-front.px[i+2]; crown++;
    }
    for (const yaw of [0,Math.PI]) {
      scene.setCamera(yaw,0,4.6); scene.debugAdvance(1);
      const {px} = await scene.capture(); let sum = 0, solid = 0;
      for (let i=0; i<px.length; i+=4) { solid += px[i+3]>200; sum = (sum*31+px[i]*3+px[i+1]*5+px[i+2]*7)%2147483647; }
      shots.push([sum,solid]);
    }
    out.push({name,shots,tone:tone.map(v=>v/crown),error:gl.getError()});
  }
  return JSON.stringify(out);
}
const later = promisify(execFile), port = Number(process.argv[2] ?? 5173);
const bear = async (...args) => (await later("browserbear",[...args,"--profile","agent"],{encoding:"utf8",timeout:110000,maxBuffer:1e7})).stdout.trim();
const base = {...P.defaultPerson(),skin:9,age:30,shirt:0};
const looks = [
  ...P.HAIR_STYLES.map((n,hair)=>["style "+n,{...base,hair}]),
  ...P.FACIAL_HAIR.slice(1).map((n,i)=>["facial hair "+n,{...base,hair:0,beard:i+1}]),
  ...["","cap","beanie","helmet","hat"].flatMap((n,hat)=>n ? [22,28,32,36,P.portraits.Sienna.hair].map(hair=>[n+" on "+P.HAIR_STYLES[hair],{...base,hair,hat}]) : []),
  ...["fade","buzz"].flatMap(id=>[["plain",0],["gray",P.SILVER_HIGHLIGHT],["honey",1]].map(([n,highlight])=>[id+" "+n,{...base,hair:P.HAIR_KEYS.indexOf(id),hairColor:0,highlight,age:60}])),
  ...[21,8,P.CUSTOM_HAIR].map(hairColor=>["color "+hairColor,{...base,hair:22,hairColor}]),
];
const tabs = 4, shares = Array.from({length:tabs},(_,i)=>looks.filter((_,k)=>k%tabs===i));
const drawn = (await Promise.all(shares.map(async share => {
  const id = await bear("open",`http://127.0.0.1:${port}/visi-license.txt`,"--id");
  try {
    await bear("eval",id,`window.pending=(${draw})(${JSON.stringify(share)}); true`);
    for (let i=0; i<16; i++) { const r = await bear("eval",id,'Promise.race([pending,new Promise(r=>setTimeout(()=>r("wait"),5000))])'); if (r.includes("[")) { const v = JSON.parse(r); return typeof v==="string" ? JSON.parse(v) : v; } }
    throw Error("Drawing timed out");
  } finally { await bear("eval",id,"document.body.replaceChildren(); true"); await bear("close",id); }
}))).flat();
assert.equal(drawn.length,looks.length);
for (const {name,error,shots} of drawn) { assert.equal(error,0,"WebGL error on "+name); assert.ok(shots.every(([,solid])=>solid>9000),name+" is missing"); }
// Cornrows lie flat on the scalp. Every other textured style stands out past a bald head.
// Compare shares, not pixel counts: the canvas has a quarter of the pixels on a 1x screen.
const bald = drawn.find(d=>d.name==="style "+P.HAIR_STYLES[0]).shots;
for (const id of Object.keys(COIL_STYLES).filter(id=>id!=="cornrows")) {
  const name = "style "+P.HAIR_STYLES[P.HAIR_KEYS.indexOf(id)], {shots} = drawn.find(d=>d.name===name);
  shots.forEach(([,solid],i)=>assert.ok(solid>bald[i][1]*1.013,`${name} drew no hair from the ${i ? "back" : "front"}`));
}
assert.equal(new Set(drawn.map(d=>d.shots.join())).size,looks.length,"Two looks draw the same picture");
// Gray stays at the temples, so the top of a close cut must not turn flat gray. Dye has to show there.
for (const id of ["fade","buzz"]) {
  const [plain,gray,honey] = ["plain","gray","honey"].map(n=>drawn.find(d=>d.name===id+" "+n).tone);
  assert.ok(gray[0]-plain[0]<14,`${id} turned gray on top: ${plain[0].toFixed(1)} to ${gray[0].toFixed(1)}`);
  assert.ok(honey[1]-plain[1]>20,`Honey highlights are missing on ${id}: ${plain[1].toFixed(1)} to ${honey[1].toFixed(1)}`);
  if (process.argv.includes("--tones")) console.log(id,{plain,gray,honey});
}
console.log(`${looks.length} styles, facial hair shapes, hats and colors drew from the front and back with no WebGL errors and no two alike`);
