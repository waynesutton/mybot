// Earrings, built in meters around the hole in the lobe. x points away from
// the head, y up and z forward. The left side is the mirror of the right.

/** Lobe vertices of the subdivided head, so an earring follows every ear size and head width. */
export const LOBES = [14979, 9897] as const;
export const EARRING_FLOATS = 8;
type V = [number, number, number];
const GOLD = 0, PEARL = 1, RUBY = 2, CRYSTAL = 3;

export function earringMesh(style: number): { data: Float32Array; index: Uint16Array } | null {
  const data: number[] = [], index: number[] = [];
  /** How far a point swings: 0 is fixed in the lobe, 1 hangs free. */
  let hang = 0;
  const grid = (rows: number, cols: number, at: (u: number, v: number) => { p: V; n: V }, material: number) => {
    const base = data.length/EARRING_FLOATS;
    for (let r = 0; r <= rows; r++) for (let c = 0; c <= cols; c++) {
      const { p, n } = at(r/rows, c/cols), l = Math.hypot(...n) || 1;
      data.push(...p, n[0]/l, n[1]/l, n[2]/l, material, hang);
      if (r < rows && c < cols) {
        const a = base+r*(cols+1)+c, b = a+cols+1;
        index.push(a, b, a+1, a+1, b, b+1);
      }
    }
  };
  const ball = (o: V, size: V, material: number, cut = 14, turn = 0) => grid(material === GOLD || material === PEARL ? 10 : 6, cut, (u, v) => {
    const a = Math.PI*u, b = 2*Math.PI*v, x = Math.sin(a)*Math.cos(b), y = Math.cos(a), z = Math.sin(a)*Math.sin(b);
    const cos = Math.cos(turn), sin = Math.sin(turn), spin = (X: number, Y: number, Z: number): V => [X, Y*cos-Z*sin, Y*sin+Z*cos];
    const p = spin(x*size[0], y*size[1], z*size[2]);
    return { p: [o[0]+p[0], o[1]+p[1], o[2]+p[2]], n: spin(x/size[0], y/size[1], z/size[2]) };
  }, material);
  const ring = (o: V, radius: number, thick: number, facing: number) => grid(48, 10, (u, v) => {
    const a = 2*Math.PI*u, b = 2*Math.PI*v, x = Math.sin(a), y = Math.cos(a), r = radius+thick*Math.cos(b);
    const cos = Math.cos(facing), sin = Math.sin(facing), side = thick*Math.sin(b);
    return { p: [o[0]+x*r*cos-side*sin, o[1]+y*r, o[2]+x*r*sin+side*cos],
      n: [x*Math.cos(b)*cos-Math.sin(b)*sin, y*Math.cos(b), x*Math.cos(b)*sin+Math.sin(b)*cos] };
  }, GOLD);
  if (style === 1) ball([.0018, 0, 0], [.0026, .0030, .0030], PEARL, 18);
  else if (style === 2) {
    hang = 1;
    ring([.0010, -.0125, .0010], .0135, .00095, .10);
  } else if (style === 3) {
    ball([.0012, 0, 0], [.0014, .0021, .0021], GOLD);
    hang = 1;
    ring([.0020, -.0040, 0], .0022, .00045, .5);
    ball([.0024, -.0128, 0], [.0030, .0070, .0034], CRYSTAL, 9);
    ball([.0024, -.0060, 0], [.0014, .0012, .0014], GOLD);
  } else if (style === 4) {
    // A burst of gold leaves around a dark stone, with a few small stones set between them.
    for (let ring_ = 0; ring_ < 2; ring_++) for (let i = 0; i < 9-2*ring_; i++) {
      const a = 2*Math.PI*(i+.2+.4*ring_)/(9-2*ring_), r = (ring_ ? .0050 : .0082)+.0009*Math.sin(i*2.6);
      ball([.0012+.0016*ring_, -.0040+r*Math.cos(a), r*Math.sin(a)], [.0012, ring_ ? .0032 : .0044, .0020], GOLD, 12, a+.35*Math.sin(i*1.9));
    }
    for (let i = 0; i < 3; i++) {
      const a = 2*Math.PI*(i+.35)/3;
      ball([.0034, -.0040+.0062*Math.cos(a), .0062*Math.sin(a)], [.0014, .0015, .0015], i ? CRYSTAL : RUBY, 7, a);
    }
    ball([.0036, -.0040, 0], [.0022, .0027, .0027], RUBY, 9);
  } else return null;
  return { data: new Float32Array(data), index: new Uint16Array(index) };
}
