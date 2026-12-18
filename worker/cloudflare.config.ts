import { bindings, defineConfig, exports } from "cf/config";

export default defineConfig({
  worker: {
    name: "bc-menzingen-badminton",
    compatibilityDate: "2026-11-01",
    entrypoint: "index.js",
    env: {
      SITE_ORIGIN: bindings.text("https://bcmenzingen.ch"),
      PUBLIC_GAME_FEATURES: bindings.text("shuttle-clicks"),
      SHUTTLE_RESET_PASSWORD: bindings.secret(),
      RESET_LIMIT: bindings.rateLimit({
        namespace: "8371",
        simple: { limit: 5, period: 60 },
      }),
    },
    exports: {
      Court: exports.durableObject({ storage: "sqlite" }),
      Shuttles: exports.durableObject({ storage: "sqlite" }),
    },
  },
});
