import { Router, Request, Response } from 'express';
import { SessionStore } from '../session/store';
import { GitService } from '../git/service';

export function createDiffRoutes(sessionStore: SessionStore): Router {
  const router = Router();
  const gitService = new GitService();

  // Get changed files for a session
  router.get('/:id/diff', async (req: Request, res: Response) => {
    const session = sessionStore.get(req.params.id);
    if (!session) {
      res.status(404).json({ error: 'Session not found' });
      return;
    }

    try {
      const result = await gitService.getChangedFiles(
        session.repoPath,
        session.defaultBranch,
        session.branch
      );
      res.json(result);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Get diff for a specific file
  router.get('/:id/diff/*', async (req: Request, res: Response) => {
    const session = sessionStore.get(req.params.id);
    if (!session) {
      res.status(404).json({ error: 'Session not found' });
      return;
    }

    const filePath = req.params[0];
    if (!filePath) {
      res.status(400).json({ error: 'File path is required' });
      return;
    }

    try {
      const result = await gitService.getFileDiff(
        session.repoPath,
        session.defaultBranch,
        session.branch,
        filePath
      );
      res.json(result);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  return router;
}
