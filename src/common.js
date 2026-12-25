// Shared scene infrastructure: clouds, camera, background helpers, palettes.
import { W, H } from './gl.js';
import { m4, clamp, smoothstep, win, winSmooth, easeOutCubic, easeInOutCubic, PAL, TAU } from './util.js';
import * as PT from './particles.js';

export const clouds = {};
export const B = bar => bar * 2.4;

export function initClouds(R) {
  const t0 = performance.now();
  clouds.galaxy = R.makeCloud([PT.single(PT.galaxy(26000, 60, 101))]);
  clouds.galaxyBig = R.makeCloud([PT.single(PT.galaxy(42000, 70, 102))]);
  clouds.stars = R.makeCloud([PT.single(PT.starfield(9000, 220, 103))]);
  clouds.lattice = R.makeCloud([PT.single(PT.lattice(30000, 104))]);
  clouds.scale = R.makeCloud([PT.single(PT.scaleCloud(105))]);
  clouds.globe = R.makeCloud([PT.single(PT.sphere(15000, 10, 106, 'earth'))]);
  clouds.arcs = R.makeCloud([PT.single(PT.globeArcs(95, 10, 107))]);
  const stream = PT.doubleStream(26000, 108), helix = PT.helix(26000, 4, 4.4, 15, 109), city = PT.city(26000, 110), ring = PT.ring(26000, 9.5, 1.0, 111);
  clouds.streamHelix = R.makeCloud([PT.morph(stream, helix)]);
  clouds.helixCity = R.makeCloud([PT.morph(helix, city)]);
  clouds.cityRing = R.makeCloud([PT.morph(city, ring)]);
  clouds.opusRing = R.makeCloud([PT.single(PT.ring(18000, 10.5, 0.7, 112))]);
  clouds.core = R.makeCloud([PT.single(PT.cluster(7000, 1.0, 113))]);
  clouds.finaleRing = R.makeCloud([PT.single(PT.ring(22000, 12, 0.6, 114))]);
  console.log(`[clouds] built in ${(performance.now() - t0).toFixed(0)} ms`);
}

export function drawCloud(R, cloud, eye, target, t, o = {}) {
  const fov = o.fov ?? 0.9;
  const proj = m4.perspective(fov, W / H, o.near ?? 0.05, o.far ?? 8000);
  const view = m4.lookAt(eye, target, o.up ?? [0, 1, 0]);
  R.drawCloud(cloud, {
    uView: view, uProj: proj, uTime: t,
    uMorph: o.morph ?? 0, uSize: o.size ?? 1, uAlpha: o.alpha ?? 1, uDrift: o.drift ?? 1, uTwinkle: o.twinkle ?? 0.5,
    uPixelScale: H / (2 * Math.tan(fov / 2)), uFocus: 1,
  });
}

// Space background with convenient palette presets.
export const SPACE_PRESETS = {
  deep:    { tintA: [0.10, 0.22, 0.42], tintB: [0.34, 0.16, 0.46], tintC: [0.45, 0.80, 1.0] },
  ocean:   { tintA: [0.05, 0.28, 0.46], tintB: [0.12, 0.34, 0.62], tintC: [0.55, 0.90, 1.0] },
  warm:    { tintA: [0.46, 0.20, 0.12], tintB: [0.40, 0.20, 0.38], tintC: [1.0, 0.72, 0.42] },
  ember:   { tintA: [0.55, 0.18, 0.08], tintB: [0.35, 0.12, 0.22], tintC: [1.0, 0.55, 0.25] },
  violet:  { tintA: [0.20, 0.12, 0.46], tintB: [0.12, 0.26, 0.50], tintC: [0.72, 0.62, 1.0] },
  dark:    { tintA: [0.05, 0.08, 0.16], tintB: [0.12, 0.08, 0.16], tintC: [0.55, 0.70, 0.95] },
  dawn:    { tintA: [0.50, 0.24, 0.16], tintB: [0.20, 0.26, 0.52], tintC: [1.0, 0.80, 0.55] },
};

export function spaceBg(R, t, o = {}) {
  const p = SPACE_PRESETS[o.preset ?? 'deep'];
  R.fullscreen('space', {
    uTime: t, uZoom: o.zoom ?? 1.3, uIntensity: o.intensity ?? 1, uWarp: o.warp ?? 1.2, uSeed: o.seed ?? 0.4,
    uStars: o.stars ?? 1, uNebula: o.nebula ?? 1, uGlow: o.glow ?? 1,
    uCenter: o.center ?? [0, 0], uTintA: p.tintA, uTintB: p.tintB, uTintC: p.tintC,
  });
}

export function drawGlyph(R, t, o = {}) {
  const pr = R.progs.glyph;
  R.gl.useProgram(pr.p);
  R.bindAtlas(pr);
  R.fullscreen('glyph', {
    uTime: t, uMode: o.mode ?? 0, uOpacity: o.opacity ?? 1, uHue: o.hue ?? 0, uFlow: o.flow ?? 1, uWarpAmt: o.warp ?? 1,
    uScale: o.scale ?? 1, uReveal: o.reveal ?? 1,
    uColA: o.colA ?? [0.30, 0.72, 1.0], uColB: o.colB ?? [1.0, 0.82, 0.55], uColC: o.colC ?? [1.0, 0.48, 0.30],
  }, 'add');
}

export function drawRays(R, t, o = {}) {
  R.fullscreen('rays', {
    uTime: t, uCenter: o.center ?? [0, 0], uIntensity: o.intensity ?? 1, uRays: o.rays ?? 1, uRingR: o.ringR ?? 0.14,
    uShock: o.shock ?? 2, uFlash: o.flash ?? 0, uHue: o.hue ?? 0.1, uCore: o.core ?? 1,
  });
}
export function drawStar(R, t, o = {}) {
  R.fullscreen('starmark', {
    uTime: t, uCenter: o.center ?? [0, 0], uIntensity: o.intensity ?? 1, uReveal: o.reveal ?? 1, uBurst: o.burst ?? 0,
    uSpin: o.spin ?? 0, uHue: o.hue ?? 0.1, uFlash: o.flash ?? 0,
  });
}
export function drawFilament(R, t, o = {}) {
  R.fullscreen('filament', {
    uTime: t, uCenter: o.center ?? [0, 0], uIntensity: o.intensity ?? 1, uReveal: o.reveal ?? 1, uZoom: o.zoom ?? 1.4,
    uSeed: o.seed ?? 1.3, uHue: o.hue ?? 0.1, uMode: o.mode ?? 0, uFocus: o.focus ?? 1,
  }, 'add');
}
export function drawRings(R, t, o = {}) {
  R.fullscreen('rings', {
    uTime: t, uCenter: o.center ?? [0, 0], uIntensity: o.intensity ?? 1, uReveal: o.reveal ?? 1, uSpeed: o.speed ?? 1,
    uHue: o.hue ?? 0.1, uZoom: o.zoom ?? 1, uMode: o.mode ?? 0,
  }, 'add');
}
export function drawHorizon(R, t, o = {}) {
  R.fullscreen('horizon', {
    uTime: t, uCenter: o.center ?? [0, 0.12], uIntensity: o.intensity ?? 1, uReveal: o.reveal ?? 1, uSeed: o.seed ?? 0.7,
    uHue: o.hue ?? 0.1, uRise: o.rise ?? 0, uSun: o.sun ?? 1,
  }, 'add');
}

// helpers for drawing a 2D point with glow
export function glowDot(ctx, x, y, r, color, a = 1, blur = 18) {
  ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = color; ctx.shadowColor = color; ctx.shadowBlur = blur;
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); ctx.restore();
}
export function polyline(ctx, pts, color, alpha = 1, width = 1, blur = 0) {
  if (pts.length < 2) return;
  ctx.save(); ctx.globalAlpha = alpha; ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  if (blur > 0) { ctx.shadowColor = color; ctx.shadowBlur = blur; }
  ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.stroke(); ctx.restore();
}
export function quadratic(ctx, p0, p1, p2, color, alpha = 1, width = 1, blur = 0) {
  ctx.save(); ctx.globalAlpha = alpha; ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round';
  if (blur > 0) { ctx.shadowColor = color; ctx.shadowBlur = blur; }
  ctx.beginPath(); ctx.moveTo(p0[0], p0[1]); ctx.quadraticCurveTo(p1[0], p1[1], p2[0], p2[1]); ctx.stroke(); ctx.restore();
}
export function qPoint(p0, p1, p2, t) {
  const u = 1 - t;
  return [u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0], u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1]];
}
