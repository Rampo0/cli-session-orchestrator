# Multi-Session Git Worktree Design

## Overview

Evolve the single-session web terminal into a multi-session workspace manager with git worktree integration. Each session is tied to a git worktree, providing a terminal and a live git diff view against the repository's default branch.

## Architecture

The stack stays the same: React + Express + WebSocket + node-pty. New additions:

- **Git service** (server) — worktree creation, branch detection, diff computation via `child_process` git commands
- **REST API** (server) — session CRUD and git diff endpoints
- **React Router** (client) — session list and session detail pages
- **Zustand store expansion** (client) — manages multiple sessions

### Session Creation Flow

1. User fills form: repo path, branch name, worktree name
2. Server validates repo path exists and is a git repo
3. Server detects default branch (`git symbolic-ref refs/remotes/origin/HEAD`, fallback to `main`/`master`)
4. Server runs `git worktree add <worktrees-dir>/<name> -b <branch>`
5. Server spawns PTY at worktree path
6. Client connects via WebSocket to that session's PTY

## Session List Page

**Route:** `/`

### Layout

Full page with top header bar and card grid below.

**Header bar:**
- App title ("CLI Sessions")
- "New Session" button (opens create modal)
- "Delete All" button (with confirmation dialog)

**Session cards** in responsive grid (2-3 columns). Each card shows:
- Worktree name (card title)
- Branch name with git branch icon
- Repo path (truncated, tooltip for full path)
- Created date (relative)
- Status indicator:
  - Green dot + "Active" — PTY alive, receiving output
  - Yellow dot + "Idle" — PTY alive, no output for 5+ seconds (AI agent done)
  - Gray dot + "Dead" — PTY process exited
- Actions: "Open" navigates to `/session/:id`, trash icon to delete (with confirmation)

### Status Detection

Server tracks `lastOutputAt` on each PTY. When `Date.now() - lastOutputAt > 5000`, status is `idle`. Status changes are pushed to all connected clients via WebSocket `SESSION_STATUS` messages.

### Create Session Modal

Three fields:
1. **Repository path** — text input, validated on submit (exists + is git repo)
2. **Branch name** — text input (feature branch to create/checkout)
3. **Worktree name** — text input, auto-populated from branch name (e.g., `feature/multi-session` -> `multi-session`), editable

### Delete Behavior

- **Single delete:** kills PTY, runs `git worktree remove`, deletes session from store
- **Delete all:** same for all sessions, with confirmation dialog

## Session Detail Page

**Route:** `/session/:id`

### Layout

Split pane — terminal (left), git diff panel (right), draggable resizer. Default 50/50 split.

**Top bar:**
- Back arrow -> `/` (session list)
- Session info: worktree name, branch name, repo path
- Status indicator (same as card)

### Left Panel: Terminal

- xterm.js terminal connected to session's PTY via WebSocket
- Full resize support (window resize + pane drag)

### Right Panel: Git Diff

**Top section — File list:**
- Changed files between session's branch and default branch
- Each row shows:
  - Status icon: A (added/green), M (modified/yellow), D (deleted/red)
  - File path (relative to repo root)
  - "Copy path" button (copies to clipboard)
- Clicking a file shows its diff below

**Bottom section — Diff viewer:**
- Toggle: "Unified" / "Side-by-side"
- Syntax-highlighted diff with line numbers
- Added lines green background, removed lines red background

**Refresh behavior:**
- Auto-refresh toggle (on by default) — polls every 3 seconds
- Manual refresh button always visible
- Subtle spinner during fetch

## Server API

### REST Endpoints

```
POST   /api/sessions          — Create session (repoPath, branch, worktreeName)
GET    /api/sessions          — List all sessions
GET    /api/sessions/:id      — Get session details + status
DELETE /api/sessions/:id      — Delete session (kills PTY, removes worktree)
DELETE /api/sessions          — Delete all sessions

GET    /api/sessions/:id/diff          — List changed files
GET    /api/sessions/:id/diff/:file    — Get diff for specific file
```

### WebSocket Protocol

Existing message types remain. Additions:

| Type | Direction | Purpose |
|------|-----------|---------|
| `CREATE_SESSION` | client->server | Now includes `repoPath`, `branch`, `worktreeName` |
| `SESSION_STATUS` | server->client | Broadcasts status changes (active/idle/dead) |
| `LIST_SESSIONS` | client->server | Request current session list |
| `SESSIONS_UPDATE` | server->client | Pushed when any session's status changes |

### Git Service

All operations via `child_process.execFile`:
- `git -C <repoPath> symbolic-ref refs/remotes/origin/HEAD` — detect default branch
- `git -C <repoPath> worktree add <path> -b <branch>` — create worktree
- `git -C <repoPath> diff --name-status <default>..<branch>` — changed files
- `git -C <repoPath> diff <default>..<branch> -- <file>` — file diff

## Client Components

### Routes

```
/                  -> SessionListPage
/session/:id       -> SessionDetailPage
```

### New Components

- `SessionListPage` — card grid + header
- `SessionCard` — individual card with status, info, actions
- `CreateSessionModal` — form dialog
- `SessionDetailPage` — split pane container
- `DiffPanel` — file list + diff viewer
- `DiffFileList` — changed files with status icons + copy button
- `DiffViewer` — unified or side-by-side diff (using `react-diff-view` library)
- `SplitPane` — draggable resizer

### State Management

Global Zustand store for session list:

```typescript
interface AppState {
  sessions: SessionInfo[];
  fetchSessions: () => Promise<void>;
  createSession: (params) => Promise<string>;
  deleteSession: (id: string) => Promise<void>;
  deleteAllSessions: () => Promise<void>;
}
```

Terminal/WebSocket state local to `SessionDetailPage`. Diff state local to `DiffPanel`.

## Error Handling

### Worktree Creation

- Path doesn't exist -> "Path does not exist"
- Not a git repo -> "Not a git repository"
- Branch already checked out -> "Branch already checked out in another worktree"
- No remote origin -> fallback to local `main`/`master`

### Session Lifecycle

- PTY dies unexpectedly -> status updates to `dead`, terminal shows "Process exited"
- Delete with dead PTY -> skip kill, still remove worktree
- Worktree removal fails -> force remove with `--force`, log warning

### Git Diff Edge Cases

- No changes -> "No changes detected"
- Binary files -> "Binary file changed"
- Deleted files -> show full content as removed
- Large diffs -> truncate at 10,000 lines

### WebSocket Reconnection

- Reconnect every 2 seconds on disconnect
- Re-fetch session list on reconnect
- Re-attach to PTY output stream

### Server Lifecycle

- Graceful shutdown kills all PTY processes
- Worktrees persist across server restarts
- On startup, scan sessions and mark dead PTYs
