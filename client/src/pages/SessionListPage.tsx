import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSessionStore } from '../store/sessionStore';
import { useWebSocket } from '../hooks/useWebSocket';
import { SessionCard } from '../components/SessionCard';
import { CreateSessionModal } from '../components/CreateSessionModal';
import { WebSocketMessage } from '../../../shared/types';

export function SessionListPage() {
  const navigate = useNavigate();
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showDeleteAllConfirm, setShowDeleteAllConfirm] = useState(false);
  const {
    sessions, loading, error,
    fetchSessions, createSession, deleteSession, deleteAllSessions,
    updateSessionStatus, clearError,
  } = useSessionStore();

  const { onMessage } = useWebSocket('ws://localhost:3000');

  useEffect(() => {
    fetchSessions();
  }, [fetchSessions]);

  useEffect(() => {
    const cleanup = onMessage((message: WebSocketMessage) => {
      if (message.type === 'SESSION_STATUS') {
        updateSessionStatus(message.payload.sessionId, message.payload.status);
      }
      if (message.type === 'SESSIONS_UPDATE') {
        fetchSessions();
      }
    });
    return cleanup;
  }, [onMessage, updateSessionStatus, fetchSessions]);

  const handleCreate = async (repoPath: string, branch: string, worktreeName: string) => {
    const session = await createSession(repoPath, branch, worktreeName);
    navigate(`/session/${session.id}`);
  };

  const handleDelete = async (id: string) => {
    if (confirm('Delete this session? This will remove the worktree.')) {
      await deleteSession(id);
    }
  };

  const handleDeleteAll = async () => {
    await deleteAllSessions();
    setShowDeleteAllConfirm(false);
  };

  return (
    <div style={{ height: '100vh', display: 'flex', flexDirection: 'column' }}>
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '16px 24px', borderBottom: '1px solid #3d3d3d', backgroundColor: '#252525',
      }}>
        <h1 style={{ margin: 0, fontSize: '20px', fontWeight: 600 }}>CLI Sessions</h1>
        <div style={{ display: 'flex', gap: '8px' }}>
          {sessions.length > 0 && (
            <button
              onClick={() => setShowDeleteAllConfirm(true)}
              style={{
                padding: '8px 16px', backgroundColor: 'transparent',
                border: '1px solid #f44336', borderRadius: '4px',
                color: '#f44336', cursor: 'pointer', fontSize: '13px',
              }}
            >
              Delete All
            </button>
          )}
          <button
            onClick={() => setShowCreateModal(true)}
            style={{
              padding: '8px 16px', backgroundColor: '#4caf50',
              border: 'none', borderRadius: '4px', color: '#fff',
              cursor: 'pointer', fontSize: '13px',
            }}
          >
            + New Session
          </button>
        </div>
      </div>

      {error && (
        <div style={{
          padding: '8px 24px', backgroundColor: 'rgba(244,67,54,0.15)',
          color: '#f44336', fontSize: '13px', display: 'flex',
          justifyContent: 'space-between', alignItems: 'center',
        }}>
          <span>{error}</span>
          <button onClick={clearError} style={{
            background: 'none', border: 'none', color: '#f44336',
            cursor: 'pointer', fontSize: '16px',
          }}>x</button>
        </div>
      )}

      <div style={{ flex: 1, overflow: 'auto', padding: '24px' }}>
        {loading && sessions.length === 0 ? (
          <div style={{ textAlign: 'center', color: '#888', padding: '48px' }}>
            Loading sessions...
          </div>
        ) : sessions.length === 0 ? (
          <div style={{ textAlign: 'center', color: '#888', padding: '48px' }}>
            <p style={{ fontSize: '16px', marginBottom: '8px' }}>No sessions yet</p>
            <p style={{ fontSize: '13px' }}>Create a new session to get started</p>
          </div>
        ) : (
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))',
            gap: '16px',
          }}>
            {sessions.map((session) => (
              <SessionCard
                key={session.id}
                session={session}
                onOpen={(id) => navigate(`/session/${id}`)}
                onDelete={handleDelete}
              />
            ))}
          </div>
        )}
      </div>

      <CreateSessionModal
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        onSubmit={handleCreate}
      />

      {showDeleteAllConfirm && (
        <div style={{
          position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.6)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000,
        }}>
          <div style={{
            backgroundColor: '#2d2d2d', borderRadius: '8px', padding: '24px',
            width: '400px',
          }}>
            <h3 style={{ margin: '0 0 12px' }}>Delete All Sessions?</h3>
            <p style={{ color: '#aaa', fontSize: '14px', marginBottom: '16px' }}>
              This will remove all worktrees and kill all terminal processes. This cannot be undone.
            </p>
            <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
              <button
                onClick={() => setShowDeleteAllConfirm(false)}
                style={{
                  padding: '8px 16px', backgroundColor: 'transparent',
                  border: '1px solid #3d3d3d', borderRadius: '4px', color: '#aaa', cursor: 'pointer',
                }}
              >
                Cancel
              </button>
              <button
                onClick={handleDeleteAll}
                style={{
                  padding: '8px 16px', backgroundColor: '#f44336',
                  border: 'none', borderRadius: '4px', color: '#fff', cursor: 'pointer',
                }}
              >
                Delete All
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
