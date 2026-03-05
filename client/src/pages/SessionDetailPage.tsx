import { useEffect, useRef, useCallback, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Terminal, TerminalHandle } from '../components/Terminal';
import { DiffPanel } from '../components/DiffPanel';
import { SplitPane } from '../components/SplitPane';
import { useWebSocket } from '../hooks/useWebSocket';
import { SessionInfo, WebSocketMessage } from '../../../shared/types';
import { fetchSession } from '../api/sessions';

const statusColors: Record<string, string> = {
  active: '#4caf50',
  idle: '#ff9800',
  dead: '#888',
};

export function SessionDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const terminalRef = useRef<TerminalHandle>(null);
  const { isConnected, send, onMessage } = useWebSocket('ws://localhost:3000');
  const [session, setSession] = useState<SessionInfo | null>(null);
  const [status, setStatus] = useState<string>('active');
  const connectedRef = useRef(false);

  useEffect(() => {
    if (!id) return;
    fetchSession(id).then(setSession).catch(() => navigate('/'));
  }, [id, navigate]);

  useEffect(() => {
    if (!isConnected || !id || connectedRef.current) return;
    connectedRef.current = true;

    send({
      type: 'RECONNECT_SESSION',
      payload: { sessionId: id },
    });
  }, [isConnected, id, send]);

  useEffect(() => {
    return () => { connectedRef.current = false; };
  }, []);

  useEffect(() => {
    const cleanup = onMessage((message: WebSocketMessage) => {
      switch (message.type) {
        case 'SESSION_RECONNECTED':
          break;

        case 'OUTPUT':
          if (message.payload.sessionId === id && terminalRef.current) {
            terminalRef.current.write(message.payload.data);
          }
          break;

        case 'SESSION_STATUS':
          if (message.payload.sessionId === id) {
            setStatus(message.payload.status);
          }
          break;

        case 'ERROR':
          if (message.payload.code === 'SESSION_NOT_FOUND') {
            navigate('/');
          }
          break;
      }
    });
    return cleanup;
  }, [onMessage, id, navigate]);

  const handleInput = useCallback((data: string) => {
    if (id) {
      send({ type: 'INPUT', payload: { sessionId: id, data } });
    }
  }, [id, send]);

  const handleResize = useCallback((cols: number, rows: number) => {
    if (id) {
      send({ type: 'RESIZE', payload: { sessionId: id, cols, rows } });
    }
  }, [id, send]);

  if (!id) return null;

  return (
    <div style={{ height: '100vh', display: 'flex', flexDirection: 'column' }}>
      <div style={{
        display: 'flex', alignItems: 'center', gap: '16px',
        padding: '8px 16px', borderBottom: '1px solid #3d3d3d',
        backgroundColor: '#252525', flexShrink: 0,
      }}>
        <button
          onClick={() => navigate('/')}
          style={{
            background: 'none', border: 'none', color: '#aaa',
            cursor: 'pointer', fontSize: '18px', padding: '4px',
          }}
        >
          &#8592;
        </button>
        {session && (
          <>
            <span style={{ fontWeight: 600, fontSize: '14px' }}>{session.worktreeName}</span>
            <span style={{ color: '#64b5f6', fontSize: '13px' }}>{session.branch}</span>
            <span style={{ color: '#666', fontSize: '12px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '300px' }} title={session.repoPath}>
              {session.repoPath}
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: '4px', marginLeft: 'auto' }}>
              <div style={{
                width: '8px', height: '8px', borderRadius: '50%',
                backgroundColor: statusColors[status] || '#888',
              }} />
              <span style={{ fontSize: '12px', color: statusColors[status] || '#888' }}>
                {status}
              </span>
            </div>
          </>
        )}
        {!isConnected && (
          <span style={{ color: '#f44336', fontSize: '12px', marginLeft: 'auto' }}>
            Disconnected — reconnecting...
          </span>
        )}
      </div>

      <div style={{ flex: 1, overflow: 'hidden' }}>
        <SplitPane
          defaultSplit={40}
          left={
            <Terminal
              ref={terminalRef}
              onInput={handleInput}
              onResize={handleResize}
            />
          }
          right={<DiffPanel sessionId={id} />}
        />
      </div>
    </div>
  );
}
