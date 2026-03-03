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
