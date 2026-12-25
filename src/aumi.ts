import type { FaceWeights } from "./person-gl";
import { PARTS_GLSL } from "./parts";
import { orrivuMesh } from "./orrivu";
import orrivuFragment from "./orrivu.frag.glsl?raw";
import vertex from "./aumi.vert.glsl?raw";
import fragment from "./aumi.frag.glsl?raw";

type V = [number, number, number];
type Profile = [height: number, radius: number, depth?: number][];
const add = (a: V, b: V, k = 1): V => [a[0]+k*b[0], a[1]+k*b[1], a[2]+k*b[2]];
const cross = (a: V, b: V): V => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
const unit = (v: V): V => { const l = Math.hypot(...v) || 1; return [v[0]/l, v[1]/l, v[2]/l]; };
const tau = 2 * Math.PI;

// Rounded rectangular sections keep the face nearly flat while the sides tuck in at the crown.
function section(t: number) {
  const r = Math.pow(Math.max(0, 1 - t ** 4), .25);
  return { width: (.656 - .079*t - .012*t*t)*r, depth: (.52 - .026*t)*r };
}
const eyeX = .256, eyeY = .178, radius = .15;
function front(x: number, y: number): number {
  const { width, depth } = section((y+.02)/.59);
  return depth * Math.pow(1 - (x/width) ** 4, .25);
}

const enum Part { Shell, Optics, Chest, Boot, Rubber, Metal, Ivory, Cap, Cable, Wire, Plug }
function geometry(orrivu: boolean) {
  const data: number[] = [], index: number[] = [];
  // A single indexed mesh. The joint weight attaches each vertex to the head, the base or both.
  function grid(part: Part, rows: number, sides: number, at: (row: number, angle: number) => V, joint = false) {
    const start = data.length / 8;
    for (let i = 0; i <= rows; i++) for (let j = 0; j < sides; j++) {
      const a = tau*j/sides, p = at(i,a);
      const along = add(at(Math.min(i+1,rows),a),at(Math.max(i-1,0),a),-1);
      const around = add(at(i,a+.002),at(i,a-.002),-1);
      const normal = unit(cross(along,around));
      const t = Math.min(1, Math.max(0, (p[1]+1.045)/.47));
      const weight = joint ? t*t*(3-2*t) : part <= Part.Optics ? 1 : 0;
      data.push(...p, ...normal, part, weight);
      if (i === rows) continue;
      const k = start+i*sides+j, n = start+i*sides+(j+1)%sides;
      index.push(k, k+sides, n, n, k+sides, n+sides);
    }
  }
  if (orrivu) {
    orrivuMesh(grid);
    return { vertices: new Float32Array(data), indices: new Uint32Array(index) };
  }
  const rows = 104;
  grid(Part.Shell, rows, 144, (i, a) => {
    const t = Math.cos(Math.PI*i/rows), { width, depth } = section(t);
    const x = Math.sin(a), z = Math.cos(a), k = Math.pow(x**4+z**4, -.25);
    return [width*k*x, .59*t-.02, depth*k*z];
  });

  // Heights run from the outside in. The light well follows the curvature of the shell.
  const lens: Profile = [[-.009,1.04],[-.003,1],[-.006,.978],[-.014,.961],[-.027,.914],
    [-.037,.82],[-.042,.716],[-.043,.51],[-.041,.469],[-.022,.458],[-.019,.435],
    [-.019,.385],[-.024,.366],[-.026,.34],[-.019,.307],[-.014,.24],[-.011,.15],[-.010,0]];
  for (const s of [-1,1]) {
    grid(Part.Optics, lens.length-1, 96, (i,a) => {
      const [h,r] = lens[i], x = s*eyeX+radius*r*Math.cos(a), y = eyeY-radius*r*Math.sin(a);
      return [x,y,front(x,y)+h];
    });
  }

  function lathe(part: Part, center: V, profile: Profile, axis: "x" | "y" | "z" = "y", joint = false) {
    grid(part, profile.length-1, 64, (i,a) => {
      const [h,r,d=r] = profile[i], x = r*Math.sin(a), z = d*Math.cos(a);
      return add(center, axis === "y" ? [x,h,z] : axis === "z" ? [x,-z,h] : [h,-x,z]);
    }, joint);
  }
  const base: V = [0,0,-.055];
  lathe(Part.Boot, base, [[-.45,0],[-.45,.195],[-.62,.206],[-.66,.206],[-.67,.218],[-.68,.22],
    [-.69,.216],[-.70,.23],[-.75,.237],[-.79,.251],[-.82,.269],[-.85,.302],[-.885,.363],
    [-.916,.411],[-.95,.44],[-1,.46],[-1.07,.465],[-1.15,.465]], "y", true);
  lathe(Part.Rubber, base, [[-1.01,.445,.435],[-1.024,.517,.455],[-1.04,.58,.47],[-1.12,.60,.48]]);
  lathe(Part.Chest, base, [[-1.12,.545,.454],[-1.02,.55,.465],[-1.005,.568,.474],
    [-1.006,.593,.489],[-1.017,.618,.495],[-1.052,.642,.509],[-1.12,.665,.53],
    [-1.29,.714,.577],[-1.48,.772,.62],[-1.64,.795,.641],[-1.94,.8,.64],
    [-2.5,.795,.633],[-2.81,.77,.615],[-2.95,.71,.57],[-2.98,0]]);

  // A moving loop of cable joins each socket to the back of the head.
  function cable(part: Part, path: [V,V,V,V], r: number) {
    const point = (t: number): V => {
      const [a,b,c,d] = path, u = 1-t;
      return add(add(add(add([0,0,0],a,u**3),b,3*t*u*u),c,3*t*t*u),d,t**3);
    };
    grid(part, 28, 12, (i,a) => {
      const t = i/28, v = unit(add(point(t+.001),point(t-.001),-1));
      const x = unit(cross(v,[0,0,1])), y = cross(x,v);
      return add(add(point(t),x,r*Math.sin(a)),y,r*Math.cos(a));
    }, true);
  }
  for (const s of [-1,1]) {
    cable(Part.Cable, [[.53*s,-.495,-.17],[.597*s,-.73,-.18],[.49*s,-.803,-.09],[.248*s,-.879,-.04]], .043);
    cable(Part.Rubber, [[.525*s,-.54,-.17],[.816*s,-.74,-.17],[.517*s,-1.02,.17],[.324*s,-.976,.045]], .014);
    if (s > 0) cable(Part.Wire, [[.50,-.548,-.16],[.73,-.728,-.065],[.46,-.968,.056],[.263,-.848,.023]], .012);
    lathe(Part.Plug, [.55*s,0,-.176], [[-.453,.066],[-.61,.068],[-.62,.061],[-.638,.066],[-.658,.063],[-.68,.054],[-.687,0]], "y", true);
    lathe(Part.Metal, [.51*s,0,.091], [[-.943,0],[-.947,.02],[-.965,.026],[-1.072,.026]]);
    const shoulder: V = [s*.91,-1.305,-.079];
    const axle: Profile = [[.316,0],[.315,.105],[.304,.171],[.28,.208],[.226,.235],
      [.18,.243],[.13,.245],[.114,.245],[.11,.24],[.103,.24],[.099,.245],
      [-.13,.245],[-.183,.24],[-.21,.229],[-.216,.209],[-.218,0]];
    lathe(Part.Ivory, shoulder, s > 0 ? axle : axle.reverse().map(([x,r]) => [-x,r]), "x");
    lathe(Part.Rubber, shoulder, [[.26,0],[.26,.194],[.215,.22],[-.215,.22],[-.26,.194],[-.26,0]], "x");
    const hub: V = [s*1.045,-1.427,-.018];
    lathe(Part.Cap, hub, [[.353,0],[.349,.073],[.337,.124],[.326,.143],[.32,.147],[.32,.152],
      [.315,.18],[.302,.212],[.28,.23],[.25,.24],[.222,.242],[.215,.237],[.205,.236],
      [.199,.24],[.13,.244],[-.205,.244],[-.22,.237],[-.228,.23],[-.24,.23],[-.253,.222],
      [-.276,.19],[-.292,.12],[-.295,0]], "z");
    const arm: V = [s*1.105,-1.45,-.017];
    lathe(Part.Rubber, arm, [[.073,.18],[-.14,.215],[-.55,.211]]);
    lathe(Part.Ivory, arm, [[-.018,.211],[-.14,.235],[-.277,.228],[-.3,.222],[-.307,.21],[-.31,0]]);
    lathe(Part.Ivory, arm, [[-.343,0],[-.347,.212],[-.362,.228],[-.476,.236],[-1.26,.21],[-1.33,0]]);
  }
  return { vertices: new Float32Array(data), indices: new Uint32Array(index) };
}

interface Program {
  use(): void;
  f(name: string, value: number): void;
  m4(name: string, value: Float32Array): void;
  v2(name: string, x: number, y: number): void;
  v3(name: string, value: ArrayLike<number>): void;
  v4(name: string, x: number, y: number, z: number, w: number): void;
}
interface Frame {
  orrivu?: { paint: number[]; line: number[]; eyes: boolean; mouth: boolean };
  vp: Float32Array; model: Float32Array; body: Float32Array; eye: number[];
  weights: FaceWeights; narrow: [number, number]; breath: number; speech: number; tint: number[]; dim: number; parts: number; mask: boolean;
}

export function createRobot(gl: WebGL2RenderingContext, compile: (vs: string, fs: string) => Program, orrivu: boolean) {
  const shader = compile(vertex, (orrivu ? orrivuFragment : fragment).replace("#include <parts>", PARTS_GLSL));
  const { vertices, indices } = geometry(orrivu);
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
  for (let i = 0; i < 3; i++) {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, i === 2 ? 2 : 3, gl.FLOAT, false, 32, i*12);
  }
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  return (f: Frame): void => {
    const w = f.weights;
    shader.use();
    if (f.orrivu) {
      shader.v3("uPaint", f.orrivu.paint);
      shader.v3("uLine", f.orrivu.line);
      shader.v2("uFeatures", +f.orrivu.eyes, +f.orrivu.mouth);
    }
    shader.m4("uVP", f.vp); shader.m4("uHead", f.model); shader.m4("uBody", f.body);
    shader.v3("uCam", f.eye); shader.v3("uSocket", [eyeX,eyeY,radius]);
    shader.v4("uMotion", w.eyeLookX, w.eyeLookY, f.breath, f.speech);
    shader.v2("uNarrow", ...f.narrow);
    shader.v4("uLeft", w.eyeBlinkLeft, w.eyeSquintLeft, w.eyeWideLeft, w.browDownLeft);
    shader.v4("uRight", w.eyeBlinkRight, w.eyeSquintRight, w.eyeWideRight, w.browDownRight);
    shader.v4("uMood", w.mouthSmileLeft, w.mouthSmileRight, w.browInnerUp, w.eyeSlant);
    shader.v4("uTint", f.tint[0], f.tint[1], f.tint[2], f.tint[3]);
    shader.f("uDim", f.dim); shader.f("uParts", f.parts); shader.f("uMask", +f.mask);
    gl.bindVertexArray(vao);
    gl.drawElements(gl.TRIANGLES, indices.length, gl.UNSIGNED_INT, 0);
    gl.bindVertexArray(null);
  };
}
