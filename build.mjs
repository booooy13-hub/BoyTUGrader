// สร้าง docs (สำหรับขึ้นโฮสต์) และ dist/BoyTUGrader.html (ไฟล์เดียว ใช้ออฟไลน์)
import {readFileSync as rd, writeFileSync as wr, mkdirSync, rmSync, createReadStream} from 'node:fs';
import {gzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {buildSync} from 'esbuild';
const PY = 'node_modules/pyodide', CC = 'node_modules/@yowasp/clang/gen';
const src = f => rd('src/' + f, 'utf8');
rmSync('docs', {recursive: true, force: true}); mkdirSync('docs/assets', {recursive: true}); mkdirSync('dist', {recursive: true});

// ตัดไฟล์ใน tar ที่ภาษา C ไม่ใช้ (C++ และสถาปัตยกรรมอื่น)
function slimTar(b) {
  const keep = [], str = (o, n) => b.subarray(o, o + n).toString().replace(/\0.*$/s, '');
  for (let o = 0; o + 512 <= b.length && b[o];) {
    const name = [str(o + 345, 155), str(o, 100)].filter(Boolean).join('/'), size = parseInt(str(o + 124, 12), 8) || 0, end = o + 512 + Math.ceil(size / 512) * 512;
    const p = name.replace(/^\.?\//, '');
    const ok = p.startsWith('include/wasm32-wasip1/') && !p.includes('/c++/') || /^include\/(__std|std|limits|float|inttypes|iso646|tgmath|varargs|__float)[^/]*\.h$/.test(p)
      || /^lib\/wasm32-wasip1\/(crt1|libc\.a|libm\.a|libc-printscan-long)/.test(p) || /libclang_rt\.builtins/.test(p);
    const dir = b[o + 156] === 53 && !/c\+\+|wrappers|hlsl|cuda|sanitizer/.test(p);
    if (ok || dir) keep.push(b.subarray(o, end));
    o = end;
  }
  return Buffer.concat([...keep, Buffer.alloc(1024)]);
}
const lock = JSON.parse(rd(PY + '/pyodide-lock.json')); lock.packages = {};
const raw = {
  python: {'pyodide.mjs': rd(PY + '/pyodide.mjs'), 'pyodide.asm.mjs': rd(PY + '/pyodide.asm.mjs'), 'pyodide.asm.wasm': rd(PY + '/pyodide.asm.wasm'), 'python_stdlib.zip': rd(PY + '/python_stdlib.zip'), 'pyodide-lock.json': Buffer.from(JSON.stringify(lock))},
  c: {'bundle.js': rd(CC + '/bundle.js'), 'llvm.core.wasm': rd(CC + '/llvm.core.wasm'), 'llvm.core2.wasm': rd(CC + '/llvm.core2.wasm'), 'llvm.core3.wasm': rd(CC + '/llvm.core3.wasm'), 'llvm.core4.wasm': rd(CC + '/llvm.core4.wasm'), 'llvm-resources.tar': slimTar(rd(CC + '/llvm-resources.tar'))},
};
const assets = {}, bytes = {};
for (const l in raw) { bytes[l] = 0; for (const n in raw[l]) { assets[n] = gzipSync(raw[l][n], {level: 9}); bytes[l] += assets[n].length; } }

const f64 = p => rd('node_modules/@fontsource/' + p).toString('base64');
const THAI = 'U+0E01-0E5B,U+200C-200D,U+25CC';
const face = (fam, w, p, r) => `@font-face{font-family:${fam};font-weight:${w};src:url(data:font/woff2;base64,${f64(p)}) format("woff2")${r ? ';unicode-range:' + r : ''}}`;
const fonts = [400, 600].flatMap(w => [face('Anuphan', w, `anuphan/files/anuphan-latin-${w}-normal.woff2`), face('Anuphan', w, `anuphan/files/anuphan-thai-${w}-normal.woff2`, THAI)])
  .concat(face('"JetBrains Mono"', 400, 'jetbrains-mono/files/jetbrains-mono-latin-400-normal.woff2')).join('\n');
const editor = buildSync({entryPoints: ['src/editor.js'], bundle: true, minify: true, write: false, format: 'iife'}).outputFiles[0].text;
const config = offline => `const OFFLINE_FILE=${offline};globalThis.SUPABASE=${JSON.stringify({url: supa.supabaseUrl, key: supa.supabaseKey})};const ASSET_BYTES=${JSON.stringify(bytes)};const WORKERS=${JSON.stringify({python: src('worker-python.js'), cc: src('worker-cc.js'), run: src('worker-run.js')}).replace(/</g, '\\u003c')};`;
const supa = JSON.parse(src('config.json'));
const db = buildSync({entryPoints: ['src/db.js'], bundle: true, minify: true, write: false, format: 'iife'}).outputFiles[0].text;
const js = {'editor.js': editor, 'db.js': db, 'teacher.js': src('teacher.js'), 'problems.js': src('problems.js'), 'runner.js': src('runner.js'), 'app.js': src('app.js')};
const svg = f => 'data:image/svg+xml;base64,' + Buffer.from(src(f)).toString('base64');
const brand = s => s.replaceAll('%LOGO%', svg('susu-logo.svg')).replaceAll('%ICON%', svg('susu-icon.svg'));
const page = (head, scripts) => brand(src('index.html')).replace('<!--HEAD-->', () => head).replace('<!--SCRIPTS-->', () => scripts);
const safe = s => s.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');

// เว็บ
wr('docs/fonts.css', fonts); wr('docs/style.css', src('style.css')); wr('docs/config.js', config(false));
for (const n in js) wr('docs/' + n, js[n]);
for (const n in assets) wr(`docs/assets/${n}.bin`, assets[n]);
const names = ['config.js', ...Object.keys(js)];
wr('docs/index.html', page('<link rel="stylesheet" href="fonts.css"><link rel="stylesheet" href="style.css">', names.map(n => `<script src="${n}"></script>`).join('\n')));
for (const [f, t] of [['privacy', 'นโยบายความเป็นส่วนตัว'], ['terms', 'ข้อกำหนดการใช้งาน']])
  wr(`docs/${f}.html`, brand(`<!DOCTYPE html>\n<html lang="th"><head><meta charset="utf-8"><title>${t} BoyTUGrader</title><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" type="image/svg+xml" href="%ICON%"><link rel="stylesheet" href="fonts.css"><link rel="stylesheet" href="style.css"></head><body>\n<header><h1><a href="./"><img src="%LOGO%" alt="" width="52" height="52">BoyTUGrader</a></h1></header>\n<main class="doc" style="display:block">\n${src(f + '.html')}</main></body></html>\n`));
const hash = createHash('sha256'); for (const n of names) hash.update(rd('docs/' + n)); hash.update(src('style.css') + src('index.html') + src('privacy.html') + src('terms.html') + src('susu-logo.svg') + src('susu-icon.svg')); for (const n in assets) hash.update(assets[n]);
const all = ['./', 'privacy.html', 'terms.html', 'fonts.css', 'style.css', ...names, ...Object.keys(assets).map(n => `assets/${n}.bin`)];
wr('docs/sw.js', `// เก็บทุกไฟล์ไว้ในเครื่องตั้งแต่เปิดครั้งแรก เพื่อใช้ต่อได้ตอนไม่มีเน็ต
const CACHE='boytugrader-${hash.digest('hex').slice(0, 12)}',FILES=${JSON.stringify(all)};
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n.startsWith('boytugrader-')&&n!==CACHE).map(n=>caches.delete(n)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{if(e.request.method==='GET'&&new URL(e.request.url).origin===location.origin)e.respondWith(caches.open(CACHE).then(c=>c.match(e.request,{ignoreSearch:true})).then(r=>r||fetch(e.request)))});
`);
// ไฟล์เดียว
wr('dist/BoyTUGrader.html', page(`<style>${fonts}\n${src('style.css')}</style>`,
  Object.entries(assets).map(([n, b]) => `<script type="text/plain" id="asset:${n}">${b.toString('base64')}</script>`).join('\n') + '\n' +
  [config(true), ...Object.values(js)].map(s => `<script>${safe(s)}</script>`).join('\n')));
wr('docs/.nojekyll', '');
console.log(bytes);
