import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  root: "src/client",
  plugins: [react()],
  build: {
    outDir: "../../dist",
    emptyOutDir: true,
    // Cytoscape alone is larger than the default limit, and this runs locally.
    chunkSizeWarningLimit: 1000,
  },
});
