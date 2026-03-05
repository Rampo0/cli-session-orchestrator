import { execFile } from "child_process";
import { promisify } from "util";
import * as path from "path";
import * as fs from "fs";
import {
  DiffFile,
  DiffFileStatus,
  DiffResult,
  FileDiffResult,
} from "../../../shared/types";

const execFileAsync = promisify(execFile);

const MAX_DIFF_LINES = 10000;

export class GitService {
  async validateRepo(repoPath: string): Promise<void> {
    if (!fs.existsSync(repoPath)) {
      throw new Error(`Path does not exist: ${repoPath}`);
    }

    try {
      await execFileAsync("git", ["-C", repoPath, "rev-parse", "--git-dir"]);
    } catch {
      throw new Error(`Not a git repository: ${repoPath}`);
    }
  }

  async getDefaultBranch(repoPath: string): Promise<string> {
    try {
      const { stdout } = await execFileAsync("git", [
        "-C",
        repoPath,
        "symbolic-ref",
        "refs/remotes/origin/HEAD",
      ]);
      const ref = stdout.trim();
      return ref.replace("refs/remotes/origin/", "");
    } catch {
      // Fallback: check if main or master exists locally
    }

    try {
      await execFileAsync("git", [
        "-C",
        repoPath,
        "rev-parse",
        "--verify",
        "main",
      ]);
      return "main";
    } catch {
      // try master
    }

    try {
      await execFileAsync("git", [
        "-C",
        repoPath,
        "rev-parse",
        "--verify",
        "master",
      ]);
      return "master";
    } catch {
      throw new Error(
        "Could not detect default branch. No main or master branch found.",
      );
    }
  }

  async createWorktree(
    repoPath: string,
    worktreePath: string,
    branch: string,
  ): Promise<void> {
    // If worktree already exists at this path, reuse it
    if (fs.existsSync(worktreePath)) {
      const isWorktree = await this.isExistingWorktree(repoPath, worktreePath);
      if (isWorktree) {
        console.log(`[Git] Reusing existing worktree at ${worktreePath}`);
        return;
      }
      throw new Error(
        `Path already exists but is not a git worktree: ${worktreePath}`,
      );
    }

    const parentDir = path.dirname(worktreePath);
    if (!fs.existsSync(parentDir)) {
      fs.mkdirSync(parentDir, { recursive: true });
    }

    // Check if branch already exists
    const branchExists = await this.branchExists(repoPath, branch);

    try {
      if (branchExists) {
        await execFileAsync("git", [
          "-C",
          repoPath,
          "worktree",
          "add",
          worktreePath,
          branch,
        ]);
      } else {
        await execFileAsync("git", [
          "-C",
          repoPath,
          "worktree",
          "add",
          worktreePath,
          "-b",
          branch,
        ]);
      }
    } catch (err: any) {
      throw new Error(
        `Failed to create worktree: ${err.stderr || err.message}`,
      );
    }
  }

  private async isExistingWorktree(
    repoPath: string,
    worktreePath: string,
  ): Promise<boolean> {
    try {
      const { stdout } = await execFileAsync("git", [
        "-C",
        repoPath,
        "worktree",
        "list",
        "--porcelain",
      ]);
      return stdout.includes(`worktree ${worktreePath}`);
    } catch {
      return false;
    }
  }

  private async branchExists(
    repoPath: string,
    branch: string,
  ): Promise<boolean> {
    try {
      await execFileAsync("git", [
        "-C",
        repoPath,
        "rev-parse",
        "--verify",
        branch,
      ]);
      return true;
    } catch {
      return false;
    }
  }

  async removeWorktree(repoPath: string, worktreePath: string): Promise<void> {
    try {
      await execFileAsync("git", [
        "-C",
        repoPath,
        "worktree",
        "remove",
        worktreePath,
        "--force",
      ]);
    } catch (err: any) {
      console.warn(
        `[Git] Failed to remove worktree: ${err.stderr || err.message}`,
      );
    }
  }

  async getChangedFiles(
    repoPath: string,
    defaultBranch: string,
    branch: string,
  ): Promise<DiffResult> {
    try {
      const { stdout } = await execFileAsync("git", [
        "-C",
        repoPath,
        "diff",
        "--name-status",
        `${defaultBranch}...${branch}`,
      ]);

      const files: DiffFile[] = stdout
        .trim()
        .split("\n")
        .filter((line) => line.length > 0)
        .map((line) => {
          const parts = line.split("\t");
          const status = parts[0].charAt(0) as DiffFileStatus;
          if (status === "R" || status === "C") {
            return { status, oldPath: parts[1], path: parts[2] };
          }
          return { status, path: parts[1] };
        });

      return { files };
    } catch {
      return { files: [] };
    }
  }

  async getFileDiff(
    repoPath: string,
    defaultBranch: string,
    branch: string,
    filePath: string,
  ): Promise<FileDiffResult> {
    try {
      const { stdout } = await execFileAsync("git", [
        "-C",
        repoPath,
        "diff",
        `${defaultBranch}...${branch}`,
        "--",
        filePath,
      ]);

      if (stdout.includes("Binary files")) {
        return { patch: "", isBinary: true, isTruncated: false };
      }

      const lines = stdout.split("\n");
      if (lines.length > MAX_DIFF_LINES) {
        return {
          patch: lines.slice(0, MAX_DIFF_LINES).join("\n"),
          isBinary: false,
          isTruncated: true,
        };
      }

      return { patch: stdout, isBinary: false, isTruncated: false };
    } catch {
      return { patch: "", isBinary: false, isTruncated: false };
    }
  }
}
