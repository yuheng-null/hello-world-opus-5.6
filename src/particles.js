// Procedural 3D point-cloud generators. Every "world" in the film is built from math.
import { rng, gauss, TAU, clamp } from './util.js';

const C = {
  coral: [1.0, 0.42, 0.26], gold: [1.0, 0.78, 0.46], ivory: [1.0, 0.94, 0.84],
  cyan: [0.42, 0.90, 1.0], blue: [0.25, 0.50, 1.0], violet: [0.66, 0.52, 1.0],
  white: [1.0, 1.0, 1.0], ember: [1.0, 0.35, 0.15], teal: [0.2, 0.85, 0.8],
};
export const COL = C;

function blank(n) {
  return { n, pos: new Float32Array(n * 3), col: new Float32Array(n * 3), meta: new Float32Array(n * 2) };
}
function set(P, i, x, y, z, c, size, seed) {
  P.pos[i * 3] = x; P.pos[i * 3 + 1] = y; P.pos[i * 3 + 2] = z;
  P.col[i * 3] = c[0]; P.col[i * 3 + 1] = c[1]; P.col[i * 3 + 2] = c[2];
  P.meta[i * 2] = size; P.meta[i * 2 + 1] = seed;
}
function mixc(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }

// Align two clouds (same n) into a morphable part.
export function morph(a, b) {
  return { n: a.n, pos: a.pos, pos2: b.pos, col: a.col, col2: b.col, meta: a.meta, meta2: b.meta };
}

export function single(a) {
  return { n: a.n, pos: a.pos, pos2: a.pos, col: a.col, col2: a.col, meta: a.meta, meta2: a.meta };
}

export function concatParts(parts) {
  const n = parts.reduce((s, p) => s + p.n, 0);
  const pos = new Float32Array(n * 3), pos2 = new Float32Array(n * 3), col = new Float32Array(n * 3), col2 = new Float32Array(n * 3), meta = new Float32Array(n * 2);
  let o = 0;
  for (const p of parts) {
    pos.set(p.pos, o * 3); pos2.set(p.pos2, o * 3); col.set(p.col, o * 3); col2.set(p.col2, o * 3); meta.set(p.meta, o * 2);
    o += p.n;
  }
  return { n, pos, pos2, col, col2, meta };
}

/* ------------------------------------------------------------------ GALAXY */
export function galaxy(n, R = 60, seed = 1) {
  const r = rng(seed); const P = blank(n);
  for (let i = 0; i < n; i++) {
    const u = r();
    const rr = Math.pow(u, 0.62) * R;
    const arm = Math.floor(r() * 3) * TAU / 3;
    const spread = 0.22 + 0.5 * (rr / R);
    const th = arm + 2.35 * Math.log(1 + rr / R * 3.2) + gauss(r) * spread;
    const x = Math.cos(th) * rr + gauss(r) * R * 0.015;
    const z = Math.sin(th) * rr + gauss(r) * R * 0.015;
    const thick = (0.035 + 0.09 * Math.exp(-rr / (R * 0.25))) * R;
    const y = gauss(r) * thick;
    const t = clamp(rr / R);
    let c = rr < R * 0.28 ? mixc(C.ivory, C.gold, rr / (R * 0.28)) : mixc(C.gold, mixc(C.cyan, C.violet, r() * 0.5), clamp((t - 0.28) / 0.5));
    if (r() < 0.05) c = C.coral;
    const size = (0.15 + Math.pow(r(), 6) * 1.35) * (R / 60);
    set(P, i, x, y, z, c, size, r());
  }
  return P;
}

/* ------------------------------------------------------------------ SPHERE / GLOBE */
export function sphere(n, R = 10, seed = 2, palette = 'earth') {
  const r = rng(seed); const P = blank(n);
  const GA = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) {
    const yy = 1 - (i + 0.5) / n * 2;
    const rad = Math.sqrt(Math.max(0, 1 - yy * yy));
    const th = GA * i + r() * 0.2;
    let x = Math.cos(th) * rad, y = yy, z = Math.sin(th) * rad;
    // land-like clumps using deterministic trig noise
    const clump = Math.sin(x * 5.1 + seed) * Math.cos(z * 4.3 + seed * 2) + Math.sin(y * 6.2 + x * 2.1) * 0.6;
    const land = clump > 0.05;
    const rr = R * (1 + gauss(r) * 0.006);
    const t = clamp(y * 0.5 + 0.5);
    let c = palette === 'earth'
      ? (land ? mixc(C.coral, C.gold, r() * 0.7) : mixc(C.blue, C.cyan, r() * 0.8))
      : mixc(C.coral, C.cyan, t);
    if (r() < 0.03) c = C.ivory;
    set(P, i, x * rr, y * rr, z * rr, c, (land ? 0.16 : 0.10) * (0.6 + r() * 1.8) * (R / 10), r());
  }
  return P;
}

export function greatArc(a, b, steps, R, lift = 0.18) {
  const out = [];
  for (let s = 0; s <= steps; s++) {
    const t = s / steps;
    const ang = Math.acos(clamp(a[0] * b[0] + a[1] * b[1] + a[2] * b[2], -1, 1));
    let p;
    if (ang < 1e-4) p = a.slice();
    else {
      const s1 = Math.sin((1 - t) * ang) / Math.sin(ang), s2 = Math.sin(t * ang) / Math.sin(ang);
      p = [a[0] * s1 + b[0] * s2, a[1] * s1 + b[1] * s2, a[2] * s1 + b[2] * s2];
      const l = Math.hypot(...p) || 1; p = p.map(v => v / l);
    }
    const rr = R * (1 + lift * Math.sin(Math.PI * t));
    out.push([p[0] * rr, p[1] * rr, p[2] * rr]);
  }
  return out;
}

export function globeArcs(nArcs, R, seed = 3) {
  const r = rng(seed); const pts = [];
  for (let k = 0; k < nArcs; k++) {
    const a = randDir(r), b = randDir(r);
    const steps = 26;
    const arc = greatArc(a, b, steps, R, 0.10 + r() * 0.16);
    const warm = r() < 0.55;
    for (let s = 0; s <= steps; s++) pts.push({ p: arc[s], c: warm ? mixc(C.coral, C.gold, r() * 0.6) : mixc(C.cyan, C.ivory, r() * 0.4), size: 0.10 + 0.08 * Math.sin(Math.PI * s / steps), seed: r() });
  }
  const P = blank(pts.length);
  pts.forEach((q, i) => set(P, i, q.p[0], q.p[1], q.p[2], q.c, q.size * (R / 10), q.seed));
  return P;
}
function randDir(r) {
  const z = r() * 2 - 1, a = r() * TAU, s = Math.sqrt(1 - z * z);
  return [Math.cos(a) * s, z, Math.sin(a) * s];
}

/* ------------------------------------------------------------------ HELIX (human + AI strands) */
export function helix(n, turns = 4, R = 4.2, height = 14, seed = 5) {
  const r = rng(seed); const P = blank(n);
  const strands = [C.coral, C.cyan];
  for (let i = 0; i < n; i++) {
    const mode = r();
    const t = r();
    const y = (t - 0.5) * height;
    if (mode < 0.44) {
      const s = 0, th = t * turns * TAU + s * Math.PI;
      set(P, i, Math.cos(th) * R + gauss(r) * 0.06, y, Math.sin(th) * R + gauss(r) * 0.06, mixc(strands[s], C.gold, r() * 0.35), 0.09 + r() * 0.11, r());
    } else if (mode < 0.88) {
      const s = 1, th = t * turns * TAU + s * Math.PI;
      set(P, i, Math.cos(th) * R + gauss(r) * 0.06, y, Math.sin(th) * R + gauss(r) * 0.06, mixc(strands[s], C.ivory, r() * 0.25), 0.09 + r() * 0.11, r());
    } else {
      // rung between strands
      const th = t * turns * TAU;
      const k = r();
      const x = Math.cos(th) * R * (1 - 2 * k), z = Math.sin(th) * R * (1 - 2 * k);
      set(P, i, x, y + gauss(r) * 0.02, z, mixc(C.ivory, k < 0.5 ? C.coral : C.cyan, 0.4), 0.05 + r() * 0.06, r());
    }
  }
  return P;
}

/* ------------------------------------------------------------------ CITY OF LIGHT */
export function city(n, seed = 7) {
  const r = rng(seed); const P = blank(n);
  const grid = 20, span = 0.62;
  for (let i = 0; i < n; i++) {
    const ix = Math.floor(r() * grid), iz = Math.floor(r() * grid);
    const cx = (ix - grid / 2) * span + span * 0.5, cz = (iz - grid / 2) * span + span * 0.5;
    const dc = Math.hypot(ix - grid / 2, iz - grid / 2) / (grid / 2);
    const hBase = Math.pow(r(), 2.2) * 9.0 * (0.35 + Math.exp(-dc * dc * 2.2));
    const edge = r();
    let x = cx + (r() - 0.5) * span * 0.55, z = cz + (r() - 0.5) * span * 0.55;
    if (edge < 0.5) { x = cx + (r() < 0.5 ? -1 : 1) * span * 0.3; z = cz + (r() - 0.5) * span * 0.55; }
    else { z = cz + (r() < 0.5 ? -1 : 1) * span * 0.3; x = cx + (r() - 0.5) * span * 0.55; }
    const y = Math.pow(r(), 0.8) * hBase;
    const warm = r() < 0.6;
    let c = warm ? mixc(C.gold, C.coral, r() * 0.6) : mixc(C.cyan, C.blue, r() * 0.6);
    if (r() < 0.05) c = C.ivory;
    set(P, i, x, y - 0.5, z, c, 0.045 + r() * 0.07, r());
  }
  return P;
}

/* ------------------------------------------------------------------ TORUS / PORTAL */
export function ring(n, R = 10, tube = 0.7, seed = 9) {
  const r = rng(seed); const P = blank(n);
  for (let i = 0; i < n; i++) {
    const a = r() * TAU, b = r() * TAU;
    const rr = R + Math.cos(b) * tube * (0.5 + r());
    const c = mixc(mixc(C.gold, C.coral, r()), C.cyan, Math.pow(r(), 2));
    set(P, i, Math.cos(a) * rr, Math.sin(b) * tube * (0.5 + r()), Math.sin(a) * rr, c, 0.07 + Math.pow(r(), 3) * 0.3, r());
  }
  return P;
}

/* ------------------------------------------------------------------ INNER CLUSTER (neural core) */
export function cluster(n, R = 1, seed = 11) {
  const r = rng(seed); const P = blank(n);
  for (let i = 0; i < n; i++) {
    // filamentary web: pick 14 hubs and connect random points to them
    const u = r();
    let x, y, z;
    if (u < 0.45) {
      const a = r() * TAU, b = Math.acos(r() * 2 - 1), rr = Math.pow(r(), 0.5) * R * 0.38;
      x = Math.sin(b) * Math.cos(a) * rr; y = Math.cos(b) * rr; z = Math.sin(b) * Math.sin(a) * rr;
    } else {
      const hub = Math.floor(r() * 16);
      const ha = hub * 2.399, hb = Math.acos(1 - 2 * ((hub + 0.5) / 16)), hr = R * 0.75;
      const hx = Math.sin(hb) * Math.cos(ha) * hr, hy = Math.cos(hb) * hr, hz = Math.sin(hb) * Math.sin(ha) * hr;
      const k = r() * 0.95;
      const a2 = r() * TAU, b2 = Math.acos(r() * 2 - 1), rr2 = R * 0.3;
      x = hx * (1 - k) + Math.sin(b2) * Math.cos(a2) * rr2 * k + gauss(r) * R * 0.025;
      y = hy * (1 - k) + Math.cos(b2) * rr2 * k + gauss(r) * R * 0.025;
      z = hz * (1 - k) + Math.sin(b2) * Math.sin(a2) * rr2 * k + gauss(r) * R * 0.025;
    }
    const c = r() < 0.5 ? mixc(C.coral, C.gold, r()) : mixc(C.cyan, C.ivory, r() * 0.7);
    set(P, i, x, y, z, c, (0.004 + Math.pow(r(), 4) * 0.02) * R, r());
  }
  return P;
}

/* ------------------------------------------------------------------ LATTICE (transformer layers) */
export function lattice(n, seed = 13) {
  const r = rng(seed); const P = blank(n);
  const layers = 9, per = 14, spanX = 18, spanY = 11;
  for (let i = 0; i < n; i++) {
    const li = Math.floor(r() * layers);
    const x = (li / (layers - 1) - 0.5) * spanX * 1.5;
    const yi = Math.floor(r() * per), xi = Math.floor(r() * per);
    const y = (xi / (per - 1) - 0.5) * spanY + gauss(r) * 0.05;
    const z = (yi / (per - 1) - 0.5) * spanY + gauss(r) * 0.05;
    const t = li / (layers - 1);
    const c = mixc(mixc(C.cyan, C.blue, r() * 0.5), C.coral, t * (0.3 + 0.7 * r()));
    set(P, i, x, y, z, c, 0.03 + r() * 0.07, r());
  }
  return P;
}

/* ------------------------------------------------------------------ NESTED SCALE LAYERS */
export function scaleCloud(seed = 17) {
  const parts = [];
  // 0: neural core (radius ~1)
  parts.push(single(cluster(9000, 1.0, seed + 1)));
  // 1: local lattice (radius 4..9)
  {
    const n = 9000, r = rng(seed + 2), P = blank(n);
    for (let i = 0; i < n; i++) {
      const g = 9, ix = Math.floor(r() * g), iy = Math.floor(r() * g), iz = Math.floor(r() * g);
      const x = (ix / (g - 1) - 0.5) * 16 + gauss(r) * 0.08, y = (iy / (g - 1) - 0.5) * 16 + gauss(r) * 0.08, z = (iz / (g - 1) - 0.5) * 16 + gauss(r) * 0.08;
      set(P, i, x, y, z, mixc(C.cyan, C.violet, r() * 0.5), 0.035 + r() * 0.05, r());
    }
    parts.push(single(P));
  }
  // 2: globe (radius 30)
  {
    const g = sphere(9000, 30, seed + 3, 'earth');
    for (let i = 0; i < g.n; i++) { g.meta[i * 2] *= 1.4; }
    parts.push(single(g));
  }
  // 3: orbits (radius 55..120)
  {
    const n = 9000, r = rng(seed + 4), P = blank(n);
    const radii = [52, 68, 86, 108];
    for (let i = 0; i < n; i++) {
      const k = Math.floor(r() * radii.length), R = radii[k];
      const a = r() * TAU, rr = R + gauss(r) * (0.6 + k * 0.25);
      const tilt = (k - 1.5) * 0.12;
      const x = Math.cos(a) * rr, z = Math.sin(a) * rr, y = Math.sin(a) * rr * tilt + gauss(r) * 0.5;
      const c = k % 2 ? mixc(C.gold, C.coral, r()) : mixc(C.cyan, C.blue, r());
      set(P, i, x, y, z, c, 0.28 + Math.pow(r(), 4) * 0.9, r());
    }
    parts.push(single(P));
  }
  // 4: galaxy (radius 260)
  {
    const g = galaxy(11000, 260, seed + 5);
    for (let i = 0; i < g.n; i++) { g.meta[i * 2] *= 1.15; }
    parts.push(single(g));
  }
  // 5: cosmic web (radius 600..1500)
  {
    const n = 9000, r = rng(seed + 6), P = blank(n);
    const hubs = [];
    for (let h = 0; h < 26; h++) { const d = randDir(r); const R = 600 + r() * 900; hubs.push([d[0] * R, d[1] * R * 0.55, d[2] * R]); }
    for (let i = 0; i < n; i++) {
      if (r() < 0.35) {
        const d = randDir(r); const R = 650 + r() * 950;
        set(P, i, d[0] * R, d[1] * R * 0.55, d[2] * R, mixc(C.violet, C.blue, r()), 4.0 + r() * 8, r());
      } else {
        const a = hubs[Math.floor(r() * hubs.length)], b = hubs[Math.floor(r() * hubs.length)];
        const k = r(); const j = 40;
        set(P, i, a[0] + (b[0] - a[0]) * k + gauss(r) * j, a[1] + (b[1] - a[1]) * k + gauss(r) * j, a[2] + (b[2] - a[2]) * k + gauss(r) * j, mixc(mixc(C.cyan, C.violet, r()), C.coral, r() * 0.3), 3.5 + r() * 7, r());
      }
    }
    parts.push(single(P));
  }
  return concatParts(parts);
}

/* ------------------------------------------------------------------ DEEP STARFIELD (3D) */
export function starfield(n, R = 200, seed = 19) {
  const r = rng(seed); const P = blank(n);
  for (let i = 0; i < n; i++) {
    const d = randDir(r); const rr = R * (0.35 + r() * 0.65);
    const c = r() < 0.7 ? mixc(C.white, C.cyan, r() * 0.5) : mixc(C.gold, C.coral, r() * 0.6);
    set(P, i, d[0] * rr, d[1] * rr, d[2] * rr, c, 0.25 + Math.pow(r(), 5) * 2.6, r());
  }
  return P;
}

/* ------------------------------------------------------------------ DOUBLE STREAM (Together intro) */
export function doubleStream(n, seed = 23) {
  const r = rng(seed); const P = blank(n);
  for (let i = 0; i < n; i++) {
    const side = i % 2;
    const t = r();
    const y = (t - 0.5) * 26;
    const a = t * 5.5 * TAU + side * Math.PI;
    const R = 5.0 + Math.sin(t * 9.0 + side) * 0.8;
    const x = Math.cos(a) * R + gauss(r) * 0.5, z = Math.sin(a) * R + gauss(r) * 0.5;
    const c = side === 0 ? mixc(C.coral, C.gold, r() * 0.6) : mixc(C.cyan, C.blue, r() * 0.5);
    set(P, i, x, y, z, c, 0.07 + r() * 0.12, r());
  }
  return P;
}
