// server/src/index.ts
import express from 'express';
import { createServer } from 'http';
import WebSocket from 'ws';
import { SessionStore } from './session/store';
import { PTYManager } from './pty/manager';
import { WebSocketHandler } from './websocket/handler';

const app = express();
const server = createServer(app);
const wss = new WebSocket.Server({
  server,
  verifyClient: (info, callback) => {
    // Security: Only allow localhost connections
    const origin = info.req.headers.origin;
    if (!origin || origin.startsWith('http://localhost')) {
      callback(true);
    } else {
      callback(false, 403, 'Forbidden');
    }
  }
});

// Initialize components
const sessionStore = new SessionStore();
const ptyManager = new PTYManager(sessionStore);
const wsHandler = new WebSocketHandler(ptyManager);

// WebSocket connection handler
wss.on('connection', (ws) => {
  wsHandler.handleConnection(ws);
});

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    sessions: sessionStore.size()
  });
});

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('[Server] Shutting down...');

  // Kill all PTY sessions
  sessionStore.getAll().forEach(session => {
    session.pty.kill();
  });

  server.close(() => {
    console.log('[Server] Server closed');
    process.exit(0);
  });
});

// Start server (localhost only for security)
const PORT = Number(process.env.PORT) || 3000;
server.listen(PORT, '127.0.0.1', () => {
  console.log(`[Server] Running on http://localhost:${PORT}`);
  console.log(`[Server] WebSocket available at ws://localhost:${PORT}`);
});
