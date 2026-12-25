// Static server for the film + upload endpoint for encoded segments.
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.ttf': 'font/ttf', '.otf': 'font/otf', '.png': 'image/png', '.jpg': 'image/jpeg', '.wasm': 'application/wasm' };

export function startServer(port = 8933, uploadDir = path.join(ROOT, 'render', 'segments')) {
  fs.mkdirSync(uploadDir, { recursive: true });
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://localhost');
    if (req.method === 'POST' && u.pathname === '/upload') {
      const name = path.basename(u.searchParams.get('name') || 'segment.mp4');
      const part = Number(u.searchParams.get('part') || '0');
      const chunks = [];
      req.on('data', d => chunks.push(d));
      req.on('end', () => {
        const buf = Buffer.concat(chunks);
        const file = path.join(uploadDir, name);
        if (part === 0) fs.writeFileSync(file, buf); else fs.appendFileSync(file, buf);
        if (part === 0 || u.searchParams.get('last') === '1') console.log(`[upload] ${name} part ${part} ${(buf.length / 1048576).toFixed(1)} MB -> ${(fs.statSync(file).size / 1048576).toFixed(1)} MB`);
        res.writeHead(200, { 'Content-Type': 'text/plain' }); res.end('ok');
      });
      return;
    }
    let p = decodeURIComponent(u.pathname);
    if (p === '/') p = '/src/index.html';
    const file = path.normalize(path.join(ROOT, p));
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404); res.end('not found: ' + p); return;
    }
    const ext = path.extname(file).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise(resolve => server.listen(port, () => resolve(server)));
}
