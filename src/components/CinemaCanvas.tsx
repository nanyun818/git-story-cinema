import React, { useEffect, useImperativeHandle, useRef, useState } from 'react';
import { CinemaNode, CinemaPhysicsWorld } from '../core/physics.js';
import { GitStoryReel, RepoAnalytics, StoryMilestone } from '../core/schema.js';

export type ViewMode = 'cinema' | 'heatmap' | 'constellation';

export interface CinemaCanvasHandle {
  resetCamera: () => void;
  capturePosterPng: () => void;
  toggleRecording: () => void;
}

interface CinemaCanvasProps {
  reel: GitStoryReel;
  analytics: RepoAnalytics;
  commitIndex: number;
  isPlaying: boolean;
  viewMode: ViewMode;
  showLabels: boolean;
  autoFit: boolean;
  activeMilestone: StoryMilestone | null;
  onRecordingChange: (recording: boolean) => void;
}

interface CameraState {
  x: number;
  y: number;
  zoom: number;
}

interface StarDot {
  x: number;
  y: number;
  r: number;
  alpha: number;
}

function generateStarfield(count: number): StarDot[] {
  const stars: StarDot[] = [];
  let seed = 1337901;
  const next = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 0x100000000;
  };
  for (let i = 0; i < count; i += 1) {
    stars.push({
      x: next(),
      y: next(),
      r: 0.6 + next() * 1.4,
      alpha: 0.14 + next() * 0.35,
    });
  }
  return stars;
}

const STARS = generateStarfield(110);

export const CinemaCanvas = React.forwardRef<CinemaCanvasHandle, CinemaCanvasProps>(
  function CinemaCanvas(
    {
      reel,
      analytics,
      commitIndex,
      isPlaying,
      viewMode,
      showLabels,
      autoFit,
      activeMilestone,
      onRecordingChange,
    },
    ref
  ) {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const worldRef = useRef<CinemaPhysicsWorld>(new CinemaPhysicsWorld(reel.repoName));
    const cameraRef = useRef<CameraState>({ x: 0, y: 0, zoom: 1 });
    const dragRef = useRef<{ active: boolean; lastX: number; lastY: number }>({
      active: false,
      lastX: 0,
      lastY: 0,
    });
    const recorderRef = useRef<MediaRecorder | null>(null);
    const chunksRef = useRef<Blob[]>([]);

    const [hoveredNode, setHoveredNode] = useState<{
      node: CinemaNode;
      screenX: number;
      screenY: number;
    } | null>(null);

    // Keep latest props available inside requestAnimationFrame without restarting the loop
    const stateRef = useRef({
      reel,
      analytics,
      commitIndex,
      isPlaying,
      viewMode,
      showLabels,
      autoFit,
      activeMilestone,
    });
    stateRef.current = {
      reel,
      analytics,
      commitIndex,
      isPlaying,
      viewMode,
      showLabels,
      autoFit,
      activeMilestone,
    };

    // Reset physics world when repository reel changes
    useEffect(() => {
      worldRef.current.reset(reel.repoName);
      worldRef.current.seekToCommit(reel.commits, Math.min(commitIndex, reel.commits.length - 1));
      cameraRef.current = { x: 0, y: 0, zoom: 1 };
    }, [reel]);

    // Sync physics world when commitIndex advances or scrubs
    useEffect(() => {
      const world = worldRef.current;
      if (commitIndex === world.appliedCommitIndex + 1) {
        const commit = reel.commits[commitIndex];
        if (commit) {
          world.applyCommit(commit, commitIndex, true);
        }
      } else if (commitIndex !== world.appliedCommitIndex) {
        world.seekToCommit(reel.commits, commitIndex);
      }
    }, [commitIndex, reel.commits]);

    useImperativeHandle(ref, () => ({
      resetCamera() {
        cameraRef.current = { x: 0, y: 0, zoom: 1 };
      },
      capturePosterPng() {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const url = canvas.toDataURL('image/png');
        const link = document.createElement('a');
        link.href = url;
        link.download = `${reel.repoName}-cinema-frame-${commitIndex + 1}.png`;
        link.click();
      },
      toggleRecording() {
        const canvas = canvasRef.current;
        if (!canvas) return;
        if (recorderRef.current && recorderRef.current.state === 'recording') {
          recorderRef.current.stop();
          return;
        }
        if (typeof MediaRecorder === 'undefined' || !canvas.captureStream) {
          return;
        }
        const stream = canvas.captureStream(30);
        const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
          ? 'video/webm;codecs=vp9'
          : 'video/webm';
        const recorder = new MediaRecorder(stream, { mimeType });
        chunksRef.current = [];
        recorder.ondataavailable = (ev) => {
          if (ev.data.size > 0) chunksRef.current.push(ev.data);
        };
        recorder.onstop = () => {
          onRecordingChange(false);
          const blob = new Blob(chunksRef.current, { type: 'video/webm' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `${reel.repoName}-story-cinema.webm`;
          a.click();
          setTimeout(() => URL.revokeObjectURL(url), 1500);
        };
        recorderRef.current = recorder;
        recorder.start();
        onRecordingChange(true);
      },
    }));

    // Main 60 FPS Canvas Animation Loop
    useEffect(() => {
      let rafId = 0;
      let lastTime = performance.now();

      const drawGrowthCinema = (
        ctx: CanvasRenderingContext2D,
        width: number,
        height: number,
        dt: number
      ) => {
        const world = worldRef.current;
        world.step(dt);

        const cam = cameraRef.current;
        if (stateRef.current.autoFit && !dragRef.current.active) {
          const bounds = world.getBounds();
          const targetZoom = Math.max(
            0.35,
            Math.min(1.35, Math.min(width / bounds.spanX, height / bounds.spanY) * 0.88)
          );
          cam.x += (bounds.centerX - cam.x) * Math.min(1, dt * 3.5);
          cam.y += (bounds.centerY - cam.y) * Math.min(1, dt * 3.5);
          cam.zoom += (targetZoom - cam.zoom) * Math.min(1, dt * 2.8);
        }

        ctx.save();
        ctx.translate(width / 2, height / 2);
        ctx.scale(cam.zoom, cam.zoom);
        ctx.translate(-cam.x, -cam.y);

        // 1. Draw directory tree edges
        for (const node of world.nodes.values()) {
          if (!node.parentId || node.alpha <= 0.04) continue;
          const parent = world.nodes.get(node.parentId);
          if (!parent) continue;

          ctx.beginPath();
          ctx.moveTo(parent.x, parent.y);
          ctx.lineTo(node.x, node.y);
          ctx.lineWidth = node.kind === 'dir' ? 1.8 : 1;
          ctx.strokeStyle =
            node.pulse > 0.25
              ? `rgba(56, 189, 248, ${0.22 + node.pulse * 0.55})`
              : `rgba(100, 116, 139, ${0.24 * node.alpha})`;
          ctx.stroke();
        }

        // 2. Draw animated contributor laser beams
        for (const beam of world.beams) {
          const grad = ctx.createLinearGradient(beam.fromX, beam.fromY, beam.toX, beam.toY);
          grad.addColorStop(0, `${beam.color}22`);
          grad.addColorStop(1, beam.color);
          ctx.save();
          ctx.globalAlpha = Math.max(0, beam.life * 0.9);
          ctx.strokeStyle = grad;
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.moveTo(beam.fromX, beam.fromY);
          ctx.lineTo(beam.toX, beam.toY);
          ctx.stroke();

          // Glowing impact ring on target file
          ctx.beginPath();
          ctx.arc(beam.toX, beam.toY, 6 + (1 - beam.life) * 14, 0, Math.PI * 2);
          ctx.strokeStyle = beam.color;
          ctx.lineWidth = 1.4;
          ctx.stroke();
          ctx.restore();
        }

        // 3. Draw nodes (root, directories, files)
        for (const node of world.nodes.values()) {
          if (node.alpha <= 0.03) continue;
          ctx.save();
          ctx.globalAlpha = node.alpha;

          if (node.pulse > 0.08 || node.kind === 'root') {
            const glowR = node.radius * (2.2 + node.pulse * 1.8);
            const halo = ctx.createRadialGradient(node.x, node.y, 1, node.x, node.y, glowR);
            halo.addColorStop(0, `${node.color}88`);
            halo.addColorStop(1, `${node.color}00`);
            ctx.fillStyle = halo;
            ctx.beginPath();
            ctx.arc(node.x, node.y, glowR, 0, Math.PI * 2);
            ctx.fill();
          }

          ctx.beginPath();
          ctx.arc(node.x, node.y, node.radius + node.pulse * 2.2, 0, Math.PI * 2);
          ctx.fillStyle = node.kind === 'dir' ? '#1e293b' : node.color;
          ctx.fill();

          if (node.kind === 'dir' || node.kind === 'root') {
            ctx.lineWidth = node.kind === 'root' ? 2.4 : 1.6;
            ctx.strokeStyle = node.kind === 'root' ? '#38bdf8' : '#64748b';
            ctx.stroke();
          }

          // Labels for directories, root, and recently pulsed files
          if (
            stateRef.current.showLabels &&
            (node.kind === 'root' ||
              (node.kind === 'dir' && node.depth <= 2) ||
              (node.kind === 'file' && (node.pulse > 0.35 || cam.zoom > 1.1)))
          ) {
            ctx.font =
              node.kind === 'root'
                ? '700 12px ui-sans-serif, system-ui, sans-serif'
                : node.kind === 'dir'
                  ? '600 11px ui-sans-serif, system-ui, sans-serif'
                  : '500 10px ui-monospace, SFMono-Regular, monospace';
            ctx.textAlign = 'center';
            ctx.fillStyle =
              node.kind === 'file' ? 'rgba(226, 232, 240, 0.88)' : 'rgba(248, 250, 252, 0.94)';
            ctx.fillText(node.label, node.x, node.y + node.radius + 13);
          }

          ctx.restore();
        }

        // 4. Draw contributor orbit actors
        for (const actor of world.actors.values()) {
          ctx.save();
          ctx.globalAlpha = Math.max(0.32, actor.activity);

          const aura = ctx.createRadialGradient(actor.x, actor.y, 2, actor.x, actor.y, 26);
          aura.addColorStop(0, `${actor.color}77`);
          aura.addColorStop(1, `${actor.color}00`);
          ctx.fillStyle = aura;
          ctx.beginPath();
          ctx.arc(actor.x, actor.y, 26, 0, Math.PI * 2);
          ctx.fill();

          // Avatar badge
          ctx.beginPath();
          ctx.arc(actor.x, actor.y, 11, 0, Math.PI * 2);
          ctx.fillStyle = '#0f172a';
          ctx.fill();
          ctx.lineWidth = 2.2;
          ctx.strokeStyle = actor.color;
          ctx.stroke();

          const initials = actor.name
            .split(/\s+/)
            .map((w) => w[0] ?? '')
            .join('')
            .slice(0, 2)
            .toUpperCase();
          ctx.fillStyle = '#f8fafc';
          ctx.font = '700 9px ui-sans-serif, system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(initials, actor.x, actor.y + 0.5);

          if (stateRef.current.showLabels) {
            ctx.textBaseline = 'alphabetic';
            ctx.font = '600 10px ui-sans-serif, system-ui, sans-serif';
            ctx.fillStyle = actor.color;
            ctx.fillText(actor.name, actor.x, actor.y - 16);
          }
          ctx.restore();
        }

        // 5. Floating commit captions
        for (const cap of world.captions) {
          ctx.save();
          ctx.globalAlpha = Math.min(1, cap.life * 1.3);
          ctx.font = '600 11px ui-sans-serif, system-ui, sans-serif';
          const tw = Math.max(ctx.measureText(cap.text).width, 120) + 18;
          ctx.fillStyle = 'rgba(15, 23, 42, 0.86)';
          ctx.strokeStyle = `${cap.color}88`;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.roundRect(cap.x - tw / 2, cap.y - 24, tw, 30, 8);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = '#f8fafc';
          ctx.textAlign = 'center';
          ctx.fillText(cap.text, cap.x, cap.y - 10);
          ctx.fillStyle = '#94a3b8';
          ctx.font = '500 9px ui-monospace, monospace';
          ctx.fillText(cap.subtext, cap.x, cap.y + 1);
          ctx.restore();
        }

        ctx.restore();
      };

      const drawHeatmapMode = (ctx: CanvasRenderingContext2D, width: number, height: number) => {
        const hotspots = stateRef.current.analytics.hotspots.filter((h) => h.alive).slice(0, 36);
        const pad = 26;
        const topOffset = 58;
        const areaW = Math.max(100, width - pad * 2);
        const areaH = Math.max(100, height - topOffset - pad);

        ctx.fillStyle = '#e2e8f0';
        ctx.font = '700 14px ui-sans-serif, system-ui, sans-serif';
        ctx.fillText('Churn Hotspot & Bus-Factor Matrix (Size = Churn, Border = Risk)', pad, 36);

        if (hotspots.length === 0) return;

        const cols = Math.max(3, Math.ceil(Math.sqrt(hotspots.length * (areaW / areaH))));
        const rows = Math.ceil(hotspots.length / cols);
        const cellW = areaW / cols;
        const cellH = areaH / rows;
        const maxChurn = Math.max(1, hotspots[0]?.churn ?? 1);

        hotspots.forEach((h, i) => {
          const col = i % cols;
          const row = Math.floor(i / cols);
          const x = pad + col * cellW + 4;
          const y = topOffset + row * cellH + 4;
          const w = cellW - 8;
          const hBox = cellH - 8;
          const intensity = 0.22 + (h.churn / maxChurn) * 0.65;

          ctx.save();
          ctx.fillStyle =
            h.busFactorRisk === 'high'
              ? `rgba(244, 63, 94, ${intensity * 0.65})`
              : h.busFactorRisk === 'medium'
                ? `rgba(245, 158, 11, ${intensity * 0.55})`
                : `rgba(14, 165, 233, ${intensity * 0.55})`;
          ctx.strokeStyle =
            h.busFactorRisk === 'high'
              ? '#fb7185'
              : h.busFactorRisk === 'medium'
                ? '#fbbf24'
                : h.color;
          ctx.lineWidth = h.busFactorRisk === 'high' ? 2 : 1.2;
          ctx.beginPath();
          ctx.roundRect(x, y, w, hBox, 8);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = '#f8fafc';
          ctx.font = '600 11px ui-monospace, monospace';
          const shortName = h.path.split('/').pop() ?? h.path;
          ctx.fillText(shortName.slice(0, Math.max(8, Math.floor(w / 7.5))), x + 8, y + 20);

          if (hBox > 48) {
            ctx.fillStyle = '#cbd5e1';
            ctx.font = '500 10px ui-sans-serif, system-ui, sans-serif';
            ctx.fillText(`${h.churn} churn · ${h.touches} edits`, x + 8, y + 36);
          }
          if (hBox > 68) {
            ctx.fillStyle = '#94a3b8';
            ctx.font = '500 9px ui-sans-serif, system-ui, sans-serif';
            ctx.fillText(
              `${h.authors.length} author${h.authors.length === 1 ? '' : 's'} · ${h.language}`,
              x + 8,
              y + 52
            );
          }
          ctx.restore();
        });
      };

      const drawConstellationMode = (
        ctx: CanvasRenderingContext2D,
        width: number,
        height: number,
        nowSec: number
      ) => {
        const { authors, coAuthorLinks, directories } = stateRef.current.analytics;
        const cx = width / 2;
        const cy = height / 2;
        const radius = Math.min(width, height) * 0.3;

        ctx.fillStyle = '#e2e8f0';
        ctx.font = '700 14px ui-sans-serif, system-ui, sans-serif';
        ctx.fillText('Contributor Constellation & Shared Module Gravity', 26, 36);

        const posMap = new Map<string, { x: number; y: number; color: string; commits: number }>();
        authors.forEach((a, i) => {
          const ang = (i / Math.max(1, authors.length)) * Math.PI * 2 - Math.PI / 2 + nowSec * 0.04;
          posMap.set(a.name, {
            x: cx + Math.cos(ang) * radius,
            y: cy + Math.sin(ang) * radius,
            color: a.color,
            commits: a.commits,
          });
        });

        // Draw co-authorship edges
        for (const link of coAuthorLinks) {
          const s = posMap.get(link.source);
          const t = posMap.get(link.target);
          if (!s || !t) continue;
          ctx.save();
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
          ctx.lineWidth = Math.min(6, 1.2 + link.sharedFiles * 0.55);
          ctx.beginPath();
          ctx.moveTo(s.x, s.y);
          ctx.lineTo(t.x, t.y);
          ctx.stroke();

          const mx = (s.x + t.x) / 2;
          const my = (s.y + t.y) / 2;
          ctx.fillStyle = '#94a3b8';
          ctx.font = '600 10px ui-monospace, monospace';
          ctx.textAlign = 'center';
          ctx.fillText(`${link.sharedFiles} shared`, mx, my - 4);
          ctx.restore();
        }

        // Draw directory planets in inner ring
        const topDirs = directories.slice(0, 8);
        topDirs.forEach((d, i) => {
          const ang = (i / Math.max(1, topDirs.length)) * Math.PI * 2 + nowSec * 0.025;
          const dx = cx + Math.cos(ang) * (radius * 0.44);
          const dy = cy + Math.sin(ang) * (radius * 0.44);
          const ownerPos = posMap.get(d.topAuthor);

          if (ownerPos) {
            ctx.save();
            ctx.setLineDash([4, 4]);
            ctx.strokeStyle = `${d.topAuthorColor}55`;
            ctx.beginPath();
            ctx.moveTo(ownerPos.x, ownerPos.y);
            ctx.lineTo(dx, dy);
            ctx.stroke();
            ctx.restore();
          }

          ctx.save();
          ctx.beginPath();
          ctx.arc(dx, dy, 10 + Math.min(10, d.fileCount * 0.8), 0, Math.PI * 2);
          ctx.fillStyle = '#0f172a';
          ctx.fill();
          ctx.strokeStyle = d.topAuthorColor;
          ctx.lineWidth = 1.6;
          ctx.stroke();
          ctx.fillStyle = '#cbd5e1';
          ctx.font = '600 10px ui-monospace, monospace';
          ctx.textAlign = 'center';
          ctx.fillText(`${d.directory}/`, dx, dy + 24);
          ctx.restore();
        });

        // Draw contributor stars
        for (const [name, p] of posMap.entries()) {
          const r = 16 + Math.min(18, Math.sqrt(p.commits) * 3.2);
          const glow = ctx.createRadialGradient(p.x, p.y, 4, p.x, p.y, r * 2.4);
          glow.addColorStop(0, `${p.color}66`);
          glow.addColorStop(1, `${p.color}00`);
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(p.x, p.y, r * 2.4, 0, Math.PI * 2);
          ctx.fill();

          ctx.beginPath();
          ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
          ctx.fillStyle = '#020617';
          ctx.fill();
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 2.8;
          ctx.stroke();

          ctx.fillStyle = '#f8fafc';
          ctx.font = '700 12px ui-sans-serif, system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(name, p.x, p.y - r - 8);
          ctx.fillStyle = '#94a3b8';
          ctx.font = '600 10px ui-monospace, monospace';
          ctx.fillText(`${p.commits} commits`, p.x, p.y + 4);
        }
      };

      const render = (now: number) => {
        const dt = Math.min(0.05, Math.max(0.004, (now - lastTime) / 1000));
        lastTime = now;

        const canvas = canvasRef.current;
        if (canvas) {
          const dpr = window.devicePixelRatio || 1;
          const width = canvas.clientWidth;
          const height = canvas.clientHeight;
          if (width > 0 && height > 0) {
            if (canvas.width !== Math.floor(width * dpr) || canvas.height !== Math.floor(height * dpr)) {
              canvas.width = Math.floor(width * dpr);
              canvas.height = Math.floor(height * dpr);
            }
            const ctx = canvas.getContext('2d');
            if (ctx) {
              ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

              // Deep observatory background gradient
              const bg = ctx.createRadialGradient(
                width * 0.5,
                height * 0.45,
                20,
                width * 0.5,
                height * 0.5,
                Math.max(width, height) * 0.78
              );
              bg.addColorStop(0, '#0f172a');
              bg.addColorStop(1, '#020617');
              ctx.fillStyle = bg;
              ctx.fillRect(0, 0, width, height);

              // Subtle ambient starfield
              for (const star of STARS) {
                ctx.fillStyle = `rgba(148, 163, 184, ${star.alpha})`;
                ctx.beginPath();
                ctx.arc(star.x * width, star.y * height, star.r, 0, Math.PI * 2);
                ctx.fill();
              }

              if (stateRef.current.viewMode === 'cinema') {
                drawGrowthCinema(ctx, width, height, dt);
              } else if (stateRef.current.viewMode === 'heatmap') {
                drawHeatmapMode(ctx, width, height);
              } else {
                drawConstellationMode(ctx, width, height, now / 1000);
              }

              // Cinematic bottom-left date & commit watermark (also embedded in PNG/WebM captures!)
              const cur = stateRef.current.reel.commits[stateRef.current.commitIndex];
              if (cur) {
                ctx.save();
                ctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
                ctx.strokeStyle = 'rgba(51, 65, 85, 0.8)';
                ctx.lineWidth = 1;
                ctx.beginPath();
                ctx.roundRect(16, height - 74, Math.min(460, width - 32), 58, 12);
                ctx.fill();
                ctx.stroke();

                ctx.fillStyle = '#38bdf8';
                ctx.font = '700 12px ui-monospace, monospace';
                ctx.textAlign = 'left';
                ctx.fillText(
                  `${cur.isoDate.slice(0, 10)}  ·  ${cur.shortHash}  ·  ${cur.author}`,
                  28,
                  height - 50
                );

                ctx.fillStyle = '#f1f5f9';
                ctx.font = '600 13px ui-sans-serif, system-ui, sans-serif';
                ctx.fillText(cur.subject.slice(0, 58), 28, height - 28);
                ctx.restore();
              }
            }
          }
        }

        rafId = requestAnimationFrame(render);
      };

      rafId = requestAnimationFrame(render);
      return () => cancelAnimationFrame(rafId);
    }, []);

    const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
      if (viewMode !== 'cinema') return;
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.12 : 0.89;
      cameraRef.current.zoom = Math.max(0.25, Math.min(3.5, cameraRef.current.zoom * factor));
    };

    const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
      if (viewMode !== 'cinema') return;
      dragRef.current = { active: true, lastX: e.clientX, lastY: e.clientY };
    };

    const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
      const canvas = canvasRef.current;
      if (!canvas || viewMode !== 'cinema') {
        if (hoveredNode) setHoveredNode(null);
        return;
      }

      if (dragRef.current.active) {
        const dx = e.clientX - dragRef.current.lastX;
        const dy = e.clientY - dragRef.current.lastY;
        dragRef.current.lastX = e.clientX;
        dragRef.current.lastY = e.clientY;
        cameraRef.current.x -= dx / cameraRef.current.zoom;
        cameraRef.current.y -= dy / cameraRef.current.zoom;
        return;
      }

      const rect = canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const cam = cameraRef.current;
      const worldX = (sx - rect.width / 2) / cam.zoom + cam.x;
      const worldY = (sy - rect.height / 2) / cam.zoom + cam.y;
      const picked = worldRef.current.pickNodeAt(worldX, worldY, 8);

      if (picked) {
        setHoveredNode({ node: picked, screenX: sx, screenY: sy });
      } else if (hoveredNode) {
        setHoveredNode(null);
      }
    };

    const handleMouseUp = () => {
      dragRef.current.active = false;
    };

    return (
      <div className="relative h-full w-full overflow-hidden rounded-xl border border-slate-800/90 bg-slate-950">
        <canvas
          ref={canvasRef}
          onWheel={handleWheel}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={() => {
            dragRef.current.active = false;
            setHoveredNode(null);
          }}
          className="h-full w-full cursor-grab active:cursor-grabbing"
        />

        {/* Story Milestone Banner Overlay */}
        {activeMilestone && viewMode === 'cinema' && (
          <div className="pointer-events-none absolute right-4 top-4 max-w-xs rounded-xl border border-cyan-500/40 bg-slate-900/90 px-4 py-3 shadow-xl shadow-cyan-950/50 backdrop-blur-md">
            <div className="flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-wider text-cyan-400">
              <span>Chapter · {activeMilestone.kind}</span>
              <span className="rounded bg-cyan-500/15 px-1.5 py-0.5 text-cyan-200">
                {activeMilestone.metricBadge}
              </span>
            </div>
            <div className="mt-1 text-sm font-bold text-white">{activeMilestone.title}</div>
            <div className="mt-0.5 line-clamp-2 text-xs text-slate-300">{activeMilestone.subtitle}</div>
          </div>
        )}

        {/* Interactive Node Hover Inspector */}
        {hoveredNode && viewMode === 'cinema' && (
          <div
            className="pointer-events-none absolute z-20 min-w-48 rounded-lg border border-slate-700 bg-slate-900/95 px-3 py-2 text-xs shadow-lg backdrop-blur-md"
            style={{
              left: Math.min(hoveredNode.screenX + 14, (canvasRef.current?.clientWidth ?? 600) - 210),
              top: Math.max(12, hoveredNode.screenY - 64),
            }}
          >
            <div className="flex items-center gap-2 font-mono font-semibold text-white">
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: hoveredNode.node.color }}
              />
              <span className="truncate">{hoveredNode.node.id.replace(/^(file:|dir:)/, '')}</span>
            </div>
            <div className="mt-1 flex flex-wrap gap-2 text-[11px] text-slate-300">
              <span>{hoveredNode.node.language}</span>
              {hoveredNode.node.kind === 'file' && (
                <>
                  <span>·</span>
                  <span>{hoveredNode.node.touches} edits</span>
                  <span>·</span>
                  <span>{hoveredNode.node.churn} churn</span>
                </>
              )}
            </div>
            {hoveredNode.node.lastAuthor && (
              <div className="mt-0.5 text-[11px] text-slate-400">
                Last touched by {hoveredNode.node.lastAuthor}
              </div>
            )}
          </div>
        )}
      </div>
    );
  }
);
