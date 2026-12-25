// Render the film: every section is encoded in the browser (WebGL2 + WebCodecs H.264) and uploaded to render/segments.
//   node render/render.mjs                -> all sections
//   node render/render.mjs opus finale    -> only the named sections
//   node render/render.mjs --from 5040 --to 5100 --name bench   -> arbitrary frame range (benchmark / partial)
import fs from 'fs';
import path from 'path';
import { chromium } from 'playwright-core';
import { startServer } from './server.mjs';

const ROOT = path.resolve('.');
const SEG_DIR = path.join(ROOT, 'render', 'segments');
fs.mkdirSync(SEG_DIR, { recursive: true });
const timeline = JSON.parse(fs.readFileSync(path.join(ROOT, 'src', 'timeline.json'), 'utf8'));
const args = process.argv.slice(2);
const PORT = 8933;
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';

let jobs = [];
const fi = args.indexOf('--from');
if (fi >= 0) {
  const ti = args.indexOf('--to');
  const from = Number(args[fi + 1]); const to = Number(args[ti + 1]);
  if (!Number.isFinite(from) || !Number.isFinite(to) || to <= from) { console.log('bad --from/--to'); process.exit(1); }
  const ni = args.indexOf('--name');
  const name = ni >= 0 ? args[ni + 1] : 'partial';
  jobs = [{ name, startFrame: from, endFrame: to, start: from / timeline.FPS, end: to / timeline.FPS }];
} else {
  const want = args.filter(a => !a.startsWith('--'));
  jobs = timeline.SECTIONS.filter(s => !want.length || want.includes(s.id)).map(s => ({ name: `${s.num}_${s.id}`, startFrame: s.startFrame, endFrame: s.endFrame, start: s.start, end: s.end }));
}

const server = await startServer(PORT, SEG_DIR);
const browser = await chromium.launch({
  executablePath: EDGE, headless: true,
  args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-gpu-sandbox', '--force-device-scale-factor=1',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'],
});

async function runJob(job) {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('console', m => { try { const t = m.text(); if (t.length < 400 && (t.includes('done') || t.includes('ready') || t.includes('error') || t.includes('Error') || t.includes('[meta]') || t.includes('mux err') || t.includes('/150 frames'))) console.log(`[${job.name}]`, t); } catch (e) { console.log(`[${job.name}] console handler err`, e.message); } });
  page.on('pageerror', e => console.log(`[${job.name}] pageerror`, e.message));
  await page.goto(`http://localhost:${PORT}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__film && (window.__film.ready || window.__film.error), null, { timeout: 120000 });
  const err = await page.evaluate(() => window.__film.error || null);
  if (err) throw new Error('boot error: ' + err);
  console.log(`[${job.name}] evaluate start`);
  const res = await page.evaluate(async ({ s, e, n }) => { const r = await window.__film.runSegment(s, e, n); return JSON.stringify(r); }, { s: job.startFrame, e: job.endFrame, n: job.name }).catch(err => { console.log('evaluate err', err.message.slice(0, 200)); return null; });
  console.log(`[${job.name}] evaluate returned`, res);
  await page.close();
  return res ? JSON.parse(res) : { frames: 0, ms: 0, fps: 0, bytes: 0 };
}

const t0 = Date.now();
for (const job of jobs) {
  const out = path.join(SEG_DIR, `${job.name}.mp4`);
  const frames = job.endFrame - job.startFrame;
  if (fs.existsSync(out) && fs.statSync(out).size > 50000 && !args.includes('--force')) {
    console.log(`[skip] ${job.name} exists (${(fs.statSync(out).size / 1048576).toFixed(1)} MB)`);
    continue;
  }
  let ok = false;
  for (let attempt = 1; attempt <= 2 && !ok; attempt++) {
    try {
      console.log(`[job] ${job.name} frames ${job.startFrame}-${job.endFrame} (${frames}) attempt ${attempt}`);
      const r = await runJob(job);
      const size = fs.existsSync(out) ? fs.statSync(out).size : 0;
      if (!size) throw new Error('segment file missing after upload');
      console.log(`[ok] ${job.name}: ${r.frames} frames in ${(r.ms / 1000).toFixed(1)}s (${r.fps.toFixed(1)} fps), ${(size / 1048576).toFixed(1)} MB`);
      ok = true;
    } catch (e) {
      console.log(`[fail] ${job.name} attempt ${attempt}: ${e.message}`);
    }
  }
  if (!ok) { console.log(`[abort] ${job.name} failed twice`); break; }
}
console.log(`[all done] ${((Date.now() - t0) / 1000).toFixed(1)}s`);
await browser.close();
server.close();
