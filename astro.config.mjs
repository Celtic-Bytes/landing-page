// @ts-check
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
