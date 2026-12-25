// Math, easing, deterministic randomness, and tiny mat4 helpers.
export const TAU = Math.PI * 2;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const invLerp = (a, b, x) => clamp((x - a) / (b - a));
export const remap = (x, a, b, c, d) => lerp(c, d, invLerp(a, b, x));
export const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const smootherstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * t * (t * (t * 6 - 15) + 10); };
export const easeInQuad = t => t * t;
export const easeOutQuad = t => 1 - (1 - t) * (1 - t);
export const easeInOutQuad = t => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
export const easeInCubic = t => t * t * t;
export const easeOutCubic = t => 1 - Math.pow(1 - t, 3);
export const easeInOutCubic = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
export const easeOutQuart = t => 1 - Math.pow(1 - t, 4);
export const easeOutQuint = t => 1 - Math.pow(1 - t, 5);
export const easeInExpo = t => t === 0 ? 0 : Math.pow(2, 10 * t - 10);
export const easeOutExpo = t => t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
export const easeInOutExpo = t => t === 0 ? 0 : t === 1 ? 1 : t < .5 ? Math.pow(2, 20 * t - 10) / 2 : (2 - Math.pow(2, -20 * t + 10)) / 2;
export const easeOutBack = (t, s = 1.70158) => 1 + (s + 1) * Math.pow(t - 1, 3) + s * Math.pow(t - 1, 2);
export const easeOutElastic = t => t === 0 ? 0 : t === 1 ? 1 : Math.pow(2, -10 * t) * Math.sin((t * 10 - .75) * (TAU / 3)) + 1;

// window envelope: fade in at a, fade out at b, hold in between
export function win(t, a, b, fin = 0.6, fout = 0.6) {
  if (t <= a || t >= b) return 0;
  const i = fin > 0 ? clamp((t - a) / fin) : 1;
  const o = fout > 0 ? clamp((b - t) / fout) : 1;
  return Math.min(i, o);
}
export function winSmooth(t, a, b, fin = 0.6, fout = 0.6) {
  if (t <= a || t >= b) return 0;
  const i = fin > 0 ? smoothstep(0, 1, clamp((t - a) / fin)) : 1;
  const o = fout > 0 ? smoothstep(0, 1, clamp((b - t) / fout)) : 1;
  return Math.min(i, o);
}

// deterministic hash / rng
export function hash(n) {
  let x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}
export function hash2(x, y) {
  let h = Math.sin(x * 127.1 + y * 311.7 + 74.7) * 43758.5453123;
  return h - Math.floor(h);
}
export function rng(seed = 1) {
  let s = (seed >>> 0) || 1;
  return () => {
    s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}
export function gauss(r) { // approximate normal from 4 uniforms
  return (r() + r() + r() + r() - 2) * 1.732;
}

// 3D vector helpers
export const v3 = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  scale: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  len: a => Math.hypot(a[0], a[1], a[2]),
  norm: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
};

// column-major mat4
export const m4 = {
  identity: () => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]),
  perspective(fovy, aspect, near, far) {
    const f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far);
    return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0]);
  },
  lookAt(eye, target, up = [0, 1, 0]) {
    const z = v3.norm(v3.sub(eye, target));
    const x = v3.norm(v3.cross(up, z));
    const y = v3.cross(z, x);
    return new Float32Array([
      x[0], y[0], z[0], 0,
      x[1], y[1], z[1], 0,
      x[2], y[2], z[2], 0,
      -v3.dot(x, eye), -v3.dot(y, eye), -v3.dot(z, eye), 1
    ]);
  },
  multiply(a, b) {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
      o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    }
    return o;
  },
  translation(x, y, z) { const m = m4.identity(); m[12] = x; m[13] = y; m[14] = z; return m; },
  rotationY(a) { const c = Math.cos(a), s = Math.sin(a); const m = m4.identity(); m[0] = c; m[2] = -s; m[8] = s; m[10] = c; return m; },
  rotationX(a) { const c = Math.cos(a), s = Math.sin(a); const m = m4.identity(); m[5] = c; m[6] = s; m[9] = -s; m[10] = c; return m; },
  rotationZ(a) { const c = Math.cos(a), s = Math.sin(a); const m = m4.identity(); m[0] = c; m[1] = s; m[4] = -s; m[5] = c; return m; },
  scaling(s) { const m = m4.identity(); m[0] = m[5] = m[10] = s; return m; },
};

export const PAL = {
  ink: '#05070d',
  night: '#070b16',
  ivory: '#f4ecdc',
  ivoryDim: '#c9c0ae',
  coral: '#e0805f',
  coralHot: '#ff7a52',
  cyan: '#79ecff',
  cyanDeep: '#2b8cff',
  gold: '#f4c27a',
  violet: '#a58bff',
  white: '#ffffff',
};
