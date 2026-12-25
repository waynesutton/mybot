// Test real playback ownership without a microphone, audio output or a service call.
import assert from "node:assert/strict";
import { build } from "esbuild";

const result = await build({ entryPoints: ["src/voice.ts"], bundle: true, format: "esm", write: false });
const { Voice } = await import("data:text/javascript;base64," + Buffer.from(result.outputFiles[0].contents).toString("base64"));
globalThis.window = globalThis;
globalThis.fetch = async url => {
  assert.equal(url, "/api/voice");
  return Response.json({ device: false });
};

function player() {
  const voice = new Voice();
  const started = [];
  voice.el = {
    paused: true,
    pause() { this.paused = true; },
    async play() {
      this.paused = false;
      this.onplaying();
    },
  };
  function clip(name) {
    const gate = Promise.withResolvers();
    voice.envelope = () => gate.promise;
    const done = voice.play(new ArrayBuffer(4), () => {}, () => started.push(name));
    return { decode: () => gate.resolve(null), done };
  }
  return { voice, started, clip };
}

// Two possible decode orders, with and without an explicit interruption.
for (const stop of [false, true]) {
  for (const olderFirst of [false, true]) {
    const { voice, started, clip } = player();
    const old = clip("old");
    if (stop) voice.stop();
    const current = clip("current");
    for (const reply of olderFirst ? [old, current] : [current, old]) {
      reply.decode();
      await Promise.resolve();
    }
    assert.equal(await old.done, "stopped");
    assert.deepEqual(started, ["current"]);
    assert.equal(voice.playing, true);
    voice.el.onended();
    assert.equal(await current.done, "done");
    assert.equal(voice.playing, false);
  }
}

// Stop can land before or after decoding, during audio unlock, or during playback.
for (const when of ["before", "decoded", "unlock", "playing"]) {
  const { voice, started, clip } = player();
  const unlock = Promise.withResolvers();
  if (when === "unlock") voice.unlocking = unlock.promise;
  const old = clip("old");
  if (when !== "before") old.decode();
  if (when === "unlock" || when === "playing") await Promise.resolve();
  if (when === "playing") assert.equal(voice.playing, true);
  voice.stop();
  voice.stop();
  old.decode();
  unlock.resolve();
  assert.equal(await old.done, "stopped");
  assert.equal(voice.playing, false);
  assert.deepEqual(started, when === "playing" ? ["old"] : []);
  voice.unlocking = null;
  const next = clip("next");
  next.decode();
  await Promise.resolve();
  assert.equal(started.at(-1), "next");
  voice.el.onended();
  assert.equal(await next.done, "done");
}
console.log("8 playback orders passed, including double Stop, late decode, audio unlock and the next reply");
