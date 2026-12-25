// Film runtime: deterministic frame renderer + in-browser H.264 segment encoder.
import { FPS, DURATION, TOTAL_FRAMES, SECTIONS, IMPACTS, sectionAt } from './timeline.mjs';
import { W, H, GLRenderer } from './gl.js';
import { initClouds } from './common.js';
import { sceneOpen, sceneLanguage, sceneAttention, sceneScale } from './scenes1.js';
import { sceneTime, sceneMind, sceneCare, sceneOpus, sceneTogether, sceneFinale, sceneEnd } from './scenes2.js';
import { drawHUD, drawChapterCard } from './overlay.js';
import { clamp, smoothstep, win, hash, rng } from './util.js';
import { Muxer, ArrayBufferTarget } from '/node_modules/mp4-muxer/build/mp4-muxer.mjs';

const SCENES = {
  open: sceneOpen, language: sceneLanguage, attention: sceneAttention, scale: sceneScale,
  time: sceneTime, mind: sceneMind, care: sceneCare, opus: sceneOpus, together: sceneTogether, finale: sceneFinale, end: sceneEnd,
};

const glCanvas = document.getElementById('gl');
const uiCanvas = document.getElementById('ui');
const outCanvas = document.getElementById('out');
const uctx = uiCanvas.getContext('2d', { alpha: true });
const octx = outCanvas.getContext('2d', { alpha: false });
let R;

// ---------- pre-rendered finishing elements
let vignette, grainTiles = [];
function buildFinishing() {
  vignette = document.createElement('canvas'); vignette.width = W; vignette.height = H;
  const v = vignette.getContext('2d');
  const g = v.createRadialGradient(W / 2, H / 2, 260, W / 2, H / 2, 1180);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.55, 'rgba(0,0,0,0.16)'); g.addColorStop(0.82, 'rgba(0,0,0,0.48)'); g.addColorStop(1, 'rgba(0,0,0,0.78)');
  v.fillStyle = g; v.fillRect(0, 0, W, H);
  // soft top/bottom falloff
  const gv = v.createLinearGradient(0, 0, 0, H); gv.addColorStop(0, 'rgba(0,0,0,0.22)'); gv.addColorStop(0.18, 'rgba(0,0,0,0)'); gv.addColorStop(0.82, 'rgba(0,0,0,0)'); gv.addColorStop(1, 'rgba(0,0,0,0.3)');
  v.fillStyle = gv; v.fillRect(0, 0, W, H);

  for (let k = 0; k < 3; k++) {
    const c = document.createElement('canvas'); c.width = 960; c.height = 540;
    const x = c.getContext('2d'); const img = x.createImageData(960, 540); const d = img.data; const r = rng(900 + k * 77);
    for (let i = 0; i < d.length; i += 4) {
      const vv = 128 + (r() - 0.5) * 150 + (r() < 0.015 ? (r() - 0.5) * 150 : 0);
      d[i] = d[i + 1] = d[i + 2] = vv; d[i + 3] = 255;
    }
    x.putImageData(img, 0, 0);
    grainTiles.push(c);
  }
}

// ---------- letterbox: 1 = closed, 0 = open (frame breaks at Scale / Opus / Finale)
function openAmount(t) {
  let o = 0;
  o = Math.max(o, smoothstep(179.0, 182.4, t) * (1 - smoothstep(215.0, 219.0, t)));
  o = Math.max(o, smoothstep(403.2, 407.4, t) * (1 - smoothstep(446.4, 450.2, t)));
  o = Math.max(o, smoothstep(536.6, 541.9, t) * (1 - smoothstep(559.2, 565.0, t)));
  return o;
}
function impactPulse(t) {
  let p = 0;
  for (const imp of IMPACTS) { const dt = t - imp; if (dt >= 0 && dt < 2.2) p += Math.exp(-dt * 5.6) * (dt < 0.05 ? 1 : 0.95); }
  return Math.min(1.5, p);
}

function renderFrame(t) {
  t = clamp(t, 0, DURATION - 1e-4);
  const sec = sectionAt(t);
  // 1) scene → WebGL + UI overlay
  R.clear(0, 0, 0);
  uctx.setTransform(1, 0, 0, 1, 0, 0);
  uctx.globalAlpha = 1; uctx.globalCompositeOperation = 'source-over'; uctx.shadowBlur = 0; uctx.letterSpacing = '0px';
  uctx.clearRect(0, 0, W, H);
  SCENES[sec.id](uctx, R, t, sec);
  // 2) HUD + chapter card live in the letterbox bars
  const bars = 1 - openAmount(t);
  const hudA = bars * 0.82 * (1 - win(t, 4.6, 19.0, 0.9, 0.9)) * (1 - smoothstep(596.8, 598.6, t));
  uctx.save();
  drawChapterCard(uctx, t, sec, 4.8);
  drawHUD(uctx, t, sec, hudA, DURATION);
  uctx.restore();

  // 3) final composite
  const frame = Math.round(t * FPS);
  const pulse = impactPulse(t);
  const shakeAmp = Math.min(1.1, pulse) * 9.0;
  const dx = Math.sin(t * 91.7 + 1.3) * shakeAmp, dy = Math.cos(t * 77.3 + 0.4) * shakeAmp;
  octx.setTransform(1, 0, 0, 1, 0, 0);
  octx.globalAlpha = 1; octx.globalCompositeOperation = 'source-over';
  octx.fillStyle = '#000'; octx.fillRect(0, 0, W, H);
  const zoom = 1.014 + Math.min(0.6, pulse) * 0.006;
  const dw = W * zoom, dh = H * zoom;
  octx.imageSmoothingEnabled = true; octx.imageSmoothingQuality = 'high';
  octx.drawImage(glCanvas, (W - dw) / 2 + dx, (H - dh) / 2 + dy, dw, dh);
  octx.drawImage(uiCanvas, dx, dy);
  // impact flash
  if (pulse > 0.02) {
    octx.save(); octx.globalCompositeOperation = 'screen'; octx.fillStyle = `rgba(255,232,205,${Math.min(0.26, pulse * 0.16)})`; octx.fillRect(0, 0, W, H); octx.restore();
  }
  // vignette
  octx.drawImage(vignette, 0, 0);
  // film grain
  octx.save();
  octx.globalCompositeOperation = 'overlay';
  octx.globalAlpha = 0.085;
  octx.imageSmoothingEnabled = true;
  octx.drawImage(grainTiles[frame % grainTiles.length], 0, 0, W, H);
  octx.restore();
  // letterbox bars
  const barH = Math.round(132 * bars);
  if (barH > 0) {
    octx.fillStyle = '#000'; octx.fillRect(0, 0, W, barH); octx.fillRect(0, H - barH, W, barH);
    octx.save(); octx.globalAlpha = 0.22; octx.fillStyle = '#f4ecdc';
    octx.fillRect(0, barH, W, 1); octx.fillRect(0, H - barH - 1, W, 1); octx.restore();
  }
  // global fades
  let fade = 0;
  if (t < 1.2) fade = Math.max(fade, 1 - smoothstep(0, 1.2, t));
  if (t > 597.4) fade = Math.max(fade, smoothstep(597.4, 599.7, t));
  if (fade > 0.001) { octx.save(); octx.globalAlpha = fade; octx.fillStyle = '#000'; octx.fillRect(0, 0, W, H); octx.restore(); }
}

// ---------- encoder
async function runSegment(startFrame, endFrame, name, bitrate = 13_000_000) {
  const total = endFrame - startFrame;
  const muxer = new Muxer({ target: new ArrayBufferTarget(), video: { codec: 'avc', width: W, height: H, frameRate: FPS }, fastStart: 'in-memory' });
  let encErr = null;
  const enc = new VideoEncoder({
    output: (chunk, meta) => { try { if (!runSegment._logged) { runSegment._logged = true; console.log('[meta]', JSON.stringify({ type: chunk.type, has: !!meta, dc: !!(meta && meta.decoderConfig), cs: !!(meta && meta.decoderConfig && meta.decoderConfig.colorSpace) })); } muxer.addVideoChunk(chunk, meta || undefined); } catch (e) { encErr = e; console.error('[mux err]', e); } },
    error: e => { encErr = e; console.error('encoder error', e); },
  });
  let cfg = { codec: 'avc1.640028', width: W, height: H, bitrate, framerate: FPS, latencyMode: 'quality', avc: { format: 'avc' }, hardwareAcceleration: 'prefer-hardware' };
  try { enc.configure(cfg); } catch (e) { cfg.hardwareAcceleration = 'prefer-software'; enc.configure(cfg); }
  const t0 = performance.now();
  const chunk = 30;
  for (let i = 0; i < total; i++) {
    const f = startFrame + i;
    renderFrame(f / FPS);
    const vf = new VideoFrame(outCanvas, { timestamp: Math.round(i * 1_000_000 / FPS), duration: Math.round(1_000_000 / FPS) });
    enc.encode(vf, { keyFrame: i % chunk === 0 });
    vf.close();
    if (i % chunk === chunk - 1 || i === total - 1) {
      await enc.flush();
      if (encErr) throw encErr;
      // yield to keep the page responsive
      await new Promise(r => setTimeout(r, 0));
    }
    if (i % 150 === 0) console.log(`[${name}] ${i}/${total} frames, ${(performance.now() - t0).toFixed(0)}ms`);
  }
  await enc.flush();
  enc.close();
  muxer.finalize();
  const buf = muxer.target.buffer;
  const ms = performance.now() - t0;
  // upload in 4 MB parts (a single 100 MB+ POST body makes the automation transport choke on postData)
  const PART = 4 * 1024 * 1024;
  const nparts = Math.max(1, Math.ceil(buf.byteLength / PART));
  for (let p = 0; p < nparts; p++) {
    const body = buf.slice(p * PART, Math.min(buf.byteLength, (p + 1) * PART));
    const res = await fetch(`/upload?name=${encodeURIComponent(name)}.mp4&part=${p}`, { method: 'POST', body });
    if (!res.ok) throw new Error('upload failed ' + res.status + ' at part ' + p);
  }
  console.log(`[${name}] done ${total} frames in ${(ms / 1000).toFixed(1)}s (${(total / (ms / 1000)).toFixed(1)} fps), ${(buf.byteLength / 1048576).toFixed(1)} MB`);
  return { frames: total, ms: Math.round(ms), bytes: buf.byteLength, fps: Math.round(total / (ms / 1000) * 10) / 10 };
}

async function snap(times, quality = 0.9) {
  const out = [];
  for (const t of times) {
    const t0 = performance.now();
    renderFrame(t);
    const ms = performance.now() - t0;
    out.push({ t, ms, url: outCanvas.toDataURL('image/jpeg', quality) });
  }
  return out;
}

async function boot() {
  const fontSpecs = [
    '400 48px "Instrument Serif"', 'italic 400 48px "Instrument Serif"', '500 40px "Noto Serif SC"', '700 40px "Noto Serif SC"', '800 40px "Noto Serif SC"',
    '500 30px "Noto Sans SC"', '600 30px "Space Grotesk"', '700 30px "Space Grotesk"', '400 24px "JetBrains Mono"', '500 24px "JetBrains Mono"',
  ];
  await Promise.all(fontSpecs.map(s => document.fonts.load(s, '你好，世界 Hello World 0123')));
  await document.fonts.ready;
  R = new GLRenderer(glCanvas);
  initClouds(R);
  buildFinishing();
  renderFrame(0);
  window.__film = { renderFrame, runSegment, snap, ready: true, SECTIONS, FPS, TOTAL_FRAMES };
  console.log('[film] ready');
}
boot().catch(e => { console.error('[boot failed]', e); window.__film = { error: String(e && e.stack || e) }; });
