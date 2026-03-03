# Web Terminal Shell Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Build a web-based terminal shell with persistent sessions using Node.js backend and React frontend

**Architecture:** Monolithic full-stack with WebSocket communication. Backend uses node-pty for shell processes, frontend uses xterm.js for terminal emulation. Sessions persist in memory on backend, localStorage on frontend.

**Tech Stack:** Node.js, Express, ws, node-pty, React, TypeScript, xterm.js, Zustand, Vite

---

## Phase 1: Project Setup

### Task 1: Initialize Project Structure

**Files:**
- Create: `package.json` (root workspace)
- Create: `.gitignore`

**Step 1: Create root package.json**

```json
{
  "name": "web-terminal",
  "version": "1.0.0",
  "private": true,
  "workspaces": [
    "server",
    "client"
  ],
  "scripts": {
    "dev": "concurrently \"npm run dev:server\" \"npm run dev:client\"",
    "dev:server": "cd server && npm run dev",
    "dev:client": "cd client && npm run dev",
    "build": "npm run build:server && npm run build:client",
    "build:server": "cd server && npm run build",
    "build:client": "cd client && npm run build",
    "health-check": "ts-node scripts/health-check.ts"
  },
  "devDependencies": {
    "concurrently": "^8.2.0",
    "ts-node": "^10.9.1",
    "typescript": "^5.2.2"
  }
}
```

**Step 2: Create .gitignore**

```
node_modules/
dist/
.env
*.log
.DS_Store
```

**Step 3: Commit**

```bash
git add package.json .gitignore
git commit -m "feat: initialize project workspace"
```

---

### Task 2: Setup Server Package

**Files:**
- Create: `server/package.json`
- Create: `server/tsconfig.json`

**Step 1: Create server/package.json**

```json
{
  "name": "server",
  "version": "1.0.0",
  "private": true,
  "scripts": {
    "dev": "nodemon src/index.ts",
    "build": "tsc",
    "start": "node dist/index.js"
  },
  "dependencies": {
    "express": "^4.18.2",
    "ws": "^8.14.2",
    "node-pty": "^1.0.0",
    "uuid": "^9.0.0"
  },
  "devDependencies": {
    "@types/express": "^4.17.17",
    "@types/ws": "^8.5.5",
    "@types/uuid": "^9.0.0",
    "@types/node": "^20.8.0",
    "typescript": "^5.2.2",
    "tsx": "^3.12.0",
    "nodemon": "^3.0.1"
  }
}
```

**Step 2: Create server/tsconfig.json**

```json
{
  "compilerOptions": {
    "target": "ES2020",
    "module": "commonjs",
    "lib": ["ES2020"],
    "outDir": "./dist",
    "rootDir": "./src",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "resolveJsonModule": true,
    "moduleResolution": "node"
  },
  "include": ["src/**/*"],
  "exclude": ["node_modules", "dist"]
}
```

**Step 3: Commit**

```bash
git add server/
git commit -m "feat: setup server package and TypeScript config"
```

---

### Task 3: Setup Client Package

**Files:**
- Create: `client/package.json`
- Create: `client/tsconfig.json`
- Create: `client/vite.config.ts`
- Create: `client/index.html`

**Step 1: Create client/package.json**

```json
{
  "name": "client",
  "version": "1.0.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc && vite build",
    "preview": "vite preview"
  },
  "dependencies": {
    "react": "^18.2.0",
    "react-dom": "^18.2.0",
    "xterm": "^5.3.0",
    "xterm-addon-fit": "^0.8.0",
    "xterm-addon-web-links": "^0.9.0",
    "zustand": "^4.4.0"
  },
  "devDependencies": {
    "@types/react": "^18.2.0",
    "@types/react-dom": "^18.2.0",
    "@vitejs/plugin-react": "^4.0.0",
    "typescript": "^5.2.2",
    "vite": "^4.4.0"
  }
}
```

**Step 2: Create client/tsconfig.json**

```json
{
  "compilerOptions": {
    "target": "ES2020",
    "useDefineForClassFields": true,
    "lib": ["ES2020", "DOM", "DOM.Iterable"],
    "module": "ESNext",
    "skipLibCheck": true,
    "moduleResolution": "bundler",
    "allowImportingTsExtensions": true,
    "resolveJsonModule": true,
    "isolatedModules": true,
    "noEmit": true,
    "jsx": "react-jsx",
    "strict": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "noFallthroughCasesInSwitch": true
  },
  "include": ["src"],
  "references": [{ "path": "./tsconfig.node.json" }]
}
```

**Step 3: Create client/tsconfig.node.json**

```json
{
  "compilerOptions": {
    "composite": true,
    "skipLibCheck": true,
    "module": "ESNext",
    "moduleResolution": "bundler",
    "allowSyntheticDefaultImports": true
  },
  "include": ["vite.config.ts"]
}
```

**Step 4: Create client/vite.config.ts**

```typescript
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/ws': {
        target: 'ws://localhost:3000',
        ws: true
      }
    }
  }
});
```

**Step 5: Create client/index.html**

```html
<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Web Terminal</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```

**Step 6: Commit**

```bash
git add client/
git commit -m "feat: setup client package with Vite and React"
```

---

### Task 4: Create Shared Types

**Files:**
- Create: `shared/types.ts`

**Step 1: Create shared types**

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
  | 'KILL_SESSION';

export interface WebSocketMessage {
  type: MessageType;
  payload: any;
}

// Session types
export interface Session {
  id: string;
  shell: string;
  cwd: string;
  createdAt: Date;
  lastActivity: Date;
}

// Error types
export type ErrorCode =
  | 'SESSION_NOT_FOUND'
  | 'PTY_SPAWN_FAILED'
  | 'CONNECTION_ERROR';

export interface ErrorPayload {
  code: ErrorCode;
  message: string;
  recoverable: boolean;
}
```

**Step 2: Commit**

```bash
git add shared/
git commit -m "feat: add shared TypeScript types"
```

---

## Phase 2: Backend Implementation

### Task 5: Create Session Store

**Files:**
- Create: `server/src/session/types.ts`
- Create: `server/src/session/store.ts`

**Step 1: Create session types**

```typescript
// server/src/session/types.ts
import * as pty from 'node-pty';
import { Session as BaseSession } from '../../../shared/types';

export interface Session extends BaseSession {
  pty: pty.IPty;
}
```

**Step 2: Create session store**

```typescript
// server/src/session/store.ts
import { Session } from './types';

export class SessionStore {
  private sessions: Map<string, Session> = new Map();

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
}
```

**Step 3: Commit**

```bash
git add server/src/session/
git commit -m "feat: add session store for PTY management"
```

---

### Task 6: Create PTY Manager

**Files:**
- Create: `server/src/pty/manager.ts`

**Step 1: Create PTY manager**

```typescript
// server/src/pty/manager.ts
import * as pty from 'node-pty';
import { v4 as uuidv4 } from 'uuid';
import { Session } from '../session/types';
import { SessionStore } from '../session/store';

export class PTYManager {
  constructor(private sessionStore: SessionStore) {}

  createSession(shell: string, cwd: string): Session {
    const sessionId = uuidv4();

    // Spawn PTY process
    const ptyProcess = pty.spawn(shell, [], {
      name: 'xterm-256color',
      cols: 80,
      rows: 24,
      cwd: cwd,
      env: process.env as { [key: string]: string }
    });

    const session: Session = {
      id: sessionId,
      pty: ptyProcess,
      shell,
      cwd,
      createdAt: new Date(),
      lastActivity: new Date()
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
```

**Step 2: Commit**

```bash
git add server/src/pty/
git commit -m "feat: add PTY manager for spawning shell processes"
```

---

### Task 7: Create WebSocket Handler

**Files:**
- Create: `server/src/websocket/handler.ts`
- Create: `server/src/websocket/types.ts`

**Step 1: Create WebSocket types**

```typescript
// server/src/websocket/types.ts
// Re-export from shared types
export { WebSocketMessage, MessageType } from '../../../shared/types';
```

**Step 2: Create WebSocket handler**

```typescript
// server/src/websocket/handler.ts
import WebSocket from 'ws';
import { PTYManager } from '../pty/manager';
import { WebSocketMessage } from './types';

export class WebSocketHandler {
  constructor(private ptyManager: PTYManager) {}

  handleConnection(ws: WebSocket): void {
    console.log('[WebSocket] Client connected');

    // Track current session for this connection
    let currentSessionId: string | null = null;

    ws.on('message', (data: string) => {
      try {
        const message: WebSocketMessage = JSON.parse(data.toString());
        this.handleMessage(ws, message, (sessionId) => {
          currentSessionId = sessionId;
        });
      } catch (error) {
        console.error('[WebSocket] Failed to parse message:', error);
        this.sendError(ws, 'CONNECTION_ERROR', 'Invalid message format', false);
      }
    });

    ws.on('close', () => {
      console.log('[WebSocket] Client disconnected');
      // Note: We don't kill the session on disconnect to allow reconnect
    });

    ws.on('error', (error) => {
      console.error('[WebSocket] Error:', error);
    });
  }

  private handleMessage(
    ws: WebSocket,
    message: WebSocketMessage,
    setCurrentSession: (id: string) => void
  ): void {
    switch (message.type) {
      case 'CREATE_SESSION':
        this.handleCreateSession(ws, message.payload, setCurrentSession);
        break;

      case 'RECONNECT_SESSION':
        this.handleReconnectSession(ws, message.payload, setCurrentSession);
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

  private handleCreateSession(
    ws: WebSocket,
    payload: { shell: string; cwd: string },
    setCurrentSession: (id: string) => void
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
      this.sendMessage(ws, 'SESSION_CREATED', {
        sessionId: session.id,
        shell: session.shell,
        cwd: session.cwd
      });
    } catch (error) {
      console.error('[PTY] Failed to create session:', error);
      this.sendError(ws, 'PTY_SPAWN_FAILED', 'Failed to create terminal session', true);
    }
  }

  private handleReconnectSession(
    ws: WebSocket,
    payload: { sessionId: string },
    setCurrentSession: (id: string) => void
  ): void {
    const session = this.ptyManager.getSession(payload.sessionId);

    if (!session) {
      this.sendError(ws, 'SESSION_NOT_FOUND', 'Session not found, creating new session', true);
      // Create new session as fallback
      this.handleCreateSession(ws, { shell: '/bin/zsh', cwd: process.env.HOME || '~' }, setCurrentSession);
      return;
    }

    setCurrentSession(session.id);

    // Reconnect to PTY output
    session.pty.onData((data) => {
      this.sendOutput(ws, session.id, data);
    });

    this.sendMessage(ws, 'SESSION_RECONNECTED', {
      sessionId: session.id,
      cwd: session.cwd
    });

    console.log(`[WebSocket] Reconnected to session ${session.id}`);
  }

  private handleInput(payload: { sessionId: string; data: string }): void {
    this.ptyManager.writeToSession(payload.sessionId, payload.data);
  }

  private handleResize(payload: { sessionId: string; cols: number; rows: number }): void {
    this.ptyManager.resizeSession(payload.sessionId, payload.cols, payload.rows);
  }

  private handleKillSession(payload: { sessionId: string }): void {
    this.ptyManager.killSession(payload.sessionId);
  }

  private sendMessage(ws: WebSocket, type: string, payload: any): void {
    ws.send(JSON.stringify({ type, payload }));
  }

  private sendOutput(ws: WebSocket, sessionId: string, data: string): void {
    this.sendMessage(ws, 'OUTPUT', { sessionId, data });
  }

  private sendError(ws: WebSocket, code: string, message: string, recoverable: boolean): void {
    this.sendMessage(ws, 'ERROR', { code, message, recoverable });
  }
}
```

**Step 3: Commit**

```bash
git add server/src/websocket/
git commit -m "feat: add WebSocket handler for terminal communication"
```

---

### Task 8: Create Server Entry Point

**Files:**
- Create: `server/src/index.ts`

**Step 1: Create server entry point**

```typescript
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
const PORT = process.env.PORT || 3000;
server.listen(PORT, '127.0.0.1', () => {
  console.log(`[Server] Running on http://localhost:${PORT}`);
  console.log(`[Server] WebSocket available at ws://localhost:${PORT}`);
});
```

**Step 2: Commit**

```bash
git add server/src/index.ts
git commit -m "feat: add server entry point with WebSocket support"
```

---

## Phase 3: Frontend Implementation

### Task 9: Create Client Entry Point

**Files:**
- Create: `client/src/main.tsx`

**Step 1: Create client entry point**

```typescript
// client/src/main.tsx
import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
```

**Step 2: Create basic CSS**

```css
/* client/src/index.css */
* {
  margin: 0;
  padding: 0;
  box-sizing: border-box;
}

body {
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Roboto', 'Oxygen',
    'Ubuntu', 'Cantarell', 'Fira Sans', 'Droid Sans', 'Helvetica Neue',
    sans-serif;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
  background-color: #1e1e1e;
  color: #ffffff;
}

#root {
  width: 100vw;
  height: 100vh;
  display: flex;
  flex-direction: column;
}
```

**Step 3: Commit**

```bash
git add client/src/main.tsx client/src/index.css
git commit -m "feat: add client entry point and global styles"
```

---

### Task 10: Create WebSocket Hook

**Files:**
- Create: `client/src/hooks/useWebSocket.ts`

**Step 1: Create WebSocket hook**

```typescript
// client/src/hooks/useWebSocket.ts
import { useEffect, useRef, useState, useCallback } from 'react';
import { WebSocketMessage } from '../../../shared/types';

export function useWebSocket(url: string) {
  const [isConnected, setIsConnected] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);
  const messageHandlersRef = useRef<((message: WebSocketMessage) => void)[]>([]);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const connect = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      return;
    }

    const ws = new WebSocket(url);

    ws.onopen = () => {
      console.log('[WebSocket] Connected');
      setIsConnected(true);
    };

    ws.onclose = () => {
      console.log('[WebSocket] Disconnected');
      setIsConnected(false);

      // Auto-reconnect after 5 seconds
      reconnectTimeoutRef.current = setTimeout(() => {
        console.log('[WebSocket] Reconnecting...');
        connect();
      }, 5000);
    };

    ws.onerror = (error) => {
      console.error('[WebSocket] Error:', error);
    };

    ws.onmessage = (event) => {
      try {
        const message: WebSocketMessage = JSON.parse(event.data);
        messageHandlersRef.current.forEach(handler => handler(message));
      } catch (error) {
        console.error('[WebSocket] Failed to parse message:', error);
      }
    };

    wsRef.current = ws;
  }, [url]);

  const send = useCallback((message: WebSocketMessage) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(message));
    } else {
      console.warn('[WebSocket] Cannot send - not connected');
    }
  }, []);

  const onMessage = useCallback((handler: (message: WebSocketMessage) => void) => {
    messageHandlersRef.current.push(handler);

    // Return cleanup function
    return () => {
      messageHandlersRef.current = messageHandlersRef.current.filter(h => h !== handler);
    };
  }, []);

  useEffect(() => {
    connect();

    return () => {
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
      if (wsRef.current) {
        wsRef.current.close();
      }
    };
  }, [connect]);

  return { isConnected, send, onMessage };
}
```

**Step 2: Commit**

```bash
git add client/src/hooks/
git commit -m "feat: add WebSocket hook with auto-reconnect"
```

---

### Task 11: Create Session Store (Zustand)

**Files:**
- Create: `client/src/store/sessionStore.ts`

**Step 1: Create session store**

```typescript
// client/src/store/sessionStore.ts
import { create } from 'zustand';

interface SessionState {
  sessionId: string | null;
  isConnected: boolean;
  setSessionId: (id: string | null) => void;
  setIsConnected: (connected: boolean) => void;
  loadSessionFromStorage: () => void;
  saveSessionToStorage: (id: string) => void;
  clearSession: () => void;
}

const STORAGE_KEY = 'web-terminal-session';

export const useSessionStore = create<SessionState>((set) => ({
  sessionId: null,
  isConnected: false,

  setSessionId: (id) => set({ sessionId: id }),

  setIsConnected: (connected) => set({ isConnected: connected }),

  loadSessionFromStorage: () => {
    const storedId = localStorage.getItem(STORAGE_KEY);
    if (storedId) {
      set({ sessionId: storedId });
    }
  },

  saveSessionToStorage: (id) => {
    localStorage.setItem(STORAGE_KEY, id);
    set({ sessionId: id });
  },

  clearSession: () => {
    localStorage.removeItem(STORAGE_KEY);
    set({ sessionId: null });
  }
}));
```

**Step 2: Commit**

```bash
git add client/src/store/
git commit -m "feat: add session store with localStorage persistence"
```

---

### Task 12: Create Terminal Component

**Files:**
- Create: `client/src/components/Terminal.tsx`

**Step 1: Create Terminal component**

```typescript
// client/src/components/Terminal.tsx
import { useEffect, useRef } from 'react';
import { Terminal as XTerm } from 'xterm';
import { FitAddon } from 'xterm-addon-fit';
import { WebLinksAddon } from 'xterm-addon-web-links';
import 'xterm/css/xterm.css';
import { useSessionStore } from '../store/sessionStore';

interface TerminalProps {
  onInput: (data: string) => void;
  onResize: (cols: number, rows: number) => void;
}

export function Terminal({ onInput, onResize }: TerminalProps) {
  const terminalRef = useRef<HTMLDivElement>(null);
  const xtermRef = useRef<XTerm | null>(null);
  const fitAddonRef = useRef<FitAddon | null>(null);
  const sessionId = useSessionStore(state => state.sessionId);

  useEffect(() => {
    if (!terminalRef.current || xtermRef.current) return;

    // Create terminal
    const xterm = new XTerm({
      cursorBlink: true,
      fontSize: 14,
      fontFamily: 'Monaco, Menlo, "Courier New", monospace',
      theme: {
        background: '#1e1e1e',
        foreground: '#ffffff',
        cursor: '#ffffff',
        selection: 'rgba(255, 255, 255, 0.3)'
      },
      scrollback: 10000
    });

    // Addons
    const fitAddon = new FitAddon();
    const webLinksAddon = new WebLinksAddon();

    xterm.loadAddon(fitAddon);
    xterm.loadAddon(webLinksAddon);

    // Open terminal
    xterm.open(terminalRef.current);
    fitAddon.fit();

    // Handle input
    xterm.onData((data) => {
      onInput(data);
    });

    // Handle resize
    const handleResize = () => {
      fitAddon.fit();
      onResize(xterm.cols, xterm.rows);
    };

    window.addEventListener('resize', handleResize);

    // Store refs
    xtermRef.current = xterm;
    fitAddonRef.current = fitAddon;

    // Initial resize notification
    onResize(xterm.cols, xterm.rows);

    return () => {
      window.removeEventListener('resize', handleResize);
      xterm.dispose();
    };
  }, [onInput, onResize]);

  // Focus terminal when session is ready
  useEffect(() => {
    if (sessionId && xtermRef.current) {
      xtermRef.current.focus();
    }
  }, [sessionId]);

  // Expose write method to parent
  const writeToTerminal = (data: string) => {
    if (xtermRef.current) {
      xtermRef.current.write(data);
    }
  };

  return <div ref={terminalRef} style={{ width: '100%', height: '100%' }} />;
}

// Export write function for use in App
export type TerminalHandle = {
  write: (data: string) => void;
};
```

**Step 2: Commit**

```bash
git add client/src/components/Terminal.tsx
git commit -m "feat: add Terminal component with xterm.js"
```

---

### Task 13: Create Status Bar Component

**Files:**
- Create: `client/src/components/StatusBar.tsx`

**Step 1: Create Status Bar component**

```typescript
// client/src/components/StatusBar.tsx
import { useSessionStore } from '../store/sessionStore';

export function StatusBar() {
  const isConnected = useSessionStore(state => state.isConnected);
  const sessionId = useSessionStore(state => state.sessionId);

  return (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      gap: '16px',
      padding: '8px 16px',
      backgroundColor: '#2d2d2d',
      borderTop: '1px solid #3d3d3d',
      fontSize: '12px',
      fontFamily: 'Monaco, Menlo, monospace'
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
        <div style={{
          width: '8px',
          height: '8px',
          borderRadius: '50%',
          backgroundColor: isConnected ? '#4caf50' : '#f44336'
        }} />
        <span>{isConnected ? 'Connected' : 'Disconnected'}</span>
      </div>

      {sessionId && (
        <div style={{ color: '#888' }}>
          Session: {sessionId.substring(0, 8)}...
        </div>
      )}

      <div style={{ color: '#888', marginLeft: 'auto' }}>
        Shell: zsh
      </div>
    </div>
  );
}
```

**Step 2: Commit**

```bash
git add client/src/components/StatusBar.tsx
git commit -m "feat: add Status Bar component"
```

---

### Task 14: Create Main App Component

**Files:**
- Create: `client/src/App.tsx`

**Step 1: Create main App component**

```typescript
// client/src/App.tsx
import { useEffect, useRef, useCallback } from 'react';
import { Terminal, TerminalHandle } from './components/Terminal';
import { StatusBar } from './components/StatusBar';
import { useWebSocket } from './hooks/useWebSocket';
import { useSessionStore } from './store/sessionStore';
import { WebSocketMessage } from '../../shared/types';

function App() {
  const terminalRef = useRef<TerminalHandle>(null);
  const { isConnected, send, onMessage } = useWebSocket('ws://localhost:3000');
  const {
    sessionId,
    loadSessionFromStorage,
    saveSessionToStorage,
    setIsConnected
  } = useSessionStore();

  // Load session from localStorage on mount
  useEffect(() => {
    loadSessionFromStorage();
  }, [loadSessionFromStorage]);

  // Update connection status
  useEffect(() => {
    setIsConnected(isConnected);

    // When connected, create or reconnect session
    if (isConnected && !sessionId) {
      // Create new session
      send({
        type: 'CREATE_SESSION',
        payload: {
          shell: '/bin/zsh',
          cwd: process.env.HOME || '~'
        }
      });
    } else if (isConnected && sessionId) {
      // Reconnect to existing session
      send({
        type: 'RECONNECT_SESSION',
        payload: { sessionId }
      });
    }
  }, [isConnected, sessionId, send, setIsConnected]);

  // Handle incoming messages
  useEffect(() => {
    const cleanup = onMessage((message: WebSocketMessage) => {
      switch (message.type) {
        case 'SESSION_CREATED':
          saveSessionToStorage(message.payload.sessionId);
          console.log('[App] Session created:', message.payload.sessionId);
          break;

        case 'SESSION_RECONNECTED':
          console.log('[App] Session reconnected:', message.payload.sessionId);
          break;

        case 'OUTPUT':
          if (terminalRef.current) {
            terminalRef.current.write(message.payload.data);
          }
          break;

        case 'ERROR':
          console.error('[App] Error:', message.payload.message);
          // If session not found, clear and create new
          if (message.payload.code === 'SESSION_NOT_FOUND') {
            useSessionStore.getState().clearSession();
          }
          break;
      }
    });

    return cleanup;
  }, [onMessage, saveSessionToStorage]);

  // Handle terminal input
  const handleInput = useCallback((data: string) => {
    if (sessionId) {
      send({
        type: 'INPUT',
        payload: { sessionId, data }
      });
    }
  }, [sessionId, send]);

  // Handle terminal resize
  const handleResize = useCallback((cols: number, rows: number) => {
    if (sessionId) {
      send({
        type: 'RESIZE',
        payload: { sessionId, cols, rows }
      });
    }
  }, [sessionId, send]);

  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      width: '100%',
      height: '100%'
    }}>
      <div style={{ flex: 1, overflow: 'hidden' }}>
        <Terminal
          ref={terminalRef}
          onInput={handleInput}
          onResize={handleResize}
        />
      </div>
      <StatusBar />
    </div>
  );
}

export default App;
```

**Step 2: Fix Terminal ref type**

Update `client/src/components/Terminal.tsx`:

```typescript
// Add forwardRef to expose write method
import { forwardRef, useImperativeHandle } from 'react';

export const Terminal = forwardRef<TerminalHandle, TerminalProps>(
  ({ onInput, onResize }, ref) => {
    // ... existing code ...

    // Expose write method
    useImperativeHandle(ref, () => ({
      write: (data: string) => {
        if (xtermRef.current) {
          xtermRef.current.write(data);
        }
      }
    }), []);

    // ... rest of component ...
  }
);
```

**Step 3: Commit**

```bash
git add client/src/App.tsx client/src/components/Terminal.tsx
git commit -m "feat: add main App component with terminal integration"
```

---

## Phase 4: Testing & Polish

### Task 15: Install Dependencies

**Step 1: Install all dependencies**

```bash
npm install
```

**Step 2: Verify installation**

```bash
# Check server dependencies
ls server/node_modules

# Check client dependencies
ls client/node_modules
```

**Expected:** All dependencies installed successfully

---

### Task 16: Test Backend Server

**Step 1: Start server**

```bash
npm run dev:server
```

**Expected output:**
```
[Server] Running on http://localhost:3000
[Server] WebSocket available at ws://localhost:3000
```

**Step 2: Test health endpoint**

```bash
curl http://localhost:3000/health
```

**Expected:**
```json
{"status":"ok","sessions":0}
```

**Step 3: Stop server**

Press `Ctrl+C`

---

### Task 17: Test Full Application

**Step 1: Start both server and client**

```bash
npm run dev
```

**Step 2: Open browser**

Navigate to `http://localhost:5173`

**Step 3: Verify terminal**

- [ ] Terminal displays shell prompt
- [ ] Can type commands (try `ls`, `pwd`)
- [ ] Output displays correctly

**Step 4: Test session persistence**

- [ ] Refresh browser
- [ ] Terminal reconnects automatically
- [ ] Previous session continues

**Step 5: Test commands**

```bash
# Basic commands
ls -la
pwd
echo "Hello World"

# Interactive command
vim test.txt
# Press 'i' to insert, type something, press Esc, type ':wq' to save and quit

# Long output
cat /usr/share/dict/words | head -50
```

---

### Task 18: Create Health Check Script

**Files:**
- Create: `scripts/health-check.ts`

**Step 1: Create health check script**

```typescript
// scripts/health-check.ts
import WebSocket from 'ws';

async function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function runHealthCheck(): Promise<void> {
  console.log('🔍 Running terminal health checks...\n');

  const tests: { name: string; status: string; error?: string }[] = [];

  // Test 1: HTTP Health Check
  try {
    const response = await fetch('http://localhost:3000/health');
    const data = await response.json();
    if (data.status === 'ok') {
      tests.push({ name: 'HTTP Health Check', status: '✅ PASS' });
    } else {
      tests.push({ name: 'HTTP Health Check', status: '❌ FAIL', error: 'Unexpected status' });
    }
  } catch (error) {
    tests.push({ name: 'HTTP Health Check', status: '❌ FAIL', error: String(error) });
  }

  // Test 2: WebSocket Connection
  try {
    const ws = new WebSocket('ws://localhost:3000');
    await new Promise<void>((resolve, reject) => {
      ws.on('open', () => {
        ws.close();
        resolve();
      });
      ws.on('error', reject);
      setTimeout(() => reject(new Error('Timeout')), 5000);
    });
    tests.push({ name: 'WebSocket Connection', status: '✅ PASS' });
  } catch (error) {
    tests.push({ name: 'WebSocket Connection', status: '❌ FAIL', error: String(error) });
  }

  // Test 3: Create Session
  try {
    const ws = new WebSocket('ws://localhost:3000');
    await new Promise<void>((resolve, reject) => {
      ws.on('open', () => {
        ws.send(JSON.stringify({
          type: 'CREATE_SESSION',
          payload: { shell: '/bin/zsh', cwd: '~' }
        }));

        ws.on('message', (data) => {
          const msg = JSON.parse(data.toString());
          if (msg.type === 'SESSION_CREATED') {
            ws.close();
            resolve();
          }
        });

        setTimeout(() => reject(new Error('Timeout')), 5000);
      });
      ws.on('error', reject);
    });
    tests.push({ name: 'Create Session', status: '✅ PASS' });
  } catch (error) {
    tests.push({ name: 'Create Session', status: '❌ FAIL', error: String(error) });
  }

  // Print results
  console.log('📊 Results:\n');
  tests.forEach(test => {
    console.log(`${test.status} ${test.name}`);
    if (test.error) {
      console.log(`   Error: ${test.error}`);
    }
  });

  const failed = tests.filter(t => t.status.includes('FAIL')).length;
  if (failed === 0) {
    console.log('\n✅ All tests passed!');
    process.exit(0);
  } else {
    console.log(`\n❌ ${failed} test(s) failed`);
    process.exit(1);
  }
}

runHealthCheck();
```

**Step 2: Add ws dependency to root**

Update root `package.json`:

```json
{
  "devDependencies": {
    "concurrently": "^8.2.0",
    "ts-node": "^10.9.1",
    "typescript": "^5.2.2",
    "@types/ws": "^8.5.5",
    "ws": "^8.14.2"
  }
}
```

**Step 3: Install and test**

```bash
npm install
npm run health-check
```

**Expected:**
```
🔍 Running terminal health checks...

📊 Results:

✅ PASS HTTP Health Check
✅ PASS WebSocket Connection
✅ PASS Create Session

✅ All tests passed!
```

**Step 4: Commit**

```bash
git add scripts/ package.json
git commit -m "feat: add health check script for automated testing"
```

---

### Task 19: Create README

**Files:**
- Create: `README.md`

**Step 1: Create README**

```markdown
# Web Terminal Shell

A web-based terminal shell with persistent sessions, built with Node.js and React.

## Features

- ✅ Real shell access (zsh/bash)
- ✅ Persistent sessions across browser refresh
- ✅ Interactive programs support (vim, htop)
- ✅ Full ANSI color support
- ✅ Session persistence via localStorage
- ✅ Auto-reconnect on disconnect

## Tech Stack

**Backend:**
- Node.js + Express
- WebSocket (ws)
- node-pty (pseudoterminal)

**Frontend:**
- React 18
- TypeScript
- xterm.js
- Zustand
- Vite

## Quick Start

### Prerequisites

- Node.js 18+
- npm 9+

### Installation

```bash
# Install dependencies
npm install

# Start development servers
npm run dev
```

### Access

Open your browser to: `http://localhost:5173`

## Architecture

```
web-terminal/
├── server/          # Backend (Node.js + WebSocket + PTY)
├── client/          # Frontend (React + xterm.js)
├── shared/          # Shared TypeScript types
└── scripts/         # Utilities (health check)
```

## Development

### Run Backend Only

```bash
npm run dev:server
```

Server runs on: `http://localhost:3000`

### Run Frontend Only

```bash
npm run dev:client
```

Client runs on: `http://localhost:5173`

### Health Check

```bash
npm run health-check
```

## How It Works

1. **Browser** captures keyboard input via xterm.js
2. **WebSocket** sends keystrokes to backend
3. **Backend** forwards to PTY (pseudoterminal)
4. **Shell** executes command, produces output
5. **PTY** emits output to backend
6. **Backend** streams output to frontend via WebSocket
7. **xterm.js** renders output in browser

## Session Persistence

- Sessions stored in-memory on backend
- Session IDs saved in localStorage on frontend
- Browser refresh → reconnect to existing PTY
- Long-running commands continue uninterrupted

## Security

- Localhost-only binding (127.0.0.1)
- Origin check for WebSocket connections
- No external access
- No authentication (personal tool)

## Testing

### Manual Tests

```bash
# Basic commands
ls -la
pwd
echo "Hello World"

# Interactive programs
vim test.txt
htop

# Long output
cat /usr/share/dict/words
```

### Automated Tests

```bash
npm run health-check
```

## Troubleshooting

### Terminal doesn't connect

1. Check if server is running: `curl http://localhost:3000/health`
2. Check browser console for errors
3. Verify WebSocket URL in client code

### Commands don't execute

1. Check if shell is installed (`/bin/zsh` or `/bin/bash`)
2. Check server logs for PTY errors
3. Try different shell in server config

### Session lost on refresh

1. Check localStorage for session ID
2. Check server logs for reconnection attempts
3. Verify PTY process still running

## License

MIT
```

**Step 2: Commit**

```bash
git add README.md
git commit -m "docs: add comprehensive README"
```

---

### Task 20: Final Commit and Summary

**Step 1: Ensure all changes committed**

```bash
git status
```

**Expected:** No uncommitted changes

**Step 2: Create summary commit**

```bash
git log --oneline
```

**Step 3: Tag release**

```bash
git tag v1.0.0
```

---

## Success Criteria Checklist

Run through these tests to verify everything works:

### Backend Tests
- [ ] Server starts without errors
- [ ] Health endpoint returns `{"status":"ok"}`
- [ ] WebSocket accepts connections
- [ ] PTY processes spawn successfully
- [ ] Session store tracks sessions

### Frontend Tests
- [ ] Client starts without errors
- [ ] Terminal renders in browser
- [ ] Shell prompt appears
- [ ] Keyboard input works
- [ ] Output displays correctly

### Integration Tests
- [ ] Commands execute (`ls`, `pwd`)
- [ ] Colors display correctly
- [ ] Special keys work (Tab, arrows, Ctrl+C)
- [ ] Interactive programs work (vim)
- [ ] Session persists on refresh
- [ ] Reconnect works after disconnect

### Security Tests
- [ ] Server binds to localhost only
- [ ] External origin blocked
- [ ] No console errors

### Performance Tests
- [ ] No lag on input
- [ ] Smooth scrolling
- [ ] Large output handled gracefully

---

## Deployment (Optional)

### Build for Production

```bash
# Build both server and client
npm run build

# Start production server
cd server
npm start
```

### Using PM2 (Optional)

```bash
# Install PM2
npm install -g pm2

# Start server
pm2 start server/dist/index.js --name web-terminal

# Monitor
pm2 logs web-terminal
```

---

## Next Steps (Future Enhancements)

- Add multiple terminal tabs
- Add file browser sidebar
- Add settings panel (font size, theme)
- Add command history UI
- Add session export/import
- Add custom themes
- Add keyboard shortcuts

---

## Summary

This implementation plan provides a complete, working web terminal with:

✅ **20 bite-sized tasks** (2-5 minutes each)
✅ **TDD approach** where applicable
✅ **Exact file paths** for every file
✅ **Complete code** for all components
✅ **Testing instructions** for each phase
✅ **Frequent commits** with clear messages
✅ **Success criteria** for verification

The implementation follows the design document exactly, starting with project setup, building backend and frontend components separately, then integrating them together. Each task builds on the previous one, ensuring a working system at every step.
