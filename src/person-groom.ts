// All distances here are in the neutral head's local metres.
import type { PersonParams } from "./person-params";

function smooth(a: number, b: number, v: number) {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

// Shape the neutral mouth before subdivision. Both sides of the seal
// travel together at the corners, while each lip grows away from the seam.
export function sculptLips(points: Float32Array, p: PersonParams) {
  const upper = (p.upperLip-50)/50, lower = (p.lowerLip-50)/50;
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
export function fadeDensity(y: number, z: number, eyeY: number, coils: boolean) {
  const drop = .029 * smooth(.016,.104,-z);
  const start = eyeY + (coils ? .018 : .005) - drop;
  return smooth(start, start + (coils ? .034 : .042), y);
}

// Follow the arch of the top lip out towards both corners.
function lipHeight(side: number, h: number) {
  return h + .008 * smooth(.009, .028, side);
}

// Negative values mark the moustache so its hairs can fan out above the lip.
export function beardCoverage(x: number, y: number, z: number, lip: number, width: number, mouthY: number) {
  if (y > .031 || y < -.11 || z < .005 || lip > .36) return 0;
  const side = Math.abs(x) / width, h = y - mouthY;
  const row = lipHeight(side,h);
  const upper = smooth(.0070, .0105, row) * (1-smooth(.0165, .0225, row));
  const moustache = upper * (1-smooth(.019,.026,side)) * smooth(.081,.091,z) * (1-smooth(.17,.36,lip));
  if (moustache > .01) return -moustache * (.74+.26*smooth(0,.003,side));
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

// Pack the upper-lip row (1 to 2) or negative beard length fraction
// into the existing root tag. Measure once, before speech moves the skin.
function growthTag(side: number, h: number, moustache: boolean) {
  if (moustache) return 1 + smooth(.009,.021,lipHeight(side,h));
  const chin = 1-smooth(.013,.067,side);
  const jaw = smooth(.005,.043,-h+.017*(1-chin));
  return -(.23 + jaw*(.24+.48*chin));
}

export function fadeEdge(x: number, eyeY: number, width: number) {
  return eyeY + .063 - .047*smooth(.047,.083,Math.abs(x)/width);
}

// A narrow band of fine hairs bridges the skin and the larger hair cards.
// Fade cuts have a straighter front edge and much less growth at the sides.
export function hairlineDensity(cut: string, x: number, y: number, z: number, eyeY: number, width: number, distance: number) {
  if (cut === "bald" || z <= .012 || y < eyeY - .006) return 0;
  const fade = cut === "fade" || cut === "coils";
  const front = smooth(.033,.059,z);
  if (fade) distance = y - fadeEdge(x,eyeY,width);
  const lowBun = cut === "lowbun";
  const band = smooth(fade ? -.0018 : lowBun ? -.005 : -.0035,.002,distance) * (1-smooth(.001,lowBun ? .010 : .008,distance));
  return fade ? band * front * fadeDensity(y,z,eyeY,cut === "coils") : band * smooth(.012,.027,z);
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
  const faceLimit = [0,6400,19000,24000][style] ?? 0;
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
      const field = hair ? w*scalp[a]+u*scalp[b]+v*scalp[c] : beardCoverage(x,y,z,lip,width,mouthY);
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
