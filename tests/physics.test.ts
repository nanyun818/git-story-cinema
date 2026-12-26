import { describe, expect, it } from 'vitest';
import { DEMO_REELS } from '../src/core/demos.js';
import { CinemaPhysicsWorld } from '../src/core/physics.js';
import { CommitEvent } from '../src/core/schema.js';

describe('CinemaPhysicsWorld force-directed engine', () => {
  it('spawns directory hierarchy, contributor actors, beams, and converges cleanly', () => {
    const world = new CinemaPhysicsWorld('test-repo');
    const commits = DEMO_REELS[0]!.reel.commits;

    for (let i = 0; i < 6; i += 1) {
      world.applyCommit(commits[i]!, i, true);
    }
    expect(world.nodes.size).toBeGreaterThan(4);
    expect(Array.from(world.nodes.values()).some((n) => n.kind === 'dir')).toBe(true);
    expect(world.actors.size).toBeGreaterThanOrEqual(1);
    expect(world.beams.length).toBeGreaterThan(0);

    // Step simulation and ensure coordinates remain finite & beams decay
    for (let i = 0; i < 60; i += 1) {
      world.step(0.016);
    }
    for (const node of world.nodes.values()) {
      expect(Number.isFinite(node.x)).toBe(true);
      expect(Number.isFinite(node.y)).toBe(true);
    }
    expect(world.beams.length).toBe(0);
  });

  it('supports forward/backward seek and removes deleted files after fadeout', () => {
    const world = new CinemaPhysicsWorld('lifecycle-repo');
    const commits: CommitEvent[] = [
      {
        hash: '111111111111',
        shortHash: '1111111',
        author: 'Dev A',
        email: 'a@dev',
        timestamp: 1750000000,
        isoDate: '2025-06-15T00:00:00.000Z',
        subject: 'add temp file',
        tags: [],
        files: [{ path: 'src/temp.ts', action: 'A', additions: 50, deletions: 0, isBinary: false }],
      },
      {
        hash: '222222222222',
        shortHash: '2222222',
        author: 'Dev A',
        email: 'a@dev',
        timestamp: 1750003600,
        isoDate: '2025-06-15T01:00:00.000Z',
        subject: 'delete temp file',
        tags: [],
        files: [{ path: 'src/temp.ts', action: 'D', additions: 0, deletions: 50, isBinary: false }],
      },
    ];

    world.seekToCommit(commits, 0);
    const created = world.nodes.get('file:src/temp.ts');
    expect(created).toBeDefined();
    expect(created?.alive).toBe(true);

    // Hit-testing finds the created node at its coordinates
    const picked = world.pickNodeAt(created!.x, created!.y);
    expect(picked?.id).toBe('file:src/temp.ts');

    // Seek forward to deletion and let fadeout complete
    world.seekToCommit(commits, 1);
    for (let i = 0; i < 50; i += 1) {
      world.step(0.03);
    }
    expect(world.nodes.has('file:src/temp.ts')).toBe(false);

    // Seek backward restores the file cleanly
    world.seekToCommit(commits, 0);
    expect(world.nodes.get('file:src/temp.ts')?.alive).toBe(true);
  });

  it('computes sensible camera bounding box for auto-fit', () => {
    const world = new CinemaPhysicsWorld('bounds-repo');
    world.seekToCommit(DEMO_REELS[1]!.reel.commits, 25);
    const bounds = world.getBounds();
    expect(bounds.spanX).toBeGreaterThanOrEqual(260);
    expect(bounds.spanY).toBeGreaterThanOrEqual(220);
    expect(Number.isFinite(bounds.centerX)).toBe(true);
    expect(Number.isFinite(bounds.centerY)).toBe(true);
  });
});
