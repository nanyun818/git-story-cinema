#!/usr/bin/env node
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { Command } from 'commander';
import { analyzeStoryReel } from '../core/analytics.js';
import { buildStandaloneHtmlCinema, serializeStoryReel } from '../core/exporter.js';
import { scanGitRepo } from './scanner.js';

const program = new Command();

program
  .name('git-story-cinema')
  .description('Turn any local Git repository into a playable codebase growth cinema reel or offline HTML movie')
  .version('0.1.0');

program
  .command('scan')
  .description('Scan a local Git repository and write a .git-story.json cinema reel')
  .argument('[repo]', 'Path to local Git repository', '.')
  .option('-o, --out <file>', 'Output JSON path', 'repo.git-story.json')
  .option('-n, --max-commits <count>', 'Maximum commits to scan', '600')
  .option('-b, --branch <branch>', 'Git branch or ref to scan')
  .option('--since <date>', 'Only include commits after date (e.g. 2025-01-01)')
  .option('--name <name>', 'Custom display repository name')
  .action((repo: string, opts: { out: string; maxCommits: string; branch?: string; since?: string; name?: string }) => {
    const reel = scanGitRepo(repo, {
      maxCommits: Number.parseInt(opts.maxCommits, 10) || 600,
      branch: opts.branch,
      since: opts.since,
      repoName: opts.name,
    });
    const outPath = path.resolve(opts.out);
    writeFileSync(outPath, serializeStoryReel(reel), 'utf8');
    const summary = analyzeStoryReel(reel);
    console.log(`[git-story-cinema] Scanned ${reel.repoName} (${reel.branch})`);
    console.log(`  Commits:      ${summary.totalCommits}`);
    console.log(`  Contributors: ${summary.totalAuthors}`);
    console.log(`  Active files: ${summary.currentActiveFiles} (peak ${summary.peakActiveFiles})`);
    console.log(`  Milestones:   ${summary.milestones.length}`);
    console.log(`  Saved reel -> ${outPath}`);
  });

program
  .command('export-html')
  .description('Scan a local Git repository and export a self-contained offline HTML Cinema Player')
  .argument('[repo]', 'Path to local Git repository', '.')
  .option('-o, --out <file>', 'Output HTML path', 'git-story-cinema.html')
  .option('-n, --max-commits <count>', 'Maximum commits to scan', '500')
  .option('-b, --branch <branch>', 'Git branch or ref to scan')
  .action((repo: string, opts: { out: string; maxCommits: string; branch?: string }) => {
    const reel = scanGitRepo(repo, {
      maxCommits: Number.parseInt(opts.maxCommits, 10) || 500,
      branch: opts.branch,
    });
    const html = buildStandaloneHtmlCinema(reel);
    const outPath = path.resolve(opts.out);
    writeFileSync(outPath, html, 'utf8');
    console.log(`[git-story-cinema] Exported standalone HTML cinema (${reel.commits.length} commits) -> ${outPath}`);
  });

program
  .command('stats')
  .description('Print story milestones, churn hotspots, and bus-factor diagnostics for a local Git repo')
  .argument('[repo]', 'Path to local Git repository', '.')
  .option('-n, --max-commits <count>', 'Maximum commits to scan', '500')
  .action((repo: string, opts: { maxCommits: string }) => {
    const reel = scanGitRepo(repo, {
      maxCommits: Number.parseInt(opts.maxCommits, 10) || 500,
    });
    const analytics = analyzeStoryReel(reel);
    console.log(`\n=== Git Story Diagnostics: ${reel.repoName} (${reel.branch}) ===`);
    console.log(
      `Commits: ${analytics.totalCommits} | Authors: ${analytics.totalAuthors} | Active Files: ${analytics.currentActiveFiles} | +${analytics.totalAdditions} / -${analytics.totalDeletions}`
    );
    console.log('\nTop Story Milestones:');
    for (const m of analytics.milestones.slice(0, 6)) {
      console.log(`  [${m.isoDate.slice(0, 10)}] ${m.title} (${m.metricBadge}) — ${m.subtitle}`);
    }
    console.log('\nTop Churn Hotspots:');
    for (const h of analytics.hotspots.slice(0, 8)) {
      console.log(
        `  ${h.path.padEnd(36)} churn=${String(h.churn).padStart(5)}  touches=${String(h.touches).padStart(3)}  risk=${h.busFactorRisk.toUpperCase()}`
      );
    }
  });

program.parse();
