// ทดสอบการเปลี่ยนเวอร์ชันของเว็บ: node tests/update.mjs <legacy|idle|typing|hidden|engine|broken> [โฟลเดอร์เวอร์ชันเก่า]
import {chromium} from 'playwright-core';
import http from 'node:http'; import {createHash} from 'node:crypto'; import {cpSync, mkdtempSync, readFileSync, writeFileSync, rmSync} from 'node:fs'; import {tmpdir} from 'node:os'; import {join} from 'node:path';
const mode = process.argv[2], T = {html: 'text/html', js: 'text/javascript', css: 'text/css'};
const tmp = mkdtempSync(join(tmpdir(), 'update-')), sha = b => createHash('sha256').update(b).digest('hex');
const next = join(tmp, 'v2'); cpSync('docs', next, {recursive: true});
const change = (f, add, publish = true) => {
  const old = readFileSync(join(next, f)), now = Buffer.concat([old, Buffer.from(add)]); writeFileSync(join(next, f), now);
  let sw = readFileSync(join(next, 'sw.js'), 'utf8').replace(/VERSION = '\w+'/, "VERSION = 'next'");
  if (publish) sw = sw.replace(sha(old), sha(now)); writeFileSync(join(next, 'sw.js'), sw);
};
change('app.js', '\nglobalThis.NEXT=1;', mode !== 'broken');
if (mode === 'engine') { const f = 'assets/pyodide-lock.json.bin', {gunzipSync, gzipSync} = await import('node:zlib'), old = readFileSync(join(next, f)), now = gzipSync(Buffer.concat([gunzipSync(old), Buffer.from('\n')])); writeFileSync(join(next, f), now); const s = join(next, 'sw.js'); writeFileSync(s, readFileSync(s, 'utf8').replace(sha(old), sha(now))); }
let root = mode === 'legacy' ? process.argv[3] : 'docs', hits = [];
const srv = http.createServer((q, r) => { const p = q.url.split('?')[0]; hits.push(p); try { const b = readFileSync(root + (p === '/' ? '/index.html' : p)); r.writeHead(200, {'content-type': T[p === '/' ? 'html' : p.split('.').pop()] || 'application/octet-stream', 'cache-control': 'max-age=600'}); r.end(b); } catch { r.writeHead(404); r.end(); } });
await new Promise(ok => srv.listen(0, ok));
const b = await chromium.launch({executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--proxy-server=direct://']});
const cx = await b.newContext(), p = await cx.newPage(); let failed = 0, loads = 0;
const ok = (n, v, x = '') => { console.log(v ? 'ok' : 'FAILED', mode, n, x); if (!v) failed++; };
p.on('pageerror', e => ok('page error ' + e.message, false)); p.on('load', () => loads++);
const engines = () => hits.filter(h => h.startsWith('/assets/'));
const wait = (f, t = 30000) => p.waitForFunction(f, null, {timeout: t}).then(() => true, () => false);
const url = `http://localhost:${srv.address().port}/`, code = 'print("งานค้าง")';
const ready = () => wait(() => document.getElementById('net').textContent.includes('พร้อมใช้ตอน') && document.getElementById('eng').textContent.includes('พร้อมใช้'), 60000);
await p.goto(url); ok('first visit cached', await ready()); ok('no reload on first visit', loads === 1, loads);
const release = () => { root = mode === 'legacy' ? 'docs' : next; hits = []; };
const swUpdate = () => p.evaluate(() => navigator.serviceWorker.getRegistration().then(r => r.update()).then(() => 1, e => String(e)));
const type = async () => { await p.click('.cm-content'); await p.keyboard.press('Control+A'); await p.keyboard.insertText(code); };
const kept = () => p.evaluate(() => document.querySelector('.cm-content').innerText.trim());
if (mode === 'legacy') {
  await type(); release(); await p.reload(); await ready();
  ok('new worker took over', await wait(async () => (await caches.keys()).some(k => k.startsWith('boytugrader-page-'))) && await wait(async () => (await caches.keys()).length === 2));
  ok('engines reused from old cache', engines().length === 0, engines().join());
  await p.reload(); ok('new page after refresh', await p.locator('#update').count() === 1); ok('code kept', await kept() === code, await kept());
}
if (mode === 'idle' || mode === 'engine') {
  release(); await p.reload(); ok('moved to new version by itself', await wait(() => globalThis.NEXT)); await ready();
  await p.waitForTimeout(1500); ok('reloaded only once', loads === 3, loads);
  ok('engine downloads', mode === 'idle' ? engines().length === 0 : engines().join() === '/assets/pyodide-lock.json.bin', engines().join());
  ok('two caches', await p.evaluate(() => caches.keys().then(k => k.length)) === 2);
  srv.close(); srv.closeAllConnections(); await cx.setOffline(true); await p.reload();
  ok('new version works offline', await wait(() => globalThis.NEXT && document.getElementById('eng').textContent.includes('พร้อมใช้')));
}
if (mode === 'typing' || mode === 'hidden') {
  await type(); release(); await swUpdate();
  ok('button shown, not reloaded', await wait(() => !document.getElementById('update').hidden) && loads === 1); ok('code untouched', await kept() === code);
  if (mode === 'typing') { await p.setViewportSize({width: 1360, height: 500}); await p.screenshot({path: 'shot-update.png'}); await p.click('#update'); }
  else await p.evaluate(() => { Object.defineProperty(document, 'hidden', {value: true}); document.dispatchEvent(new Event('visibilitychange')); });
  ok('new version', await wait(() => globalThis.NEXT)); ok('code kept', await wait(() => document.querySelector('.cm-content')?.innerText.trim()) && await kept() === code, await kept());
}
if (mode === 'broken') {
  release(); await swUpdate(); await p.waitForTimeout(3000); await p.reload(); await ready();
  ok('stays on old complete version', !await p.evaluate(() => globalThis.NEXT)); ok('no half update offered', await p.locator('#update').isHidden());
}
await b.close(); srv.close(); rmSync(tmp, {recursive: true}); console.log(failed ? `${failed} FAILED` : 'ALL OK'); process.exit(failed ? 1 : 0);
