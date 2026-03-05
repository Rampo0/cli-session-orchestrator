import { DiffFile } from '../../../shared/types';

interface DiffFileListProps {
  files: DiffFile[];
  selectedFile: string | null;
  onSelectFile: (path: string) => void;
}

const statusColors: Record<string, string> = {
  A: '#4caf50',
  M: '#ff9800',
  D: '#f44336',
  R: '#64b5f6',
  C: '#64b5f6',
};

const statusLabels: Record<string, string> = {
  A: 'Added',
  M: 'Modified',
  D: 'Deleted',
  R: 'Renamed',
  C: 'Copied',
};

export function DiffFileList({ files, selectedFile, onSelectFile }: DiffFileListProps) {
  const copyPath = (path: string, e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard.writeText(path);
  };

  if (files.length === 0) {
    return (
      <div style={{ padding: '24px', textAlign: 'center', color: '#888' }}>
        No changes detected
      </div>
    );
  }

  return (
    <div style={{ overflow: 'auto' }}>
      {files.map((file) => (
        <div
          key={file.path}
          onClick={() => onSelectFile(file.path)}
          style={{
            display: 'flex', alignItems: 'center', gap: '8px',
            padding: '6px 12px', cursor: 'pointer',
            backgroundColor: selectedFile === file.path ? '#3d3d3d' : 'transparent',
            borderLeft: selectedFile === file.path ? '2px solid #1e88e5' : '2px solid transparent',
          }}
        >
          <span
            title={statusLabels[file.status]}
            style={{
              fontSize: '11px', fontWeight: 700, color: statusColors[file.status] || '#888',
              width: '16px', textAlign: 'center', flexShrink: 0,
            }}
          >
            {file.status}
          </span>
          <span style={{
            fontSize: '13px', overflow: 'hidden', textOverflow: 'ellipsis',
            whiteSpace: 'nowrap', flex: 1,
          }}>
            {file.path}
          </span>
          <button
            onClick={(e) => copyPath(file.path, e)}
            title="Copy file path"
            style={{
              background: 'none', border: 'none', color: '#888', cursor: 'pointer',
              padding: '2px 4px', fontSize: '12px', flexShrink: 0, opacity: 0.6,
            }}
            onMouseEnter={(e) => { (e.target as HTMLElement).style.opacity = '1'; }}
            onMouseLeave={(e) => { (e.target as HTMLElement).style.opacity = '0.6'; }}
          >
            copy
          </button>
        </div>
      ))}
    </div>
  );
}
