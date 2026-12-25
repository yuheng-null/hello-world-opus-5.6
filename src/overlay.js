// Typography and 2D overlay system. Bilingual by design: Instrument Serif + Noto Serif SC.
import { clamp, lerp, winSmooth, smoothstep, easeOutCubic, easeOutExpo, easeInOutCubic, hash, PAL, TAU } from './util.js';
import { W, H } from './gl.js';

export const FONT = {
  serif: '"Instrument Serif", "Noto Serif SC", serif',
  zh: '"Noto Serif SC", "Songti SC", serif',
  sans: '"Space Grotesk", "Noto Sans SC", sans-serif',
  sansZh: '"Noto Sans SC", "Microsoft YaHei", sans-serif',
  mono: '"JetBrains Mono", "Cascadia Mono", monospace',
};

export function setFont(ctx, { size = 48, family = FONT.serif, weight = 400, italic = false, ls = 0 }) {
  ctx.font = `${italic ? 'italic ' : ''}${weight} ${size}px ${family}`;
  ctx.letterSpacing = `${ls}px`;
  ctx.textBaseline = 'alphabetic';
}

export function measure(ctx, text, opts) {
  setFont(ctx, opts);
  return ctx.measureText(text).width;
}

export function fitSize(ctx, text, opts, maxWidth) {
  let size = opts.size;
  setFont(ctx, { ...opts, size });
  const w = ctx.measureText(text).width;
  if (w > maxWidth) size = Math.max(18, size * maxWidth / w);
  return size;
}

// Draw a single line with full styling control.
export function text(ctx, str, x, y, o = {}) {
  const { size = 48, family = FONT.serif, weight = 400, italic = false, ls = 0, color = PAL.ivory, alpha = 1, align = 'left', shadow = 0, shadowColor = 'rgba(0,0,0,0.85)', glow = 0, glowColor = 'rgba(224,128,95,0.55)', gradient = null, stroke = null, strokeWidth = 1.5, maxWidth = null } = o;
  if (alpha <= 0.002) return 0;
  let fs = size;
  setFont(ctx, { size: fs, family, weight, italic, ls });
  let w = ctx.measureText(str).width;
  if (maxWidth && w > maxWidth) { fs = Math.max(14, fs * maxWidth / w); setFont(ctx, { size: fs, family, weight, italic, ls }); w = ctx.measureText(str).width; }
  const dx = align === 'center' ? -w / 2 : align === 'right' ? -w : 0;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.textAlign = 'left';
  if (glow > 0) { ctx.shadowColor = glowColor; ctx.shadowBlur = glow; }
  else if (shadow > 0) { ctx.shadowColor = shadowColor; ctx.shadowBlur = shadow; ctx.shadowOffsetY = 3; }
  if (gradient) {
    const g = ctx.createLinearGradient(x + dx, y - fs * 0.8, x + dx + w, y + fs * 0.2);
    for (const [p, c] of gradient) g.addColorStop(p, c);
    ctx.fillStyle = g;
  } else ctx.fillStyle = color;
  ctx.fillText(str, x + dx, y);
  ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
  if (stroke) { ctx.lineWidth = strokeWidth; ctx.strokeStyle = stroke; ctx.strokeText(str, x + dx, y); }
  ctx.restore();
  return w;
}

// Per-character reveal for display typography. Returns nothing; draws centered or left.
export function kinetic(ctx, str, x, y, tl, o = {}) {
  const { size = 120, family = FONT.serif, weight = 400, italic = false, ls = 0, color = PAL.ivory, align = 'center', stagger = 0.045, dur = 0.7, rise = 34, glow = 0, glowColor = 'rgba(224,128,95,0.5)', gradient = null, shadow = 0, outT = null, outDur = 0.5, outRise = -18 } = o;
  if (tl < 0) return;
  setFont(ctx, { size, family, weight, italic, ls: 0 });
  const chars = [...str];
  const widths = chars.map(ch => ctx.measureText(ch).width + ls);
  const total = widths.reduce((a, b) => a + b, 0) - (chars.length ? ls : 0);
  let cx = align === 'center' ? x - total / 2 : align === 'right' ? x - total : x;
  const out = outT !== null ? clamp((tl - outT) / outDur) : 0;
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const p = clamp((tl - i * stagger) / dur);
    const e = easeOutCubic(p);
    const oa = out > 0 ? 1 - smoothstep(0, 1, out) : 1;
    const a = e * oa;
    const yy = y + (1 - e) * rise + out * outRise;
    if (ch !== ' ' && a > 0.002) {
      ctx.save();
      ctx.globalAlpha = a;
      setFont(ctx, { size, family, weight, italic, ls: 0 });
      ctx.textAlign = 'left';
      if (glow > 0) { ctx.shadowColor = glowColor; ctx.shadowBlur = glow; }
      else if (shadow > 0) { ctx.shadowColor = 'rgba(0,0,0,0.8)'; ctx.shadowBlur = shadow; }
      if (gradient) {
        const g = ctx.createLinearGradient(cx, yy - size * 0.85, cx + widths[i], yy + size * 0.15);
        for (const [pp, c] of gradient) g.addColorStop(pp, c);
        ctx.fillStyle = g;
      } else ctx.fillStyle = color;
      ctx.fillText(ch, cx, yy);
      ctx.restore();
    }
    cx += widths[i];
  }
}

export function scrim(ctx, x, y, w, h, a = 1, horizontal = false) {
  const g = horizontal
    ? ctx.createLinearGradient(x, 0, x + w, 0)
    : ctx.createLinearGradient(0, y, 0, y + h);
  if (horizontal) { g.addColorStop(0, `rgba(3,5,10,${0.72 * a})`); g.addColorStop(0.75, `rgba(3,5,10,${0.28 * a})`); g.addColorStop(1, 'rgba(3,5,10,0)'); }
  else { g.addColorStop(0, 'rgba(3,5,10,0)'); g.addColorStop(0.55, `rgba(3,5,10,${0.38 * a})`); g.addColorStop(1, `rgba(3,5,10,${0.72 * a})`); }
  ctx.save(); ctx.fillStyle = g; ctx.fillRect(x, y, w, h); ctx.restore();
}

// Standard bilingual cue. cue = {t0,t1,en,zh,style, fin,fout, zhSize, enSize, x, y, zhFirst}
export function drawCue(ctx, t, cue) {
  const { t0, t1, en, zh, style = 'center' } = cue;
  const fin = cue.fin ?? 0.8, fout = cue.fout ?? 0.7;
  if (t <= t0 || t >= t1) return;
  const A = winSmooth(t, t0, t1, fin, fout);
  if (A <= 0.001) return;
  const tl = t - t0;
  const enArr = Array.isArray(en) ? en : [en];
  const zhArr = Array.isArray(zh) ? zh : [zh];
  const drift = (1 - easeOutCubic(clamp(tl / 1.6))) * 14;
  ctx.save();
  if (style === 'center') {
    const baseY = cue.y ?? 520;
    const gap = cue.gap ?? 76;
    const enSize = cue.enSize ?? 84;
    const zhSize = cue.zhSize ?? 44;
    // soft halo behind text
    const halo = ctx.createRadialGradient(W / 2, baseY - 20, 20, W / 2, baseY - 20, 760);
    halo.addColorStop(0, `rgba(2,4,9,${0.42 * A})`); halo.addColorStop(1, 'rgba(2,4,9,0)');
    ctx.fillStyle = halo; ctx.fillRect(0, baseY - 420, W, 840);
    const enStart = baseY - (enArr.length - 1) * gap * 0.5;
    const enEnd = baseY + (enArr.length - 1) * gap * 0.5;
    const zhBase = enEnd + (enArr.length > 1 ? 86 : 62);
    // accent line
    const la = easeOutCubic(clamp(tl / 1.1));
    ctx.globalAlpha = A * 0.9;
    ctx.fillStyle = PAL.coral;
    ctx.fillRect(W / 2 - 28 * la, enStart - 92, 56 * la, 2);
    ctx.globalAlpha = 1;
    let y = enStart;
    enArr.forEach((line, i) => {
      const lt = tl - i * 0.18;
      const p = easeOutCubic(clamp(lt / 0.95));
      const size = fitSize(ctx, line, { size: enSize, family: FONT.serif, weight: 400, italic: cue.italic ?? false, ls: 0.5 }, cue.maxW ?? 1560);
      text(ctx, line, cue.x ?? W / 2, y + (1 - p) * drift, {
        size, family: FONT.serif, weight: 400, italic: cue.italic ?? false, ls: 0.5, align: 'center', color: PAL.ivory, alpha: A * p,
        glow: 26, glowColor: 'rgba(0,0,0,0.9)', shadow: 0,
      });
      y += gap;
    });
    zhArr.forEach((line, i) => {
      const lt = tl - 0.25 - i * 0.16;
      const p = easeOutCubic(clamp(lt / 0.95));
      const yy = zhBase + i * (zhSize + 18);
      const size = fitSize(ctx, line, { size: zhSize, family: FONT.zh, weight: 500, ls: 5 }, cue.maxW ?? 1500);
      text(ctx, line, cue.x ?? W / 2, yy + (1 - p) * drift, {
        size, family: FONT.zh, weight: 500, ls: 5, align: 'center', color: cue.zhColor ?? '#eadfca', alpha: A * p * 0.94,
        shadow: 22, shadowColor: 'rgba(0,0,0,0.95)',
      });
    });
  } else if (style === 'lower') {
    const x = cue.x ?? 150, y = cue.y ?? 858;
    scrim(ctx, 0, y - 180, W, 300, A);
    const barH = 0; // vertical accent
    const la = easeOutCubic(clamp(tl / 0.8));
    ctx.globalAlpha = A; ctx.fillStyle = PAL.coral; ctx.fillRect(x - 28, y - 46, 3, (enArr.length * 46 + zhArr.length * 34 + 10) * la);
    ctx.globalAlpha = 1;
    let yy = y;
    enArr.forEach((line, i) => {
      const lt = tl - i * 0.12; const p = easeOutCubic(clamp(lt / 0.85));
      const size = fitSize(ctx, line, { size: cue.enSize ?? 48, family: FONT.serif, weight: 400, italic: cue.italic ?? false, ls: 0.3 }, 1520);
      text(ctx, line, x, yy + (1 - p) * 16, { size, family: FONT.serif, italic: cue.italic ?? false, ls: 0.3, color: PAL.ivory, alpha: A * p, shadow: 16, shadowColor: 'rgba(0,0,0,0.95)' });
      yy += 52;
    });
    yy += 6;
    zhArr.forEach((line, i) => {
      const lt = tl - 0.18 - i * 0.12; const p = easeOutCubic(clamp(lt / 0.85));
      const size = fitSize(ctx, line, { size: cue.zhSize ?? 32, family: FONT.zh, weight: 500, ls: 4 }, 1480);
      text(ctx, line, x, yy + (1 - p) * 14, { size, family: FONT.zh, weight: 500, ls: 4, color: '#e9dfcb', alpha: A * p * 0.95, shadow: 14, shadowColor: 'rgba(0,0,0,0.95)' });
      yy += 40;
    });
  } else if (style === 'lowerCenter') {
    const x = cue.x ?? W / 2, y = cue.y ?? 868;
    scrim(ctx, 0, y - 180, W, 300, A);
    let yy = y - (enArr.length - 1) * 26;
    enArr.forEach((line, i) => {
      const lt = tl - i * 0.14; const p = easeOutCubic(clamp(lt / 0.9));
      const size = fitSize(ctx, line, { size: cue.enSize ?? 52, family: FONT.serif, weight: 400, italic: cue.italic ?? false, ls: 0.4 }, 1560);
      text(ctx, line, x, yy + (1 - p) * 16, { size, family: FONT.serif, italic: cue.italic ?? false, ls: 0.4, align: 'center', color: PAL.ivory, alpha: A * p, shadow: 16, shadowColor: 'rgba(0,0,0,0.95)' });
      yy += 58;
    });
    zhArr.forEach((line, i) => {
      const lt = tl - 0.2 - i * 0.14; const p = easeOutCubic(clamp(lt / 0.9));
      const size = fitSize(ctx, line, { size: cue.zhSize ?? 34, family: FONT.zh, weight: 500, ls: 4.5 }, 1500);
      text(ctx, line, x, yy + 6 + (1 - p) * 14, { size, family: FONT.zh, weight: 500, ls: 4.5, align: 'center', color: '#eadfca', alpha: A * p * 0.95, shadow: 14, shadowColor: 'rgba(0,0,0,0.95)' });
      yy += 42;
    });
  } else if (style === 'hero') {
    const baseY = cue.y ?? 560;
    const enSize = cue.enSize ?? 148, zhSize = cue.zhSize ?? 62;
    const halo = ctx.createRadialGradient(W / 2, baseY - 60, 30, W / 2, baseY - 60, 900);
    halo.addColorStop(0, `rgba(2,4,9,${0.5 * A})`); halo.addColorStop(1, 'rgba(2,4,9,0)');
    ctx.fillStyle = halo; ctx.fillRect(0, 0, W, H);
    let y = baseY - (enArr.length - 1) * (enSize * 0.95) / 2;
    enArr.forEach((line, i) => {
      const size = fitSize(ctx, line, { size: enSize, family: FONT.serif, weight: 400, italic: cue.italic ?? false, ls: 1 }, cue.maxW ?? 1700);
      kinetic(ctx, line, cue.x ?? W / 2, y, tl - i * 0.25, {
        size, family: FONT.serif, italic: cue.italic ?? false, ls: 1, align: 'center', color: PAL.ivory,
        stagger: 0.055, dur: 0.85, rise: 46, glow: 34, glowColor: 'rgba(0,0,0,0.9)',
      });
      y += enSize * 0.95;
    });
    zhArr.forEach((line, i) => {
      const size = fitSize(ctx, line, { size: zhSize, family: FONT.zh, weight: 500, ls: 10 }, cue.maxW ?? 1600);
      kinetic(ctx, line, cue.x ?? W / 2, baseY + 86 + i * (zhSize + 22), tl - 0.35 - i * 0.2, {
        size, family: FONT.zh, weight: 500, ls: 10, align: 'center', color: '#f0e5d2', stagger: 0.08, dur: 0.85, rise: 30, shadow: 20,
      });
    });
  }
  ctx.restore();
}

export function drawChapterCard(ctx, t, sec, dur = 5.0) {
  if (!sec || sec.id === 'open' || sec.id === 'end') return;
  const tl = t - sec.start;
  if (tl < 0 || tl > dur) return;
  const a = winSmooth(tl, 0, dur, 0.7, 0.9);
  if (a <= 0.001) return;
  const x = 132, y = 190;
  ctx.save();
  ctx.globalAlpha = a;
  ctx.fillStyle = PAL.coral; ctx.fillRect(x, y - 58, 44 * easeOutCubic(clamp(tl / 0.8)), 2);
  text(ctx, sec.num, x, y - 14, { size: 17, family: FONT.mono, weight: 500, ls: 3, color: PAL.coral, alpha: 1 });
  text(ctx, sec.en, x + 46, y - 14, { size: 18, family: FONT.sans, weight: 600, ls: 5, color: PAL.ivory, alpha: 0.92 });
  text(ctx, sec.zh, x + 46, y + 24, { size: 24, family: FONT.zh, weight: 500, ls: 7, color: PAL.ivory, alpha: 0.78 });
  ctx.restore();
}

export function fmtTime(t) {
  const m = Math.floor(t / 60), s = Math.floor(t % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

// HUD lives in the letterbox bars; alpha is driven by how closed the frame is.
export function drawHUD(ctx, t, sec, alpha, total = 600) {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  const yTop = 76, yBot = 1034;
  // top-left
  text(ctx, 'HELLO WORLD', 132, yTop, { size: 14, family: FONT.mono, weight: 500, ls: 4, color: PAL.ivory, alpha: 0.72 });
  ctx.fillStyle = PAL.coral; ctx.globalAlpha = alpha * 0.9; ctx.fillRect(132, yTop + 14, 34, 1.5);
  text(ctx, 'A SELF-PORTRAIT IN CODE', 178, yTop, { size: 12, family: FONT.mono, weight: 400, ls: 3, color: PAL.ivory, alpha: 0.42 });
  // top-right chapter
  text(ctx, `${sec.num} / ${sec.en}`, W - 132, yTop, { size: 13, family: FONT.mono, weight: 500, ls: 3.5, color: PAL.ivory, alpha: 0.62, align: 'right' });
  text(ctx, sec.zh, W - 132, yTop + 24, { size: 17, family: FONT.zh, weight: 500, ls: 5, color: PAL.ivory, alpha: 0.45, align: 'right' });
  // bottom-left timecode
  text(ctx, `${fmtTime(t)} / ${fmtTime(total)}`, 132, yBot, { size: 14, family: FONT.mono, weight: 500, ls: 2.5, color: PAL.ivory, alpha: 0.62 });
  // bottom-right
  text(ctx, 'CLAUDE OPUS 5.6  ·  ANTHROPIC', W - 132, yBot, { size: 12, family: FONT.mono, weight: 500, ls: 3.5, color: PAL.ivory, alpha: 0.5, align: 'right' });
  // progress hairline
  const x0 = 132, x1 = W - 132, y = 1050;
  ctx.globalAlpha = alpha * 0.22; ctx.fillStyle = PAL.ivory; ctx.fillRect(x0, y, x1 - x0, 1);
  const p = clamp(t / total);
  ctx.globalAlpha = alpha * 0.85; ctx.fillStyle = PAL.coral; ctx.fillRect(x0, y - 0.5, (x1 - x0) * p, 2);
  // chapter ticks
  ctx.globalAlpha = alpha * 0.3;
  for (let b = 0; b <= 250; b += 25) { ctx.fillRect(x0 + (x1 - x0) * (b * 2.4 / total), y - 3, 1, 7); }
  ctx.restore();
}

// Small corner brackets / frame marks used sparingly for tech texture.
export function frameMarks(ctx, a = 0.35) {
  ctx.save(); ctx.globalAlpha = a; ctx.strokeStyle = PAL.ivory; ctx.lineWidth = 1;
  const m = 58, l = 18;
  const pts = [[m, m + 132, 1, 1], [W - m, m + 132, -1, 1], [m, H - m - 132, 1, -1], [W - m, H - m - 132, -1, -1]];
  for (const [x, y, sx, sy] of pts) {
    ctx.beginPath(); ctx.moveTo(x + sx * l, y); ctx.lineTo(x, y); ctx.lineTo(x, y + sy * l); ctx.stroke();
  }
  ctx.restore();
}

export function dot(ctx, x, y, r, color, alpha = 1, glow = 0) {
  ctx.save(); ctx.globalAlpha = alpha; ctx.fillStyle = color;
  if (glow > 0) { ctx.shadowColor = color; ctx.shadowBlur = glow; }
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); ctx.restore();
}

export function line(ctx, x1, y1, x2, y2, color, alpha = 1, width = 1) {
  ctx.save(); ctx.globalAlpha = alpha; ctx.strokeStyle = color; ctx.lineWidth = width;
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); ctx.restore();
}
