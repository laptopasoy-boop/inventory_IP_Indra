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
  server: { proxy: { "/api": "http://localhost:8790" } },
});
