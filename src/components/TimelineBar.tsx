import { Pause, Play, RotateCcw, SkipBack, SkipForward } from 'lucide-react';
import { StoryMilestone } from '../core/schema.js';

interface TimelineBarProps {
  commitIndex: number;
  totalCommits: number;
  isPlaying: boolean;
  speed: number;
  activityBuckets: number[];
  milestones: StoryMilestone[];
  currentDateLabel: string;
  onTogglePlay: () => void;
  onStep: (delta: number) => void;
  onSeek: (index: number) => void;
  onSpeedChange: (speed: number) => void;
  onReplay: () => void;
}

const SPEED_OPTIONS = [0.5, 1, 2, 4, 8];

export function TimelineBar({
  commitIndex,
  totalCommits,
  isPlaying,
  speed,
  activityBuckets,
  milestones,
  currentDateLabel,
  onTogglePlay,
  onStep,
  onSeek,
  onSpeedChange,
  onReplay,
}: TimelineBarProps) {
  const maxIdx = Math.max(0, totalCommits - 1);
  const maxBucket = Math.max(1, ...activityBuckets);

  return (
    <div className="rounded-xl border border-slate-800/90 bg-slate-900/80 px-4 py-3 backdrop-blur-md">
      {/* Sparkline + Milestone Markers */}
      <div className="relative mb-2 flex h-10 items-end gap-0.5 px-1">
        {activityBuckets.map((val, idx) => {
          const ratio = val / maxBucket;
          const bucketProgress = idx / Math.max(1, activityBuckets.length - 1);
          const currentProgress = maxIdx > 0 ? commitIndex / maxIdx : 0;
          const active = bucketProgress <= currentProgress;
          return (
            <div
              key={idx}
              className="flex-1 rounded-t-sm transition-colors duration-150"
              style={{
                height: `${Math.max(10, Math.round(ratio * 100))}%`,
                backgroundColor: active ? 'rgba(56, 189, 248, 0.72)' : 'rgba(51, 65, 85, 0.55)',
              }}
            />
          );
        })}

        {/* Clickable Story Milestone Dots */}
        {milestones.map((m) => {
          const pct = maxIdx > 0 ? (m.commitIndex / maxIdx) * 100 : 0;
          const isCurrent = Math.abs(m.commitIndex - commitIndex) <= 1;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => onSeek(m.commitIndex)}
              title={`${m.title} (${m.isoDate.slice(0, 10)}) — ${m.subtitle}`}
              className={`absolute top-0 -translate-x-1/2 rounded-full border transition-transform hover:scale-125 ${
                m.kind === 'release'
                  ? 'h-3 w-3 border-amber-200 bg-amber-400'
                  : m.kind === 'refactor'
                    ? 'h-2.5 w-2.5 border-fuchsia-200 bg-fuchsia-400'
                    : 'h-2.5 w-2.5 border-cyan-100 bg-cyan-400'
              } ${isCurrent ? 'scale-125 ring-2 ring-cyan-300/60' : ''}`}
              style={{ left: `${pct}%` }}
            />
          );
        })}
      </div>

      {/* Range Scrubber */}
      <input
        type="range"
        min={0}
        max={maxIdx}
        value={commitIndex}
        onChange={(e) => onSeek(Number(e.target.value))}
        aria-label="Commit timeline scrubber"
        className="h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-slate-800 accent-cyan-400"
      />

      {/* Playback Controls Row */}
      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onReplay}
            title="Restart from Genesis (0)"
            className="rounded-lg border border-slate-700/80 bg-slate-800/80 p-2 text-slate-300 transition hover:border-cyan-500/60 hover:text-white"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => onStep(-1)}
            title="Previous Commit (Left Arrow)"
            className="rounded-lg border border-slate-700/80 bg-slate-800/80 p-2 text-slate-300 transition hover:border-cyan-500/60 hover:text-white"
          >
            <SkipBack className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onTogglePlay}
            title="Play / Pause (Space)"
            className="flex items-center gap-1.5 rounded-lg bg-cyan-500 px-4 py-2 text-xs font-bold text-slate-950 shadow-md shadow-cyan-500/20 transition hover:bg-cyan-400"
          >
            {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            <span>{isPlaying ? 'Pause' : 'Play'}</span>
          </button>
          <button
            type="button"
            onClick={() => onStep(1)}
            title="Next Commit (Right Arrow)"
            className="rounded-lg border border-slate-700/80 bg-slate-800/80 p-2 text-slate-300 transition hover:border-cyan-500/60 hover:text-white"
          >
            <SkipForward className="h-4 w-4" />
          </button>
        </div>

        <div className="flex items-center gap-3 text-xs">
          <span className="font-mono text-slate-300">
            Commit <strong className="text-cyan-300">{commitIndex + 1}</strong> / {totalCommits}
          </span>
          <span className="hidden text-slate-500 sm:inline">|</span>
          <span className="hidden font-mono text-slate-400 sm:inline">{currentDateLabel}</span>
        </div>

        <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-950/70 p-1">
          {SPEED_OPTIONS.map((opt) => (
            <button
              key={opt}
              type="button"
              onClick={() => onSpeedChange(opt)}
              className={`rounded-md px-2 py-1 font-mono text-[11px] font-semibold transition ${
                speed === opt
                  ? 'bg-cyan-500/20 text-cyan-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {opt}x
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
