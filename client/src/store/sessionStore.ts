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
