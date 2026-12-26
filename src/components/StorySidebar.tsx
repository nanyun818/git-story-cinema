import { useState } from 'react';
import { Flame, GitCommitHorizontal, Sparkles, Users } from 'lucide-react';
import { CommitEvent, RepoAnalytics } from '../core/schema.js';

interface StorySidebarProps {
  analytics: RepoAnalytics;
  currentCommit: CommitEvent | null;
  commitIndex: number;
  onJumpCommit: (index: number) => void;
}

type TabKey = 'chapters' | 'hotspots' | 'authors' | 'commit';

export function StorySidebar({
  analytics,
  currentCommit,
  commitIndex,
  onJumpCommit,
}: StorySidebarProps) {
  const [tab, setTab] = useState<TabKey>('chapters');

  return (
    <aside className="flex h-full flex-col overflow-hidden rounded-xl border border-slate-800/90 bg-slate-900/75 backdrop-blur-md">
      {/* Compact KPI Header */}
      <div className="grid grid-cols-3 gap-2 border-b border-slate-800/90 p-3 text-center">
        <div className="rounded-lg bg-slate-950/80 px-2 py-1.5">
          <div className="font-mono text-sm font-bold text-cyan-300">
            {analytics.currentActiveFiles}
          </div>
          <div className="text-[10px] uppercase tracking-wider text-slate-400">Files</div>
        </div>
        <div className="rounded-lg bg-slate-950/80 px-2 py-1.5">
          <div className="font-mono text-sm font-bold text-emerald-300">
            +{analytics.totalAdditions.toLocaleString()}
          </div>
          <div className="text-[10px] uppercase tracking-wider text-slate-400">Added</div>
        </div>
        <div className="rounded-lg bg-slate-950/80 px-2 py-1.5">
          <div className="font-mono text-sm font-bold text-rose-300">
            -{analytics.totalDeletions.toLocaleString()}
          </div>
          <div className="text-[10px] uppercase tracking-wider text-slate-400">Deleted</div>
        </div>
      </div>

      {/* Language Mix Bar */}
      {analytics.languages.length > 0 && (
        <div className="border-b border-slate-800/90 px-3 py-2.5">
          <div className="mb-1.5 flex h-2 overflow-hidden rounded-full bg-slate-800">
            {analytics.languages.slice(0, 6).map((lang) => (
              <div
                key={lang.language}
                title={`${lang.language}: ${lang.fileCount} files (${Math.round(lang.ratio * 100)}%)`}
                style={{ width: `${Math.max(3, lang.ratio * 100)}%`, backgroundColor: lang.color }}
              />
            ))}
          </div>
          <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-300">
            {analytics.languages.slice(0, 5).map((lang) => (
              <span key={lang.language} className="inline-flex items-center gap-1">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: lang.color }}
                />
                <span>{lang.language}</span>
                <span className="font-mono text-slate-500">{Math.round(lang.ratio * 100)}%</span>
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="grid grid-cols-4 border-b border-slate-800/90 bg-slate-950/50 p-1 text-[11px] font-semibold">
        {[
          { key: 'chapters', label: 'Story', icon: Sparkles },
          { key: 'hotspots', label: 'Hotspots', icon: Flame },
          { key: 'authors', label: 'Crew', icon: Users },
          { key: 'commit', label: 'Diff', icon: GitCommitHorizontal },
        ].map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key as TabKey)}
            className={`flex items-center justify-center gap-1 rounded-lg py-1.5 transition ${
              tab === key
                ? 'bg-cyan-500/20 text-cyan-300'
                : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-200'
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto p-3">
        {tab === 'chapters' && (
          <div className="space-y-2">
            {analytics.milestones.map((m) => {
              const active = m.commitIndex === commitIndex;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onJumpCommit(m.commitIndex)}
                  className={`w-full rounded-lg border p-2.5 text-left transition ${
                    active
                      ? 'border-cyan-400/70 bg-cyan-500/10'
                      : 'border-slate-800 bg-slate-950/60 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-wider">
                    <span
                      className={
                        m.kind === 'release'
                          ? 'text-amber-400'
                          : m.kind === 'refactor'
                            ? 'text-fuchsia-400'
                            : m.kind === 'cleanup'
                              ? 'text-rose-400'
                              : 'text-cyan-400'
                      }
                    >
                      {m.kind}
                    </span>
                    <span className="font-mono text-slate-400">{m.metricBadge}</span>
                  </div>
                  <div className="mt-0.5 text-xs font-semibold text-white">{m.title}</div>
                  <div className="mt-0.5 line-clamp-1 text-[11px] text-slate-400">{m.subtitle}</div>
                  <div className="mt-1 flex items-center justify-between text-[10px] text-slate-500">
                    <span>{m.author}</span>
                    <span className="font-mono">{m.isoDate.slice(0, 10)}</span>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {tab === 'hotspots' && (
          <div className="space-y-2">
            {analytics.hotspots.slice(0, 16).map((h) => (
              <button
                key={h.path}
                type="button"
                onClick={() => onJumpCommit(h.lastTouchedIndex)}
                className="w-full rounded-lg border border-slate-800 bg-slate-950/60 p-2.5 text-left transition hover:border-slate-700"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-mono text-xs font-semibold text-slate-100">
                    {h.path}
                  </span>
                  <span
                    className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                      h.busFactorRisk === 'high'
                        ? 'bg-rose-500/20 text-rose-300'
                        : h.busFactorRisk === 'medium'
                          ? 'bg-amber-500/20 text-amber-300'
                          : 'bg-emerald-500/15 text-emerald-300'
                    }`}
                  >
                    {h.busFactorRisk} risk
                  </span>
                </div>
                <div className="mt-1 flex items-center justify-between text-[11px] text-slate-400">
                  <span>
                    {h.churn} churn · {h.touches} edits
                  </span>
                  <span>
                    {h.authors.length} author{h.authors.length === 1 ? '' : 's'}
                  </span>
                </div>
              </button>
            ))}
          </div>
        )}

        {tab === 'authors' && (
          <div className="space-y-2">
            {analytics.authors.map((a) => (
              <button
                key={a.name}
                type="button"
                onClick={() => onJumpCommit(a.lastCommitIndex)}
                className="w-full rounded-lg border border-slate-800 bg-slate-950/60 p-2.5 text-left transition hover:border-slate-700"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span
                      className="h-3 w-3 rounded-full"
                      style={{ backgroundColor: a.color }}
                    />
                    <span className="text-xs font-semibold text-white">{a.name}</span>
                  </div>
                  <span className="font-mono text-xs font-bold text-cyan-300">
                    {a.commits} commits
                  </span>
                </div>
                <div className="mt-1 flex items-center justify-between text-[11px] text-slate-400">
                  <span>Home: {a.primaryDirectory}/</span>
                  <span className="font-mono">
                    <span className="text-emerald-400">+{a.additions}</span>{' '}
                    <span className="text-rose-400">-{a.deletions}</span>
                  </span>
                </div>
              </button>
            ))}
          </div>
        )}

        {tab === 'commit' && currentCommit && (
          <div className="space-y-3">
            <div className="rounded-lg border border-slate-800 bg-slate-950/80 p-3">
              <div className="font-mono text-[11px] text-cyan-400">
                {currentCommit.shortHash} · {currentCommit.isoDate.slice(0, 10)}
              </div>
              <div className="mt-1 text-xs font-bold text-white">{currentCommit.subject}</div>
              <div className="mt-1 text-[11px] text-slate-400">by {currentCommit.author}</div>
              {currentCommit.tags.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1">
                  {currentCommit.tags.map((t) => (
                    <span
                      key={t}
                      className="rounded bg-amber-500/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-300"
                    >
                      {t}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              {currentCommit.files.map((fc, idx) => (
                <div
                  key={`${fc.path}-${idx}`}
                  className="flex items-center justify-between gap-2 rounded-lg border border-slate-800/80 bg-slate-950/50 px-2.5 py-1.5 text-[11px]"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className={`shrink-0 rounded px-1 py-0.5 font-mono text-[10px] font-bold ${
                        fc.action === 'A'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : fc.action === 'D'
                            ? 'bg-rose-500/20 text-rose-300'
                            : fc.action === 'R'
                              ? 'bg-amber-500/20 text-amber-300'
                              : 'bg-sky-500/20 text-sky-300'
                      }`}
                    >
                      {fc.action}
                    </span>
                    <span className="truncate font-mono text-slate-200">{fc.path}</span>
                  </div>
                  <span className="shrink-0 font-mono text-[10px]">
                    <span className="text-emerald-400">+{fc.additions}</span>{' '}
                    <span className="text-rose-400">-{fc.deletions}</span>
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
