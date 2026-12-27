// ทดสอบหน้า "ลองเขียนโค้ด" ทั้งเว็บและไฟล์ออฟไลน์: node tests/free.mjs
import {chromium} from 'playwright-core';
import http from 'node:http'; import {readFile} from 'node:fs/promises'; import {resolve} from 'node:path';
const T = {html: 'text/html', js: 'text/javascript', css: 'text/css'};
const srv = http.createServer(async (q, r) => { try { const p = q.url === '/' ? '/index.html' : q.url; const b = await readFile('docs' + p); r.writeHead(200, {'content-type': T[p.split('.').pop()] || 'application/octet-stream'}); r.end(b); } catch { r.writeHead(404); r.end(); } });
await new Promise(ok => srv.listen(0, ok));
const b = await chromium.launch({executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--proxy-server=direct://']});
let failed = 0;
for (const [mode, url] of [['web', `http://localhost:${srv.address().port}/`], ['file', 'file://' + resolve('dist/BoyTUGrader.html')]]) {
  const ok = (n, v, x = '') => { console.log(v ? 'ok' : 'FAILED', mode, n, v ? '' : x); if (!v) failed++; };
  const cx = await b.newContext({viewport: {width: 1360, height: 860}}), p = await cx.newPage();
  if (mode === 'file') await cx.setOffline(true);
  p.on('pageerror', e => ok('page error ' + e.message, false));
  await p.goto(url);
  const ready = l => p.waitForFunction(l => document.getElementById('eng').textContent.includes(l + ' พร้อมใช้'), l, {timeout: 120000});
  const code = () => p.evaluate(() => document.querySelector('.cm-content').innerText.trim());
  const type = async s => { await p.click('.cm-content'); await p.keyboard.press('Control+A'); await p.evaluate(c => { const d = new DataTransfer(); d.setData('text/plain', c); document.querySelector('.cm-content').dispatchEvent(new ClipboardEvent('paste', {clipboardData: d, bubbles: true, cancelable: true})); }, s); };
  const done = async () => { await p.waitForFunction(() => !document.getElementById('run').disabled, null, {timeout: 120000}); return p.innerText('#res'); };
  const run = async () => { await p.click('#run'); return done(); };
  const saved = () => p.evaluate(() => localStorage.getItem('boytugrader:best'));
  await ready('Python');
  ok('starts on a problem', await p.isVisible('#prob') && await p.isVisible('#send') && !await p.isVisible('#freehead') && await p.innerText('#run') === 'ทดลองรัน');
  await type('answer = 1'); await p.click('#free');
  ok('free page', await p.isVisible('#freehead') && !await p.isVisible('#prob') && !await p.isVisible('#send') && await p.isVisible('#stdin'));
  ok('only one item marked', await p.locator('nav [aria-current=true]').count() === 1);
  ok('starts empty', await code() === '' && await p.inputValue('#stdin') === '');
  await type('print(24 * 60 * 60)'); let r = await run(); ok('python runs', r.includes('86400'), r);
  await type('n = input()\nprint("สวัสดี", n)'); r = await run(); ok('missing input explained', r.includes('พิมพ์ค่าในช่องข้อมูลเข้า'), r);
  await p.fill('#stdin', 'ซู่ซู่'); r = await run(); ok('python input', r.includes('สวัสดี ซู่ซู่'), r);
  await p.focus('.cm-content'); await p.keyboard.press('Control+Enter'); r = await done(); ok('ctrl+enter runs, never grades', r.includes('สวัสดี') && !r.includes('คะแนน'), r);
  await p.screenshot({path: `shot-free-${mode}.png`});
  await type('while True: pass'); r = await run(); ok('endless loop stops', r.includes('เกินเวลา'), r); await ready('Python');
  await p.click('[data-lang=c]'); await ready('C'); ok('c template', (await code()).includes('int main'));
  await p.fill('#stdin', '7 5'); await type('#include <stdio.h>\nint main() {\n    int a, b;\n    scanf("%d %d", &a, &b);\n    printf("%d\\n", a * b);\n    return 0;\n}'); r = await run(); ok('c runs', r.includes('35'), r);
  await type('int main() { int a }'); r = await run(); ok('c error', r.includes('แปลไม่ผ่าน'), r);
  ok('no score saved', await saved() === null && (await p.innerText('#total')).startsWith('0/'));
  await p.reload(); await ready('C'); ok('remembered after reload', await p.isVisible('#freehead') && (await code()).includes('int a }') && await p.inputValue('#stdin') === '7 5');
  await p.click('#list button:nth-child(1)'); await p.click('[data-lang=python]'); await ready('Python');
  ok('back to problem, answer kept', await code() === 'answer = 1' && await p.isVisible('#prob') && await p.isVisible('#send') && await p.inputValue('#stdin') !== '7 5');
  await type('print(int(input())+int(input()))'); await p.click('#send'); ok('problem still graded', (await done()).includes('จาก 100 คะแนน'));
  await p.click('#free');
  for (const w of [1100, 720, 380]) { await p.setViewportSize({width: w, height: 860}); ok(`no overflow at ${w}`, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); await p.screenshot({path: `shot-free-${mode}-${w}.png`}); }
  await cx.close();
}
await b.close(); srv.close(); srv.closeAllConnections(); console.log(failed ? `${failed} FAILED` : 'ALL OK'); process.exit(failed ? 1 : 0);
