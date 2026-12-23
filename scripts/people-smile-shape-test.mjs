// Run with a local Vite port. Reads the posed lips back from the GPU and checks
// the shape of the smile, in millimeters, on every People portrait.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { defaultPerson, portraits } from "../src/person-params.ts";
import { rim } from "../src/person-mouth.ts";
const bear=(...a)=>execFileSync("browserbear",[...a,"--profile","agent"],{encoding:"utf8",timeout:180000,maxBuffer:1e8}).trim();
async function go(list,mood,rimv){
  const wait=ms=>new Promise(r=>setTimeout(r,ms));for(let i=0;i<200&&!window.__personReal?.builds;i++)await wait(50);
  const b=window.broski,gl=b.gl,out={};b.debugFreeze=b.debugStill=b.blinkHold=true;
  let cap=null;const orig=gl.drawElements.bind(gl);
  const grab=()=>{const p=gl.getParameter(gl.CURRENT_PROGRAM);if(!gl.getUniformLocation(p,"uMouthMove")||gl.getUniform(p,gl.getUniformLocation(p,"uFur"))[0]!==0)return;
    const [a,c]=gl.getAttachedShaders(p),vs=[a,c].find(s=>gl.getShaderParameter(s,gl.SHADER_TYPE)===gl.VERTEX_SHADER);
    const q=gl.createProgram(),mk=(t,s)=>{const x=gl.createShader(t);gl.shaderSource(x,s);gl.compileShader(x);return x};
    gl.attachShader(q,mk(gl.VERTEX_SHADER,gl.getShaderSource(vs)));gl.attachShader(q,mk(gl.FRAGMENT_SHADER,"#version 300 es\nprecision highp float;out vec4 o;void main(){o=vec4(0);}"));
    gl.transformFeedbackVaryings(q,["vP","vNeutral"],gl.INTERLEAVED_ATTRIBS);gl.linkProgram(q);if(!gl.getProgramParameter(q,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(q));
    const us=[];for(let i=0;i<gl.getProgramParameter(q,gl.ACTIVE_UNIFORMS);i++){const u=gl.getActiveUniform(q,i),n=u.name;us.push([u.type,n,gl.getUniform(p,gl.getUniformLocation(p,n))])}
    gl.useProgram(q);for(const [t,n,v] of us){const l=gl.getUniformLocation(q,n);if(t===gl.FLOAT)gl.uniform1f(l,v);else if(t===gl.FLOAT_VEC2)gl.uniform2fv(l,v);else if(t===gl.FLOAT_VEC3)gl.uniform3fv(l,v);else if(t===gl.FLOAT_VEC4)gl.uniform4fv(l,v);else if(t===gl.FLOAT_MAT4)gl.uniformMatrix4fv(l,false,v);else gl.uniform1i(l,v)}
    const N=b.realR.impl.rig.position.length/3,buf=gl.createBuffer(),tf=gl.createTransformFeedback(),old=gl.getParameter(gl.ARRAY_BUFFER_BINDING);
    gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,N*24,gl.STREAM_READ);gl.bindBuffer(gl.ARRAY_BUFFER,null);
    gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK,tf);gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER,0,buf);gl.enable(gl.RASTERIZER_DISCARD);gl.beginTransformFeedback(gl.POINTS);gl.drawArrays(gl.POINTS,0,N);gl.endTransformFeedback();gl.disable(gl.RASTERIZER_DISCARD);
    gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER,0,null);gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK,null);
    const d=new Float32Array(N*6);gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.getBufferSubData(gl.ARRAY_BUFFER,0,d);gl.bindBuffer(gl.ARRAY_BUFFER,old);
    cap={d,m:gl.getUniform(p,gl.getUniformLocation(p,"uMouth")),e:gl.getUniform(p,gl.getUniformLocation(p,"uExpr"))};gl.useProgram(p)};
  gl.drawElements=(...a)=>{if(a[0]===gl.TRIANGLES&&!cap)grab();orig(...a)};
  try{for(const [name,person] of list){b.setPerson(person);await wait(420);b.setFeeling(mood||null);b.debugAdvance(3);cap=null;b.pump();
    const {d,m,e}=cap,mm=i=>[0,1,2].map(k=>+((d[i*6+k]-(k===1?m[0]:k===2?m[1]:0))*1000).toFixed(2));
    const J=b.realR.impl.rig.shapes[0],up=[],lo=[];for(const v of rimv)(J[v*3+1]<-.012?lo:up).push([+d[v*6+3].toFixed(1),...mm(v),v]);
    out[name]={m:[...m],e:[...e],up:up.sort((a,b)=>a[1]-b[1]),lo:lo.sort((a,b)=>a[1]-b[1])}}}
  finally{gl.drawElements=orig}return JSON.stringify(out)}
const port = process.argv[2] ?? "5391", names = Object.keys(portraits);
const width = v => Math.max(...v.up.map(r => r[1])) - Math.min(...v.up.map(r => r[1]));
const right = rows => rows.filter(r => r[1] > -.5);
function run(mood, looks) {
  const tab = bear("open", "http://127.0.0.1:" + port + "/?style=person", "--id");
  try { return JSON.parse(bear("eval", tab, `(${go})(${JSON.stringify(looks)},${JSON.stringify(mood)},${JSON.stringify([...rim])})`)); }
  finally { bear("close", tab); }
}
const looks = [1, 2].flatMap(smile => names.map(n => [n + " " + (smile === 1 ? "Natural" : "Broad"), { ...defaultPerson(), ...portraits[n], smile }]));
// Browser calls time out after 20 seconds, so measure a few faces at a time.
const smiles = {};
for (let i = 0; i < looks.length; i += 12) Object.assign(smiles, run("delighted", looks.slice(i, i + 12)));
let flattest = 0;
for (const [name, v] of Object.entries(smiles)) {
  const up = right(v.up), lo = right(v.lo), half = up.at(-1)[1], mid = lo[0][2];
  // The upper lip runs almost level. Lifting it at the corners looks menacing.
  const level = Math.max(...up.map(r => r[2])) - Math.min(...up.map(r => r[2]));
  flattest = Math.max(flattest, level);
  assert(level < 3.2, name + " upper lip bends " + level.toFixed(1) + " mm");
  // The lower lip is one arc from the middle to the corner.
  for (let i = 1; i < lo.length; i++) if (lo[i][1] < half * .95) assert(lo[i][2] > lo[i - 1][2] - .35, name + " lower lip dips at " + lo[i][1]);
  const side = lo.find(r => r[1] > half * .55);
  assert(side[2] - mid < 4.6, name + " lower lip closes into a point");
  const ratio = (up[0][2] - mid) / width(v);
  assert(ratio > .14 && ratio < .36, name + " opening is " + ratio.toFixed(2) + " of its width");
}
const base = { ...defaultPerson(), ...portraits.Mei, smile: 1 };
const sliders = run("delighted", [["narrow", { ...base, smileWidth: 0 }], ["wide", { ...base, smileWidth: 100 }], ["level", { ...base, smileCurve: 0 }], ["lifted", { ...base, smileCurve: 100 }]]);
assert(width(sliders.wide) > width(sliders.narrow) + 2, "Smile width changes the mouth");
const corner = v => right(v.up).at(-1)[2];
assert(corner(sliders.lifted) > corner(sliders.level) + 2, "Smile curve lifts the corners");
console.log("smile shape:", Object.keys(smiles).length, "smiles checked, upper lip within", flattest.toFixed(1), "mm of level");
