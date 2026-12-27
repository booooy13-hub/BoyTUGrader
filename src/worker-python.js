// รัน Python ด้วย Pyodide ภายใน Web Worker
let py, run;
// Pyodide ไม่รับ worker แบบ classic แต่ไฟล์ที่เปิดจากเครื่อง (file://) ใช้ worker แบบ module ไม่ได้
// งานที่นี่ไม่ใช้ importScripts เลย จึงปิดไว้เพื่อให้ Pyodide โหลดผ่าน import() แทน
self.importScripts = () => { throw Error('unused'); };
const HARNESS = `
import io, sys, json, time, traceback
class _Limit(BaseException): pass
class _Cap(io.BytesIO):
    def write(self, b):
        if self.tell() + len(b) > 1000000: raise _Limit()
        return super().write(b)
def _run(src, data):
    raw = _Cap()
    old = sys.stdin, sys.stdout, sys.stderr
    sys.stdin = io.TextIOWrapper(io.BytesIO(data.encode()), encoding='utf-8')
    sys.stdout = out = io.TextIOWrapper(raw, encoding='utf-8', newline='\\n', write_through=True)
    err = io.StringIO(); sys.stderr = err
    sys.argv = ['main.py']; sys.setrecursionlimit(1000)
    r = {'status': 'ok', 'error': '', 'line': 0, 'kind': ''}
    t = time.perf_counter()
    try:
        exec(compile(src, 'main.py', 'exec'), {'__name__': '__main__', '__builtins__': __builtins__})
    except SystemExit as e:
        if e.code not in (None, 0): r.update(status='re', error='sys.exit(%r)' % (e.code,), kind='SystemExit')
    except _Limit:
        r.update(status='ole')
    except BaseException as e:
        line = 0
        if isinstance(e, SyntaxError) and e.filename == 'main.py': line = e.lineno or 0
        else:
            for f in traceback.extract_tb(e.__traceback__):
                if f.filename == 'main.py': line = f.lineno
        compile_error = isinstance(e, SyntaxError) and e.filename == 'main.py'
        r.update(status='ce' if compile_error else 're', kind=type(e).__name__, line=line,
                 error=''.join(traceback.format_exception_only(e)).strip())
    r['ms'] = (time.perf_counter() - t) * 1000
    sys.stdin, sys.stdout, sys.stderr = old
    r['out'] = raw.getvalue().decode('utf-8', 'replace')
    r['stderr'] = err.getvalue()[:4000]
    return json.dumps(r)
_run
`;
async function gunzip(b) {
  return new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}
const mod = b => import(URL.createObjectURL(new Blob([b], {type: 'text/javascript'})));
onmessage = async ({data: m}) => {
  try {
    if (m.type === 'init') {
      const f = {};
      await Promise.all(Object.entries(m.files).map(async ([k, v]) => f[k] = await gunzip(v)));
      // Pyodide ขอไฟล์ผ่าน fetch จึงส่งไฟล์ที่มีอยู่แล้วกลับไปแทนการต่อเน็ต
      const types = {wasm: 'application/wasm', json: 'application/json'};
      self.fetch = async u => {
        const name = String(u.url || u).split('/').pop();
        if (!f[name]) return new Response('', {status: 404});
        return new Response(f[name], {headers: {'content-type': types[name.split('.').pop()] || 'application/octet-stream'}});
      };
      const {loadPyodide} = await mod(f['pyodide.mjs']);
      const createPyodideModule = (await mod(f['pyodide.asm.mjs'])).default;
      py = await loadPyodide({indexURL: 'https://local.invalid/', createPyodideModule, lockFileContents: new TextDecoder().decode(f['pyodide-lock.json'])});
      run = py.runPython(HARNESS);
      postMessage({type: 'ready'});
    } else if (m.type === 'run') {
      postMessage({type: 'start'});
      postMessage({type: 'done', result: JSON.parse(run(m.code, m.input))});
    }
  } catch (e) {
    postMessage({type: m.type === 'init' ? 'fail' : 'crash', error: String(e && e.message || e)});
  }
};
