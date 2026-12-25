// Hash the actual files so uncommitted work counts and a commit alone stays quiet.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const file = process.env.THREADBEAR_CHECK_STATE;
if (!file) throw new Error("Missing Threadbear check state");
const paths = execFileSync("git", ["ls-files", "-co", "--exclude-standard", "-z", "--",
  "src", "shared", "convex", "*.html", "scripts/about-docs.ts", "scripts/api-docs.ts", "vite.config.ts"],
  { encoding: "utf8" }).split("\0").filter(p => /\.(ts|css|html|glsl)$/.test(p) && !p.includes("_generated/") && existsSync(p));
const current = Object.fromEntries(paths.map(p => [p, createHash("sha256").update(readFileSync(p)).digest("hex")]));
const previous = existsSync(file) && readFileSync(file, "utf8");
const old = previous ? JSON.parse(previous) : {};
const changed = [...new Set([...Object.keys(old), ...paths])].filter(p => old[p] !== current[p]);
writeFileSync(file, JSON.stringify(current));
if (!previous) console.log("Initial API guide review");
else if (changed.length) console.log("Review API guide for changes in", changed.join(", "));
