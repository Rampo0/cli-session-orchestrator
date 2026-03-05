import WebSocket from 'ws';
import { PTYManager } from '../pty/manager';
import { SessionStore } from '../session/store';
import { WebSocketMessage } from './types';
import { sessionToInfo, getBufferedOutput } from '../session/types';

export class WebSocketHandler {
  private clients: Set<WebSocket> = new Set();

  constructor(
    private ptyManager: PTYManager,
    private sessionStore: SessionStore
  ) {
    // Broadcast status changes to all clients
    this.sessionStore.onStatusChange((sessionId, status) => {
      this.broadcast({
        type: 'SESSION_STATUS',
        payload: { sessionId, status }
      });
    });
  }

  handleConnection(ws: WebSocket): void {
    console.log('[WebSocket] Client connected');
    this.clients.add(ws);

    ws.on('message', (data: string) => {
      try {
        const message: WebSocketMessage = JSON.parse(data.toString());
        this.handleMessage(ws, message);
      } catch (error) {
        console.error('[WebSocket] Failed to parse message:', error);
        this.sendError(ws, 'CONNECTION_ERROR', 'Invalid message format', false);
      }
    });

    ws.on('close', () => {
      console.log('[WebSocket] Client disconnected');
      this.clients.delete(ws);
    });

    ws.on('error', (error) => {
      console.error('[WebSocket] Error:', error);
      this.clients.delete(ws);
    });
  }

  private handleMessage(ws: WebSocket, message: WebSocketMessage): void {
    switch (message.type) {
      case 'RECONNECT_SESSION':
        this.handleReconnectSession(ws, message.payload);
        break;

      case 'INPUT':
        this.handleInput(message.payload);
        break;

      case 'RESIZE':
        this.handleResize(message.payload);
        break;

      case 'KILL_SESSION':
        this.handleKillSession(message.payload);
        break;

      default:
        this.sendError(ws, 'CONNECTION_ERROR', 'Unknown message type', false);
    }
  }

  attachSessionToSocket(ws: WebSocket, sessionId: string): void {
    const session = this.ptyManager.getSession(sessionId);
    if (!session) return;

    // Listen to PTY output
    session.pty.onData((data) => {
      this.sessionStore.updateLastOutput(sessionId);
      this.sendOutput(ws, sessionId, data);
    });

    session.pty.onExit(({ exitCode }) => {
      console.log(`[PTY] Session ${sessionId} exited with code ${exitCode}`);
      this.sessionStore.markDead(sessionId);
    });
  }

  private handleReconnectSession(
    ws: WebSocket,
    payload: { sessionId: string }
  ): void {
    const session = this.ptyManager.getSession(payload.sessionId);

    if (!session) {
      this.sendError(ws, 'SESSION_NOT_FOUND', 'Session not found', true);
      return;
    }

    // Replay buffered output first
    const buffered = getBufferedOutput(session);
    if (buffered) {
      this.sendOutput(ws, session.id, buffered);
    }

    // Reconnect to PTY output
    this.attachSessionToSocket(ws, session.id);

    this.sendMessage(ws, 'SESSION_RECONNECTED', {
      sessionId: session.id,
      ...sessionToInfo(session),
    });

    console.log(`[WebSocket] Reconnected to session ${session.id}`);
  }

  private handleInput(payload: { sessionId: string; data: string }): void {
    this.ptyManager.writeToSession(payload.sessionId, payload.data);
  }

  private handleResize(payload: {
    sessionId: string;
    cols: number;
    rows: number;
  }): void {
    this.ptyManager.resizeSession(
      payload.sessionId,
      payload.cols,
      payload.rows
    );
  }

  private async handleKillSession(payload: { sessionId: string }): Promise<void> {
    await this.ptyManager.killSession(payload.sessionId);
    this.broadcast({
      type: 'SESSIONS_UPDATE',
      payload: { sessions: this.sessionStore.getAllInfo() }
    });
  }

  private broadcast(message: WebSocketMessage): void {
    const data = JSON.stringify(message);
    for (const client of this.clients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(data);
      }
    }
  }

  private sendMessage(ws: WebSocket, type: string, payload: any): void {
    ws.send(JSON.stringify({ type, payload }));
  }

  private sendOutput(ws: WebSocket, sessionId: string, data: string): void {
    this.sendMessage(ws, 'OUTPUT', { sessionId, data });
  }

  private sendError(
    ws: WebSocket,
    code: string,
    message: string,
    recoverable: boolean
  ): void {
    this.sendMessage(ws, 'ERROR', { code, message, recoverable });
  }
}
