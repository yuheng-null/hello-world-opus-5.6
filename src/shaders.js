// GLSL ES 3.00 shader library. Every visual is procedural — no stock footage.
export const VS_FULL = `#version 300 es
out vec2 vUv;
void main(){
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  vUv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const HEAD = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;
uniform float uTime;
uniform float uAspect;
`;

const NOISE = `
float hash11(float p){ p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
float hash21(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec2 hash22(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i), b = hash21(i + vec2(1.0, 0.0)), c = hash21(i + vec2(0.0, 1.0)), d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
float fbm(vec2 p){
  float s = 0.0, a = 0.5;
  mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  for(int i = 0; i < 5; i++){ s += a * noise(p); p = m * p + vec2(11.7, 5.3); a *= 0.5; }
  return s;
}
float fbm3(vec2 p){
  float s = 0.0, a = 0.5;
  mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  for(int i = 0; i < 3; i++){ s += a * noise(p); p = m * p + vec2(11.7, 5.3); a *= 0.5; }
  return s;
}
float fbm4(vec2 p){
  float s = 0.0, a = 0.5;
  mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  for(int i = 0; i < 4; i++){ s += a * noise(p); p = m * p + vec2(11.7, 5.3); a *= 0.5; }
  return s;
}
`;

/* ------------------------------------------------------------------ SPACE */
export const FS_SPACE = HEAD + NOISE + `
uniform float uZoom, uIntensity, uWarp, uSeed, uStars, uNebula, uGlow;
uniform vec2 uCenter;
uniform vec3 uTintA, uTintB, uTintC;
void main(){
  vec2 uv = (vUv - 0.5) * vec2(uAspect, 1.0);
  vec2 p = uv * uZoom + vec2(uSeed * 3.7, uSeed * 1.9);
  vec2 drift = vec2(uTime * 0.011, uTime * 0.006);
  vec2 q = vec2(fbm4(p + drift), fbm4(p + vec2(5.2, 1.3) - drift));
  vec2 r = vec2(fbm4(p + 2.4 * q + vec2(1.7, 9.2) + drift * 1.4), fbm4(p + 2.4 * q + vec2(8.3, 2.8) - drift * 1.4));
  float f = fbm(p + uWarp * r);
  float cloud = smoothstep(0.34, 0.86, f);
  float cloud2 = smoothstep(0.42, 0.92, fbm4(p * 1.9 + r * 2.1 + 3.1));
  vec3 col = vec3(0.008, 0.011, 0.022);
  col += uTintA * cloud * cloud * 0.52 * uNebula;
  col += uTintB * cloud2 * (0.22 + 0.6 * r.x) * uNebula;
  col += uTintC * pow(cloud * cloud2, 1.8) * 0.85 * uNebula;
  float d = length(uv - uCenter);
  col += uTintC * exp(-d * 2.0) * 0.32 * uGlow;
  // three parallax star layers
  for(int i = 0; i < 3; i++){
    float fi = float(i);
    float sc = 62.0 + fi * 88.0;
    vec2 sp = uv * sc + vec2(uSeed * 17.0 + fi * 7.0) + drift * (10.0 + fi * 14.0);
    vec2 id = floor(sp);
    vec2 gv = fract(sp) - 0.5;
    vec2 off = (hash22(id + fi * 31.7) - 0.5) * 0.72;
    float h = hash21(id + fi * 13.3 + 2.0);
    float star = smoothstep(0.075 + 0.05 * h, 0.0, length(gv - off));
    float tw = 0.62 + 0.38 * sin(uTime * (0.8 + 3.0 * h) + h * 40.0);
    float br = step(0.84, h) * star * tw * (1.25 - fi * 0.25);
    vec3 sc3 = mix(vec3(0.72, 0.86, 1.0), vec3(1.0, 0.80, 0.60), hash21(id + 4.2));
    col += sc3 * br * 1.9 * uStars;
  }
  // soft vertical haze
  col += uTintA * 0.04 * smoothstep(0.0, 0.6, fbm3(vec2(uv.x * 1.2 + uTime * 0.02, uv.y * 0.5)));
  fragColor = vec4(col * uIntensity, 1.0);
}`;

/* ------------------------------------------------------------------ GLYPH SEA / TUNNEL / SWIRL */
export const FS_GLYPH = HEAD + NOISE + `
uniform sampler2D uAtlas;
uniform float uMode, uOpacity, uHue, uFlow, uWarpAmt, uScale, uReveal;
uniform vec3 uColA, uColB, uColC;
float glyphAlpha(float idx, vec2 l){
  float col = mod(idx, 16.0);
  float row = floor(idx / 16.0);
  vec2 cell = vec2(col, 15.0 - row);
  vec2 auv = (cell + clamp(l, 0.02, 0.98)) / 16.0;
  return texture(uAtlas, auv).a;
}
void main(){
  vec3 col = vec3(0.0);
  float alpha = 0.0;
  if(uMode < 0.5){
    // ---- sea of language: receding perspective plane
    float horizon = 0.50;
    float d = horizon - vUv.y;
    if(d > 0.0){
      float z = 0.105 / (d + 0.004);
      float cx = (vUv.x - 0.5) * uAspect;
      float bend = sin(z * 0.33 + uTime * 0.25) * 0.55 + (fbm3(vec2(z * 0.18 + uTime * 0.03, uTime * 0.04)) - 0.5) * 3.4;
      float wx = cx * z * 1.15 + bend * uWarpAmt + uTime * uFlow * 0.45;
      float wz = z * 1.05 - uTime * uFlow * 1.25;
      vec2 w = vec2(wx, wz) * uScale * 16.0;
      vec2 cell = floor(w); vec2 l = fract(w);
      float h = hash21(cell); float h2 = hash21(cell + 17.3);
      float idx = floor(h * 255.0);
      float a = glyphAlpha(idx, l);
      float wave = 0.55 + 0.45 * sin(wz * 0.55 + wx * 0.22 + uTime * 0.9 + sin(wx * 0.27) * 2.0);
      float stream = smoothstep(0.30, 0.82, fbm3(vec2(wx * 0.055, wz * 0.11 - uTime * 0.13)));
      float river = smoothstep(0.15, 0.75, 1.0 - abs(cx) * 1.15 + 0.15 * sin(z * 0.5 + uTime * 0.4));
      float bright = (0.18 + 0.95 * stream) * (0.45 + 0.55 * wave) * (0.35 + 0.85 * river);
      float fade = smoothstep(0.0, 0.05, d) * (1.0 - 0.72 * smoothstep(0.9, 2.9, z));
      fade *= 0.35 + 0.65 * smoothstep(0.0, 0.22, d);
      vec3 c = mix(uColA, uColB, smoothstep(0.25, 0.85, stream + 0.22 * sin(wx * 0.2 + uTime * 0.7)));
      c = mix(c, uColC, smoothstep(0.72, 1.0, wave * stream) * 0.8);
      col += c * (0.5 + 1.8 * bright) * fade * 0.8;
      alpha = a * (0.3 + 1.1 * bright) * fade * uOpacity * uReveal;
      // horizon glow and mist
      float hg = exp(-abs(d) * 85.0);
      float mist = exp(-abs(d) * 16.0);
      col += mix(uColB, uColC, 0.5) * (hg * 0.55 + mist * 0.10) * uReveal;
      alpha += (hg * 0.35 + mist * 0.03) * uReveal * uOpacity;
    } else {
      float dd = -d;
      float hg = exp(-dd * 70.0);
      col += mix(uColB, uColC, 0.5) * hg * 0.45 * uReveal;
      alpha = hg * 0.35 * uReveal * uOpacity;
    }
  } else if(uMode < 1.5){
    // ---- glyph tunnel
    vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0);
    float r = length(p); float a = atan(p.y, p.x);
    float lr = log(r + 0.03) * 2.6 - uTime * uFlow * 1.1;
    float la = a / 6.2831853 * 22.0 + sin(lr * 0.7) * 0.3;
    vec2 w = vec2(lr * 1.5, la * uScale);
    vec2 cell = floor(w); vec2 l = fract(w);
    float idx = floor(hash21(cell) * 255.0);
    float ga = glyphAlpha(idx, l);
    float rings = 0.5 + 0.5 * sin(lr * 3.0 + uTime * 1.2);
    float stream = smoothstep(0.3, 0.85, fbm3(vec2(la * 0.35, lr * 0.25 - uTime * 0.2)));
    float fade = smoothstep(0.0, 0.12, r) * smoothstep(0.95, 0.25, r);
    float bright = (0.3 + 0.8 * rings) * (0.35 + 0.85 * stream);
    vec3 c = mix(uColA, uColB, smoothstep(0.2, 0.8, stream));
    c = mix(c, uColC, rings * 0.5);
    col += c * bright * fade * 0.32;
    alpha = ga * bright * fade * uOpacity * uReveal;
    col += mix(uColB, uColC, 0.5) * exp(-r * 6.5) * 0.7 * uReveal;
  } else {
    // ---- spiral galaxy of glyphs
    vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0);
    float r = length(p); float a = atan(p.y, p.x);
    float spiral = a + 2.4 * log(r + 0.06) - uTime * 0.22;
    float rr = log(r + 0.06) * 3.6;
    vec2 w = vec2(rr * 2.0, spiral / 6.2831853 * 34.0 * uScale);
    vec2 cell = floor(w); vec2 l = fract(w);
    float idx = floor(hash21(cell) * 255.0);
    float ga = glyphAlpha(idx, l);
    float arms = 0.5 + 0.5 * sin(spiral * 2.0 + rr * 1.3);
    float cl = smoothstep(0.28, 0.85, fbm3(vec2(rr * 0.4 + 3.0, spiral * 0.6 - uTime * 0.1)));
    float fade = smoothstep(0.02, 0.16, r) * smoothstep(1.05, 0.25, r);
    float bright = (0.25 + 0.85 * arms) * (0.35 + 0.85 * cl);
    vec3 c = mix(uColA, uColB, smoothstep(0.2, 0.9, arms + 0.2 * cl));
    c = mix(c, uColC, smoothstep(0.7, 1.0, arms * cl));
    col += c * bright * fade * 0.3;
    alpha = ga * bright * fade * uOpacity * uReveal;
    col += mix(uColB, uColC, 0.6) * exp(-r * 7.0) * 0.9 * uReveal;
  }
  fragColor = vec4(col * alpha * 1.6 + col * 0.15, alpha);
}`;

/* ------------------------------------------------------------------ 3D POINTS */
export const VS_POINTS = `#version 300 es
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aPos2;
layout(location=2) in vec3 aCol;
layout(location=3) in vec3 aCol2;
layout(location=4) in vec2 aMeta;
uniform mat4 uView, uProj;
uniform float uTime, uMorph, uSize, uAlpha, uPixelScale, uDrift, uTwinkle, uFocus;
out vec3 vCol; out float vAlpha;
void main(){
  float m = smoothstep(0.0, 1.0, uMorph);
  vec3 p = mix(aPos, aPos2, m);
  float sd = aMeta.y;
  p += uDrift * vec3(sin(uTime * 0.7 + sd * 31.0), cos(uTime * 0.6 + sd * 23.0), sin(uTime * 0.5 + sd * 17.0)) * 0.07;
  vec4 vp = uView * vec4(p, 1.0);
  gl_Position = uProj * vp;
  float dist = max(0.15, -vp.z);
  gl_PointSize = clamp(uSize * aMeta.x * uPixelScale / dist, 0.0, 110.0);
  vCol = mix(aCol, aCol2, m);
  float tw = 1.0 - uTwinkle * 0.5 * (1.0 + sin(uTime * (1.5 + sd * 3.0) + sd * 40.0));
  vAlpha = uAlpha * tw * mix(1.0, smoothstep(0.0, 1.0, uFocus + 0.25), 0.0);
}
`;
export const FS_POINTS = `#version 300 es
precision highp float;
in vec3 vCol; in float vAlpha;
out vec4 fragColor;
void main(){
  vec2 c = gl_PointCoord - 0.5;
  float d = length(c) * 2.0;
  if(d > 1.0) discard;
  float core = pow(1.0 - d, 2.4);
  float glow = pow(1.0 - d, 7.0);
  float cross = smoothstep(0.035, 0.0, abs(c.x)) * pow(max(0.0, 1.0 - abs(c.y) * 2.2), 2.0)
              + smoothstep(0.035, 0.0, abs(c.y)) * pow(max(0.0, 1.0 - abs(c.x) * 2.2), 2.0);
  vec3 col = vCol * (core * 0.85 + glow * 1.15) + vec3(1.0, 0.96, 0.9) * glow * 0.35 + vCol * cross * 0.35;
  fragColor = vec4(col * vAlpha, vAlpha);
}`;

/* ------------------------------------------------------------------ ECLIPSE / RAYS */
export const FS_RAYS = HEAD + NOISE + `
uniform vec2 uCenter;
uniform float uIntensity, uRays, uRingR, uShock, uFlash, uHue, uCore;
void main(){
  vec2 uv = (vUv - 0.5) * vec2(uAspect, 1.0) - uCenter;
  float r = length(uv); float a = atan(uv.y, uv.x);
  float R = uRingR;
  float ang = a / 6.2831853;
  float n1 = fbm(vec2(ang * 5.0 + uTime * 0.02, r * 1.4 - uTime * 0.07));
  float n2 = fbm(vec2(ang * 13.0 - uTime * 0.03, r * 2.6 + uTime * 0.05));
  float rays1 = pow(abs(sin(a * 13.0 + n1 * 7.0 + uTime * 0.22)), 9.0);
  float rays2 = pow(abs(sin(a * 34.0 + n2 * 9.0 - uTime * 0.14)), 18.0);
  float radial = exp(-max(r - R, 0.0) * 3.0);
  float streak = exp(-max(r - R, 0.0) * 1.15);
  vec3 cA = vec3(1.0, 0.52, 0.31);
  vec3 cB = vec3(0.42, 0.85, 1.0);
  vec3 cC = vec3(1.0, 0.86, 0.62);
  vec3 rayCol = mix(cA, cB, 0.5 + 0.5 * sin(a * 2.0 + n1 * 3.0 + uHue * 6.28));
  vec3 col = vec3(0.0);
  col += rayCol * (rays1 * radial * 0.85 + rays2 * streak * 0.55) * uRays;
  col += cC * pow(max(0.0, 1.0 - abs(r - R) * 2.2), 6.0) * 0.12 * uRays;
  float rim = exp(-abs(r - R) * 42.0);
  float corona = exp(-max(r - R, 0.0) * 4.6) * (0.5 + 0.5 * n1);
  col += mix(cA, cC, 0.5) * rim * 2.4 + mix(cA, cB, 0.35) * corona * 1.05;
  float inside = smoothstep(R + 0.006, R - 0.006, r);
  col *= 1.0 - 0.93 * inside;
  col += vec3(0.005, 0.007, 0.013) * (1.0 - inside);
  float sr = uShock * 1.75;
  float shock = smoothstep(0.035, 0.0, abs(r - sr)) * (1.0 - clamp(uShock, 0.0, 1.0));
  col += cC * shock * 1.35;
  col += cC * exp(-r * 4.5) * 0.55 * uCore + cB * exp(-r * 13.0) * 0.5 * uCore;
  col += vec3(1.0, 0.93, 0.84) * uFlash;
  fragColor = vec4(col * uIntensity, 1.0);
}`;

/* ------------------------------------------------------------------ FILAMENTS */
export const FS_FILAMENT = HEAD + NOISE + `
uniform vec2 uCenter;
uniform float uIntensity, uReveal, uZoom, uSeed, uHue, uMode, uFocus;
void main(){
  vec2 uv = (vUv - 0.5) * vec2(uAspect, 1.0);
  vec2 p = uv * uZoom + vec2(uSeed, uSeed * 0.73);
  float t = uTime * 0.07;
  vec2 w = vec2(fbm4(p + vec2(0.0, t)), fbm4(p + vec2(5.2, -t)));
  vec2 q = p + 2.7 * w;
  float f = fbm(q + vec2(1.7 + t, 9.2 - t));
  float f2 = fbm4(q * 1.9 + vec2(8.3, 2.8) + t * 0.5);
  float thread1 = pow(1.0 - abs(sin(f * 10.0 + f2 * 4.0 + uTime * 0.33)), 13.0);
  float thread2 = pow(1.0 - abs(sin(f2 * 15.0 - f * 3.0 - uTime * 0.21)), 21.0);
  float rr = length(uv - uCenter);
  float mask = smoothstep(1.22, 0.12, rr);
  float focus = exp(-rr * rr * 5.0 * uFocus);
  vec3 cA = vec3(1.0, 0.50, 0.32), cB = vec3(1.0, 0.90, 0.74), cC = vec3(0.42, 0.85, 1.0);
  vec3 col = mix(cA, cB, smoothstep(0.3, 0.78, f)) * thread1 * 0.95;
  col += mix(cC, cB, 0.5) * thread2 * 0.55;
  col += cA * 0.14 * smoothstep(0.42, 0.9, f);
  col *= mask * (0.35 + 0.65 * focus);
  col += cB * exp(-rr * 9.0) * 0.55 * (0.5 + 0.5 * uFocus);
  fragColor = vec4(col * uIntensity * uReveal, 1.0);
}`;

/* ------------------------------------------------------------------ CLOCKWORK RINGS */
export const FS_RINGS = HEAD + NOISE + `
uniform vec2 uCenter;
uniform float uIntensity, uReveal, uSpeed, uHue, uZoom, uMode;
void main(){
  vec2 uv = ((vUv - 0.5) * vec2(uAspect, 1.0) - uCenter) / uZoom;
  float r = length(uv); float a = atan(uv.y, uv.x);
  vec3 col = vec3(0.0);
  vec3 cA = vec3(1.0, 0.60, 0.40), cB = vec3(0.48, 0.88, 1.0), cC = vec3(1.0, 0.86, 0.64);
  for(int i = 0; i < 8; i++){
    float fi = float(i);
    float R = 0.14 + fi * 0.088;
    float dir = (mod(fi, 2.0) < 0.5) ? 1.0 : -1.0;
    float th = 0.0016 + 0.0016 * hash11(fi + 3.0);
    float ring = smoothstep(th, 0.0, abs(r - R));
    float N = 12.0 + fi * 9.0;
    float tick = smoothstep(0.46, 0.5, abs(fract(a / 6.2831853 * N + uTime * uSpeed * dir * (0.06 + fi * 0.018) + fi * 0.17) - 0.5) * 2.0);
    float tickLen = step(0.5, hash11(fi * 7.3 + 1.0));
    float segN = 3.0 + mod(fi, 3.0);
    float seg = smoothstep(0.08, 0.12, abs(fract(a / 6.2831853 * segN + uTime * uSpeed * dir * 0.025 + fi * 0.31) - 0.5) * 2.0);
    float ringMask = mix(0.45, 0.12 + 0.95 * tick, tickLen) * mix(0.25, 1.0, seg);
    vec3 c = mix(mix(cA, cC, mod(fi, 2.0) * 0.5), cB, mod(fi, 3.0) / 3.0 * 0.55);
    col += c * ring * ringMask * (0.62 + 0.38 * sin(uTime * 0.9 + fi * 1.3));
    col += c * 0.03 * smoothstep(0.028, 0.0, abs(r - R - 0.011));
  }
  float sweep = pow(max(0.0, cos(a - uTime * uSpeed * 0.55)), 22.0) * smoothstep(0.0, 0.18, r) * smoothstep(0.92, 0.25, r);
  col += cB * sweep * 0.42;
  col += cC * exp(-r * 8.5) * 0.3;
  col += cB * 0.05 * smoothstep(0.02, 0.0, abs(r - 0.86)) * (0.5 + 0.5 * sin(a * 3.0 + uTime));
  fragColor = vec4(col * uIntensity * uReveal, 1.0);
}`;

/* ------------------------------------------------------------------ AURORA / HORIZON (finale, together) */
export const FS_HORIZON = HEAD + NOISE + `
uniform float uIntensity, uReveal, uSeed, uHue, uRise, uSun;
uniform vec2 uCenter;
void main(){
  vec2 uv = (vUv - 0.5) * vec2(uAspect, 1.0);
  vec2 p = uv * 2.2 + vec2(uSeed * 2.1, 0.0);
  float t = uTime * 0.08;
  vec2 w = vec2(fbm3(p * 1.3 + vec2(t, 0.0)), fbm3(p * 1.3 + vec2(4.3, -t)));
  float n = fbm4(vec2(p.x * 1.1 + w.x * 1.8, p.y * 0.65 + w.y * 1.2 + t * 0.4));
  float n2 = fbm3(vec2(p.x * 2.6 - w.y * 1.5, p.y * 1.4 + t));
  float band = smoothstep(0.32, 0.86, n);
  float fine = pow(smoothstep(0.4, 0.9, n2), 2.0);
  vec3 cA = vec3(1.0, 0.46, 0.28), cB = vec3(0.38, 0.82, 1.0), cC = vec3(1.0, 0.84, 0.6), cD = vec3(0.62, 0.45, 1.0);
  vec3 col = mix(cB, cD, smoothstep(0.2, 0.8, w.x)) * band * 0.55;
  col += mix(cA, cC, smoothstep(0.35, 0.9, n2)) * fine * band * 0.95;
  // horizon line and rising sun
  float hy = -0.42 + uRise * 0.1;
  float hline = exp(-abs(uv.y - hy) * 90.0) * (0.4 + 0.6 * smoothstep(0.9, 0.0, abs(uv.x)));
  col += mix(cC, cA, 0.4) * hline * 0.75;
  float sd = length(uv - uCenter);
  float sun = exp(-max(sd - 0.16, 0.0) * 6.5) * 0.42 + exp(-abs(sd - 0.16) * 60.0) * 1.05;
  col += mix(cC, vec3(1.0, 0.95, 0.85), 0.5) * sun * uSun;
  // vertical light shafts
  float shafts = pow(max(0.0, sin(uv.x * 9.0 + w.x * 4.0 + uTime * 0.1)), 12.0) * smoothstep(0.1, 0.9, band);
  col += cC * shafts * 0.28 * smoothstep(0.0, 0.6, -uv.y + 0.5);
  col *= smoothstep(1.5, 0.25, length(uv * vec2(0.85, 1.2)));
  col += vec3(0.006, 0.008, 0.016);
  fragColor = vec4(col * uIntensity * uReveal, 1.0);
}`;

/* ------------------------------------------------------------------ STAR MARK / BURST (Opus reveal backdrop) */
export const FS_STARMARK = HEAD + NOISE + `
uniform vec2 uCenter;
uniform float uIntensity, uReveal, uBurst, uSpin, uHue, uFlash;
void main(){
  vec2 uv = (vUv - 0.5) * vec2(uAspect, 1.0) - uCenter;
  float r = length(uv); float a = atan(uv.y, uv.x);
  float t = uTime;
  vec3 cA = vec3(1.0, 0.55, 0.34), cB = vec3(0.46, 0.86, 1.0), cC = vec3(1.0, 0.9, 0.72);
  vec3 col = vec3(0.0);
  // 12 rays, like a sunburst mark
  float N = 12.0;
  float ra = a + uSpin;
  float k = abs(fract(ra / 6.2831853 * N) - 0.5) * 2.0;
  float ray = pow(1.0 - k, 26.0);
  float len = 0.62 + 0.2 * sin(floor(ra / 6.2831853 * N + 0.5) * 2.3 + t * 0.7);
  float radial = smoothstep(len, 0.02, r) * smoothstep(0.0, 0.06, r);
  float pulse = 0.72 + 0.28 * sin(t * 1.4);
  col += mix(cA, cC, 0.5) * ray * radial * 0.95 * pulse;
  col += cB * pow(1.0 - k, 90.0) * smoothstep(len * 1.25, 0.02, r) * 0.62;
  // halo
  col += mix(cA, cB, 0.4) * exp(-r * 5.2) * 1.05;
  col += cC * exp(-r * 14.0) * 1.15;
  // expanding rings
  float br = uBurst;
  for(int i = 0; i < 3; i++){
    float rr = fract(br + float(i) * 0.33);
    float ring = smoothstep(0.018, 0.0, abs(r - rr * 0.95)) * (1.0 - rr) * step(0.001, br);
    col += mix(cC, cB, float(i) * 0.5) * ring * 1.1;
  }
  // fine particles sparkle
  vec2 sp = uv * 34.0 + vec2(t * 0.4, 0.0);
  vec2 id = floor(sp); vec2 gv = fract(sp) - 0.5;
  float h = hash21(id);
  float star = smoothstep(0.06, 0.0, length(gv - (hash22(id) - 0.5) * 0.6)) * step(0.82, h);
  col += mix(cC, cB, h) * star * 1.4 * smoothstep(1.1, 0.1, r) * (0.6 + 0.4 * sin(t * 3.0 + h * 30.0));
  col += vec3(1.0, 0.94, 0.86) * uFlash;
  fragColor = vec4(col * uIntensity * uReveal, 1.0);
}`;
