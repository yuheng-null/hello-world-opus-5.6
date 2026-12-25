// Render preview stills at arbitrary timestamps: node render/snap.mjs 10 20 30 ...
import fs from 'fs';
import path from 'path';
import { chromium } from 'playwright-core';
import { startServer } from './server.mjs';

const times = process.argv.slice(2).map(Number).filter(n => !Number.isNaN(n));
const outDir = path.resolve('tmp/snaps'); fs.mkdirSync(outDir, { recursive: true });
const server = await startServer(8933);
const browser = await chromium.launch({
  executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: true,
  args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-gpu-sandbox', '--autoplay-policy=no-user-gesture-required', '--force-device-scale-factor=1'],
});
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
page.on('console', m => { const t = m.text(); if (!t.startsWith('[film]') || t.includes('ready')) console.log('[page]', t); });
page.on('pageerror', e => console.log('[pageerror]', e.message));
await page.goto('http://localhost:8933', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__film && (window.__film.ready || window.__film.error), null, { timeout: 120000 });
const err = await page.evaluate(() => window.__film.error || null);
if (err) { console.log('BOOT ERROR:', err); await browser.close(); server.close(); process.exit(1); }
if (!times.length) { console.log('ready'); await browser.close(); server.close(); process.exit(0); }
const res = await page.evaluate(async (ts) => await window.__film.snap(ts, 0.9), times);
for (const r of res) {
  const name = `t${r.t.toFixed(1).padStart(6, '0')}.jpg`;
  fs.writeFileSync(path.join(outDir, name), Buffer.from(r.url.split(',')[1], 'base64'));
  console.log(`${name}  render ${r.ms.toFixed(1)} ms`);
}
await browser.close(); server.close();
