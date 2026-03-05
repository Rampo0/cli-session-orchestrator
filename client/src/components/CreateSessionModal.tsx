import { useState, FormEvent } from 'react';

interface CreateSessionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (repoPath: string, branch: string, worktreeName: string) => Promise<void>;
}

export function CreateSessionModal({ isOpen, onClose, onSubmit }: CreateSessionModalProps) {
  const [repoPath, setRepoPath] = useState('');
  const [branch, setBranch] = useState('');
  const [worktreeName, setWorktreeName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleBranchChange = (value: string) => {
    setBranch(value);
    const autoName = value.split('/').pop() || value;
    setWorktreeName(autoName);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      await onSubmit(repoPath, branch, worktreeName);
      setRepoPath('');
      setBranch('');
      setWorktreeName('');
      onClose();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div style={{
      position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.6)',
      display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000,
    }} onClick={onClose}>
      <div style={{
        backgroundColor: '#2d2d2d', borderRadius: '8px', padding: '24px',
        width: '480px', maxWidth: '90vw',
      }} onClick={(e) => e.stopPropagation()}>
        <h2 style={{ margin: '0 0 16px', fontSize: '18px' }}>New Session</h2>

        <form onSubmit={handleSubmit}>
          <div style={{ marginBottom: '12px' }}>
            <label style={{ display: 'block', marginBottom: '4px', fontSize: '13px', color: '#aaa' }}>
              Repository Path
            </label>
            <input
              type="text"
              value={repoPath}
              onChange={(e) => setRepoPath(e.target.value)}
              placeholder="/path/to/repository"
              required
              style={{
                width: '100%', padding: '8px 12px', backgroundColor: '#1e1e1e',
                border: '1px solid #3d3d3d', borderRadius: '4px', color: '#fff',
                fontSize: '14px', outline: 'none', boxSizing: 'border-box',
              }}
            />
          </div>

          <div style={{ marginBottom: '12px' }}>
            <label style={{ display: 'block', marginBottom: '4px', fontSize: '13px', color: '#aaa' }}>
              Branch Name
            </label>
            <input
              type="text"
              value={branch}
              onChange={(e) => handleBranchChange(e.target.value)}
              placeholder="feature/my-feature"
              required
              style={{
                width: '100%', padding: '8px 12px', backgroundColor: '#1e1e1e',
                border: '1px solid #3d3d3d', borderRadius: '4px', color: '#fff',
                fontSize: '14px', outline: 'none', boxSizing: 'border-box',
              }}
            />
          </div>

          <div style={{ marginBottom: '16px' }}>
            <label style={{ display: 'block', marginBottom: '4px', fontSize: '13px', color: '#aaa' }}>
              Worktree Name
            </label>
            <input
              type="text"
              value={worktreeName}
              onChange={(e) => setWorktreeName(e.target.value)}
              placeholder="my-feature"
              required
              style={{
                width: '100%', padding: '8px 12px', backgroundColor: '#1e1e1e',
                border: '1px solid #3d3d3d', borderRadius: '4px', color: '#fff',
                fontSize: '14px', outline: 'none', boxSizing: 'border-box',
              }}
            />
          </div>

          {error && (
            <div style={{
              marginBottom: '12px', padding: '8px 12px', backgroundColor: 'rgba(244,67,54,0.15)',
              border: '1px solid #f44336', borderRadius: '4px', color: '#f44336', fontSize: '13px',
            }}>
              {error}
            </div>
          )}

          <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
            <button
              type="button"
              onClick={onClose}
              style={{
                padding: '8px 16px', backgroundColor: 'transparent',
                border: '1px solid #3d3d3d', borderRadius: '4px', color: '#aaa',
                cursor: 'pointer', fontSize: '14px',
              }}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              style={{
                padding: '8px 16px', backgroundColor: '#4caf50',
                border: 'none', borderRadius: '4px', color: '#fff',
                cursor: submitting ? 'not-allowed' : 'pointer', fontSize: '14px',
                opacity: submitting ? 0.6 : 1,
              }}
            >
              {submitting ? 'Creating...' : 'Create Session'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
