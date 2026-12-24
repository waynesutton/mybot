// Curls painted once per haircut into a small texture array, then placed on
// thousands of cards. A card carries a hundred hairs for the price of one.
// Every layer stores the hair direction, its height in the clump and coverage,
// so the cards are lit hair by hair at any size. Distances are millimetres.
const { sin, cos, PI, sqrt, abs, min, max, floor } = Math, TAU = 2*PI;

export type Pattern = "tuft" | "wisp" | "lock" | "ringlet" | "twist" | "braid" | "loc";
export interface Paint {
  pattern: Pattern;
  /** Card size. Rope patterns repeat along the height. */
  width: number; height: number;
  /** Radius of one curl, and how many hairs to draw. */
  curl: number; hairs: number;
}
type V3 = [number, number, number];
interface Fibre { path: V3[]; shade: number }

export const PAINT_VS = `#version 300 es
layout(location=0) in vec3 aP; layout(location=1) in vec3 aT; out vec3 vT; out float vH;
void main(){ vT=aT; vH=aP.z; gl_Position=vec4(aP.xy,-aP.z*.98,1.); }`;
export const PAINT_FS = `#version 300 es
precision highp float; in vec3 vT; in float vH; out vec4 o;
void main(){ vec2 t=normalize(vec3(vT.xy,1e-4)).xy*min(1.,length(vT.xy)); o=vec4(t*.5+.5,clamp((vH*.5+.5)*vT.z,0.,1.),1.); }`;

function unit(random: () => number): V3 {
  const z = 2*random()-1, a = TAU*random(), r = sqrt(1-z*z);
  return [r*cos(a), r*sin(a), z];
}
function helix(centre: V3, axis: V3, radius: number, length: number, turns: number, phase: number, seed: number): V3[] {
  const up: V3 = abs(axis[1]) < .9 ? [0,1,0] : [1,0,0];
  const cross = (a: V3, b: V3): V3 => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
  let e = cross(axis, up); const l = Math.hypot(...e); e = [e[0]/l, e[1]/l, e[2]/l];
  const f = cross(axis, e), steps = max(8, Math.ceil(abs(turns)*13));
  return Array.from({ length: steps+1 }, (_, i) => {
    // Curls tighten and relax along their length, so no two loops match.
    const t = i/steps, a = TAU*(phase+turns*(t+.05*sin(TAU*(1.3*t+seed)))), r = radius*(.8+.28*sin(TAU*(.8*t+seed*5.)));
    const along = (t-.5)*length, u = r*cos(a), v = r*sin(a);
    return [centre[0]+axis[0]*along+e[0]*u+f[0]*v, centre[1]+axis[1]*along+e[1]*u+f[1]*v, centre[2]+axis[2]*along+e[2]*u+f[2]*v];
  });
}

function strands({ pattern, width: W, height: H, curl, hairs }: Paint, random: () => number): Fibre[] {
  const out: Fibre[] = [], gauss = () => random()+random()+random()-1.5, half = W/2;
  if (pattern === "tuft" || pattern === "wisp") {
    // Small families of hairs share a coil, with loose singles between them.
    const family = pattern === "tuft" ? 6 : 2, loose = pattern === "tuft" ? .34 : .6;
    let left = hairs;
    while (left > 0) {
      const alone = random() < loose, count = alone ? 1 : 2+floor(random()*family), reach = half*(alone ? .60 : .50);
      const c: V3 = [gauss()*reach*1.15, gauss()*reach*1.15, gauss()*reach*.8];
      const d = Math.hypot(c[0], c[1]); if (d > half-curl*1.7) { left -= .2; continue; }
      const axis = unit(random), r = curl*(.62+.75*random()), turns = (.8+1.5*random())*(random() < .5 ? -1 : 1), phase = random(), seed = random();
      const length = min(r*(1.4+2.2*random())*abs(turns), (half-d)*1.5);
      for (let i = 0; i < count; i++) {
        const o = r*.13;
        out.push({ path: helix([c[0]+o*gauss()*2, c[1]+o*gauss()*2, c[2]+o*gauss()*2], axis, r*(1+.10*gauss()), length*(.8+.4*random()), turns*(.85+.3*random()), phase+.05*gauss(), seed+.06*gauss()), shade: .72+.28*random() });
      }
      left -= count;
    }
    for (const f of out) for (const p of f.path) p[2] /= half*.62;
    return out;
  }
  if (pattern === "lock") {
    // Stretched hair keeps a small crimp and splits into finer locks at the ends.
    const groups = Array.from({ length: 7 }, (_, i) => ({ x: (i+.5)/7*2-1+.12*gauss(), z: gauss(), p: random(), w: 2.6+2.6*random(), end: .72+.28*random() }));
    for (let i = 0; i < hairs; i++) {
      const g = groups[floor(random()*groups.length)], off = gauss()*.17, seed = random(), z = g.z*.5+gauss()*.4;
      const begin = .16*random()**1.5, end = g.end*(.70+.30*random()), free = random() < .16 ? 1 : 0, slip = .13*gauss(), steps = 34, amp = curl*(.35+.5*random());
      out.push({ shade: .7+.3*random(), path: Array.from({ length: steps+1 }, (_, k) => {
        const t = begin+k/steps*(end-begin), fan = .60+.30*sin(PI*min(1,t*1.15)), y = t*H;
        const wave = sin(TAU*(y/(curl*g.w)+g.p+slip))*amp*.55+sin(TAU*(y/(curl*(1.5+seed))+seed*3))*amp*.35;
        return [((g.x*fan+off*(1+.8*t))*half*.86)+wave+free*sin(4*t+seed*9)*half*.14*t, y, z+.3*cos(TAU*(y/(curl*g.w)+g.p))] as V3;
      }) });
    }
    return out;
  }
  // Ropes repeat along the card, so every period is a whole number.
  const steps = 72;
  for (let i = 0; i < hairs; i++) {
    const seed = random(), ripple = (t: number, k: number) => sin(TAU*(k*t+seed));
    const fuzz = random() < .10, shade = (fuzz ? .8 : .66)+.34*random();
    let at: (t: number) => V3;
    if (pattern === "ringlet") {
      // A ribbon of hairs winding round an empty middle. It widens, narrows
      // and wanders, or a head of ringlets reads as a head of springs.
      const turns = max(1, Math.round(H/(curl*5.4))), spread = gauss()*.19+(fuzz ? .3*random() : 0), r = half*.66*(1+.16*gauss()+(fuzz ? .30*random() : 0)), lead = gauss()*.02;
      at = t => { const a = TAU*(turns*t+spread+.05*sin(TAU*(2*t+.3))+.03*ripple(t,3)), swell = 1+.16*sin(TAU*(t+.15))+.10*sin(TAU*(3*t+.6)); return [r*swell*cos(a)+half*.10*sin(TAU*(t+.4))+half*.05*ripple(t,2), (t+lead)*H, sin(a)*(r/half)*1.2]; };
    } else if (pattern === "twist") {
      const turns = max(1, Math.round(H/(W*1.9))), side = i%2, u = gauss()*.62, v = gauss()*.62;
      at = t => { const a = TAU*(turns*t+side/2), c = .36*half, b = .56*half*(1+(fuzz ? .22 : 0)); return [c*cos(a)+b*(u*cos(a+1.1)-v*sin(a+1.1)), t*H+.18*W*u*0, sin(a)*.62+.5*(u*sin(a+1.1)+v*cos(a+1.1))]; };
    } else if (pattern === "braid") {
      // Three strands trade places: across once while passing over twice.
      const turns = max(1, Math.round(H/(W*1.5))), k = i%3, u = gauss()*.60, v = gauss()*.60;
      at = t => { const a = TAU*(turns*t+k/3), c = .47*half, b = .44*half*(1+(fuzz ? .28 : 0)); return [c*sin(a)+b*u, t*H, .55*sin(2*a)+.42*v*(1-.6*u*u)]; };
    } else {
      // A mature loc: matted, with soft lumps and hairs winding both ways.
      const turns = Math.round((random()-.5)*7), a0 = random(), r = half*.80*(fuzz ? 1.1 : .96);
      at = t => { const a = TAU*(turns*t+a0+.06*ripple(t,3)), swell = 1+.045*sin(TAU*(2*t+.2))+.035*sin(TAU*(5*t+.7)); return [r*swell*cos(a)+curl*.22*ripple(t,9), t*H, .92*sin(a)+.05*ripple(t,7)]; };
    }
    out.push({ shade, path: Array.from({ length: steps+3 }, (_, k) => at((k-1)/steps)) });
  }
  return out;
}

export interface Painter { program: WebGLProgram }
/** Draws one layer per recipe and returns the texture array. */
export function paintCurls(gl: WebGL2RenderingContext, program: WebGLProgram, recipes: Paint[], random: () => number, wide: number, tall: number): WebGLTexture {
  const texture = gl.createTexture()!;
  const saved = { draw: gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING), read: gl.getParameter(gl.READ_FRAMEBUFFER_BINDING), view: gl.getParameter(gl.VIEWPORT) as Int32Array,
    clear: gl.getParameter(gl.COLOR_CLEAR_VALUE) as Float32Array, scissor: gl.isEnabled(gl.SCISSOR_TEST), blend: gl.isEnabled(gl.BLEND), cull: gl.isEnabled(gl.CULL_FACE), depth: gl.isEnabled(gl.DEPTH_TEST), mask: gl.getParameter(gl.DEPTH_WRITEMASK), bound: gl.getParameter(gl.RENDERBUFFER_BINDING), program: gl.getParameter(gl.CURRENT_PROGRAM) };
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, texture);
  gl.texStorage3D(gl.TEXTURE_2D_ARRAY, floor(Math.log2(max(wide, tall)))+1, gl.RGBA8, wide, tall, recipes.length);
  const samples = min(4, gl.getParameter(gl.MAX_SAMPLES)), colour = gl.createRenderbuffer(), depth = gl.createRenderbuffer(), from = gl.createFramebuffer(), to = gl.createFramebuffer();
  gl.bindRenderbuffer(gl.RENDERBUFFER, colour); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.RGBA8, wide, tall);
  gl.bindRenderbuffer(gl.RENDERBUFFER, depth); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, wide, tall);
  gl.bindFramebuffer(gl.FRAMEBUFFER, from);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, colour); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
  const vao = gl.createVertexArray(), buffer = gl.createBuffer();
  gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
  gl.useProgram(program); gl.viewport(0, 0, wide, tall); gl.clearColor(0, 0, 0, 0);
  gl.disable(gl.SCISSOR_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.enable(gl.DEPTH_TEST); gl.depthMask(true);
  recipes.forEach((recipe, layer) => {
    const data: number[] = [], px = wide/recipe.width, py = tall/recipe.height;
    for (const { path, shade } of strands(recipe, random)) for (let i = 0; i < path.length; i++) {
      const a = path[max(0,i-1)], b = path[min(path.length-1,i+1)], p = path[i];
      const dx = b[0]-a[0], dy = b[1]-a[1], dz = (b[2]-a[2])*recipe.width*.31, l = Math.hypot(dx, dy, dz) || 1;
      // Hairs are drawn a little over a texel wide, whatever the card's shape.
      const sx = -dy*py, sy = dx*px, w = Math.hypot(sx, sy) || 1, r = .62;
      const x = p[0]*px/wide*2, y = p[1]*py/tall*2-(recipe.pattern === "tuft" || recipe.pattern === "wisp" ? 0 : 1), z = max(-1, min(1, p[2]));
      const left = [x-sx/w*r/wide*2, y-sy/w*r/tall*2, z, dx/l, dy/l, shade], right = [x+sx/w*r/wide*2, y+sy/w*r/tall*2, z, dx/l, dy/l, shade];
      if (i === 0) data.push(...left);
      data.push(...left, ...right);
      if (i === path.length-1) data.push(...right);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, from); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STREAM_DRAW);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, data.length/6);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, to); gl.framebufferTextureLayer(gl.DRAW_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, texture, 0, layer);
    gl.blitFramebuffer(0, 0, wide, tall, 0, 0, wide, tall, gl.COLOR_BUFFER_BIT, gl.NEAREST);
  });
  gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.REPEAT);
  const sharp = gl.getExtension("EXT_texture_filter_anisotropic");
  if (sharp) gl.texParameteri(gl.TEXTURE_2D_ARRAY, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 4);
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, null); gl.bindVertexArray(null);
  gl.deleteBuffer(buffer); gl.deleteVertexArray(vao); gl.deleteRenderbuffer(colour); gl.deleteRenderbuffer(depth); gl.deleteFramebuffer(from); gl.deleteFramebuffer(to);
  gl.bindRenderbuffer(gl.RENDERBUFFER, saved.bound); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, saved.draw); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, saved.read);
  gl.viewport(saved.view[0], saved.view[1], saved.view[2], saved.view[3]); gl.clearColor(saved.clear[0], saved.clear[1], saved.clear[2], saved.clear[3]);
  const set = (what: number, on: boolean) => on ? gl.enable(what) : gl.disable(what);
  set(gl.SCISSOR_TEST, saved.scissor); set(gl.BLEND, saved.blend); set(gl.CULL_FACE, saved.cull); set(gl.DEPTH_TEST, saved.depth); gl.depthMask(saved.mask); gl.useProgram(saved.program);
  return texture;
}
