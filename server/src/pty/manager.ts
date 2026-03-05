import * as pty from 'node-pty';
import { v4 as uuidv4 } from 'uuid';
import { Session, appendToBuffer } from '../session/types';
import { SessionStore } from '../session/store';
import { GitService } from '../git/service';
import { CreateSessionRequest } from '../../../shared/types';

export class PTYManager {
  private gitService: GitService;

  constructor(private sessionStore: SessionStore) {
    this.gitService = new GitService();
  }

  async createSession(params: CreateSessionRequest): Promise<Session> {
    const { repoPath, branch, worktreeName } = params;

    // Validate repo
    await this.gitService.validateRepo(repoPath);

    // Detect default branch
    const defaultBranch = await this.gitService.getDefaultBranch(repoPath);

    // Create worktree path
    const worktreePath = `${repoPath}/.worktrees/${worktreeName}`;

    // Create worktree
    await this.gitService.createWorktree(repoPath, worktreePath, branch);

    // Spawn PTY at worktree path
    const sessionId = uuidv4();
    const shell = process.env.SHELL || '/bin/zsh';

    const ptyProcess = pty.spawn(shell, [], {
      name: 'xterm-256color',
      cols: 80,
      rows: 24,
      cwd: worktreePath,
      env: process.env as { [key: string]: string },
    });

    const now = new Date();
    const session: Session = {
      id: sessionId,
      pty: ptyProcess,
      repoPath,
      branch,
      defaultBranch,
      worktreeName,
      worktreePath,
      status: 'active',
      createdAt: now,
      lastActivity: now,
      lastOutputAt: now,
      outputBuffer: [],
      outputBufferSize: 0,
    };

    // Buffer all PTY output for history replay
    ptyProcess.onData((data) => {
      appendToBuffer(session, data);
    });

    this.sessionStore.set(sessionId, session);
    console.log(`[PTY] Created session ${sessionId} for ${worktreeName} (${branch})`);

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

  async killSession(sessionId: string): Promise<void> {
    const session = this.sessionStore.get(sessionId);
    if (session) {
      session.pty.kill();
      await this.gitService.removeWorktree(session.repoPath, session.worktreePath);
      this.sessionStore.delete(sessionId);
      console.log(`[PTY] Killed session ${sessionId}`);
    }
  }

  async killAllSessions(): Promise<void> {
    const sessions = this.sessionStore.getAll();
    for (const session of sessions) {
      session.pty.kill();
      await this.gitService.removeWorktree(session.repoPath, session.worktreePath);
      this.sessionStore.delete(session.id);
    }
    console.log(`[PTY] Killed all ${sessions.length} sessions`);
  }
}
