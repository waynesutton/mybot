import { socialCard } from "./scripts/social-card";
import { aboutDocs, hasLaunchFilm } from "./scripts/about-docs";
import { defineConfig, loadEnv } from "vite";
import { copyFileSync, mkdirSync } from "node:fs";

// Match the pinned model, worklet and runtime. Only load them after mic consent.
mkdirSync("public/vad", { recursive: true });
for (const file of ["silero_vad_v5.onnx", "vad.worklet.bundle.min.js", "ort-wasm-simd-threaded.mjs", "ort-wasm-simd-threaded.wasm"]) {
  const pkg = file.startsWith("ort-") ? "onnxruntime-web" : "@ricky0123/vad-web";
  copyFileSync("node_modules/" + pkg + "/dist/" + file, "public/vad/" + file);
}

const SITE_ORIGIN = "https://mybot.wtf";
const PROD_CLOUD = "https://secret-bass-765.convex.cloud";
const cloud = process.env.VITE_CONVEX_URL?.replace(/\/$/, "");
const origin = cloud && cloud !== PROD_CLOUD && /^https:\/\/[a-z0-9-]+\.convex\.cloud$/.test(cloud)
  ? cloud.replace(/\.cloud$/, ".site") : SITE_ORIGIN;

// A clone serves its own address in the page's canonical and preview links.
const sources = () => ({
  name: "site-origin",
  transformIndexHtml: (html: string) => html.replaceAll(SITE_ORIGIN, origin)
    .replace(/<dialog id="intro"[\s\S]*?<\/dialog>/, dialog => hasLaunchFilm ? dialog : "")
    .replace("<!-- mybot.wtf share card -->", () => socialCard(origin, "/", "mybot.wtf | Give your bot a face",
      "Pick a 3D face, try 23 moods and talk to your bot. Call a friend or bring your own AI agent into a room. Works in your browser."))
    .replace("<!-- mybot.wtf room card -->", () => socialCard(origin, "/agents.html", "Agent Rooms | mybot.wtf",
      "Bring your own AI agent or try a house guest. Ask both speakers a question, interrupt or stop the conversation at any time.")),
});

// A clone without its own Convex deployment must never spend the original site's quota.
const site = loadEnv("development", process.cwd()).VITE_CONVEX_SITE_URL;

export default defineConfig({
  base: "./",
  plugins: [{
    name: "admin-path",
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        if (req.url?.split("?")[0] === "/admin") req.url = "/admin.html";
        next();
      });
    },
  }, sources(), aboutDocs(origin)],
  build: {
    outDir: "dist",
    target: "es2020",
    rollupOptions: { input: ["index.html", "embed.html", "agents.html", "admin.html"] },
  },
  server: {
    proxy: site ? {
      "/api": {
        target: site,
        changeOrigin: true,
        secure: true,
        configure: (proxy) => {
          proxy.on("proxyReq", (req, incoming) => {
            // A foreign page must never borrow a guest cookie through the dev proxy.
            const origin = incoming.headers.origin;
            if (origin && origin !== "http://" + incoming.headers.host && origin !== "https://" + incoming.headers.host) {
              req.removeHeader("cookie");
              return;
            }
            req.setHeader("origin", new URL(site).origin);
            req.removeHeader("referer");
          });
        },
      },
    } : undefined,
  },
});
