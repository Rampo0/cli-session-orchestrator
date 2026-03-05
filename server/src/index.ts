// server/src/index.ts
import express from "express";
import path from "path";
import { createServer } from "http";
import WebSocket from "ws";
import { SessionStore } from "./session/store";
import { PTYManager } from "./pty/manager";
import { WebSocketHandler } from "./websocket/handler";

const app = express();
const server = createServer(app);
const wss = new WebSocket.Server({ server });

// Initialize components
const sessionStore = new SessionStore();
const ptyManager = new PTYManager(sessionStore);
const wsHandler = new WebSocketHandler(ptyManager);

// WebSocket connection handler
wss.on("connection", (ws) => {
  wsHandler.handleConnection(ws);
});

// Health check endpoint
app.get("/health", (req, res) => {
  res.json({
    status: "ok",
    sessions: sessionStore.size(),
  });
});

// Serve client static files in production
// const clientDist = path.resolve(__dirname, '../../client/dist');
// app.use(express.static(clientDist));
// app.get('*', (_req, res) => {
//   res.sendFile(path.join(clientDist, 'index.html'));
// });

// Graceful shutdown
process.on("SIGTERM", () => {
  console.log("[Server] Shutting down...");

  // Kill all PTY sessions
  sessionStore.getAll().forEach((session) => {
    session.pty.kill();
  });

  server.close(() => {
    console.log("[Server] Server closed");
    process.exit(0);
  });
});

const PORT = Number(process.env.PORT) || 3000;
server.listen(PORT, () => {
  console.log(`[Server] Running on http://localhost:${PORT}`);
});
