// Run only offline suites here. Browser and service checks require an explicit target.
import { execFileSync } from "node:child_process";
import { parseArgs } from "node:util";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { list: { type: "boolean" }, all: { type: "boolean" } },
});
const checks = [
  [/^src\/(?:person-|portrait-|mimic|tongue-cue|camhub|shoulders|mouth\.)/,
    ["person-age", "people-motion", "mimic-mouth", "copy-details", "lip-motion", "portrait-fit", "talk-look"]],
  [/^src\/(?:speech-shapes|talk-face|listen-face|mood-order|reaction|voice\.|conversation\.|detector\.)/,
    ["people-motion", "listen-face", "mood-order", "reaction", "talk-face", "voice-order", "voice-match", "stt"]],
  [/^src\/(?:talk-look|voicecmd)\./, ["talk-look", "reaction"]],
  [/^src\/duo-math\./, ["duo-math"]],
  [/^src\/render-scale\./, ["render-scale"]],
];
const all = [...new Set(checks.flatMap(([, names]) => names))];
function git(...args) {
  return execFileSync("git", args, { encoding: "utf8" }).split("\0").filter(Boolean);
}
function select(path) {
  const test = all.find(name => path === "scripts/" + name + "-test.mjs");
  if (test) return [test];
  // Unknown files, shared code and the render loop can affect any area.
  return checks.find(([pattern]) => pattern.test(path))?.[1] ?? all;
}
const files = values.all || positionals.length ? positionals : [
  ...git("diff", "--name-only", "--no-renames", "-z", "HEAD"),
  ...git("ls-files", "--others", "--exclude-standard", "-z"),
];
const names = values.all || !files.length ? all : [...new Set(files.flatMap(select))];
const suite = names.map(name => "scripts/" + name + "-test.mjs");
if (values.list) {
  console.log(JSON.stringify(suite));
} else {
  for (const path of suite) {
    console.log("Running", path);
    execFileSync(process.execPath, [path], { stdio: "inherit" });
  }
  console.log(suite.length + " offline suites passed. Build and browser checks run separately.");
}
