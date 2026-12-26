import { execFileSync } from 'node:child_process';
import { existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { GIT_LOG_FORMAT_CLI, parseGitLogOutput } from '../core/parser.js';
import { GitStoryReel } from '../core/schema.js';

export interface ScanGitRepoOptions {
  maxCommits?: number;
  branch?: string;
  since?: string;
  until?: string;
  repoName?: string;
}

function runGit(repoDir: string, args: string[]): string {
  return execFileSync('git', ['-C', repoDir, ...args], {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

/**
 * Scan any local Git repository via `git log` and produce a validated `GitStoryReel`.
 */
export function scanGitRepo(repoPath: string, options: ScanGitRepoOptions = {}): GitStoryReel {
  const resolved = path.resolve(repoPath);
  if (!existsSync(resolved) || !statSync(resolved).isDirectory()) {
    throw new Error(`Repository path does not exist or is not a directory: ${resolved}`);
  }

  let topLevel: string;
  try {
    topLevel = runGit(resolved, ['rev-parse', '--show-toplevel']).trim();
  } catch {
    throw new Error(`Directory is not a valid Git repository: ${resolved}`);
  }

  let detectedBranch = options.branch?.trim() || '';
  if (!detectedBranch) {
    try {
      detectedBranch = runGit(topLevel, ['rev-parse', '--abbrev-ref', 'HEAD']).trim();
    } catch {
      detectedBranch = 'main';
    }
  }

  const maxCommits = Math.max(1, Math.min(options.maxCommits ?? 600, 5000));
  const logArgs = [
    'log',
    '--reverse',
    '--numstat',
    '--summary',
    '-M',
    `-n`,
    String(maxCommits),
    `--pretty=format:${GIT_LOG_FORMAT_CLI}`,
  ];

  if (options.since?.trim()) {
    logArgs.push(`--since=${options.since.trim()}`);
  }
  if (options.until?.trim()) {
    logArgs.push(`--until=${options.until.trim()}`);
  }
  if (options.branch?.trim()) {
    logArgs.push(options.branch.trim());
  }

  const rawOutput = runGit(topLevel, logArgs);
  const inferredName = options.repoName?.trim() || path.basename(topLevel) || 'git-repo';

  return parseGitLogOutput(rawOutput, {
    repoName: inferredName,
    branch: detectedBranch || 'main',
    description: `Scanned from local Git repository (${detectedBranch || 'HEAD'})`,
  });
}
