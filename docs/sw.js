// เก็บทุกไฟล์ไว้ในเครื่องตั้งแต่เปิดครั้งแรก เพื่อใช้ต่อได้ตอนไม่มีเน็ต
// build.mjs ใส่รายชื่อไฟล์พร้อม SHA-256 ให้ ไฟล์หน้าเว็บแยกแคชตามเวอร์ชัน ส่วนตัวรันภาษาใช้แคชร่วมกันทุกเวอร์ชัน
const VERSION = 'c11c7b4baa60', FILES = {"./":"8cc03fbcd7ab277a49854b033f08cce85343c69d604df02619f6e0839e60da99","privacy.html":"557cbe15e69ac084e6d03d9aa56e04c210c3ede7ad85317850425e4390e19cfe","terms.html":"4710341d5702987c423fd0272b479faef39a59287037c1e7ccb2f33fc7e15942","fonts.css":"7f62368c447545dc49b15a1e17d0a2d830af41cd04b6ce37c6a5ed46f3d5d917","style.css":"182a052d087940c500d29793feafe8077288b67dcb3c61472026c39cdd79a208","config.js":"7883cdf49b1bccb48327b67f96720d880ed2e69d6733eb00220ab764dda08551","editor.js":"47f21daed99beb0cb70c14e217189a5c0a56b2ac847886d4e27156f624131e0b","db.js":"0e1b0f6cf480b910fda4c725bc97817e8ace912a54d0722a34bbba57275730a2","teacher.js":"90de41cb2d430b58b1673fb776d3c035f7ca22b8c5cd8c30f9f49b6a321ed608","problems.js":"8532cbcaf9253ed864d54510c976761987a293e0f888a56f836954af1695e514","runner.js":"4ce0842fa361d3af02ab9000d84a1d2fec90c83640f3157370a646dd9b34c3df","app.js":"343eaf9c924ba7bc51a1d85db6660e7ed4f4efb6d22e4c961f1238f503a88a33"}, ENGINES = {"assets/pyodide.mjs.bin":"af834d44e9c6d27c0df896c7f194db12ea2e97a1d225c201bb5d0030c8f1697c","assets/pyodide.asm.mjs.bin":"56f0027c37f7b9d2d3438c566a26fac837fd47982220d445bfd8fa0f37ccb66a","assets/pyodide.asm.wasm.bin":"4f1679d19268146d9f0b5cabe7fb3a1f4abf79f2e3858a7b2059d87b25010011","assets/python_stdlib.zip.bin":"6f513a81500b2b0d6ca0bb9c27c3556aa1498722768772aa7093be3ee661a5d1","assets/pyodide-lock.json.bin":"03c1e7213a79e02529a77e1052bd3ddea89e40806678c2a2c5bc8e2aa0dc39fe","assets/bundle.js.bin":"f1c16a00568ff8f0ca8701e5db529e49bce9034b977f2ddc64c91fd7b18022d6","assets/llvm.core.wasm.bin":"efac9c5290cf815f8268cf1dc79ab27191029d74c2852c20f8bf15b0c15fbd53","assets/llvm.core2.wasm.bin":"154f3f3857bd2a64729808328b65823834b6e7cbf5a3f2df2c14de444cbfbf2d","assets/llvm.core3.wasm.bin":"a82ef6752ddb1ac56e53adb60470305c21f9d2af5c92865de7466e4657c2db70","assets/llvm.core4.wasm.bin":"fed2a1bc92dcbf4f25022c8c8f46bffdb3fb80983dfe2e42cb5e6f86437a7fb3","assets/llvm-resources.tar.bin":"20abfca53da04e3f334ee85eebcae9f55915e7e8be57983ff9e3c168dfd653e5"};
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
