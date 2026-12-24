// Check the server HTML as a link unfurler sees it, before any page scripts run.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
const root = process.argv[2] ?? "dist";
const origin = "https://mybot.wtf";
const live = process.argv.includes("--live");
const pages = [
  "index.html",
  "docs.html",
  ...readdirSync(join(root, "docs"))
    .filter((f) => f.endsWith(".html"))
    .map((f) => "docs/" + f),
];
const image = readFileSync(join(root, "og.png"));
assert.equal(image.toString("ascii", 1, 4), "PNG");
assert.equal(image.readUInt32BE(16), 1200);
assert.equal(image.readUInt32BE(20), 630);
const asset = origin + "/og.png?v=" + createHash("sha256").update(image).digest("hex").slice(0, 10);
const get = async (url, agent = "Twitterbot/1.0") => {
  const response = await fetch(url, { headers: { "user-agent": agent }, signal: AbortSignal.timeout(30000) });
  assert.equal(response.status, 200, url);
  return response;
};
for (const path of pages) {
  const url = origin + "/" + (path === "index.html" ? "" : path);
  const html = live ? await (await get(url)).text() : readFileSync(join(root, path), "utf8");
  const one = (pattern) => {
    const matches = Array.from(html.matchAll(pattern));
    assert.equal(matches.length, 1, path + " " + pattern);
    return matches[0][1];
  };
  const meta = (key) => one(new RegExp('<meta (?:name|property)="' + key + '" content="([^"]+)"', "g"));
  const title = one(/<title>([^<]+)<\/title>/g);
  assert.ok(title.includes("mybot.wtf"));
  assert.equal(one(/<link rel="canonical" href="([^"]+)"/g), url);
  assert.equal(meta("og:url"), url);
  assert.equal(meta("og:site_name"), "mybot.wtf");
  assert.equal(meta("twitter:card"), "summary_large_image");
  assert.equal(meta("og:image:width"), "1200");
  assert.equal(meta("og:image:height"), "630");
  assert.equal(meta("og:image:type"), "image/png");
  assert.ok(meta("og:image:alt").includes("mybot.wtf"));
  for (const type of ["og", "twitter"]) {
    assert.equal(meta(type + ":title"), title);
    assert.equal(meta(type + ":description"), meta("description"));
    assert.equal(meta(type + ":image"), asset);
    assert.equal(meta(type + ":image:alt"), meta("og:image:alt"));
  }
}
if (live) {
  for (const agent of ["Twitterbot/1.0", "facebookexternalhit/1.1"]) {
    const res = await get(asset, agent);
    assert.match(res.headers.get("content-type"), /^image\/png/);
    assert.ok(image.equals(Buffer.from(await res.arrayBuffer())), "Crawler image mismatch");
  }
}
console.log(
  live ? "Production" : "Build",
  pages.length,
  "share cards match their pages and the 1200 x 630 artwork",
  asset,
);
