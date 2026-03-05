import express from 'express';
import cors from 'cors';
import { createServer } from 'http';
import WebSocket from 'ws';
import { SessionStore } from './session/store';
import { PTYManager } from './pty/manager';
import { WebSocketHandler } from './websocket/handler';
import { createSessionRoutes } from './routes/sessions';
import { createDiffRoutes } from './routes/diff';

const app = express();
app.use(cors());
app.use(express.json());

const server = createServer(app);
const wss = new WebSocket.Server({ server });

// Initialize components
const sessionStore = new SessionStore();
const ptyManager = new PTYManager(sessionStore);
const wsHandler = new WebSocketHandler(ptyManager, sessionStore);

// REST API routes
app.use('/api/sessions', createSessionRoutes(ptyManager, sessionStore));
app.use('/api/sessions', createDiffRoutes(sessionStore));

// WebSocket connection handler
wss.on('connection', (ws) => {
  wsHandler.handleConnection(ws);
});

// Health check endpoint
app.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    sessions: sessionStore.size(),
  });
});

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('[Server] Shutting down...');
  sessionStore.getAll().forEach((session) => {
    session.pty.kill();
  });
  sessionStore.destroy();
  server.close(() => {
    console.log('[Server] Server closed');
    process.exit(0);
  });
});

const PORT = Number(process.env.PORT) || 3000;
server.listen(PORT, () => {
  console.log(`[Server] Running on http://localhost:${PORT}`);
});
