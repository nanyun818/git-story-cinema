import {
  CommitEvent,
  FileAction,
  FileChange,
  GitStoryReel,
  GitStoryReelSchema,
} from './schema.js';

export const COMMIT_MARKER = '===GSC_COMMIT===';
export const FIELD_SEP = '\x1f';
export const PIPE_SEP = '|~|';

/**
 * Git pretty format used by the CLI scanner (ASCII Unit Separator prevents subject collisions).
 */
export const GIT_LOG_FORMAT_CLI = `${COMMIT_MARKER}%H${FIELD_SEP}%an${FIELD_SEP}%ae${FIELD_SEP}%at${FIELD_SEP}%D${FIELD_SEP}%s`;

/**
 * Copy-paste friendly Git pretty format for users running `git log` manually in terminal.
 */
export const GIT_LOG_FORMAT_PORTABLE = `${COMMIT_MARKER}%H${PIPE_SEP}%an${PIPE_SEP}%ae${PIPE_SEP}%at${PIPE_SEP}%D${PIPE_SEP}%s`;

/**
 * Decode Git's C-style quoted path if present (e.g. `"docs/hello\\nworld.md"`).
 */
export function unquoteGitPath(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.length >= 2 && trimmed.startsWith('"') && trimmed.endsWith('"')) {
    return trimmed
      .slice(1, -1)
      .replace(/\\"/g, '"')
      .replace(/\\\\/g, '\\')
      .replace(/\\t/g, '\t')
      .replace(/\\n/g, '\n');
  }
  return trimmed;
}

/**
 * Expand Git rename path syntax:
 * - `src/{old.ts => new.ts}` -> { previousPath: 'src/old.ts', path: 'src/new.ts' }
 * - `old/a.ts => new/b.ts` -> { previousPath: 'old/a.ts', path: 'new/b.ts' }
 */
export function parseRenamePath(rawPath: string): { path: string; previousPath?: string } {
  const cleaned = unquoteGitPath(rawPath).replace(/\\/g, '/');

  const braceMatch = cleaned.match(/^(.*)\{([^{}]*?)\s=>\s([^{}]*?)\}(.*)$/);
  if (braceMatch) {
    const [, prefix, before, after, suffix] = braceMatch;
    const prev = `${prefix}${before}${suffix}`.replace(/\/+/g, '/').replace(/^\//, '');
    const next = `${prefix}${after}${suffix}`.replace(/\/+/g, '/').replace(/^\//, '');
    return { path: next, previousPath: prev };
  }

  const arrowIdx = cleaned.indexOf(' => ');
  if (arrowIdx !== -1) {
    const prev = cleaned.slice(0, arrowIdx).trim();
    const next = cleaned.slice(arrowIdx + 4).trim();
    if (prev && next) {
      return { path: next, previousPath: prev };
    }
  }

  return { path: cleaned };
}

/**
 * Extract git tag names from `%D` ref decorations such as `HEAD -> main, tag: v1.0.0, origin/main`.
 */
export function parseRefTags(decoration: string): string[] {
  if (!decoration.trim()) return [];
  const tags: string[] = [];
  for (const part of decoration.split(',')) {
    const item = part.trim();
    if (item.startsWith('tag: ')) {
      const tag = item.slice(5).trim();
      if (tag && !tags.includes(tag)) {
        tags.push(tag);
      }
    }
  }
  return tags;
}

function parseHeaderLine(headerBody: string): {
  hash: string;
  author: string;
  email: string;
  timestamp: number;
  tags: string[];
  subject: string;
} | null {
  const sep = headerBody.includes(FIELD_SEP) ? FIELD_SEP : PIPE_SEP;
  const parts = headerBody.split(sep);
  if (parts.length < 6) return null;

  const hash = (parts[0] ?? '').trim();
  const author = (parts[1] ?? 'Unknown').trim() || 'Unknown';
  const email = (parts[2] ?? '').trim();
  const tsRaw = Number.parseInt((parts[3] ?? '0').trim(), 10);
  const timestamp = Number.isFinite(tsRaw) && tsRaw >= 0 ? tsRaw : 0;
  const decoration = parts[4] ?? '';
  const subject = parts.slice(5).join(sep).trim() || '(no subject)';

  if (hash.length < 4) return null;
  return {
    hash,
    author,
    email,
    timestamp,
    tags: parseRefTags(decoration),
    subject,
  };
}

export interface ParseGitLogOptions {
  repoName?: string;
  branch?: string;
  description?: string;
}

/**
 * Parse raw `git log` output generated with `--numstat` and optional `--summary`
 * (or `--reverse`) into a chronologically sorted `GitStoryReel`.
 */
export function parseGitLogOutput(raw: string, options: ParseGitLogOptions = {}): GitStoryReel {
  const lines = raw.replace(/\r\n/g, '\n').split('\n');
  const rawCommits: Array<{
    hash: string;
    author: string;
    email: string;
    timestamp: number;
    tags: string[];
    subject: string;
    numstats: Array<{ path: string; previousPath?: string; additions: number; deletions: number; isBinary: boolean }>;
    createdPaths: Set<string>;
    deletedPaths: Set<string>;
  }> = [];

  let current: (typeof rawCommits)[number] | null = null;

  for (const line of lines) {
    if (line.startsWith(COMMIT_MARKER)) {
      const header = parseHeaderLine(line.slice(COMMIT_MARKER.length));
      if (header) {
        current = {
          ...header,
          numstats: [],
          createdPaths: new Set(),
          deletedPaths: new Set(),
        };
        rawCommits.push(current);
      }
      continue;
    }

    if (!current) continue;
    const trimmed = line.trim();
    if (!trimmed) continue;

    // Parse `--summary` lines like `create mode 100644 src/app.ts` or `delete mode 100644 old.ts`
    const createMatch = trimmed.match(/^create mode \d+ (.+)$/);
    if (createMatch && createMatch[1]) {
      current.createdPaths.add(unquoteGitPath(createMatch[1]).replace(/\\/g, '/'));
      continue;
    }

    const deleteMatch = trimmed.match(/^delete mode \d+ (.+)$/);
    if (deleteMatch && deleteMatch[1]) {
      current.deletedPaths.add(unquoteGitPath(deleteMatch[1]).replace(/\\/g, '/'));
      continue;
    }

    // Parse `--numstat` tab-separated lines: `<add>\t<del>\t<path>`
    const numstatMatch = line.match(/^(\d+|-)\t(\d+|-)\t(.+)$/);
    if (numstatMatch) {
      const [, addRaw, delRaw, pathRaw] = numstatMatch;
      const isBinary = addRaw === '-' || delRaw === '-';
      const additions = isBinary ? 0 : Number.parseInt(addRaw, 10);
      const deletions = isBinary ? 0 : Number.parseInt(delRaw, 10);
      const { path, previousPath } = parseRenamePath(pathRaw);
      if (path) {
        current.numstats.push({ path, previousPath, additions, deletions, isBinary });
      }
    }
  }

  // Ensure chronological order (oldest -> newest)
  const ordered = [...rawCommits].sort((a, b) => a.timestamp - b.timestamp);

  // Track alive paths across commits so we accurately infer 'A' vs 'M' vs 'D' even without --summary
  const knownFiles = new Set<string>();
  const commits: CommitEvent[] = ordered.map((rc) => {
    const files: FileChange[] = [];
    const seenInCommit = new Set<string>();

    for (const st of rc.numstats) {
      let action: FileAction;
      if (st.previousPath) {
        action = 'R';
        knownFiles.delete(st.previousPath);
        knownFiles.add(st.path);
      } else if (rc.deletedPaths.has(st.path)) {
        action = 'D';
        knownFiles.delete(st.path);
      } else if (rc.createdPaths.has(st.path) || !knownFiles.has(st.path)) {
        action = 'A';
        knownFiles.add(st.path);
      } else {
        action = 'M';
      }

      seenInCommit.add(st.path);
      files.push({
        path: st.path,
        previousPath: st.previousPath,
        action,
        additions: st.additions,
        deletions: st.deletions,
        isBinary: st.isBinary,
      });
    }

    // Handle empty file creations/deletions that appeared only in --summary
    for (const created of rc.createdPaths) {
      if (!seenInCommit.has(created)) {
        knownFiles.add(created);
        files.push({ path: created, action: 'A', additions: 0, deletions: 0, isBinary: false });
      }
    }
    for (const deleted of rc.deletedPaths) {
      if (!seenInCommit.has(deleted)) {
        knownFiles.delete(deleted);
        files.push({ path: deleted, action: 'D', additions: 0, deletions: 0, isBinary: false });
      }
    }

    return {
      hash: rc.hash,
      shortHash: rc.hash.slice(0, 7),
      author: rc.author,
      email: rc.email,
      timestamp: rc.timestamp,
      isoDate: new Date(rc.timestamp * 1000).toISOString(),
      subject: rc.subject,
      tags: rc.tags,
      files,
    };
  });

  return GitStoryReelSchema.parse({
    schemaVersion: '1.0',
    repoName: options.repoName?.trim() || 'imported-repo',
    branch: options.branch?.trim() || 'main',
    generatedAt: new Date().toISOString(),
    description: options.description?.trim() || `Git history cinema with ${commits.length} commits`,
    commits,
  });
}

/**
 * Parse either a serialized `.git-story.json` reel OR raw `git log` text automatically.
 */
export function parseAnyStoryInput(rawText: string, fallbackName = 'custom-repo'): GitStoryReel {
  const trimmed = rawText.trim();
  if (!trimmed) {
    throw new Error('Input is empty. Paste a GitStory JSON reel or git log output.');
  }

  if (trimmed.startsWith('{')) {
    const parsed = JSON.parse(trimmed);
    return GitStoryReelSchema.parse(parsed);
  }

  const reel = parseGitLogOutput(trimmed, { repoName: fallbackName });
  if (reel.commits.length === 0) {
    throw new Error(
      'No commits were recognized. Use the copyable git log command in the Import dialog or upload a .git-story.json reel.'
    );
  }
  return reel;
}
