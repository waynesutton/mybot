// Run against a built site so missing static files and discovery links fail too.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MOODS, MOVES } from "../shared/moves.ts";

const read = path => readFileSync(path, "utf8");
const built = path => read((process.argv[2] ?? "dist") + "/" + path);
const md = built("docs/api.md");
const html = built("docs/api.html");
assert.ok(md.trimStart().startsWith("# API for apps and agents"));
assert.ok(!md.includes("<!--"));
for (const page of [md, html]) {
  for (const method of ["mybotConversation", "send(text)", "interrupt()", "state()", "mute(true)", "end()"]) assert.ok(page.includes(method), method);
  for (const term of ["Zoom in super close to your lips", "16×", "upperLip", "lowerLip", "mouthWidth", "Undo that"]) assert.ok(page.includes(term), term);
}
for (const file of ["llms.txt", "llmst.txt", "about.md", "docs/api.html"]) {
  assert.ok(built(file).includes("/docs/api.md"), file);
}
assert.ok(built("docs.html").includes("/docs/api.html"));
for (const page of [md, html]) {
  for (const cue of ["gaze", "cheek puff", "Tongue extension", "lower lip bite"]) assert.ok(page.includes(cue), cue);
}
const moods = md.split("## Moods")[1].split("## Act")[0];
const acts = md.split("## Act")[1].split("## What needs")[0];
for (const { id } of MOODS) assert.ok(moods.includes("`" + id + "`") && html.includes("<code>" + id + "</code>"), id);
for (const { id, hidden } of MOVES) assert.equal(acts.includes("`" + id + "`"), !hidden, id);

// Renderer modules need WebGL. Read their definitions without mounting a scene.
const engine = read("src/engine.ts");
const ids = [
  ...engine.matchAll(/id: "(\w+)", name: "[^"]+", bodyMode:/g),
  ...engine.matchAll(/id: "(\w+)", label: "[^"]+", caption:/g),
  ...(read("src/backgrounds.ts") + read("src/cloud-bg.ts")).matchAll(/id: "(\w+)", name: "[^"]+", dark:/g),
];
assert.ok(ids.length >= 39);
for (const [, id] of ids) {
  assert.ok(md.includes("`" + id + "`") && html.includes("<code>" + id + "</code>"), id);
}
console.log("API docs verified", MOODS.length, "moods,", MOVES.filter(m => !m.hidden).length, "acts,", ids.length, "style, activity and background IDs");
