import { createServer } from "node:http";
import { resolve } from "node:path";
import express from "express";
import { buildApi } from "./api.ts";

const HOST = "127.0.0.1";
const PORT = Number(process.env["PORT"] ?? 3000);
const ROOT = resolve(import.meta.dirname, "../..");

const app = buildApi();
const http = createServer(app);

if (process.argv.includes("--built")) {
  app.use(express.static(resolve(ROOT, "dist")));
} else {
  const { createServer: createVite } = await import("vite");
  const vite = await createVite({
    configFile: resolve(ROOT, "vite.config.ts"),
    server: { middlewareMode: true, hmr: { server: http } },
  });
  app.use(vite.middlewares);
}

http.on("error", (error: NodeJS.ErrnoException) => {
  if (error.code === "EADDRINUSE") {
    console.error(`Port ${PORT} is already in use. Try: PORT=${PORT + 1} npm run dev`);
  } else {
    console.error(error);
  }
  process.exit(1);
});
http.listen(PORT, HOST, () => console.log(`AppX-Ray is running at http://localhost:${PORT}`));
