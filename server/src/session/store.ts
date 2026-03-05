import { Session, sessionToInfo, computeStatus } from './types';
import { SessionInfo, SessionStatus } from '../../../shared/types';

type StatusChangeCallback = (sessionId: string, status: SessionStatus) => void;

export class SessionStore {
  private sessions: Map<string, Session> = new Map();
  private statusCallbacks: StatusChangeCallback[] = [];
  private statusInterval: NodeJS.Timeout | null = null;

  constructor() {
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
