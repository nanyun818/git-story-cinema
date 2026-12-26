import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Download,
  Film,
  Flame,
  FolderGit2,
  GitBranch,
  Maximize2,
  Network,
  Orbit,
  Tag,
  Upload,
  Video,
} from 'lucide-react';
import { CinemaCanvas, CinemaCanvasHandle, ViewMode } from './components/CinemaCanvas.js';
import { ImportModal } from './components/ImportModal.js';
import { StorySidebar } from './components/StorySidebar.js';
import { TimelineBar } from './components/TimelineBar.js';
import { analyzeStoryReel } from './core/analytics.js';
import { DEMO_REELS } from './core/demos.js';
import { buildStandaloneHtmlCinema, serializeStoryReel } from './core/exporter.js';
import { parseAnyStoryInput } from './core/parser.js';
import { GitStoryReel } from './core/schema.js';

export default function App() {
  const [reel, setReel] = useState<GitStoryReel>(() => DEMO_REELS[0]!.reel);
  const [commitIndex, setCommitIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [viewMode, setViewMode] = useState<ViewMode>('cinema');
  const [showLabels, setShowLabels] = useState(true);
  const [autoFit, setAutoFit] = useState(true);
  const [importOpen, setImportOpen] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [dragOver, setDragOver] = useState(false);

  const canvasHandleRef = useRef<CinemaCanvasHandle | null>(null);

  // Full-history analytics for timeline milestones & sparkline
  const fullAnalytics = useMemo(() => analyzeStoryReel(reel), [reel]);

  // Progressive analytics up to current commit frame for live sidebar & heatmap
  const liveAnalytics = useMemo(
    () => analyzeStoryReel(reel, commitIndex),
    [reel, commitIndex]
  );

  const currentCommit = reel.commits[commitIndex] ?? null;

  const activeMilestone = useMemo(() => {
    return (
      fullAnalytics.milestones.find(
        (m) => commitIndex >= m.commitIndex && commitIndex <= m.commitIndex + 2
      ) ?? null
    );
  }, [fullAnalytics.milestones, commitIndex]);

  const handleLoadReel = useCallback((nextReel: GitStoryReel) => {
    setReel(nextReel);
    setCommitIndex(0);
    setIsPlaying(true);
  }, []);

  const handleStep = useCallback(
    (delta: number) => {
      setIsPlaying(false);
      setCommitIndex((prev) =>
        Math.max(0, Math.min(reel.commits.length - 1, prev + delta))
      );
    },
    [reel.commits.length]
  );

  const handleSeek = useCallback(
    (index: number) => {
      setCommitIndex(Math.max(0, Math.min(reel.commits.length - 1, index)));
    },
    [reel.commits.length]
  );

  const handleReplay = useCallback(() => {
    setCommitIndex(0);
    setIsPlaying(true);
  }, []);

  // Playback ticker
  useEffect(() => {
    if (!isPlaying || reel.commits.length <= 1) return;
    const intervalMs = Math.max(85, Math.round(620 / speed));
    const timer = window.setInterval(() => {
      setCommitIndex((prev) => {
        if (prev >= reel.commits.length - 1) {
          setIsPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [isPlaying, speed, reel.commits.length]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        importOpen ||
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        setIsPlaying((p) => !p);
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        handleStep(1);
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        handleStep(-1);
      } else if (e.key === '1') {
        setViewMode('cinema');
      } else if (e.key === '2') {
        setViewMode('heatmap');
      } else if (e.key === '3') {
        setViewMode('constellation');
      } else if (e.key.toLowerCase() === 'r') {
        canvasHandleRef.current?.resetCamera();
      } else if (e.key.toLowerCase() === 'l') {
        setShowLabels((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [importOpen, handleStep]);

  const exportOfflineHtml = () => {
    const html = buildStandaloneHtmlCinema(reel);
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${reel.repoName}-cinema.html`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1200);
  };

  const exportReelJson = () => {
    const blob = new Blob([serializeStoryReel(reel)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${reel.repoName}.git-story.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1200);
  };

  return (
    <div
      className="flex h-screen flex-col overflow-hidden bg-slate-950 text-slate-100"
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={async (e) => {
        e.preventDefault();
        setDragOver(false);
        const file = e.dataTransfer.files?.[0];
        if (!file) return;
        try {
          const text = await file.text();
          const parsed = parseAnyStoryInput(
            text,
            file.name.replace(/\.(git-story\.json|json|log|txt)$/i, '')
          );
          handleLoadReel(parsed);
        } catch {
          setImportOpen(true);
        }
      }}
    >
      {/* Top Studio Bar */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/90 bg-slate-900/85 px-4 py-2.5 backdrop-blur-md">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-400 to-indigo-500 text-slate-950 shadow-lg shadow-cyan-500/20">
            <Film className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-sm font-extrabold tracking-tight text-white">
                Git Story Cinema
              </h1>
              <span className="inline-flex items-center gap-1 rounded-md border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-cyan-300">
                <FolderGit2 className="h-3 w-3" />
                {reel.repoName}
              </span>
              <span className="hidden items-center gap-1 rounded-md border border-slate-700 bg-slate-800/80 px-2 py-0.5 font-mono text-[11px] text-slate-300 md:inline-flex">
                <GitBranch className="h-3 w-3 text-slate-400" />
                {reel.branch}
              </span>
            </div>
            <p className="hidden text-[11px] text-slate-400 lg:block">
              Codebase growth movie, contributor constellation & churn hotspot observatory
            </p>
          </div>
        </div>

        {/* Center Mode Switcher */}
        <div className="flex items-center gap-1 rounded-xl border border-slate-800 bg-slate-950/90 p-1">
          {[
            { id: 'cinema', label: 'Growth Cinema', icon: Orbit },
            { id: 'heatmap', label: 'Churn Heatmap', icon: Flame },
            { id: 'constellation', label: 'Constellation', icon: Network },
          ].map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setViewMode(id as ViewMode)}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                viewMode === id
                  ? 'bg-cyan-500/20 text-cyan-300 shadow-inner'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{label}</span>
            </button>
          ))}
        </div>

        {/* Right Controls & Exporters */}
        <div className="flex flex-wrap items-center gap-1.5">
          {/* Quick Demo Switcher */}
          <select
            aria-label="Select demo repository"
            value={DEMO_REELS.some((d) => d.reel.repoName === reel.repoName) ? reel.repoName : '__custom__'}
            onChange={(e) => {
              const found = DEMO_REELS.find((d) => d.reel.repoName === e.target.value);
              if (found) handleLoadReel(found.reel);
            }}
            className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs font-medium text-slate-200 focus:border-cyan-500 focus:outline-none"
          >
            {DEMO_REELS.map((d) => (
              <option key={d.id} value={d.reel.repoName}>
                Demo: {d.title}
              </option>
            ))}
            {!DEMO_REELS.some((d) => d.reel.repoName === reel.repoName) && (
              <option value="__custom__">Loaded: {reel.repoName}</option>
            )}
          </select>

          <button
            type="button"
            onClick={() => setImportOpen(true)}
            className="flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3 py-1.5 text-xs font-bold text-slate-950 transition hover:bg-cyan-400"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Load Repo</span>
          </button>

          <button
            type="button"
            onClick={() => setShowLabels((v) => !v)}
            title="Toggle Labels (L)"
            className={`rounded-lg border p-1.5 transition ${
              showLabels
                ? 'border-cyan-500/50 bg-cyan-500/15 text-cyan-300'
                : 'border-slate-700 bg-slate-900 text-slate-400'
            }`}
          >
            <Tag className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              setAutoFit((v) => !v);
              canvasHandleRef.current?.resetCamera();
            }}
            title="Toggle Auto-Fit Camera (R)"
            className={`rounded-lg border p-1.5 transition ${
              autoFit
                ? 'border-cyan-500/50 bg-cyan-500/15 text-cyan-300'
                : 'border-slate-700 bg-slate-900 text-slate-400'
            }`}
          >
            <Maximize2 className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => canvasHandleRef.current?.capturePosterPng()}
            title="Download Cinema Frame Poster (.png)"
            className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-300 transition hover:border-cyan-500/60 hover:text-white"
          >
            <Camera className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => canvasHandleRef.current?.toggleRecording()}
            title="Record Canvas Movie (.webm)"
            className={`flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
              isRecording
                ? 'animate-pulse border-rose-500 bg-rose-500/20 text-rose-300'
                : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-cyan-500/60 hover:text-white'
            }`}
          >
            <Video className="h-3.5 w-3.5" />
            <span className="hidden xl:inline">{isRecording ? 'Stop REC' : 'WebM'}</span>
          </button>

          <button
            type="button"
            onClick={exportOfflineHtml}
            title="Export Self-Contained Offline HTML Cinema"
            className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-slate-300 transition hover:border-cyan-500/60 hover:text-white"
          >
            <Download className="h-3.5 w-3.5" />
            <span className="hidden xl:inline">HTML</span>
          </button>

          <button
            type="button"
            onClick={exportReelJson}
            title="Download .git-story.json Reel"
            className="hidden rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono text-[11px] font-semibold text-slate-300 transition hover:border-cyan-500/60 hover:text-white 2xl:inline-block"
          >
            JSON
          </button>
        </div>
      </header>

      {/* Main Workspace */}
      <main className="grid min-h-0 flex-1 grid-cols-1 gap-3 p-3 lg:grid-cols-[1fr_340px]">
        <div className="flex min-h-0 flex-col gap-3">
          <div className="min-h-0 flex-1">
            <CinemaCanvas
              ref={canvasHandleRef}
              reel={reel}
              analytics={liveAnalytics}
              commitIndex={commitIndex}
              isPlaying={isPlaying}
              viewMode={viewMode}
              showLabels={showLabels}
              autoFit={autoFit}
              activeMilestone={activeMilestone}
              onRecordingChange={setIsRecording}
            />
          </div>

          <TimelineBar
            commitIndex={commitIndex}
            totalCommits={reel.commits.length}
            isPlaying={isPlaying}
            speed={speed}
            activityBuckets={fullAnalytics.activityBuckets}
            milestones={fullAnalytics.milestones}
            currentDateLabel={currentCommit ? currentCommit.isoDate.slice(0, 10) : '—'}
            onTogglePlay={() => setIsPlaying((p) => !p)}
            onStep={handleStep}
            onSeek={handleSeek}
            onSpeedChange={setSpeed}
            onReplay={handleReplay}
          />
        </div>

        <div className="min-h-0">
          <StorySidebar
            analytics={liveAnalytics}
            currentCommit={currentCommit}
            commitIndex={commitIndex}
            onJumpCommit={(idx) => {
              setIsPlaying(false);
              setCommitIndex(idx);
            }}
          />
        </div>
      </main>

      {/* Drag & Drop Overlay */}
      {dragOver && (
        <div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center bg-cyan-950/70 backdrop-blur-sm">
          <div className="rounded-2xl border-2 border-dashed border-cyan-400 bg-slate-900/95 px-8 py-6 text-center shadow-2xl">
            <div className="text-lg font-bold text-cyan-300">Drop .git-story.json or git log file</div>
            <div className="mt-1 text-xs text-slate-400">Instant local playback — no upload leaves your machine</div>
          </div>
        </div>
      )}

      <ImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onLoadReel={handleLoadReel}
      />
    </div>
  );
}
