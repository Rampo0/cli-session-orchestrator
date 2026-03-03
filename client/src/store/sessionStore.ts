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
