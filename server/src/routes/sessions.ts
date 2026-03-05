import { Router, Request, Response } from 'express';
import { PTYManager } from '../pty/manager';
import { SessionStore } from '../session/store';
import { sessionToInfo } from '../session/types';

export function createSessionRoutes(
  ptyManager: PTYManager,
  sessionStore: SessionStore
): Router {
  const router = Router();

  // List all sessions
  router.get('/', (_req: Request, res: Response) => {
    const sessions = sessionStore.getAllInfo();
    res.json(sessions);
  });

  // Get single session
  router.get('/:id', (req: Request, res: Response) => {
    const session = sessionStore.get(req.params.id);
    if (!session) {
      res.status(404).json({ error: 'Session not found' });
      return;
    }
    res.json(sessionToInfo(session));
  });

  // Create session
  router.post('/', async (req: Request, res: Response) => {
    try {
      const { repoPath, branch, worktreeName } = req.body;

      if (!repoPath || !branch || !worktreeName) {
        res.status(400).json({ error: 'repoPath, branch, and worktreeName are required' });
        return;
      }

      const session = await ptyManager.createSession({ repoPath, branch, worktreeName });
      res.status(201).json(sessionToInfo(session));
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  });

  // Delete single session
  router.delete('/:id', async (req: Request, res: Response) => {
    const session = sessionStore.get(req.params.id);
    if (!session) {
      res.status(404).json({ error: 'Session not found' });
      return;
    }
    await ptyManager.killSession(req.params.id);
    res.json({ success: true });
  });

  // Delete all sessions
  router.delete('/', async (_req: Request, res: Response) => {
    await ptyManager.killAllSessions();
    res.json({ success: true });
  });

  return router;
}
