// server/src/pty/manager.ts
import * as pty from "node-pty";
import { v4 as uuidv4 } from "uuid";
import { Session } from "../session/types";
import { SessionStore } from "../session/store";

export class PTYManager {
  constructor(private sessionStore: SessionStore) {}

  createSession(shell: string, cwd: string): Session {
    const sessionId = uuidv4();

    // Spawn PTY process
    const ptyProcess = pty.spawn(shell, [], {
      name: "xterm-256color",
      cols: 80,
      rows: 24,
      cwd: cwd,
      env: process.env as { [key: string]: string },
    });

    const session: Session = {
      id: sessionId,
      pty: ptyProcess,
      shell,
      cwd,
      createdAt: new Date(),
      lastActivity: new Date(),
    };

    this.sessionStore.set(sessionId, session);

    console.log(`[PTY] Created session ${sessionId} with shell ${shell}`);

    return session;
  }

  getSession(sessionId: string): Session | undefined {
    return this.sessionStore.get(sessionId);
  }

  writeToSession(sessionId: string, data: string): void {
    const session = this.sessionStore.get(sessionId);
    if (session) {
      session.pty.write(data);
      session.lastActivity = new Date();
    }
  }

  resizeSession(sessionId: string, cols: number, rows: number): void {
    const session = this.sessionStore.get(sessionId);
    if (session) {
      session.pty.resize(cols, rows);
      session.lastActivity = new Date();
    }
  }

  killSession(sessionId: string): void {
    const session = this.sessionStore.get(sessionId);
    if (session) {
      session.pty.kill();
      this.sessionStore.delete(sessionId);
      console.log(`[PTY] Killed session ${sessionId}`);
    }
  }
}
