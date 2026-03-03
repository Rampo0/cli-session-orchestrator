# Web Terminal Shell - Design Document

**Date:** 2026-03-03
**Type:** Personal Tool
**Purpose:** Full-featured terminal shell in web browser with persistent sessions

---

## Overview

A web-based terminal shell application that provides real shell access through a browser interface. Built as a single-user personal tool with Node.js backend and React frontend, featuring persistent sessions that survive browser refreshes.

## Technology Stack

### Backend
- **Runtime:** Node.js
- **Server:** Express
- **WebSocket:** ws (WebSocket library)
- **Terminal:** node-pty (pseudoterminal processes)
- **Language:** TypeScript

### Frontend
- **Framework:** React 18
- **Terminal Emulator:** xterm.js
- **State Management:** Zustand
- **Build Tool:** Vite
- **Language:** TypeScript

### Development
- **Package Manager:** npm workspaces
- **Process Manager:** nodemon (development), PM2 (optional production)

---

## Architecture

### High-Level Design

**Monolithic Full-Stack Architecture**
- Single repository with separate server and client workspaces
- Backend runs Node.js server with WebSocket support
- Frontend is React SPA served by Vite dev server
- Communication via WebSocket (ws://localhost:3000)

**Key Design Decisions:**
- Process-per-terminal: Each terminal gets its own PTY process
- Detached PTY: Processes run independently of WebSocket connections
- Session persistence: Session IDs stored in localStorage for reconnect
- Localhost-only: Server binds to 127.0.0.1 for security

### Project Structure

```
web-terminal/
├── server/
│   ├── src/
│   │   ├── index.ts              # Entry point
│   │   ├── pty/
│   │   │   ├── manager.ts        # PTY lifecycle management
│   │   │   └── types.ts          # PTY types
│   │   ├── websocket/
│   │   │   ├── handler.ts        # WebSocket message handler
│   │   │   └── types.ts          # Message types
│   │   └── session/
│   │       ├── store.ts          # Session registry
│   │       └── types.ts          # Session types
│   ├── package.json
│   └── tsconfig.json
│
├── client/
│   ├── src/
│   │   ├── App.tsx               # Main application
│   │   ├── components/
│   │   │   ├── Terminal.tsx      # xterm.js terminal
│   │   │   └── StatusBar.tsx     # Connection status
│   │   ├── hooks/
│   │   │   └── useWebSocket.ts   # WebSocket management
│   │   ├── store/
│   │   │   └── sessionStore.ts   # Zustand state
│   │   └── main.tsx              # Entry point
│   ├── package.json
│   ├── tsconfig.json
│   └── vite.config.ts
│
├── shared/
│   └── types.ts                  # Shared TypeScript types
│
├── scripts/
│   └── health-check.ts           # Automated verification
│
├── package.json                  # Workspace root
└── README.md
```

---

## Component Design

### Backend Components

#### 1. PTY Manager (`server/src/pty/manager.ts`)

**Responsibility:** Manage PTY process lifecycle

**Key Methods:**
- `createSession(shell, cwd)` → sessionId - Spawn new PTY process
- `getSession(sessionId)` → PTY instance - Retrieve existing session
- `writeToSession(sessionId, data)` - Send input to PTY
- `resizeSession(sessionId, cols, rows)` - Resize terminal
- `killSession(sessionId)` - Terminate PTY process

**Implementation:**
```typescript
import * as pty from 'node-pty';

class PTYManager {
  createSession(shell: string, cwd: string): Session {
    const ptyProcess = pty.spawn(shell, [], {
      name: 'xterm-256color',
      cols: 80,
      rows: 24,
      cwd: cwd,
      env: process.env
    });

    const sessionId = uuid.v4();
    const session = {
      id: sessionId,
      pty: ptyProcess,
      shell,
      cwd,
      createdAt: new Date(),
      lastActivity: new Date()
    };

    return session;
  }
}
```

#### 2. Session Store (`server/src/session/store.ts`)

**Responsibility:** In-memory session registry

**Data Structure:**
```typescript
class SessionStore {
  private sessions: Map<string, Session>;

  set(sessionId: string, session: Session): void
  get(sessionId: string): Session | undefined
  delete(sessionId: string): void
  size(): number
}
```

#### 3. WebSocket Handler (`server/src/websocket/handler.ts`)

**Responsibility:** Route WebSocket messages

**Message Types Handled:**
- CREATE_SESSION
- RECONNECT_SESSION
- INPUT
- RESIZE
- KILL_SESSION

**Output Streaming:**
- Listen to PTY `data` event
- Send OUTPUT messages to frontend
- Handle connection cleanup

### Frontend Components

#### 1. Terminal Component (`client/src/components/Terminal.tsx`)

**Responsibility:** Render xterm.js terminal

**Features:**
- xterm.js with FitAddon for auto-resize
- Theme: monokai or default
- Full viewport height
- Auto-focus on mount

**Implementation:**
```typescript
import { Terminal } from 'xterm';
import { FitAddon } from 'xterm-addon-fit';

const term = new Terminal({
  cursorBlink: true,
  fontSize: 14,
  fontFamily: 'Monaco, Menlo, monospace'
});

// Capture input and send to backend
term.onData((data) => {
  websocket.send(JSON.stringify({
    type: 'INPUT',
    payload: { sessionId, data }
  }));
});
```

#### 2. WebSocket Hook (`client/src/hooks/useWebSocket.ts`)

**Responsibility:** Manage WebSocket connection

**Features:**
- Auto-reconnect on disconnect
- Message queue for offline buffering
- Heartbeat/ping-pong
- Expose: send(), onMessage(), isConnected

#### 3. Session Store (`client/src/store/sessionStore.ts`)

**Responsibility:** Zustand state management

**State:**
- sessionId: string (stored in localStorage)
- isConnected: boolean

**Actions:**
- initSession() - Create or reconnect
- saveSession(sessionId) - Persist to localStorage

#### 4. Status Bar (`client/src/components/StatusBar.tsx`)

**Display:**
- Connection indicator (green/red dot)
- Current directory
- Shell name (zsh, bash)

---

## Communication Protocol

### WebSocket Messages

**Frontend → Backend:**

```typescript
// Create new session
{
  type: "CREATE_SESSION",
  payload: {
    shell: "/bin/zsh",
    cwd: "~"
  }
}

// Reconnect to existing session
{
  type: "RECONNECT_SESSION",
  payload: {
    sessionId: "session-123"
  }
}

// User input
{
  type: "INPUT",
  payload: {
    sessionId: "session-123",
    data: "ls -la\n"
  }
}

// Terminal resize
{
  type: "RESIZE",
  payload: {
    sessionId: "session-123",
    cols: 120,
    rows: 40
  }
}

// Kill session
{
  type: "KILL_SESSION",
  payload: {
    sessionId: "session-123"
  }
}
```

**Backend → Frontend:**

```typescript
// Session created
{
  type: "SESSION_CREATED",
  payload: {
    sessionId: "session-123",
    shell: "/bin/zsh",
    cwd: "/Users/username"
  }
}

// Session reconnected
{
  type: "SESSION_RECONNECTED",
  payload: {
    sessionId: "session-123",
    cwd: "/Users/username/projects"
  }
}

// Terminal output
{
  type: "OUTPUT",
  payload: {
    sessionId: "session-123",
    data: "file1.txt\nfile2.js\n"
  }
}

// Error occurred
{
  type: "ERROR",
  payload: {
    message: "Session not found",
    code: "SESSION_NOT_FOUND"
  }
}
```

### Keyboard Input Flow

```
Browser Keyboard Event
    ↓
xterm.js captures keypress (onData)
    ↓
WebSocket sends INPUT message
    ↓
Backend writes to PTY stdin
    ↓
Shell executes command
    ↓
PTY emits stdout/stderr
    ↓
WebSocket sends OUTPUT message
    ↓
xterm.js renders output
```

### Session Persistence Flow

```
App loads
    ↓
Read localStorage for sessionId
    ↓
If sessionId exists:
    Send RECONNECT_SESSION
    Backend finds PTY
    Resume streaming
    Terminal continues
    ↓
If no sessionId:
    Send CREATE_SESSION
    Create new PTY
    Store sessionId in localStorage
```

---

## Security

### Security Measures

**1. Localhost-Only Binding**
```typescript
server.listen(3000, '127.0.0.1', () => {
  console.log('Server running on http://localhost:3000');
});
```

**2. Origin Check**
```typescript
const wss = new WebSocket.Server({
  server,
  verifyClient: (info, callback) => {
    const origin = info.req.headers.origin;
    if (origin && origin.startsWith('http://localhost')) {
      callback(true);
    } else {
      callback(false, 403, 'Forbidden');
    }
  }
});
```

**3. No Input Sanitization**
- Pass through input directly (required for terminal functionality)
- No command filtering (personal tool)

**4. User Permissions**
- PTY runs as current user
- No privilege escalation

### Security Rationale

This is a personal tool running locally:
- No authentication needed (single user)
- No encryption needed (localhost only)
- No command filtering (full shell access intended)

---

## Performance

### Optimization Strategy

**1. Output Buffering**
- Buffer small outputs (16ms intervals)
- Send large outputs immediately
- Prevents browser overwhelm

**2. Terminal Rendering**
- xterm.js built-in optimizations
- Limit scrollback buffer (10k lines)
- Solid colors (no transparency)

**3. WebSocket Batching**
- Group rapid keystrokes (8ms batches)
- Reduce message overhead

**4. Memory Management**
- Session cleanup (24 hour max age)
- Limit concurrent sessions

### Performance Targets

| Metric | Target |
|--------|--------|
| Input latency | < 16ms |
| Output rendering | 60fps |
| Memory usage | < 100MB |
| Startup time | < 1s |

---

## Error Handling

### Backend Error Scenarios

**1. PTY Spawn Failure**
- Return error to frontend
- Try fallback shell (/bin/sh)

**2. Session Not Found**
- Create new session
- Show warning to user

**3. WebSocket Disconnect**
- Keep PTY running
- Ready for reconnect

**4. Server Shutdown**
- Kill all PTY processes gracefully

### Frontend Error Scenarios

**1. Connection Failed**
- Show "Connecting..." message
- Auto-reconnect every 5 seconds

**2. localStorage Corrupted**
- Clear localStorage
- Create new session

**3. Terminal Resize Issues**
- Minimum size check (20x5)

### Error Message Format

```typescript
{
  type: "ERROR",
  payload: {
    code: "SESSION_NOT_FOUND" | "PTY_SPAWN_FAILED" | "CONNECTION_ERROR",
    message: "Human-readable message",
    recoverable: boolean
  }
}
```

---

## Dependencies

### Backend Dependencies

```json
{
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
    "typescript": "^5.2.2",
    "tsx": "^3.12.0",
    "nodemon": "^3.0.1"
  }
}
```

### Frontend Dependencies

```json
{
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

---

## Testing Strategy

### Manual Testing (Primary)

**Critical Test Cases:**
- [ ] Terminal opens and displays shell prompt
- [ ] Typing commands works
- [ ] Refresh browser → Terminal reconnects
- [ ] Interactive programs work (vim, htop)
- [ ] Colors and formatting display correctly
- [ ] Special keys work (Tab, arrows, Ctrl+C)
- [ ] Long output scrolls smoothly

**Test Commands:**
```bash
ls -la
pwd
vim test.txt
cat /usr/share/dict/words
```

### Automated Testing (Optional)

**Health Check Script:**
- WebSocket connection test
- Session creation test
- Input/output test
- Reconnection test

---

## Implementation Roadmap

### Phase 1: Core Setup
1. Initialize project structure
2. Setup package.json and dependencies
3. Configure TypeScript
4. Create basic Express server
5. Setup React + Vite

### Phase 2: Backend
1. PTY manager (spawn processes)
2. Session store (in-memory registry)
3. WebSocket handler (message routing)
4. Basic error handling

### Phase 3: Frontend
1. xterm.js terminal component
2. WebSocket hook
3. Session store (Zustand)
4. Status bar

### Phase 4: Integration
1. Connect frontend to backend
2. Test basic commands
3. Implement reconnection logic
4. Test session persistence

### Phase 5: Polish
1. Styling and themes
2. Error messages
3. Health check script
4. Documentation

---

## Success Criteria

- [ ] Terminal opens and shows shell prompt
- [ ] Commands execute correctly
- [ ] Refresh browser → Terminal reconnects
- [ ] Interactive programs work (vim)
- [ ] No console errors
- [ ] Clean, simple UI

---

## Future Enhancements (Not in Scope)

- Multiple terminal tabs
- File browser sidebar
- Settings panel
- User authentication
- Remote access
- Session export/import
- Custom themes
- Keyboard shortcuts customization

---

## Debugging & Verification

### Health Check Script

Automated script to verify functionality:
```bash
npm run health-check
```

Tests:
1. WebSocket connection
2. Session creation
3. Input/output flow
4. Reconnection

### Debug Mode

Enable verbose logging:
```bash
DEBUG=true npm run dev:server
```

### Error Reporting

Automatic error report generation for troubleshooting.

---

## Conclusion

This design provides a solid foundation for a web-based terminal shell with:
- Simple, maintainable architecture
- Persistent sessions
- Real shell functionality
- Clean user interface
- Localhost security
- Performance optimizations

The implementation follows a phased approach, starting with core functionality and adding polish incrementally.
