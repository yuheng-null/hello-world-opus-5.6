// Minimal WebGL2 layer: fullscreen shader programs + additive 3D point clouds.
import * as S from './shaders.js';

export const W = 1920, H = 1080;

function compile(gl, type, src, name) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src); gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(sh);
    console.error(`[shader ${name}]`, log);
    throw new Error(`Shader compile failed (${name}): ${log}`);
  }
  return sh;
}
function link(gl, vs, fs, name) {
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, vs, name + '.vs'));
  gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, fs, name + '.fs'));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(p);
    console.error(`[program ${name}]`, log);
    throw new Error(`Program link failed (${name}): ${log}`);
  }
  const uniforms = {};
  const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) {
    const info = gl.getActiveUniform(p, i);
    uniforms[info.name] = gl.getUniformLocation(p, info.name);
  }
  return { p, uniforms, name };
}

export class GLRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    canvas.width = W; canvas.height = H;
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    if (!gl) throw new Error('WebGL2 unavailable');
    this.gl = gl;
    this.vaoEmpty = gl.createVertexArray();
    this.progs = {
      space: link(gl, S.VS_FULL, S.FS_SPACE, 'space'),
      glyph: link(gl, S.VS_FULL, S.FS_GLYPH, 'glyph'),
      rays: link(gl, S.VS_FULL, S.FS_RAYS, 'rays'),
      filament: link(gl, S.VS_FULL, S.FS_FILAMENT, 'filament'),
      rings: link(gl, S.VS_FULL, S.FS_RINGS, 'rings'),
      horizon: link(gl, S.VS_FULL, S.FS_HORIZON, 'horizon'),
      starmark: link(gl, S.VS_FULL, S.FS_STARMARK, 'starmark'),
      points: link(gl, S.VS_POINTS, S.FS_POINTS, 'points'),
    };
    this.atlas = this.makeAtlas();
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
  }

  makeAtlas() {
    const gl = this.gl;
    const size = 1024, cells = 16, cell = size / cells;
    const c = document.createElement('canvas'); c.width = c.height = size;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const zh = '语言思光时间心问回答未来人类世界梦想真理爱与希望记忆回声沉默星海风火水山云雨雪月日夜晨昏天地玄黄宇宙洪荒你我他她它为什么会怎样知道理解创造想象相信等待寻找发现改变生长呼吸聆听诉说书写阅读计算推演证明怀疑确定犹豫选择自由秩序美善真假虚实远近轻重明暗冷暖古今始终起点终点旅程桥梁道路门窗灯影声音形状颜色味道触感温度心跳灵魂生命智慧勇气温柔诚实善意克制分寸边界责任承诺故事诗篇歌谣数学方程逻辑因果概率可能必然偶然瞬间永恒';
    const extra = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789{}[]()<>+-=*/\\|&%$#@!?;:,.~^_\"\'`';
    const symbols = '∞∑∫√π∂≈≠≤≥→←↑↓⊕⊗∴∵∈∉∪∩⊂⊃αβγδεθλμπρστφωΔΩ';
    let glyphs = [];
    for (const ch of zh) if (!glyphs.includes(ch)) glyphs.push(ch);
    for (const ch of extra) glyphs.push(ch);
    for (const ch of symbols) glyphs.push(ch);
    glyphs = glyphs.slice(0, cells * cells);
    // shuffle deterministically so any cell index looks interesting
    let seed = 1337;
    const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    for (let i = glyphs.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [glyphs[i], glyphs[j]] = [glyphs[j], glyphs[i]]; }
    for (let i = 0; i < cells * cells; i++) {
      const gx = i % cells, gy = Math.floor(i / cells);
      const ch = glyphs[i % glyphs.length];
      const isZh = /[\u4e00-\u9fff]/.test(ch);
      ctx.font = isZh ? `500 ${cell * 0.78}px "Noto Serif SC"` : `500 ${cell * 0.66}px "JetBrains Mono"`;
      ctx.fillText(ch, gx * cell + cell / 2, gy * cell + cell / 2 + 2);
    }
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    return tex;
  }

  clear(r = 0, g = 0, b = 0) {
    const gl = this.gl;
    gl.viewport(0, 0, W, H);
    gl.disable(gl.BLEND);
    gl.clearColor(r, g, b, 1); gl.clear(gl.COLOR_BUFFER_BIT);
  }

  // Draw a fullscreen shader. uniforms: {name: number | [x,y] | [x,y,z] | Float32Array}
  fullscreen(name, uniforms = {}, blend = 'none') {
    const gl = this.gl, pr = this.progs[name];
    gl.viewport(0, 0, W, H);
    gl.useProgram(pr.p);
    gl.bindVertexArray(this.vaoEmpty);
    if (uniforms.uTime === undefined) gl.uniform1f(pr.uniforms.uTime, 0);
    if (uniforms.uAspect === undefined) gl.uniform1f(pr.uniforms.uAspect, W / H);
    for (const [k, v] of Object.entries(uniforms)) {
      const loc = pr.uniforms[k]; if (loc === undefined || loc === null) continue;
      if (typeof v === 'number') gl.uniform1f(loc, v);
      else if (v.length === 2) gl.uniform2f(loc, v[0], v[1]);
      else if (v.length === 3) gl.uniform3f(loc, v[0], v[1], v[2]);
      else if (v.length === 4) gl.uniform4f(loc, v[0], v[1], v[2], v[3]);
      else if (v.length === 16) gl.uniformMatrix4fv(loc, false, v);
    }
    if (blend === 'add') { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); }
    else if (blend === 'alpha') { gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); }
    else gl.disable(gl.BLEND);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disable(gl.BLEND);
  }

  bindAtlas(pr) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.atlas);
    if (pr.uniforms.uAtlas) gl.uniform1i(pr.uniforms.uAtlas, 0);
  }

  // Build a point cloud. layers: [{n, pos, pos2, col, col2, meta}] -> merged VBO + VAO
  makeCloud(parts) {
    const gl = this.gl;
    const total = parts.reduce((s, p) => s + p.pos.length / 3, 0);
    const buf = new Float32Array(total * 14);
    let o = 0;
    for (const p of parts) {
      const n = p.pos.length / 3;
      for (let i = 0; i < n; i++) {
        buf[o++] = p.pos[i * 3]; buf[o++] = p.pos[i * 3 + 1]; buf[o++] = p.pos[i * 3 + 2];
        buf[o++] = p.pos2[i * 3]; buf[o++] = p.pos2[i * 3 + 1]; buf[o++] = p.pos2[i * 3 + 2];
        buf[o++] = p.col[i * 3]; buf[o++] = p.col[i * 3 + 1]; buf[o++] = p.col[i * 3 + 2];
        buf[o++] = p.col2[i * 3]; buf[o++] = p.col2[i * 3 + 1]; buf[o++] = p.col2[i * 3 + 2];
        buf[o++] = p.meta[i * 2]; buf[o++] = p.meta[i * 2 + 1];
      }
    }
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    const vbo = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, buf, gl.STATIC_DRAW);
    const stride = 14 * 4;
    const attr = (loc, size, off) => { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride, off * 4); };
    attr(0, 3, 0); attr(1, 3, 3); attr(2, 3, 6); attr(3, 3, 9); attr(4, 2, 12);
    gl.bindVertexArray(null);
    return { vao, vbo, count: total };
  }

  drawCloud(cloud, u) {
    const gl = this.gl, pr = this.progs.points;
    gl.viewport(0, 0, W, H);
    gl.useProgram(pr.p);
    gl.bindVertexArray(cloud.vao);
    const set = (k, v) => { const loc = pr.uniforms[k]; if (loc === undefined || loc === null) return; if (typeof v === 'number') gl.uniform1f(loc, v); else if (v.length === 16) gl.uniformMatrix4fv(loc, false, v); };
    const defaults = { uTime: 0, uMorph: 0, uSize: 1, uAlpha: 1, uPixelScale: H / (2 * Math.tan(0.62)), uDrift: 1, uTwinkle: 0.5, uFocus: 1 };
    for (const [k, v] of Object.entries({ ...defaults, ...u })) set(k, v);
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.drawArrays(gl.POINTS, 0, cloud.count);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
  }
}
