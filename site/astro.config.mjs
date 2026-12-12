import { defineConfig } from "astro/config";

const port = Number(process.env.PORT || 4321);

export default defineConfig({
  site: "https://mundhenke.co",
  trailingSlash: "never",
  output: "static",
  build: {
    format: "file",
  },
  server: {
    port: Number.isFinite(port) && port > 0 ? port : 4321,
    host: true,
  },
  prefetch: true,
});
