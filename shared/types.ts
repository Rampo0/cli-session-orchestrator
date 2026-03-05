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
