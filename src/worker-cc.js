// คอมไพล์ภาษา C เป็น WebAssembly ด้วย Clang ภายใน Web Worker
let clang;
async function gunzip(b) {
  return new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}
const FLAGS = ['-std=gnu17', '-O1', '-fno-optimize-sibling-calls', '-fsanitize=integer-divide-by-zero,bounds,null', '-fsanitize-trap=all', '-Wall', '-Wno-unused', '-Wno-main-return-type', '-Wno-error=implicit-function-declaration', '-Wno-error=implicit-int',
  '-fno-caret-diagnostics', '-fno-color-diagnostics', '-lm', '-lc-printscan-long-double', '-Wl,-z,stack-size=33554432', '-Wl,--max-memory=268435456'];
async function compile(code) {
  let log = '';
  const td = new TextDecoder();
  const sink = b => { if (b) log += td.decode(b, {stream: true}); };
  try {
    const files = await clang.runClang(['clang', 'main.c', '-o', 'main.wasm', ...FLAGS], {'main.c': code}, {stdout: sink, stderr: sink, fetchProgress() {}});
    return {ok: true, wasm: files['main.wasm'], log};
  } catch (e) {
    if (e instanceof clang.Exit) return {ok: false, log};
    throw e;
  }
}
onmessage = async ({data: m}) => {
  try {
    if (m.type === 'init') {
      const f = {};
      await Promise.all(Object.entries(m.files).map(async ([k, v]) => f[k] = await gunzip(v)));
      self.fetch = async u => {
        const name = String(u.url || u).split('/').pop(), b = f[name];
        delete f[name];
        return new Response(b, {headers: {'content-type': name.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream'}});
      };
      const js = new TextDecoder().decode(f['bundle.js']).replaceAll('import.meta.url', '"https://local.invalid/x.js"');
      clang = await import(URL.createObjectURL(new Blob([js], {type: 'text/javascript'})));
      await clang.runClang(null, {}, {fetchProgress() {}});
      const t = await compile('int main(void){return 0;}');
      if (!t.ok) throw Error(t.log);
      postMessage({type: 'ready'});
    } else {
      postMessage({type: 'done', result: await compile(m.code)});
    }
  } catch (e) {
    postMessage({type: m.type === 'init' ? 'fail' : 'crash', error: String(e && e.message || e)});
  }
};
