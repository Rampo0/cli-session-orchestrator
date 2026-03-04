import { useEffect, useRef, useCallback } from 'react';
import { Terminal, TerminalHandle } from './components/Terminal';
import { StatusBar } from './components/StatusBar';
import { useWebSocket } from './hooks/useWebSocket';
import { useSessionStore } from './store/sessionStore';
import { WebSocketMessage } from '../../shared/types';

function App() {
  console.log('[App] Component render');
  const terminalRef = useRef<TerminalHandle>(null);
  const { isConnected, send, onMessage } = useWebSocket('ws://localhost:3000');
  const {
    sessionId,
    loadSessionFromStorage,
    saveSessionToStorage,
    setIsConnected
  } = useSessionStore();

  // Load session from localStorage on mount
  useEffect(() => {
    loadSessionFromStorage();
  }, [loadSessionFromStorage]);

  // Update connection status
  useEffect(() => {
    console.log('[App] Connection effect running, isConnected:', isConnected, 'sessionId:', sessionId);
    setIsConnected(isConnected);

    // When connected, create or reconnect session
    if (isConnected && !sessionId) {
      console.log('[App] Sending CREATE_SESSION');
      // Create new session
      send({
        type: 'CREATE_SESSION',
        payload: {
          shell: '/bin/zsh',
          cwd: '~'  // Server will expand ~ to home directory
        }
      });
    } else if (isConnected && sessionId) {
      console.log('[App] Sending RECONNECT_SESSION');
      // Reconnect to existing session
      send({
        type: 'RECONNECT_SESSION',
        payload: { sessionId }
      });
    }
  }, [isConnected, sessionId]); // Remove send and setIsConnected from dependencies

  // Handle incoming messages
  useEffect(() => {
    const cleanup = onMessage((message: WebSocketMessage) => {
      switch (message.type) {
        case 'SESSION_CREATED':
          saveSessionToStorage(message.payload.sessionId);
          console.log('[App] Session created:', message.payload.sessionId);
          break;

        case 'SESSION_RECONNECTED':
          console.log('[App] Session reconnected:', message.payload.sessionId);
          break;

        case 'OUTPUT':
          if (terminalRef.current) {
            terminalRef.current.write(message.payload.data);
          }
          break;

        case 'ERROR':
          console.error('[App] Error:', message.payload.message);
          // If session not found, clear and create new
          if (message.payload.code === 'SESSION_NOT_FOUND') {
            useSessionStore.getState().clearSession();
          }
          break;
      }
    });

    return cleanup;
  }, [onMessage, saveSessionToStorage]);

  // Handle terminal input
  const handleInput = useCallback((data: string) => {
    // Use current sessionId from store, not from closure
    const currentSessionId = useSessionStore(state => state.sessionId);

    if (currentSessionId) {
      send({
        type: 'INPUT',
        payload: { sessionId: currentSessionId, data }
      });
    }
  }, []);

  // Handle terminal resize
  const handleResize = useCallback((cols: number, rows: number) => {
    // Use current sessionId from store, not from closure
    const currentSessionId = useSessionStore(state => state.sessionId);

    if (currentSessionId) {
      send({
        type: 'RESIZE',
        payload: { sessionId: currentSessionId, cols, rows }
      });
    }
  }, []);

  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      width: '100%',
      height: '100%'
    }}>
      <div style={{ flex: 1, overflow: 'hidden' }}>
        <Terminal
          ref={terminalRef}
          onInput={handleInput}
          onResize={handleResize}
        />
      </div>
      <StatusBar />
    </div>
  );
}

export default App;
