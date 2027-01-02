import "dotenv/config";
import express from "express";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createBackendApp } from "./server/app.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || "0.0.0.0";
const isProduction = process.env.NODE_ENV === "production";
const dataDirectory = path.resolve(process.env.DATA_DIR || path.join(__dirname, "data"));

async function startServer() {
  const { app, database, close } = await createBackendApp({ dataDirectory });

  if (!isProduction) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    if (fs.existsSync(distDir)) {
      app.use((req, res, next) => {
        const lower = req.path.toLowerCase();
        if (
          /(?:^|\/)\./.test(lower) ||
          lower.endsWith(".map") ||
          lower === "/package.json" ||
          lower.startsWith("/server/") ||
          lower.startsWith("/data/")
        ) {
          return res.status(404).end();
        }
        next();
      });
      app.use(
        express.static(distDir, {
          index: false,
          dotfiles: "deny",
          setHeaders(res, filePath) {
            const normalized = filePath.replace(/\\/g, "/");
            if (normalized.endsWith("/sw.js") || normalized.endsWith("/index.html")) {
              res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
            } else if (normalized.includes("/assets/")) {
              res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
            } else {
              res.setHeader("Cache-Control", "public, max-age=3600");
            }
          },
        }),
      );
      app.get("*", (req, res) => {
        if (req.path.startsWith("/api/") || req.path.startsWith("/auth/") || req.path.startsWith("/iclock/")) {
          return res.status(404).json({ error: "Not found" });
        }
        res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
        return res.sendFile(path.join(distDir, "index.html"));
      });
    }
  }

  const server = app.listen(PORT, HOST, () => {
    console.log(`Black Demon Fitness server running on http://${HOST}:${PORT} (${database.kind})`);
  });
  server.requestTimeout = 30_000;
  server.headersTimeout = 35_000;
  server.keepAliveTimeout = 65_000;

  const shutdown = async () => {
    server.close(async () => {
      await close();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 5000).unref();
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
