// Run with Node 24. Exercise real guides without browser or GPU dependencies.
import assert from "node:assert/strict";
import { hairMotion } from "../src/person-hair-motion.ts";
import { looseHair, hairShade } from "../src/person-hair.ts";

function measure(cut, width) {
  const skull = new Float32Array([0, .15, 0, width, .06, 0, 0, .06, .098]);
  let seed = 17;
  const random = () => ((seed = Math.imul(seed,1664525) + 1013904223 >>> 0) / 4294967296);
  let maxX = 0, minY = 1, triangles = 0;
  let faceClearance = Infinity, chest = 0, tail = 0;
  const front = [], nape = [], bangs = [], part = [];
  const jawDepth = [0, 0];
  const shade = hairShade();
  looseHair(cut, skull, random, (points, sides, widths, _seed, layer) => {
    triangles += (points.length - 1)*2;
    assert.equal(points.length, widths.length);
    assert.equal(points.length, sides.length);
    if (layer === 1.43) bangs.push(points.at(-1));
    if (layer === 0) {
      if (cut === "fringe") part.push(points[0][0]/width);
      const ratio = widths.at(-1)/Math.max(...widths);
      // Long side locks can finish behind the shoulder. Group by root.
      if (points[0][2] > .03) front.push(ratio);
      if (points[0][2] < -.06) nape.push(ratio);
    }
    shade.mark(points, widths);
    points.forEach(([x,y,z],i) => {
      assert.ok(Number.isFinite(x+y+z));
      assert.ok(widths[i] > 0 && widths[i] < .02);
      assert.ok(Math.abs(Math.hypot(...sides[i])-1) < .001);
      maxX = Math.max(maxX, Math.abs(x));
      minY = Math.min(minY, y);
      // The outer edge of a ribbon can reach the lips before its centre does.
      if (cut === "bob" && y < -.02 && y > -.085) {
        const side = x < 0 ? 0 : 1;
        jawDepth[side] = Math.max(jawDepth[side], z + Math.abs(sides[i][2])*widths[i]/2);
      }
      if (z>.067 && y<.029 && y>-.068) faceClearance=Math.min(faceClearance,Math.abs(x));
      if (y<-.14 && z>.035) chest++;
      if (y<-.14 && z<-.075) tail++;
    });
  });
  assert.ok(triangles > 0 && triangles < 80000);
  if (cut === "fringe") {
    // Keep the off-centre part narrow across fits, with the longer
    // pieces outside the eyes and shorter, uneven tips over the brow.
    assert.ok(part.length && Math.max(...part)-Math.min(...part)<.13);
    const middle = bangs.filter(([x])=>Math.abs(x)<.55*width).map(p=>p[1]);
    assert.ok(Math.min(...middle)>.025 && Math.max(...middle)-Math.min(...middle)>.009);
    for (const side of [-1,1]) {
      assert.ok(bangs.some(([x,y])=>x*side>.7*width && y<.014));
    }
  }
  if (cut === "bob") {
    assert.equal(triangles, 50184);
    for (const depth of jawDepth) assert.ok(depth > .07 && depth < .088, "Bob should frame both cheeks behind the lips");
  }
  if (["cascade","pixie","tucked","lowpony"].includes(cut)) {
    // No free lock should cross the mouth. Only Cascade falls in front
    // of the shoulders. The pixie ends just below the nape.
    assert.ok(faceClearance > .49*width, cut+" mouth clearance");
    assert.equal(chest>0, cut==="cascade");
    assert.equal(tail>0, cut!=="pixie");
    if (cut==="pixie") assert.ok(minY>-.1 && minY<-.035);
    else assert.ok(minY<-.19);
  } else {
    // Keep the cut full at the back without square ends beside the face.
    assert.ok(front.length && nape.length);
    assert.ok(Math.max(...front) < Math.min(...nape));
    assert.ok(Math.max(...nape) < .3);
    if (["bob","shag","swept"].includes(cut)) assert.ok(minY > -.13 && minY < -.07);
    else assert.ok(minY < -.23);
  }
  const zones = new Float32Array(24);
  shade.bake(new Float32Array([0,.147,0, 0,-.045,.097]),new Float32Array([0,1,0, 0,0,1]),zones);
  assert.ok(zones[10] > zones[22] && zones[10] <= 1);
  return { minY, maxX, triangles };
}
for (const cut of ["bob","long","fringe","waves","shag","swept","cascade","pixie","tucked","lowpony"]) {
  const fit = measure(cut,.075);
  assert.deepEqual(measure(cut,.075), fit);
  assert.ok(measure(cut,.08).maxX > fit.maxX);
}
console.log("Hair fit, length, repeatability, shadow coverage and triangle limits passed");

// Same motion at very different refresh rates. Include pauses, a reset,
// a frame rendered twice, a camera orbit and lateral movement.
function yaw(angle, x = 0) {
  const c = Math.cos(angle), s = Math.sin(angle);
  return [c,0,-s,0, 0,1,0,0, s,0,c,0, x,0,0,1];
}
function turn(fps) {
  const update = hairMotion();
  const rotating = fps / 2;
  let peak = 0;
  for (let k=0; k<=rotating; k++) {
    const frame = update(yaw(k/rotating), k/fps);
    peak = Math.max(peak,frame.bend[1]);
    assert.ok(Math.abs(frame.trail[1]) <= peak);
    assert.equal(frame.bend[0],0);
    assert.equal(frame.bend[2],0);
  }
  assert.ok(peak>0.05 && peak<0.10);
  const pose = structuredClone(update(yaw(1),0.5));
  assert.deepEqual(update(yaw(0.1),0.5),pose);
  const decel = update(yaw(1),0.5+1/fps);
  assert.ok(decel.trail[1] > decel.bend[1]);
  for (let k=2; k<=fps; k++) update(yaw(1),0.5+k/fps);
  const rest = update(yaw(1),1.5);
  assert.ok([...rest.bend,...rest.trail].every(v=>Math.abs(v)<0.00001));
  return peak;
}
const peaks = [24,30,60,120].map(turn);
assert.ok(Math.max(...peaks)-Math.min(...peaks)<0.004);
const update = hairMotion();
const zero = structuredClone(update(yaw(0),0));
assert.ok(update(yaw(0,.005),.02,{yaw:0.1,pitch:0.07}).shift[0]<0);
const orbit = update(yaw(0,.005),.04,{yaw:0.16,pitch:0.12});
assert.ok(orbit.bend[1]<0 && orbit.bend[0]>0);
assert.deepEqual(update(yaw(1.2),.06),zero);
update(yaw(1),.08);
assert.deepEqual(update(yaw(1),1),zero);
console.log("Hair inertia, orbit, duplicate frames, settling and reset passed at 24–120 fps");

// A touch orbit turns the whole portrait around a stationary head. The
// ends lag on release, swing just past neutral and settle in under a second.
for (const fps of [20,24,30,60,120]) {
  for (const sign of [-1,1]) {
    const spin = hairMotion();
    let peak = 0, lag = 0, rebound = 0;
    for (let i=0; i<=1.5*fps; i++) {
      const t = i/fps;
      const {bend,trail} = spin(yaw(0),t,{yaw:sign*Math.min(.5,t)*2.5,pitch:0});
      peak = Math.max(peak,-sign*bend[1]);
      if (t>.5) {
        lag = Math.max(lag,sign*(bend[1]-trail[1]));
        rebound = Math.max(rebound,sign*trail[1]);
      }
      if (t===1.5) assert.ok(Math.abs(trail[1])<.00001);
    }
    assert.ok(peak>.085 && peak<.10);
    assert.ok(lag>.02 && rebound>.003 && rebound<.009);
  }
}
// Compare the free ends against the shorter sections on the same turn.
// They must carry momentum past neutral, then return without drift.
const swings = [];
for (const fps of [20,24,30,60,120]) for (const sign of [-1,1]) {
  const simulate = hairMotion();
  let peak = 0, recoil = 0;
  for (let k=0; k<=2*fps; k++) {
    const t=k/fps;
    const { swing, trail } = simulate(yaw(sign*Math.min(.5,t)*2),t);
    const tip = sign*swing[1];
    peak = Math.max(peak,tip);
    if (t>.5) recoil = Math.max(recoil,sign*trail[1]-tip);
    assert.ok(Math.abs(tip)<.16);
    if (t===2) assert.ok(Math.abs(tip)<.00002);
  }
  assert.ok(peak>.115 && recoil>.018);
  swings.push(peak);
}
assert.ok(Math.max(...swings)-Math.min(...swings)<.004);
console.log("Free ends follow through in both directions and settle at 20–120 fps");

// A vertical dance beat should lag as the root rises, move past neutral
// after the stop and settle identically in both sets of head coordinates.
const bounces = [];
for (const fps of [20,24,30,60,120]) {
  const move = hairMotion(), backup = hairMotion(5.2);
  let rebound = 0, peak = 0;
  for (let i=0; i<=2*fps; i++) {
    const t=i/fps, m=yaw(0);
    m[13]=.009*Math.cos(Math.min(t,.5)*4*Math.PI);
    const { shift } = move(m,t);
    m[13]*=5.2;
    assert.ok(Math.abs(shift[1]-backup(m,t).shift[1])<1e-8);
    assert.equal(shift[0],0);
    assert.equal(shift[2],0);
    if (t===.5) assert.ok(shift[1]<-.003);
    if (t>.5) rebound=Math.max(rebound,shift[1]);
    if (t===2) assert.ok(Math.abs(shift[1])<.000001);
    peak=Math.max(peak,Math.abs(shift[1]));
  }
  assert.ok(rebound>.001 && rebound<.003 && peak<.01);
  bounces.push(peak);
}
assert.ok(Math.max(...bounces)-Math.min(...bounces)<.0006);
console.log("Vertical beat, rebound and settling passed for both renderers at 20–120 fps");

const profile = hairMotion();
profile(yaw(0),0,{yaw:Math.PI/2,pitch:0});
const tilt = profile(yaw(0),.05,{yaw:Math.PI/2,pitch:.1});
assert.ok(Math.abs(tilt.bend[0])<1e-6 && tilt.bend[2]<-.02);
assert.deepEqual(profile(yaw(0),.10,{yaw:0,pitch:0}),zero);
console.log("Left and right spins, tip follow-through, profile tilt and reset passed at 20–120 fps");

import { beardCoverage, fadeDensity, hairEdge, hairlineDensity, ROOT_DATA, sculptProfile, strandRoots } from "../src/person-groom.ts";
import { defaultPerson, portraits } from "../src/person-params.ts";
// The shaped styles stay off the lips, and each covers its own part of the face.
for (const width of [.814,1,1.186]) {
  const at = (style,x,y,z=.094) => beardCoverage(width*x,y,z,0,width,-.04,style);
  for (let style=4; style<=8; style++) for (let mm=-35; mm<=35; mm++) assert.equal(beardCoverage(width*mm*.001,-.04,.094,.5,width,-.04,style),0);
  assert.ok(at(4,.004,-.074)>.8 && at(4,.045,-.06)<.05 && at(4,.010,-.026)<0);
  assert.ok(at(5,.001,-.060)>.8 && at(5,.020,-.074)<.05 && at(5,.010,-.026)===0);
  assert.ok(at(6,.045,-.05,.06)>.5 && at(6,.010,-.026)<0);
  assert.ok(at(7,.003,-.095)>.3 && at(7,.003,-.060)===0 && at(7,.010,-.026)===0);
  assert.ok(at(8,.010,-.026)<0);
}
for (const width of [.814,1,1.186]) {
  const field = (x,y,lip=0) => beardCoverage(width*x,y,.094,lip,width,-.04);
  assert.ok(field(.006,-.026)<0);
  assert.ok(field(.01,-.074)>.9);
  assert.equal(field(.025,-.04),0);
  for (let mm=-35; mm<=35; mm++) assert.equal(field(mm*.001,-.04,.5),0);
}
for (const coils of [false,true]) {
  assert.equal(fadeDensity(.03,.02,.028,coils),0);
  assert.equal(fadeDensity(.1,.02,.028,coils),1);
  assert.ok(fadeDensity(.047,-.08,.028,coils)>fadeDensity(.047,0,.028,coils));
}
const mesh = new Float32Array([.031,.028,.08, 0,-.04,.096, 0,.018,.095, .05,-.05,.05]);
const original = mesh.slice();
sculptProfile(mesh,defaultPerson());
assert.deepEqual(mesh,original);
sculptProfile(mesh,{...defaultPerson(),...portraits.Andre,bridge:22});
assert.deepEqual(mesh.slice(0,6),original.slice(0,6));
assert.ok(mesh[8]<original[8] && mesh[9]>original[9]);
console.log("Fade height, beard and lip separation, profile and landmarks passed");

// The first triangle is on the chin, the second on the hairline. Motion
// offsets are an affine field, so interpolation has an exact expected value.
const seedFor = seed => () => (seed = (Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
const positions = new Float32Array([
  .002,-.071,.092, .012,-.071,.091, .002,-.061,.091,
  .002,.091,.080, .012,.091,.080, .002,.094,.078,
]);
const zones = new Float32Array(6*12);
for (const index of [0,1,2]) zones[index*12+11]=-1;
const head = {
  indices:new Uint16Array([0,1,2,3,4,5]), pos:positions,
  normal:new Float32Array(positions.length).map((_,i)=>i%3===2 ? 1 : 0),
  shapes:[positions.map(n=>n*.12+.003)], scalp:new Float32Array([0,0,0,1,1,1]), zones,
};
const roots = (overrides={},style=3) => strandRoots({...head,...overrides},style,1,-.04,true,seedFor);
const stride=ROOT_DATA+3, empty=new Float32Array(6);
const both=roots(), beard=roots({scalp:empty}), line=roots({},0);
assert.ok(line.length>=5*stride && beard.length>=30*stride);
assert.deepEqual(both,roots());
assert.deepEqual(both,Float32Array.from([...beard,...line]));
assert.equal(roots({scalp:empty},1).length,0);
assert.equal(roots({scalp:empty},0).length,0);
assert.ok(new Set(Array.from({length:beard.length/stride},(_,i)=>beard[i*stride+10])).size>30);
for (let k=0; k<both.length; k+=stride) {
  for (let j=0; j<3; j++) assert.ok(Math.abs(both[k+j]*.12+.003-both[k+ROOT_DATA+j])<1e-7);
  assert.equal(both[k+8],k>=beard.length ? 1 : 0);
}
const sealed=zones.slice(); sealed[11]=1;
assert.deepEqual(roots({zones:sealed}),line);
const lips=zones.slice(); lips[0]=lips[12]=lips[24]=.3;
assert.deepEqual(roots({zones:lips}),line);
const crowded=new Uint16Array(350*6);
for(let i=0;i<crowded.length;i+=6) crowded.set(head.indices,i);
const dense=roots({indices:crowded});
assert.equal(dense.length,26400*stride);
assert.deepEqual(dense.slice(0,24000*stride),roots({indices:crowded,scalp:empty}));
for (const width of [.814,1,1.186]) {
  // The line-up belongs to the front. Leave a smooth arch over both
  // ears and a single continuous taper into the nape on every width.
  for (const sign of [-1,1]) {
    const side = (y,z,line=0) => hairEdge(sign*.075*width,y,z,.028,width,line);
    assert.ok(side(.028,-.012)<0 && side(.05,-.012)>0);
    assert.ok(side(.04,-.012)<side(.04,-.025));
    assert.ok(side(0,-.055)>0 && side(-.061,-.08)<0);
    let last = side(0,-.09), crossings = 0;
    for (let i=1; i<=90; i++) {
      const z = -.09+i*.001, d = side(0,z);
      assert.equal(d,side(0,z,1));
      assert.ok(Math.abs(last-d)<.0011,"step behind the ear");
      if ((last>0)!==(d>0)) crossings++;
      last = d;
    }
    assert.equal(crossings,1);
  }
  const edge = .09-hairEdge(.03*width,.09,.075,.028,width,0);
  assert.ok(Math.abs(hairEdge(.03*width,edge,.075,.028,width,0))<1e-9);
  const density = (cut,offset) => hairlineDensity(cut,edge+offset,.075,.028,offset,0,50);
  // A line-up straightens the forehead, so its corners rise to meet the middle.
  const dip = line => Math.max(...[0,.02,.045].map(x=>.09-hairEdge(x*width,.09,.09,.028,width,line)))-Math.min(...[0,.02,.045].map(x=>.09-hairEdge(x*width,.09,.09,.028,width,line)));
  assert.ok(dip(1)<dip(0)*.5);
  assert.equal(density("bald",.002),0);
  for (const cut of ["fade","coils","buzz","bun","shag"]) {
    assert.equal(density(cut,-.008),0);
    assert.ok(density(cut,0)>0 && density(cut,0)<density(cut,.002));
    assert.equal(density(cut,.015),0);
  }
}
console.log("Strand attachment, coverage, stability, lip exclusion and root budgets passed");

// Sample matching skin patches on both sides. Growth follows the face's
// proportions even when the editor stretches the head or moves the mouth.
for (const width of [.814,1,1.186]) for (const sign of [-1,1]) {
  const mouthY = -.04 + .008*sign;
  function tags(x,h) {
    const pos = new Float32Array([
      sign*x*width, mouthY+h, .094,
      sign*(x+.006)*width, mouthY+h, .094,
      sign*x*width, mouthY+h+.003, .094,
    ]);
    const patch = { ...head, pos, indices:head.indices.slice(0,3), scalp:empty, shapes:[] };
    const data = strandRoots(patch,3,width,mouthY,true,seedFor);
    assert.ok(data.length > 0);
    return Array.from({length:data.length/ROOT_DATA},(_,i)=>data[i*ROOT_DATA+9]);
  }
  const low=tags(.003,.010), high=tags(.003,.016);
  assert.ok(Math.min(...low)>=1 && Math.max(...high)<=2);
  assert.ok(Math.max(...low)<Math.min(...high));
  const cheek=tags(.043,.006), jaw=tags(.043,-.025), chin=tags(.003,-.042);
  assert.ok(Math.max(...cheek)<0 && Math.min(...chin)>=-1);
  assert.ok(Math.min(...cheek)>Math.max(...jaw) && Math.min(...jaw)>Math.max(...chin));
}
console.log("Upper-lip rows and cheek, jaw and chin lengths passed on both sides and three widths");
