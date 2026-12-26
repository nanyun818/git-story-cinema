import { z } from 'zod';

export const FileActionSchema = z.enum(['A', 'M', 'D', 'R']);
export type FileAction = z.infer<typeof FileActionSchema>;

export const FileChangeSchema = z.object({
  path: z.string().min(1),
  previousPath: z.string().optional(),
  action: FileActionSchema,
  additions: z.number().int().nonnegative(),
  deletions: z.number().int().nonnegative(),
  isBinary: z.boolean().default(false),
});
export type FileChange = z.infer<typeof FileChangeSchema>;

export const CommitEventSchema = z.object({
  hash: z.string().min(4),
  shortHash: z.string().min(4),
  author: z.string().min(1),
  email: z.string().default(''),
  timestamp: z.number().int().nonnegative(),
  isoDate: z.string(),
  subject: z.string(),
  tags: z.array(z.string()).default([]),
  files: z.array(FileChangeSchema),
});
export type CommitEvent = z.infer<typeof CommitEventSchema>;

export const GitStoryReelSchema = z.object({
  schemaVersion: z.literal('1.0'),
  repoName: z.string().min(1),
  branch: z.string().default('main'),
  generatedAt: z.string(),
  description: z.string().default(''),
  commits: z.array(CommitEventSchema),
});
export type GitStoryReel = z.infer<typeof GitStoryReelSchema>;

export type MilestoneKind =
  | 'genesis'
  | 'release'
  | 'refactor'
  | 'subsystem'
  | 'sprint'
  | 'cleanup'
  | 'finale';

export interface StoryMilestone {
  id: string;
  commitIndex: number;
  hash: string;
  isoDate: string;
  kind: MilestoneKind;
  title: string;
  subtitle: string;
  author: string;
  metricBadge: string;
}

export interface FileHotspot {
  path: string;
  directory: string;
  extension: string;
  language: string;
  color: string;
  touches: number;
  totalAdditions: number;
  totalDeletions: number;
  churn: number;
  estimatedLines: number;
  authors: string[];
  busFactorRisk: 'low' | 'medium' | 'high';
  lastTouchedIndex: number;
  alive: boolean;
}

export interface AuthorSummary {
  name: string;
  email: string;
  color: string;
  commits: number;
  additions: number;
  deletions: number;
  filesTouched: number;
  primaryDirectory: string;
  firstCommitIndex: number;
  lastCommitIndex: number;
}

export interface CoAuthorLink {
  source: string;
  target: string;
  sharedFiles: number;
}

export interface LanguageShare {
  language: string;
  color: string;
  fileCount: number;
  ratio: number;
}

export interface DirectoryOwnership {
  directory: string;
  fileCount: number;
  totalChurn: number;
  topAuthor: string;
  topAuthorColor: string;
}

export interface RepoAnalytics {
  totalCommits: number;
  totalAuthors: number;
  totalAdditions: number;
  totalDeletions: number;
  peakActiveFiles: number;
  currentActiveFiles: number;
  spanDays: number;
  milestones: StoryMilestone[];
  hotspots: FileHotspot[];
  authors: AuthorSummary[];
  coAuthorLinks: CoAuthorLink[];
  languages: LanguageShare[];
  directories: DirectoryOwnership[];
  activityBuckets: number[];
}

export interface LanguageMeta {
  name: string;
  color: string;
}

const EXTENSION_MAP: Record<string, LanguageMeta> = {
  ts: { name: 'TypeScript', color: '#38bdf8' },
  tsx: { name: 'TypeScript', color: '#22d3ee' },
  js: { name: 'JavaScript', color: '#facc15' },
  jsx: { name: 'JavaScript', color: '#fde047' },
  mjs: { name: 'JavaScript', color: '#eab308' },
  py: { name: 'Python', color: '#4ade80' },
  rs: { name: 'Rust', color: '#fb923c' },
  go: { name: 'Go', color: '#2dd4bf' },
  css: { name: 'CSS', color: '#c084fc' },
  scss: { name: 'CSS', color: '#a855f7' },
  html: { name: 'HTML', color: '#f97316' },
  md: { name: 'Markdown', color: '#94a3b8' },
  json: { name: 'JSON', color: '#f59e0b' },
  yaml: { name: 'YAML', color: '#e879f9' },
  yml: { name: 'YAML', color: '#e879f9' },
  toml: { name: 'TOML', color: '#fb7185' },
  sql: { name: 'SQL', color: '#60a5fa' },
  sh: { name: 'Shell', color: '#34d399' },
  ps1: { name: 'Shell', color: '#10b981' },
  glsl: { name: 'Shader', color: '#f43f5e' },
  wgsl: { name: 'Shader', color: '#f43f5e' },
  c: { name: 'C/C++', color: '#818cf8' },
  cpp: { name: 'C/C++', color: '#6366f1' },
  h: { name: 'C/C++', color: '#a5b4fc' },
  java: { name: 'Java', color: '#f87171' },
  rb: { name: 'Ruby', color: '#ef4444' },
  vue: { name: 'Vue', color: '#10b981' },
  svelte: { name: 'Svelte', color: '#ff5722' },
  svg: { name: 'Asset', color: '#ec4899' },
  png: { name: 'Asset', color: '#f472b6' },
};

const AUTHOR_PALETTE = [
  '#38bdf8',
  '#f472b6',
  '#4ade80',
  '#fb923c',
  '#c084fc',
  '#facc15',
  '#2dd4bf',
  '#fb7185',
  '#818cf8',
  '#a3e635',
];

export function getExtension(filePath: string): string {
  const base = filePath.split('/').pop() ?? filePath;
  const idx = base.lastIndexOf('.');
  if (idx <= 0 || idx === base.length - 1) return '';
  return base.slice(idx + 1).toLowerCase();
}

export function getLanguageMeta(filePath: string): LanguageMeta {
  const ext = getExtension(filePath);
  if (ext && EXTENSION_MAP[ext]) {
    return EXTENSION_MAP[ext];
  }
  const lower = (filePath.split('/').pop() ?? '').toLowerCase();
  if (lower === 'dockerfile' || lower === 'makefile') {
    return { name: 'Build', color: '#64748b' };
  }
  return { name: 'Other', color: '#94a3b8' };
}

export function getAuthorColor(name: string): string {
  let hash = 2166136261;
  for (let i = 0; i < name.length; i += 1) {
    hash ^= name.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const idx = Math.abs(hash) % AUTHOR_PALETTE.length;
  return AUTHOR_PALETTE[idx] ?? '#38bdf8';
}

export function getTopDirectory(filePath: string): string {
  const normalized = filePath.replace(/\\/g, '/').replace(/^\/+/, '');
  const parts = normalized.split('/');
  if (parts.length <= 1) return '(root)';
  return parts[0] ?? '(root)';
}
