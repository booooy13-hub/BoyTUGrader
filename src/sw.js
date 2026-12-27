// เก็บทุกไฟล์ไว้ในเครื่องตั้งแต่เปิดครั้งแรก เพื่อใช้ต่อได้ตอนไม่มีเน็ต
// build.mjs ใส่รายชื่อไฟล์พร้อม SHA-256 ให้ ไฟล์หน้าเว็บแยกแคชตามเวอร์ชัน ส่วนตัวรันภาษาใช้แคชร่วมกันทุกเวอร์ชัน
const VERSION = '%VERSION%', FILES = %FILES%, ENGINES = %ENGINES%;
const PAGE = 'boytugrader-page-' + VERSION, SHARED = 'boytugrader-engines';
const key = n => `${n}?v=${ENGINES[n].slice(0, 16)}`;
const sha = async r => [...new Uint8Array(await crypto.subtle.digest('SHA-256', await r.arrayBuffer()))].map(b => b.toString(16).padStart(2, '0')).join('');

async function download(name, hash) {
  const r = await fetch(name, {cache: 'no-cache'});
  // ไฟล์ไม่ครบหรือมาจากคนละเวอร์ชัน ให้ใช้เวอร์ชันเดิมต่อแล้วลองใหม่ครั้งหน้า
  if (!r.ok || await sha(r.clone()) !== hash) throw Error('ไฟล์ไม่ตรงกับเวอร์ชันนี้: ' + name);
  return r;
}
async function install() {
  const page = await caches.open(PAGE), shared = await caches.open(SHARED);
  await Promise.all(Object.keys(FILES).map(async n => page.put(n, await download(n, FILES[n]))));
  await Promise.all(Object.keys(ENGINES).map(async n => {
    if (await shared.match(key(n))) return;
    // เวอร์ชันแรก ๆ เก็บตัวรันไว้ในแคชของแต่ละเวอร์ชัน ถ้าเนื้อหาเหมือนเดิมให้ย้ายมาใช้ ไม่ต้องโหลดใหม่
    const old = await caches.match(n);
    await shared.put(key(n), old && await sha(old.clone()) === ENGINES[n] ? old : await download(n, ENGINES[n]));
  }));
  await self.skipWaiting();
}
async function activate() {
  for (const n of await caches.keys()) if (n.startsWith('boytugrader-') && n !== PAGE && n !== SHARED) await caches.delete(n);
  const shared = await caches.open(SHARED), keep = new Set(Object.keys(ENGINES).map(n => new URL(key(n), location).href));
  for (const r of await shared.keys()) if (!keep.has(r.url)) await shared.delete(r);
  await self.clients.claim();
}
async function answer(req) {
  for (const n of [PAGE, SHARED]) {
    const r = await (await caches.open(n)).match(req, {ignoreSearch: true});
    if (r) return r;
  }
  return fetch(req);
}
self.addEventListener('install', e => e.waitUntil(install()));
self.addEventListener('activate', e => e.waitUntil(activate()));
self.addEventListener('fetch', e => { if (e.request.method === 'GET' && new URL(e.request.url).origin === location.origin) e.respondWith(answer(e.request)); });
