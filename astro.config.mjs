import { defineConfig } from "astro/config";
import sitemap from "@astrojs/sitemap";
import { SITE } from "./src/consts";
import { satteri } from "@astrojs/markdown-satteri";
import { photos } from "./src/lib/photos-plugin.mjs";

export default defineConfig({
  site: SITE.url,
  trailingSlash: "ignore",
  integrations: [sitemap()],
  // Responsive images (srcset) for markdown photos too; the photos plugin sets their `sizes`.
  image: { layout: "constrained", breakpoints: [480, 800, 1200, 1600] },
  markdown: {
    shikiConfig: { theme: "github-dark-dimmed", wrap: true },
    processor: satteri({ mdastPlugins: [photos] }),
  },
});
