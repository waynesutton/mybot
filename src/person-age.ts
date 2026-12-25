import type { PersonParams } from "./person-params";

function ramp(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

// Separate art controls. Changing a skin swatch must never change age or hair.
export function ageProfile(p: Pick<PersonParams, "age" | "ageLines" | "greyHair">) {
  const year = p.age;
  const lines = p.ageLines / 50, silver = p.greyHair / 50;
  const tissue = .4 * ramp(28, 78, year) + .6 * ramp(48, 110, year);
  const maturity = .35 * ramp(25, 65, year) + .65 * ramp(43, 106, year);
  const extra = Math.max(0, lines - 1);
  const texture = (maturity + .18 * ramp(75, 102, year)) * lines * 1.6 / (1 + .6 * lines)
    + extra * .14 * (1 - maturity);
  // More silver brings the first flecks forward. A dyed cut can stay dark at 100.
  const base = .28 * ramp(32, 70, year) + .72 * ramp(49, 106, year);
  const grey = silver <= 1 ? silver * base
    : base + (1 - base) * (silver - 1) * (.09 + .91 * ramp(22, 78, year));
  return { tissue, texture, grey, morph: year < 35 ? (year - 35) / 30 : (year - 35) / 65 };
}

// Move broad, soft regions of the neutral mesh before subdivision. Distances
// are in mm. Leave the lids, mouth seal, hairline and glasses anchors in place.
export function ageCheeks(points: Float32Array, width: number, amount: number): void {
  if (!amount) return;
  for (let i = 0; i < points.length; i += 3) {
    const x = Math.abs(points[i]) * 1000 / width, y = points[i+1] * 1000, z = points[i+2] * 1000;
    if (y > 14 || y < -95 || x > 74 || z < 9) continue;
    const front = ramp(9, 45, z) * (1 - ramp(56, 74, x));
    const cheek = front * ramp(16, 36, x) * (1 - ramp(1, 14, y)) * ramp(-42, -14, y);
    const hollow = cheek * ramp(28, 48, x) * (1 - ramp(-15, 5, y));
    const jaw = front * ramp(27, 40, x) * ramp(-81, -56, y) * (1 - ramp(-51, -26, y));
    const neck = ramp(-95, -72, y) * (1 - ramp(-70, -53, y)) * (1 - ramp(12, 44, x)) * ramp(14, 42, z);
    const mm = amount * .001;
    points[i] += Math.sign(points[i]) * mm * (1.3 * jaw - 3 * hollow);
    points[i+1] -= mm * (4.1 * cheek + 4.3 * jaw + 3.5 * neck);
    points[i+2] += mm * (1.3 * jaw - 2.6 * cheek - 1.6 * hollow + 1.6 * neck);
  }
}
