{
const $ = id => document.getElementById(id);
const h = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(k => k != null)); return e; };
const KEY = 'boytugrader:';
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(KEY + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(KEY + k, JSON.stringify(v)); } catch {} },
};
const LANG = {python: 'Python', c: 'C'};
const START = {python: '', c: '#include <stdio.h>\n\nint main() {\n    \n    return 0;\n}\n'};
const LABEL = {ac: 'ผ่าน', wa: 'ผิด', re: 'รันแล้วพัง', tle: 'เกินเวลา', ole: 'พิมพ์เกิน', skip: 'ไม่ได้ตรวจ'};
const HINT = {
  NameError: 'เรียกใช้ชื่อที่ยังไม่ได้สร้าง ตรวจตัวสะกดและตัวพิมพ์เล็กใหญ่',
  ValueError: 'แปลงค่าไม่ได้ ตรวจว่ารับข้อมูลทีละบรรทัดตามที่โจทย์กำหนด',
  EOFError: 'เรียก input() มากกว่าจำนวนบรรทัดที่โจทย์ให้',
  TypeError: 'ใช้ข้อมูลผิดชนิด เช่น นำข้อความไปคำนวณโดยยังไม่แปลงด้วย int()',
  ZeroDivisionError: 'มีการหารด้วยศูนย์', IndexError: 'อ้างตำแหน่งเกินความยาวของข้อมูล',
  IndentationError: 'ย่อหน้าไม่ตรงกัน', SyntaxError: 'เขียนผิดไวยากรณ์ ตรวจวงเล็บ เครื่องหมายคำพูด และเครื่องหมาย :',
  RecursionError: 'ฟังก์ชันเรียกตัวเองไม่สิ้นสุด', trap: 'โปรแกรมหยุดกลางคัน เช่น หารด้วยศูนย์ หรืออ้างตำแหน่งเกินขนาดของอาร์เรย์',
  exit: 'main ควรจบด้วย return 0;',
};
let lang = store.get('lang', 'python'), cur = PROBLEMS.find(p => p.id === store.get('problem')) || PROBLEMS[0];
let best = store.get('best', {}), busy = false;
const codeKey = () => `code:${cur.id}:${lang}`;

const editor = makeEditor($('ed'), {onChange: c => store.set(codeKey(), c), onRun: () => submit()});
const loadCode = () => editor.load(store.get(codeKey(), START[lang]), lang);

function drawList() {
  $('list').replaceChildren(...PROBLEMS.map((p, i) => {
    const b = h('button', {type: 'button', onclick: () => pick(p)}, h('span', {textContent: `${i + 1}. ${p.title}`}), h('b', {textContent: best[p.id] ? best[p.id].score : ''}));
    b.setAttribute('aria-current', p === cur);
    if (best[p.id]) b.setAttribute('aria-label', `${p.title} ได้ ${best[p.id].score} คะแนน`);
    return b;
  }));
  $('total').textContent = `${PROBLEMS.reduce((s, p) => s + (best[p.id]?.score || 0), 0)}/${PROBLEMS.length * 100}`;
}
function drawProblem() {
  $('prob').replaceChildren(
    h('h2', {textContent: cur.title}), h('p', {textContent: cur.text}),
    h('div', {}, h('h3', {textContent: 'ข้อมูลเข้า'}), h('p', {textContent: cur.input})),
    h('div', {}, h('h3', {textContent: 'ข้อมูลออก'}), h('p', {textContent: cur.output})),
    h('h3', {textContent: 'ตัวอย่าง'}),
    ...cur.samples.map(([i, o]) => h('div', {className: 'sample'}, h('div', {}, h('span', {textContent: 'ข้อมูลเข้า'}), h('pre', {textContent: i})), h('div', {}, h('span', {textContent: 'ข้อมูลออก'}), h('pre', {textContent: o})))),
    h('p', {textContent: `ตรวจทั้งหมด ${cur.samples.length + cur.tests.length} เคส เวลาไม่เกิน ${cur.time[lang]} วินาทีต่อเคส`}));
}
function pick(p) {
  if (busy) return;
  cur = p; store.set('problem', p.id); $('res').replaceChildren(); $('stdin').value = p.samples[0][0];
  drawList(); drawProblem(); loadCode();
}
function setLang(l) {
  if (busy) return;
  lang = l; store.set('lang', l); $('res').replaceChildren();
  document.querySelectorAll('[data-lang]').forEach(b => b.setAttribute('aria-pressed', b.dataset.lang === l));
  drawProblem(); loadCode(); showState(); Judge.prepare(l).catch(() => {});
}
const states = {};
function showState() {
  const s = states[lang];
  $('eng').textContent = !s ? '' : s.state === 'loading' ? `กำลังโหลด ${LANG[lang]} ${(s.got / 1e6).toFixed(1)}/${(s.total / 1e6).toFixed(1)} MB`
    : s.state === 'starting' ? `กำลังเตรียม ${LANG[lang]}` : s.state === 'ready' ? `${LANG[lang]} พร้อมใช้` : `เปิดระบบ ${LANG[lang]} ไม่สำเร็จ กดส่งตรวจเพื่อลองใหม่`;
}
Judge.onState(s => { states[s.lang] = s; showState(); });

const lineLink = n => n ? h('button', {type: 'button', className: 'link', textContent: `ไปที่บรรทัด ${n}`, onclick: () => editor.goto(n)}) : null;
function errorNote(title, r) {
  const text = (r.error || '').replace(/^main\.c:/gm, 'บรรทัด ').trim();
  const line = r.line || +(/main\.c:(\d+):\d+: (?:fatal )?error/.exec(r.error || '') || [])[1] || 0;
  return h('div', {className: 'note bad'}, h('h3', {textContent: title}), HINT[r.kind] ? h('p', {textContent: HINT[r.kind]}) : null, text ? h('pre', {textContent: text}) : null, lineLink(line));
}
const warnNote = log => log && log.trim() ? h('details', {}, h('summary', {textContent: 'คำเตือนจากตัวคอมไพล์'}), h('pre', {textContent: log.replace(/^main\.c:/gm, 'บรรทัด ').trim()})) : null;
const cells = (list, total) => h('div', {className: 'cells'}, ...Array.from({length: total}, (_, i) => h('div', {className: list[i]?.status || ''}, h('b', {textContent: `เคส ${i + 1}`}), list[i] ? LABEL[list[i].status] : 'รอตรวจ')));

function showGrade(g) {
  if (g.status === 'ce') return $('res').replaceChildren(h('div', {className: 'score'}, h('strong', {textContent: '0'}), h('span', {textContent: 'โค้ดยังแปลไม่ผ่าน จึงยังไม่ได้ตรวจ'})), errorNote('แก้จุดนี้ก่อน', g));
  const bad = g.cases.findIndex(c => c.status !== 'ac'), b = g.cases[bad];
  let note = null;
  if (b) {
    const title = `เคส ${bad + 1}: ${LABEL[b.status]}`;
    if (b.status === 're') note = errorNote(title, b);
    else note = h('div', {className: 'note'}, h('h3', {textContent: title}),
      b.status === 'tle' ? h('p', {textContent: 'โปรแกรมทำงานไม่จบในเวลาที่กำหนด ตรวจเงื่อนไขของลูป' + (g.cases.some(c => c.status === 'skip') ? ' เคสที่เหลือไม่ได้ตรวจเพราะสองเคสแรกเกินเวลา' : '')}) : null,
      b.status === 'ole' ? h('p', {textContent: 'โปรแกรมพิมพ์ผลลัพธ์มากผิดปกติ ตรวจลูปที่ไม่จบ'}) : null,
      !b.shown ? h('p', {textContent: 'เคสนี้ไม่แสดงข้อมูล ลองคิดกรณีอื่นที่ต่างจากตัวอย่าง เช่น ค่าติดลบ ค่าเท่ากัน หรือข้อความสั้น'}) : null);
    if (b.shown && b.status !== 'ole') note.append(h('div', {className: 'pair'}, ...[['ข้อมูลเข้า', b.input], ...(b.status === 'wa' ? [['โปรแกรมตอบ', b.out || '(ไม่มีผลลัพธ์)'], ['คำตอบที่ถูก', b.want]] : [])].map(([k, v]) => h('div', {}, h('span', {textContent: k}), h('pre', {textContent: v.slice(0, 2000)})))));
  }
  $('res').replaceChildren(h('div', {className: 'score'}, h('strong', {textContent: g.score}), h('span', {textContent: `จาก 100 คะแนน ผ่าน ${g.passed} จาก ${g.total} เคส`})), cells(g.cases, g.total), ...[note, warnNote(g.log)].filter(Boolean));
}
async function work(label, fn) {
  if (busy) return;
  busy = true; $('send').disabled = $('run').disabled = true;
  $('res').replaceChildren(h('p', {textContent: label}));
  try { await fn(); } catch (e) { $('res').replaceChildren(errorNote('ระบบตรวจขัดข้อง ลองกดอีกครั้ง', {error: e.message})); }
  busy = false; $('send').disabled = $('run').disabled = false;
}
const empty = () => !editor.get().trim() && ($('res').replaceChildren(h('p', {textContent: 'เขียนโค้ดก่อน แล้วกดอีกครั้ง'})), editor.focus(), true);
function submit() {
  if (busy || empty()) return;
  const p = cur, l = lang, total = p.samples.length + p.tests.length;
  return work(lang === 'c' ? 'กำลังคอมไพล์และตรวจ' : 'กำลังตรวจ', async () => {
    const g = await Judge.grade(p, l, editor.get(), list => $('res').replaceChildren(h('p', {textContent: `กำลังตรวจเคส ${Math.min(list.length + 1, total)} จาก ${total}`}), cells(list, total)));
    if (!best[p.id] || g.score > best[p.id].score) { best[p.id] = {score: g.score, lang: l, at: Date.now()}; store.set('best', best); }
    drawList(); showGrade(g);
  });
}
function trial() {
  if (busy || empty()) return;
  $('trybox').open = true;
  return work('กำลังรัน', async () => {
    const r = await Judge.trial(cur, lang, editor.get(), $('stdin').value);
    const kids = [];
    if (r.out || r.status === 'ok') kids.push(h('div', {className: 'note'}, h('h3', {textContent: 'ผลลัพธ์'}), h('pre', {textContent: r.out.slice(0, 20000) || '(ไม่มีผลลัพธ์)'})));
    if (r.status === 'tle' || r.status === 'ole') kids.push(h('div', {className: 'note bad'}, h('h3', {textContent: r.status === 'tle' ? 'เกินเวลา โปรแกรมทำงานไม่จบ' : 'พิมพ์ผลลัพธ์มากเกินไป'})));
    if (r.status === 're' || r.status === 'ce') kids.push(errorNote(r.status === 'ce' ? 'โค้ดยังแปลไม่ผ่าน' : 'โปรแกรมพังระหว่างรัน', r));
    const w = warnNote(r.log); if (w) kids.push(w);
    $('res').replaceChildren(...kids);
  });
}
async function copy() {
  const d = new Date(), rows = PROBLEMS.map((p, i) => `${i + 1}. ${p.title}: ${best[p.id] ? `${best[p.id].score} (${LANG[best[p.id].lang]})` : 'ยังไม่ส่ง'}`);
  const text = [`BoyTUGrader ${d.toLocaleDateString('th-TH')}`, `ชื่อ: ${$('name').value || '-'}`, ...rows, `รวม ${$('total').textContent}`].join('\n');
  let ok = false;
  try { await navigator.clipboard.writeText(text); ok = true; } catch {
    const t = h('textarea', {value: text}); document.body.append(t); t.select(); try { ok = document.execCommand('copy'); } catch {} t.remove();
  }
  $('copy').textContent = ok ? 'คัดลอกแล้ว' : 'คัดลอกไม่สำเร็จ'; setTimeout(() => $('copy').textContent = 'คัดลอกผลคะแนน', 2000);
}
let cached = OFFLINE_FILE;
const net = () => $('net').textContent = OFFLINE_FILE ? 'ใช้ได้โดยไม่ต้องต่อเน็ต' : cached ? (navigator.onLine ? 'ออนไลน์ และพร้อมใช้ตอนไม่มีเน็ต' : 'ออฟไลน์ ใช้งานได้ตามปกติ') : 'ออนไลน์';
addEventListener('online', net); addEventListener('offline', net);
if (!OFFLINE_FILE && 'serviceWorker' in navigator && location.protocol.startsWith('http'))
  navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then(() => { cached = true; net(); }).catch(() => {});

$('name').value = store.get('name', ''); $('name').oninput = e => store.set('name', e.target.value);
$('send').onclick = submit; $('run').onclick = trial; $('copy').onclick = copy;
document.querySelectorAll('[data-lang]').forEach(b => b.onclick = () => setLang(b.dataset.lang));
net(); pick(cur); setLang(lang);
}
