import { defineConfig, envField } from "astro/config";
import sitemap from "@astrojs/sitemap";

export default defineConfig({
  site: "https://bcmenzingen.ch",
  output: "static",
  trailingSlash: "always",
  env: {
    validateSecrets: true,
    schema: {
      // Encrypted at build time, see ContactReveal.astro.
      CONTACT_EMAIL: envField.string({
        context: "server",
        access: "secret",
        optional: true,
        includes: "@",
      }),
      CONTACT_PHONE: envField.string({
        context: "server",
        access: "secret",
        optional: true,
        startsWith: "+",
      }),
    },
  },
  image: { layout: "constrained", responsiveStyles: true },
  integrations: [
    sitemap({
      filter: (page) => {
        const path = new URL(page).pathname;
        return !path.startsWith("/404") && path !== "/shuttle-reset/";
      },
    }),
  ],
  // Archive pages and the empty event pages of the WordPress site.
  redirects: {
    "/category/allgemein/": "/news/",
    "/author/kevin/": "/news/",
    "/anlaesse/": "/news/",
    "/events/": "/news/",
  },
});
