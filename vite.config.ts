import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  // Relative base so the build works at any mount point (GitHub Pages serves
  // this as /cook-walden-rip/). Safe here because routing is hash-based.
  base: "./",
  plugins: [react()],
  server: {
    // `npm run dev:api` serves public/api/*.php on :8080; without it the app
    // falls back to the records baked into data/plots.geojson.
    proxy: { "/api": "http://localhost:8080" },
  },
});
