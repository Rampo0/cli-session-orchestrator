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
