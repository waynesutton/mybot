// Run with Node 24. Make the legacy payload by hand because new links clamp on write.
import assert from "node:assert/strict";
import { ageProfile, ageCheeks } from "../src/person-age.ts";
import { P_KEYS, portraits, SKIN, clampPerson, defaultPerson, randomPerson, encodePerson, decodePerson } from "../src/person-params.ts";

for (const age of [0, 5, 20, 21, 22, 35, 100]) {
  const person = { ...defaultPerson(), age, hat: 2 };
  const legacy = Buffer.from([1, ...P_KEYS.map(k => person[k])]).toString("base64url");
  const expected = { ...person, age: Math.max(21, age) };
  assert.deepEqual(decodePerson(legacy), expected);
  assert.deepEqual(clampPerson(person), expected);
  assert.deepEqual(decodePerson(encodePerson(person)), expected);
}
assert.equal(randomPerson(() => 0).age, 21);
assert.equal(defaultPerson().age, 35);

// Existing codes end at the custom shirt blue channel, including the three John looks.
assert.equal(P_KEYS.indexOf("ageLines"), 121);
assert.equal(P_KEYS.indexOf("greyHair"), 122);
for (const [name, look] of Object.entries(portraits)) {
  const p = { ...defaultPerson(), ...look };
  const before = Buffer.from(encodePerson(p), "base64url").subarray(0, 122);
  assert.deepEqual(decodePerson(before.toString("base64url")), p, name);
  for (const age of [21, 35, 50, 65, 80, 100]) {
    const custom = { ...p, age, ageLines: 15, greyHair: 87 };
    assert.deepEqual(decodePerson(encodePerson(custom)), custom, name);
  }
}

// Check each year and skin swatch. None of these curves can depend on complexion.
for (let age = 21; age <= 100; age++) {
  const p = { ...defaultPerson(), age };
  const baseline = ageProfile(p);
  for (const skin of SKIN.keys()) assert.deepEqual(ageProfile({ ...p, skin }), baseline);
  for (const ageLines of [0, 25, 50, 75, 100]) for (const greyHair of [0, 25, 50, 75, 100]) {
    const params = { ...p, ageLines, greyHair };
    const now = ageProfile(params);
    assert.equal(now.tissue, baseline.tissue);
    assert.equal(now.morph, baseline.morph);
    assert.equal(now.texture, ageProfile({ ...p, ageLines }).texture);
    assert.equal(now.grey, ageProfile({ ...p, greyHair }).grey);
    if (!ageLines) assert.equal(now.texture, 0);
    if (!greyHair) assert.equal(now.grey, 0);
    assert.ok(now.grey >= 0 && now.grey <= 1 && now.texture >= 0 && now.texture < 1.8);
    if (age === 21) continue;
    const prior = ageProfile({ ...params, age: age - 1 });
    for (const k of Object.keys(now)) {
      const delta = now[k] - prior[k];
      assert.ok(delta >= -1e-8 && delta < .055, k + " at " + age);
    }
  }
}
const profile = age => ageProfile({ ...defaultPerson(), age });
assert.equal(profile(21).texture, 0);
assert.equal(profile(35).morph, 0);
assert.ok(profile(45).texture > 0 && profile(45).grey < .12);
assert.ok(profile(65).texture > .4 && profile(65).grey < .55);
assert.ok(profile(100).texture > profile(80).texture + .25);
assert.ok(profile(100).grey > .95);

// Fixed anchors, balanced cheek movement, unmodified base for a young adult.
const mesh = new Float32Array([.031,.028,.078, 0,-.037,.09, .054,.084,.065, .042,-.011,.070, -.042,-.011,.070]);
const rest = mesh.slice();
ageCheeks(mesh, 1, 0);
assert.deepEqual(mesh, rest);
ageCheeks(mesh, 1, profile(100).tissue);
assert.deepEqual(mesh.slice(0,9), rest.slice(0,9));
assert.ok(mesh[10] < rest[10] && mesh[11] < rest[11]);
assert.equal(mesh[9], -mesh[12]);
assert.deepEqual(mesh.slice(10,12),mesh.slice(13,15));
console.log(Object.keys(portraits).length + " legacy portraits, 80 ages, " + SKIN.length + " tones and independent controls passed");
