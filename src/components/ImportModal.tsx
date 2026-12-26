import React, { useState } from 'react';
import { Check, Copy, FileUp, Terminal, X } from 'lucide-react';
import { DEMO_REELS } from '../core/demos.js';
import { buildPosixGitLogCommand, buildPowerShellGitLogCommand } from '../core/exporter.js';
import { parseAnyStoryInput } from '../core/parser.js';
import { GitStoryReel } from '../core/schema.js';

interface ImportModalProps {
  open: boolean;
  onClose: () => void;
  onLoadReel: (reel: GitStoryReel) => void;
}

export function ImportModal({ open, onClose, onLoadReel }: ImportModalProps) {
  const [rawText, setRawText] = useState('');
  const [repoName, setRepoName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  if (!open) return null;

  const posixCmd = buildPosixGitLogCommand(400);
  const psCmd = buildPowerShellGitLogCommand(400);

  const copyCommand = async (key: string, cmd: string) => {
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      setError('Clipboard unavailable in this context — copy the command manually.');
    }
  };

  const handleParsePaste = () => {
    setError(null);
    try {
      const reel = parseAnyStoryInput(rawText, repoName.trim() || 'local-git-repo');
      onLoadReel(reel);
      setRawText('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to parse Git log or JSON reel.');
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const fallback = file.name.replace(/\.(git-story\.json|json|txt|log)$/i, '') || 'uploaded-repo';
      const reel = parseAnyStoryInput(text, repoName.trim() || fallback);
      onLoadReel(reel);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not parse uploaded file.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <div>
            <h2 className="text-base font-bold text-white">Load Real Git Repository History</h2>
            <p className="text-xs text-slate-400">
              100% local in-browser processing — paste raw <code className="text-cyan-300">git log</code> output, upload a CLI reel, or explore demo reels.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto p-5">
          {/* Step 1: Copyable Git Log Command */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-3.5">
            <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-cyan-300">
              <Terminal className="h-4 w-4" />
              <span>Run inside any local Git repo, then paste below</span>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-900 px-3 py-2">
                <code className="truncate font-mono text-[11px] text-slate-300">{posixCmd}</code>
                <button
                  type="button"
                  onClick={() => copyCommand('posix', posixCmd)}
                  className="flex shrink-0 items-center gap-1 rounded-md bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-cyan-300 hover:bg-slate-700"
                >
                  {copiedKey === 'posix' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>Bash/Zsh</span>
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-900 px-3 py-2">
                <code className="truncate font-mono text-[11px] text-slate-300">{psCmd}</code>
                <button
                  type="button"
                  onClick={() => copyCommand('ps', psCmd)}
                  className="flex shrink-0 items-center gap-1 rounded-md bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-cyan-300 hover:bg-slate-700"
                >
                  {copiedKey === 'ps' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>PowerShell</span>
                </button>
              </div>
            </div>
          </div>

          {/* Step 2: Upload or Paste */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">
                Repository Display Name (optional)
              </label>
              <input
                type="text"
                value={repoName}
                onChange={(e) => setRepoName(e.target.value)}
                placeholder="e.g. my-awesome-project"
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-cyan-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">
                Upload .git-story.json or .log File
              </label>
              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-slate-700 bg-slate-950 px-3 py-2 text-xs font-semibold text-cyan-300 transition hover:border-cyan-500">
                <FileUp className="h-4 w-4" />
                <span>Choose File...</span>
                <input
                  type="file"
                  accept=".json,.txt,.log"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-300">
              Paste git log output or GitStory JSON
            </label>
            <textarea
              rows={5}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder="===GSC_COMMIT===a1b2c3d4|~|Alice|~|alice@dev|~|1756684800|~|HEAD -> main|~|feat: init..."
              className="w-full rounded-lg border border-slate-700 bg-slate-950 p-3 font-mono text-xs text-slate-200 placeholder-slate-600 focus:border-cyan-500 focus:outline-none"
            />
          </div>

          {error && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-700 px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleParsePaste}
              disabled={!rawText.trim()}
              className="rounded-lg bg-cyan-500 px-4 py-2 text-xs font-bold text-slate-950 transition hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Play Imported Repository
            </button>
          </div>

          {/* Built-in Demo Reels */}
          <div className="border-t border-slate-800 pt-4">
            <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
              Or Switch Built-in Demo Cinema Reel
            </div>
            <div className="grid gap-2 sm:grid-cols-3">
              {DEMO_REELS.map((demo) => (
                <button
                  key={demo.id}
                  type="button"
                  onClick={() => {
                    onLoadReel(demo.reel);
                    onClose();
                  }}
                  className="rounded-xl border border-slate-800 bg-slate-950/80 p-3 text-left transition hover:border-cyan-500/60"
                >
                  <div className="font-mono text-xs font-bold text-cyan-300">{demo.title}</div>
                  <div className="mt-1 text-[11px] text-slate-400">{demo.tagline}</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
