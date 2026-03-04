// server/src/pty/manager.ts
import * as pty from 'node-pty';
import * as os from 'os';
import * as path from 'path';
import { existsSync } from 'fs';
import { v4 as uuidv4 } from 'uuid';
import { Session } from '../session/types';
import { SessionStore } from '../session/store';

export class PTYManager {
  constructor(private sessionStore: SessionStore) {}

  createSession(shell: string, cwd: string): Session {
    const sessionId = uuidv4();

    // Expand ~ to home directory
    const expandedCwd = cwd.startsWith('~')
      ? path.join(os.homedir(), cwd.slice(1))
      : cwd;

    // Detect available shell (fallback to sh if zsh/bash not found)
    let actualShell = shell;
    if (!existsSync(shell)) {
      // Try common shells
      const shells = ['/bin/zsh', '/bin/bash', '/bin/sh'];
      actualShell = shells.find(s => existsSync(s)) || '/bin/sh';
      console.log(`[PTY] Shell ${shell} not found, using ${actualShell}`);
    }

    console.log(`[PTY] Creating session with shell: ${actualShell}, cwd: ${expandedCwd}`);

    let ptyProcess;
    try {
      // Spawn PTY process
      ptyProcess = pty.spawn(actualShell, [], {
        name: 'xterm-256color',
        cols: 80,
        rows: 24,
        cwd: expandedCwd,
        env: {
          ...process.env,
          TERM: 'xterm-256color',
          HOME: os.homedir(),
          USER: os.userInfo().username,
          SHELL: actualShell
        } as { [key: string]: string }
      });
    } catch (error) {
      console.error('[PTY] Failed to spawn PTY:', error);
      throw error;
    }

    const session: Session = {
      id: sessionId,
      pty: ptyProcess,
      shell: actualShell,
      cwd: expandedCwd,
      createdAt: new Date(),
      lastActivity: new Date()
    };

    this.sessionStore.set(sessionId, session);

    console.log(`[PTY] Created session ${sessionId} with shell ${actualShell}`);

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
