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
