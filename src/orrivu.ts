// Cross sections run from crown to collar. Blend the neck between the two poses.
type Grid = (part: number, rows: number, sides: number,
  point: (row: number, angle: number) => [number, number, number], joint?: boolean) => void;

export function orrivuMesh(grid: Grid): void {
  grid(0, 112, 144, (i, angle) => {
    const t = Math.cos(Math.PI*i/112);
    const r = Math.pow(Math.max(0, 1-t*t), .405);
    const x = Math.sin(angle), z = Math.cos(angle);
    const k = r*Math.pow(x**4+z**4, -.084);
    return [.489*k*x*(1+.135*t), .663*t+.025, .565*k*z-.055*t];
  });
  grid(2, 56, 112, (i,a) => {
    const t = i/56;
    return [(.304+.075*(1-t)**4+.34*t**4)*Math.sin(a), -.34-.89*t,
      (.295+.12*t**3)*Math.cos(a)-.048];
  }, true);
  // The shoulder sockets sit behind the ceramic chest plate.
  grid(3, 80, 128, (i,a) => {
    const t = i/80, x = Math.sin(a), z = Math.cos(a);
    const r = Math.sqrt(Math.max(0, 1-Math.max(0,1-t*6.6)**2));
    const k = r*Math.pow(x**4+z**4, -.15);
    return [(.995-.29*t)*k*x,-.862-1.96*t-.082*x*x,(.49+.09*r-.13*t)*k*z-.04];
  });
  for (const side of [-1,1]) {
    grid(4, 76, 88, (i,a) => {
      const t = i/76;
      const r = Math.sqrt(1-Math.max(0,1-t*4.7)**2)*(1-.22*t);
      return [side*(.958+.167*t)+.31*r*Math.sin(a), -1.051-1.63*t, .389*r*Math.cos(a)-.069];
    });
  }
}
