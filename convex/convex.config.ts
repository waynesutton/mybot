import auth from "@convex-dev/auth/convex.config.js";
import authPassword from "@convex-dev/auth/components/password/convex.config.js";
import authUsername from "@convex-dev/auth/components/username/convex.config.js";
import supermemory from "@waynesutton/convex-supermemory/convex.config.js";
import { defineApp } from "convex/server";
import { v } from "convex/values";
import staticHosting from "@convex-dev/static-hosting/convex.config";

// Serve the app after API and admin routes.
const app = defineApp({
  env: {
    SUPERMEMORY_API_KEY: v.optional(v.string()),
    ALLOWED_ORIGINS: v.optional(v.string()),
    FIRECRAWL_API_KEY: v.optional(v.string()),
    WEB_SEARCH_DAILY_CENTS: v.optional(v.string()),
    TURN_KEY_ID: v.optional(v.string()),
    TURN_API_TOKEN: v.optional(v.string()),
  },
});
app.use(auth);
app.use(authPassword);
app.use(authUsername);
app.use(staticHosting);
app.use(supermemory, { env: { SUPERMEMORY_API_KEY: app.env.SUPERMEMORY_API_KEY } });

export default app;
