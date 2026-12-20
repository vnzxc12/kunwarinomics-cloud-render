import { chromium } from 'playwright';
import http from 'http';
import fs from 'fs';
import path from 'path';

const [,, webDir, outdir, spec, qual = '0.94'] = process.argv;
fs.mkdirSync(outdir, { recursive: true });
const root = path.resolve(webDir);

const srv = http.createServer((q, s) => {
  const p = path.join(root, decodeURIComponent(q.url.split('?')[0]));
  if (!fs.existsSync(p) || fs.statSync(p).isDirectory()) { s.writeHead(404); return s.end(); }
  const ext = path.extname(p).toLowerCase();
  const ct = ext === '.js' || ext === '.mjs' ? 'text/javascript'
    : ext === '.png' ? 'image/png'
    : ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg'
    : ext === '.json' ? 'application/json'
    : 'text/html';
  s.writeHead(200, { 'Content-Type': ct });
  fs.createReadStream(p).pipe(s);
}).listen(0);
await new Promise(r => srv.on('listening', r));

const b = await chromium.launch({
  headless: true,
  args: [
    '--no-sandbox',
    '--disable-setuid-sandbox',
    '--disable-dev-shm-usage',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--ignore-gpu-blocklist',
  ],
});
const pg = await b.newPage({ viewport: { width: 1920, height: 1080 } });
pg.on('console', m => {
  const t = m.text();
  if (t.includes('Context Lost') || t.includes('CONTEXT_LOST')) { console.error('CTXLOST'); process.exit(3); }
  if (!t.includes('GL Driver') && !t.includes('GPU stall')) console.log('PAGE', t);
});
pg.on('pageerror', e => {
  console.error('ERR', e.message);
  if (/declared|SyntaxError|Unexpected/.test(e.message)) process.exit(2);
});

const rw = +(process.env.RESW || 1280);
const rh = +(process.env.RESH || 720);
const sm = +(process.env.SHADOWMAP || 2048);
const ofps = +(process.env.OUTFPS || 24);
await pg.addInitScript(([rw, rh, sm, ofps]) => {
  window.OUTFPS = ofps;
  window.RESW = rw;
  window.RESH = rh;
  window.SHADOWMAP = sm;
}, [rw, rh, sm, ofps]);

await pg.goto(`http://127.0.0.1:${srv.address().port}/index.html`, { timeout: 120000, waitUntil: 'domcontentloaded' });
await pg.waitForFunction(() => (window.ready && window.BG_READY !== false) || window.err, null, { timeout: 120000 });
const pageErr = await pg.evaluate(() => window.err || null);
if (pageErr) { console.error('PAGE_ERR', pageErr); process.exit(1); }

if (process.env.LITE === '1') {
  await pg.evaluate(() => {
    const sc = window.__sun && window.__sun.parent;
    const rm = [];
    sc && sc.traverse(o => { if (o.isPointLight) rm.push(o); });
    rm.forEach(l => l.parent && l.parent.remove(l));
  });
}

let frames = [];
for (const part of spec.split(',')) {
  if (part.includes('-')) {
    const [a, c] = part.split('-').map(Number);
    for (let f = a; f <= c; f++) frames.push(f);
  } else if (part.trim() !== '') {
    frames.push(+part);
  }
}

const t0 = Date.now();
for (const f of frames) {
  const fn = path.join(outdir, `f${String(f).padStart(5, '0')}.jpg`);
  const d = await pg.evaluate(([f, q, lk]) => {
    window.LOOK = lk;
    window.renderFrame(f * 30 / (window.OUTFPS || 24));
    return document.getElementById('c').toDataURL('image/jpeg', q);
  }, [f, +qual, +(process.env.LOOK || 1)]);
  fs.writeFileSync(fn, Buffer.from(d.split(',')[1], 'base64'));
}
console.log(`Rendered ${frames.length} frames in ${((Date.now() - t0) / 1000).toFixed(1)}s (${((Date.now() - t0) / Math.max(1, frames.length) / 1000).toFixed(2)} s/frame)`);
await b.close();
srv.close();
