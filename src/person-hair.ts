// Combed guides for loose hair. Design in millimetres, then fit the same
// curves to each morphed skull. Every ribbon retains its own root and UVs.
type Point = number[];
export type HairCard = (points: Point[], sides: Point[], widths: number[], seed: number, layer: number) => void;
type PortraitCut = "cascade" | "pixie" | "tucked" | "lowpony" | "curtains";
type Cut = "quiff" | "bob" | "blunt" | "sleek" | "silk" | "fringe" | "long" | "waves" | "shag" | "swept" | PortraitCut;
const { sin, cos, PI } = Math;
function ease(a: number, b: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

// Centred differences keep the tangent continuous through every control point.
function spline(path: Point[], steps: number, offset = 0): Point[] {
  const points: Point[] = [];
  const last = (path.length-1)*steps;
  for (let k = 0; k < last; k++) {
    // Stagger the samples between neighbouring curves without moving
    // either endpoint. Shared rows of vertices show up as horizontal kinks.
    const u = (k + (k === 0 ? 0 : offset))/steps;
    const i = Math.floor(u), t = u-i;
    const a = path[Math.max(0, i - 1)], b = path[i], c = path[i + 1], d = path[Math.min(path.length - 1, i + 2)];
    points.push(b.map((v, j) => v + .5*t*(c[j]-a[j] +
      t*(2*a[j] - 5*v + 4*c[j] - d[j] + t*(3*(v-c[j]) + d[j]-a[j])))));
  }
  points.push(path[path.length - 1]);
  return points;
}

// Shape the bob before interpolation so the roots and ribbon count stay fixed.
function shapeBob(path: Point[], layer: number, angle: number, phase: number, pair: number, fringe: boolean) {
  const sweep = 6*sin(phase*.39+.65)+4;
  const front = 1-ease(.71,1.39,Math.abs(angle));
  for (let i=1; i<path.length; i++) {
    const p = path[i], t = i/(path.length-1);
    if (fringe) {
      p[0] += ease(.3,1,t)*sweep;
      p[1] += ease(.54,1,t)*(3*sin(phase*1.13)+1+2*cos(phase+pair));
      // Follow the curve of the forehead as each lock sweeps sideways.
      p[2] -= ease(.45,1,t)*.006*(p[0]**2-(p[0]-sweep)**2);
    } else {
      // Pull the face-framing locks back from the jaw without thinning the nape.
      const fall = ease(.39,.89,t);
      const curl = fall*(3.2*sin(phase+t*6)+2*sin(pair+phase*1.74))*layer;
      p[0] += curl*cos(angle)+Math.sign(angle)*front*fall*7;
      p[2] -= curl*sin(angle)+front*fall*(8+7*ease(.7,1,t));
      p[1] += ease(.71,1,t)*(9*front+4.2*sin(phase*1.44+pair*.5)+2.7*cos(angle*12));
    }
  }
}

export function looseHair(cut: Cut, skull: Float32Array, random: () => number, emit: HairCard, volume = 50, rim: Point[] = []): void {
  let top = 0, temple = 0, brow = 0;
  for (let i = 0; i < skull.length; i += 3) {
    const x = Math.abs(skull[i]), y = skull[i + 1], z = skull[i + 2];
    top = Math.max(top, y);
    if (y > 0.042 && y < 0.086) {
      temple = Math.max(temple, x);
      brow = Math.max(brow, z);
    }
  }
  const sx = temple / 75, sy = top / 150, sz = brow / 98;
  const jitter = () => random() - 0.5;
  const shag = cut === "shag", swept = cut === "swept";
  const quiff = cut === "quiff";
  const portrait = quiff || cut === "cascade" || cut === "pixie" || cut === "tucked" || cut === "lowpony" || cut === "curtains";
  const bob = cut === "bob" || shag || swept, wave = cut === "waves" || swept;
  // Sleek hair hangs under its own weight. Scale the combing rather than
  // skip it, so every cut still draws the same random sequence.
  // A silk press is the same straight hair, parted in the middle with no fringe.
  const silk = cut === "silk", sleek = cut === "sleek" || silk, calm = silk ? .16 : sleek ? .22 : 1;
  // Neighbours share a bend, then separate slightly along the length.
  function ribbon(path: Point[], width: number, layer: number, angle: number, phase: number, pair: number, fringe = false, exposed = false) {
    if (cut === "bob") {
      shapeBob(path, layer, angle, phase, pair, fringe);
      if (fringe) width *= layer > .6 ? .76 : 1.03;
    }
    const bangs = layer === 1.43 || ((cut === "blunt" || sleek) && fringe && layer === 0); // Separate from the short translucent hairline fibres.
    const drift = random()*2*PI, wisp = width < 2;
    const steps = exposed ? 6 : wave && !fringe ? 4 : 3;
    const points = spline(path, steps, .36*sin(drift));
    const sides: Point[] = [], widths: number[] = [];
    const lateral = calm*(portrait ? 1.1 : swept ? 13.2 : wave ? 11.8 : shag ? 7 : bob ? 3.5 : 6.3)*(1+0.32*sin(phase*2));
    // Two neighbouring ribbons share a smaller turn within the lock.
    // Keep their roots still and let the individual tips separate.
    const twist = phase*1.93 + pair*2.4;
    const spread = bangs ? (sleek ? .15 : .35) : calm*(portrait ? 1.4 : fringe ? 1.7 : bob ? 3.5 : 4.8) * layer;
    for (let k = 0; k < points.length; k++) {
      const p = points[k], t = k / (points.length - 1);
      const fall = swept ? ease(.34, .65, t) : ease(0.17, 0.61, t);
      const turn = (swept ? 13.6 : wave ? 19.7 : 9)*t + phase + 1.35*sin(phase)*t;
      const curl = fringe ? 0 : fall*lateral*(sin(turn)+0.11*sin(turn*2+phase));
      const arc = spread*fall*(.42+.58*t);
      const flick = calm*(1.9+.86*layer)*sin(t*13+drift)*ease(.72,1,t);
      const bend = arc*sin(10*t+twist) + sin(8*t + drift) * t * (bangs ? (sleek ? .4 : 1.25) : wisp ? 5*calm : shag ? 3.2 : fringe ? 0.68 : sleek ? .6 : 1.8)
        + (fringe ? 0 : flick);
      const depth = fringe ? 0 : fall*(portrait ? .75 : wave ? 6 : sleek ? .7 : 2.9)*cos(turn+0.5) + .65*arc*cos(10*t+twist);
      p[0] = (p[0] + (curl + bend)*cos(angle) + depth*sin(angle)) * sx;
      p[1] *= sy;
      p[2] = (p[2] - (curl + bend)*sin(angle) + depth*cos(angle)) * sz;
      const taper = ease(bangs && sleek ? .96 : bangs && cut === "blunt" ? .91 : bangs ? .58 : fringe ? .39 : (bob ? .71 : .76)-.07*layer+.04*sin(drift),1,t);
      widths.push(width * .001 * (.61 + .39 * ease(0,.27,t)) * (1 - taper*(fringe || layer > .6 ? .94 : .73)));
    }
    // On the tucked side of the long fringe, part the locks by their
    // depth at the ear. A narrow front section stays against the cheek.
    // The rest travel over the top of the ear and return below the lobe.
    if (cut==="fringe" && angle>0 && angle<2.28 && layer<1.29) {
      const nearEar = points.find(p=>p[1]<sy*18);
      if (nearEar) {
        const depth = nearEar[2]/sz;
        const front = depth>69+3*sin(phase);
        const bank = ease(2,71,depth);
        const behind = !front && !fringe && points[points.length-1][2]>0;
        for (const p of points) {
          const y = p[1]/sy;
          const sweep = (1-ease(15+8*(1-bank),60+35*(1-bank),y))*ease(-148,-21-9*bank,y);
          if (front) {
            p[0] -= Math.max(0,p[0]-sx*(62+4*sin(phase)))*sweep*.88;
          } else {
            const pull = sweep*(1-ease(1.55,2.28,angle));
            const rim = -53+26*bank+5*sin(phase)-6*layer+18*bank*ease(15,37,y);
            p[1] += sy*(16+2*sin(phase))*bank*ease(-22,16,y)*(1-ease(20,68,y));
            p[0] += (sx*(76+2*layer+2*sin(phase)+7*(1-ease(-61,-12,y)))-p[0])*pull;
            p[2] -= Math.max(0,p[2]-sz*rim)*pull;
            // Keep the tucked lengths behind the shoulder. Routing them
            // back over the chest draws a single strap across the neck.
            if (behind) {
              const fall = 1-ease(-137,-16,y);
              const nape = -101+8*sin(phase+.02*y)-10*layer;
              p[2] += (sz*nape-p[2])*fall;
            }
          }
        }
      }
    }
    // Round the bends after combing. Spread curvature across neighbouring
    // segments instead of adding geometry to the entire head.
    for (let pass=0; pass<2; pass++) {
      const prev = points[0].slice();
      for (let k=1; k<points.length-1; k++) {
        const p = points[k], next = points[k+1];
        const strength = .085+.17*ease(.12,.57,k/(points.length-1));
        for (let j=0; j<3; j++) {
          const x = p[j];
          p[j] += strength*(prev[j]+next[j]-2*x);
          prev[j] = x;
        }
      }
    }
    for (let k = 0; k < points.length; k++) {
      const [x,y,z] = points[k], a = points[Math.max(0,k-1)], b = points[Math.min(points.length-1,k+1)];
      const dx = b[0]-a[0], dy = b[1]-a[1], dz = b[2]-a[2];
      // Surface-aligned ribbons at the crown turn into a curtain down the neck.
      const ny = Math.max(0, y - 0.044) * 0.68;
      const axis = [ny*dz-z*dy, z*dx-x*dz, x*dy-ny*dx];
      const prev = sides[k-1];
      const flip = prev && axis[0]*prev[0]+axis[1]*prev[1]+axis[2]*prev[2] < 0;
      const scale = (flip ? -1 : 1) / (Math.hypot(...axis) || 1);
      sides.push(axis.map(v => v * scale));
    }
    // Narrow the wide inner ribbons over the last few centimetres.
    // Retain more weight at the nape than beside the face.
    if (!fringe && layer < .6) {
      const front = 1 - ease(1.34, 2.52, Math.abs(angle));
      const range = (layer ? 28 : 21) + 10*front + 6*sin(drift);
      const narrow = .52 + .34*front + .08*cos(phase+drift);
      let mm = 0;
      for (let k = points.length-1; k > 0 && mm < range; k--) {
        widths[k] *= 1 - narrow*(1-ease(0,range,mm));
        const [x,y,z] = points[k], [a,b,c] = points[k-1];
        mm += 1000*Math.hypot(x-a,y-b,z-c);
      }
    }
    emit(points, sides, widths, random(), layer);
  }

  // The roots meet along a slightly irregular part. Sweep the wisps in
  // small bunches, with uneven gaps and longer sides outside the eyes.
  const parted = cut === "fringe" || cut === "blunt" || sleek;
  const partX = (z: number) => silk ? .5*sin(z*.11) : -6 + .035*z + .82*sin(z*.12);
  if (sleek && !silk) {
    // One heavy, flat fringe cut at the lashes. The last few groups at
    // each temple step down to the cheekbone and square off the corner.
    for (let g = -30; g <= 30; g++) {
      const f = g / 30, corner = ease(.8, .88, Math.abs(f));
      const tip = 26 + .8*sin(g*1.9) + 1.2*jitter() - 24*corner;
      for (let i = 0; i < 7; i++) {
        const x = 60*f + 2.4*jitter(), z = 110 - 23*f*f + 2*jitter();
        const lift = 2*jitter();
        ribbon([
          [x*.16,150+lift,22], [x*.36,144+lift,62],
          [x*.66,123+lift,z-14], [x*.88,98,z-1],
          [x*.97,71,z+3], [x,46-10*corner,z+3.5],
          [x,tip+1.5*jitter(),z+2-3*corner],
        ], i < 4 ? 5.6 : .6, i < 4 ? 0 : 1.43, f*.6, g, i, true);
      }
    }
  } else if (cut === "blunt") {
    // Overlap the roots across the part. Small groups share a cut line
    // just above the brows, with longer pieces beside the temples.
    for (let g = -24; g <= 24; g++) {
      const f = g / 24, edge = ease(.78, 1, Math.abs(f));
      const tip = 37 + 2*sin(g*1.2) + 3*jitter() - 15*edge;
      for (let i = 0; i < 6; i++) {
        const x = 62*f + 3*jitter(), z = 109 - 22*f*f + 3*jitter();
        const lift = 3*jitter(), bend = 1.8*sin(g*.72);
        ribbon([
          [x*.19,150+lift,24], [x*.39,143+lift,64],
          [x*.67,122+lift,z-14], [x*.87+bend,98,z-1],
          [x*.96+bend,71,z+3], [x,45-8*edge,z+3],
          [x+bend,tip+4*jitter(),z+1],
        ], i < 3 ? 5.2 : .65, i < 3 ? 0 : 1.43, f*.6, g, i, true);
      }
    }
  } else if (parted && !silk) {
    for (const side of [-1, 1]) for (let g = 0; g < 14; g++) {
      const f = (g + .5 + .78*jitter()) / 14;
      const sweep = ease(.76, 1, f);
      const phase = 17*f + side;
      const tip = 31 + 8*sin(PI*f) - 28*sweep + 10*jitter();
      const center = side*(49*f + 20*sweep) - 3 + 3*sin(phase);
      const curve = 6*sin(phase*.57) + 4*jitter();
      for (let i = 0; i < 6; i++) {
        const x = center + 6*jitter();
        const z = 103 - 18*f*f + 3*jitter();
        const start = partX(54)+side*(1+3*f)+3*jitter();
        const bend = curve + 1.7*jitter();
        ribbon([
          [start,141+4*jitter(),54],
          [start*.83+x*.17+bend*.35,128+6*jitter(),z-17],
          [start*.54+x*.46+bend*.55,103,z-4],
          [start*.34+x*.66+bend,80,z+2],
          [x*.84+bend,57-13*sweep,z+3],
          [x+side*4*sweep,tip+8*jitter(),z+2-5*sweep],
        ], (i < 2 ? .79 : .36)*(1+.44*jitter()), 1.43, side*f*.58, phase, i, true);
      }
    }

    // A sparse second bank leaves the crown at oblique angles. Its tips
    // bridge the transition between the short bangs and the long sections.
    for (const side of [-1, 1]) for (let g=0; g<9; g++) {
      const f = g/8, z = 58-24*f, x = partX(z);
      const phase = side*8*f, sweep = 3*sin(phase*2);
      for (let i=0; i<5; i++) {
        const a = f + .07*jitter(), lift = 4*jitter();
        const across = (mm: number) => x+side*mm+sweep+2*jitter();
        ribbon([
          [x+side*(1+jitter()),148-.003*z*z,z],
          [across(2+8*a),141+9*a+lift,75-23*a],
          [across(6+23*a),121+12*a,96-14*a+lift],
          [across(12+39*a),92+9*a,106-19*a+lift],
          [across(19+48*a),70+5*a,106-27*a+lift],
          [across(31+48*a),44,101-37*a+lift],
          [across(38+49*a),36-33*a+11*jitter(),94-43*a+lift],
        ], (i===0 ? 2.7 : .74)*(1+.48*jitter()), i===0 ? .88 : 1.15, side*a*.65, phase, i, true);
      }
    }
  }

  if (quiff) {
    // Where this head's own hairline crosses the forehead, as an angle for every 10 mm.
    const sums = Array.from({ length: 13 }, () => [0, 0]);
    for (const [x, y, z] of rim) {
      const bin = sums[Math.round(x/sx/10)+6];
      if (bin && z > .03) { bin[0] += Math.atan2(y/sy-46, z/sz+5); bin[1]++; }
    }
    const start = sums.map(([sum, count]) => count ? sum/count : 0);
    return quiffGuides(random, ribbon, .55 + .9*volume/100, x => {
      const at = Math.max(0, Math.min(11.999, x/10+6)), i = Math.floor(at);
      const a = start[i] || start[6], b = start[i+1] || a;
      // The temples dip much lower than the long hair should.
      return a ? Math.max(start[6]-.16, a+(b-a)*(at-i)) : .5;
    });
  }
  if (portrait) return portraitGuides(cut as PortraitCut, random, ribbon, volume);

  for (const sign of [-1,1]) {
    // Overlapping foundations follow the skull. In the outer layers, a
    // family of narrower strands gathers and turns around each guide.
    for (let layer = 0; layer < 4; layer++) {
      const groups = [26, 23, 24, 32][layer], pieces = [5, 6, 6, 1][layer];
      const base = swept ? 0.83 : bob ? 0.68 : 0.73;
      for (let g = 0; g < groups; g++) {
        const mid = (g+0.5 + 0.24*jitter())/groups;
        const center = base + (PI + 0.067 - base)*mid;
        const phase = (swept ? 3.1 : 4.8)*center*sign + (swept ? .38 : .7)*layer + (layer === 0 ? 0.3 : 1.75)*jitter();
        const crest = sin(phase*2.1);
        const arch = (swept ? [0,4,7,9] : sleek ? [0,3.6,6,7] : [0, 5.8, 10.1, 11.6])[layer] + (sleek ? .6 : 1.9)*crest + jitter()*(sleek ? 1.2 : 2.8);
        const cutOffset = (bob ? 7 : sleek ? 9 : 29)*jitter() + (bob ? 3.8 : sleek ? 4 : 12)*sin(phase*1.7);
        for (let i = 0; i < pieces; i++) {
          const f = ((i+random())/pieces-0.5);
          const a = center + (PI-base)*f/groups;
          const u = sin(a)*sign, v = cos(a);
          const bundle = (layer ? 0.59 : 0.17)*(center-a);
          const angle = a + bundle + (layer ? 0.045 : 0.019)*sin(phase);
          const x = sin(angle)*sign, back = cos(angle);
          const lift = arch - f*f*8 + 1.7*jitter() - (!bob && layer === 3 ? 3 : 0);
          const temple = sign*(1-ease(base,1.49,a))*8;
          const part = !bob ? partX(79*v)+sign*(.7+.48*layer)+1.6*jitter()
            : (swept ? 16 : -6) + 2*sin(2*a) + jitter()*3 - sign*2;
          const z = 79*v, rootY = 151 + lift*0.46 - z*z*0.0047 + jitter()*1.1;
          const path = [
            [part, rootY, z],
            [part*0.87+u*29, rootY+2+lift*0.16+(swept && sign<0 ? 6 : 0), z*1.13],
            [part*0.35+u*(55+lift*0.6), 129-8*v*v+lift*0.70, v*(89+lift*0.72)],
            [u*(74+lift), 92+lift*0.4, v*(102+lift)],
            [u*(84+lift)+temple, 47, v*(105+lift)],
            [x*(87+lift)+temple, 6+4*crest, back*(107+lift)-1],
          ];
          if (!bob) {
            // Rise out of the part on each side before wrapping the skull.
            path[0][1] -= .6 + .13*lift;
            // Let flyaways graze the supporting layer at the silhouette.
            const halo = layer === 3 ? 2.7 : 0;
            path[1][1] += 1.4*crest - 2 - halo;
            path[2][1] -= halo;
            if (parted) path.splice(1, 0, [part+sign*(6+.28*lift), rootY+1+.11*lift-halo, z*1.04]);
          }
          if (parted) {
            // Carry the temple's sweep into the first long sections so
            // the tips do not cut across a vertical wall of hair.
            const curve = 1-ease(base,1.36,center);
            path[3][0] -= sign*curve*10;
            path[4][0] -= sign*curve*13;
            path[4][2] += curve*6;
            path[5][0] -= sign*curve*6;
            path[5][2] += curve*3;
          }
          if (bob) {
            // Graduated at the nape, with longer sections framing the jaw.
            const cutY = swept ? -77-21*ease(.85,2.1,center) : -98 + 31*ease(0.71,2.92,center);
            const end = cutY + cutOffset + 12*jitter() + 2.7*layer + (shag ? 19*jitter()+6*layer : 0);
            const tuck = (swept ? -3 : shag ? 6 : 15) + 3.4*crest + 4*jitter();
            path.push([x*(86+lift)+temple, -28+7*crest, back*(106+lift)-1],
              [x*(82+lift), end+20, back*(99+lift)+2],
              [x*(79+lift-tuck), end, back*(97+lift-tuck)+2]);
          } else {
            // Around the ear, keep the locks together until they reach
            // the shoulder. A single part at the jaw leaves a rigid wedge
            // of exposed neck and snaps the entire edge on a head turn.
            const sideFall = ease(.97,1.38,center)*(1-ease(1.55,2.02,center));
            const fore = center < 1.43 + .084*sin(phase*2.4)+.024*f;
            const h = (wave ? -257 : -278) + cutOffset + 17*jitter() + 4*layer + (fore ? 34*ease(1.21,0.66,center) : 25*sin(center));
            const endZ = fore ? 57 + lift + 14*v : -110 - lift + 18*x*x;
            const out = x*(88+lift), flick = sign*calm*(5+(parted ? 5 : 9)*crest);
            // Keep a finer, more even fan across the chest, with the
            // outer tips drifting back into the body of the haircut.
            const fan = parted ? .32*ease(.68,1.48,angle)+.68*(a-.68)/.8 : ease(.68,1.48,angle);
            const chest = fore ? sign*(44 + 66*fan + lift) : out*1.08;
            const drape = sideFall*(.34+.18*sin(phase*3.1)+.09*f);
            const neckZ = endZ*.61+back*25;
            const curve = sign*calm*(6*sin(phase*1.4)+4*sin(phase+f));
            const turn = calm*(12*crest+8*sin(phase*1.4)+7*f);
            path.push([out+curve*.31,-38+turn,back*(106+lift)+.22*(endZ-back*108)*(1-.52*sideFall)],
              [out*(1.04+.08*drape)+curve, -87+turn, neckZ+(back*110-neckZ)*drape],
              [(out+chest)*.514+flick*.63, -144+turn, endZ+4*crest],
              [chest+flick-curve*.69, (h-143)*.5, endZ+6*sin(phase)],
              [chest*.98+flick*.48+curve, h, endZ-4+6*crest]);
            // Peel a small section off the front bank. It follows the
            // cheek, leaves a window beside the ear and curls back over
            // the collar. Its finest strands finish at different heights.
            if ((g===0 && layer>0) || (g<5 && layer===3)) {
              const tip = Math.min(-103,-166 - 18*sign + 32*f + 12*sin(phase) + 14*layer - 8*g);
              const off = 4*f+1.5*layer;
              const split = layer===3 ? -2.8*g : 0;
              path.splice(path.length-6,6,
                [sign*(61+off),13,85+lift], [sign*(62+off+.22*split),-24,85+lift],
                [sign*(52+off+.44*split),-58,79+lift], [sign*(45+off+.83*split),-86,77+lift],
                [sign*(49+off+split),.5*(tip-86),78+lift], [sign*(59+off+.39*split),tip,82+lift]);
            }
          }
          // Keep the dense core. Split the surface into narrower, irregular
          // locks so overlapping ends don't read as the edge of a sheet.
          const exposed = !bob && g<5 && layer===3;
          const section = exposed ? .49 : !bob && g===0 && layer>0 ? .57 : 1;
          const width = section*(bob ? [15.7,9.1,3.7,.53] : [15.7,8.2,3.15,.48])[layer]*(1+(.28+.11*layer)*jitter());
          ribbon(path,width,[0,.45,.87,1.2][layer],a*sign,phase,Math.floor(i/2),false,exposed);
        }
      }
    }

    // A broken, side-swept fringe on the bob. Longer cuts part above the
    // brow and curve back toward the ear, with shorter wisps at the temples.
    for (let g = 0; g < 15; g++) {
      const mid = (g+0.5)/15, phase = 13*mid+sign;
      const length = bob ? ease(0.58,1,mid) : mid;
      const depth = 3+3*sin(phase*1.7)+4*jitter();
      const endY = (shag ? 66 : bob ? 51 : 8) - (shag ? 88 : bob ? 53 : 69)*length + (shag ? 10 : bob ? 6 : 15)*sin(phase) + 7*jitter();
      for (let i = 0; i < 7; i++) {
        const f = (g+(i+random())/7)/15;
        const wisp = i === 6 || (swept && g === 14 && i > 2), inner = i < 3;
        const h = (inner ? -1 : depth)+1.5*jitter()+(wisp ? 2 : 0);
        const end = endY + (shag ? 22 : bob ? 13 : 21)*jitter() + (wisp ? -5 : inner ? 5 : 0);
        const origin = (swept ? 19 : -6)+sign*f*9, drift = (inner ? 0.8 : shag ? 7 : 3)*sin(phase)+2.2*jitter();
        const x = bob ? -1+sign*(65*(0.43*mid+0.57*f)+drift) : -3+sign*(61+14*f);
        const at = (t: number) => origin+(x-origin)*t+(drift-4)*sin(PI*t);
        const path = [[origin,148,32+random()*23]];
        if (swept) {
          // Lift away from the deep part, then wrap the long side over the temple.
          const sweep = sign < 0, rise = sweep ? 4 : 1;
          path.push([origin+sign*9,135+h*.34+rise,67-f*17],
            [sweep ? 13-f*42 : 28+f*22,102+rise+h*.4+f*17,98+h-28*f],
            [sweep ? -27-f*35 : 52+f*20,65+rise+h*.48+31*f,101+h-33*f],
            [sign*(66+f*15),49+39*f,93+h-29*f],
            [sign*(83+drift),34+10*f,74+h-36*f],
            [sign*(74+drift),-12+20*f,67+h-25*f],
            [sign*(91+drift),-51+24*f,57+h-42*f],
            [sign*(82+drift),-77+34*f+8*jitter(),43+h-33*f]);
        } else if (parted) {
          // Spread the temple locks in depth. Tuck the right side back,
          // keeping shorter sections free to hang in front of the cheek.
          const rootZ = 51-28*f+3*jitter();
          const rootX = partX(rootZ)+sign*(.6+1.7*f)+1.7*jitter();
          const tuck = sign > 0 && !sleek ? 6 : 0;
          const loose = (1-ease(.015,.24,mid))*(wisp ? 1.45 : 1);
          const bow = (2+2*sin(phase*1.53))*(inner ? .45 : 1);
          const veil = ease(.17,.87,f)*(inner ? 5 : wisp ? 17 : 13);
          const tip = end - 32 + 4*sin(phase);
          const arch = (w: number) => rootX + sign*w;
          path[0] = [rootX,150-.004*rootZ*rootZ+h*.25,rootZ];
          path.push([arch(5+13*f-3*loose),139+10*f+h*.5,74-27*f],
            [arch(13+30*f-8*loose)+drift,116+11*f+h*.6,95+h*.65-19*f],
            [arch(25+40*f+tuck*.55-10*loose+bow)+drift,84+14*f,104+h-27*f+veil*.28],
            [arch(44+34*f+tuck-8*loose+bow)+drift,55+8*f,98+h-35*f-tuck+3*loose+veil*.78],
            [sign*(58+25*f+tuck-8*loose)+drift,26,87+h-41*f-tuck+5*loose+veil],
            [sign*(69+19*f+tuck-9*loose-bow)+drift,2,81+h-41*f-tuck+6*loose+veil],
            [sign*(69+22*f+tuck-6*loose-bow)+drift*2,tip*.62,75+h-33*f-tuck+7*loose+veil*.7],
            [sign*(65+29*f+tuck+3*loose)+drift*2,tip,70+h-28*f-tuck+7*loose]);
        } else if (bob) {
          // The underside of the fringe overlaps the temple. Let the
          // outer fibres split away without opening a stripe of bare skin.
          const tuck = sign*(ease(.71,1,mid)*(inner ? 13 : 4) -
            (1-ease(.01,.17,mid))*(inner ? 7 : 4));
          const base = inner ? 5+2*sin(phase) : 0;
          path.push([at(0.15),140+.69*h-base,65], [at(0.38)+.66*tuck,127+h-base,89-7*f-base*.65],
            [at(0.58)+tuck,100,101+h-0.004*x*x],
            [at(0.75)+tuck,78-17*length,105+h-0.005*x*x],
            [at(0.91)+.53*tuck,(end+74-16*length)*0.5,104+h-0.006*x*x],
            [x,end,99+h-0.007*x*x]);
        } else {
          const part = partX(52)+sign*(f*5+2*jitter());
          const face = 1-ease(.03,.36,mid);
          const sweep = (wisp ? 1.4 : inner ? .7 : 1)*face;
          const curve = sign*(3*sin(phase)+2.5*jitter());
          path[0] = [partX(51-20*f)+sign*(1+f),141+7*f,51-20*f];
          // Fan the inner roots across the gap between the swept fringe
          // and the temple. Keep parting lines narrow in three-quarter view.
          const bridge = ease(.09,.96,f)*(wisp ? .64 : 1);
          path.push([part+sign*(4+11*bridge-4*face),140+.54*h,68-f*19+4*face],
            [part+sign*(6+f*12+23*bridge-7*face)+curve*.46,110+.58*h+f*11,94+.64*h-25*f+2*face],
            [part+sign*(20+f*20+14*bridge-9*sweep)+curve,83+f*24,100+h-22*f],
            [at(.87)-sign*17*sweep+curve,61+f*15,93+h-34*f+6*sweep],
            [x+sign*(6-15*sweep),27,84+h-36*f+6*sweep],
            [x+sign*(3+drift-6*sweep),end-46*sweep,79+h-23*f]);
        }
        const width = !bob && g < 3 ? (inner ? (parted ? 2.6 : 4.5) : 1.2)
          : parted ? (inner ? 6.2 : 2.8)
          : shag ? (inner ? 5.6 : 3.1)
          : bob ? (inner ? 7.6 : 3.25) : (inner ? 8.6 : 4.3);
        ribbon(path,wisp ? 0.72 : width,wisp ? 1.15 : (inner ? 0.32 : 0.85),sign*mid*0.6,phase,Math.floor(i/2),true);
      }
    }
  }

  if (parted) {
    // Slender, longer locks travel independently over the waves. Some
    // fall forward at the neck, others settle against the shoulder.
    for (const side of [-1,1]) for (let g=0; g<6; g++) {
      const f = g/5, offset = side === 1 ? 4 : 0;
      for (let i=0; i<3; i++) {
        const x = (mm: number) => side*(mm+offset+2*jitter());
        const z = 4*jitter()-18*f, phase=side*(.41+f*4.6);
        ribbon([
          [partX(36)+side,145,36], [x(12+10*f),140,75-21*f],
          [x(31+9*f),108,99+z], [x(45+19*f),72,102+z],
          [x(56+23*f),36,93+z], [x(66+19*f),-3,87+z],
          [x(71+15*f),-47,86+z], [x(68+21*f),-91,81+z],
          [x(62+33*f),-133,87+z], [x(56+43*f),-180,94+z],
          [x(51+51*f),-228+28*jitter(),93+z],
        ], i===0 ? 2.7 : i===1 ? .97 : .54, i===0 ? .87 : 1.2, side*.67, phase, i);
      }
    }
    // Fine hairs slip free of the tuck and follow the skin in front of
    // the upper ear. Keep these short enough to stay clear of the mouth.
    for (let i=0;i<6 && !sleek;i++) {
      const f = i/5, phase = 2.4*i;
      ribbon([[55,86,69],[65,68,58],[69,52,49],[73+2*f,40,41-6*f],
        [74+2*f,29-6*f,36-10*f],[74,12+9*f+5*sin(phase),31-9*f]],
        .31+.15*f,1.31,1.18,phase,i,true);
    }
  }
}

// The part runs from the hairline to the crown. These sections comb the
// hair on either side of that part, fanning over the temple then the nape.
// Coordinates are distances in mm before fitting to the sculpt.
function portraitGuides(cut: PortraitCut, random: () => number,
  ribbon: (path: Point[], width: number, layer: number, angle: number, phase: number, pair: number, fringe?: boolean) => void,
  volume: number) {
  const curtains = cut === "curtains", pixie = cut === "pixie" || curtains, pony = cut === "lowpony", loose = cut === "cascade";
  const liftPart = ease(0, 100, volume);
  const jitter = () => random() - .5;
  for (const sign of [-1,1]) {
    const part = (curtains ? 12 : pixie ? -30 : loose ? 5 : pony ? 0 : 23) * sign;
    const rise = (pixie ? -8 : loose ? -5 : pony ? 0 : -4) * (part < 0 ? 1 : .32);
    const edge = [[part,99,89],[part*.78+16,99+rise*.4,89],[part*.42+42,91+rise,79],
      [57,74+rise*.69,68],[68,55+rise*.43,49],[74,34,27],[77,34,0],[73,24,-33]];
    const crown = [[0,151,1],[21,149,0],[45,136,-4],[62,114,-13],
      [71,89,-24],[76,68,-38],[72,43,-60],[59,21,-83]];
    const back = [[0,137,-58],[0,128,-75],[0,112,-89],[0,91,-105],
      [0,71,-111],[0,49,-113],[0,26,-111],[0,4,-103]];
    for (let layer=0; layer<4; layer++) {
      const groups = [24,22,21,30][layer], count = [5,6,6,1][layer];
      const height = [0,4,8,11][layer]*(pony ? .43 : pixie ? 1.38 : 1);
      for (let g=0; g<groups; g++) {
        const u = (g+.5+.17*jitter())/groups;
        const phase = sign*1.3+17*u+2*jitter()+.51*layer;
        const wave = sin(phase), arc = height+2*wave+2*jitter();
        const length = 20*jitter()+11*sin(phase*2);
        for (let i=0; i<count; i++) {
          const v = u+((i+random())/count-.5)/groups;
          const s = Math.sin(v*PI), l = Math.max(0,cos(PI*v)), r = Math.max(0,-cos(PI*v));
          const h = arc+2.4*jitter(), norm = s+l+r;
          const hairline = 1-ease(0,.073,v);
          const guide: Point[] = [];
          for (let k=0; k<edge.length; k++) {
            // Round the contour in depth as the comb passes over the scalp.
            const crownLift = (h+(pixie ? 12 : loose ? 8 : 3))*ease(0,2,k);
            const a = k/(edge.length-1);
            const x = edge[k][0]*l+crown[k][0]*s - 2*r + crownLift*sin(1.5*a)*s;
            const y = edge[k][1]*l+crown[k][1]*s+back[k][1]*r
              + hairline*(2+4*jitter());
            const z = edge[k][2]*l+crown[k][2]*s+back[k][2]*r;
            const root = k===0 ? -2+1.8*jitter()+sign*sin(v*26)*1.25 : 0;
            guide.push([sign*(x+jitter()+root), y/norm+crownLift*(1-a), z]);
          }
          // The two outer sections need to follow a rounded skull rather
          // than pass along a chord between the hairline and the part.
          guide.forEach((p,k)=>{
            const X = p[0], Y = p[1]-46, Z = p[2]+5;
            const d = Math.hypot(X/76,Y/107,Z/107);
            const swell = loose ? 10+6*wave : pixie ? 10+3*wave : pony ? 1 : 5;
            const rad = 1+.01*(2+(h+swell*(1-ease(2,6,k)))*ease(0,1.9,k)
              * (1-hairline*.89) + (cut==="tucked" ? 5*s : 0));
            const scale = rad/d;
            p[0]=X*scale; p[1]=46+Y*scale; p[2]=Z*scale-5;
          });
          if (loose) {
            // Most of the hair falls over the shoulders. Separate a few
            // shorter face-framing layers to leave the cheeks visible.
            const front = u<.39;
            const angle = front ? .77+2*v : 1.58+2.61*(v-.39);
            const x=sin(angle), z=cos(angle);
            const end = -288 + 106*(1-ease(0,.19,u)) + length+11*jitter()+6*layer;
            const width = 101+h;
            guide.length=4;
            guide.push([sign*(x*(89+h)+6*l),57+7*wave,z*(114+h)],
              [sign*(x*width+6*l),10+5*wave,z*(110+h)]);
            for (let j=1; j<=7; j++) {
              const t=j/7, f=ease(.04,.6,t);
              const turn=12.4*t+4*u+.83*wave+.95*sign;
              const side=(x*width+6*l)*(1-f)+f*(front ? 52+158*u+h : x*(104+h));
              const depth=z*(110+h)*(1-f)+f*(front ? 82+h-30*u : -111+17*x*x-h);
              guide.push([sign*(side+(14+5*wave)*sin(turn)*ease(0,.41,t)),10+(end-10)*t,
                depth+14*cos(turn)*t]);
            }
          } else if (pixie) {
            const y=-23-18*s+8*wave+9*jitter();
            // Comb back from the ear in layers with a feathered neckline.
            guide[4][1]+=9*l+4*wave;
            guide[5][1]+=9*l+4*wave;
            guide[6][1]+=6*l+5*wave;
            guide[6][0]+=sign*(3+4*wave);
            guide[7][0]+=sign*(6+4*wave);
            guide.push([sign*(66*l+47*s-2*r)/norm,y*.32,(-53*l-89*s-103*r)/norm],
              [sign*(58*l+36*s-2*r)/norm,y,(-62*l-79*s-83*r)/norm],
              [sign*(53*l+25*s-2*r)/norm,y-19,(-50*l-66*s-68*r)/norm]);
            if (curtains) {
              // Longer ends curl out behind the ears without touching the collar.
              for (const [i,p] of guide.entries()) {
                const fall = ease(6,10,i);
                p[0] += sign*fall*(11+9*wave+7*liftPart)*(l+s);
                p[1] += (liftPart*9-4)*sin(i*.45)-fall*(16+13*liftPart);
                p[2] -= fall*(7+5*wave);
              }
            }
          } else if (pony) {
            guide.push([sign*(59*l+42*s-2*r)/norm,-6-12*l,(-69*l-92*s-99*r)/norm],
              [sign*(35*l+23*s),-32-3*l,-93+h*.8],[sign*(7+6*wave),-44,-99],
              [sign*(4+2*wave),-51,-107],[sign*5,-66,-113]);
          } else {
            // Follow the ear, then hang behind it in a loose S curve.
            guide[5][0]+=sign*(7+3*wave)*l;
            guide[6][0]+=sign*(6+2*wave)*l;
            guide[7][0]+=sign*(7+3*wave)*l;
            const x=(84+h)*cos(v*1.61), z=-34-70*sin(v*1.56)-h;
            const y=-209+length+18*jitter()+5*layer;
            for(let j=0;j<=5;j++) {
              const t=j/5, turn=9.7*t+.63*wave+v*3;
              guide.push([sign*(x*(1+.21*sin(t*PI))+(13+5*wave)*sin(turn)*ease(0,.32,t)),
                -12+(y+12)*t,z-39*l*ease(.08,.75,t)+9*t*cos(turn)]);
            }
          }
          const w = [15.6,9.2,4,.75][layer]*(1+.3*jitter())*(1-.88*hairline);
          ribbon(guide,w,[0,.41,.85,1.15][layer],sign*(.72+2.46*v),phase,i>>1);
        }
      }
    }
    // Lift the leading fibres off the temple in small, curved sections.
    // Take them from the hairline budget, keeping the rest of the cut intact.
    const templeCount = 16;
    for (let i=0; i<templeCount; i++) {
      const phase = sign*i*2.4, f = i/templeCount;
      const z = 22+12*f+5*sin(phase), x = sign*(73+2*sin(phase*3));
      ribbon([[sign*55,80,69],[sign*64,65,57],[sign*69,53,46],
        [x,43,z+8],[x+sign,33,z],[x+sign*2,22-10*f,z-4+4*cos(phase)]],
        .34+.19*sin(phase+2),1.15,sign*1.15,phase,i,true);
    }
    // Root short hairs separately along the forehead and temples. They
    // leave the skin in small groups and curve into the longer guides.
    const line=spline(edge,24);
    for (let i=0;i<177-templeCount;i++) {
      const phase=i*1.38, guide: Point[]=[];
      const start=Math.floor(107*random());
      const spread=6*jitter(), lift=1.5+4.5*random();
      for (let j=0;j<=4;j++) {
        const [x,y,z]=line[start+j*7];
        const t=j/4, Y=y-46+spread-3+15*t;
        const Z=z+5-18*t*t;
        const d=Math.hypot(x/76,Y/107,Z/107);
        const scale=(.978+.05*t+.01*lift*sin(t*PI))/d;
        guide.push([sign*x*scale,46+Y*scale,Z*scale-5]);
      }
      // Layer 1.3 marks fine translucent hairs, separate from silhouette wisps.
      ribbon(guide,i%3 ? .99+.46*jitter() : .49,1.3,sign,phase,i);
    }
    if (curtains) {
      // Start on either side of the part. At low volume a few locks drop
      // toward the brow. Lifting the roots combs those same tips back.
      for (let g=0; g<18; g++) {
        const phase = g*2.38+sign, wave = sin(phase);
        for (let i=0; i<6; i++) {
          const t = (g+(i+random())/6)/18, loose = 1-ease(.09,sign<0 ? .82 : .63,t);
          const back = 1-loose*(1-liftPart), spread = 6*jitter();
          const h = 4*wave+spread+liftPart*12, d = 3*jitter()+4*cos(phase);
          const x = (n: number) => sign*(n+spread);
          const guide = [[x(part+1),115+32*t,69-55*t],
            [x(part+8),132+14*t+h,82-46*t+d],
            [x(32+.7*part),120+21*t+h,99-39*t+d],
            [x(42+.55*part+17*back),93+25*t+h,106-35*t-12*back+d],
            [x(41+36*back),66+26*t+h,106-38*t-31*back+d],
            [x(36+47*back+5*wave),47+20*t+.6*h,108-22*t-58*back+d],
            [x(23+59*back+12*wave),37-17*back+17*t+11*wave+4*sign,108-14*t-101*back+d]];
          ribbon(guide,i===5 ? .65 : 4.3+2*jitter(),i===5 ? 1.15 : .84,sign*(.37+.86*back),phase,i>>1,true);
        }
      }
    } else if (pixie || loose) {
      // A lifted, asymmetrical forelock folds back above the ear. The
      // longest sweep tips across the forehead on the wide side of a part.
      const high = part < 0;
      for (let g=0; g<15; g++) {
        const phase = g*1.75+sign, lift = 3*sin(phase);
        for (let i=0;i<6;i++) {
          const v = (g+(i+random())/6)/15;
          const y = (pixie && high ? 8 : 2)+lift+jitter()*3;
          const offset = high ? 1 : .48;
          const sweep = (pixie ? 17 : 7)*offset*(1-v);
          const x = (n:number) => sign*n;
          const guide = [
            [x(part+2),100+43*v,80-52*v],
            [x(part+15),108+39*v+y*.58,89-43*v],
            [x(41+part*.48),105+34*v+y,92-56*v+sweep*.25],
            [x(61+part*.32),94+36*v+y*.46,90-50*v+sweep*.36],
            [x(77+part*.2),67+38*v+y*.37,70-44*v+sweep],
            [x(83+lift),43+37*v,47-37*v+sweep*.8],
            [x(86+lift),35+25*v,18-42*v],
            [x(81),23+12*v,-27-35*v],
          ];
          if(loose) guide.splice(5,3,[x(83+lift),39+17*v,70-18*v],
            [x(77+lift),-3,67-18*v],[x(91+lift),-42-26*v,59-15*v],
            [x(72+lift),-91-34*v,77-21*v],[x(82+lift),-123-29*v,82-23*v]);
          ribbon(guide,i===5 ? .8 : 5.4+3*jitter(),i===5 ? 1.15 : .86,sign*.85,phase,i>>1);
        }
      }
    }
  }
  if (!pony) return;
  // Bound at the nape, with a fuller tail that separates toward the ends.
  for (let i=0;i<188;i++) {
    const phase=i*2.39996, x=cos(phase), z=sin(phase), radius=Math.sqrt(random());
    const h=-226+31*jitter()+12*sin(phase*5);
    const path: Point[]=[];
    for (let k=0;k<8;k++) {
      const t=k/7, width=radius*(9+23*ease(0,.46,t));
      path.push([width*x+54*ease(.03,.82,t)+9*sin(t*6)*t,-34+t*(h+34),-97-35*ease(0,.43,t)+z*width*.72+t*8*cos(phase*3)]);
    }
    ribbon(path, i%6 ? 10 : .8, i%6 ? .33 : 1.18, PI,phase,i);
  }
}

// Long on top, clipped at the sides. Thick locks stand up off the forehead,
// roll back over the crown and fall to one side. Coordinates are in mm.
function quiffGuides(random: () => number,
  ribbon: (path: Point[], width: number, layer: number, angle: number, phase: number, pair: number, fringe?: boolean) => void, height: number, hairline: (x: number) => number) {
  const jitter = () => random() - .5;
  // `turn` runs over the head from the forehead (0) to the back of the
  // crown (1), on the ellipsoid the other cuts share. Lift leans upwards at the
  // front, where hair growing straight out would cover the brow.
  const at = (x: number, turn: number, lift: number): Point => {
    const from = hairline(x), a = from+(2.18-from)*turn, k = Math.sqrt(Math.max(.05, 1-(x/78)**2)), front = 1-ease(0, .55, turn);
    return [x*(1+.0075*lift), 46+107*k*sin(a)+lift*(sin(a)+(1-sin(a))*.75*front), -5+107*k*cos(a)+lift*cos(a)*(1-.72*front)];
  };
  const part = .34, rows = 8;
  for (let row = 0; row < rows; row++) {
    const v = row/(rows-1), locks = [20, 13, 12, 11, 11, 10, 9, 8][row], wide = 61-15*v*v;
    for (let g = 0; g < locks; g++) {
      const u = 2*(g+.5+.26*jitter())/locks-1, phase = 2.4*g+1.7*row;
      const left = 1-ease(part-.12, part+.20, u);
      const pile = 1+.20*sin(phase)+.14*jitter(), rise = height*pile*(9+31*(1-ease(.10, .95, v)))*(1-.30*u*u);
      const sweep = (.40-.10*v)*(1+.2*jitter()), over = (left ? -left*(30-9*u) : 14+6*u)*(1-.55*v)+7*sin(phase*1.7);
      const wave = 5.5*(1-.5*v), count = row ? 11 : 18;
      for (let i = 0; i < count; i++) {
        const wisp = row ? i >= count-2 : i%6 === 5, dx = (row ? 2.4 : 3)*jitter(), dv = .13*jitter(), lift = 5*jitter();
        // Stagger the front roots, or they line up like the teeth of a comb.
        const root = Math.max(-.01, v*.86+(row ? dv : .012+.07*random()**2)+(row ? .022*u*u : 0));
        const guide: Point[] = [];
        for (let k = 0; k <= 7; k++) {
          const t = k/7, close = 1-.62*ease(.2, 1, t), bend = row ? 0 : 5*sin(phase*2.3+i)*ease(0, .3, t);
          // Up first, then over. The tip drops back towards the head.
          const up = ease(-.12, .52, t)*(1-.72*ease(.50, 1.06, t)*(1-.35*left));
          const x = wide*(u+dx/locks*close)+bend+over*ease(.18*v, 1, t)+wave*sin(5.4*t+phase)*ease(.12, .6, t);
          guide.push(at(Math.max(-74, Math.min(74, x)), root+sweep*ease(.16, 1.02, t)+.02*sin(4.6*t+phase*1.3)*t,
            k ? 1.5+(rise+lift*t+(wisp ? 5*t : 0))*up : -1.5));
        }
        const width = wisp ? .9 : (row ? 7.4 : 3.3)-(row ? 1.7 : .8)*(i%3);
        ribbon(guide, width, wisp ? 1.15 : [0, .41, .85][i%3], .3*u, phase+.5*jitter(), i>>1);
      }
    }
  }
  // Fine hairs of uneven length soften the edge of the forehead.
  for (let i = 0; i < 420; i++) {
    const u = 2*random()-1, long = 14+16*random(), side = (u < part ? -1 : 1)*(3+6*random()), root = -.004+.022*random()**2;
    ribbon([0, .25, .5, .75, 1].map(t => at(60*u+side*t*t, root+.05*t*t, long*Math.min(1, height)*ease(-.2, 1.3, t)-.6)),
      i%3 ? .5 : 1, 1.3, .3*u, i*1.38, i);
  }
}

// Coarse local density of the actual ribbons, built only when the hairstyle
// changes. Sampling above the skin softens shadows as locks leave the face.
export function hairShade() {
  const size = 32, plane = size*size, scale = 80;
  const grid = new Float32Array(plane*size);
  const mark = (path: Point[], widths: number[]) => {
    for (let i = 1; i < path.length; i++) {
      const a = path[i-1], b = path[i];
      const x = Math.round((a[0]+b[0])*scale/2)+16;
      const y = Math.round((a[1]+b[1])*scale/2)+16;
      const z = Math.round((a[2]+b[2])*scale/2)+16;
      if (x<1 || x>=31 || y<1 || y>=31 || z<1 || z>=31) continue;
      const area = widths[i] * Math.hypot(b[0]-a[0], b[1]-a[1], b[2]-a[2]) * scale*scale;
      grid[x+y*size+z*plane] += area;
    }
  };
  function bake(points: Float32Array, normals: Float32Array, zones: Float32Array) {
    const temp = new Float32Array(grid.length);
    for (const step of [1,size,plane]) {
      temp.fill(0);
      for (let i=2*step; i<grid.length-2*step; i++) {
        const coord = Math.floor(i/step)%size;
        if (coord<2 || coord>=size-2) continue;
        temp[i] = (grid[i-2*step]+grid[i+2*step]+4*(grid[i-step]+grid[i+step])+6*grid[i])/16;
      }
      grid.set(temp);
    }
    for (let i=0; i<points.length; i+=3) {
      const x = 16+scale*(points[i]+0.009*normals[i]);
      const y = 16+scale*(points[i+1]+0.009*normals[i+1]+0.006);
      const z = 16+scale*(points[i+2]+0.009*normals[i+2]);
      let density = 0;
      if (x>1 && x<30 && y>1 && y<30 && z>1 && z<30) {
        const base = Math.floor(x) + Math.floor(y)*size + Math.floor(z)*plane;
        for (let j=0; j<8; j++) {
          const dx=j&1, dy=(j>>1)&1, dz=j>>2;
          density += grid[base+dx+dy*size+dz*plane] *
            (1-Math.abs(x%1-dx)) * (1-Math.abs(y%1-dy)) * (1-Math.abs(z%1-dz));
        }
      }
      zones[i*4+10] = density/(density+0.45);
    }
  }
  return { mark, bake };
}
