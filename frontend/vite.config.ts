import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  server: {
    port: 5173,
    proxy: {
      "/live-prices": "http://localhost:8000",
      "/risk-metrics": "http://localhost:8000",
      "/alerts": "http://localhost:8000",
      "/health": "http://localhost:8000",
      "/stream": "http://localhost:8000",
      "/config": "http://localhost:8000",
    },
  },
});
