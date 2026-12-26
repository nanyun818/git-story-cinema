import {
  AuthorSummary,
  CoAuthorLink,
  DirectoryOwnership,
  FileHotspot,
  GitStoryReel,
  LanguageShare,
  RepoAnalytics,
  StoryMilestone,
  getAuthorColor,
  getExtension,
  getLanguageMeta,
  getTopDirectory,
} from './schema.js';

interface InternalFileRecord {
  path: string;
  touches: number;
  totalAdditions: number;
  totalDeletions: number;
  estimatedLines: number;
  authors: Set<string>;
  lastTouchedIndex: number;
  alive: boolean;
}

interface InternalAuthorRecord {
  name: string;
  email: string;
  commits: number;
  additions: number;
  deletions: number;
  filesTouched: number;
  dirCounts: Map<string, number>;
  firstCommitIndex: number;
  lastCommitIndex: number;
}

/**
 * Analyze an entire GitStoryReel to produce file hotspots, bus-factor risks,
 * author leaderboards, co-authorship links, language shares, activity sparkline,
 * and automatically detected Story Milestones.
 */
export function analyzeStoryReel(reel: GitStoryReel, upToIndex?: number): RepoAnalytics {
  const commits = reel.commits;
  const maxIdx =
    upToIndex === undefined
      ? commits.length - 1
      : Math.max(-1, Math.min(upToIndex, commits.length - 1));

  if (commits.length === 0 || maxIdx < 0) {
    return {
      totalCommits: 0,
      totalAuthors: 0,
      totalAdditions: 0,
      totalDeletions: 0,
      peakActiveFiles: 0,
      currentActiveFiles: 0,
      spanDays: 0,
      milestones: [],
      hotspots: [],
      authors: [],
      coAuthorLinks: [],
      languages: [],
      directories: [],
      activityBuckets: Array.from({ length: 40 }, () => 0),
    };
  }

  const fileMap = new Map<string, InternalFileRecord>();
  const authorMap = new Map<string, InternalAuthorRecord>();
  const seenSubsystems = new Set<string>();
  const milestones: StoryMilestone[] = [];

  let totalAdditions = 0;
  let totalDeletions = 0;
  let activeFileCount = 0;
  let peakActiveFiles = 0;

  // Compute commit churn distribution for adaptive spike detection
  const commitChurns = commits.slice(0, maxIdx + 1).map((c) =>
    c.files.reduce((acc, f) => acc + f.additions + f.deletions, 0)
  );
  const avgChurn =
    commitChurns.reduce((acc, v) => acc + v, 0) / Math.max(1, commitChurns.length);
  const refactorThreshold = Math.max(180, avgChurn * 2.4);

  for (let i = 0; i <= maxIdx; i += 1) {
    const commit = commits[i];
    if (!commit) continue;

    let commitAdds = 0;
    let commitDels = 0;
    let commitFilesCreated = 0;
    let commitFilesDeleted = 0;
    const newDirsInCommit = new Set<string>();

    let authorRec = authorMap.get(commit.author);
    if (!authorRec) {
      authorRec = {
        name: commit.author,
        email: commit.email,
        commits: 0,
        additions: 0,
        deletions: 0,
        filesTouched: 0,
        dirCounts: new Map(),
        firstCommitIndex: i,
        lastCommitIndex: i,
      };
      authorMap.set(commit.author, authorRec);
    }
    authorRec.commits += 1;
    authorRec.lastCommitIndex = i;

    for (const fc of commit.files) {
      commitAdds += fc.additions;
      commitDels += fc.deletions;
      authorRec.additions += fc.additions;
      authorRec.deletions += fc.deletions;
      authorRec.filesTouched += 1;

      const topDir = getTopDirectory(fc.path);
      authorRec.dirCounts.set(topDir, (authorRec.dirCounts.get(topDir) ?? 0) + 1);

      if (fc.action === 'R' && fc.previousPath) {
        const oldRec = fileMap.get(fc.previousPath);
        if (oldRec) {
          fileMap.delete(fc.previousPath);
          oldRec.path = fc.path;
          oldRec.touches += 1;
          oldRec.totalAdditions += fc.additions;
          oldRec.totalDeletions += fc.deletions;
          oldRec.estimatedLines = Math.max(1, oldRec.estimatedLines + fc.additions - fc.deletions);
          oldRec.authors.add(commit.author);
          oldRec.lastTouchedIndex = i;
          oldRec.alive = true;
          fileMap.set(fc.path, oldRec);
          continue;
        }
      }

      let rec = fileMap.get(fc.path);
      if (!rec) {
        rec = {
          path: fc.path,
          touches: 0,
          totalAdditions: 0,
          totalDeletions: 0,
          estimatedLines: 0,
          authors: new Set(),
          lastTouchedIndex: i,
          alive: true,
        };
        fileMap.set(fc.path, rec);
        if (fc.action !== 'D') {
          activeFileCount += 1;
          commitFilesCreated += 1;
        }
      } else if (!rec.alive && fc.action !== 'D') {
        rec.alive = true;
        activeFileCount += 1;
        commitFilesCreated += 1;
      }

      rec.touches += 1;
      rec.totalAdditions += fc.additions;
      rec.totalDeletions += fc.deletions;
      rec.estimatedLines = Math.max(0, rec.estimatedLines + fc.additions - fc.deletions);
      rec.authors.add(commit.author);
      rec.lastTouchedIndex = i;

      if (fc.action === 'D') {
        if (rec.alive) {
          rec.alive = false;
          activeFileCount = Math.max(0, activeFileCount - 1);
          commitFilesDeleted += 1;
        }
      } else if (topDir !== '(root)' && !seenSubsystems.has(topDir)) {
        seenSubsystems.add(topDir);
        newDirsInCommit.add(topDir);
      }
    }

    totalAdditions += commitAdds;
    totalDeletions += commitDels;
    if (activeFileCount > peakActiveFiles) {
      peakActiveFiles = activeFileCount;
    }

    // Automatic Story Milestone Detection
    const commitChurn = commitAdds + commitDels;
    if (i === 0) {
      milestones.push({
        id: `m-genesis-${i}`,
        commitIndex: i,
        hash: commit.shortHash,
        isoDate: commit.isoDate,
        kind: 'genesis',
        title: 'Genesis Commit',
        subtitle: commit.subject,
        author: commit.author,
        metricBadge: `${commit.files.length} files`,
      });
    } else if (commit.tags.length > 0) {
      milestones.push({
        id: `m-release-${i}`,
        commitIndex: i,
        hash: commit.shortHash,
        isoDate: commit.isoDate,
        kind: 'release',
        title: `Release ${commit.tags[0]}`,
        subtitle: commit.subject,
        author: commit.author,
        metricBadge: commit.tags.join(', '),
      });
    } else if (
      commitDels > 80 &&
      commitDels > commitAdds * 1.6 &&
      (commitFilesDeleted >= 2 || commitDels >= 160)
    ) {
      milestones.push({
        id: `m-cleanup-${i}`,
        commitIndex: i,
        hash: commit.shortHash,
        isoDate: commit.isoDate,
        kind: 'cleanup',
        title: 'Cleanup & Pruning',
        subtitle: commit.subject,
        author: commit.author,
        metricBadge: `-${commitDels} lines`,
      });
    } else if (commitChurn >= refactorThreshold && commit.files.length >= 4) {
      milestones.push({
        id: `m-refactor-${i}`,
        commitIndex: i,
        hash: commit.shortHash,
        isoDate: commit.isoDate,
        kind: 'refactor',
        title: 'Major Architecture Surge',
        subtitle: commit.subject,
        author: commit.author,
        metricBadge: `+${commitAdds} / -${commitDels}`,
      });
    } else if (newDirsInCommit.size > 0 && commitFilesCreated >= 2 && i > 1) {
      const firstDir = Array.from(newDirsInCommit)[0] ?? 'module';
      milestones.push({
        id: `m-subsys-${i}`,
        commitIndex: i,
        hash: commit.shortHash,
        isoDate: commit.isoDate,
        kind: 'subsystem',
        title: `New Subsystem: ${firstDir}/`,
        subtitle: commit.subject,
        author: commit.author,
        metricBadge: `+${commitFilesCreated} files`,
      });
    }
  }

  // Ensure a finale milestone if we have >= 5 commits and last commit wasn't already marked
  const lastCommit = commits[maxIdx];
  if (
    maxIdx >= 4 &&
    lastCommit &&
    !milestones.some((m) => m.commitIndex === maxIdx)
  ) {
    milestones.push({
      id: `m-finale-${maxIdx}`,
      commitIndex: maxIdx,
      hash: lastCommit.shortHash,
      isoDate: lastCommit.isoDate,
      kind: 'finale',
      title: 'Latest Snapshot',
      subtitle: lastCommit.subject,
      author: lastCommit.author,
      metricBadge: `${activeFileCount} live files`,
    });
  }

  // Build File Hotspots
  const hotspots: FileHotspot[] = [];
  const coAuthorPairCounts = new Map<string, number>();

  for (const rec of fileMap.values()) {
    const langMeta = getLanguageMeta(rec.path);
    const churn = rec.totalAdditions + rec.totalDeletions;
    const authorList = Array.from(rec.authors);

    // High bus-factor risk: heavily churned file touched by only 1 author
    const busFactorRisk: 'low' | 'medium' | 'high' =
      authorList.length <= 1 && rec.touches >= 4
        ? 'high'
        : authorList.length <= 1 && rec.touches >= 2
          ? 'medium'
          : 'low';

    hotspots.push({
      path: rec.path,
      directory: getTopDirectory(rec.path),
      extension: getExtension(rec.path),
      language: langMeta.name,
      color: langMeta.color,
      touches: rec.touches,
      totalAdditions: rec.totalAdditions,
      totalDeletions: rec.totalDeletions,
      churn,
      estimatedLines: Math.max(1, rec.estimatedLines),
      authors: authorList,
      busFactorRisk,
      lastTouchedIndex: rec.lastTouchedIndex,
      alive: rec.alive,
    });

    // Track co-authorship edges
    if (authorList.length >= 2) {
      const sorted = [...authorList].sort();
      for (let a = 0; a < sorted.length; a += 1) {
        for (let b = a + 1; b < sorted.length; b += 1) {
          const key = `${sorted[a]}|||${sorted[b]}`;
          coAuthorPairCounts.set(key, (coAuthorPairCounts.get(key) ?? 0) + 1);
        }
      }
    }
  }

  hotspots.sort((a, b) => b.churn - a.churn || b.touches - a.touches);

  // Build Authors
  const authors: AuthorSummary[] = Array.from(authorMap.values())
    .map((a) => {
      let primaryDirectory = '(root)';
      let bestDirCount = -1;
      for (const [dir, count] of a.dirCounts.entries()) {
        if (count > bestDirCount) {
          bestDirCount = count;
          primaryDirectory = dir;
        }
      }
      return {
        name: a.name,
        email: a.email,
        color: getAuthorColor(a.name),
        commits: a.commits,
        additions: a.additions,
        deletions: a.deletions,
        filesTouched: a.filesTouched,
        primaryDirectory,
        firstCommitIndex: a.firstCommitIndex,
        lastCommitIndex: a.lastCommitIndex,
      };
    })
    .sort((a, b) => b.commits - a.commits || b.additions - a.additions);

  // Co-author links
  const coAuthorLinks: CoAuthorLink[] = Array.from(coAuthorPairCounts.entries())
    .map(([key, sharedFiles]) => {
      const [source = '', target = ''] = key.split('|||');
      return { source, target, sharedFiles };
    })
    .sort((a, b) => b.sharedFiles - a.sharedFiles);

  // Language share across alive files
  const langCounts = new Map<string, { color: string; count: number }>();
  let aliveTotal = 0;
  for (const h of hotspots) {
    if (!h.alive) continue;
    aliveTotal += 1;
    const prev = langCounts.get(h.language);
    if (prev) {
      prev.count += 1;
    } else {
      langCounts.set(h.language, { color: h.color, count: 1 });
    }
  }

  const languages: LanguageShare[] = Array.from(langCounts.entries())
    .map(([language, info]) => ({
      language,
      color: info.color,
      fileCount: info.count,
      ratio: aliveTotal > 0 ? info.count / aliveTotal : 0,
    }))
    .sort((a, b) => b.fileCount - a.fileCount);

  // Directory Ownership
  const dirAgg = new Map<
    string,
    { files: number; churn: number; authorScores: Map<string, number> }
  >();
  for (const h of hotspots) {
    if (!h.alive) continue;
    let entry = dirAgg.get(h.directory);
    if (!entry) {
      entry = { files: 0, churn: 0, authorScores: new Map() };
      dirAgg.set(h.directory, entry);
    }
    entry.files += 1;
    entry.churn += h.churn;
    for (const auth of h.authors) {
      entry.authorScores.set(auth, (entry.authorScores.get(auth) ?? 0) + h.touches);
    }
  }

  const directories: DirectoryOwnership[] = Array.from(dirAgg.entries())
    .map(([directory, info]) => {
      let topAuthor = 'Unknown';
      let bestScore = -1;
      for (const [auth, score] of info.authorScores.entries()) {
        if (score > bestScore) {
          bestScore = score;
          topAuthor = auth;
        }
      }
      return {
        directory,
        fileCount: info.files,
        totalChurn: info.churn,
        topAuthor,
        topAuthorColor: getAuthorColor(topAuthor),
      };
    })
    .sort((a, b) => b.totalChurn - a.totalChurn);

  // 40-bucket timeline activity sparkline
  const bucketCount = 40;
  const activityBuckets = Array.from({ length: bucketCount }, () => 0);
  const firstTs = commits[0]?.timestamp ?? 0;
  const lastTs = commits[maxIdx]?.timestamp ?? firstTs;
  const spanSec = Math.max(1, lastTs - firstTs);

  for (let i = 0; i <= maxIdx; i += 1) {
    const c = commits[i];
    if (!c) continue;
    const norm = maxIdx === 0 ? 0 : i / maxIdx;
    const bIdx = Math.min(bucketCount - 1, Math.floor(norm * bucketCount));
    const intensity = 1 + Math.min(8, Math.log2(1 + c.files.length));
    activityBuckets[bIdx] = (activityBuckets[bIdx] ?? 0) + intensity;
  }

  return {
    totalCommits: maxIdx + 1,
    totalAuthors: authors.length,
    totalAdditions,
    totalDeletions,
    peakActiveFiles,
    currentActiveFiles: aliveTotal,
    spanDays: Math.max(1, Math.round(spanSec / 86400)),
    milestones: milestones.slice(0, 18),
    hotspots,
    authors,
    coAuthorLinks,
    languages,
    directories,
    activityBuckets,
  };
}
