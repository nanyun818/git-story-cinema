import {
  CommitEvent,
  FileAction,
  getAuthorColor,
  getLanguageMeta,
} from './schema.js';

export type NodeKind = 'root' | 'dir' | 'file';

export interface CinemaNode {
  id: string;
  label: string;
  kind: NodeKind;
  parentId: string | null;
  depth: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  language: string;
  alive: boolean;
  alpha: number;
  pulse: number; // 0..1 glow intensity after an edit
  churn: number;
  touches: number;
  estimatedLines: number;
  lastAuthor: string;
  angleHint: number;
}

export interface ContributorActor {
  name: string;
  color: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  targetX: number;
  targetY: number;
  activity: number; // 0..1 decays smoothly when idle
  commits: number;
  lastSubject: string;
}

export interface EditBeam {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  color: string;
  action: FileAction;
  life: number; // 1 -> 0
}

export interface FloatingCaption {
  id: string;
  text: string;
  subtext: string;
  x: number;
  y: number;
  color: string;
  life: number; // 1 -> 0
}

export interface CameraBounds {
  centerX: number;
  centerY: number;
  spanX: number;
  spanY: number;
}

function deterministicAngle(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((Math.abs(h) % 3600) / 3600) * Math.PI * 2;
}

/**
 * Gource-inspired 2D force-directed radial directory tree & contributor beam simulation.
 * Runs deterministically in both browser animation frames and headless unit tests.
 */
export class CinemaPhysicsWorld {
  public nodes = new Map<string, CinemaNode>();
  public actors = new Map<string, ContributorActor>();
  public beams: EditBeam[] = [];
  public captions: FloatingCaption[] = [];
  public appliedCommitIndex = -1;
  private repoName: string;

  constructor(repoName = 'repository') {
    this.repoName = repoName;
    this.reset(repoName);
  }

  public reset(repoName?: string): void {
    if (repoName) this.repoName = repoName;
    this.nodes.clear();
    this.actors.clear();
    this.beams = [];
    this.captions = [];
    this.appliedCommitIndex = -1;

    this.nodes.set('__root__', {
      id: '__root__',
      label: this.repoName,
      kind: 'root',
      parentId: null,
      depth: 0,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      radius: 16,
      color: '#38bdf8',
      language: 'Root',
      alive: true,
      alpha: 1,
      pulse: 0.6,
      churn: 0,
      touches: 0,
      estimatedLines: 0,
      lastAuthor: '',
      angleHint: 0,
    });
  }

  private ensureDirectory(dirPath: string): CinemaNode {
    const existing = this.nodes.get(`dir:${dirPath}`);
    if (existing) {
      existing.alive = true;
      existing.alpha = Math.max(existing.alpha, 0.85);
      return existing;
    }

    const parts = dirPath.split('/');
    const parentDir = parts.length > 1 ? parts.slice(0, -1).join('/') : null;
    const parentNode = parentDir ? this.ensureDirectory(parentDir) : this.nodes.get('__root__')!;
    const depth = parts.length;
    const angle = deterministicAngle(dirPath);
    const spawnDist = Math.max(46, 118 - depth * 18);

    const node: CinemaNode = {
      id: `dir:${dirPath}`,
      label: parts[parts.length - 1] ?? dirPath,
      kind: 'dir',
      parentId: parentNode.id,
      depth,
      x: parentNode.x + Math.cos(angle) * spawnDist,
      y: parentNode.y + Math.sin(angle) * spawnDist,
      vx: Math.cos(angle) * 18,
      vy: Math.sin(angle) * 18,
      radius: Math.max(6.5, 11 - depth * 1.2),
      color: '#64748b',
      language: 'Directory',
      alive: true,
      alpha: 0.25,
      pulse: 0.9,
      churn: 0,
      touches: 0,
      estimatedLines: 0,
      lastAuthor: '',
      angleHint: angle,
    };
    this.nodes.set(node.id, node);
    return node;
  }

  private ensureFileNode(filePath: string, author: string): CinemaNode {
    const fileId = `file:${filePath}`;
    const existing = this.nodes.get(fileId);
    if (existing) {
      existing.alive = true;
      existing.lastAuthor = author;
      return existing;
    }

    const normalized = filePath.replace(/\\/g, '/').replace(/^\/+/, '');
    const parts = normalized.split('/');
    const dirPath = parts.length > 1 ? parts.slice(0, -1).join('/') : null;
    const parentNode = dirPath ? this.ensureDirectory(dirPath) : this.nodes.get('__root__')!;
    const lang = getLanguageMeta(normalized);
    const angle = deterministicAngle(normalized);
    const spawnDist = 36 + (deterministicAngle(`${normalized}:d`) / (Math.PI * 2)) * 28;

    const node: CinemaNode = {
      id: fileId,
      label: parts[parts.length - 1] ?? normalized,
      kind: 'file',
      parentId: parentNode.id,
      depth: parts.length,
      x: parentNode.x + Math.cos(angle) * spawnDist,
      y: parentNode.y + Math.sin(angle) * spawnDist,
      vx: Math.cos(angle) * 24,
      vy: Math.sin(angle) * 24,
      radius: 5.5,
      color: lang.color,
      language: lang.name,
      alive: true,
      alpha: 0.2,
      pulse: 1,
      churn: 0,
      touches: 0,
      estimatedLines: 10,
      lastAuthor: author,
      angleHint: angle,
    };
    this.nodes.set(fileId, node);
    return node;
  }

  private ensureActor(author: string): ContributorActor {
    const existing = this.actors.get(author);
    if (existing) return existing;

    const angle = deterministicAngle(`actor:${author}`);
    const actor: ContributorActor = {
      name: author,
      color: getAuthorColor(author),
      x: Math.cos(angle) * 240,
      y: Math.sin(angle) * 240,
      vx: 0,
      vy: 0,
      targetX: Math.cos(angle) * 160,
      targetY: Math.sin(angle) * 160,
      activity: 1,
      commits: 0,
      lastSubject: '',
    };
    this.actors.set(author, actor);
    return actor;
  }

  /**
   * Apply a single CommitEvent to the live physics world, spawning new files/directories,
   * pulsing modified files, fading deleted files, and firing contributor beams.
   */
  public applyCommit(commit: CommitEvent, commitIndex: number, emitEffects = true): void {
    this.appliedCommitIndex = commitIndex;
    const actor = this.ensureActor(commit.author);
    actor.commits += 1;
    actor.activity = 1;
    actor.lastSubject = commit.subject;

    let sumX = 0;
    let sumY = 0;
    let touchedCount = 0;

    for (const fc of commit.files) {
      if (fc.action === 'R' && fc.previousPath) {
        const oldNode = this.nodes.get(`file:${fc.previousPath}`);
        if (oldNode) {
          this.nodes.delete(`file:${fc.previousPath}`);
          oldNode.id = `file:${fc.path}`;
          const parts = fc.path.split('/');
          oldNode.label = parts[parts.length - 1] ?? fc.path;
          const dirPath = parts.length > 1 ? parts.slice(0, -1).join('/') : null;
          const parentNode = dirPath ? this.ensureDirectory(dirPath) : this.nodes.get('__root__')!;
          oldNode.parentId = parentNode.id;
          oldNode.depth = parts.length;
          oldNode.pulse = 1;
          oldNode.touches += 1;
          oldNode.churn += fc.additions + fc.deletions;
          oldNode.lastAuthor = commit.author;
          this.nodes.set(oldNode.id, oldNode);
          sumX += oldNode.x;
          sumY += oldNode.y;
          touchedCount += 1;
          if (emitEffects) {
            this.beams.push({
              fromX: actor.x,
              fromY: actor.y,
              toX: oldNode.x,
              toY: oldNode.y,
              color: actor.color,
              action: 'R',
              life: 1,
            });
          }
          continue;
        }
      }

      const node = this.ensureFileNode(fc.path, commit.author);
      node.touches += 1;
      node.churn += fc.additions + fc.deletions;
      node.estimatedLines = Math.max(4, node.estimatedLines + fc.additions - fc.deletions);
      node.radius = Math.min(13.5, 4.8 + Math.log2(1 + node.estimatedLines / 14) * 1.65);
      node.pulse = 1;

      if (fc.action === 'D') {
        node.alive = false;
      } else {
        node.alive = true;
        node.alpha = Math.max(node.alpha, 0.9);
      }

      // Propagate subtle pulse to parent directory
      if (node.parentId) {
        const p = this.nodes.get(node.parentId);
        if (p) {
          p.pulse = Math.max(p.pulse, 0.72);
          p.churn += fc.additions + fc.deletions;
        }
      }

      sumX += node.x;
      sumY += node.y;
      touchedCount += 1;

      if (emitEffects && this.beams.length < 48) {
        this.beams.push({
          fromX: actor.x,
          fromY: actor.y,
          toX: node.x,
          toY: node.y,
          color: fc.action === 'D' ? '#fb7185' : actor.color,
          action: fc.action,
          life: 1,
        });
      }
    }

    if (touchedCount > 0) {
      const centroidX = sumX / touchedCount;
      const centroidY = sumY / touchedCount;
      const orbitAngle = Math.atan2(centroidY, centroidX) + 0.35;
      actor.targetX = centroidX + Math.cos(orbitAngle) * 58;
      actor.targetY = centroidY + Math.sin(orbitAngle) * 58;

      if (emitEffects) {
        this.captions.push({
          id: `${commit.hash}-${commitIndex}`,
          text: commit.subject.slice(0, 56),
          subtext: `${commit.author} · ${commit.shortHash}`,
          x: centroidX,
          y: centroidY - 22,
          color: actor.color,
          life: 1,
        });
        if (this.captions.length > 5) {
          this.captions.shift();
        }
      }
    }
  }

  /**
   * Fast-seek world state to a target commit index (replaying silently and settling physics).
   */
  public seekToCommit(commits: CommitEvent[], targetIndex: number): void {
    const clamped = Math.max(-1, Math.min(targetIndex, commits.length - 1));
    if (clamped < this.appliedCommitIndex) {
      this.reset(this.repoName);
    }

    const start = this.appliedCommitIndex + 1;
    for (let i = start; i <= clamped; i += 1) {
      const commit = commits[i];
      if (!commit) continue;
      const isFinal = i === clamped;
      this.applyCommit(commit, i, isFinal);
      // Light settle every few commits so layout fans out organically during fast seek
      if ((i - start) % 3 === 0 || isFinal) {
        this.step(0.032);
      }
    }

    // Extra layout settle frames for clean spatial structure after jump
    for (let k = 0; k < 10; k += 1) {
      this.step(0.025);
    }
  }

  /**
   * Advance spring-damper physics, sibling repulsion, actor steering, beam decay, and fadeouts.
   */
  public step(dtSeconds: number): void {
    const dt = Math.min(0.05, Math.max(0.004, dtSeconds));
    const nodeList = Array.from(this.nodes.values());

    // 1. Parent-child spring forces + gentle outward radial pressure
    for (const node of nodeList) {
      if (node.kind === 'root') {
        node.x = 0;
        node.y = 0;
        node.vx = 0;
        node.vy = 0;
        node.pulse = Math.max(0.25, node.pulse - dt * 0.6);
        continue;
      }

      if (node.alive) {
        node.alpha = Math.min(1, node.alpha + dt * 2.8);
      } else {
        node.alpha = Math.max(0, node.alpha - dt * 1.4);
      }
      node.pulse = Math.max(0, node.pulse - dt * 1.25);

      const parent = node.parentId ? this.nodes.get(node.parentId) : null;
      if (!parent) continue;

      const dx = node.x - parent.x;
      const dy = node.y - parent.y;
      const dist = Math.hypot(dx, dy) || 0.001;
      const idealLen =
        node.kind === 'dir'
          ? Math.max(54, 128 - node.depth * 18)
          : Math.max(28, 52 - node.depth * 3);

      const springK = node.kind === 'dir' ? 6.2 : 8.5;
      const force = (idealLen - dist) * springK;
      const nx = dx / dist;
      const ny = dy / dist;

      node.vx += nx * force * dt;
      node.vy += ny * force * dt;

      // Gentle radial guidance outward from origin so branches fan cleanly
      const rootDist = Math.hypot(node.x, node.y) || 0.001;
      const outwardPush = node.kind === 'dir' ? 24 : 8;
      node.vx += (node.x / rootDist) * outwardPush * dt;
      node.vy += (node.y / rootDist) * outwardPush * dt;
    }

    // 2. Pairwise repulsion among active nodes (capped neighborhood check for 60 FPS)
    const activeNodes = nodeList.filter((n) => n.kind !== 'root' && n.alpha > 0.05);
    const nCount = activeNodes.length;
    for (let i = 0; i < nCount; i += 1) {
      const a = activeNodes[i]!;
      for (let j = i + 1; j < nCount; j += 1) {
        const b = activeNodes[j]!;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const distSq = dx * dx + dy * dy;
        const minSpace = a.kind === 'dir' && b.kind === 'dir' ? 92 : 34;
        const cutoff = minSpace * 2.1;
        if (distSq > cutoff * cutoff || distSq < 0.0001) continue;

        const dist = Math.sqrt(distSq);
        const repulse = ((minSpace * minSpace) / (distSq + 48)) * 42;
        const fx = (dx / dist) * repulse * dt;
        const fy = (dy / dist) * repulse * dt;
        a.vx -= fx;
        a.vy -= fy;
        b.vx += fx;
        b.vy += fy;
      }
    }

    // 3. Integrate velocities with strong damping for smooth, non-jittery motion
    const damping = Math.exp(-5.4 * dt);
    for (const node of nodeList) {
      if (node.kind === 'root') continue;
      node.vx *= damping;
      node.vy *= damping;
      node.x += node.vx * dt;
      node.y += node.vy * dt;

      // Garbage collect fully faded deleted files
      if (!node.alive && node.alpha <= 0.01 && node.kind === 'file') {
        this.nodes.delete(node.id);
      }
    }

    // 4. Steer contributor actors smoothly toward their active edit zones
    for (const actor of this.actors.values()) {
      actor.vx += (actor.targetX - actor.x) * 4.5 * dt;
      actor.vy += (actor.targetY - actor.y) * 4.5 * dt;
      actor.vx *= Math.exp(-4.2 * dt);
      actor.vy *= Math.exp(-4.2 * dt);
      actor.x += actor.vx * dt;
      actor.y += actor.vy * dt;
      actor.activity = Math.max(0.18, actor.activity - dt * 0.28);
    }

    // 5. Decay laser beams and floating commit captions
    for (let i = this.beams.length - 1; i >= 0; i -= 1) {
      const b = this.beams[i]!;
      b.life -= dt * 2.2;
      if (b.life <= 0) this.beams.splice(i, 1);
    }

    for (let i = this.captions.length - 1; i >= 0; i -= 1) {
      const cap = this.captions[i]!;
      cap.life -= dt * 0.48;
      cap.y -= dt * 14;
      if (cap.life <= 0) this.captions.splice(i, 1);
    }
  }

  /**
   * Compute bounding box of live nodes for smooth auto-fit camera framing.
   */
  public getBounds(): CameraBounds {
    let minX = -120;
    let maxX = 120;
    let minY = -90;
    let maxY = 90;

    for (const node of this.nodes.values()) {
      if (node.alpha <= 0.05) continue;
      if (node.x - node.radius < minX) minX = node.x - node.radius;
      if (node.x + node.radius > maxX) maxX = node.x + node.radius;
      if (node.y - node.radius < minY) minY = node.y - node.radius;
      if (node.y + node.radius > maxY) maxY = node.y + node.radius;
    }

    return {
      centerX: (minX + maxX) / 2,
      centerY: (minY + maxY) / 2,
      spanX: Math.max(260, maxX - minX + 140),
      spanY: Math.max(220, maxY - minY + 140),
    };
  }

  /**
   * Hit-test a world-space point against visible nodes.
   */
  public pickNodeAt(worldX: number, worldY: number, hitPadding = 6): CinemaNode | null {
    let best: CinemaNode | null = null;
    let bestDist = Infinity;

    for (const node of this.nodes.values()) {
      if (node.alpha <= 0.1) continue;
      const dist = Math.hypot(worldX - node.x, worldY - node.y);
      if (dist <= node.radius + hitPadding && dist < bestDist) {
        bestDist = dist;
        best = node;
      }
    }
    return best;
  }
}
