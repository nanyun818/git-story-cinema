import { describe, expect, it } from 'vitest';
import { analyzeStoryReel } from '../src/core/analytics.js';
import { DEMO_REELS } from '../src/core/demos.js';
import { GitStoryReelSchema } from '../src/core/schema.js';

describe('Story analytics & milestone detector', () => {
  it('validates all 3 built-in demo reels against Zod schema and extracts milestones', () => {
    expect(DEMO_REELS).toHaveLength(3);
    for (const demo of DEMO_REELS) {
      const validated = GitStoryReelSchema.parse(demo.reel);
      expect(validated.commits.length).toBeGreaterThanOrEqual(40);

      const analytics = analyzeStoryReel(validated);
      expect(analytics.totalCommits).toBe(validated.commits.length);
      expect(analytics.totalAuthors).toBeGreaterThanOrEqual(2);
      expect(analytics.currentActiveFiles).toBeGreaterThan(8);
      expect(analytics.milestones.some((m) => m.kind === 'genesis')).toBe(true);
      expect(analytics.milestones.some((m) => m.kind === 'release')).toBe(true);
      expect(analytics.hotspots.length).toBeGreaterThan(5);
      expect(analytics.languages.length).toBeGreaterThan(1);
      expect(analytics.activityBuckets).toHaveLength(40);
    }
  });

  it('supports progressive slicing upToIndex for timeline scrubbing', () => {
    const reel = DEMO_REELS[0]!.reel;
    const early = analyzeStoryReel(reel, 3);
    const full = analyzeStoryReel(reel);

    expect(early.totalCommits).toBe(4);
    expect(early.totalAdditions).toBeLessThan(full.totalAdditions);
    expect(early.currentActiveFiles).toBeLessThanOrEqual(full.peakActiveFiles);
  });

  it('identifies bus-factor risk and co-author collaboration links', () => {
    const reel = DEMO_REELS[0]!.reel;
    const analytics = analyzeStoryReel(reel);

    expect(analytics.coAuthorLinks.length).toBeGreaterThan(0);
    expect(analytics.directories.length).toBeGreaterThan(2);
    for (const h of analytics.hotspots) {
      expect(['low', 'medium', 'high']).toContain(h.busFactorRisk);
    }
  });
});
