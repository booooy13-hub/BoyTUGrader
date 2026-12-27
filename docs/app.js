// ส่วนกลางที่หน้าครูใช้ด้วย
const UI = {};
{
const $ = id => document.getElementById(id);
const h = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(k => k != null)); return e; };
const KEY = 'boytugrader:';
const store = {
  // แต่ละบัญชีเก็บโค้ดและคะแนนแยกกัน เผื่อใช้คอมเครื่องเดียวกันหลายคน
  get(k, d) { try { return JSON.parse(localStorage.getItem(KEY + DB.prefix() + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(KEY + DB.prefix() + k, JSON.stringify(v)); } catch {} },
};
const LANG = {python: 'Python', c: 'C'};
const START = {python: '', c: '#include <stdio.h>\n\nint main() {\n    \n    return 0;\n}\n'};
const LABEL = {ac: 'ผ่าน', wa: 'ผิด', re: 'รันแล้วพัง', tle: 'เกินเวลา', ole: 'พิมพ์เกิน', skip: 'ไม่ได้ตรวจ'};
const HINT = {
  NameError: 'เรียกใช้ชื่อที่ยังไม่ได้สร้าง ตรวจตัวสะกดและตัวพิมพ์เล็กใหญ่',
  ValueError: 'ค่าที่ได้ไม่ตรงกับที่โค้ดรับ input() หนึ่งครั้งอ่านหนึ่งบรรทัด ถ้าหลายค่าอยู่ในบรรทัดเดียวกัน ต้องแยกด้วย split()',
  EOFError: 'เรียก input() มากกว่าจำนวนบรรทัดที่มี ถ้าหลายค่าอยู่ในบรรทัดเดียวกัน ให้เรียก input() ครั้งเดียวแล้วแยกด้วย split()',
  TypeError: 'ใช้ข้อมูลผิดชนิด เช่น นำข้อความไปคำนวณโดยยังไม่แปลงด้วย int()',
  ZeroDivisionError: 'มีการหารด้วยศูนย์', IndexError: 'อ้างตำแหน่งเกินความยาวของข้อมูล',
  IndentationError: 'ย่อหน้าไม่ตรงกัน', SyntaxError: 'เขียนผิดไวยากรณ์ ตรวจวงเล็บ เครื่องหมายคำพูด และเครื่องหมาย :',
  RecursionError: 'ฟังก์ชันเรียกตัวเองไม่สิ้นสุด', trap: 'โปรแกรมหยุดกลางคัน เช่น หารด้วยศูนย์ หรืออ้างตำแหน่งเกินขนาดของอาร์เรย์',
  exit: 'main ควรจบด้วย return 0;',
};
// หน้า "ลองเขียนโค้ด" ใช้ช่องเขียนโค้ดเดียวกับโจทย์ แต่ไม่มีการตรวจและไม่มีคะแนน
const FREE = {id: '*free', samples: [], tests: [], time: {python: 5, c: 5}};
const FREE_HINT = {ValueError: 'ค่าที่พิมพ์ไม่ตรงกับที่โค้ดรับ ถ้าโค้ดใช้ split() ให้พิมพ์ทุกค่าในบรรทัดเดียวกัน คั่นด้วยเว้นวรรค ถ้าไม่ใช้ ให้พิมพ์ทีละค่าแล้วกด Enter'};
const INPUT_HELP = {
  python: 'input() หนึ่งครั้งรับหนึ่งบรรทัด ถ้าโค้ดใช้ split() ให้พิมพ์ทุกค่าในบรรทัดเดียวกัน คั่นด้วยเว้นวรรค เช่น 2 3 4',
  c: 'ถ้ามีหลายค่า พิมพ์รวมกันโดยคั่นด้วยเว้นวรรค เช่น 2 3 4 หรือพิมพ์ทีละค่าแล้วกด Enter ก็ได้',
};
const getProblems = () => DB.user ? (DB.problems() || []).filter(p => p.published) : PROBLEMS;
const findProblem = id => id === FREE.id ? FREE : list.find(p => p.id === id) || list[0];
let list = getProblems(), lang = store.get('lang', 'python'), cur = findProblem(store.get('problem'));
let best = store.get('best', {}), busy = false, stamp = '';
const firstInput = () => (cur?.samples[0] || [''])[0];
const codeKey = () => `code:${cur.id}:${lang}`;

UI.h = h;
UI.dialog = (title, text, ok, value) => new Promise(res => {
  const d = $('dlg');
  $('dlgt').textContent = title; $('dlgp').textContent = text; $('dlgok').textContent = ok;
  $('dlgi').hidden = value == null; $('dlgi').value = value ?? '';
  d.returnValue = ''; d.onclose = () => res(d.returnValue === 'ok' && (value == null || $('dlgi').value.trim()));
  d.showModal();
});

const editor = makeEditor($('ed'), {onChange: c => cur && store.set(codeKey(), c), onRun: () => cur === FREE ? trial() : submit()});
const loadCode = () => editor.load(store.get(codeKey(), START[lang]), lang);

function drawList() {
  $('free').setAttribute('aria-current', cur === FREE);
  $('list').replaceChildren(...list.map((p, i) => {
    const b = h('button', {type: 'button', onclick: () => pick(p)}, h('span', {textContent: `${i + 1}. ${p.title}`}), h('b', {textContent: best[p.id] ? best[p.id].score : ''}));
    b.setAttribute('aria-current', p === cur);
    if (best[p.id]) b.setAttribute('aria-label', `${p.title} ได้ ${best[p.id].score} คะแนน`);
    return b;
  }));
  $('total').textContent = `${list.reduce((s, p) => s + (best[p.id]?.score || 0), 0)}/${list.length * 100}`;
}
// เลื่อนเฉพาะรายการโจทย์ให้เห็นข้อที่เลือก ไม่เลื่อนทั้งหน้า
function showCurrent() {
  const l = $('list'), b = l.querySelector('[aria-current=true]');
  if (!b) return;
  const o = l.getBoundingClientRect(), r = b.getBoundingClientRect();
  if (r.top < o.top || r.bottom > o.bottom) l.scrollTop += r.top - o.top - (o.height - r.height) / 2;
  if (r.left < o.left || r.right > o.right) l.scrollLeft += r.left - o.left - (o.width - r.width) / 2;
}
function drawProblem() {
  const free = cur === FREE;
  $('work').hidden = !cur; $('prob').hidden = $('send').hidden = $('trybox').hidden = free; $('freehead').hidden = !free;
  $('practice').classList.toggle('free', free);
  $('run').textContent = free ? 'รัน' : 'ทดลองรัน'; $('run').classList.toggle('go', free);
  if (free) return;
  if (!cur) return $('prob').replaceChildren(h('h2', {textContent: 'ยังไม่มีโจทย์'}), h('p', {textContent: DB.loadError || (DB.problems() ? 'ครูยังไม่ได้เผยแพร่โจทย์' : 'กำลังโหลดโจทย์')}));
  $('prob').replaceChildren(
    h('h2', {textContent: cur.title}), h('p', {textContent: cur.text}),
    h('div', {}, h('h3', {textContent: 'ข้อมูลเข้า'}), h('p', {textContent: cur.input})),
    h('div', {}, h('h3', {textContent: 'ข้อมูลออก'}), h('p', {textContent: cur.output})),
    cur.samples.length ? h('h3', {textContent: 'ตัวอย่าง'}) : '',
    ...cur.samples.map(([i, o]) => h('div', {className: 'sample'}, h('div', {}, h('span', {textContent: 'ข้อมูลเข้า'}), h('pre', {textContent: i})), h('div', {}, h('span', {textContent: 'ข้อมูลออก'}), h('pre', {textContent: o})))),
    h('p', {textContent: `ตรวจทั้งหมด ${cur.samples.length + cur.tests.length} เคส เวลาไม่เกิน ${cur.time[lang]} วินาทีต่อเคส`}));
}
function pick(p) {
  if (busy) return;
  cur = p; $('res').replaceChildren();
  if (!p) { drawList(); return drawProblem(); }
  store.set('problem', p.id); $('stdin').value = firstInput();
  drawList(); showCurrent(); drawProblem(); loadCode();
  if (scrollY > $('practice').offsetTop) scrollTo({top: $('practice').offsetTop});
}
function setLang(l) {
  if (busy) return;
  lang = l; store.set('lang', l); $('res').replaceChildren();
  document.querySelectorAll('[data-lang]').forEach(b => b.setAttribute('aria-pressed', b.dataset.lang === l));
  drawProblem(); if (cur) loadCode(); showState(); Judge.prepare(l).catch(() => {});
}
const states = {};
function showState() {
  const s = states[lang];
  $('eng').textContent = !s ? '' : s.state === 'loading' ? `กำลังโหลด ${LANG[lang]} ${(s.got / 1e6).toFixed(1)}/${(s.total / 1e6).toFixed(1)} MB`
    : s.state === 'starting' ? `กำลังเตรียม ${LANG[lang]}` : s.state === 'ready' ? `${LANG[lang]} พร้อมใช้` : `เปิดระบบ ${LANG[lang]} ไม่สำเร็จ ${cur === FREE ? 'กดรัน' : 'กดส่งตรวจ'}เพื่อลองใหม่`;
}
Judge.onState(s => { states[s.lang] = s; showState(); });

const lineLink = n => n ? h('button', {type: 'button', className: 'link', textContent: `ไปที่บรรทัด ${n}`, onclick: () => editor.goto(n)}) : null;
function errorNote(title, r, live) {
  const text = (r.error || '').replace(/^main\.c:/gm, 'บรรทัด ').trim();
  const line = r.line || +(/main\.c:(\d+):\d+: (?:fatal )?error/.exec(r.error || '') || [])[1] || 0;
  const hint = live && FREE_HINT[r.kind] || HINT[r.kind];
  return h('div', {className: 'note bad'}, h('h3', {textContent: title}), hint ? h('p', {textContent: hint}) : null, text ? h('pre', {textContent: text}) : null, lineLink(line));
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
  busy = false; $('send').disabled = $('run').disabled = false; update();
}
const empty = () => !editor.get().trim() && ($('res').replaceChildren(h('p', {textContent: 'เขียนโค้ดก่อน แล้วกดอีกครั้ง'})), editor.focus(), true);
function submit() {
  if (busy || empty()) return;
  const p = cur, l = lang, total = p.samples.length + p.tests.length;
  return work(lang === 'c' ? 'กำลังคอมไพล์และตรวจ' : 'กำลังตรวจ', async () => {
    const sent = editor.get(), g = await Judge.grade(p, l, sent, list => $('res').replaceChildren(h('p', {textContent: `กำลังตรวจเคส ${Math.min(list.length + 1, total)} จาก ${total}`}), cells(list, total)));
    if (!best[p.id] || g.score > best[p.id].score) { best[p.id] = {score: g.score, lang: l, at: Date.now()}; store.set('best', best); }
    drawList(); showGrade(g);
    if (DB.user) DB.submit({problem_id: p.id, lang: l, code: sent, passed: g.passed, total: g.total, score: g.score});
  });
}
function trial() {
  if (busy || empty()) return;
  if (cur === FREE || !$('stdin').value.trim()) return interact();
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
// รันก่อน แล้วหยุดถามเมื่อโปรแกรมรับค่า ใช้ในหน้าลองเขียนโค้ด และในโจทย์เมื่อไม่ได้ใส่ข้อมูลเข้าไว้
function interact() {
  const p = cur, l = lang, code = editor.get(), typed = [], marks = [];
  const live = {eof: false, seed: Math.random() * 2 ** 31 | 0, now: Math.floor(Date.now() / 1000) * 1000};
  const screen = out => {
    const pre = h('pre', {className: 'screen'});
    let from = 0;
    typed.forEach((t, i) => { pre.append(out.slice(from, marks[i]), h('b', {textContent: t + '\n'})); from = marks[i]; });
    const rest = out.slice(from);
    pre.append(rest.length > 20000 ? rest.slice(0, 20000) + '\n(ตัดส่วนที่เหลือ)' : rest);
    return pre;
  };
  const step = () => work('กำลังรัน', async () => {
    const r = await Judge.interact(p, l, code, typed.map(t => t + '\n').join(''), live), wait = r.status === 'need', kids = [];
    const box = h('div', {className: 'note'}, h('h3', {textContent: wait ? 'โปรแกรมกำลังรอค่า' : 'ผลลัพธ์'}));
    if (r.out || typed.length) box.append(screen(r.out)); else if (r.status === 'ok') box.append(h('pre', {textContent: '(ไม่มีผลลัพธ์)'}));
    if (wait) {
      const i = h('input', {id: 'ask', autocomplete: 'off', spellcheck: false, placeholder: 'พิมพ์ค่าแล้วกด Enter'});
      i.setAttribute('aria-label', 'ค่าที่โปรแกรมรอรับ'); i.setAttribute('autocapitalize', 'off'); i.setAttribute('enterkeyhint', 'send');
      const send = lines => { if (busy) return; for (const t of lines) { marks.push(r.out.length); typed.push(t); } step(); };
      // วางหลายบรรทัดพร้อมกันได้ เช่น คัดลอกข้อมูลเข้าจากโจทย์
      i.onpaste = e => { const t = e.clipboardData.getData('text').replace(/\r/g, ''); if (/\n./s.test(t)) { e.preventDefault(); send((i.value + t).replace(/\n+$/, '').split('\n')); } };
      const f = h('form', {className: 'ask', onsubmit: e => { e.preventDefault(); send([i.value]); }}, i, h('button', {className: 'btn go', textContent: 'ส่งค่า'}));
      box.append(f, h('p', {className: 'tip', textContent: INPUT_HELP[l]}),
        typed.length ? h('button', {type: 'button', className: 'link tip', textContent: 'ไม่มีค่าแล้ว (จบข้อมูลเข้า)', onclick: () => { if (!busy) { live.eof = true; step(); } }}) : '');
    }
    if (r.out || typed.length || wait || r.status === 'ok') kids.push(box);
    if (r.status === 'tle' || r.status === 'ole') kids.push(h('div', {className: 'note bad'}, h('h3', {textContent: r.status === 'tle' ? 'เกินเวลา โปรแกรมทำงานไม่จบ' : 'พิมพ์ผลลัพธ์มากเกินไป'})));
    if (r.status === 're' || r.status === 'ce') kids.push(errorNote(r.status === 'ce' ? 'โค้ดยังแปลไม่ผ่าน' : 'โปรแกรมพังระหว่างรัน', r, true));
    const w = warnNote(r.log); if (w && !wait) kids.push(w);
    $('res').replaceChildren(...kids);
    if (wait) $('ask').focus();
  });
  return step();
}
async function copy() {
  const d = new Date(), rows = list.map((p, i) => `${i + 1}. ${p.title}: ${best[p.id] ? `${best[p.id].score} (${LANG[best[p.id].lang]})` : 'ยังไม่ส่ง'}`);
  const text = [`BoyTUGrader ${d.toLocaleDateString('th-TH')}`, `ชื่อ: ${DB.user?.name || $('name').value || '-'}`, ...(DB.user?.room ? [`ห้อง: ${DB.user.room.name}`] : []), ...rows, `รวม ${$('total').textContent}`].join('\n');
  let ok = false;
  try { await navigator.clipboard.writeText(text); ok = true; } catch {
    const t = h('textarea', {value: text}); document.body.append(t); t.select(); try { ok = document.execCommand('copy'); } catch {} t.remove();
  }
  $('copy').textContent = ok ? 'คัดลอกแล้ว' : 'คัดลอกไม่สำเร็จ'; setTimeout(() => $('copy').textContent = 'คัดลอกผลคะแนน', 2000);
}
let view = 'practice', cached = OFFLINE_FILE, started = false, touched = false, outdated = false;
// เมื่อเวอร์ชันใหม่พร้อม หน้านี้โหลดใหม่เองเฉพาะตอนที่ไม่มีอะไรหาย นอกนั้นแสดงปุ่มให้กดเอง
const codeSaved = () => !cur || store.get(codeKey(), START[lang]) === editor.get();
const nothingToLose = () => !touched || document.hidden && view === 'practice' && !DB.needsRoom && !$('dlg').open && !$('res').childElementCount && $('stdin').value === firstInput();
function update() {
  if (!outdated) return;
  if (started && !busy && codeSaved() && nothingToLose()) { outdated = false; return location.reload(); }
  $('update').hidden = false;
}
function followUpdates(sw) {
  let had = !!sw.controller, checked = Date.now();
  for (const t of ['pointerdown', 'keydown', 'input']) addEventListener(t, () => { touched = true; }, {capture: true, once: true});
  // ครั้งแรกที่เปิดเว็บก็เกิดเหตุการณ์นี้ แต่หน้าเป็นเวอร์ชันล่าสุดอยู่แล้ว
  sw.addEventListener('controllerchange', () => { if (had) { outdated = true; update(); } had = true; });
  sw.register('sw.js').then(reg => {
    // หน้าที่เปิดค้างไว้นานจะไม่ถามหาเวอร์ชันใหม่เอง
    const check = () => { if (navigator.onLine && Date.now() - checked > 10 * 60e3) { checked = Date.now(); reg.update().catch(() => {}); } };
    setInterval(check, 60e3);
    document.addEventListener('visibilitychange', () => { check(); update(); });
    return sw.ready;
  }).then(() => { cached = true; net(); }).catch(() => {});
  $('update').onclick = async () => {
    if (busy || UI.leave && !await UI.leave()) return;
    if (!codeSaved() && !await UI.dialog('เครื่องนี้บันทึกโค้ดไม่ได้', 'คัดลอกโค้ดเก็บไว้ก่อน เพราะโค้ดจะหายเมื่ออัปเดต', 'อัปเดตเลย')) return;
    UI.leave = null; location.reload();
  };
}
const net = () => $('net').textContent = DB.waiting() ? `รอส่งงาน ${DB.waiting()} รายการเมื่อมีเน็ต` : OFFLINE_FILE ? 'ใช้ได้โดยไม่ต้องต่อเน็ต' : cached ? (navigator.onLine ? 'ออนไลน์ และพร้อมใช้ตอนไม่มีเน็ต' : 'ออฟไลน์ ใช้งานได้ตามปกติ') : 'ออนไลน์';
addEventListener('online', net); addEventListener('offline', net);
if (!OFFLINE_FILE && 'serviceWorker' in navigator && location.protocol.startsWith('http'))
  followUpdates(navigator.serviceWorker);

$('name').value = store.get('name', ''); $('name').oninput = e => store.set('name', e.target.value);
$('free').onclick = () => pick(FREE);
$('send').onclick = submit; $('run').onclick = trial; $('copy').onclick = copy;
document.querySelectorAll('[data-lang]').forEach(b => b.onclick = () => setLang(b.dataset.lang));

const showView = () => { for (const n of ['practice', 'manage', 'rooms', 'scores']) $(n).hidden = DB.needsRoom || n !== view; $('join').hidden = !DB.needsRoom; };
UI.view = async v => {
  if (UI.leave && !await UI.leave()) return;
  if (busy) return;
  view = v; showView();
  document.querySelectorAll('[data-view]').forEach(b => b.setAttribute('aria-pressed', b.dataset.view === v));
  if (v === 'manage') Teacher.manage(); else if (v === 'rooms') Teacher.rooms(); else if (v === 'scores') Teacher.scores();
};
UI.fail = e => { $('notice').hidden = !e; $('notice').textContent = e ? `ทำรายการไม่สำเร็จ ${navigator.onLine ? '' : 'เพราะไม่มีเน็ต '}(${e.message || e})` : ''; };
document.querySelectorAll('[data-view]').forEach(b => b.onclick = () => UI.view(b.dataset.view));
$('login').onclick = () => DB.login().catch(UI.fail);
$('logout').onclick = async () => { if (!UI.leave || await UI.leave()) DB.logout(); };
$('who').onclick = async () => { const n = await UI.dialog('ชื่อที่ครูเห็น', 'ใช้ชื่อและนามสกุลจริง', 'บันทึก', DB.user.name); if (n) DB.rename(n).then(() => UI.fail(), UI.fail); };
$('joinf').onsubmit = async e => {
  e.preventDefault(); $('jok').disabled = true; $('jmsg').textContent = 'กำลังตรวจรหัส';
  try { await DB.joinRoom($('jcode').value); $('jmsg').textContent = $('jcode').value = ''; }
  catch (x) { $('jmsg').textContent = /bad_code/.test(x.message) ? 'ไม่พบห้องที่ใช้รหัสนี้ ตรวจตัวอักษรอีกครั้ง' : /has_room/.test(x.message) ? 'บัญชีนี้มีห้องแล้ว ให้รีเฟรชหน้า' : navigator.onLine ? 'เข้าห้องไม่สำเร็จ ลองอีกครั้ง' : 'ต้องต่อเน็ตเพื่อเข้าห้อง'; }
  $('jok').disabled = false;
};
// วาดใหม่เมื่อบัญชีหรือโจทย์เปลี่ยน โดยไม่แตะโค้ดที่กำลังพิมพ์ถ้าโจทย์ข้อเดิมยังเหมือนเดิม
function account() {
  const u = DB.user;
  $('guest').hidden = !!u; $('acct').hidden = !u; $('login').hidden = !!u || !DB.canLogin; $('views').hidden = !DB.teacher;
  if (u) $('who').textContent = (u.name || u.email) + (u.room ? ` (${u.room.name})` : '');
  net();
  showView();
  if (!DB.teacher && view !== 'practice') { UI.leave = null; UI.view('practice'); }
  const next = getProblems(), s = JSON.stringify([u?.id, next, DB.loadError]);
  best = store.get('best', {});
  if (s === stamp || busy) return drawList();
  const same = stamp && JSON.parse(stamp)[0] === u?.id, old = cur;
  stamp = s; list = next;
  const now = findProblem(same && old ? old.id : store.get('problem'));
  if (same && old && now && old.id === now.id) { cur = now; drawList(); drawProblem(); } else pick(now);
}
DB.onChange(account);
account(); setLang(lang); UI.view('practice');
DB.start().catch(UI.fail).finally(() => { started = true; update(); });
}
