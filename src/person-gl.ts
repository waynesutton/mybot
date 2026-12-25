// 1.25.0 Person renderer: one shader program, a material switch per draw. Fine detail is analytic in the fragment shader with
// fwidth anti-aliasing (brows, lash line, iris, pupil, lips, freckles, pores, wrinkles), so close-ups regenerate detail instead of
// magnifying a bitmap; high-frequency detail fades out once it is smaller than about two pixels, and specular highlights widen with
// the screen-space normal variance (geometric specular AA) so nothing sparkles when small.
import type { PersonParams } from "./person-params";
import { ageProfile } from "./person-age";
import { hairMotion } from "./person-hair-motion";
import { PARTS_GLSL } from "./parts";
import { eyeHex, FRAMES, hairHex, HATC, HIGHLIGHT, LIPS, shirtHex, SKIN, TINTS } from "./person-params";
import * as G from "./person-geo";
import { SHIRT_CUT, SHIRT_DETAIL } from "./person-shirt";

const VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNor; layout(location=2) in vec4 aAux; layout(location=3) in vec3 aTan;
uniform mat4 uVP; uniform mat4 uM; uniform mat4 uM2; uniform int uMat; uniform float uJaw; uniform mat3 uGaze;
uniform vec4 uHairLag; uniform vec4 uHairShift;
out vec3 vObj; out vec3 vW; out vec3 vN; out vec4 vAux; out vec3 vT; out vec3 vLid;
void main(){
  vec3 p = aPos;
  if (uMat == 0) { float w = aAux.y; p.y -= w * uJaw; p.z -= w * uJaw * 0.3; }
  if (uMat == 2 && uHairLag.w>0.) {
    // The fallback has a continuous shell. Pin the cap and tie and
    // increase flexibility down the free length, independent of camera.
    float free=smoothstep(.48,1.,aAux.y)*mix(uHairShift.w,1.,smoothstep(.025,.53,-p.y));
    vec3 arm=vec3(p.x,max(-.72,p.y),p.z);
    p+=free*uHairLag.w*(uHairShift.xyz-cross(uHairLag.xyz,arm));
  }
  vec4 wp = uM * vec4(p, 1.0); vec3 wn = mat3(uM) * aNor;
  if (uMat == 3) { float w = aAux.y; wp = mix(wp, uM2 * vec4(p, 1.0), w); wn = mix(wn, mat3(uM2) * aNor, w); }
  vObj = aPos; vW = wp.xyz; vN = wn; vAux = aAux; vT = mat3(uM) * aTan; vLid = uGaze * aPos;
  gl_Position = uVP * wp;
}`;

const FS = `#version 300 es
precision highp float; precision highp int;
${PARTS_GLSL}
in vec3 vObj; in vec3 vW; in vec3 vN; in vec4 vAux; in vec3 vT; in vec3 vLid;
layout(location=0) out vec4 outColor; layout(location=1) out vec4 outEye;
uniform int uMat; uniform vec3 uCam; uniform vec3 uLk; uniform vec3 uLf; uniform vec3 uLr; uniform float uTime;
uniform vec2 uAgeDetail;
uniform vec3 uSkin; uniform vec4 uSkinP;      // blush, freckles, age, buzz
uniform vec4 uMouthA;                         // mouthY, mouthW, lips, open
uniform vec4 uMouthB;                         // curve, widthScale, smile, frown
uniform vec4 uLip;                            // lip colour and coverage
uniform float uLipGloss;
uniform vec4 uEyeA;                           // ex, ey, ez, R
uniform vec4 uEyeB;                           // iris scale, shape, side, slant
uniform vec4 uLids;                           // blink, squint, wide, cheekSquint (this eye)
uniform vec3 uEyeC;
uniform vec4 uBrowA;                          // browY, thickness, style, lift
uniform vec4 uBrowB;                          // innerUp, outerUpL, outerUpR, down
uniform vec3 uBrowC;
uniform vec4 uNose;                           // noseY, noseZ, noseW, noseS
uniform vec4 uHairLine;                       // F, S, B, buzz on
uniform vec3 uHair; uniform vec4 uHi;         // highlight colour, a on
${SHIRT_CUT}
${SHIRT_DETAIL}
uniform vec3 uShirt; uniform vec3 uFrame; uniform vec4 uTintL; uniform float uMetal; uniform vec3 uHatC; uniform vec4 uBrim;   // baseball cap bill over the face: on, y where it meets the forehead, z, half width
uniform vec4 uTint; uniform float uDim; uniform vec4 uOrb; uniform vec4 uRing; uniform float uRingA; uniform float uMask;

const float PI = 3.14159265;
float sat(float x){ return clamp(x, 0.0, 1.0); }
vec3 lin(vec3 c){ return pow(c, vec3(2.2)); }
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec2 h22(vec2 p){ float n = h21(p); return vec2(n, h21(p + n * 17.0)); }
float h31(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vn3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h31(i), h31(i + vec3(1,0,0)), f.x), mix(h31(i + vec3(0,1,0)), h31(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h31(i + vec3(0,0,1)), h31(i + vec3(1,0,1)), f.x), mix(h31(i + vec3(0,1,1)), h31(i + vec3(1,1,1)), f.x), f.y), f.z); }
float vn2(vec2 x){ vec2 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1,0)), f.x), mix(h21(i + vec2(0,1)), h21(i + vec2(1,1)), f.x), f.y); }
// anti-aliased fill of a signed distance (negative inside), width from the pixel footprint
float fill(float d){ float a = max(fwidth(d), 1e-5); return 1.0 - smoothstep(-a, a, d); }
float fillSoft(float d, float soft){ float a = max(fwidth(d), soft); return 1.0 - smoothstep(-a, a, d); }
// how much of a pattern of this frequency survives at this pixel footprint (1 = sharp, 0 = sub-pixel)
float band(float freqFootprint){ return 1.0 - smoothstep(0.35, 0.9, freqFootprint); }

const vec3 KEYC = vec3(1.0, 0.97, 0.94) * 1.15;
const vec3 FILLC = vec3(0.55, 0.64, 0.82) * 0.45;
const vec3 RIMC = vec3(1.0, 0.92, 0.85) * 1.1;
const vec3 SKY = vec3(0.72, 0.78, 0.9), GROUND = vec3(0.42, 0.36, 0.33);

float ggx(vec3 N, vec3 H, float rough){
  // geometric specular AA: widen roughness by the normal's change across the pixel (Kaplanyan / Filament)
  vec3 dx = dFdx(N), dy = dFdy(N); float variance = 0.25 * (dot(dx, dx) + dot(dy, dy));
  float a = rough * rough; float a2 = clamp(a * a + min(2.0 * variance, 0.18), 0.002, 1.0);
  float nh = max(dot(N, H), 0.0); float d = nh * nh * (a2 - 1.0) + 1.0; return a2 / (PI * d * d);
}
vec3 shadeGeneric(vec3 alb, vec3 N, vec3 V, float ao, float rough, float spec, float wrap){
  float nl = dot(N, uLk); float d = sat((nl + wrap) / (1.0 + wrap));
  vec3 c = alb * d * KEYC;
  c += alb * (dot(N, uLf) * 0.5 + 0.5) * FILLC;
  c += alb * mix(GROUND, SKY, N.y * 0.5 + 0.5) * 0.42 * ao;
  vec3 H = normalize(uLk + V); float f = 0.04 + 0.96 * pow(1.0 - max(dot(H, V), 0.0), 5.0);
  c += KEYC * ggx(N, H, rough) * f * sat(nl) * spec * 0.25;
  float fr = pow(1.0 - max(dot(N, V), 0.0), 3.0);
  c += RIMC * fr * sat(dot(N, uLr) * 0.6 + 0.5) * 0.35 * ao;
  return c * mix(1.0, ao, 0.55);
}
vec3 shadeSkin(vec3 alb, vec3 N, vec3 V, float ao, float rough, float spec){
  float nl = dot(N, uLk);
  vec3 w = vec3(0.55, 0.3, 0.2);                      // red light wraps further: a warm soft terminator (cheap subsurface look)
  vec3 d = clamp((vec3(nl) + w) / (1.0 + w), 0.0, 1.0); d = d * d * (3.0 - 2.0 * d) * 0.8 + d * 0.2;
  vec3 c = alb * d * KEYC;
  // warm bounce in the shadow side (the Pixar 'glow' under skin), cooler fill
  c += alb * (1.0 - d.g) * vec3(0.22, 0.07, 0.03);
  c += alb * (dot(N, uLf) * 0.5 + 0.5) * FILLC * vec3(0.95, 0.92, 1.0);
  c += alb * mix(GROUND, SKY, N.y * 0.5 + 0.5) * 0.45 * ao;
  vec3 H = normalize(uLk + V); float f = 0.028 + 0.97 * pow(1.0 - max(dot(H, V), 0.0), 5.0);
  c += KEYC * ggx(N, H, rough) * f * sat(nl) * spec * 0.25;
  float fr = pow(1.0 - max(dot(N, V), 0.0), 2.5);
  c += RIMC * vec3(1.0, 0.82, 0.72) * fr * sat(dot(N, uLr) * 0.6 + 0.5) * 0.45 * ao;
  return c * mix(1.0, ao, 0.7);
}
vec3 tonemap(vec3 c){ c *= 0.8; c = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14); return pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2)); }

float hairlineEl(float az){ float a = abs(az); return mix(mix(uHairLine.x, uHairLine.y, smoothstep(0.25, 1.35, a)), uHairLine.z, smoothstep(1.6, 2.8, a)); }

// eyebrow distance (negative inside) in face space, x measured outward from the face centre
float browY(float t, float st){
  if (st < 0.5) return 0.012 * sin(PI * t) - 0.008 * t;
  if (st < 1.5) return 0.042 * (1.0 - pow((t - 0.62) / 0.62, 2.0));
  if (st < 2.5) return 0.03 * sin(PI * t);
  if (st < 3.5) return 0.016 * sin(PI * t);
  if (st < 4.5) return 0.05 * min(t / 0.6, 1.0) - 0.065 * max(t - 0.6, 0.0) / 0.4;
  return 0.03 * sin(PI * t * 0.95);
}
float browThick(float t, float st){
  float b = st < 0.5 ? 0.021 * (1.0 - 0.35 * t) : st < 1.5 ? 0.02 * (1.0 - 0.5 * t) : st < 2.5 ? 0.024 * (1.0 - 0.3 * t) : st < 3.5 ? 0.032 * (1.0 - 0.25 * t) : st < 4.5 ? 0.019 * (1.0 - 0.4 * t) : 0.0105;
  return b * (0.62 + 0.38 * smoothstep(0.0, 0.18, t)) * (1.0 - 0.8 * smoothstep(0.78, 1.04, t));
}
vec2 brow(vec3 p){
  float ax = abs(p.x); float sideR = p.x > 0.0 ? 1.0 : 0.0;
  float R = uEyeA.w; float xi = uEyeA.x - R * 0.78, xo = uEyeA.x + R * 1.28;
  float t = (ax - xi) / (xo - xi); float tc = clamp(t, 0.0, 1.0);
  float st = uBrowA.z; float outerUp = mix(uBrowB.y, uBrowB.z, sideR);
  float lift = uBrowA.w + outerUp * 0.035 * tc + uBrowB.x * 0.045 * (1.0 - tc) + uBrowB.x * 0.01 - uBrowB.w * (0.045 * (1.0 - tc) + 0.012);
  float y0 = uBrowA.x + lift + browY(tc, st);
  float e = 0.02; float sl = (browY(clamp(tc + e, 0.0, 1.0), st) - browY(clamp(tc - e, 0.0, 1.0), st) + (uBrowB.w * 0.09 - uBrowB.x * 0.09 + outerUp * 0.07) * e) / (2.0 * e * (xo - xi));
  float d = abs(p.y - y0) / sqrt(1.0 + sl * sl) - browThick(tc, st) * uBrowA.y * 0.5;
  d = max(d, max(xi - ax, ax - xo));
  return vec2(d, tc);
}

vec4 mouthLayer(vec3 p, out float interior, out float lipMask, out float lowerLip){
  float mw = uMouthA.y * uMouthB.y; float mx = p.x / mw; float my = p.y - uMouthA.x;
  float c = uMouthB.x; float m2 = mx * mx; float shape = max(0.0, 1.0 - m2);
  float yl = (c - 0.32) * 0.028 * m2 + 0.004 * m2 - 0.002;
  float h = uMouthA.w * 0.085; float yt = yl + h * 0.32 * pow(shape, 0.7), yb = yl - h * 0.68 * pow(shape, 0.8);
  float lips = uMouthA.z;
  float bow = 0.006 * exp(-pow((abs(mx) - 0.26) / 0.16, 2.0)) - 0.004 * exp(-pow(mx / 0.09, 2.0));
  float uT = (0.02 * lips * pow(shape, 0.55) + bow * lips) * (1.0 - 0.25 * uMouthB.z);
  float lT = 0.03 * lips * pow(shape, 0.5) * (1.0 - 0.2 * uMouthB.z);
  // regions as distances in face units
  float dOpen = max(max(my - yt, yb - my), abs(mx) - 1.0) ;
  float dUp = max(max(my - (yt + uT), yt - my), abs(mx) - 1.02);
  float dLo = max(max((yb - lT) - my, my - yb), abs(mx) - 1.02);
  interior = fill(dOpen) * step(0.02, uMouthA.w);
  float up = fillSoft(dUp, 0.0015), lo = fillSoft(dLo, 0.0015);
  lipMask = max(up, lo); lowerLip = lo;
  // lip line when closed and the mouth-corner dimples
  float line = fill(abs(my - yl) - 0.0018 * shape - 0.0004) * (1.0 - interior) * smoothstep(1.05, 0.85, abs(mx));
  float corner = exp(-pow((abs(mx) - 1.02) / 0.06, 2.0) - pow((my - yl) / 0.012, 2.0));
  // teeth and tongue inside
  float teeth = fill(-(my - (yt - 0.016 * pow(shape, 0.6) * sat(uMouthA.w * 3.0)))) * interior;
  float tongue = fill(length(vec2(mx * 0.55, (my - yb - 0.012) / 0.7)) - 0.032) * interior;
  vec3 inner = mix(vec3(0.16, 0.035, 0.05), vec3(0.42, 0.1, 0.12), sat((my - yb) / max(h, 1e-3)));
  inner = mix(inner, vec3(0.66, 0.24, 0.27), tongue * 0.9);
  inner = mix(inner, vec3(0.93, 0.9, 0.86), teeth);
  return vec4(inner, max(line * 0.75, corner * 0.4));
}

void main(){
  vec3 V = normalize(uCam - vW); vec3 N = normalize(vN);
  if (!gl_FrontFacing && (uMat == 2 || uMat == 6)) N = -N;
  vec3 col; float alpha = 1.0;
  // The realistic renderer uses this pass for hats, glasses and lenses.
  vec3 partColor = partTrim;
  float age = uSkinP.z; float old = uAgeDetail.x;
  if (uMat == 0 || uMat == 3) {
    partColor = partHead;
    vec3 p = vObj; float ax = abs(p.x); float ao = vAux.x;
    vec3 skin = lin(uSkin);
    bool body = uMat == 3; bool shirt = false;
    float front = smoothstep(0.12, 0.3, p.z);
    vec3 alb = skin; float rough = 0.5, spec = 0.55;
    vec3 Nd = N;
    if (body) {
      float collar = -0.67 - 0.075 * max(0.0, 1.0 - pow(p.x / 0.2, 2.0)) * smoothstep(-0.02, 0.08, p.z);
      vec3 chest=p*vec3(192.,-192.,192.)-vec3(0.,22.,0.);
      collar=-(neckline(chest,-192.*collar-22.)+22.)/192.;
      float dC = p.y - collar;                       // >0 skin, <0 shirt
      float sm = fill(dC);
      shirt = sm > 0.5;
      partColor = mix(partHead, partBody, sm);
      vec3 sh = lin(uShirt);
      float rib = fill(-dC - 0.034) ;                 // collar band
      // clean smooth jersey: a very fine knit that fades with distance, no ribbed columns (1.25.3)
      float weave = 0.5 + 0.5 * sin(p.x * 700.0) * sin(p.y * 700.0); weave = mix(0.5, weave, band(fwidth(p.x * 700.0)));
      sh *= 0.985 + 0.03 * weave;
      // the shirt gets a little darker toward the rounded base, so the bust sits in the frame instead of ending in a cut
      sh *= 1.0 - 0.16 * smoothstep(-1.35, -1.8, p.y);
      trimShirt(chest,max(.3,.64*max(fwidth(chest.x),fwidth(chest.y))),sh);
      alb = mix(skin, sh, sm);
      // the head shades the top of the neck
      ao *= mix(1.0, 0.55, smoothstep(-0.7, -0.42, p.y) * (1.0 - sm));
      if (sm > 0.5) { rough = 0.85; spec = 0.15; }
      // a soft crease where the collar meets the neck
      ao *= 1.0 - 0.35 * exp(-pow(dC / 0.012, 2.0));
    } else {
      // undertone, blush, freckles
      float blush = uSkinP.x;
      float R = uEyeA.w;
      float ck = exp(-(pow(ax - uEyeA.x - 0.02, 2.0) + pow(p.y - (uEyeA.y - R * 1.75), 2.0) * 1.6) / 0.0052) * front;
      float nt = exp(-(p.x * p.x + pow(p.y - uNose.x, 2.0)) / 0.0025) * smoothstep(0.35, 0.45, p.z);
      float ear = vAux.z;
      // 1.25.1: the baseball cap bill shades the forehead just below it (soft, strongest at the bill, fading toward the brows)
      if (uBrim.x > 0.5) { float sb = smoothstep(uBrim.y - 0.2, uBrim.y + 0.0, p.y) * (1.0 - smoothstep(uBrim.w * 0.55, uBrim.w, ax)) * smoothstep(0.18, 0.34, p.z); ao *= 1.0 - 0.5 * sb; alb *= 1.0 - 0.18 * sb; }
      alb = mix(alb, alb * vec3(1.0, 0.6, 0.6), sat(ck * 0.6 + nt * 0.35 + ear * 0.25) * blush * 0.75);
      // freckles: one dot per cell, AA by footprint, fades to a tint once the dots are sub-pixel
      if (uSkinP.y > 0.01) {
        float fm = (exp(-(pow(ax - 0.13, 2.0) / 0.012 + pow(p.y + 0.09, 2.0) / 0.006)) + exp(-(ax * ax / 0.004 + pow(p.y - uNose.x - 0.04, 2.0) / 0.006))) * front;
        vec2 cc = p.xy * 85.0; vec2 id = floor(cc); vec2 f = fract(cc); vec2 r2 = h22(id);
        float on = step(h21(id + 3.1), uSkinP.y * 0.75 * sat(fm * 1.4));
        float rad = 0.13 + 0.16 * h21(id + 9.7);
        float dd = length(f - (0.2 + 0.6 * r2)) - rad;
        float dot1 = fill(dd) * on;
        float k = band(fwidth(cc.x));
        float fr = mix(uSkinP.y * 0.12 * fm, dot1 * (0.55 + 0.35 * h21(id + 5.0)), k);
        alb = mix(alb, alb * vec3(0.62, 0.45, 0.34), sat(fr));
      }
      // buzz cut: stubble over the scalp
      if (uHairLine.w > 0.5) {
        vec3 d = p - vec3(0.0, 0.02, -0.03); float el = asin(clamp(d.y / length(d), -1.0, 1.0)); float az = atan(d.x, d.z);
        float m = smoothstep(-0.03, 0.03, el - hairlineEl(az));
        partColor = mix(partColor, partHair, m);
        float st = h21(floor(p.xy * 420.0) + floor(p.z * 420.0)); st = mix(0.5, st, band(fwidth(p.x * 420.0)));
        alb = mix(alb, lin(uHair) * (0.75 + 0.5 * st), m * 0.78);
      }
      // pores: object-space noise, fades out when smaller than a couple of pixels
      float pf = band(fwidth(p.x * 240.0));
      if (pf > 0.01) {
        float n0 = vn3(p * 240.0), e = 0.004;
        vec3 g = vec3(vn3((p + vec3(e, 0, 0)) * 240.0) - n0, vn3((p + vec3(0, e, 0)) * 240.0) - n0, vn3((p + vec3(0, 0, e)) * 240.0) - n0);
        Nd = normalize(N - g * 0.16 * pf * (1.0 - 0.5 * uSkinP.y));
        alb *= 1.0 - 0.04 * (n0 - 0.5) * pf;
      }
      float mid = band(fwidth(p.x * 70.0));
      alb *= 1.0 + 0.05 * (vn3(p * 70.0) - 0.5) * mid;
      // wrinkles with age: forehead lines, crow's feet, smile folds, under-eye
      if (old > 0.01) {
        float fy = (p.y - uBrowA.x - 0.07) * 42.0 + 0.25 * sin(p.x * 14.0);
        float fl = abs(fract(fy) - 0.5) / 42.0;
        float fh = fill(fl - 0.0011) * smoothstep(0.0, 0.02, p.y - uBrowA.x - 0.05) * smoothstep(uBrowA.x + 0.2, uBrowA.x + 0.12, p.y) * smoothstep(0.3, 0.12, ax) * front;
        vec2 cf = vec2(ax - uEyeA.x - R * 1.1, p.y - uEyeA.y); float ang = atan(cf.y, cf.x);
        float rays = abs(fract(ang * 3.2 / PI + 0.5) - 0.5) * length(cf);
        float crow = fill(rays - 0.0012) * smoothstep(0.075, 0.02, length(cf)) * step(0.0, cf.x);
        float under = exp(-pow((length(vec2(ax - uEyeA.x, (p.y - uEyeA.y) * 1.2)) - R * 1.32) / 0.01, 2.0)) * step(p.y, uEyeA.y - R * 0.5);
        alb = mix(alb, alb * vec3(0.7, 0.58, 0.56), sat(fh * 0.55 + crow * 0.5 + under * 0.3) * old);
      }
      {
        // nasolabial fold: deepens with age and with a smile
        float t = sat((uNose.x - 0.02 - p.y) / (uNose.x - 0.02 - (uMouthA.x - 0.035)));
        float x0 = 0.055 * uNose.z + 0.035, x1 = uMouthA.y * uMouthB.y * 1.22;
        float xf = mix(x0, x1, t) + 0.025 * sin(PI * t);
        float dn = ax - xf;
        float inside = t > 0.0 && t < 1.0 ? 1.0 : 0.0;
        float k = (0.25 * old + 0.3 * uMouthB.z + 0.08) * inside * front;
        alb *= 1.0 - k * (0.5 * exp(-pow(dn / 0.006, 2.0)) - 0.15 * exp(-pow((dn - 0.014) / 0.01, 2.0)));
        Nd = normalize(Nd + vec3(sign(p.x) * 0.0, 0.0, 0.0));
      }
      // eyebrows
      vec2 b = brow(p);
      float bm = fillSoft(b.x, uBrowA.z > 1.5 && uBrowA.z < 2.5 ? 0.003 : 0.0) * front;
      float strand = vn2(vec2((ax - uEyeA.x) * 260.0 + (p.y - uBrowA.x) * 120.0, (p.y - uBrowA.x) * 40.0));
      strand = mix(0.5, strand, band(fwidth(ax * 260.0)));
      bm *= 0.82 + 0.3 * strand * (1.0 - smoothstep(0.0, 0.2, b.y) * 0.3);
      alb = mix(alb, lin(uBrowC) * (0.85 + 0.3 * strand), sat(bm) * (1.0 - 0.5 * old * smoothstep(0.6, 1.0, b.y)));
      // nostrils
      float ns = uNose.w, nw = uNose.z;
      vec2 nq = vec2((ax - 0.027 * nw * sqrt(ns)) / (0.016 * ns), (p.z - (uNose.y - 0.0)) / (0.02 * ns));
      float nmask = fill(length(nq) - 1.0) * smoothstep(-0.2, -0.55, N.y) * smoothstep(0.04, 0.0, abs(p.y - (uNose.x - 0.045 * ns)));
      alb = mix(alb, alb * vec3(0.25, 0.12, 0.1), nmask * 0.85);
      // lips and mouth
      float interior, lipMask, lowerLip;
      vec4 ml = mouthLayer(p, interior, lipMask, lowerLip);
      float mf = smoothstep(0.25, 0.4, p.z);
      partColor = mix(partColor, partHair, sat(bm));
      partColor = mix(partColor, partMouth, max(interior, lipMask) * mf);
      vec3 lipC = mix(alb * vec3(0.86, 0.5, 0.5), lin(uLip.rgb), uLip.a);
      alb = mix(alb, lipC, lipMask * mf * 0.92);
      alb = mix(alb, alb * vec3(0.45, 0.25, 0.25), ml.a * mf);
      if (lipMask * mf > 0.01) { rough = mix(rough, mix(.54,.2,uLipGloss), lipMask); spec = mix(spec, .45+1.5*uLipGloss, lowerLip); Nd = normalize(mix(Nd, Nd + vec3(0.0, 0.35, 0.0), lowerLip * 0.6)); }
      if (interior * mf > 0.001) {
        vec3 c = tonemap(ml.rgb * 0.9);
        alb = mix(alb, ml.rgb * 0.9, interior * mf);
        ao *= 1.0 - 0.3 * interior * mf;
      }
    }
    col = shadeSkin(alb, Nd, V, ao, rough, spec);
    if (body && shirt) col = shadeGeneric(alb, N, V, ao, 0.85, 0.12, 0.35);
    if (!body) {
      // assistant states keep their light on the forehead (loading ring, thinking orb), as in the other styles
      vec2 fp = vec2(p.x, p.y - 0.06);
      if (uOrb.w > 0.001) { vec2 od = fp - uOrb.xy; float r2 = dot(od, od); float og = exp(-r2 / (uOrb.z * uOrb.z * 4.0)); float oc = 1.0 - smoothstep(uOrb.z * 0.35, uOrb.z, sqrt(r2)); col += vec3(1.0, 0.92, 0.8) * og * 0.6 * uOrb.w * front; col = mix(col, vec3(2.0), oc * uOrb.w * front * 0.9); }
      if (uRing.w > 0.001) { vec2 rd = fp - uRing.xy; float rr = length(rd); float bnd = exp(-pow((rr - uRing.z) / 0.014, 2.0)); float a = atan(rd.y, rd.x); float sweep = 0.35 + 0.65 * fract((a - uRingA) / 6.2831853); col = mix(col, vec3(2.2), bnd * uRing.w * sweep * front); }
    }
  } else if (uMat == 1) {
    // eye: iris frame is vObj (+Z = iris), lids are in the head frame (vLid)
    float side = uEyeB.z; float xo = vLid.x * side, y = vLid.y;
    float shape = uEyeB.y; float blink = uLids.x, sq = uLids.y, wide = uLids.z, csq = uLids.w;
    float xn = clamp(xo >= 0.0 ? xo / 0.9 : xo / 0.78, -1.0, 1.0); float arc = sqrt(max(0.0, 1.0 - xn * xn));
    float ou = mix(0.8, 0.97, wide) * (1.0 - 0.38 * sq);
    float up;
    if (shape < 0.5) up = ou * arc;
    else if (shape < 1.5) up = ou * pow(max(0.0, 1.0 - xn * xn), 0.8) * (1.0 + 0.12 * xn) - 0.04 * (1.0 - abs(xn));
    else up = ou * pow(max(0.0, 1.0 - pow(abs(xn), 2.4)), 0.6) - 0.08 * max(0.0, xn);
    up -= uEyeB.w * 0.3 * (0.5 - 0.5 * xn);
    float lo = -mix(0.6, 0.34, csq) * (shape > 0.5 && shape < 1.5 ? pow(max(0.0, 1.0 - xn * xn), 0.65) : arc) - 0.02;
    float upB = mix(up, lo + 0.02, blink);
    float dU = upB - y, dL = y - lo;
    float open = min(dU, dL); open = vLid.z < 0.0 ? -1.0 : open;
    float vis = fill(-open);
    vec3 skin = lin(uSkin);
    // eyeball
    vec3 q = vObj; float r = length(q.xy); float irisR = 0.5 * uEyeB.x; float rr = r / irisR;
    vec3 sclera = vec3(0.9, 0.87, 0.84) * mix(1.0, 0.86, smoothstep(0.55, 0.95, abs(xo)));
    sclera = mix(sclera, vec3(0.92, 0.72, 0.7), smoothstep(0.6, 0.95, abs(xo)) * 0.35);
    vec3 eye = sclera;
    if (q.z > 0.0) {
      float a = atan(q.y, q.x);
      float f1 = vn2(vec2(a * 9.0, rr * 3.0)); float f2 = vn2(vec2(a * 26.0, rr * 7.0));
      float fk = band(fwidth(a * 26.0 / 6.283) * 1.4);
      vec3 ic = lin(uEyeC);
      vec3 iris = mix(ic * 1.9 + vec3(0.06, 0.04, 0.0), ic * 0.75, smoothstep(0.2, 0.85, rr));
      iris *= 0.8 + 0.3 * f1 + 0.25 * (f2 - 0.5) * fk;
      iris *= mix(1.0, 0.28, smoothstep(0.78, 1.0, rr));
      float pr = 0.4;
      float pupil = fill(rr - pr);
      iris = mix(iris, vec3(0.01), pupil);
      float im = fill(rr - 1.0);
      eye = mix(sclera, iris, im);
    }
    vec3 Ne = N;
    eye *= mix(0.42, 1.0, smoothstep(0.0, 0.3, dU));                     // lid shadow on the eyeball
    vec3 ec = shadeGeneric(eye, Ne, V, 1.0, 0.25, 0.0, 0.4);
    vec3 Rv = reflect(-V, Ne);
    ec += vec3(1.0) * 3.0 * smoothstep(0.972, 0.982, dot(Rv, normalize(uLk + vec3(0.0, 0.1, 0.0))));
    ec += vec3(0.9, 0.95, 1.0) * 1.2 * smoothstep(0.988, 0.994, dot(Rv, normalize(uLf + vec3(0.0, -0.3, 0.2))));
    // lids: skin, a crease above, the lash line along the edge, lashes as tapered strokes, thin lower lash line
    vec3 lid = skin * 0.97;
    float crease = exp(-pow((y - (up + 0.24 + 0.08 * blink)) / 0.03, 2.0)) * (1.0 - blink) * smoothstep(0.95, 0.6, abs(xn));
    lid *= 1.0 - 0.22 * crease;
    vec3 lc = shadeSkin(lid, N, V, 0.94, 0.5, 0.45);
    float lw = 0.065 + 0.07 * smoothstep(-0.2, 0.9, xn) + (shape > 0.5 && shape < 1.5 ? 0.03 * smoothstep(0.6, 1.0, xn) : 0.0);
    float lash = fill(-dU - lw) * fill(dU - 0.01) * smoothstep(1.0, 0.85, abs(xn) * (1.0 - 0.1 * step(0.0, xn)));
    float sp = abs(fract(xo * 13.0 + 0.5) - 0.5);
    float strokes = fill(sp * 0.12 - 0.016 * (1.0 - sat((-dU - lw) / 0.11))) * step(lw, -dU) * fill(-dU - lw - 0.11) * smoothstep(-0.5, 0.2, xn) * band(fwidth(xo * 13.0));
    float lowL = fill(abs(dL + 0.012) - 0.012) * smoothstep(0.95, 0.5, abs(xn)) * (1.0 - blink);
    col = mix(lc, ec, vis);
    partColor = mix(partHead, partEyes, vis);
    vec3 lashC = vec3(0.025, 0.018, 0.016);
    col = mix(col, lashC, sat(lash + strokes * 0.9));
    col = mix(col, mix(col, lashC, 0.5), lowL * (1.0 - vis * 0.3));
  } else if (uMat == 2) {
    partColor = partHair;
    // hair: Kajiya-Kay highlights along the clump, strand detail that fades when sub-pixel
    vec3 T = normalize(vT - N * dot(vT, N));
    float clump = vAux.x, along = vAux.y, cid = vAux.z, cx = vAux.w;
    vec3 base = lin(uHair);
    base *= 0.88 + 0.24 * cid;
    if (uHi.a > 0.5 && fract(cid * 7.13) > 0.58) base = mix(base, lin(uHi.rgb), 0.55 + 0.35 * smoothstep(0.2, 0.9, along));
    float grey = uAgeDetail.y;
    float gs = h21(vec2(floor(cx * 30.0) + cid * 31.0, floor(cid * 97.0)));
    base = mix(base, vec3(0.62, 0.62, 0.64), sat(grey * 1.25 - gs * 0.6) * grey);
    base *= mix(0.72, 1.08, smoothstep(0.0, 0.6, along));
    float sf = cx * 18.0 + vn2(vec2(cid * 9.0, along * 4.0)) * 2.0;
    float strand = vn2(vec2(sf * 3.0, along * 2.0));
    float k = band(fwidth(sf * 3.0));
    // A staggered boundary follows the end of each combed section.
    if (along>.94 && along>.983+.017*mix(.5,strand,k)) discard;
    base *= 1.0 + 0.22 * (strand - 0.5) * k;
    float ao = mix(0.72, 1.0, clump);
    if (!gl_FrontFacing) ao *= 0.6;
    vec3 H = normalize(uLk + V);
    float th = dot(normalize(T + N * 0.12), H); float s1 = pow(sqrt(max(0.0, 1.0 - th * th)), 90.0);
    float th2 = dot(normalize(T - N * 0.1), H); float s2 = pow(sqrt(max(0.0, 1.0 - th2 * th2)), 22.0);
    float nl = dot(N, uLk);
    vec3 c = base * sat((nl + 0.45) / 1.45) * KEYC * 0.85 + base * mix(GROUND, SKY, N.y * 0.5 + 0.5) * 0.5;
    c += base * (dot(N, uLf) * 0.5 + 0.5) * FILLC;
    float sm = sat(nl + 0.3);
    c += (vec3(0.2) * s1 * (0.7 + 0.3 * strand * k) + base * 1.4 * s2 * (0.6 + 0.5 * strand * k)) * sm * KEYC * 0.7;
    c += RIMC * pow(1.0 - max(dot(N, V), 0.0), 3.0) * sat(dot(N, uLr) * 0.6 + 0.5) * 0.3;
    col = c * ao;
  } else if (uMat == 4) {
    col = shadeGeneric(lin(uFrame), N, V, 1.0, uMetal > 0.5 ? 0.28 : 0.22, uMetal > 0.5 ? 2.2 : 1.2, 0.2);
    if (uMetal > 0.5) col += lin(uFrame) * KEYC * 0.4 * pow(sat(dot(reflect(-V, N), uLk)), 8.0);
    // A narrow overhead reflection follows the polished rim and hinge.
    vec3 r = reflect(-V, N);
    float strip = (1.-smoothstep(.055,.21,abs(r.y-.62))) * smoothstep(-.25,.7,r.z);
    col += SKY * (.076 * strip + .005 * max(0.,r.y));
    if (vAux.z > .5) col = vec3(.52,.46,.36) * (.4 + .6*max(0.,r.y) + strip);
  } else if (uMat == 5) {
    // Keep eyes visible through clear optics. The smoke gradient belongs to
    // the lens while the softbox reflection moves independently of the frame.
    vec3 r = reflect(-V,N);
    float fresnel = pow(1.-sat(abs(dot(N,V))),5.);
    float box = (1.-smoothstep(.04,.15,abs(r.y-.22+.08*r.x))) * (1.-smoothstep(.16,.44,abs(r.x+.45))) * max(0.,r.z);
    float dark = smoothstep(.5,.85,uTintL.a);
    float shade = smoothstep(-.1,.08,vAux.z);
    vec3 tint = lin(uTintL.rgb) * mix(.28,.37-.24*shade,dark);
    col = tint + SKY * (.009 + .014*r.y + .25*fresnel + mix(.76,.058,dark)*box);
    alpha = sat(uTintL.a + dark*(shade-.5)*.10 + .6*fresnel + .145*box);
    // The clear oval lenses catch a cool window reflection above the pupils.
    if (vAux.w > .5 && uTintL.a < .1) {
      float pane = (1.-smoothstep(.025,.135,abs(r.y-.10+.052*r.x))) * smoothstep(.54,.96,r.z);
      col = mix(col,vec3(.025,.38,1.35) + box*.6,pane);
      alpha = sat(alpha + .32*pane);
    }
  } else if (uMat == 8) {
    vec3 tint = vec3(0.85, 0.55, 0.18);
    float tA = 0.45;
    float fr = 0.04 + 0.96 * pow(1.0 - abs(dot(N, V)), 5.0);
    vec3 Rv = reflect(-V, N);
    vec3 env = mix(GROUND * 0.6, SKY * 1.2, Rv.y * 0.5 + 0.5);
    float glint = smoothstep(0.985, 0.995, dot(Rv, uLk));
    vec3 c = tint * 0.25 * tA + env * fr * 0.8 + vec3(3.0) * glint;
    alpha = sat(tA + fr * 0.6 + glint);
    col = c;
  } else if (uMat == 6) {
    float kind = vAux.z, t = vAux.y, u = vAux.w; vec3 alb = lin(uHatC); float rough = 0.8, spec = 0.2, ao = 1.0;
    vec3 p = vObj;
    if (kind < 1.5) {
      float seams = abs(fract(u * 6.0) - 0.5) / 6.0; float sw = fill(seams * 6.283 * 0.45 - 0.0016) * step(t, 0.99);
      alb *= 1.0 - 0.22 * sw * band(fwidth(u * 6.0) * 4.0);
      if (t > 1.0) { float st = abs(fract((t - 1.0) * 6.0) - 0.5); alb *= 1.0 - 0.25 * fill(st / 6.0 * 0.3 - 0.002) * band(fwidth(t * 6.0) * 2.0); if (!gl_FrontFacing) alb *= 0.65; }
      if (t > 2.5) alb *= 0.85;
      float tw = vn3(p * 300.0); alb *= 1.0 + 0.08 * (tw - 0.5) * band(fwidth(p.x * 300.0));
    } else if (kind < 2.5) {
      float rib = 0.5 + 0.5 * sin(u * 6.2831 * 52.0); float rb = band(fwidth(u * 52.0) * 1.5);
      N = normalize(N + vec3(cos(u * 6.2831), 0.0, -sin(u * 6.2831)) * 0.0 + cross(N, vec3(0.0, 1.0, 0.0)) * (rib - 0.5) * 0.25 * rb);
      alb *= 0.92 + 0.16 * mix(0.5, rib, rb);
      float cuff = smoothstep(0.74, 0.76, t) * step(t, 1.5); alb *= 1.0 - 0.12 * cuff * (1.0 - smoothstep(0.76, 0.82, t));
      if (t > 2.5) { float fz = vn3(p * 160.0); alb *= 0.85 + 0.3 * mix(0.5, fz, band(fwidth(p.x * 160.0))); rough = 1.0; }
    } else if (kind < 3.5) {
      float lea = vn3(p * 40.0) * 0.6 + vn3(p * 140.0) * 0.4 * band(fwidth(p.x * 140.0));
      alb *= 0.85 + 0.3 * lea; rough = 0.42; spec = 0.8;
      float seam = min(abs(p.x), abs(abs(u - 0.5) - 0.25) * 2.0);
      alb *= 1.0 - 0.3 * fill(abs(p.x) - 0.004) * step(0.0, p.z);
      float fleece = smoothstep(0.9, 0.93, t);
      float fz = vn3(p * 220.0); fz = mix(0.5, fz, band(fwidth(p.x * 220.0)));
      alb = mix(alb, vec3(0.86, 0.8, 0.7) * (0.8 + 0.4 * fz), fleece);
      if (fleece > 0.5) { rough = 1.0; spec = 0.05; }
    } else {
      // woven straw body, the colour is the ribbon band
      vec2 w = vec2(u * 260.0, t * 70.0);
      float weave = 0.5 + 0.5 * sin(w.x * 6.283) * sin(w.y * 6.283); weave = mix(0.5, weave, band(fwidth(w.x)));
      vec3 straw = vec3(0.74, 0.58, 0.32) * (0.85 + 0.3 * weave);
      float ribbon = smoothstep(0.82, 0.84, t) * (1.0 - smoothstep(0.97, 0.99, t)) * step(t, 1.0);
      alb = mix(straw, alb, ribbon);
      if (t > 1.0 && !gl_FrontFacing) alb *= 0.7;
    }
    if (!gl_FrontFacing && t < 1.0) alb *= 0.45;
    col = shadeGeneric(alb, N, V, ao, rough, spec, 0.35);
  } else {
    // goggle rings: dark leather (aux.z 1) or brass (aux.z 3)
    bool brass = vAux.z > 2.0;
    vec3 alb = brass ? vec3(0.78, 0.6, 0.3) : vec3(0.22, 0.15, 0.11);
    col = shadeGeneric(lin(alb), N, V, 1.0, brass ? 0.3 : 0.55, brass ? 2.0 : 0.5, 0.2);
    if (brass) col += lin(alb) * KEYC * 0.35 * pow(sat(dot(reflect(-V, N), uLk)), 6.0);
  }
  col = mix(col, col * lin(uTint.rgb) * 1.6 + lin(uTint.rgb) * 0.12, uTint.w * 0.65);
  col *= uDim;
  vec3 o = partTint(tonemap(col), partColor);
  if (uMask > 0.5) o = vec3(1.0, 0.0, 0.0);
  outColor = vec4(o * alpha, alpha); outEye = vec4(0.0);
}`;

type M4 = Float32Array;
interface GMesh { vao: WebGLVertexArrayObject; count: number; bufs: WebGLBuffer[] }
export interface FaceWeights { [k: string]: number }
export interface PersonFrame {
  alloy?: boolean;
  cryTime?: number;
  breath?: [number, number, number, number];
  light?: import("./portrait-light").PortraitLight;
  material?: { layer: number; previous: number; start: number; parts?: number; meshReveal?: number };
  orbit?: { yaw: number; pitch: number };
  contact: number;
  vp: M4; cam: number[]; model: M4; bodyM: M4; time: number;
  w: FaceWeights; tint: number[]; dim: number; orb: number[]; ring: number[]; ringA: number; mask: boolean; lights: number[][];
}
const hexRgb = (h: string): [number, number, number] => { const v = parseInt(h.slice(1), 16); return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255]; };
function mul(a: M4, b: M4): M4 { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; }
function T(x: number, y: number, z: number): M4 { const m = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]); return m; }
function S(s: number): M4 { return new Float32Array([s, 0, 0, 0, 0, s, 0, 0, 0, 0, s, 0, 0, 0, 0, 1]); }
function rotYX(yaw: number, pitch: number): number[] {
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  // column-major 3x3: R = Ry(yaw) * Rx(-pitch)
  return [cy, 0, -sy, sy * sp, cp, cy * sp, sy * cp, -sp, cy * cp];
}
function m3mul(a: number[], b: number[]): number[] { const o = new Array(9).fill(0); for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) { let s = 0; for (let k = 0; k < 3; k++) s += a[k * 3 + r] * b[c * 3 + k]; o[c * 3 + r] = s; } return o; }
function m3to4(r: number[]): M4 { return new Float32Array([r[0], r[1], r[2], 0, r[3], r[4], r[5], 0, r[6], r[7], r[8], 0, 0, 0, 0, 1]); }
const SHAPE_KEYS: (keyof PersonParams)[] = ["head", "width", "length", "jaw", "chin", "cheeks", "ears", "stylize", "eyeSize", "eyeSpacing", "noseSize", "noseWidth", "mouthWidth", "lips", "age", "shoulders"];

export class PersonRenderer {
  // The backup mesh uses 5.2 scene units per metre, like the fitted head.
  private readonly motion = hairMotion(5.2);
  private readonly reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
  private gl: WebGL2RenderingContext; private prog: WebGLProgram; private locs = new Map<string, WebGLUniformLocation | null>();
  private p: PersonParams | null = null; shape: G.Shape | null = null;
  private m: Record<string, GMesh | null> = {};
  private sig: Record<string, string> = {}; private coarse = false; private fineAt = 0;
  private eyeMesh: GMesh;
  /** test hook: hide parts to inspect the head mesh */
  debug = { noEyes: false };
  stats = { builds: 0, lastBuildMs: 0, tris: 0, coarse: false };
  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl;
    const mk = (t: number, src: string): WebGLShader => { const s = gl.createShader(t)!; gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error("person shader: " + gl.getShaderInfoLog(s)); return s; };
    this.prog = gl.createProgram()!; gl.attachShader(this.prog, mk(gl.VERTEX_SHADER, VS)); gl.attachShader(this.prog, mk(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(this.prog);
    if (!gl.getProgramParameter(this.prog, gl.LINK_STATUS)) throw new Error("person link: " + gl.getProgramInfoLog(this.prog));
    this.eyeMesh = this.upload(G.sphereMesh(44, 64));
  }
  private l(n: string): WebGLUniformLocation | null { if (!this.locs.has(n)) this.locs.set(n, this.gl.getUniformLocation(this.prog, n)); return this.locs.get(n) ?? null; }
  private f(n: string, v: number): void { this.gl.uniform1f(this.l(n), v); }
  private v3(n: string, v: ArrayLike<number>): void { this.gl.uniform3f(this.l(n), v[0], v[1], v[2]); }
  private v4(n: string, a: number, b: number, c: number, d: number): void { this.gl.uniform4f(this.l(n), a, b, c, d); }
  private upload(m: G.PMesh): GMesh {
    const gl = this.gl, vao = gl.createVertexArray()!; gl.bindVertexArray(vao); const bufs: WebGLBuffer[] = [];
    const attr = (loc: number, data: Float32Array, n: number): void => { const b = gl.createBuffer()!; bufs.push(b); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, n, gl.FLOAT, false, 0, 0); };
    attr(0, m.pos, 3); attr(1, m.nor, 3); attr(2, m.aux, 4); attr(3, m.tan, 3);
    const ib = gl.createBuffer()!; bufs.push(ib); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.idx, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    return { vao, count: m.idx.length, bufs };
  }
  private drop(k: string): void { const g = this.m[k]; if (g) { for (const b of g.bufs) this.gl.deleteBuffer(b); this.gl.deleteVertexArray(g.vao); } this.m[k] = null; }
  private put(k: string, mesh: G.PMesh | null): void { this.drop(k); this.m[k] = mesh ? this.upload(mesh) : null; }
  /** coarse = a lighter head mesh while a slider is being dragged; the full mesh follows 250 ms after the last change. */
  setParams(p: PersonParams, coarse = false): void {
    if (p.hair >= 8 && p.hair !== 40) p = { ...p, hair: [4, 1, 7, 3, 3, 4, 2, 4, 5, 6, 4, 4, 4, 7, 7, 7, 7, 7, 7, 6, 7, 7, 1, 1, 7, 4, 4, 1, 4, 4][p.hair - 8] ?? 2 };   // Match the closest cut on the fallback mesh.
    this.p = { ...p };
    const shapeSig = SHAPE_KEYS.map((k) => p[k]).join(",");
    const t0 = performance.now();
    const shapeChanged = shapeSig !== this.sig.shape || (!coarse && this.coarse);
    if (shapeChanged) {
      const s = G.shapeOf(p); G.seatEyes(s); this.shape = s;
      this.put("head", G.headMesh(s, !coarse)); this.coarse = coarse; this.stats.coarse = coarse;
      this.put("earL", G.earMesh(s, true)); this.put("earR", G.earMesh(s, false)); this.put("body", G.bodyMesh(s));
      this.sig.shape = shapeSig; this.sig.hair = ""; this.sig.hat = ""; this.sig.glasses = "";
      this.rt = new G.RadiusTable(G.headSdf(s));
    }
    if (coarse) this.fineAt = performance.now() + 250;
    const s = this.shape!;
    const hairSig = [p.hair, p.age, p.hat].join(",");
    if (hairSig !== this.sig.hair) {
      const hl = G.hatTopLine(p.hat);
      this.put("hair", G.hairMesh(s, this.rt!, p.hair, p.age / 100, p.hat > 0, hl)); this.sig.hair = hairSig;
    }
    const hatSig = [p.hat, p.hair, p.hat === 1 ? p.hatTurn : 0].join(",");
    if (hatSig !== this.sig.hat) {
      const H = G.hairStyle(p.hair, p.age / 100), hairT = H ? 0.018 + (p.hair === 7 ? 0.04 : 0) : 0;
      const hm = G.hatMesh(s, this.rt!, p.hat, hairT, p.hatTurn === 1); this.brim = hm?.brim ?? null;
      this.put("hat", hm ? hm.shell : null); this.put("hatTrim", hm ? hm.trim : null); this.put("hatGlass", hm ? hm.glass : null); this.sig.hat = hatSig;
    }
    this.stats.builds++; this.stats.lastBuildMs = performance.now() - t0;
    this.stats.tris = Object.values(this.m).reduce((a, g) => a + (g ? g.count / 3 : 0), 0) + this.eyeMesh.count / 3 * 2;
  }
  private rt: G.RadiusTable | null = null;
  private brim: { y: number; z: number } | null = null;
  params(): PersonParams | null { return this.p ? { ...this.p } : null; }
  /** Head-space points for the focus buttons (face, eyes, mouth), before the head scale. */
  anchors(): { eyes: number[]; nose: number[]; mouth: number[]; face: number[]; hs: number } | null {
    const s = this.shape; if (!s) return null;
    return { eyes: [0, s.ey, s.ez + s.R], nose: [0, s.noseY + .1, s.noseZ], mouth: [0, s.mouthY, s.mouthZ], face: [0, -0.1, 0.4], hs: s.hs };
  }
  headMatrix(model: M4): M4 { const hs = this.shape ? this.shape.hs : 1; return mul(model, mul(T(0, -0.45, 0), mul(S(hs), T(0, 0.45, 0)))); }

  /** 1.25.9: the stylized eye landmark, so the Realistic look can carry the glasses and hat meshes onto its head. */
  accShape(): { ex: number; ey: number; ez: number; R: number } | null { const s = this.shape; return s ? { ex: s.ex, ey: s.ey, ez: s.ez, R: s.R } : null; }
  /** acc: draw only the glasses and hat with this matrix (used by the Realistic look). */
  draw(F: PersonFrame, acc?: { matrix: M4; sideX: number }): void {
    const gl = this.gl, p = this.p, s = this.shape; if (!p || !s) return;
    if (this.coarse && performance.now() > this.fineAt) this.setParams(p, false);
    const gSig = p.glasses + ":" + (acc?.sideX ?? s.sideX);
    if (gSig !== this.sig.glasses) { const gm = G.glassesMesh(acc ? { ...s, sideX: acc.sideX } : s, p.glasses); this.put("frame", gm ? gm.frame : null); this.put("lens", gm ? gm.lens : null); this.sig.glasses = gSig; }
    gl.useProgram(this.prog);
    this.f("uParts", F.material?.parts ?? 0);
    const W = F.w, hm = acc?.matrix ?? this.headMatrix(F.model);
    gl.uniformMatrix4fv(this.l("uVP"), false, F.vp); this.v3("uCam", F.cam);
    this.v3("uLk", F.lights[0]); this.v3("uLf", F.lights[1]); this.v3("uLr", F.lights[2]); this.f("uTime", F.time);
    const age = p.age / 100;
    const detail = ageProfile(p);
    gl.uniform2f(this.l("uAgeDetail"), detail.texture, detail.grey);
    this.v3("uSkin", this.skinColor(p));
    this.v4("uSkinP", p.blush / 100, p.freckles / 100, age, p.hair === 1 ? 1 : 0);
    const H = G.hairStyle(p.hair === 1 ? 2 : p.hair, age);
    this.v4("uHairLine", H ? H.line.F : 0.6, H ? H.line.S : 0.1, H ? H.line.B : -0.5, p.hair === 1 && p.hat === 0 ? 1 : p.hair === 1 ? 1 : 0);
    const hair = hexRgb(hairHex(p)); this.v3("uHair", hair);
    const hi = HIGHLIGHT[p.highlight]; const hic = hi ? hexRgb(hi) : [0, 0, 0]; this.v4("uHi", hic[0], hic[1], hic[2], hi ? 1 : 0);
    const browC = p.browColor === 0 ? hair.map((c) => c * 0.85) : hexRgb(hairHex(p, p.browColor - 1));
    const browGrey = detail.grey * .6; this.v3("uBrowC", browC.map((c) => c + (0.6 - c) * browGrey));
    const lip = LIPS[p.lipColor]; const lc = lip ? hexRgb(lip) : [0, 0, 0]; this.v4("uLip", lc[0], lc[1], lc[2], lip ? p.lipCoverage / 100 : 0);
    this.f("uLipGloss", p.lipGloss / 100);
    this.v3("uEyeC", hexRgb(eyeHex(p)));
    this.gl.uniform2f(this.l("uOutfit"), p.shirtStyle, p.zip/100);
    this.v3("uShirt", hexRgb(shirtHex(p))); this.v3("uFrame", hexRgb(FRAMES[p.frame])); this.f("uMetal", p.frame === 2 || p.frame === 3 ? 1 : 0);
    const tint = hexRgb(TINTS[p.tint]);
    const tA = p.tint === 0 ? 0.028 : p.glasses === 4 ? 0.94 : 0.42;
    this.v4("uTintL", tint[0], tint[1], tint[2], tA);
    this.v3("uHatC", hexRgb(HATC[p.hatColor]));
    this.v4("uBrim", this.brim && p.hat === 1 ? 1 : 0, this.brim?.y ?? 0, this.brim?.z ?? 0, 0.3);
    // shared face state (ARKit-style weights) to the face features
    const smile = Math.max(W.mouthSmileLeft ?? 0, W.mouthSmileRight ?? 0), frown = Math.max(W.mouthFrownLeft ?? 0, W.mouthFrownRight ?? 0);
    this.v4("uMouthA", s.mouthY, s.mouthW, s.lips, W.jawOpen ?? 0);
    this.v4("uMouthB", W.mouthCurve ?? 0.32, (W.mouthWidth ?? 0.105) / 0.105, smile, frown);
    this.v4("uEyeA", s.ex, s.ey, s.ez, s.R);
    this.v4("uBrowA", s.browY + (p.browHeight - 50) / 50 * 0.03, (1 + 0.5 * (p.browThick - 50) / 50) * (1 - 0.25 * s.old) * (1 + 0.15 * s.child), p.brow, 0.012 * (W.browRaise ?? 0));
    this.v4("uBrowB", W.browInnerUp ?? 0, W.browOuterUpLeft ?? 0, W.browOuterUpRight ?? 0, Math.max(W.browDownLeft ?? 0, W.browDownRight ?? 0));
    this.v4("uNose", s.noseY, s.noseZ, s.noseW, s.noseS);
    this.v4("uTint", F.tint[0], F.tint[1], F.tint[2], F.tint[3]); this.f("uDim", F.dim);
    this.v4("uOrb", F.orb[0], F.orb[1], F.orb[2], F.orb[3]); this.v4("uRing", F.ring[0], F.ring[1], F.ring[2], F.ring[3]); this.f("uRingA", F.ringA); this.f("uMask", F.mask ? 1 : 0);
    this.f("uJaw", 0.035 * (W.jawOpen ?? 0));
    const I3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];
    gl.uniformMatrix3fv(this.l("uGaze"), false, I3);
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true);
    const draw = (k: string | GMesh, mat: number, M: M4, cull: boolean): void => {
      const g = typeof k === "string" ? this.m[k] : k; if (!g) return;
      if (cull) { gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); gl.frontFace(gl.CCW); } else gl.disable(gl.CULL_FACE);
      gl.uniform1i(this.l("uMat"), mat); gl.uniformMatrix4fv(this.l("uM"), false, M);
      gl.bindVertexArray(g.vao); gl.drawElements(gl.TRIANGLES, g.count, gl.UNSIGNED_INT, 0);
    };
    gl.uniformMatrix4fv(this.l("uM2"), false, hm);
    if (!acc) {
    draw("body", 3, F.bodyM, true);
    draw("head", 0, hm, true);
    const earsHidden = p.hair === 3 || p.hair === 4 || p.hair === 7 || p.hat === 2 || p.hat === 3;
    if (!earsHidden) { draw("earL", 0, hm, true); draw("earR", 0, hm, true); }
    // eyes: the gaze turns the eyeball, the lids stay in the head frame
    const ly = W.eyeLookX ?? 0, lp = W.eyeLookY ?? 0;
    for (const side of [1, -1]) {
      const conv = -side * 0.05;
      const r = rotYX(ly * 0.42 + conv, lp * 0.32);
      const M = mul(hm, mul(T(side * s.ex, s.ey, s.ez), mul(S(s.R), m3to4(r))));
      gl.uniformMatrix3fv(this.l("uGaze"), false, m3mul(rotYX(-side * s.eyeYaw, 0), r));
      const L = side > 0 ? "Left" : "Right";   // the eye on +x is the character's left
      this.v4("uEyeB", 1 + 0.25 * (p.iris - 50) / 50, p.eyeShape, side, W.eyeSlant ?? 0);
      this.v4("uLids", W["eyeBlink" + L] ?? 0, W["eyeSquint" + L] ?? 0, W["eyeWide" + L] ?? 0, W["cheekSquint" + L] ?? 0);
      if (!this.debug.noEyes) draw(this.eyeMesh, 1, M, true);
    }
    gl.uniformMatrix3fv(this.l("uGaze"), false, I3);
    const {swing,shift} = this.motion(hm,F.time,F.orbit);
    const flex = this.reduceMotion.matches ? 0 : [0,0,.08,.63,.96,.86,0,.14][p.hair];
    this.v4("uHairLag",swing[0],swing[1],swing[2],flex);
    const fringe = p.hat || p.hair===5 ? 0 : p.hair===2 ? .52 : .09;
    this.v4("uHairShift",shift[0]*5.2,shift[1]*5.2,shift[2]*5.2,fringe);
    draw("hair", 2, hm, false);
    }
    // The glasses follow eye spacing. Hats fit the whole skull, independently
    // of the eyes, with extra depth at the back of the realistic crown.
    let crown = hm;
    if (acc && p.hat) {
      const fit = S(1.06);
      const loose = p.hair === 3 || p.hair === 4;
      fit[10] = loose ? 1.15 : 1.07;
      // The cap mesh already includes clearance for curls. The realistic
      // hair is compressed under it, so seat the band closer to the temples.
      if (p.hat === 1) {
        fit[0] = loose ? 1.02 : p.hair === 7 ? .93 : .98;
        fit[5] = .98;
        if (p.hair === 7) fit[10] = 1;
      }
      const head = mul(F.model, mul(T(0, -0.45, 0), mul(S(1 + 0.1 * (p.head - 50) / 50), T(0, 0.45, 0))));
      crown = mul(head, mul(T(0, 0.038, loose ? 0.043 : 0.055), fit));
    }
    draw("hat", 6, crown, false);
    draw("hatTrim", 7, crown, true);
    draw("frame", 4, hm, true);
    // see-through last: lenses and goggle glass, no depth writes
    gl.depthMask(false);
    draw("lens", 5, hm, false);
    draw("hatGlass", 8, crown, false);
    gl.depthMask(true);
    gl.bindVertexArray(null); gl.enable(gl.CULL_FACE);
  }
  skinColor(p: PersonParams): number[] {
    const c = hexRgb(SKIN[p.skin]); const u = (p.under - 50) / 50;
    const warm = [1.03, 1.0, 0.9], cool = [1.0, 0.95, 1.04];
    const k = u * 0.5 + 0.5; return c.map((v, i) => Math.min(1, v * (cool[i] + (warm[i] - cool[i]) * k)));
  }
}
