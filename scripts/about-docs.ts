import { apiCatalog } from "./api-docs";
import { existsSync, readFileSync } from "node:fs";
import { socialCard } from "./social-card";
import type { Plugin } from "vite";

// The guide is one source, src/about.html. Each top-level section becomes a page here,
// and the same sections make about.md, so the pages and the Markdown can't drift apart.
const PAGES = [
  { id: "ab-start", file: "docs.html", title: "Getting started", blurb: "Watch the 34-second tour, choose a face and start talking to your bot.", icon: "M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5Q17 3 12 6v14" },
  { id: "ab-backgrounds", file: "docs/backgrounds.html", title: "Backgrounds", blurb: "Turn on a backdrop, tune it and share a seed.", icon: "M3 5h18v14H3zM7 15l4-4 4 4 2-2 4 4M15 9h.3" },
  { id: "ab-voice", file: "docs/camera-voice.html", title: "Camera and voice", blurb: "Copy face, calls, Chat and private memory.", icon: "M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0zM5 10a7 7 0 0 0 14 0m-7 7v5m-4 0h8" },
  { id: "share", file: "docs/share.html", title: "Share or embed", blurb: "Copy a look link or an embed and estimate costs.", icon: "M3 4h18v16H3zM14 4v16" },
  { id: "ab-api", file: "docs/api.html", title: "API for apps and agents", blurb: "Open looks, check mood and Act IDs and plan native controls.", icon: "M8 6l-6 6 6 6m8-12 6 6-6 6M14 3l-4 18" },
  { id: "ab-own", file: "docs/own.html", title: "Run your own copy", blurb: "Set up your own Convex project and deploy.", icon: "M4 17l6-5-6-5M12 19h8" },
  { id: "ab-credits", file: "docs/credits.html", title: "Credits and sources", blurb: "References, licenses and attributions.", icon: "M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 21c1-10 15-10 16 0" },
] as const;

// Only offer local playback when both aspect ratios and their posters are available.
export const hasLaunchFilm = ["too-close", "too-close-wide"].every(name =>
  ["mp4", "webp"].every(ext => existsSync(`public/demo/${name}.${ext}`))
);

function guide() {
  const html = readFileSync("src/about.html", "utf8")
    .replace(/<!--(?!SOURCES)[\s\S]*?-->\n?/, "")
    .replace("<!--API_CATALOG-->", apiCatalog)
    .replace("<!--SOURCES-->", () => readFileSync("src/sources.html", "utf8"));
  if (hasLaunchFilm) return html;
  return html.replace(/<figure class="doc-film"[\s\S]*?<!-- end launch film -->/, `<figure class="doc-shot" id="launch-film">
    <img src="/og.png" width="1200" height="630" alt="Five faces from the mybot.wtf launch film">
  </figure>
  <p><a href="https://mybot.wtf/?intro=1">Watch the 34-second tour on mybot.wtf</a> or read the transcript below.</p>`);
}

function sections(): Map<string, string> {
  const found = new Map<string, string>();
  for (const [, id, body] of guide().matchAll(/^<section id="([^"]+)">\n([\s\S]*?)^<\/section>/gm)) found.set(id, body);
  for (const page of PAGES) if (!found.has(page.id)) throw new Error("src/about.html is missing section #" + page.id);
  return found;
}

const svg = (d: string) =>
  `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;

function page(index: number, body: string, origin: string): string {
  const current = PAGES[index], prev = PAGES[index - 1], next = PAGES[index + 1];
  const links = PAGES.map(p =>
    `<a href="/${p.file}"${p === current ? ' aria-current="page"' : ""}>${svg(p.icon)}${p.title}</a>`).join("\n      ");
  const step = (p: typeof PAGES[number] | undefined, label: string, rel: string) =>
    p ? `<a class="step ${rel}" rel="${rel}" href="/${p.file}"><small>${label}</small>${p.title}</a>` : "<span></span>";
  const title = current.title + " | mybot.wtf docs";
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
${socialCard(origin, "/" + current.file, title, current.blurb, "article")}
<meta name="theme-color" content="#ffffff">
<link rel="alternate" type="text/markdown" href="${current.id === "ab-api" ? "/docs/api.md" : "/about.md"}">
<link rel="icon" href="/favicon.svg?v=ink" type="image/svg+xml">
<link rel="icon" href="/favicon.ico?v=ink" sizes="any">
<link rel="apple-touch-icon" href="/apple-touch-icon.png?v=ink">
<style>${readFileSync("src/gallery.css", "utf8")}
${readFileSync("src/docs.css", "utf8")}</style>
</head>
<body>
<a class="skip" href="#doc">Skip to the guide</a>
<header class="top">
  <a class="back" id="back" href="/"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 5-7 7 7 7"/></svg><span class="brand-stamp">mybot.wtf</span></a>
  <strong>Docs</strong>
  <a class="md" href="${current.id === "ab-api" ? "/docs/api.md" : "/about.md"}">Markdown</a>
</header>
<div class="shell">
  <nav class="side" aria-label="Docs pages">
    <details class="menu">
      <summary>${svg(current.icon)}<span>${current.title}</span><small>${index + 1} of ${PAGES.length}</small></summary>
      <div class="links">
      ${links}
      </div>
    </details>
  </nav>
  <main id="doc" tabindex="-1">
    <article>
${body}    </article>
    <nav class="steps" aria-label="Previous and next page">
      ${step(prev, "Previous", "prev")}
      ${step(next, "Next", "next")}
    </nav>
  </main>
</div>
<script>
// Match the poster to the browser's first playable source without loading the film.
var film = document.querySelector(".doc-film video");
if (film) {
  var source = Array.from(film.querySelectorAll("source")).find(s => !s.media || matchMedia(s.media).matches);
  film.poster = source.src.replace(".mp4", ".webp");
  film.parentElement.classList.toggle("wide", Boolean(source.media));
}
// Desktop shows the page list open. Phones keep it folded under the current title.
var menu = document.querySelector(".menu"), wide = matchMedia("(min-width:900px)");
function fit() { menu.open = wide.matches; }
fit(); wide.addEventListener("change", fit);
// A link to a folded block, such as #costs, opens it.
function reveal() {
  var target = location.hash && document.getElementById(location.hash.slice(1));
  if (target && target.tagName === "DETAILS") { target.open = true; target.scrollIntoView(); }
}
reveal(); addEventListener("hashchange", reveal);
// Coming from the app, Back returns to the exact look, including a portrait link.
var back = document.getElementById("back");
try {
  var from = sessionStorage.getItem("avatar-docs-from");
  if (from && new URL(from).origin === location.origin) back.href = from;
} catch (e) {}
</script>
</body>
</html>
`;
}

// Convert the guide's article blocks only. Skip controls and preview images.
function markdown(origin: string, apiOnly = false) {
  const lines: string[] = apiOnly ? [] : ["# About mybot.wtf", ""];
  const blocks = /<(h[123]|summary|p|li|dt|dd|ol)\b[^>]*>([\s\S]*?)<\/\1>/g;
  function inline(html: string) {
    return html.trim()
      .replace(/<a href="([^"]+)"[^>]*>(.*?)<\/a>/gs, (_, href, label) =>
        "[" + label + "](" + new URL(href.replaceAll("&amp;", "&"), origin).href + ")")
      .replace(/<\/?strong>/g, "**").replace(/<\/?i>/g, "*").replace(/<\/?code>/g, "`")
      .replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&amp;", "&")
      .replaceAll("&ldquo;", "“").replaceAll("&rdquo;", "”");
  }
  const all = sections();
  const pages = apiOnly ? PAGES.filter(p => p.id === "ab-api") : PAGES;
  for (const { id } of pages) for (const [, tag, text] of all.get(id)!.matchAll(blocks)) {
    if (tag === "ol") {
      for (const [, item] of text.matchAll(/<li>(.*?)<\/li>/gs)) lines.push("1. " + inline(item));
      lines.push("");
    } else if (tag === "li") lines.push("- " + inline(text));
    else if (tag === "dt") lines.push("- " + inline(text));
    else if (tag === "dd") lines[lines.length - 1] += " " + inline(text);
    else {
      const level = tag === "summary" || tag === "h3" ? 3 : 2;
      const prefix = tag === "p" ? "" : "#".repeat(apiOnly ? level - 1 : level) + " ";
      lines.push("", prefix + inline(text), "");
    }
  }
  return lines.join("\n").trimStart().replace(/\n{3,}/g, "\n\n");
}

function documents(origin: string): Record<string, string> {
  const index = `# mybot.wtf

> Pick a 3D face, talk to your bot or call a friend.

[Watch the 34-second tour](${origin}/docs.html#launch-film) or read the transcript.

## Documentation

- [API guide for agents](${origin}/docs/api.md) covers look URLs, embeds, mood IDs, acts and access limits.
- [About mybot.wtf](${origin}/about.md) has every docs page in one Markdown file, including credits and sources.
${PAGES.map(p => `- [${p.title}](${origin}/${p.file}): ${p.blurb}`).join("\n")}
Agent Rooms was removed. The camera and voice guide explains how it worked.
`;
  const all = sections();
  const out: Record<string, string> = { "docs/api.md": markdown(origin, true), "about.md": markdown(origin), "llms.txt": index, "llmst.txt": index };
  PAGES.forEach((p, i) => { out[p.file] = page(i, all.get(p.id)!, origin); });
  return out;
}

export function aboutDocs(origin: string): Plugin {
  return {
    name: "about-docs",
    configureServer(server) {
      for (const file of ["src/about.html", "src/sources.html", "src/gallery.css", "src/docs.css"]) server.watcher.add(file);
      server.middlewares.use((req, res, next) => {
        let file = req.url?.split(/[?#]/)[0].slice(1) ?? "";
        if (file === "docs" || file === "docs/") file = "docs.html";
        const local = "http://" + req.headers.host;
        const made = file === "docs.html" || file.startsWith("docs/") || ["about.md", "llms.txt", "llmst.txt"].includes(file)
          ? documents(local)[file] : undefined;
        if (made === undefined) return next();
        res.setHeader("Content-Type", (file.endsWith(".html") ? "text/html" : "text/plain") + "; charset=utf-8");
        res.end(made);
      });
    },
    generateBundle() {
      for (const [fileName, source] of Object.entries(documents(origin))) {
        this.emitFile({ type: "asset", fileName, source });
      }
    },
  };
}
