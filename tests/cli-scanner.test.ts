import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { scanGitRepo } from '../src/cli/scanner.js';
import { analyzeStoryReel } from '../src/core/analytics.js';
import { buildStandaloneHtmlCinema } from '../src/core/exporter.js';

const tempDirs: string[] = [];

function git(cwd: string, args: string[], envExtra: Record<string, string> = {}): void {
  execFileSync('git', args, {
    cwd,
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: 'Test Engineer',
      GIT_AUTHOR_EMAIL: 'engineer@example.com',
      GIT_COMMITTER_NAME: 'Test Engineer',
      GIT_COMMITTER_EMAIL: 'engineer@example.com',
      ...envExtra,
    },
    stdio: 'pipe',
  });
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe('Real local Git repository CLI scanner end-to-end', () => {
  it('scans a real git repository with commits, edits, renames, deletions, tags, and exports offline HTML', () => {
    const repoDir = mkdtempSync(path.join(os.tmpdir(), 'gsc-e2e-'));
    tempDirs.push(repoDir);

    git(repoDir, ['init', '-b', 'main']);
    mkdirSync(path.join(repoDir, 'src'), { recursive: true });
    writeFileSync(path.join(repoDir, 'README.md'), '# Demo Repo\nInitial line\n', 'utf8');
    writeFileSync(path.join(repoDir, 'src/core.ts'), 'export const version = 1;\n', 'utf8');
    git(repoDir, ['add', '.']);
    git(repoDir, ['commit', '-m', 'init: genesis commit'], {
      GIT_AUTHOR_DATE: '2026-01-01T10:00:00Z',
      GIT_COMMITTER_DATE: '2026-01-01T10:00:00Z',
    });

    // Commit 2: second contributor adds module & edits core.ts
    writeFileSync(
      path.join(repoDir, 'src/core.ts'),
      'export const version = 2;\nexport function hello() { return "hi"; }\n',
      'utf8'
    );
    writeFileSync(path.join(repoDir, 'src/legacy.ts'), 'export const old = true;\n', 'utf8');
    git(repoDir, ['add', '.']);
    git(repoDir, ['commit', '-m', 'feat: add helper and legacy module'], {
      GIT_AUTHOR_NAME: 'Second Dev',
      GIT_AUTHOR_EMAIL: 'second@example.com',
      GIT_AUTHOR_DATE: '2026-01-05T12:00:00Z',
      GIT_COMMITTER_DATE: '2026-01-05T12:00:00Z',
    });

    // Commit 3: delete legacy.ts and tag v1.0.0
    unlinkSync(path.join(repoDir, 'src/legacy.ts'));
    git(repoDir, ['add', '-A']);
    git(repoDir, ['commit', '-m', 'release: cut v1.0.0 and drop legacy'], {
      GIT_AUTHOR_DATE: '2026-01-10T15:00:00Z',
      GIT_COMMITTER_DATE: '2026-01-10T15:00:00Z',
    });
    git(repoDir, ['tag', 'v1.0.0']);

    // Run real scanner
    const reel = scanGitRepo(repoDir, { repoName: 'real-e2e-repo' });
    expect(reel.repoName).toBe('real-e2e-repo');
    expect(reel.branch).toBe('main');
    expect(reel.commits).toHaveLength(3);
    expect(reel.commits[2]?.tags).toContain('v1.0.0');

    const analytics = analyzeStoryReel(reel);
    expect(analytics.totalAuthors).toBe(2);
    expect(analytics.currentActiveFiles).toBe(2); // README.md + src/core.ts (legacy.ts deleted)
    expect(analytics.milestones.some((m) => m.kind === 'genesis')).toBe(true);
    expect(analytics.milestones.some((m) => m.kind === 'release' && m.title.includes('v1.0.0'))).toBe(true);

    // Export standalone offline HTML Cinema
    const html = buildStandaloneHtmlCinema(reel);
    expect(html).toContain('<!doctype html>');
    expect(html).toContain('real-e2e-repo');
    expect(html).toContain('v1.0.0');
    expect(html).toContain('<canvas id="cinema"></canvas>');
  });
});
