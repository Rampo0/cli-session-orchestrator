import * as pty from 'node-pty';
import { SessionStatus, SessionInfo } from '../../../shared/types';

const MAX_SCROLLBACK_BYTES = 512 * 1024; // 512KB buffer limit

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
  outputBuffer: string[];
  outputBufferSize: number;
}

export function appendToBuffer(session: Session, data: string): void {
  session.outputBuffer.push(data);
  session.outputBufferSize += data.length;

  // Trim buffer if it exceeds the limit
  while (session.outputBufferSize > MAX_SCROLLBACK_BYTES && session.outputBuffer.length > 1) {
    const removed = session.outputBuffer.shift()!;
    session.outputBufferSize -= removed.length;
  }
}

export function getBufferedOutput(session: Session): string {
  return session.outputBuffer.join('');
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
