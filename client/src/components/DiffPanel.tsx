import { useState, useEffect, useRef, useCallback } from 'react';
import { DiffFileList } from './DiffFileList';
import { DiffViewer } from './DiffViewer';
import { DiffFile, FileDiffResult } from '../../../shared/types';
import { fetchDiffFiles, fetchFileDiff } from '../api/sessions';

interface DiffPanelProps {
  sessionId: string;
}

export function DiffPanel({ sessionId }: DiffPanelProps) {
  const [files, setFiles] = useState<DiffFile[]>([]);
  const [selectedFile, setSelectedFile] = useState<string | null>(null);
  const [fileDiff, setFileDiff] = useState<FileDiffResult | null>(null);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [loadingDiff, setLoadingDiff] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const intervalRef = useRef<NodeJS.Timeout | null>(null);

  const loadFiles = useCallback(async () => {
    setLoadingFiles(true);
    try {
      const result = await fetchDiffFiles(sessionId);
      setFiles(result.files);
    } catch {
      // silently fail on refresh
    } finally {
      setLoadingFiles(false);
    }
  }, [sessionId]);

  useEffect(() => {
    loadFiles();
  }, [loadFiles]);

  useEffect(() => {
    if (autoRefresh) {
      intervalRef.current = setInterval(loadFiles, 3000);
    }
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [autoRefresh, loadFiles]);

  useEffect(() => {
    if (!selectedFile) {
      setFileDiff(null);
      return;
    }

    setLoadingDiff(true);
    fetchFileDiff(sessionId, selectedFile)
      .then(setFileDiff)
      .catch(() => setFileDiff(null))
      .finally(() => setLoadingDiff(false));
  }, [sessionId, selectedFile]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', backgroundColor: '#1e1e1e' }}>
      {/* Header bar */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: '8px',
        padding: '6px 12px', borderBottom: '1px solid #3d3d3d',
        backgroundColor: '#252525', flexShrink: 0,
      }}>
        <span style={{ fontSize: '13px', fontWeight: 600 }}>
          Changes ({files.length})
        </span>
        <div style={{ marginLeft: 'auto', display: 'flex', gap: '8px', alignItems: 'center' }}>
          <label style={{ fontSize: '12px', color: '#aaa', display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={autoRefresh}
              onChange={(e) => setAutoRefresh(e.target.checked)}
              style={{ cursor: 'pointer' }}
            />
            Auto
          </label>
          <button
            onClick={loadFiles}
            disabled={loadingFiles}
            style={{
              padding: '4px 8px', fontSize: '12px', cursor: 'pointer',
              backgroundColor: '#3d3d3d', border: 'none', borderRadius: '4px',
              color: '#fff', opacity: loadingFiles ? 0.6 : 1,
            }}
          >
            {loadingFiles ? '...' : 'Refresh'}
          </button>
        </div>
      </div>

      {/* Content: file tree (left) + diff viewer (right) */}
      <div style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>
        {/* File tree sidebar */}
        <div style={{
          width: '240px', minWidth: '180px', flexShrink: 0,
          borderRight: '1px solid #3d3d3d', overflow: 'auto',
          backgroundColor: '#1e1e1e',
        }}>
          <DiffFileList
            files={files}
            selectedFile={selectedFile}
            onSelectFile={setSelectedFile}
          />
        </div>

        {/* Diff viewer */}
        <div style={{ flex: 1, overflow: 'hidden' }}>
          <DiffViewer diff={fileDiff} loading={loadingDiff} />
        </div>
      </div>
    </div>
  );
}
