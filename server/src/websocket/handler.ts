// server/src/websocket/handler.ts
import WebSocket from "ws";
import { PTYManager } from "../pty/manager";
import { WebSocketMessage } from "./types";

export class WebSocketHandler {
  constructor(private ptyManager: PTYManager) {}

  handleConnection(ws: WebSocket): void {
    console.log("[WebSocket] Client connected");

    // Track current session for this connection
    let currentSessionId: string | null = null;

    ws.on("message", (data: string) => {
      try {
        const message: WebSocketMessage = JSON.parse(data.toString());
        this.handleMessage(ws, message, (sessionId) => {
          currentSessionId = sessionId;
        });
      } catch (error) {
        console.error("[WebSocket] Failed to parse message:", error);
        this.sendError(ws, "CONNECTION_ERROR", "Invalid message format", false);
      }
    });

    ws.on("close", () => {
      console.log("[WebSocket] Client disconnected");
      // Note: We don't kill the session on disconnect to allow reconnect
    });

    ws.on("error", (error) => {
      console.error("[WebSocket] Error:", error);
    });
  }

  private handleMessage(
    ws: WebSocket,
    message: WebSocketMessage,
    setCurrentSession: (id: string) => void,
  ): void {
    switch (message.type) {
      case "CREATE_SESSION":
        this.handleCreateSession(ws, message.payload, setCurrentSession);
        break;

      case "RECONNECT_SESSION":
        this.handleReconnectSession(ws, message.payload, setCurrentSession);
        break;

      case "INPUT":
        this.handleInput(message.payload);
        break;

      case "RESIZE":
        this.handleResize(message.payload);
        break;

      case "KILL_SESSION":
        this.handleKillSession(message.payload);
        break;

      default:
        this.sendError(ws, "CONNECTION_ERROR", "Unknown message type", false);
    }
  }

  private handleCreateSession(
    ws: WebSocket,
    payload: { shell: string; cwd: string },
    setCurrentSession: (id: string) => void,
  ): void {
    try {
      const session = this.ptyManager.createSession(payload.shell, payload.cwd);
      setCurrentSession(session.id);

      // Listen to PTY output
      session.pty.onData((data) => {
        this.sendOutput(ws, session.id, data);
      });

      session.pty.onExit(({ exitCode }) => {
        console.log(`[PTY] Session ${session.id} exited with code ${exitCode}`);
        this.ptyManager.killSession(session.id);
      });

      // Send confirmation
      this.sendMessage(ws, "SESSION_CREATED", {
        sessionId: session.id,
        shell: session.shell,
        cwd: session.cwd,
      });
    } catch (error) {
      console.error("[PTY] Failed to create session:", error);
      this.sendError(
        ws,
        "PTY_SPAWN_FAILED",
        "Failed to create terminal session",
        true,
      );
    }
  }

  private handleReconnectSession(
    ws: WebSocket,
    payload: { sessionId: string },
    setCurrentSession: (id: string) => void,
  ): void {
    const session = this.ptyManager.getSession(payload.sessionId);

    if (!session) {
      this.sendError(
        ws,
        "SESSION_NOT_FOUND",
        "Session not found, creating new session",
        true,
      );
      // Create new session as fallback
      this.handleCreateSession(
        ws,
        { shell: "/bin/zsh", cwd: process.env.HOME || "~" },
        setCurrentSession,
      );
      return;
    }

    setCurrentSession(session.id);

    // Reconnect to PTY output
    session.pty.onData((data) => {
      this.sendOutput(ws, session.id, data);
    });

    this.sendMessage(ws, "SESSION_RECONNECTED", {
      sessionId: session.id,
      cwd: session.cwd,
    });

    // Send a newline to trigger the shell to re-print its prompt
    session.pty.write("\n");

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
      payload.rows,
    );
  }

  private handleKillSession(payload: { sessionId: string }): void {
    this.ptyManager.killSession(payload.sessionId);
  }

  private sendMessage(ws: WebSocket, type: string, payload: any): void {
    ws.send(JSON.stringify({ type, payload }));
  }

  private sendOutput(ws: WebSocket, sessionId: string, data: string): void {
    this.sendMessage(ws, "OUTPUT", { sessionId, data });
  }

  private sendError(
    ws: WebSocket,
    code: string,
    message: string,
    recoverable: boolean,
  ): void {
    this.sendMessage(ws, "ERROR", { code, message, recoverable });
  }
}
