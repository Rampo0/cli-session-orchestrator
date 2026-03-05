import { useState, useMemo } from 'react';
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

interface TreeNode {
  name: string;
  path: string;
  children: Map<string, TreeNode>;
  file?: DiffFile;
}

function buildTree(files: DiffFile[]): TreeNode {
  const root: TreeNode = { name: '', path: '', children: new Map() };

  for (const file of files) {
    const parts = file.path.split('/');
    let current = root;

    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      const isFile = i === parts.length - 1;
      const fullPath = parts.slice(0, i + 1).join('/');

      if (!current.children.has(part)) {
        current.children.set(part, {
          name: part,
          path: fullPath,
          children: new Map(),
          file: isFile ? file : undefined,
        });
      } else if (isFile) {
        current.children.get(part)!.file = file;
      }
      current = current.children.get(part)!;
    }
  }

  return collapseTree(root);
}

// Collapse single-child folders: "src" > "utils" > file.ts → "src/utils" > file.ts
function collapseTree(node: TreeNode): TreeNode {
  const newChildren = new Map<string, TreeNode>();

  for (const [, child] of node.children) {
    let collapsed = child;
    while (!collapsed.file && collapsed.children.size === 1) {
      const only = collapsed.children.values().next().value!;
      collapsed = {
        name: `${collapsed.name}/${only.name}`,
        path: only.path,
        children: only.children,
        file: only.file,
      };
    }
    newChildren.set(collapsed.name, collapseTree(collapsed));
  }

  return { ...node, children: newChildren };
}

function sortedEntries(children: Map<string, TreeNode>): TreeNode[] {
  const folders: TreeNode[] = [];
  const files: TreeNode[] = [];
  for (const child of children.values()) {
    if (child.file) files.push(child);
    else folders.push(child);
  }
  folders.sort((a, b) => a.name.localeCompare(b.name));
  files.sort((a, b) => a.name.localeCompare(b.name));
  return [...folders, ...files];
}

function TreeItem({ node, depth, selectedFile, onSelectFile }: {
  node: TreeNode;
  depth: number;
  selectedFile: string | null;
  onSelectFile: (path: string) => void;
}) {
  const [expanded, setExpanded] = useState(true);
  const isFolder = !node.file;
  const isSelected = node.file && selectedFile === node.file.path;

  const copyPath = (path: string, e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard.writeText(path);
  };

  if (isFolder) {
    const children = sortedEntries(node.children);
    return (
      <>
        <div
          onClick={() => setExpanded(!expanded)}
          style={{
            display: 'flex', alignItems: 'center', gap: '4px',
            padding: '3px 8px', paddingLeft: `${8 + depth * 12}px`,
            cursor: 'pointer', fontSize: '13px', color: '#ccc',
            userSelect: 'none',
          }}
          onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = '#2a2a2a'; }}
          onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = 'transparent'; }}
        >
          <span style={{ fontSize: '10px', width: '12px', flexShrink: 0, color: '#888' }}>
            {expanded ? '▼' : '▶'}
          </span>
          <span style={{ color: '#e8a838', fontSize: '12px', flexShrink: 0 }}>📁</span>
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {node.name}
          </span>
        </div>
        {expanded && children.map((child) => (
          <TreeItem
            key={child.path}
            node={child}
            depth={depth + 1}
            selectedFile={selectedFile}
            onSelectFile={onSelectFile}
          />
        ))}
      </>
    );
  }

  // File node
  return (
    <div
      onClick={() => onSelectFile(node.file!.path)}
      style={{
        display: 'flex', alignItems: 'center', gap: '4px',
        padding: '3px 8px', paddingLeft: `${8 + depth * 12}px`,
        cursor: 'pointer', fontSize: '13px',
        backgroundColor: isSelected ? '#37373d' : 'transparent',
        borderLeft: isSelected ? '2px solid #1e88e5' : '2px solid transparent',
      }}
      onMouseEnter={(e) => { if (!isSelected) (e.currentTarget as HTMLElement).style.backgroundColor = '#2a2a2a'; }}
      onMouseLeave={(e) => { if (!isSelected) (e.currentTarget as HTMLElement).style.backgroundColor = 'transparent'; }}
    >
      <span style={{
        fontSize: '10px', fontWeight: 700, width: '14px', textAlign: 'center',
        flexShrink: 0, color: statusColors[node.file!.status] || '#888',
      }}>
        {node.file!.status}
      </span>
      <span style={{
        overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1,
        color: statusColors[node.file!.status] || '#ccc',
      }}>
        {node.name}
      </span>
      <button
        onClick={(e) => copyPath(node.file!.path, e)}
        title="Copy file path"
        style={{
          background: 'none', border: 'none', color: '#666', cursor: 'pointer',
          padding: '0 2px', fontSize: '11px', flexShrink: 0, opacity: 0,
        }}
        onMouseEnter={(e) => { (e.target as HTMLElement).style.opacity = '1'; }}
        onMouseLeave={(e) => { (e.target as HTMLElement).style.opacity = '0'; }}
      >
        cp
      </button>
    </div>
  );
}

export function DiffFileList({ files, selectedFile, onSelectFile }: DiffFileListProps) {
  const tree = useMemo(() => buildTree(files), [files]);

  if (files.length === 0) {
    return (
      <div style={{ padding: '24px', textAlign: 'center', color: '#666', fontSize: '13px' }}>
        No changes detected
      </div>
    );
  }

  const children = sortedEntries(tree.children);

  return (
    <div style={{ overflow: 'auto', paddingTop: '4px', paddingBottom: '4px' }}>
      {children.map((child) => (
        <TreeItem
          key={child.path}
          node={child}
          depth={0}
          selectedFile={selectedFile}
          onSelectFile={onSelectFile}
        />
      ))}
    </div>
  );
}
