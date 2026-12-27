// รันโปรแกรม C ที่คอมไพล์แล้ว (WASI แบบย่อ: มีแค่ stdin, stdout, stderr)
class Exit { constructor(code) { this.code = code; } }
class Limit {}
class NeedInput {}
let module;
// live คือโหมดโต้ตอบ: หยุดเมื่อข้อมูลเข้าหมด ค่าสุ่มและเวลาเริ่มเหมือนเดิมทุกรอบที่รันซ้ำ
function execute(input, live) {
  const stdin = new TextEncoder().encode(input), out = [], err = [];
  let pos = 0, size = 0, mem, seed = live?.seed;
  const began = performance.now();
  const dv = () => new DataView(mem.buffer);
  const wasi = {
    args_sizes_get(c, s) { dv().setUint32(c, 0, true); dv().setUint32(s, 0, true); return 0; },
    environ_sizes_get(c, s) { dv().setUint32(c, 0, true); dv().setUint32(s, 0, true); return 0; },
    args_get: () => 0, environ_get: () => 0, fd_close: () => 0, sched_yield: () => 0,
    fd_prestat_get: () => 8, fd_prestat_dir_name: () => 8, fd_seek: () => 70,
    fd_fdstat_get(fd, p) {
      if (fd > 2) return 8;
      new Uint8Array(mem.buffer, p, 24).fill(0);
      dv().setUint8(p, 4); // ไฟล์ปกติ ไม่ใช่จอ
      dv().setBigUint64(p + 8, 0xffffffffn, true);
      return 0;
    },
    fd_read(fd, iov, n, got) {
      if (fd !== 0) return 8;
      if (live && !live.eof && pos >= stdin.length) throw new NeedInput();
      let total = 0;
      for (let i = 0; i < n; i++) {
        const p = dv().getUint32(iov + i * 8, true), len = dv().getUint32(iov + i * 8 + 4, true);
        const part = stdin.subarray(pos, pos + len);
        new Uint8Array(mem.buffer).set(part, p);
        pos += part.length; total += part.length;
        if (part.length < len) break;
      }
      dv().setUint32(got, total, true);
      return 0;
    },
    fd_write(fd, iov, n, wrote) {
      if (fd !== 1 && fd !== 2) return 8;
      let total = 0;
      for (let i = 0; i < n; i++) {
        const p = dv().getUint32(iov + i * 8, true), len = dv().getUint32(iov + i * 8 + 4, true);
        (fd === 1 ? out : err).push(new Uint8Array(mem.buffer).slice(p, p + len));
        total += len;
      }
      size += total;
      if (size > 1000000) throw new Limit();
      dv().setUint32(wrote, total, true);
      return 0;
    },
    clock_time_get(id, prec, p) {
      dv().setBigUint64(p, BigInt(Math.round((id !== 0 ? performance.now() : live ? live.now + performance.now() - began : Date.now()) * 1e6)), true);
      return 0;
    },
    random_get(p, n) {
      if (live) {
        const b = new Uint8Array(mem.buffer, p, n);
        for (let i = 0; i < n; i++) { seed = Math.imul(seed ^ seed >>> 15, 0x2c1b3c6d) + 0x9e3779b9 | 0; b[i] = seed >>> 16; }
        return 0;
      }
      for (let i = 0; i < n; i += 65536) crypto.getRandomValues(new Uint8Array(mem.buffer, p + i, Math.min(65536, n - i)));
      return 0;
    },
    proc_exit(c) { throw new Exit(c); },
  };
  const r = {status: 'ok', error: '', kind: '', line: 0};
  const inst = new WebAssembly.Instance(module, {wasi_snapshot_preview1: new Proxy(wasi, {get: (o, k) => o[k] || (() => 52)})});
  mem = inst.exports.memory;
  const t = performance.now();
  try {
    inst.exports._start();
  } catch (e) {
    if (e instanceof Exit) { if (e.code) Object.assign(r, {status: 're', kind: 'exit', error: 'โปรแกรมจบด้วยรหัส ' + e.code}); }
    else if (e instanceof Limit) r.status = 'ole';
    else if (e instanceof NeedInput) r.status = 'need';
    else Object.assign(r, {status: 're', kind: /call stack/.test(e.message) ? 'RecursionError' : 'trap', error: String(e.message)});
  }
  r.ms = performance.now() - t;
  const text = async a => new Blob(a).text();
  return Promise.all([text(out), text(err)]).then(([o, e]) => ({...r, out: o, stderr: e.slice(0, 4000)}));
}
onmessage = async ({data: m}) => {
  try {
    if (m.type === 'init') { module = await WebAssembly.compile(m.wasm); postMessage({type: 'ready'}); }
    else { postMessage({type: 'start'}); postMessage({type: 'done', result: await execute(m.input, m.live)}); }
  } catch (e) { postMessage({type: 'crash', error: String(e && e.message || e)}); }
};
