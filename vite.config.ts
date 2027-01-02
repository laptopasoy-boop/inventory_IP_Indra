import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";

export default defineConfig({
  resolve: {
    alias: {
      "@": new URL("./src", import.meta.url).pathname.replace(
        /^\/(?=[a-z]:)/i,
        "",
      ),
    },
  },
  plugins: [react(), tailwind()],
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          "react-vendor": ["react", "react-dom"],
          "motion-vendor": ["motion"],
          "charts-vendor": ["recharts"],
          "ui-vendor": ["lucide-react", "radix-ui"],
        },
      },
    },
  },
  server: { proxy: { "/api": "http://localhost:8790" } },
});
