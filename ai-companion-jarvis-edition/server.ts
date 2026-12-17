import "dotenv/config";
import express from "express";
import { createServer } from "http";
import path from "path";
import { fileURLToPath } from "url";
import { registerJarvisBackend } from "./server/jarvisBackend.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const WORKSPACE_DIR = path.resolve(__dirname, "jarvis_workspace");

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "8mb" }));

  const httpServer = createServer(app);
  const { wss, wsPath } = registerJarvisBackend(app, {
    apiPrefix: "",
    projectRoot: __dirname,
    workspaceDir: WORKSPACE_DIR,
  });

  httpServer.on("upgrade", (req, socket, head) => {
    const pathname = req.url?.split("?")[0];
    if (pathname === wsPath) {
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit("connection", ws, req);
      });
    }
  });

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      root: __dirname,
      configFile: path.resolve(__dirname, "vite.config.ts"),
      server: {
        middlewareMode: true,
        watch: null,
        hmr: {
          server: httpServer,
          path: "/__vite_hmr",
        },
        ws: {
          server: httpServer,
          path: "/__vite_hmr",
        },
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`AI Companion – JARVIS Edition server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
