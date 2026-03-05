import { SessionInfo, CreateSessionRequest, DiffResult, FileDiffResult } from '../../../shared/types';

const API_BASE = 'http://localhost:3000/api';

export async function fetchSessions(): Promise<SessionInfo[]> {
  const res = await fetch(`${API_BASE}/sessions`);
  if (!res.ok) throw new Error('Failed to fetch sessions');
  return res.json();
}

export async function fetchSession(id: string): Promise<SessionInfo> {
  const res = await fetch(`${API_BASE}/sessions/${id}`);
  if (!res.ok) throw new Error('Failed to fetch session');
  return res.json();
}

export async function createSession(params: CreateSessionRequest): Promise<SessionInfo> {
  const res = await fetch(`${API_BASE}/sessions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  if (!res.ok) {
    const data = await res.json();
    throw new Error(data.error || 'Failed to create session');
  }
  return res.json();
}

export async function deleteSession(id: string): Promise<void> {
  const res = await fetch(`${API_BASE}/sessions/${id}`, { method: 'DELETE' });
  if (!res.ok) throw new Error('Failed to delete session');
}

export async function deleteAllSessions(): Promise<void> {
  const res = await fetch(`${API_BASE}/sessions`, { method: 'DELETE' });
  if (!res.ok) throw new Error('Failed to delete sessions');
}

export async function fetchDiffFiles(sessionId: string): Promise<DiffResult> {
  const res = await fetch(`${API_BASE}/sessions/${sessionId}/diff`);
  if (!res.ok) throw new Error('Failed to fetch diff');
  return res.json();
}

export async function fetchFileDiff(sessionId: string, filePath: string): Promise<FileDiffResult> {
  const res = await fetch(`${API_BASE}/sessions/${sessionId}/diff/${encodeURIComponent(filePath)}`);
  if (!res.ok) throw new Error('Failed to fetch file diff');
  return res.json();
}
