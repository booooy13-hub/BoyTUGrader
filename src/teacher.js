// หน้าของครู: จัดการโจทย์ และดูคะแนน
const Teacher = (() => {
  const $ = id => document.getElementById(id), h = (...a) => UI.h(...a);
  const btn = (text, onclick, cls = 'btn') => h('button', {type: 'button', className: cls, textContent: text, onclick});
  const when = t => new Date(t).toLocaleString('th-TH', {dateStyle: 'medium', timeStyle: 'short'});
  // ทำงานกับฐานข้อมูลแล้วแสดงข้อผิดพลาดบนแถบแจ้งเตือน
  async function save(fn) {
    try { const r = await fn(); UI.fail(); return r ?? true; } catch (e) { UI.fail(e); scrollTo({top: 0}); return false; }
  }

  async function manage() {
    const list = DB.problems() || [];
    const move = async (i, d) => {
      const a = [...list]; [a[i], a[i + d]] = [a[i + d], a[i]];
      await save(async () => { for (const [n, p] of a.entries()) if (p.position !== n + 1) await DB.patchProblem(p.id, {position: n + 1}); await DB.refresh(); });
      manage();
    };
    $('manage').replaceChildren(
      h('div', {className: 'head'}, h('h2', {textContent: 'จัดการโจทย์'}), btn('เพิ่มโจทย์', () => edit(null, list), 'btn go')),
      list.length ? h('ul', {className: 'rows'}, ...list.map((p, i) => {
        const up = btn('ขึ้น', () => move(i, -1)), down = btn('ลง', () => move(i, 1));
        up.disabled = !i; down.disabled = i === list.length - 1;
        up.setAttribute('aria-label', `เลื่อน ${p.title} ขึ้น`); down.setAttribute('aria-label', `เลื่อน ${p.title} ลง`);
        return h('li', {}, h('div', {}, h('b', {textContent: `${i + 1}. ${p.title}`}), h('span', {textContent: `${p.published ? 'นักเรียนเห็นแล้ว' : 'ฉบับร่าง นักเรียนยังไม่เห็น'} มี ${p.samples.length + p.tests.length} เคส`})),
          h('div', {className: 'tools'}, up, down, btn('แก้ไข', () => edit(p, list)),
            btn(p.published ? 'ซ่อน' : 'เผยแพร่', async () => { await save(async () => { await DB.patchProblem(p.id, {published: !p.published}); await DB.refresh(); }); manage(); })));
      })) : h('p', {textContent: 'ยังไม่มีโจทย์ กด "เพิ่มโจทย์" เพื่อเริ่ม'}));
  }

  function edit(p, list) {
    let dirty = false;
    const cases = p ? [...p.samples.map(c => ({in: c[0], out: c[1], show: true})), ...p.tests.map(c => ({in: c[0], out: c[1], show: false}))] : [{in: '', out: '', show: true}, {in: '', out: '', show: false}];
    const field = (id, label, value, tag = 'textarea', props = {}) => h('label', {className: 'field'}, h('span', {textContent: label}), h(tag, {id, value, ...props}));
    const box = h('div', {className: 'cases'}), msg = h('p', {id: 'emsg', role: 'alert'});
    const area = (label, c, k) => h('label', {className: 'field'}, h('span', {textContent: label}), h('textarea', {value: c[k], spellcheck: false, oninput: e => { c[k] = e.target.value; }}));
    const draw = () => box.replaceChildren(...cases.map((c, i) => h('fieldset', {},
      h('legend', {textContent: `เคส ${i + 1}`}), h('div', {className: 'two'}, area('ข้อมูลเข้า', c, 'in'), area('คำตอบ', c, 'out')),
      h('div', {className: 'tools'}, h('label', {className: 'check'}, h('input', {type: 'checkbox', checked: c.show, onchange: e => { c.show = e.target.checked; }}), 'แสดงเป็นตัวอย่างให้นักเรียน'),
        btn('ลบเคส', () => { cases.splice(i, 1); dirty = true; draw(); }, 'link')))));
    const clean = s => s.replace(/\r/g, '').replace(/\s+$/, '');
    const form = h('form', {className: 'edit', oninput: () => { dirty = true; }, onsubmit: e => e.preventDefault()},
      h('div', {className: 'head'}, h('h2', {textContent: p ? `แก้ไข ${p.title}` : 'เพิ่มโจทย์'}), btn('กลับ', async () => { if (await UI.leave()) { UI.leave = null; manage(); } })),
      field('etitle', 'ชื่อโจทย์', p?.title ?? '', 'input', {maxLength: 150}),
      field('etext', 'คำอธิบายโจทย์', p?.text ?? ''),
      h('div', {className: 'two'}, field('einput', 'ข้อมูลเข้าคืออะไร', p?.input ?? ''), field('eoutput', 'ข้อมูลออกคืออะไร', p?.output ?? '')),
      h('div', {className: 'two'}, field('epy', 'เวลาสูงสุดต่อเคส Python (วินาที)', p?.time.python ?? 4, 'input', {type: 'number', min: 0.5, max: 30, step: 0.5}), field('ec', 'เวลาสูงสุดต่อเคส C (วินาที)', p?.time.c ?? 2, 'input', {type: 'number', min: 0.5, max: 30, step: 0.5})),
      h('h3', {textContent: 'เคสทดสอบ'}), box, btn('เพิ่มเคส', () => { cases.push({in: '', out: '', show: false}); dirty = true; draw(); box.lastChild.querySelector('textarea').focus(); }),
      h('details', {}, h('summary', {textContent: 'เติมคำตอบอัตโนมัติจากโค้ดเฉลย'}), h('div', {className: 'auto'},
        h('p', {textContent: 'วางโค้ดเฉลย ระบบจะรันกับข้อมูลเข้าของทุกเคสแล้วเติมช่องคำตอบให้ โค้ดนี้ไม่ถูกบันทึก'}),
        h('textarea', {id: 'esol', spellcheck: false, ariaLabel: 'โค้ดเฉลย'}),
        h('div', {className: 'tools'}, btn('รันด้วย Python', e => fill('python', e.target)), btn('รันด้วย C', e => fill('c', e.target))))),
      msg,
      h('div', {className: 'tools'}, btn('บันทึกและเผยแพร่', () => store(true), 'btn go'), btn('บันทึกเป็นฉบับร่าง', () => store(false)), p ? btn('ลบโจทย์', remove, 'link') : ''));

    async function fill(lang, b) {
      const code = $('esol').value;
      if (!code.trim()) { msg.textContent = 'วางโค้ดเฉลยก่อน'; return; }
      b.disabled = true; msg.textContent = 'กำลังรันโค้ดเฉลย';
      try {
        const time = {python: +$('epy').value || 4, c: +$('ec').value || 2};
        for (const [i, c] of cases.entries()) {
          const r = await Judge.trial({time}, lang, code, c.in);
          if (r.status !== 'ok') { msg.textContent = `เคส ${i + 1}: ${{ce: 'โค้ดเฉลยแปลไม่ผ่าน', tle: 'โค้ดเฉลยเกินเวลา', ole: 'โค้ดเฉลยพิมพ์มากเกินไป', re: 'โค้ดเฉลยพังระหว่างรัน'}[r.status]} ${r.error || ''}`; return; }
          c.out = clean(r.out); dirty = true;
        }
        draw(); msg.textContent = `เติมคำตอบแล้ว ${cases.length} เคส ตรวจดูก่อนบันทึก`;
      } catch (e) { msg.textContent = 'รันไม่สำเร็จ ' + e.message; } finally { b.disabled = false; }
    }
    async function store(published) {
      const v = {id: p?.id, position: p?.position ?? Math.max(0, ...list.map(x => x.position)) + 1, title: $('etitle').value.trim(), text: clean($('etext').value), input: clean($('einput').value), output: clean($('eoutput').value),
        time: {python: +$('epy').value, c: +$('ec').value}, published,
        samples: cases.filter(c => c.show).map(c => [clean(c.in), clean(c.out)]), tests: cases.filter(c => !c.show).map(c => [clean(c.in), clean(c.out)])};
      const blank = cases.findIndex(c => !clean(c.out));
      const bad = !v.title ? 'ใส่ชื่อโจทย์ก่อน' : !cases.length ? 'ต้องมีอย่างน้อย 1 เคส' : blank >= 0 ? `เคส ${blank + 1} ยังไม่มีคำตอบ` : !(v.time.python >= 0.5 && v.time.python <= 30 && v.time.c >= 0.5 && v.time.c <= 30) ? 'เวลาต่อเคสต้องอยู่ระหว่าง 0.5 ถึง 30 วินาที' : '';
      if (bad) { msg.textContent = bad; return; }
      msg.textContent = 'กำลังบันทึก';
      if (await save(async () => { await DB.saveProblem(v); await DB.refresh(); })) { UI.leave = null; manage(); } else msg.textContent = 'ยังไม่ได้บันทึก ข้อมูลที่กรอกยังอยู่';
    }
    async function remove() {
      if (!await UI.dialog(`ลบ ${p.title}`, 'คะแนนและโค้ดที่นักเรียนส่งในข้อนี้จะถูกลบด้วยและกู้คืนไม่ได้ ถ้าแค่ไม่อยากให้เห็น ให้ใช้ปุ่มซ่อน', 'ลบถาวร')) return;
      if (await save(async () => { await DB.deleteProblem(p.id); await DB.refresh(); })) { UI.leave = null; manage(); }
    }
    UI.leave = async () => !dirty || !!await UI.dialog('ยังไม่ได้บันทึก', 'ถ้าออกตอนนี้ สิ่งที่แก้ไว้จะหาย', 'ออกโดยไม่บันทึก') && !(UI.leave = null);
    draw(); $('manage').replaceChildren(form); scrollTo({top: 0});
  }
  addEventListener('beforeunload', e => { if (UI.leave && document.querySelector('.edit')) e.preventDefault(); });

  async function rooms() {
    $('rooms').replaceChildren(h('h2', {textContent: 'ห้องเรียน'}), h('p', {textContent: 'กำลังโหลด'}));
    const list = await save(() => DB.rooms());
    const act = async fn => { if (await save(fn)) rooms(); };
    const add = async () => { const name = await UI.dialog('สร้างห้อง', 'ระบบจะสร้างรหัสห้องให้อัตโนมัติ', 'สร้าง', ''); if (name) act(() => DB.saveRoom({name, newCode: true})); };
    $('rooms').replaceChildren(
      h('div', {className: 'head'}, h('h2', {textContent: 'ห้องเรียน'}), list ? btn('สร้างห้อง', add, 'btn go') : btn('ลองใหม่', rooms)),
      h('p', {textContent: 'ให้นักเรียนล็อกอิน แล้วใส่รหัสของห้องตัวเองครั้งเดียว ถ้าเข้าผิดห้อง ย้ายได้ที่หน้าคะแนนนักเรียน'}),
      !list ? '' : list.length ? h('ul', {className: 'rows'}, ...list.map(r => h('li', {}, h('div', {}, h('b', {textContent: r.name}), h('span', {textContent: `นักเรียน ${r.profiles[0]?.count ?? 0} คน`})),
        h('code', {className: 'code', textContent: r.code}),
        h('div', {className: 'tools'}, btn('คัดลอกรหัส', async e => { const b = e.target; try { await navigator.clipboard.writeText(r.code); b.textContent = 'คัดลอกแล้ว'; } catch { b.textContent = 'คัดลอกไม่สำเร็จ'; } }),
          btn('แก้ชื่อ', async () => { const name = await UI.dialog('แก้ชื่อห้อง', '', 'บันทึก', r.name); if (name) act(() => DB.saveRoom({id: r.id, name})); }),
          btn('เปลี่ยนรหัส', async () => { if (await UI.dialog(`เปลี่ยนรหัสของ ${r.name}`, 'รหัสเดิมจะใช้เข้าห้องไม่ได้อีก คนที่อยู่ในห้องแล้วไม่กระทบ', 'เปลี่ยนรหัส')) act(() => DB.saveRoom({id: r.id, newCode: true})); }),
          btn('ลบห้อง', async () => { if (await UI.dialog(`ลบห้อง ${r.name}`, 'นักเรียนในห้องจะกลายเป็นยังไม่มีห้องและต้องใส่รหัสใหม่ บัญชีและคะแนนไม่ถูกลบ', 'ลบห้อง')) act(() => DB.deleteRoom(r.id)); }, 'link')))))
        : h('p', {textContent: 'ยังไม่มีห้อง กด "สร้างห้อง" เพื่อเริ่ม'}));
  }

  let room = 'all';
  async function scores() {
    $('scores').replaceChildren(h('h2', {textContent: 'คะแนนนักเรียน'}), h('p', {textContent: 'กำลังโหลด'}));
    const d = await save(() => DB.scoreboard());
    if (!d) return $('scores').replaceChildren(h('h2', {textContent: 'คะแนนนักเรียน'}), btn('ลองใหม่', scores));
    const problems = DB.problems() || [], of = {};
    for (const b of d.best) (of[b.user_id] ??= {})[b.problem_id] = b;
    if (room !== 'all' && room !== 'none' && !d.rooms.some(r => r.id === room)) room = 'all';
    const students = d.students.filter(s => room === 'all' || (room === 'none' ? !s.room_id : s.room_id === room));
    const roomName = id => d.rooms.find(r => r.id === id)?.name || 'ยังไม่มีห้อง';
    const options = (list, value) => list.map(([v, t]) => h('option', {value: v, textContent: t, selected: v === value}));
    const pick = h('select', {id: 'roomf', onchange: e => { room = e.target.value; scores(); }}, ...options([['all', 'ทุกห้อง'], ...d.rooms.map(r => [r.id, r.name]), ['none', 'ยังไม่มีห้อง']], room));
    const mover = s => {
      const e = h('select', {ariaLabel: `ห้องของ ${name(s)}`, onchange: async () => { await save(() => DB.moveStudent(s.id, e.value || null)); scores(); }}, ...options([['', 'ยังไม่มีห้อง'], ...d.rooms.map(r => [r.id, r.name])], s.room_id || ''));
      return e;
    };
    const total = s => problems.reduce((n, p) => n + (of[s.id]?.[p.id]?.score || 0), 0);
    const name = s => s.full_name || s.email, detail = h('div', {id: 'detail'});
    const show = async (s, p) => {
      const rows = await save(() => DB.history(s.id, p.id));
      if (!rows) return;
      detail.replaceChildren(h('h3', {textContent: `${name(s)}: ${p.title}`}), ...rows.map((r, i) => h('details', {open: !i}, h('summary', {textContent: `${r.score} คะแนน ผ่าน ${r.passed}/${r.total} ภาษา ${r.lang === 'c' ? 'C' : 'Python'} ส่งเมื่อ ${when(r.submitted_at)}`}), h('pre', {textContent: r.code}))));
      detail.scrollIntoView({block: 'nearest'});
    };
    const drop = async s => {
      if (await UI.dialog(`ลบบัญชี ${name(s)}`, 'คะแนนและโค้ดทั้งหมดของคนนี้จะถูกลบและกู้คืนไม่ได้', 'ลบถาวร') && await save(() => DB.deleteStudent(s.id))) scores();
    };
    const csv = () => {
      const cell = v => { const s = String(v ?? ''); return '"' + (/^[=+\-@\t\r]/.test(s) ? "'" + s : s).replace(/"/g, '""') + '"'; };
      const lines = [['ห้อง', 'ชื่อ', 'อีเมล', ...problems.map(p => p.title), 'รวม'], ...students.map(s => [roomName(s.room_id), name(s), s.email, ...problems.map(p => of[s.id]?.[p.id]?.score ?? ''), total(s)])];
      const url = URL.createObjectURL(new Blob(['\ufeff' + lines.map(l => l.map(cell).join(',')).join('\r\n')], {type: 'text/csv'}));
      h('a', {href: url, download: `คะแนน BoyTUGrader ${room === 'all' ? 'ทุกห้อง' : roomName(room)}.csv`.replace(/[\\/:*?"<>|]/g, '-')}).click(); setTimeout(() => URL.revokeObjectURL(url), 5000);
    };
    $('scores').replaceChildren(
      h('div', {className: 'head'}, h('h2', {textContent: 'คะแนนนักเรียน'}), h('div', {className: 'tools'}, h('label', {className: 'pick'}, 'ห้อง', pick), btn('โหลดใหม่', scores), btn('ดาวน์โหลดเป็น CSV', csv))),
      students.length ? h('div', {className: 'scroll'}, h('table', {}, h('thead', {}, h('tr', {}, ...['ชื่อ', 'ห้อง', ...problems.map(p => p.title), 'รวม', ''].map(t => h('th', {textContent: t, scope: 'col'})))),
        h('tbody', {}, ...students.map(s => h('tr', {}, h('th', {scope: 'row'}, name(s), h('small', {textContent: s.email})), h('td', {}, mover(s)),
          ...problems.map(p => { const b = of[s.id]?.[p.id]; return h('td', {}, b ? Object.assign(btn(b.score, () => show(s, p), 'cell' + (b.score === 100 ? ' full' : '')), {title: `ส่ง ${b.attempts} ครั้ง ดูโค้ด`}) : '–'); }),
          h('td', {}, h('b', {textContent: total(s)})), h('td', {}, btn('ลบ', () => drop(s), 'link'))))))) : h('p', {textContent: room === 'all' ? 'ยังไม่มีนักเรียนเข้าสู่ระบบ' : 'ไม่มีนักเรียนในกลุ่มนี้'}),
      detail);
  }
  return {manage, rooms, scores};
})();
