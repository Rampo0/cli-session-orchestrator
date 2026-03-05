import { SessionInfo } from '../../../shared/types';

interface SessionCardProps {
  session: SessionInfo;
  onOpen: (id: string) => void;
  onDelete: (id: string) => void;
}

const statusColors: Record<string, string> = {
  active: '#4caf50',
  idle: '#ff9800',
  dead: '#888',
};

const statusLabels: Record<string, string> = {
  active: 'Active',
  idle: 'Idle',
  dead: 'Dead',
};

function timeAgo(dateStr: string): string {
  const seconds = Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000);
  if (seconds < 60) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

export function SessionCard({ session, onOpen, onDelete }: SessionCardProps) {
  return (
    <div style={{
      backgroundColor: '#2d2d2d', borderRadius: '8px', padding: '16px',
      border: '1px solid #3d3d3d', display: 'flex', flexDirection: 'column',
      gap: '12px', transition: 'border-color 0.2s',
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 600 }}>
          {session.worktreeName}
        </h3>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <div style={{
            width: '8px', height: '8px', borderRadius: '50%',
            backgroundColor: statusColors[session.status] || '#888',
          }} />
          <span style={{ fontSize: '12px', color: statusColors[session.status] || '#888' }}>
            {statusLabels[session.status] || session.status}
          </span>
        </div>
      </div>

      <div style={{ fontSize: '13px', color: '#aaa', display: 'flex', flexDirection: 'column', gap: '4px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <span style={{ color: '#888' }}>branch:</span>
          <span style={{ color: '#64b5f6' }}>{session.branch}</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }} title={session.repoPath}>
          <span style={{ color: '#888' }}>repo:</span>
          <span style={{
            overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '200px',
          }}>
            {session.repoPath}
          </span>
        </div>
        <div style={{ color: '#666', fontSize: '12px' }}>
          Created {timeAgo(session.createdAt)}
        </div>
      </div>

      <div style={{ display: 'flex', gap: '8px', marginTop: 'auto' }}>
        <button
          onClick={() => onOpen(session.id)}
          style={{
            flex: 1, padding: '8px', backgroundColor: '#1e88e5',
            border: 'none', borderRadius: '4px', color: '#fff',
            cursor: 'pointer', fontSize: '13px',
          }}
        >
          Open
        </button>
        <button
          onClick={() => onDelete(session.id)}
          style={{
            padding: '8px 12px', backgroundColor: 'transparent',
            border: '1px solid #3d3d3d', borderRadius: '4px', color: '#f44336',
            cursor: 'pointer', fontSize: '13px',
          }}
        >
          Delete
        </button>
      </div>
    </div>
  );
}
