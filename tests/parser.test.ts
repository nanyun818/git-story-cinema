import { describe, expect, it } from 'vitest';
import {
  COMMIT_MARKER,
  PIPE_SEP,
  parseAnyStoryInput,
  parseGitLogOutput,
  parseRefTags,
  parseRenamePath,
} from '../src/core/parser.js';

describe('Git log parser', () => {
  it('parses portable pipe-separated git log with numstat, summary, tags, binary files, and renames', () => {
    const raw = [
      `${COMMIT_MARKER}aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa${PIPE_SEP}Alice${PIPE_SEP}alice@dev${PIPE_SEP}1750000000${PIPE_SEP}HEAD -> main${PIPE_SEP}init: bootstrap project`,
      `120\t0\tsrc/index.ts`,
      `-\t-\tassets/logo.png`,
      ` create mode 100644 src/index.ts`,
      ` create mode 100644 assets/logo.png`,
      '',
      `${COMMIT_MARKER}bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb${PIPE_SEP}Bob${PIPE_SEP}bob@dev${PIPE_SEP}1750086400${PIPE_SEP}tag: v0.1.0, origin/main${PIPE_SEP}refactor: move index to app & drop logo`,
      `15\t4\tsrc/{index.ts => app.ts}`,
      `0\t0\tassets/logo.png`,
      ` delete mode 100644 assets/logo.png`,
    ].join('\n');

    const reel = parseGitLogOutput(raw, { repoName: 'sample-repo' });
    expect(reel.repoName).toBe('sample-repo');
    expect(reel.commits).toHaveLength(2);

    const first = reel.commits[0]!;
    expect(first.author).toBe('Alice');
    expect(first.files).toHaveLength(2);
    expect(first.files[0]).toMatchObject({ path: 'src/index.ts', action: 'A', additions: 120, deletions: 0 });
    expect(first.files[1]).toMatchObject({ path: 'assets/logo.png', action: 'A', isBinary: true });

    const second = reel.commits[1]!;
    expect(second.tags).toEqual(['v0.1.0']);
    expect(second.files.find((f) => f.action === 'R')).toMatchObject({
      previousPath: 'src/index.ts',
      path: 'src/app.ts',
      additions: 15,
      deletions: 4,
    });
    expect(second.files.find((f) => f.path === 'assets/logo.png')?.action).toBe('D');
  });

  it('expands both brace-style and arrow-style rename paths', () => {
    expect(parseRenamePath('packages/{old-core => core}/index.ts')).toEqual({
      previousPath: 'packages/old-core/index.ts',
      path: 'packages/core/index.ts',
    });
    expect(parseRenamePath('legacy/a.py => src/b.py')).toEqual({
      previousPath: 'legacy/a.py',
      path: 'src/b.py',
    });
  });

  it('extracts multiple tags from ref decorations cleanly', () => {
    expect(parseRefTags('HEAD -> main, tag: v1.2.0, tag: release-2026, origin/main')).toEqual([
      'v1.2.0',
      'release-2026',
    ]);
  });

  it('parses serialized JSON reels via parseAnyStoryInput', () => {
    const rawLog = `${COMMIT_MARKER}1234567890abcdef${PIPE_SEP}Cara${PIPE_SEP}cara@dev${PIPE_SEP}1750000100${PIPE_SEP}${PIPE_SEP}feat: hello\n10\t0\tREADME.md\n`;
    const reel = parseGitLogOutput(rawLog, { repoName: 'json-roundtrip' });
    const roundTripped = parseAnyStoryInput(JSON.stringify(reel));
    expect(roundTripped.repoName).toBe('json-roundtrip');
    expect(roundTripped.commits).toHaveLength(1);
  });
});
