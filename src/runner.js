// ตัวรันและตรวจโค้ด ทำงานในเบราว์เซอร์ทั้งหมด
const Judge = (() => {
  const FILES = {
    python: ['pyodide.mjs', 'pyodide.asm.mjs', 'pyodide.asm.wasm', 'python_stdlib.zip', 'pyodide-lock.json'],
    c: ['bundle.js', 'llvm.core.wasm', 'llvm.core2.wasm', 'llvm.core3.wasm', 'llvm.core4.wasm', 'llvm-resources.tar'],
  };
  const files = {}, ready = {}, listeners = [];
  const tell = s => listeners.forEach(f => f(s));

  // ไฟล์ออฟไลน์ฝังข้อมูลไว้ในหน้า ส่วนเว็บออนไลน์โหลดจากโฟลเดอร์ assets
  async function asset(name, onBytes) {
    const el = document.getElementById('asset:' + name);
    if (el) {
      const s = el.textContent.trim();
      if (Uint8Array.fromBase64) return Uint8Array.fromBase64(s);
      const bin = atob(s), b = new Uint8Array(bin.length);
      for (let i = 0; i < b.length; i++) b[i] = bin.charCodeAt(i);
      return b;
    }
    const r = await fetch('assets/' + name + '.bin');
    if (!r.ok) throw Error('โหลดไฟล์ ' + name + ' ไม่สำเร็จ');
    const parts = [], rd = r.body.getReader();
    for (;;) {
      const {done, value} = await rd.read();
      if (done) break;
      parts.push(value); onBytes(value.length);
    }
    return new Uint8Array(await new Blob(parts).arrayBuffer());
  }
  async function getFiles(lang) {
    if (files[lang]) return files[lang];
    let got = 0;
    const out = {};
    await Promise.all(FILES[lang].map(async n => {
      out[n] = await asset(n, b => { got += b; tell({lang, state: 'loading', got, total: ASSET_BYTES[lang]}); });
    }));
    return files[lang] = out;
  }

  function spawn(name) {
    const url = URL.createObjectURL(new Blob([WORKERS[name]], {type: 'text/javascript'}));
    const w = new Worker(url);
    let on = () => {};
    w.onmessage = e => on(e.data);
    w.onerror = e => { e.preventDefault(); on({type: 'crash', error: e.message || 'worker'}); };
    return {
      kill() { w.terminate(); URL.revokeObjectURL(url); },
      // limit เริ่มนับเมื่อโปรแกรมเริ่มทำงานจริง ไม่รวมเวลาเตรียมระบบ
      ask(msg, limit) {
        return new Promise(res => {
          let t;
          on = d => {
            if (d.type === 'start') { if (limit) t = setTimeout(() => res({type: 'timeout'}), limit * 1000); return; }
            clearTimeout(t); res(d);
          };
          w.postMessage(msg);
        });
      },
    };
  }

  function prepare(lang) {
    return ready[lang] ??= (async () => {
      const f = await getFiles(lang);
      tell({lang, state: 'starting'});
      const w = spawn(lang === 'python' ? 'python' : 'cc');
      const r = await w.ask({type: 'init', files: f});
      if (r.type !== 'ready') { w.kill(); throw Error(r.error); }
      tell({lang, state: 'ready'});
      return w;
    })().catch(e => { delete ready[lang]; tell({lang, state: 'error', error: e.message}); throw e; });
  }

  const FAILED = {timeout: {status: 'tle', out: '', error: ''}};
  async function runPython(code, input, limit, live) {
    const w = await prepare('python');
    const r = await w.ask({type: 'run', code, input, live}, limit);
    if (r.type === 'done') return r.result;
    w.kill(); delete ready.python; prepare('python').catch(() => {});
    return FAILED[r.type] || {status: 're', out: '', kind: 'crash', error: r.error};
  }

  let last = {};
  async function compileC(code, live) {
    if (last.code === code && last.live === live) return last.result;
    const w = await prepare('c');
    const r = await w.ask({type: 'compile', code, live});
    if (r.type !== 'done') { w.kill(); delete ready.c; throw Error('ตัวคอมไพล์ขัดข้อง: ' + r.error); }
    last = {code, live, result: r.result};
    return r.result;
  }
  let box = null;
  async function runC(wasm, input, limit, live) {
    if (!box || box.wasm !== wasm) { box?.w.kill(); box = {wasm, w: spawn('run')}; await box.w.ask({type: 'init', wasm}); }
    const r = await box.w.ask({type: 'run', input, live}, limit);
    if (r.type === 'done') return r.result;
    box.w.kill(); box = null;
    return FAILED[r.type] || {status: 're', out: '', kind: 'crash', error: r.error};
  }

  // คืนฟังก์ชันรันหนึ่งเคส หรือผลคอมไพล์ผิด
  async function open(lang, code, live = false) {
    if (lang === 'python') return {run: (i, t, s) => runPython(code, i, t, s), log: ''};
    const c = await compileC(code, live);
    return c.ok ? {run: (i, t, s) => runC(c.wasm, i, t, s), log: c.log} : {error: c.log};
  }
  const norm = s => s.replace(/\r/g, '').split('\n').map(l => l.trimEnd()).join('\n').trim();

  async function grade(problem, lang, code, onCase) {
    const cases = [...problem.samples.map(c => [...c, true]), ...problem.tests.map(c => [...c, false])];
    const p = await open(lang, code);
    if (p.error != null) return {status: 'ce', error: p.error, passed: 0, total: cases.length, score: 0, cases: []};
    const results = [];
    for (const [input, want, shown] of cases) {
      // สองเคสแรกเกินเวลาทั้งคู่ แปลว่าลูปน่าจะไม่จบ จึงไม่รอเคสที่เหลือ
      if (results.length >= 2 && results[0].status === 'tle' && results[1].status === 'tle') { results.push({status: 'skip', out: '', input, want, shown}); continue; }
      const r = await p.run(input + '\n', problem.time[lang]);
      if (r.status === 'ce') return {status: 'ce', error: r.error, line: r.line, kind: r.kind, passed: 0, total: cases.length, score: 0, cases: []};
      if (r.status === 'ok') r.status = norm(r.out) === norm(want) ? 'ac' : 'wa';
      results.push({...r, input, want, shown});
      onCase(results);
    }
    const passed = results.filter(r => r.status === 'ac').length;
    return {status: 'done', log: p.log, passed, total: cases.length, score: Math.round(passed / cases.length * 100), cases: results};
  }
  async function trial(problem, lang, code, input) {
    const p = await open(lang, code);
    if (p.error != null) return {status: 'ce', error: p.error, out: ''};
    return {...await p.run(!input || input.endsWith('\n') ? input : input + '\n', problem.time[lang]), log: p.log};
  }
  // รันแบบโต้ตอบ: ได้สถานะ need เมื่อโปรแกรมรอค่าที่ยังไม่มีใน input ให้เรียกซ้ำพร้อมค่าที่เพิ่มแล้ว
  // เบราว์เซอร์หยุดโปรแกรมรอกลางคันไม่ได้ทุกที่ (โดยเฉพาะไฟล์ออฟไลน์) จึงรันใหม่จากต้นทุกครั้ง
  async function interact(problem, lang, code, input, live) {
    const p = await open(lang, code, true);
    if (p.error != null) return {status: 'ce', error: p.error, out: ''};
    return {...await p.run(input, problem.time[lang], live), log: p.log};
  }
  return {prepare, grade, trial, interact, onState: f => listeners.push(f), files: FILES};
})();
