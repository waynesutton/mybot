// Run with node scripts/glasses-fit-test.mjs. Include the narrowest bridge
// and biggest eyes together to catch lenses merging across the nose.
import assert from "node:assert/strict";
import { glassesMesh, seatEyes, shapeOf } from "../src/person-geo.ts";
import { defaultPerson, GLASSES, pMax, portraits } from "../src/person-params.ts";

assert.equal(GLASSES.length, pMax("glasses") + 1);
let checked = 0;
for (const portrait of [defaultPerson(), ...Object.values(portraits)]) {
  for (const extremes of [{}, { eyeSpacing: 0, eyeSize: 100 }, { eyeSpacing: 100, eyeSize: 0 }]) {
    const shape = shapeOf({ ...defaultPerson(), ...portrait, ...extremes });
    seatEyes(shape);
    let sunHeight = 0;
    for (let kind = 1; kind < GLASSES.length; kind++) {
      const { frame, lens } = glassesMesh(shape, kind);
      assert.ok(frame.pos.every(Number.isFinite), `Invalid frame geometry for style ${kind}`);
      assert.ok(lens.pos.every(Number.isFinite), `Invalid lens geometry for style ${kind}`);
      assert.ok(lens.nor.every(Number.isFinite), `Invalid lens reflection for style ${kind}`);
      let bottom = Infinity, top = -Infinity, highX = 0;
      for (let i = 0; i < lens.pos.length; i += 3) {
        assert.ok(Math.abs(lens.pos[i]) >= 0.04, `Lens crosses the nose for style ${kind}`);
        const y = lens.pos[i + 1];
        if (y > top) { top = y; highX = Math.abs(lens.pos[i]); }
        bottom = Math.min(bottom, y);
      }
      if (kind === 4) sunHeight = top - bottom;
      if (kind === 5) {
        assert.ok(highX > shape.ex, "Cat-eye rim must lift toward the outside");
        assert.ok(sunHeight > top - bottom, "Sunglasses should cover more of the cheek");
      }
      if (GLASSES[kind] === "Oval") {
        const x = lens.pos.filter((_, i) => i % 3 === 0).map(Math.abs);
        assert.ok(Math.max(...x) - Math.min(...x) > 1.4 * (top - bottom), "Oval lenses should stay wider than tall");
      }
      checked++;
    }
  }
}
console.log(`Glasses fit passed for ${checked} portrait and frame combinations`);
