// client/src/components/StatusBar.tsx
import { useSessionStore } from '../store/sessionStore';

export function StatusBar() {
  const isConnected = useSessionStore(state => state.isConnected);
  const sessionId = useSessionStore(state => state.sessionId);

  return (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      gap: '16px',
      padding: '8px 16px',
      backgroundColor: '#2d2d2d',
      borderTop: '1px solid #3d3d3d',
      fontSize: '12px',
      fontFamily: 'Monaco, Menlo, monospace'
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
        <div style={{
          width: '8px',
          height: '8px',
          borderRadius: '50%',
          backgroundColor: isConnected ? '#4caf50' : '#f44336'
        }} />
        <span>{isConnected ? 'Connected' : 'Disconnected'}</span>
      </div>

      {sessionId && (
        <div style={{ color: '#888' }}>
          Session: {sessionId.substring(0, 8)}...
        </div>
      )}

      <div style={{ color: '#888', marginLeft: 'auto' }}>
        Shell: zsh
      </div>
    </div>
  );
}
