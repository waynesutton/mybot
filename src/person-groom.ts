// All distances here are in the neutral head's local metres.
import { FADED } from "./person-params.ts";
import type { PersonParams } from "./person-params";

function smooth(a: number, b: number, v: number) {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

// Shape the neutral mouth before subdivision. Both sides of the seal
// travel together at the corners, while each lip grows away from the seam.
export function sculptLips(points: Float32Array, p: PersonParams, maturity = 0) {
  // Keep the seam and the user's choices. Narrow the pads gradually in later years.
  const upper = (p.upperLip-50)/50 - .52*maturity, lower = (p.lowerLip-50)/50 - .36*maturity;
  const bow = (p.cupidBow-50)/50, depth = (p.lipDepth-50)/50, corners = (p.mouthCorners-50)/50;
  if (!upper && !lower && !bow && !depth && !corners) return;
  // Same inner rim vertices as the dental surface in the portrait renderer.
  const seam = (points[474*3+1] + points[493*3+1]) / 2;
  const width = 1 + .18 * (p.mouthWidth-50)/50;
  for (let i=0; i<points.length; i+=3) {
    const x = Math.abs(points[i])/width, y = points[i+1]-seam, z = points[i+2];
    const h = Math.abs(y);
    if (x >= .038 || h >= .024 || z <= .058) continue;
    const face = smooth(.058,.083,z) * (1-smooth(.022,.038,x));
    const pad = face * (1-smooth(.012,.027,x)) * (1-smooth(.009,.021,h));
    const size = y > 0 ? upper : lower;
    const peaks = smooth(0,.006,x) * (1-smooth(.006,.014,x));
    const contour = bow * (.0017*peaks - .0013*(1-smooth(0,.006,x)));
    const corner = face * smooth(.008,.023,x) * (1-smooth(.004,.020,h));
    points[i+1] += .0035*corners*corner + pad * (
      .44*size*Math.sign(y)*Math.min(.009,Math.max(0,h-.0015)) + contour*smooth(.002,.008,y));
    points[i+2] += pad * (.0045*depth + .0014*size*smooth(.0015,.006,h));
  }
}

export function sculptProfile(points: Float32Array, p: PersonParams) {
  const ridge = (p.ridge - 50) / 50, bridge = (p.bridge - 50) / 50, angle = (p.jawAngle - 50) / 50;
  if (!ridge && !bridge && !angle) return;
  for (let i = 0; i < points.length; i += 3) {
    const x = Math.abs(points[i]), y = points[i+1], z = points[i+2];
    if (z < 0) continue;
    // Leave the globe, lip loop, ears and accessory anchors alone.
    const brow = smooth(.033,.046,y) * (1-smooth(.05,.073,y)) * (1-smooth(.034,.061,x)) * smooth(.056,.081,z);
    const nose = smooth(-.009,.014,y) * (1-smooth(.021,.043,y)) * (1-smooth(.002,.016,x)) * smooth(.074,.09,z);
    const jaw = smooth(-.083,-.052,y) * (1-smooth(-.046,-.017,y)) * smooth(.028,.049,x) * smooth(.005,.033,z);
    points[i] += Math.sign(points[i]) * angle * .008 * jaw;
    points[i+1] -= angle * .006 * jaw;
    points[i+2] += .005 * ridge * brow + .007 * bridge * nose;
  }
}

// Use a shorter gradient on the temples than at the nape. Keep the
// front edge lined up with the forehead even on a wide sculpt.
export function fadeDensity(y: number, z: number, eyeY: number, coils: boolean, raise = 50) {
  const drop = .029 * smooth(.016,.104,-z);
  const start = eyeY + (coils ? .018 : .005) + .0006*(raise-50) - drop;
  return smooth(start, start + (coils ? .034 : .042), y);
}

/** Metres inside the hairline. A line-up (0 to 1) squares the forehead and temples. Twin of hairEdge() in the shaders. */
export function hairEdge(x: number, y: number, z: number, eyeY: number, width: number, line: number) {
  const ax = Math.abs(x)/width, h = y-eyeY;
  // Signed distance around the ear. Round the junction with the neckline
  // so the same taper works along vertical and horizontal sections.
  const behind = smooth(-.002,.018,-z);
  const arch = Math.hypot(z+.012, Math.max(0,h+.011)*1.25) - .032 - .007*smooth(0,.054,-h-.011);
  const low = (1-behind)*(h+.013) + behind*(y+.052);
  const w = .008+.019*behind;
  const side = Math.min(arch,low) - Math.max(0,w-Math.abs(arch-low))**2/(4*w);
  const brow = h-.062-.005*smooth(0,.022,ax)+.020*smooth(.025,.066,ax);
  const top = h-.060+.004*smooth(.020,.050,ax);
  const temple = Math.min(.036+.021*smooth(.004,.036,h)-z,h+.010);
  const natural = Math.max(brow,Math.min(.033+.021*smooth(-.008,.047,h)-z,h+.012));
  const front = natural+(Math.max(top,temple)-natural)*line;
  return side+(front-side)*smooth(.024,.041,z)+.0015*(1-smooth(.024,.061,z));
}

/** Height where a fade gives way to the full length on top. */
export function fadeLine(z: number, eyeY: number, coils: boolean, raise: number) {
  return eyeY + (coils ? .040 : .034) + .0006*(raise-50) - .024*smooth(.016,.104,-z);
}

// Follow the arch of the top lip out towards both corners.
function lipHeight(side: number, h: number) {
  return h + .008 * smooth(.009, .028, side);
}

// Negative values mark the moustache so its hairs can fan out above the lip.
// Styles 4 to 8 are goatee, chin patch, boxed beard, chin strap and light scruff.
export function beardCoverage(x: number, y: number, z: number, lip: number, width: number, mouthY: number, style = 0) {
  if (y > .031 || y < -.11 || z < .005 || lip > .36) return 0;
  const side = Math.abs(x) / width, h = y - mouthY;
  const row = lipHeight(side,h);
  const upper = smooth(.0070, .0105, row) * (1-smooth(.0165, .0225, row));
  const moustache = upper * (1-smooth(.019,.026,side)) * smooth(.081,.091,z) * (1-smooth(.17,.36,lip));
  if (moustache > .01 && style !== 5 && style !== 7) return -moustache * (.74+.26*smooth(0,.003,side)) * (style === 8 ? .55 : 1);
  if (style >= 4) return shapedBeard(style, side, y, z, h) * (1-smooth(.02,.12,lip));
  // The cheek line slopes up toward the ear. Taper the sideburn into
  // the temple instead of drawing a vertical block in front of the ear.
  const border = .012 + .023*smooth(.026,.073,side) + .025*smooth(.057,.019,z);
  const cheek = 1-smooth(border-.009,border+.007,h);
  const nape = smooth(.014,.026,z+.008*smooth(-.013,-.06,y)-.015*smooth(-.055,-.082,y));
  // Leave room for the mouth corner to pull sideways in a smile.
  const corner = .005 * smooth(-.018,-.004,h) * (1-smooth(.003,.013,h));
  const jaw = smooth(.020+corner,.030+corner,side) * cheek;
  const taper = 1-.75*smooth(-.008,.023,y);
  const chin = smooth(-.014,-.024,h-.004*smooth(.014,.023,side));
  const lower = smooth(.026,.049,z) * chin;
  const outline = Math.max(jaw,lower)*nape*taper*smooth(-.108,-.094,y);
  // A small patch grows under the middle of the lower lip, with bare skin beside it.
  const patch = .85 * (1-smooth(.004,.0105,side)) * smooth(-.0115,-.0145,h) * smooth(.06,.08,z);
  return Math.max(outline * (1-smooth(.02,.10,lip)), patch * (1-smooth(.14,.28,lip)));
}

// Shaped beards have clean borders. Heights are metres above the mouth.
function shapedBeard(style: number, side: number, y: number, z: number, h: number) {
  const patch = (1-smooth(.0045,.0085,side)) * smooth(-.0105,-.0130,h) * smooth(.06,.08,z);
  const under = smooth(-.106,-.094,y), front = smooth(.030,.050,z);
  if (style === 5) {
    // A soul patch, widening a little over the point of the chin.
    const wide = .0065+.0055*smooth(-.020,-.034,h);
    return (1-smooth(wide,wide+.0025,side)) * smooth(-.0105,-.0130,h) * smooth(-.060,-.052,h) * smooth(.055,.075,z);
  }
  if (style === 4) {
    // The moustache runs down past the corners and closes around the chin.
    const wide = .0285-.004*smooth(-.030,-.055,h);
    const ring = smooth(.0205,.0225,side) * smooth(.013,.009,h);
    const chin = smooth(-.0165,-.0205,h);
    return Math.max(Math.max(ring,chin) * (1-smooth(wide,wide+.002,side)) * under * front, patch);
  }
  const nape = smooth(.008,.014,z+.008*smooth(-.013,-.06,y)-.015*smooth(-.055,-.082,y));
  const sideburn = 1-.55*smooth(.004,.030,y);
  if (style === 7) {
    // One narrow line from the sideburn, along the jaw and under the chin.
    const line = -.036+.012*smooth(.022,.050,side)+.030*smooth(.052,.070,side);
    const strap = Math.max(1-smooth(line,line+.0022,h), 1-smooth(.0235,.0265,z));
    return strap * nape * sideburn * under;
  }
  if (style === 6) {
    // Lined up along the cheek, joined to the moustache and square at the neck.
    const cheekLine = .010 + .026*smooth(.026,.073,side) + .024*smooth(.050,.022,z);
    const cheek = 1-smooth(cheekLine-.0035,cheekLine+.0030,h);
    const inner = smooth(.0205,.0228,side+.004*smooth(-.012,-.020,h)), chin = smooth(-.0160,-.0205,h);
    return Math.max(Math.max(inner,chin) * cheek * nape * sideburn * smooth(-.098,-.092,y), patch);
  }
  // A few days of growth, thin on the cheeks and uneven all over.
  const patchy = .5+.5*Math.sin(side*510+2.4*Math.sin(y*430))*Math.sin(y*470+1.7*Math.sin(z*350));
  const cheek = 1-smooth(-.014,.012,h-.020*smooth(.035,.070,side)), chin = smooth(-.014,-.022,h);
  return Math.max(Math.max(smooth(.021,.030,side)*cheek*.62, chin) * nape * sideburn * under * (.36+.62*patchy), .8*patch);
}

// Pack the upper-lip row (1 to 2) or negative beard length fraction
// into the existing root tag. Measure once, before speech moves the skin.
function growthTag(side: number, h: number, moustache: boolean) {
  if (moustache) return 1 + smooth(.009,.021,lipHeight(side,h));
  const chin = 1-smooth(.013,.067,side);
  const jaw = smooth(.005,.043,-h+.017*(1-chin));
  return -(.23 + jaw*(.24+.48*chin));
}

// A narrow band of fine hairs bridges the skin and the larger hair cards.
// Fade cuts have a straighter front edge and much less growth at the sides.
export function hairlineDensity(cut: string, y: number, z: number, eyeY: number, distance: number, line: number, raise: number) {
  if (cut === "bald" || z <= .012 || y < eyeY - .006) return 0;
  const faded = FADED.includes(cut), lowBun = cut === "lowbun";
  const band = smooth(line ? -.0035*(1-line) : lowBun ? -.005 : -.0035,.002,distance) * (1-smooth(.001,lowBun ? .010 : .008,distance)) * (1-.8*line);
  return faded ? band * smooth(.033,.059,z) * fadeDensity(y,z,eyeY,cut === "coils",raise) : band * smooth(.012,.027,z);
}

// Each instance uses the skin shader's position, normal, two vec4s and
// expression offsets. The third vec4 holds the strip coordinates in the VAO.
export const ROOT_DATA = 14;
type RootMesh = {
  indices: Uint16Array;
  pos: Float32Array;
  normal: Float32Array;
  zones: Float32Array;
  shapes: Float32Array[];
  scalp: Float32Array;
};

export function strandRoots(
  { indices, pos, normal, zones, shapes, scalp }: RootMesh,
  style: number, width: number, mouthY: number, crop: boolean, randomFor: (seed: number) => () => number,
) {
  const stride = ROOT_DATA + 3*shapes.length;
  // Separate reservoir samples let a haircut change without reseeding the beard.
  // Both are bounded, even on the widest head and the longest beard.
  const faceLimit = [0,6400,19000,24000,14000,4200,21000,13000,9000][style] ?? 0;
  const hairLimit = scalp.some(value => value>0) ? 2400 : 0;
  const data = new Float32Array((faceLimit+hairLimit)*stride);
  if (!data.length) return data;
  const faceRandom = randomFor(839), hairRandom = randomFor(1079);
  let faceCount=0, hairCount=0;
  for (let i=0; i<indices.length; i+=3) {
    const a=indices[i], b=indices[i+1], c=indices[i+2];
    const za=zones[a*12+11], zb=zones[b*12+11], zc=zones[c*12+11];
    // The positive tag belongs exclusively to the sealed mouth.
    if (za>0 || zb>0 || zc>0) continue;
    const hair = scalp[a]+scalp[b]+scalp[c]>0;
    if (!hair && (!style || za+zb+zc===0)) continue;
    const ax=pos[a*3], ay=pos[a*3+1], az=pos[a*3+2];
    const bx=pos[b*3]-ax, by=pos[b*3+1]-ay, bz=pos[b*3+2]-az;
    const cx=pos[c*3]-ax, cy=pos[c*3+1]-ay, cz=pos[c*3+2]-az;
    const area = .5*Math.hypot(by*cz-bz*cy,bz*cx-bx*cz,bx*cy-by*cx);
    // A separate seed per triangle keeps the beard stable across haircuts.
    const random = randomFor(7719+i);
    const upperLip = Math.abs(ax)<.029*width && ay>mouthY && az>.078;
    const samples = Math.floor(area*(hair ? 1650000 : upperLip ? 9200000 : 2500000)+random());
    for (let j=0; j<samples; j++) {
      let u=random(), v=random();
      if (u+v>1) { u=1-u; v=1-v; }
      const w=1-u-v;
      const lip=w*zones[a*12]+u*zones[b*12]+v*zones[c*12];
      const x=ax+bx*u+cx*v, y=ay+by*u+cy*v, z=az+bz*u+cz*v;
      const field = hair ? w*scalp[a]+u*scalp[b]+v*scalp[c] : beardCoverage(x,y,z,lip,width,mouthY,style);
      if (!hair && (lip>(y<mouthY ? .28 : .15) || (style===1 && field>=0))) continue;
      if (upperLip && field>0 && random()>.25) continue;
      const density = Math.abs(field);
      if (random() >= density) continue;
      const limit = hair ? hairLimit : faceLimit;
      const count = hair ? hairCount++ : faceCount++;
      const slot = count<limit ? count : Math.floor((hair ? hairRandom() : faceRandom())*(count+1));
      if (slot>=limit) continue;
      let k=(hair ? faceLimit+slot : slot)*stride;
      const sample = (attr: Float32Array) => {
        for (let t=0;t<3;t++) data[k++]=attr[a*3+t]*w+attr[b*3+t]*u+attr[c*3+t]*v;
      };
      sample(pos); sample(normal);
      data[k++]=lip; data[k++]=0; data[k++]=hair ? (crop ? 1 : 2) : 0;
      data[k++]=hair ? 0 : growthTag(Math.abs(x)/width, y-mouthY, field<0);
      data[k++]=random(); data[k++]=random(); data[k++]=random(); data[k++]=-density;
      for (const shape of shapes) sample(shape);
    }
  }
  const face = Math.min(faceCount,faceLimit), hair = Math.min(hairCount,hairLimit);
  if (hair && face<faceLimit) data.copyWithin(face*stride,faceLimit*stride,(faceLimit+hair)*stride);
  return data.subarray(0,(face+hair)*stride);
}
