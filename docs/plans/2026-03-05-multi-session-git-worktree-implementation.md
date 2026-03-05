# Multi-Session Git Worktree Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Transform the single-session web terminal into a multi-session workspace manager where each session is tied to a git worktree, with a live diff view against the default branch.

**Architecture:** React + Express + WebSocket + node-pty. Add React Router for page navigation, REST API for session CRUD and git diff, and a Git service layer for worktree/diff operations via child_process. WebSocket handles terminal I/O and real-time status broadcasting.

**Tech Stack:** React 18, React Router v6, Zustand, xterm.js v6, Express, WebSocket (ws), node-pty, react-diff-view, child_process (git commands)

---

### Task 1: Update Shared Types

**Files:**
- Modify: `shared/types.ts`

**Step 1: Update the shared types file**

Replace `shared/types.ts` with expanded types that support multi-session and git:

```typescript
// WebSocket message types
export type MessageType =
  | 'CREATE_SESSION'
  | 'RECONNECT_SESSION'
  | 'INPUT'
  | 'RESIZE'
  | 'OUTPUT'
  | 'SESSION_CREATED'
  | 'SESSION_RECONNECTED'
  | 'ERROR'
  | 'KILL_SESSION'
  | 'SESSION_STATUS'
  | 'SESSIONS_UPDATE';

export interface WebSocketMessage {
  type: MessageType;
  payload: any;
}

// Session status
export type SessionStatus = 'active' | 'idle' | 'dead';

// Session info (shared between client and server)
export interface SessionInfo {
  id: string;
  repoPath: string;
  branch: string;
  defaultBranch: string;
  worktreeName: string;
  worktreePath: string;
  status: SessionStatus;
  createdAt: string;
  lastActivity: string;
}

// Create session request
export interface CreateSessionRequest {
  repoPath: string;
  branch: string;
  worktreeName: string;
}

// Git diff types
export type DiffFileStatus = 'A' | 'M' | 'D' | 'R' | 'C';

export interface DiffFile {
  status: DiffFileStatus;
  path: string;
  oldPath?: string; // for renames
}

export interface DiffResult {
  files: DiffFile[];
}

export interface FileDiffResult {
  patch: string;  // unified diff string
  isBinary: boolean;
  isTruncated: boolean;
}

// Error types
export type ErrorCode =
  | 'SESSION_NOT_FOUND'
  | 'PTY_SPAWN_FAILED'
  | 'CONNECTION_ERROR'
  | 'INVALID_REPO'
  | 'WORKTREE_ERROR'
  | 'GIT_ERROR';

export interface ErrorPayload {
  code: ErrorCode;
  message: string;
  recoverable: boolean;
}
```

**Step 2: Commit**

```bash
git add shared/types.ts
git commit -m "feat: expand shared types for multi-session and git diff support"
```

---

### Task 2: Server — Git Service

**Files:**
- Create: `server/src/git/service.ts`

**Step 1: Create the git service**

This service wraps all git CLI operations. Create `server/src/git/service.ts`:

```typescript
import { execFile } from 'child_process';
import { promisify } from 'util';
import * as path from 'path';
import * as fs from 'fs';
import { DiffFile, DiffFileStatus, DiffResult, FileDiffResult } from '../../../shared/types';

const execFileAsync = promisify(execFile);

const MAX_DIFF_LINES = 10000;

export class GitService {
  /**
   * Validate that a path exists and is a git repository.
   */
  async validateRepo(repoPath: string): Promise<void> {
    if (!fs.existsSync(repoPath)) {
      throw new Error(`Path does not exist: ${repoPath}`);
    }

    try {
      await execFileAsync('git', ['-C', repoPath, 'rev-parse', '--git-dir']);
    } catch {
      throw new Error(`Not a git repository: ${repoPath}`);
    }
  }

  /**
   * Detect the default branch (main/master) for the repo.
   * Tries remote HEAD first, then falls back to local main/master.
   */
  async getDefaultBranch(repoPath: string): Promise<string> {
    // Try remote HEAD
    try {
      const { stdout } = await execFileAsync('git', [
        '-C', repoPath, 'symbolic-ref', 'refs/remotes/origin/HEAD'
      ]);
      // Returns something like "refs/remotes/origin/main"
      const ref = stdout.trim();
      return ref.replace('refs/remotes/origin/', '');
    } catch {
      // Fallback: check if main or master exists locally
    }

    try {
      await execFileAsync('git', ['-C', repoPath, 'rev-parse', '--verify', 'main']);
      return 'main';
    } catch {
      // try master
    }

    try {
      await execFileAsync('git', ['-C', repoPath, 'rev-parse', '--verify', 'master']);
      return 'master';
    } catch {
      throw new Error('Could not detect default branch. No main or master branch found.');
    }
  }

  /**
   * Create a git worktree for a new branch.
   * If the branch already exists, checks it out instead.
   */
  async createWorktree(
    repoPath: string,
    worktreePath: string,
    branch: string
  ): Promise<void> {
    // Ensure parent directory exists
    const parentDir = path.dirname(worktreePath);
    if (!fs.existsSync(parentDir)) {
      fs.mkdirSync(parentDir, { recursive: true });
    }

    try {
      // Try creating with new branch
      await execFileAsync('git', [
        '-C', repoPath, 'worktree', 'add', worktreePath, '-b', branch
      ]);
    } catch (err: any) {
      // If branch already exists, try checking it out
      if (err.stderr?.includes('already exists')) {
        try {
          await execFileAsync('git', [
            '-C', repoPath, 'worktree', 'add', worktreePath, branch
          ]);
        } catch (err2: any) {
          throw new Error(`Failed to create worktree: ${err2.stderr || err2.message}`);
        }
      } else {
        throw new Error(`Failed to create worktree: ${err.stderr || err.message}`);
      }
    }
  }

  /**
   * Remove a git worktree.
   */
  async removeWorktree(repoPath: string, worktreePath: string): Promise<void> {
    try {
      await execFileAsync('git', [
        '-C', repoPath, 'worktree', 'remove', worktreePath, '--force'
      ]);
    } catch (err: any) {
      console.warn(`[Git] Failed to remove worktree: ${err.stderr || err.message}`);
    }
  }

  /**
   * Get list of changed files between branch and default branch.
   */
  async getChangedFiles(
    repoPath: string,
    defaultBranch: string,
    branch: string
  ): Promise<DiffResult> {
    try {
      const { stdout } = await execFileAsync('git', [
        '-C', repoPath, 'diff', '--name-status', `${defaultBranch}...${branch}`
      ]);

      const files: DiffFile[] = stdout
        .trim()
        .split('\n')
        .filter((line) => line.length > 0)
        .map((line) => {
          const parts = line.split('\t');
          const status = parts[0].charAt(0) as DiffFileStatus;
          if (status === 'R' || status === 'C') {
            return { status, oldPath: parts[1], path: parts[2] };
          }
          return { status, path: parts[1] };
        });

      return { files };
    } catch {
      return { files: [] };
    }
  }

  /**
   * Get unified diff for a specific file.
   */
  async getFileDiff(
    repoPath: string,
    defaultBranch: string,
    branch: string,
    filePath: string
  ): Promise<FileDiffResult> {
    try {
      const { stdout } = await execFileAsync('git', [
        '-C', repoPath, 'diff', `${defaultBranch}...${branch}`, '--', filePath
      ]);

      // Check for binary
      if (stdout.includes('Binary files')) {
        return { patch: '', isBinary: true, isTruncated: false };
      }

      // Truncate large diffs
      const lines = stdout.split('\n');
      if (lines.length > MAX_DIFF_LINES) {
        return {
          patch: lines.slice(0, MAX_DIFF_LINES).join('\n'),
          isBinary: false,
          isTruncated: true
        };
      }

      return { patch: stdout, isBinary: false, isTruncated: false };
    } catch {
      return { patch: '', isBinary: false, isTruncated: false };
    }
  }
}
```

**Step 2: Commit**

```bash
git add server/src/git/service.ts
git commit -m "feat: add git service for worktree and diff operations"
```

---

### Task 3: Server — Expand Session Model and Store

**Files:**
- Modify: `server/src/session/types.ts`
- Modify: `server/src/session/store.ts`

**Step 1: Update session types**

Replace `server/src/session/types.ts`:

```typescript
import * as pty from 'node-pty';
import { SessionStatus, SessionInfo } from '../../../shared/types';

export interface Session {
  id: string;
  pty: pty.IPty;
  repoPath: string;
  branch: string;
  defaultBranch: string;
  worktreeName: string;
  worktreePath: string;
  status: SessionStatus;
  createdAt: Date;
  lastActivity: Date;
  lastOutputAt: Date;
}

const IDLE_THRESHOLD_MS = 5000;

export function sessionToInfo(session: Session): SessionInfo {
  return {
    id: session.id,
    repoPath: session.repoPath,
    branch: session.branch,
    defaultBranch: session.defaultBranch,
    worktreeName: session.worktreeName,
    worktreePath: session.worktreePath,
    status: session.status,
    createdAt: session.createdAt.toISOString(),
    lastActivity: session.lastActivity.toISOString(),
  };
}

export function computeStatus(session: Session): SessionStatus {
  if (session.status === 'dead') return 'dead';
  if (Date.now() - session.lastOutputAt.getTime() > IDLE_THRESHOLD_MS) return 'idle';
  return 'active';
}
```

**Step 2: Update session store**

Replace `server/src/session/store.ts`:

```typescript
import { Session, sessionToInfo, computeStatus } from './types';
import { SessionInfo, SessionStatus } from '../../../shared/types';

type StatusChangeCallback = (sessionId: string, status: SessionStatus) => void;

export class SessionStore {
  private sessions: Map<string, Session> = new Map();
  private statusCallbacks: StatusChangeCallback[] = [];
  private statusInterval: NodeJS.Timeout | null = null;

  constructor() {
    // Poll status changes every 2 seconds
    this.statusInterval = setInterval(() => this.checkStatusChanges(), 2000);
  }

  set(sessionId: string, session: Session): void {
    this.sessions.set(sessionId, session);
  }

  get(sessionId: string): Session | undefined {
    return this.sessions.get(sessionId);
  }

  delete(sessionId: string): boolean {
    return this.sessions.delete(sessionId);
  }

  size(): number {
    return this.sessions.size;
  }

  getAll(): Session[] {
    return Array.from(this.sessions.values());
  }

  getAllInfo(): SessionInfo[] {
    return this.getAll().map((s) => {
      s.status = computeStatus(s);
      return sessionToInfo(s);
    });
  }

  onStatusChange(callback: StatusChangeCallback): void {
    this.statusCallbacks.push(callback);
  }

  updateLastOutput(sessionId: string): void {
    const session = this.sessions.get(sessionId);
    if (session) {
      session.lastOutputAt = new Date();
      session.lastActivity = new Date();
    }
  }

  markDead(sessionId: string): void {
    const session = this.sessions.get(sessionId);
    if (session) {
      session.status = 'dead';
      this.notifyStatusChange(sessionId, 'dead');
    }
  }

  private checkStatusChanges(): void {
    for (const session of this.sessions.values()) {
      const newStatus = computeStatus(session);
      if (newStatus !== session.status) {
        session.status = newStatus;
        this.notifyStatusChange(session.id, newStatus);
      }
    }
  }

  private notifyStatusChange(sessionId: string, status: SessionStatus): void {
    this.statusCallbacks.forEach((cb) => cb(sessionId, status));
  }

  destroy(): void {
    if (this.statusInterval) {
      clearInterval(this.statusInterval);
    }
  }
}
```

**Step 3: Commit**

```bash
git add server/src/session/types.ts server/src/session/store.ts
git commit -m "feat: expand session model with git worktree fields and status tracking"
```

---

### Task 4: Server — Update PTY Manager

**Files:**
- Modify: `server/src/pty/manager.ts`

**Step 1: Update PTY manager to work with git sessions**

Replace `server/src/pty/manager.ts`:

```typescript
import * as pty from 'node-pty';
import { v4 as uuidv4 } from 'uuid';
import { Session } from '../session/types';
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
    };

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
```

**Step 2: Commit**

```bash
git add server/src/pty/manager.ts
git commit -m "feat: update PTY manager with git worktree creation and cleanup"
```

---

### Task 5: Server — REST API Routes

**Files:**
- Create: `server/src/routes/sessions.ts`
- Create: `server/src/routes/diff.ts`

**Step 1: Create session routes**

Create `server/src/routes/sessions.ts`:

```typescript
import { Router, Request, Response } from 'express';
import { PTYManager } from '../pty/manager';
import { SessionStore } from '../session/store';
import { sessionToInfo } from '../session/types';

export function createSessionRoutes(
  ptyManager: PTYManager,
  sessionStore: SessionStore
): Router {
  const router = Router();

  // List all sessions
  router.get('/', (_req: Request, res: Response) => {
    const sessions = sessionStore.getAllInfo();
    res.json(sessions);
  });

  // Get single session
  router.get('/:id', (req: Request, res: Response) => {
    const session = sessionStore.get(req.params.id);
    if (!session) {
      res.status(404).json({ error: 'Session not found' });
      return;
    }
    res.json(sessionToInfo(session));
  });

  // Create session
  router.post('/', async (req: Request, res: Response) => {
    try {
      const { repoPath, branch, worktreeName } = req.body;

      if (!repoPath || !branch || !worktreeName) {
        res.status(400).json({ error: 'repoPath, branch, and worktreeName are required' });
        return;
      }

      const session = await ptyManager.createSession({ repoPath, branch, worktreeName });
      res.status(201).json(sessionToInfo(session));
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  });

  // Delete single session
  router.delete('/:id', async (req: Request, res: Response) => {
    const session = sessionStore.get(req.params.id);
    if (!session) {
      res.status(404).json({ error: 'Session not found' });
      return;
    }
    await ptyManager.killSession(req.params.id);
    res.json({ success: true });
  });

  // Delete all sessions
  router.delete('/', async (_req: Request, res: Response) => {
    await ptyManager.killAllSessions();
    res.json({ success: true });
  });

  return router;
}
```

**Step 2: Create diff routes**

Create `server/src/routes/diff.ts`:

```typescript
import { Router, Request, Response } from 'express';
import { SessionStore } from '../session/store';
import { GitService } from '../git/service';

export function createDiffRoutes(sessionStore: SessionStore): Router {
  const router = Router();
  const gitService = new GitService();

  // Get changed files for a session
  router.get('/:id/diff', async (req: Request, res: Response) => {
    const session = sessionStore.get(req.params.id);
    if (!session) {
      res.status(404).json({ error: 'Session not found' });
      return;
    }

    try {
      const result = await gitService.getChangedFiles(
        session.repoPath,
        session.defaultBranch,
        session.branch
      );
      res.json(result);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Get diff for a specific file
  router.get('/:id/diff/*', async (req: Request, res: Response) => {
    const session = sessionStore.get(req.params.id);
    if (!session) {
      res.status(404).json({ error: 'Session not found' });
      return;
    }

    // Extract file path from the wildcard param
    const filePath = req.params[0];
    if (!filePath) {
      res.status(400).json({ error: 'File path is required' });
      return;
    }

    try {
      const result = await gitService.getFileDiff(
        session.repoPath,
        session.defaultBranch,
        session.branch,
        filePath
      );
      res.json(result);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  return router;
}
```

**Step 3: Commit**

```bash
git add server/src/routes/sessions.ts server/src/routes/diff.ts
git commit -m "feat: add REST API routes for session CRUD and git diff"
```

---

### Task 6: Server — Update WebSocket Handler

**Files:**
- Modify: `server/src/websocket/handler.ts`
- Modify: `server/src/websocket/types.ts`

**Step 1: Update WebSocket types**

Replace `server/src/websocket/types.ts`:

```typescript
import { WebSocketMessage } from '../../../shared/types';

export type { WebSocketMessage };
```

**Step 2: Update WebSocket handler**

Replace `server/src/websocket/handler.ts`:

```typescript
import WebSocket from 'ws';
import { PTYManager } from '../pty/manager';
import { SessionStore } from '../session/store';
import { WebSocketMessage } from './types';
import { sessionToInfo } from '../session/types';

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

    // Reconnect to PTY output
    this.attachSessionToSocket(ws, session.id);

    this.sendMessage(ws, 'SESSION_RECONNECTED', {
      sessionId: session.id,
      ...sessionToInfo(session),
    });

    // Trigger prompt
    session.pty.write('\n');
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
```

**Step 3: Commit**

```bash
git add server/src/websocket/handler.ts server/src/websocket/types.ts
git commit -m "feat: update WebSocket handler with status broadcasting and multi-session support"
```

---

### Task 7: Server — Update Entry Point

**Files:**
- Modify: `server/src/index.ts`

**Step 1: Update server entry point with REST routes and updated wiring**

Replace `server/src/index.ts`:

```typescript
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
```

**Step 2: Install cors dependency**

```bash
cd server && npm install cors && npm install -D @types/cors && cd ..
```

**Step 3: Commit**

```bash
git add server/src/index.ts server/package.json server/package-lock.json
git commit -m "feat: wire up REST API routes and cors in server entry point"
```

---

### Task 8: Client — Install Dependencies

**Files:**
- Modify: `client/package.json`

**Step 1: Install new client dependencies**

```bash
cd client && npm install react-router-dom react-diff-view unidiff && npm install -D @types/react-router-dom && cd ..
```

Note: `react-diff-view` provides the diff viewer component. `unidiff` parses unified diff strings into the format `react-diff-view` expects.

**Step 2: Commit**

```bash
git add client/package.json client/package-lock.json package-lock.json
git commit -m "feat: add react-router-dom and react-diff-view dependencies"
```

---

### Task 9: Client — API Client

**Files:**
- Create: `client/src/api/sessions.ts`

**Step 1: Create the API client for REST endpoints**

```typescript
import { SessionInfo, CreateSessionRequest, DiffResult, FileDiffResult } from '../../../shared/types';

const API_BASE = 'http://localhost:3000/api';

export async function fetchSessions(): Promise<SessionInfo[]> {
  const res = await fetch(`${API_BASE}/sessions`);
  if (!res.ok) throw new Error('Failed to fetch sessions');
  return res.json();
}

export async function fetchSession(id: string): Promise<SessionInfo> {
  const res = await fetch(`${API_BASE}/sessions/${id}`);
  if (!res.ok) throw new Error('Failed to fetch session');
  return res.json();
}

export async function createSession(params: CreateSessionRequest): Promise<SessionInfo> {
  const res = await fetch(`${API_BASE}/sessions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  if (!res.ok) {
    const data = await res.json();
    throw new Error(data.error || 'Failed to create session');
  }
  return res.json();
}

export async function deleteSession(id: string): Promise<void> {
  const res = await fetch(`${API_BASE}/sessions/${id}`, { method: 'DELETE' });
  if (!res.ok) throw new Error('Failed to delete session');
}

export async function deleteAllSessions(): Promise<void> {
  const res = await fetch(`${API_BASE}/sessions`, { method: 'DELETE' });
  if (!res.ok) throw new Error('Failed to delete sessions');
}

export async function fetchDiffFiles(sessionId: string): Promise<DiffResult> {
  const res = await fetch(`${API_BASE}/sessions/${sessionId}/diff`);
  if (!res.ok) throw new Error('Failed to fetch diff');
  return res.json();
}

export async function fetchFileDiff(sessionId: string, filePath: string): Promise<FileDiffResult> {
  const res = await fetch(`${API_BASE}/sessions/${sessionId}/diff/${encodeURIComponent(filePath)}`);
  if (!res.ok) throw new Error('Failed to fetch file diff');
  return res.json();
}
```

**Step 2: Commit**

```bash
git add client/src/api/sessions.ts
git commit -m "feat: add API client for session CRUD and git diff endpoints"
```

---

### Task 10: Client — Zustand Store Redesign

**Files:**
- Modify: `client/src/store/sessionStore.ts`

**Step 1: Replace session store with multi-session support**

Replace `client/src/store/sessionStore.ts`:

```typescript
import { create } from 'zustand';
import { SessionInfo } from '../../../shared/types';
import * as api from '../api/sessions';

interface SessionState {
  sessions: SessionInfo[];
  loading: boolean;
  error: string | null;

  fetchSessions: () => Promise<void>;
  createSession: (repoPath: string, branch: string, worktreeName: string) => Promise<SessionInfo>;
  deleteSession: (id: string) => Promise<void>;
  deleteAllSessions: () => Promise<void>;
  updateSessionStatus: (sessionId: string, status: string) => void;
  setSessions: (sessions: SessionInfo[]) => void;
  clearError: () => void;
}

export const useSessionStore = create<SessionState>((set, get) => ({
  sessions: [],
  loading: false,
  error: null,

  fetchSessions: async () => {
    set({ loading: true, error: null });
    try {
      const sessions = await api.fetchSessions();
      set({ sessions, loading: false });
    } catch (err: any) {
      set({ error: err.message, loading: false });
    }
  },

  createSession: async (repoPath, branch, worktreeName) => {
    set({ loading: true, error: null });
    try {
      const session = await api.createSession({ repoPath, branch, worktreeName });
      set((state) => ({
        sessions: [...state.sessions, session],
        loading: false,
      }));
      return session;
    } catch (err: any) {
      set({ error: err.message, loading: false });
      throw err;
    }
  },

  deleteSession: async (id) => {
    try {
      await api.deleteSession(id);
      set((state) => ({
        sessions: state.sessions.filter((s) => s.id !== id),
      }));
    } catch (err: any) {
      set({ error: err.message });
    }
  },

  deleteAllSessions: async () => {
    try {
      await api.deleteAllSessions();
      set({ sessions: [] });
    } catch (err: any) {
      set({ error: err.message });
    }
  },

  updateSessionStatus: (sessionId, status) => {
    set((state) => ({
      sessions: state.sessions.map((s) =>
        s.id === sessionId ? { ...s, status: status as SessionInfo['status'] } : s
      ),
    }));
  },

  setSessions: (sessions) => set({ sessions }),
  clearError: () => set({ error: null }),
}));
```

**Step 2: Commit**

```bash
git add client/src/store/sessionStore.ts
git commit -m "feat: redesign zustand store for multi-session management"
```

---

### Task 11: Client — Router Setup

**Files:**
- Modify: `client/src/main.tsx`
- Modify: `client/src/App.tsx`
- Create: `client/src/pages/SessionListPage.tsx` (placeholder)
- Create: `client/src/pages/SessionDetailPage.tsx` (placeholder)

**Step 1: Update main.tsx with router**

Replace `client/src/main.tsx`:

```tsx
import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>
);
```

**Step 2: Replace App.tsx with router**

Replace `client/src/App.tsx`:

```tsx
import { Routes, Route } from 'react-router-dom';
import { SessionListPage } from './pages/SessionListPage';
import { SessionDetailPage } from './pages/SessionDetailPage';

function App() {
  return (
    <Routes>
      <Route path="/" element={<SessionListPage />} />
      <Route path="/session/:id" element={<SessionDetailPage />} />
    </Routes>
  );
}

export default App;
```

**Step 3: Create placeholder pages**

Create `client/src/pages/SessionListPage.tsx`:

```tsx
export function SessionListPage() {
  return <div>Session List Page — TODO</div>;
}
```

Create `client/src/pages/SessionDetailPage.tsx`:

```tsx
export function SessionDetailPage() {
  return <div>Session Detail Page — TODO</div>;
}
```

**Step 4: Verify the app builds**

```bash
cd client && npx tsc --noEmit && cd ..
```

Expected: No errors (or only warnings).

**Step 5: Commit**

```bash
git add client/src/main.tsx client/src/App.tsx client/src/pages/SessionListPage.tsx client/src/pages/SessionDetailPage.tsx
git commit -m "feat: add React Router with session list and detail page routes"
```

---

### Task 12: Client — Create Session Modal

**Files:**
- Create: `client/src/components/CreateSessionModal.tsx`

**Step 1: Build the create session modal component**

```tsx
import { useState, FormEvent } from 'react';

interface CreateSessionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (repoPath: string, branch: string, worktreeName: string) => Promise<void>;
}

export function CreateSessionModal({ isOpen, onClose, onSubmit }: CreateSessionModalProps) {
  const [repoPath, setRepoPath] = useState('');
  const [branch, setBranch] = useState('');
  const [worktreeName, setWorktreeName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Auto-generate worktree name from branch
  const handleBranchChange = (value: string) => {
    setBranch(value);
    // "feature/multi-session" -> "multi-session"
    const autoName = value.split('/').pop() || value;
    setWorktreeName(autoName);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      await onSubmit(repoPath, branch, worktreeName);
      setRepoPath('');
      setBranch('');
      setWorktreeName('');
      onClose();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div style={{
      position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.6)',
      display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000,
    }} onClick={onClose}>
      <div style={{
        backgroundColor: '#2d2d2d', borderRadius: '8px', padding: '24px',
        width: '480px', maxWidth: '90vw',
      }} onClick={(e) => e.stopPropagation()}>
        <h2 style={{ margin: '0 0 16px', fontSize: '18px' }}>New Session</h2>

        <form onSubmit={handleSubmit}>
          <div style={{ marginBottom: '12px' }}>
            <label style={{ display: 'block', marginBottom: '4px', fontSize: '13px', color: '#aaa' }}>
              Repository Path
            </label>
            <input
              type="text"
              value={repoPath}
              onChange={(e) => setRepoPath(e.target.value)}
              placeholder="/path/to/repository"
              required
              style={{
                width: '100%', padding: '8px 12px', backgroundColor: '#1e1e1e',
                border: '1px solid #3d3d3d', borderRadius: '4px', color: '#fff',
                fontSize: '14px', outline: 'none',
              }}
            />
          </div>

          <div style={{ marginBottom: '12px' }}>
            <label style={{ display: 'block', marginBottom: '4px', fontSize: '13px', color: '#aaa' }}>
              Branch Name
            </label>
            <input
              type="text"
              value={branch}
              onChange={(e) => handleBranchChange(e.target.value)}
              placeholder="feature/my-feature"
              required
              style={{
                width: '100%', padding: '8px 12px', backgroundColor: '#1e1e1e',
                border: '1px solid #3d3d3d', borderRadius: '4px', color: '#fff',
                fontSize: '14px', outline: 'none',
              }}
            />
          </div>

          <div style={{ marginBottom: '16px' }}>
            <label style={{ display: 'block', marginBottom: '4px', fontSize: '13px', color: '#aaa' }}>
              Worktree Name
            </label>
            <input
              type="text"
              value={worktreeName}
              onChange={(e) => setWorktreeName(e.target.value)}
              placeholder="my-feature"
              required
              style={{
                width: '100%', padding: '8px 12px', backgroundColor: '#1e1e1e',
                border: '1px solid #3d3d3d', borderRadius: '4px', color: '#fff',
                fontSize: '14px', outline: 'none',
              }}
            />
          </div>

          {error && (
            <div style={{
              marginBottom: '12px', padding: '8px 12px', backgroundColor: 'rgba(244,67,54,0.15)',
              border: '1px solid #f44336', borderRadius: '4px', color: '#f44336', fontSize: '13px',
            }}>
              {error}
            </div>
          )}

          <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
            <button
              type="button"
              onClick={onClose}
              style={{
                padding: '8px 16px', backgroundColor: 'transparent',
                border: '1px solid #3d3d3d', borderRadius: '4px', color: '#aaa',
                cursor: 'pointer', fontSize: '14px',
              }}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              style={{
                padding: '8px 16px', backgroundColor: '#4caf50',
                border: 'none', borderRadius: '4px', color: '#fff',
                cursor: submitting ? 'not-allowed' : 'pointer', fontSize: '14px',
                opacity: submitting ? 0.6 : 1,
              }}
            >
              {submitting ? 'Creating...' : 'Create Session'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
```

**Step 2: Commit**

```bash
git add client/src/components/CreateSessionModal.tsx
git commit -m "feat: add create session modal component"
```

---

### Task 13: Client — Session Card Component

**Files:**
- Create: `client/src/components/SessionCard.tsx`

**Step 1: Build the session card component**

```tsx
import { SessionInfo } from '../../../shared/types';

interface SessionCardProps {
  session: SessionInfo;
  onOpen: (id: string) => void;
  onDelete: (id: string) => void;
}

const statusColors: Record<string, string> = {
  active: '#4caf50',
  idle: '#ff9800',
  dead: '#888',
};

const statusLabels: Record<string, string> = {
  active: 'Active',
  idle: 'Idle',
  dead: 'Dead',
};

function timeAgo(dateStr: string): string {
  const seconds = Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000);
  if (seconds < 60) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

export function SessionCard({ session, onOpen, onDelete }: SessionCardProps) {
  return (
    <div style={{
      backgroundColor: '#2d2d2d', borderRadius: '8px', padding: '16px',
      border: '1px solid #3d3d3d', display: 'flex', flexDirection: 'column',
      gap: '12px', transition: 'border-color 0.2s',
    }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 600 }}>
          {session.worktreeName}
        </h3>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <div style={{
            width: '8px', height: '8px', borderRadius: '50%',
            backgroundColor: statusColors[session.status] || '#888',
          }} />
          <span style={{ fontSize: '12px', color: statusColors[session.status] || '#888' }}>
            {statusLabels[session.status] || session.status}
          </span>
        </div>
      </div>

      {/* Info */}
      <div style={{ fontSize: '13px', color: '#aaa', display: 'flex', flexDirection: 'column', gap: '4px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <span style={{ color: '#888' }}>branch:</span>
          <span style={{ color: '#64b5f6' }}>{session.branch}</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }} title={session.repoPath}>
          <span style={{ color: '#888' }}>repo:</span>
          <span style={{
            overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '200px',
          }}>
            {session.repoPath}
          </span>
        </div>
        <div style={{ color: '#666', fontSize: '12px' }}>
          Created {timeAgo(session.createdAt)}
        </div>
      </div>

      {/* Actions */}
      <div style={{ display: 'flex', gap: '8px', marginTop: 'auto' }}>
        <button
          onClick={() => onOpen(session.id)}
          style={{
            flex: 1, padding: '8px', backgroundColor: '#1e88e5',
            border: 'none', borderRadius: '4px', color: '#fff',
            cursor: 'pointer', fontSize: '13px',
          }}
        >
          Open
        </button>
        <button
          onClick={() => onDelete(session.id)}
          style={{
            padding: '8px 12px', backgroundColor: 'transparent',
            border: '1px solid #3d3d3d', borderRadius: '4px', color: '#f44336',
            cursor: 'pointer', fontSize: '13px',
          }}
        >
          Delete
        </button>
      </div>
    </div>
  );
}
```

**Step 2: Commit**

```bash
git add client/src/components/SessionCard.tsx
git commit -m "feat: add session card component with status indicators"
```

---

### Task 14: Client — Session List Page

**Files:**
- Modify: `client/src/pages/SessionListPage.tsx`

**Step 1: Implement the session list page**

Replace `client/src/pages/SessionListPage.tsx`:

```tsx
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSessionStore } from '../store/sessionStore';
import { useWebSocket } from '../hooks/useWebSocket';
import { SessionCard } from '../components/SessionCard';
import { CreateSessionModal } from '../components/CreateSessionModal';
import { WebSocketMessage } from '../../../shared/types';

export function SessionListPage() {
  const navigate = useNavigate();
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showDeleteAllConfirm, setShowDeleteAllConfirm] = useState(false);
  const {
    sessions, loading, error,
    fetchSessions, createSession, deleteSession, deleteAllSessions,
    updateSessionStatus, clearError,
  } = useSessionStore();

  const { onMessage } = useWebSocket('ws://localhost:3000');

  // Fetch sessions on mount
  useEffect(() => {
    fetchSessions();
  }, [fetchSessions]);

  // Listen for real-time status updates
  useEffect(() => {
    const cleanup = onMessage((message: WebSocketMessage) => {
      if (message.type === 'SESSION_STATUS') {
        updateSessionStatus(message.payload.sessionId, message.payload.status);
      }
      if (message.type === 'SESSIONS_UPDATE') {
        fetchSessions();
      }
    });
    return cleanup;
  }, [onMessage, updateSessionStatus, fetchSessions]);

  const handleCreate = async (repoPath: string, branch: string, worktreeName: string) => {
    const session = await createSession(repoPath, branch, worktreeName);
    navigate(`/session/${session.id}`);
  };

  const handleDelete = async (id: string) => {
    if (confirm('Delete this session? This will remove the worktree.')) {
      await deleteSession(id);
    }
  };

  const handleDeleteAll = async () => {
    await deleteAllSessions();
    setShowDeleteAllConfirm(false);
  };

  return (
    <div style={{ height: '100vh', display: 'flex', flexDirection: 'column' }}>
      {/* Header */}
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '16px 24px', borderBottom: '1px solid #3d3d3d', backgroundColor: '#252525',
      }}>
        <h1 style={{ margin: 0, fontSize: '20px', fontWeight: 600 }}>CLI Sessions</h1>
        <div style={{ display: 'flex', gap: '8px' }}>
          {sessions.length > 0 && (
            <button
              onClick={() => setShowDeleteAllConfirm(true)}
              style={{
                padding: '8px 16px', backgroundColor: 'transparent',
                border: '1px solid #f44336', borderRadius: '4px',
                color: '#f44336', cursor: 'pointer', fontSize: '13px',
              }}
            >
              Delete All
            </button>
          )}
          <button
            onClick={() => setShowCreateModal(true)}
            style={{
              padding: '8px 16px', backgroundColor: '#4caf50',
              border: 'none', borderRadius: '4px', color: '#fff',
              cursor: 'pointer', fontSize: '13px',
            }}
          >
            + New Session
          </button>
        </div>
      </div>

      {/* Error banner */}
      {error && (
        <div style={{
          padding: '8px 24px', backgroundColor: 'rgba(244,67,54,0.15)',
          color: '#f44336', fontSize: '13px', display: 'flex',
          justifyContent: 'space-between', alignItems: 'center',
        }}>
          <span>{error}</span>
          <button onClick={clearError} style={{
            background: 'none', border: 'none', color: '#f44336',
            cursor: 'pointer', fontSize: '16px',
          }}>x</button>
        </div>
      )}

      {/* Content */}
      <div style={{ flex: 1, overflow: 'auto', padding: '24px' }}>
        {loading && sessions.length === 0 ? (
          <div style={{ textAlign: 'center', color: '#888', padding: '48px' }}>
            Loading sessions...
          </div>
        ) : sessions.length === 0 ? (
          <div style={{ textAlign: 'center', color: '#888', padding: '48px' }}>
            <p style={{ fontSize: '16px', marginBottom: '8px' }}>No sessions yet</p>
            <p style={{ fontSize: '13px' }}>Create a new session to get started</p>
          </div>
        ) : (
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))',
            gap: '16px',
          }}>
            {sessions.map((session) => (
              <SessionCard
                key={session.id}
                session={session}
                onOpen={(id) => navigate(`/session/${id}`)}
                onDelete={handleDelete}
              />
            ))}
          </div>
        )}
      </div>

      {/* Create Modal */}
      <CreateSessionModal
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        onSubmit={handleCreate}
      />

      {/* Delete All Confirmation */}
      {showDeleteAllConfirm && (
        <div style={{
          position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.6)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000,
        }}>
          <div style={{
            backgroundColor: '#2d2d2d', borderRadius: '8px', padding: '24px',
            width: '400px',
          }}>
            <h3 style={{ margin: '0 0 12px' }}>Delete All Sessions?</h3>
            <p style={{ color: '#aaa', fontSize: '14px', marginBottom: '16px' }}>
              This will remove all worktrees and kill all terminal processes. This cannot be undone.
            </p>
            <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
              <button
                onClick={() => setShowDeleteAllConfirm(false)}
                style={{
                  padding: '8px 16px', backgroundColor: 'transparent',
                  border: '1px solid #3d3d3d', borderRadius: '4px', color: '#aaa', cursor: 'pointer',
                }}
              >
                Cancel
              </button>
              <button
                onClick={handleDeleteAll}
                style={{
                  padding: '8px 16px', backgroundColor: '#f44336',
                  border: 'none', borderRadius: '4px', color: '#fff', cursor: 'pointer',
                }}
              >
                Delete All
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
```

**Step 2: Commit**

```bash
git add client/src/pages/SessionListPage.tsx
git commit -m "feat: implement session list page with card grid and create modal"
```

---

### Task 15: Client — Split Pane Component

**Files:**
- Create: `client/src/components/SplitPane.tsx`

**Step 1: Build draggable split pane**

```tsx
import { useState, useRef, useCallback, ReactNode } from 'react';

interface SplitPaneProps {
  left: ReactNode;
  right: ReactNode;
  defaultSplit?: number; // percentage, 0-100
}

export function SplitPane({ left, right, defaultSplit = 50 }: SplitPaneProps) {
  const [splitPercent, setSplitPercent] = useState(defaultSplit);
  const containerRef = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);

  const onMouseDown = useCallback(() => {
    dragging.current = true;
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';

    const onMouseMove = (e: MouseEvent) => {
      if (!dragging.current || !containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const percent = ((e.clientX - rect.left) / rect.width) * 100;
      setSplitPercent(Math.min(Math.max(percent, 20), 80));
    };

    const onMouseUp = () => {
      dragging.current = false;
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  }, []);

  return (
    <div ref={containerRef} style={{ display: 'flex', width: '100%', height: '100%' }}>
      <div style={{ width: `${splitPercent}%`, overflow: 'hidden' }}>
        {left}
      </div>
      <div
        onMouseDown={onMouseDown}
        style={{
          width: '4px', cursor: 'col-resize', backgroundColor: '#3d3d3d',
          flexShrink: 0, transition: 'background-color 0.2s',
        }}
        onMouseEnter={(e) => { (e.target as HTMLElement).style.backgroundColor = '#5d5d5d'; }}
        onMouseLeave={(e) => { if (!dragging.current) (e.target as HTMLElement).style.backgroundColor = '#3d3d3d'; }}
      />
      <div style={{ flex: 1, overflow: 'hidden' }}>
        {right}
      </div>
    </div>
  );
}
```

**Step 2: Commit**

```bash
git add client/src/components/SplitPane.tsx
git commit -m "feat: add draggable split pane component"
```

---

### Task 16: Client — Diff File List Component

**Files:**
- Create: `client/src/components/DiffFileList.tsx`

**Step 1: Build the diff file list**

```tsx
import { DiffFile } from '../../../shared/types';

interface DiffFileListProps {
  files: DiffFile[];
  selectedFile: string | null;
  onSelectFile: (path: string) => void;
}

const statusColors: Record<string, string> = {
  A: '#4caf50',
  M: '#ff9800',
  D: '#f44336',
  R: '#64b5f6',
  C: '#64b5f6',
};

const statusLabels: Record<string, string> = {
  A: 'Added',
  M: 'Modified',
  D: 'Deleted',
  R: 'Renamed',
  C: 'Copied',
};

export function DiffFileList({ files, selectedFile, onSelectFile }: DiffFileListProps) {
  const copyPath = (path: string, e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard.writeText(path);
  };

  if (files.length === 0) {
    return (
      <div style={{ padding: '24px', textAlign: 'center', color: '#888' }}>
        No changes detected
      </div>
    );
  }

  return (
    <div style={{ overflow: 'auto' }}>
      {files.map((file) => (
        <div
          key={file.path}
          onClick={() => onSelectFile(file.path)}
          style={{
            display: 'flex', alignItems: 'center', gap: '8px',
            padding: '6px 12px', cursor: 'pointer',
            backgroundColor: selectedFile === file.path ? '#3d3d3d' : 'transparent',
            borderLeft: selectedFile === file.path ? '2px solid #1e88e5' : '2px solid transparent',
          }}
        >
          <span
            title={statusLabels[file.status]}
            style={{
              fontSize: '11px', fontWeight: 700, color: statusColors[file.status] || '#888',
              width: '16px', textAlign: 'center', flexShrink: 0,
            }}
          >
            {file.status}
          </span>
          <span style={{
            fontSize: '13px', overflow: 'hidden', textOverflow: 'ellipsis',
            whiteSpace: 'nowrap', flex: 1,
          }}>
            {file.path}
          </span>
          <button
            onClick={(e) => copyPath(file.path, e)}
            title="Copy file path"
            style={{
              background: 'none', border: 'none', color: '#888', cursor: 'pointer',
              padding: '2px 4px', fontSize: '12px', flexShrink: 0, opacity: 0.6,
            }}
            onMouseEnter={(e) => { (e.target as HTMLElement).style.opacity = '1'; }}
            onMouseLeave={(e) => { (e.target as HTMLElement).style.opacity = '0.6'; }}
          >
            copy
          </button>
        </div>
      ))}
    </div>
  );
}
```

**Step 2: Commit**

```bash
git add client/src/components/DiffFileList.tsx
git commit -m "feat: add diff file list component with copy path support"
```

---

### Task 17: Client — Diff Viewer Component

**Files:**
- Create: `client/src/components/DiffViewer.tsx`

**Step 1: Build the diff viewer with unified/side-by-side toggle**

Note: We use a simple custom renderer instead of `react-diff-view` to avoid heavy dependencies. Parse the unified diff and render it directly.

```tsx
import { useState } from 'react';
import { FileDiffResult } from '../../../shared/types';

interface DiffViewerProps {
  diff: FileDiffResult | null;
  loading: boolean;
}

interface DiffLine {
  type: 'add' | 'remove' | 'context' | 'header';
  content: string;
  oldLineNo?: number;
  newLineNo?: number;
}

function parseDiff(patch: string): DiffLine[] {
  if (!patch) return [];
  const lines = patch.split('\n');
  const result: DiffLine[] = [];
  let oldLine = 0;
  let newLine = 0;

  for (const line of lines) {
    if (line.startsWith('@@')) {
      const match = line.match(/@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/);
      if (match) {
        oldLine = parseInt(match[1], 10);
        newLine = parseInt(match[2], 10);
      }
      result.push({ type: 'header', content: line });
    } else if (line.startsWith('+') && !line.startsWith('+++')) {
      result.push({ type: 'add', content: line.slice(1), newLineNo: newLine });
      newLine++;
    } else if (line.startsWith('-') && !line.startsWith('---')) {
      result.push({ type: 'remove', content: line.slice(1), oldLineNo: oldLine });
      oldLine++;
    } else if (line.startsWith('diff ') || line.startsWith('index ') || line.startsWith('---') || line.startsWith('+++')) {
      // skip diff headers
    } else {
      result.push({ type: 'context', content: line.startsWith(' ') ? line.slice(1) : line, oldLineNo: oldLine, newLineNo: newLine });
      oldLine++;
      newLine++;
    }
  }
  return result;
}

const bgColors: Record<string, string> = {
  add: 'rgba(76, 175, 80, 0.15)',
  remove: 'rgba(244, 67, 54, 0.15)',
  context: 'transparent',
  header: 'rgba(30, 136, 229, 0.1)',
};

const lineNoStyle: React.CSSProperties = {
  display: 'inline-block', width: '48px', textAlign: 'right',
  color: '#555', fontSize: '12px', paddingRight: '8px',
  userSelect: 'none', flexShrink: 0,
};

export function DiffViewer({ diff, loading }: DiffViewerProps) {
  const [viewMode, setViewMode] = useState<'unified' | 'split'>('unified');

  if (loading) {
    return <div style={{ padding: '24px', textAlign: 'center', color: '#888' }}>Loading diff...</div>;
  }

  if (!diff) {
    return <div style={{ padding: '24px', textAlign: 'center', color: '#888' }}>Select a file to view diff</div>;
  }

  if (diff.isBinary) {
    return <div style={{ padding: '24px', textAlign: 'center', color: '#888' }}>Binary file changed</div>;
  }

  if (!diff.patch) {
    return <div style={{ padding: '24px', textAlign: 'center', color: '#888' }}>No diff available</div>;
  }

  const lines = parseDiff(diff.patch);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      {/* Toolbar */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: '8px',
        padding: '6px 12px', borderBottom: '1px solid #3d3d3d',
        backgroundColor: '#252525', flexShrink: 0,
      }}>
        <button
          onClick={() => setViewMode('unified')}
          style={{
            padding: '4px 12px', fontSize: '12px', cursor: 'pointer',
            backgroundColor: viewMode === 'unified' ? '#3d3d3d' : 'transparent',
            border: '1px solid #3d3d3d', borderRadius: '4px', color: '#fff',
          }}
        >
          Unified
        </button>
        <button
          onClick={() => setViewMode('split')}
          style={{
            padding: '4px 12px', fontSize: '12px', cursor: 'pointer',
            backgroundColor: viewMode === 'split' ? '#3d3d3d' : 'transparent',
            border: '1px solid #3d3d3d', borderRadius: '4px', color: '#fff',
          }}
        >
          Side-by-Side
        </button>
        {diff.isTruncated && (
          <span style={{ fontSize: '12px', color: '#ff9800', marginLeft: 'auto' }}>
            Diff truncated (showing first 10,000 lines)
          </span>
        )}
      </div>

      {/* Diff content */}
      <div style={{
        flex: 1, overflow: 'auto', fontFamily: 'Monaco, Menlo, monospace',
        fontSize: '13px', lineHeight: '20px',
      }}>
        {viewMode === 'unified' ? (
          <UnifiedView lines={lines} />
        ) : (
          <SplitView lines={lines} />
        )}
      </div>
    </div>
  );
}

function UnifiedView({ lines }: { lines: DiffLine[] }) {
  return (
    <div>
      {lines.map((line, i) => (
        <div key={i} style={{
          display: 'flex', backgroundColor: bgColors[line.type],
          padding: '0 12px', whiteSpace: 'pre',
        }}>
          {line.type === 'header' ? (
            <span style={{ color: '#64b5f6', fontSize: '12px' }}>{line.content}</span>
          ) : (
            <>
              <span style={lineNoStyle}>{line.oldLineNo ?? ''}</span>
              <span style={lineNoStyle}>{line.newLineNo ?? ''}</span>
              <span style={{
                color: line.type === 'add' ? '#4caf50' : line.type === 'remove' ? '#f44336' : '#ddd',
              }}>
                {line.type === 'add' ? '+' : line.type === 'remove' ? '-' : ' '}{line.content}
              </span>
            </>
          )}
        </div>
      ))}
    </div>
  );
}

function SplitView({ lines }: { lines: DiffLine[] }) {
  // Build left (old) and right (new) columns
  const leftLines: (DiffLine | null)[] = [];
  const rightLines: (DiffLine | null)[] = [];

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (line.type === 'header') {
      leftLines.push(line);
      rightLines.push(line);
      i++;
    } else if (line.type === 'context') {
      leftLines.push(line);
      rightLines.push(line);
      i++;
    } else if (line.type === 'remove') {
      // Collect consecutive removes, then pair with adds
      const removes: DiffLine[] = [];
      while (i < lines.length && lines[i].type === 'remove') {
        removes.push(lines[i]);
        i++;
      }
      const adds: DiffLine[] = [];
      while (i < lines.length && lines[i].type === 'add') {
        adds.push(lines[i]);
        i++;
      }
      const max = Math.max(removes.length, adds.length);
      for (let j = 0; j < max; j++) {
        leftLines.push(j < removes.length ? removes[j] : null);
        rightLines.push(j < adds.length ? adds[j] : null);
      }
    } else if (line.type === 'add') {
      leftLines.push(null);
      rightLines.push(line);
      i++;
    } else {
      i++;
    }
  }

  return (
    <div style={{ display: 'flex' }}>
      <div style={{ flex: 1, borderRight: '1px solid #3d3d3d' }}>
        {leftLines.map((line, idx) => (
          <div key={idx} style={{
            display: 'flex', padding: '0 8px', whiteSpace: 'pre', minHeight: '20px',
            backgroundColor: line?.type === 'remove' ? bgColors.remove : line?.type === 'header' ? bgColors.header : 'transparent',
          }}>
            {line?.type === 'header' ? (
              <span style={{ color: '#64b5f6', fontSize: '12px' }}>{line.content}</span>
            ) : line ? (
              <>
                <span style={lineNoStyle}>{line.oldLineNo ?? ''}</span>
                <span style={{ color: line.type === 'remove' ? '#f44336' : '#ddd' }}>
                  {line.type === 'remove' ? '-' : ' '}{line.content}
                </span>
              </>
            ) : null}
          </div>
        ))}
      </div>
      <div style={{ flex: 1 }}>
        {rightLines.map((line, idx) => (
          <div key={idx} style={{
            display: 'flex', padding: '0 8px', whiteSpace: 'pre', minHeight: '20px',
            backgroundColor: line?.type === 'add' ? bgColors.add : line?.type === 'header' ? bgColors.header : 'transparent',
          }}>
            {line?.type === 'header' ? (
              <span style={{ color: '#64b5f6', fontSize: '12px' }}>{line.content}</span>
            ) : line ? (
              <>
                <span style={lineNoStyle}>{line.newLineNo ?? ''}</span>
                <span style={{ color: line.type === 'add' ? '#4caf50' : '#ddd' }}>
                  {line.type === 'add' ? '+' : ' '}{line.content}
                </span>
              </>
            ) : null}
          </div>
        ))}
      </div>
    </div>
  );
}
```

**Step 2: Commit**

```bash
git add client/src/components/DiffViewer.tsx
git commit -m "feat: add diff viewer component with unified and side-by-side modes"
```

---

### Task 18: Client — Diff Panel Component

**Files:**
- Create: `client/src/components/DiffPanel.tsx`

**Step 1: Build the diff panel (file list + viewer + refresh controls)**

```tsx
import { useState, useEffect, useRef, useCallback } from 'react';
import { DiffFileList } from './DiffFileList';
import { DiffViewer } from './DiffViewer';
import { DiffFile, FileDiffResult } from '../../../shared/types';
import { fetchDiffFiles, fetchFileDiff } from '../api/sessions';

interface DiffPanelProps {
  sessionId: string;
}

export function DiffPanel({ sessionId }: DiffPanelProps) {
  const [files, setFiles] = useState<DiffFile[]>([]);
  const [selectedFile, setSelectedFile] = useState<string | null>(null);
  const [fileDiff, setFileDiff] = useState<FileDiffResult | null>(null);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [loadingDiff, setLoadingDiff] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const intervalRef = useRef<NodeJS.Timeout | null>(null);

  const loadFiles = useCallback(async () => {
    setLoadingFiles(true);
    try {
      const result = await fetchDiffFiles(sessionId);
      setFiles(result.files);
    } catch {
      // silently fail on refresh
    } finally {
      setLoadingFiles(false);
    }
  }, [sessionId]);

  // Load files on mount
  useEffect(() => {
    loadFiles();
  }, [loadFiles]);

  // Auto-refresh
  useEffect(() => {
    if (autoRefresh) {
      intervalRef.current = setInterval(loadFiles, 3000);
    }
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [autoRefresh, loadFiles]);

  // Load file diff when selected
  useEffect(() => {
    if (!selectedFile) {
      setFileDiff(null);
      return;
    }

    setLoadingDiff(true);
    fetchFileDiff(sessionId, selectedFile)
      .then(setFileDiff)
      .catch(() => setFileDiff(null))
      .finally(() => setLoadingDiff(false));
  }, [sessionId, selectedFile]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', backgroundColor: '#1e1e1e' }}>
      {/* Toolbar */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: '8px',
        padding: '8px 12px', borderBottom: '1px solid #3d3d3d',
        backgroundColor: '#252525', flexShrink: 0,
      }}>
        <span style={{ fontSize: '13px', fontWeight: 600 }}>
          Changes ({files.length})
        </span>
        <div style={{ marginLeft: 'auto', display: 'flex', gap: '8px', alignItems: 'center' }}>
          <label style={{ fontSize: '12px', color: '#aaa', display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={autoRefresh}
              onChange={(e) => setAutoRefresh(e.target.checked)}
              style={{ cursor: 'pointer' }}
            />
            Auto
          </label>
          <button
            onClick={loadFiles}
            disabled={loadingFiles}
            style={{
              padding: '4px 8px', fontSize: '12px', cursor: 'pointer',
              backgroundColor: '#3d3d3d', border: 'none', borderRadius: '4px',
              color: '#fff', opacity: loadingFiles ? 0.6 : 1,
            }}
          >
            {loadingFiles ? 'Refreshing...' : 'Refresh'}
          </button>
        </div>
      </div>

      {/* File list */}
      <div style={{ maxHeight: '200px', overflow: 'auto', borderBottom: '1px solid #3d3d3d', flexShrink: 0 }}>
        <DiffFileList
          files={files}
          selectedFile={selectedFile}
          onSelectFile={setSelectedFile}
        />
      </div>

      {/* Diff viewer */}
      <div style={{ flex: 1, overflow: 'hidden' }}>
        <DiffViewer diff={fileDiff} loading={loadingDiff} />
      </div>
    </div>
  );
}
```

**Step 2: Commit**

```bash
git add client/src/components/DiffPanel.tsx
git commit -m "feat: add diff panel with auto-refresh and file selection"
```

---

### Task 19: Client — Session Detail Page

**Files:**
- Modify: `client/src/pages/SessionDetailPage.tsx`

**Step 1: Implement the session detail page with terminal + diff split**

Replace `client/src/pages/SessionDetailPage.tsx`:

```tsx
import { useEffect, useRef, useCallback, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Terminal, TerminalHandle } from '../components/Terminal';
import { DiffPanel } from '../components/DiffPanel';
import { SplitPane } from '../components/SplitPane';
import { useWebSocket } from '../hooks/useWebSocket';
import { SessionInfo, WebSocketMessage } from '../../../shared/types';
import { fetchSession } from '../api/sessions';

const statusColors: Record<string, string> = {
  active: '#4caf50',
  idle: '#ff9800',
  dead: '#888',
};

export function SessionDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const terminalRef = useRef<TerminalHandle>(null);
  const { isConnected, send, onMessage } = useWebSocket('ws://localhost:3000');
  const [session, setSession] = useState<SessionInfo | null>(null);
  const [status, setStatus] = useState<string>('active');
  const connectedRef = useRef(false);

  // Fetch session info
  useEffect(() => {
    if (!id) return;
    fetchSession(id).then(setSession).catch(() => navigate('/'));
  }, [id, navigate]);

  // Connect to session PTY via WebSocket
  useEffect(() => {
    if (!isConnected || !id || connectedRef.current) return;
    connectedRef.current = true;

    send({
      type: 'RECONNECT_SESSION',
      payload: { sessionId: id },
    });
  }, [isConnected, id, send]);

  // Reset on unmount
  useEffect(() => {
    return () => { connectedRef.current = false; };
  }, []);

  // Handle incoming messages
  useEffect(() => {
    const cleanup = onMessage((message: WebSocketMessage) => {
      switch (message.type) {
        case 'SESSION_RECONNECTED':
          break;

        case 'OUTPUT':
          if (message.payload.sessionId === id && terminalRef.current) {
            terminalRef.current.write(message.payload.data);
          }
          break;

        case 'SESSION_STATUS':
          if (message.payload.sessionId === id) {
            setStatus(message.payload.status);
          }
          break;

        case 'ERROR':
          if (message.payload.code === 'SESSION_NOT_FOUND') {
            navigate('/');
          }
          break;
      }
    });
    return cleanup;
  }, [onMessage, id, navigate]);

  const handleInput = useCallback((data: string) => {
    if (id) {
      send({ type: 'INPUT', payload: { sessionId: id, data } });
    }
  }, [id, send]);

  const handleResize = useCallback((cols: number, rows: number) => {
    if (id) {
      send({ type: 'RESIZE', payload: { sessionId: id, cols, rows } });
    }
  }, [id, send]);

  if (!id) return null;

  return (
    <div style={{ height: '100vh', display: 'flex', flexDirection: 'column' }}>
      {/* Top bar */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: '16px',
        padding: '8px 16px', borderBottom: '1px solid #3d3d3d',
        backgroundColor: '#252525', flexShrink: 0,
      }}>
        <button
          onClick={() => navigate('/')}
          style={{
            background: 'none', border: 'none', color: '#aaa',
            cursor: 'pointer', fontSize: '18px', padding: '4px',
          }}
        >
          ←
        </button>
        {session && (
          <>
            <span style={{ fontWeight: 600, fontSize: '14px' }}>{session.worktreeName}</span>
            <span style={{ color: '#64b5f6', fontSize: '13px' }}>{session.branch}</span>
            <span style={{ color: '#666', fontSize: '12px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '300px' }} title={session.repoPath}>
              {session.repoPath}
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: '4px', marginLeft: 'auto' }}>
              <div style={{
                width: '8px', height: '8px', borderRadius: '50%',
                backgroundColor: statusColors[status] || '#888',
              }} />
              <span style={{ fontSize: '12px', color: statusColors[status] || '#888' }}>
                {status}
              </span>
            </div>
          </>
        )}
        {!isConnected && (
          <span style={{ color: '#f44336', fontSize: '12px', marginLeft: 'auto' }}>
            Disconnected — reconnecting...
          </span>
        )}
      </div>

      {/* Split pane */}
      <div style={{ flex: 1, overflow: 'hidden' }}>
        <SplitPane
          left={
            <Terminal
              ref={terminalRef}
              onInput={handleInput}
              onResize={handleResize}
            />
          }
          right={<DiffPanel sessionId={id} />}
        />
      </div>
    </div>
  );
}
```

**Step 2: Commit**

```bash
git add client/src/pages/SessionDetailPage.tsx
git commit -m "feat: implement session detail page with terminal and diff split pane"
```

---

### Task 20: Client — Remove Old StatusBar

**Files:**
- Delete: `client/src/components/StatusBar.tsx`

**Step 1: Remove the old StatusBar component**

The status info is now in the session detail page top bar and session cards.

```bash
rm client/src/components/StatusBar.tsx
```

**Step 2: Commit**

```bash
git add -A
git commit -m "chore: remove old StatusBar component (replaced by session-level status)"
```

---

### Task 21: Server — Wire WebSocket to REST-Created Sessions

The session is created via REST POST, but the WebSocket needs to attach PTY output. The current flow is:
1. REST creates session (Task 5)
2. Client navigates to `/session/:id`
3. Client sends `RECONNECT_SESSION` via WebSocket
4. WebSocket handler attaches PTY output to the socket

We need to make sure `attachSessionToSocket` is called on `RECONNECT_SESSION`. This is already handled in Task 6's WebSocket handler via `handleReconnectSession`. No additional code needed.

**Step 1: Verify the integration**

Run both server and client:

```bash
npm run dev
```

Test the flow:
1. Open browser to `http://localhost:5173`
2. Click "New Session"
3. Enter a repo path, branch, worktree name
4. Verify terminal opens in the worktree directory
5. Verify diff panel shows changes (or "No changes detected" for fresh branch)
6. Navigate back to session list
7. Verify card shows with correct status
8. Delete the session and verify worktree is removed

**Step 2: Commit any fixes**

```bash
git add -A
git commit -m "feat: integration testing and fixes for multi-session workflow"
```

---

### Task 22: Update index.css for Better Global Styles

**Files:**
- Modify: `client/src/index.css`

**Step 1: Add scrollbar and button reset styles**

Append to `client/src/index.css`:

```css
/* Scrollbar styling */
::-webkit-scrollbar {
  width: 8px;
  height: 8px;
}

::-webkit-scrollbar-track {
  background: #1e1e1e;
}

::-webkit-scrollbar-thumb {
  background: #3d3d3d;
  border-radius: 4px;
}

::-webkit-scrollbar-thumb:hover {
  background: #555;
}

/* Button resets */
button {
  font-family: inherit;
}

button:hover {
  filter: brightness(1.1);
}

/* Input resets */
input:focus {
  border-color: #1e88e5 !important;
}
```

**Step 2: Commit**

```bash
git add client/src/index.css
git commit -m "feat: add global scrollbar and input styles"
```

---

## Summary

| Task | Description | Key Files |
|------|-------------|-----------|
| 1 | Shared types | `shared/types.ts` |
| 2 | Git service | `server/src/git/service.ts` |
| 3 | Session model + store | `server/src/session/types.ts`, `store.ts` |
| 4 | PTY manager update | `server/src/pty/manager.ts` |
| 5 | REST API routes | `server/src/routes/sessions.ts`, `diff.ts` |
| 6 | WebSocket handler | `server/src/websocket/handler.ts` |
| 7 | Server entry point | `server/src/index.ts` |
| 8 | Client dependencies | `client/package.json` |
| 9 | API client | `client/src/api/sessions.ts` |
| 10 | Zustand store | `client/src/store/sessionStore.ts` |
| 11 | Router setup | `main.tsx`, `App.tsx`, pages |
| 12 | Create modal | `CreateSessionModal.tsx` |
| 13 | Session card | `SessionCard.tsx` |
| 14 | Session list page | `SessionListPage.tsx` |
| 15 | Split pane | `SplitPane.tsx` |
| 16 | Diff file list | `DiffFileList.tsx` |
| 17 | Diff viewer | `DiffViewer.tsx` |
| 18 | Diff panel | `DiffPanel.tsx` |
| 19 | Session detail page | `SessionDetailPage.tsx` |
| 20 | Remove old StatusBar | `StatusBar.tsx` |
| 21 | Integration test | Full stack verification |
| 22 | Global styles | `index.css` |
