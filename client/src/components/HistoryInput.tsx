import { useState, useRef, useEffect } from 'react';

interface HistoryInputProps {
  value: string;
  onChange: (value: string) => void;
  storageKey: string;
  placeholder?: string;
  required?: boolean;
  maxHistory?: number;
}

const inputStyle: React.CSSProperties = {
  width: '100%', padding: '8px 12px', backgroundColor: '#1e1e1e',
  border: '1px solid #3d3d3d', borderRadius: '4px', color: '#fff',
  fontSize: '14px', outline: 'none', boxSizing: 'border-box',
};

function getHistory(key: string): string[] {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveToHistory(key: string, value: string, max = 20): void {
  if (!value.trim()) return;
  const history = getHistory(key);
  const filtered = history.filter((h) => h !== value);
  filtered.unshift(value);
  localStorage.setItem(key, JSON.stringify(filtered.slice(0, max)));
}

export function HistoryInput({
  value, onChange, storageKey, placeholder, required, maxHistory = 20,
}: HistoryInputProps) {
  const [open, setOpen] = useState(false);
  const [history, setHistory] = useState<string[]>([]);
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleFocus = () => {
    const items = getHistory(storageKey);
    setHistory(items.slice(0, maxHistory));
    if (items.length > 0) setOpen(true);
  };

  const filtered = value
    ? history.filter((h) => h.toLowerCase().includes(value.toLowerCase()))
    : history;

  return (
    <div ref={wrapperRef} style={{ position: 'relative' }}>
      <input
        type="text"
        value={value}
        onChange={(e) => { onChange(e.target.value); setOpen(true); }}
        onFocus={handleFocus}
        placeholder={placeholder}
        required={required}
        style={inputStyle}
      />
      {open && filtered.length > 0 && (
        <div style={{
          position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 10,
          backgroundColor: '#1e1e1e', border: '1px solid #3d3d3d', borderTop: 'none',
          borderRadius: '0 0 4px 4px', maxHeight: '160px', overflowY: 'auto',
        }}>
          {filtered.map((item) => (
            <div
              key={item}
              onClick={() => { onChange(item); setOpen(false); }}
              style={{
                padding: '6px 12px', cursor: 'pointer', fontSize: '13px',
                color: '#ccc', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
              }}
              onMouseEnter={(e) => { (e.target as HTMLElement).style.backgroundColor = '#333'; }}
              onMouseLeave={(e) => { (e.target as HTMLElement).style.backgroundColor = 'transparent'; }}
            >
              {item}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
