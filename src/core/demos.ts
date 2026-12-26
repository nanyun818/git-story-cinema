import { CommitEvent, FileChange, GitStoryReel, GitStoryReelSchema } from './schema.js';

interface DemoScenarioSpec {
  id: string;
  repoName: string;
  branch: string;
  tagline: string;
  description: string;
  startTimestamp: number;
  authors: Array<{ name: string; email: string }>;
  seed: number;
  phases: Array<{
    titlePrefix: string;
    commits: number;
    tagOnLast?: string;
    newFiles: string[];
    hotFiles: string[];
    deleteFiles?: string[];
    renamePair?: [string, string];
    surgeLast?: boolean;
  }>;
}

function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function fakeHash(rng: () => number): string {
  const chars = '0123456789abcdef';
  let out = '';
  for (let i = 0; i < 40; i += 1) {
    out += chars[Math.floor(rng() * 16)];
  }
  return out;
}

function buildScenarioReel(spec: DemoScenarioSpec): GitStoryReel {
  const rng = createRng(spec.seed);
  const commits: CommitEvent[] = [];
  const alive = new Set<string>();
  let ts = spec.startTimestamp;

  const verbs = [
    'feat:',
    'fix:',
    'refactor:',
    'perf:',
    'docs:',
    'test:',
    'chore:',
  ];

  for (let pIdx = 0; pIdx < spec.phases.length; pIdx += 1) {
    const phase = spec.phases[pIdx]!;
    const pendingNew = [...phase.newFiles];
    const pendingDelete = [...(phase.deleteFiles ?? [])];

    for (let c = 0; c < phase.commits; c += 1) {
      ts += Math.floor((6 + rng() * 32) * 3600);
      const author = spec.authors[Math.floor(rng() * spec.authors.length)]!;
      const files: FileChange[] = [];

      // Introduce new files gradually across the phase
      const batchNew = Math.max(1, Math.ceil(pendingNew.length / Math.max(1, phase.commits - c)));
      if (pendingNew.length > 0 && (c === 0 || rng() < 0.7)) {
        const take = pendingNew.splice(0, batchNew);
        for (const f of take) {
          alive.add(f);
          files.push({
            path: f,
            action: 'A',
            additions: Math.floor(45 + rng() * 140),
            deletions: 0,
            isBinary: false,
          });
        }
      }

      // Edit 1-3 hot files
      const editCount = phase.surgeLast && c === phase.commits - 1 ? 4 : 1 + Math.floor(rng() * 2);
      for (let e = 0; e < editCount; e += 1) {
        const pool = phase.hotFiles.filter((f) => alive.has(f));
        if (pool.length === 0) break;
        const pick = pool[Math.floor(rng() * pool.length)]!;
        if (files.some((item) => item.path === pick)) continue;
        const scale = phase.surgeLast && c === phase.commits - 1 ? 3.2 : 1;
        files.push({
          path: pick,
          action: 'M',
          additions: Math.floor((14 + rng() * 68) * scale),
          deletions: Math.floor((6 + rng() * 44) * scale),
          isBinary: false,
        });
      }

      // Perform optional rename mid-phase
      if (phase.renamePair && c === Math.floor(phase.commits / 2)) {
        const [oldPath, newPath] = phase.renamePair;
        if (alive.has(oldPath)) {
          alive.delete(oldPath);
          alive.add(newPath);
          files.push({
            path: newPath,
            previousPath: oldPath,
            action: 'R',
            additions: Math.floor(10 + rng() * 25),
            deletions: Math.floor(5 + rng() * 18),
            isBinary: false,
          });
        }
      }

      // Perform optional cleanup deletions near end of phase
      if (pendingDelete.length > 0 && c === phase.commits - 1) {
        for (const delPath of pendingDelete) {
          if (alive.has(delPath)) {
            alive.delete(delPath);
            files.push({
              path: delPath,
              action: 'D',
              additions: 0,
              deletions: Math.floor(95 + rng() * 110),
              isBinary: false,
            });
          }
        }
      }

      if (files.length === 0 && alive.size > 0) {
        const fallback = Array.from(alive)[Math.floor(rng() * alive.size)]!;
        files.push({
          path: fallback,
          action: 'M',
          additions: Math.floor(8 + rng() * 35),
          deletions: Math.floor(3 + rng() * 15),
          isBinary: false,
        });
      }

      const hash = fakeHash(rng);
      const isLastInPhase = c === phase.commits - 1;
      const tags = isLastInPhase && phase.tagOnLast ? [phase.tagOnLast] : [];
      const verb =
        commits.length === 0
          ? 'init:'
          : tags.length > 0
            ? 'release:'
            : pendingDelete.length > 0 && isLastInPhase
              ? 'chore:'
              : verbs[Math.floor(rng() * verbs.length)]!;

      const subject =
        commits.length === 0
          ? `bootstrap ${spec.repoName} repository scaffold`
          : tags.length > 0
            ? `cut ${tags[0]} — ${phase.titlePrefix}`
            : `${verb} ${phase.titlePrefix} (${files[0]?.path.split('/').pop() ?? 'core'})`;

      commits.push({
        hash,
        shortHash: hash.slice(0, 7),
        author: author.name,
        email: author.email,
        timestamp: ts,
        isoDate: new Date(ts * 1000).toISOString(),
        subject,
        tags,
        files,
      });
    }
  }

  return GitStoryReelSchema.parse({
    schemaVersion: '1.0',
    repoName: spec.repoName,
    branch: spec.branch,
    generatedAt: '2026-12-26T00:00:00.000Z',
    description: spec.description,
    commits,
  });
}

export interface DemoReelEntry {
  id: string;
  title: string;
  tagline: string;
  reel: GitStoryReel;
}

const DEMO_SPECS: DemoScenarioSpec[] = [
  {
    id: 'novaflow-app',
    repoName: 'novaflow-studio',
    branch: 'main',
    tagline: '64-commit Fullstack SaaS Evolution (Init -> v1.0)',
    description:
      'A 4-engineer TypeScript + Python web app growing from genesis scaffold to real-time collaboration engine and v1.0 release.',
    startTimestamp: 1756684800, // 2025-09-01
    seed: 20261226,
    authors: [
      { name: 'Elena Lin', email: 'elena@novaflow.dev' },
      { name: 'Marcus Chen', email: 'marcus@novaflow.dev' },
      { name: 'Priya Patel', email: 'priya@novaflow.dev' },
      { name: 'Noah Brooks', email: 'noah@novaflow.dev' },
    ],
    phases: [
      {
        titlePrefix: 'core workspace scaffold & API routes',
        commits: 10,
        newFiles: [
          'README.md',
          'package.json',
          'src/main.tsx',
          'src/App.tsx',
          'src/styles/theme.css',
          'api/server.py',
          'api/routes.py',
          'api/models.py',
        ],
        hotFiles: ['src/App.tsx', 'api/routes.py', 'api/models.py', 'src/styles/theme.css'],
      },
      {
        titlePrefix: 'realtime canvas engine & CRDT sync',
        commits: 16,
        tagOnLast: 'v0.3.0',
        surgeLast: true,
        newFiles: [
          'engine/crdt.ts',
          'engine/canvasRenderer.ts',
          'engine/historyStack.ts',
          'engine/websocketClient.ts',
          'src/components/CanvasStage.tsx',
          'src/components/Toolbar.tsx',
          'tests/crdt.test.ts',
        ],
        hotFiles: ['engine/crdt.ts', 'engine/canvasRenderer.ts', 'src/App.tsx', 'api/routes.py'],
      },
      {
        titlePrefix: 'plugin SDK & legacy prototype cleanup',
        commits: 16,
        renamePair: ['api/routes.py', 'api/router.py'],
        deleteFiles: ['src/styles/theme.css', 'api/models.py'],
        newFiles: [
          'sdk/pluginApi.ts',
          'sdk/manifest.ts',
          'api/schemas.py',
          'api/auth.py',
          'docs/architecture.md',
          'docs/plugins.md',
          'tests/api.test.py',
        ],
        hotFiles: ['engine/crdt.ts', 'sdk/pluginApi.ts', 'api/router.py', 'src/components/CanvasStage.tsx'],
      },
      {
        titlePrefix: 'production observability & v1.0 launch',
        commits: 14,
        tagOnLast: 'v1.0.0',
        surgeLast: true,
        newFiles: [
          'infra/Dockerfile',
          'infra/deploy.yml',
          'src/components/ExportDialog.tsx',
          'src/components/MetricsBar.tsx',
          'tests/e2e.test.ts',
        ],
        hotFiles: ['engine/crdt.ts', 'engine/canvasRenderer.ts', 'src/App.tsx', 'api/router.py', 'README.md'],
      },
    ],
  },
  {
    id: 'forgelang-compiler',
    repoName: 'forgelang-rs',
    branch: 'main',
    tagline: '48-commit Rust + TS Compiler Monorepo',
    description:
      'Systems engineering story of a bytecode compiler, lexer/AST overhaul, WASM playground, and benchmark suite.',
    startTimestamp: 1759276800,
    seed: 9918273,
    authors: [
      { name: 'Sora Takahashi', email: 'sora@forgelang.org' },
      { name: 'Lukas Meyer', email: 'lukas@forgelang.org' },
      { name: 'Aria Vance', email: 'aria@forgelang.org' },
    ],
    phases: [
      {
        titlePrefix: 'lexer, parser & AST foundation',
        commits: 12,
        newFiles: [
          'Cargo.toml',
          'README.md',
          'crates/lexer/src/lib.rs',
          'crates/lexer/src/token.rs',
          'crates/parser/src/ast.rs',
          'crates/parser/src/expr.rs',
          'crates/parser/src/stmt.rs',
        ],
        hotFiles: ['crates/lexer/src/lib.rs', 'crates/parser/src/ast.rs', 'crates/parser/src/expr.rs'],
      },
      {
        titlePrefix: 'typechecker & bytecode VM runtime',
        commits: 16,
        tagOnLast: 'v0.5.0',
        surgeLast: true,
        newFiles: [
          'crates/typeck/src/infer.rs',
          'crates/typeck/src/env.rs',
          'crates/vm/src/bytecode.rs',
          'crates/vm/src/gc.rs',
          'crates/vm/src/frame.rs',
          'benches/fib.rs',
        ],
        hotFiles: ['crates/vm/src/bytecode.rs', 'crates/typeck/src/infer.rs', 'crates/parser/src/ast.rs'],
      },
      {
        titlePrefix: 'WASM playground & diagnostics polish',
        commits: 14,
        tagOnLast: 'v0.8.0',
        renamePair: ['crates/vm/src/frame.rs', 'crates/vm/src/callstack.rs'],
        newFiles: [
          'web/index.html',
          'web/playground.ts',
          'web/editor.css',
          'crates/wasm/src/bindings.rs',
          'docs/spec.md',
        ],
        hotFiles: ['crates/vm/src/bytecode.rs', 'web/playground.ts', 'crates/wasm/src/bindings.rs'],
      },
    ],
  },
  {
    id: 'stardrift-game',
    repoName: 'stardrift-engine',
    branch: 'main',
    tagline: '42-commit Indie WebGL Game Jam -> Steam Demo',
    description:
      'Solo + audio artist sprint building shaders, procedural galaxy generation, Web Audio synth, and boss encounters.',
    startTimestamp: 1761955200,
    seed: 44556677,
    authors: [
      { name: 'Kai Rivera', email: 'kai@stardrift.gg' },
      { name: 'Mina Cho', email: 'mina@stardrift.gg' },
    ],
    phases: [
      {
        titlePrefix: '48h game jam prototype & ship controls',
        commits: 14,
        tagOnLast: 'v0.1.0-jam',
        newFiles: [
          'README.md',
          'src/gameLoop.ts',
          'src/shipPhysics.ts',
          'shaders/starfield.glsl',
          'shaders/thruster.glsl',
          'audio/synth.ts',
        ],
        hotFiles: ['src/gameLoop.ts', 'src/shipPhysics.ts', 'shaders/starfield.glsl'],
      },
      {
        titlePrefix: 'procedural galaxy, bosses & adaptive soundtrack',
        commits: 16,
        surgeLast: true,
        newFiles: [
          'world/galaxyGen.ts',
          'world/asteroidBelt.ts',
          'combat/bossAi.ts',
          'combat/weaponBank.ts',
          'audio/adaptiveTrack.ts',
          'ui/hudOverlay.tsx',
        ],
        hotFiles: ['src/gameLoop.ts', 'combat/bossAi.ts', 'audio/adaptiveTrack.ts', 'shaders/starfield.glsl'],
      },
      {
        titlePrefix: 'demo polish, save slots & balance pass',
        commits: 12,
        tagOnLast: 'v0.4.0-demo',
        deleteFiles: ['shaders/thruster.glsl'],
        newFiles: [
          'ui/titleScreen.tsx',
          'world/saveSlots.ts',
          'shaders/bloomPost.glsl',
          'tests/physics.test.ts',
        ],
        hotFiles: ['src/gameLoop.ts', 'src/shipPhysics.ts', 'combat/bossAi.ts', 'ui/hudOverlay.tsx'],
      },
    ],
  },
];

export const DEMO_REELS: DemoReelEntry[] = DEMO_SPECS.map((spec) => ({
  id: spec.id,
  title: spec.repoName,
  tagline: spec.tagline,
  reel: buildScenarioReel(spec),
}));
