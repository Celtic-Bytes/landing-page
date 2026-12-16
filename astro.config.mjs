// @ts-check
import node from "@astrojs/node";
import sitemap from "@astrojs/sitemap";
import { defineConfig } from "astro/config";
// Explicit import following the repo's node: import convention (see
// scripts/check-docs.mjs); also satisfies ESLint's no-undef for this global.
import { URL } from "node:url";

// https://astro.build/config
export default defineConfig({
  // Production domain of the site (see README); the sitemap integration
  // needs it to build absolute URLs.
  site: "https://celticbytes.com",
  // The Node adapter serves the on-demand routes (currently only
  // src/pages/api/contact.ts) from the built server in dist/server. The
  // rest of the site stays fully static (default output "static").
  // "standalone" mode emits a runnable entry (dist/server/entry.mjs),
  // started with `npm start`; the HOST and PORT environment variables
  // control the bind address at runtime.
  adapter: node({ mode: "standalone" }),
  integrations: [
    sitemap({
      // The directory-format inventory reports trailing-slash paths; strip
      // it from non-root `loc` values so entries match the URLs the site
      // links to (the root keeps its slash).
      // https://docs.astro.build/en/guides/integrations-guide/sitemap/
      serialize(item) {
        const url = new URL(item.url);
        if (url.pathname !== "/")
          url.pathname = url.pathname.replace(/\/$/, "");
        return { ...item, url: url.href };
      },
    }),
  ],
});
