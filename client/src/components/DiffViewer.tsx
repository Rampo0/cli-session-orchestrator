import { useState } from 'react';
import { FileDiffResult } from '../../../shared/types';

interface DiffViewerProps {
  diff: FileDiffResult | null;
  loading: boolean;
}

interface DiffLine {
  type: 'add' | 'remove' | 'context' | 'header';
  content: string;
  oldLineNo?: number;
  newLineNo?: number;
}

function parseDiff(patch: string): DiffLine[] {
  if (!patch) return [];
  const lines = patch.split('\n');
  const result: DiffLine[] = [];
  let oldLine = 0;
  let newLine = 0;

  for (const line of lines) {
    if (line.startsWith('@@')) {
      const match = line.match(/@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/);
      if (match) {
        oldLine = parseInt(match[1], 10);
        newLine = parseInt(match[2], 10);
      }
      result.push({ type: 'header', content: line });
    } else if (line.startsWith('+') && !line.startsWith('+++')) {
      result.push({ type: 'add', content: line.slice(1), newLineNo: newLine });
      newLine++;
    } else if (line.startsWith('-') && !line.startsWith('---')) {
      result.push({ type: 'remove', content: line.slice(1), oldLineNo: oldLine });
      oldLine++;
    } else if (line.startsWith('diff ') || line.startsWith('index ') || line.startsWith('---') || line.startsWith('+++')) {
      // skip diff headers
    } else {
      result.push({ type: 'context', content: line.startsWith(' ') ? line.slice(1) : line, oldLineNo: oldLine, newLineNo: newLine });
      oldLine++;
      newLine++;
    }
  }
  return result;
}

const bgColors: Record<string, string> = {
  add: 'rgba(76, 175, 80, 0.15)',
  remove: 'rgba(244, 67, 54, 0.15)',
  context: 'transparent',
  header: 'rgba(30, 136, 229, 0.1)',
};

const lineNoStyle: React.CSSProperties = {
  display: 'inline-block', width: '48px', textAlign: 'right',
  color: '#555', fontSize: '12px', paddingRight: '8px',
  userSelect: 'none', flexShrink: 0,
};

export function DiffViewer({ diff, loading }: DiffViewerProps) {
  const [viewMode, setViewMode] = useState<'unified' | 'split'>('unified');

  if (loading) {
    return <div style={{ padding: '24px', textAlign: 'center', color: '#888' }}>Loading diff...</div>;
  }

  if (!diff) {
    return <div style={{ padding: '24px', textAlign: 'center', color: '#888' }}>Select a file to view diff</div>;
  }

  if (diff.isBinary) {
    return <div style={{ padding: '24px', textAlign: 'center', color: '#888' }}>Binary file changed</div>;
  }

  if (!diff.patch) {
    return <div style={{ padding: '24px', textAlign: 'center', color: '#888' }}>No diff available</div>;
  }

  const lines = parseDiff(diff.patch);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <div style={{
        display: 'flex', alignItems: 'center', gap: '8px',
        padding: '6px 12px', borderBottom: '1px solid #3d3d3d',
        backgroundColor: '#252525', flexShrink: 0,
      }}>
        <button
          onClick={() => setViewMode('unified')}
          style={{
            padding: '4px 12px', fontSize: '12px', cursor: 'pointer',
            backgroundColor: viewMode === 'unified' ? '#3d3d3d' : 'transparent',
            border: '1px solid #3d3d3d', borderRadius: '4px', color: '#fff',
          }}
        >
          Unified
        </button>
        <button
          onClick={() => setViewMode('split')}
          style={{
            padding: '4px 12px', fontSize: '12px', cursor: 'pointer',
            backgroundColor: viewMode === 'split' ? '#3d3d3d' : 'transparent',
            border: '1px solid #3d3d3d', borderRadius: '4px', color: '#fff',
          }}
        >
          Side-by-Side
        </button>
        {diff.isTruncated && (
          <span style={{ fontSize: '12px', color: '#ff9800', marginLeft: 'auto' }}>
            Diff truncated (showing first 10,000 lines)
          </span>
        )}
      </div>

      <div style={{
        flex: 1, overflow: 'auto', fontFamily: 'Monaco, Menlo, monospace',
        fontSize: '13px', lineHeight: '20px',
      }}>
        {viewMode === 'unified' ? (
          <UnifiedView lines={lines} />
        ) : (
          <SplitView lines={lines} />
        )}
      </div>
    </div>
  );
}

function UnifiedView({ lines }: { lines: DiffLine[] }) {
  return (
    <div>
      {lines.map((line, i) => (
        <div key={i} style={{
          display: 'flex', backgroundColor: bgColors[line.type],
          padding: '0 12px', whiteSpace: 'pre',
        }}>
          {line.type === 'header' ? (
            <span style={{ color: '#64b5f6', fontSize: '12px' }}>{line.content}</span>
          ) : (
            <>
              <span style={lineNoStyle}>{line.oldLineNo ?? ''}</span>
              <span style={lineNoStyle}>{line.newLineNo ?? ''}</span>
              <span style={{
                color: line.type === 'add' ? '#4caf50' : line.type === 'remove' ? '#f44336' : '#ddd',
              }}>
                {line.type === 'add' ? '+' : line.type === 'remove' ? '-' : ' '}{line.content}
              </span>
            </>
          )}
        </div>
      ))}
    </div>
  );
}

function SplitView({ lines }: { lines: DiffLine[] }) {
  const leftLines: (DiffLine | null)[] = [];
  const rightLines: (DiffLine | null)[] = [];

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (line.type === 'header') {
      leftLines.push(line);
      rightLines.push(line);
      i++;
    } else if (line.type === 'context') {
      leftLines.push(line);
      rightLines.push(line);
      i++;
    } else if (line.type === 'remove') {
      const removes: DiffLine[] = [];
      while (i < lines.length && lines[i].type === 'remove') {
        removes.push(lines[i]);
        i++;
      }
      const adds: DiffLine[] = [];
      while (i < lines.length && lines[i].type === 'add') {
        adds.push(lines[i]);
        i++;
      }
      const max = Math.max(removes.length, adds.length);
      for (let j = 0; j < max; j++) {
        leftLines.push(j < removes.length ? removes[j] : null);
        rightLines.push(j < adds.length ? adds[j] : null);
      }
    } else if (line.type === 'add') {
      leftLines.push(null);
      rightLines.push(line);
      i++;
    } else {
      i++;
    }
  }

  return (
    <div style={{ display: 'flex' }}>
      <div style={{ flex: 1, borderRight: '1px solid #3d3d3d' }}>
        {leftLines.map((line, idx) => (
          <div key={idx} style={{
            display: 'flex', padding: '0 8px', whiteSpace: 'pre', minHeight: '20px',
            backgroundColor: line?.type === 'remove' ? bgColors.remove : line?.type === 'header' ? bgColors.header : 'transparent',
          }}>
            {line?.type === 'header' ? (
              <span style={{ color: '#64b5f6', fontSize: '12px' }}>{line.content}</span>
            ) : line ? (
              <>
                <span style={lineNoStyle}>{line.oldLineNo ?? ''}</span>
                <span style={{ color: line.type === 'remove' ? '#f44336' : '#ddd' }}>
                  {line.type === 'remove' ? '-' : ' '}{line.content}
                </span>
              </>
            ) : null}
          </div>
        ))}
      </div>
      <div style={{ flex: 1 }}>
        {rightLines.map((line, idx) => (
          <div key={idx} style={{
            display: 'flex', padding: '0 8px', whiteSpace: 'pre', minHeight: '20px',
            backgroundColor: line?.type === 'add' ? bgColors.add : line?.type === 'header' ? bgColors.header : 'transparent',
          }}>
            {line?.type === 'header' ? (
              <span style={{ color: '#64b5f6', fontSize: '12px' }}>{line.content}</span>
            ) : line ? (
              <>
                <span style={lineNoStyle}>{line.newLineNo ?? ''}</span>
                <span style={{ color: line.type === 'add' ? '#4caf50' : '#ddd' }}>
                  {line.type === 'add' ? '+' : ' '}{line.content}
                </span>
              </>
            ) : null}
          </div>
        ))}
      </div>
    </div>
  );
}
