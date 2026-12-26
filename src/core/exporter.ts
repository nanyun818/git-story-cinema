import { analyzeStoryReel } from './analytics.js';
import { GIT_LOG_FORMAT_PORTABLE } from './parser.js';
import { GitStoryReel } from './schema.js';

export function buildPosixGitLogCommand(maxCommits = 400): string {
  return `git log --reverse --numstat --summary -n ${maxCommits} --pretty=format:"${GIT_LOG_FORMAT_PORTABLE}"`;
}

export function buildPowerShellGitLogCommand(maxCommits = 400): string {
  return `git log --reverse --numstat --summary -n ${maxCommits} --pretty=format:"${GIT_LOG_FORMAT_PORTABLE}" | Set-Clipboard`;
}

export function serializeStoryReel(reel: GitStoryReel): string {
  return JSON.stringify(reel, null, 2);
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Generate a self-contained single-file offline HTML Cinema Player report
 * that embeds the GitStoryReel data, milestone cards, and an interactive Canvas player.
 */
export function buildStandaloneHtmlCinema(reel: GitStoryReel): string {
  const analytics = analyzeStoryReel(reel);
  const safeJson = JSON.stringify(reel).replace(/</g, '\\u003c');
  const title = `${reel.repoName} — Git Story Cinema`;

  const milestoneItems = analytics.milestones
    .slice(0, 8)
    .map(
      (m) =>
        `<div class="card"><div class="badge">${escapeHtml(m.kind.toUpperCase())} · ${escapeHtml(
          m.metricBadge
        )}</div><div class="m-title">${escapeHtml(m.title)}</div><div class="m-sub">${escapeHtml(
          m.subtitle
        )}</div><div class="m-meta">${escapeHtml(m.author)} · ${escapeHtml(
          m.isoDate.slice(0, 10)
        )}</div></div>`
    )
    .join('');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(title)}</title>
<style>
  :root { color-scheme: dark; }
  body { margin: 0; font-family: ui-sans-serif, system-ui, -apple-system, sans-serif; background: #020617; color: #e2e8f0; }
  header { display: flex; justify-content: space-between; align-items: center; padding: 14px 20px; border-bottom: 1px solid #1e293b; background: #0f172a; }
  h1 { margin: 0; font-size: 18px; color: #38bdf8; }
  .stats { font-size: 13px; color: #94a3b8; display: flex; gap: 16px; }
  .stage { position: relative; height: 62vh; min-height: 380px; background: radial-gradient(circle at 50% 45%, #0f172a, #020617 75%); }
  canvas { width: 100%; height: 100%; display: block; }
  .hud { position: absolute; left: 16px; bottom: 16px; background: rgba(15, 23, 42, 0.85); border: 1px solid #334155; border-radius: 10px; padding: 10px 14px; font-size: 13px; backdrop-filter: blur(8px); }
  .controls { display: flex; align-items: center; gap: 12px; padding: 12px 20px; border-top: 1px solid #1e293b; border-bottom: 1px solid #1e293b; background: #0f172a; }
  button { background: #0284c7; color: #fff; border: 0; border-radius: 8px; padding: 7px 14px; cursor: pointer; font-weight: 600; }
  input[type=range] { flex: 1; accent-color: #38bdf8; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 12px; padding: 18px 20px; }
  .card { background: #0f172a; border: 1px solid #1e293b; border-radius: 10px; padding: 12px; }
  .badge { font-size: 11px; color: #38bdf8; font-weight: 700; letter-spacing: 0.04em; }
  .m-title { font-size: 14px; font-weight: 700; margin-top: 4px; color: #f8fafc; }
  .m-sub { font-size: 12px; color: #94a3b8; margin-top: 4px; }
  .m-meta { font-size: 11px; color: #64748b; margin-top: 6px; }
</style>
</head>
<body>
<header>
  <h1>${escapeHtml(title)}</h1>
  <div class="stats">
    <span>${analytics.totalCommits} commits</span>
    <span>${analytics.totalAuthors} contributors</span>
    <span>${analytics.currentActiveFiles} files</span>
    <span>+${analytics.totalAdditions} / -${analytics.totalDeletions}</span>
  </div>
</header>
<div class="stage">
  <canvas id="cinema"></canvas>
  <div class="hud" id="hud">Ready</div>
</div>
<div class="controls">
  <button id="toggle">Pause</button>
  <input id="scrubber" type="range" min="0" max="${Math.max(0, reel.commits.length - 1)}" value="0" />
  <span id="counter">1 / ${reel.commits.length}</span>
</div>
<section class="grid">${milestoneItems}</section>
<script>
const REEL = ${safeJson};
const canvas = document.getElementById('cinema');
const ctx = canvas.getContext('2d');
const hud = document.getElementById('hud');
const scrubber = document.getElementById('scrubber');
const counter = document.getElementById('counter');
const toggleBtn = document.getElementById('toggle');
let playing = true, idx = 0, timer = 0;
const files = new Map();
function hashAngle(s){ let h=2166136261; for(let i=0;i<s.length;i++){ h^=s.charCodeAt(i); h=Math.imul(h,16777619); } return ((Math.abs(h)%3600)/3600)*Math.PI*2; }
function colorFor(p){ if(p.endsWith('.ts')||p.endsWith('.tsx')) return '#38bdf8'; if(p.endsWith('.py')) return '#4ade80'; if(p.endsWith('.rs')) return '#fb923c'; if(p.endsWith('.css')) return '#c084fc'; if(p.endsWith('.md')) return '#94a3b8'; return '#facc15'; }
function rebuild(target){
  files.clear();
  for(let i=0;i<=target && i<REEL.commits.length;i++){
    const c=REEL.commits[i];
    for(const f of c.files){
      if(f.action==='D'){ files.delete(f.path); continue; }
      const ang=hashAngle(f.path), depth=f.path.split('/').length;
      const r=55 + depth*42 + (hashAngle(f.path+':r')/(Math.PI*2))*55;
      files.set(f.path,{x:Math.cos(ang)*r,y:Math.sin(ang)*r,c:colorFor(f.path),pulse:i===target?1:0.25});
    }
  }
  const cur=REEL.commits[target];
  if(cur){
    hud.textContent = cur.isoDate.slice(0,10) + ' · ' + cur.author + ' · ' + cur.subject;
    counter.textContent = (target+1) + ' / ' + REEL.commits.length;
    scrubber.value = String(target);
  }
}
toggleBtn.onclick = ()=>{ playing=!playing; toggleBtn.textContent=playing?'Pause':'Play'; };
scrubber.oninput = (e)=>{ idx=Number(e.target.value); rebuild(idx); };
rebuild(0);
function frame(){
  const dpr=window.devicePixelRatio||1;
  const w=canvas.clientWidth, h=canvas.clientHeight;
  if(canvas.width!==Math.floor(w*dpr)||canvas.height!==Math.floor(h*dpr)){ canvas.width=Math.floor(w*dpr); canvas.height=Math.floor(h*dpr); }
  ctx.setTransform(dpr,0,0,dpr,0,0);
  ctx.clearRect(0,0,w,h);
  ctx.save(); ctx.translate(w/2,h/2);
  ctx.beginPath(); ctx.arc(0,0,10,0,Math.PI*2); ctx.fillStyle='#38bdf8'; ctx.fill();
  for(const n of files.values()){
    n.pulse=Math.max(0.2, n.pulse*0.95);
    ctx.strokeStyle='rgba(100,116,139,0.22)'; ctx.beginPath(); ctx.moveTo(0,0); ctx.lineTo(n.x,n.y); ctx.stroke();
    ctx.beginPath(); ctx.arc(n.x,n.y,4+n.pulse*4,0,Math.PI*2); ctx.fillStyle=n.c; ctx.fill();
  }
  ctx.restore();
  if(playing && REEL.commits.length>1){ timer++; if(timer>=24){ timer=0; idx=(idx+1)%REEL.commits.length; rebuild(idx); } }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
</script>
</body>
</html>`;
}
