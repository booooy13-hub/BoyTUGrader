// บัญชี โจทย์ และคะแนนใน Supabase: เก็บสำเนาไว้ในเครื่องเพื่อใช้ตอนไม่มีเน็ต
import {createClient} from '@supabase/supabase-js';
const {url, key} = globalThis.SUPABASE;
// ไฟล์ออฟไลน์ (file://) รับการส่งกลับจาก Google ไม่ได้ จึงใช้แบบไม่ล็อกอินเท่านั้น
const enabled = !!(url && key) && location.protocol.startsWith('http');
const ROOT = 'boytugrader:';
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(ROOT + k)) ?? d; } catch { return d; } };
const write = (k, v) => { try { v === null ? localStorage.removeItem(ROOT + k) : localStorage.setItem(ROOT + k, JSON.stringify(v)); return true; } catch { return false; } };
const client = enabled ? createClient(url, key, {auth: {flowType: 'pkce', storageKey: ROOT + 'auth'}}) : null;

let user = enabled ? read('user', null) : null, listeners = [], syncing = null, loadError = '', ready = false;
const mine = k => `u:${user.id}:${k}`;
const changed = () => listeners.forEach(f => f());
const uuid = () => crypto.randomUUID();
// ดึงทุกแถวทีละ 1000 เพราะ Supabase จำกัดจำนวนแถวต่อครั้ง
async function all(make) {
  const out = [];
  for (let from = 0; ; from += 1000) {
    const {data, error} = await make().range(from, from + 999);
    if (error) throw error;
    out.push(...data);
    if (data.length < 1000) return out;
  }
}
const must = r => { if (r.error) throw r.error; return r.data; };
const toLocal = r => ({id: r.id, position: r.position, title: r.title, text: r.body, input: r.input, output: r.output, samples: r.samples, tests: r.tests, time: {python: r.time_python, c: r.time_c}, published: r.published});

async function refresh() {
  const {data: {session}} = await client.auth.getSession();
  if (!session) return;
  const id = session.user.id;
  try {
    const p = must(await client.from('profiles').select('id, full_name, email, role, room:rooms(id, name)').eq('id', id).maybeSingle());
    if (!p) { await logout(); return; } // ครูลบบัญชีนี้แล้ว
    user = {id, name: p.full_name, email: p.email, role: p.role, room: p.room}; write('user', user);
    changed();
    const problems = (await all(() => client.from('problems').select('*').order('position').order('id'))).map(toLocal);
    write(mine('problems'), problems);
    const best = {...read(mine('best'), {})};
    for (const b of await all(() => client.from('best_scores').select('problem_id, score, lang, submitted_at').eq('user_id', id).order('problem_id')))
      if (!best[b.problem_id] || b.score > best[b.problem_id].score) best[b.problem_id] = {score: b.score, lang: b.lang, at: Date.parse(b.submitted_at)};
    write(mine('best'), best);
    loadError = '';
  } catch (e) { loadError = navigator.onLine ? 'โหลดข้อมูลจากฐานข้อมูลไม่สำเร็จ' : 'ยังไม่เคยโหลดโจทย์ในเครื่องนี้ ต่อเน็ตแล้วเปิดใหม่'; }
  changed();
  await sync();
}
function sync() {
  if (!client || !user || !read(mine('queue'), []).length) return Promise.resolve();
  return syncing ??= (async () => {
    const qk = mine('queue'), uid = user.id;
    const {data: {session}} = await client.auth.getSession();
    if (session?.user.id !== uid) return;
    for (const item of read(qk, [])) {
      // ส่งซ้ำได้โดยไม่เกิดรายการซ้ำ เพราะ id สร้างจากเครื่องนักเรียน
      const {error, status} = await client.from('submissions').insert(item);
      if (error && error.code !== '23505' && !/^(23|22)/.test(error.code || '')) break; // เน็ตหลุดหรือเซิร์ฟเวอร์ไม่พร้อม เก็บไว้ส่งใหม่
      if (error && error.code !== '23505') console.warn('ส่งงานไม่ได้', status, error.message);
      write(qk, read(qk, []).filter(x => x.id !== item.id));
      changed();
    }
  })().catch(() => {}).finally(() => { syncing = null; });
}
async function logout() {
  await client.auth.signOut({scope: 'local'}).catch(() => {});
  user = null; write('user', null); changed();
}

globalThis.DB = {
  enabled, onChange: f => listeners.push(f), client,
  get user() { return user; },
  get teacher() { return user?.role === 'teacher'; },
  // นักเรียนที่ล็อกอินแล้วแต่ยังไม่ได้ใส่รหัสห้อง
  get needsRoom() { return !!user && user.role !== 'teacher' && !user.room; },
  // แสดงปุ่มล็อกอินเมื่อเปิดผู้ให้บริการ Google ใน Supabase แล้วเท่านั้น
  get canLogin() { return ready; },
  get loadError() { return loadError; },
  // โจทย์จากฐานข้อมูลที่เก็บในเครื่อง, null คือยังไม่เคยโหลด
  problems: () => user ? read(mine('problems'), null) : null,
  prefix: () => user ? mine('') : '',
  waiting: () => user ? read(mine('queue'), []).length : 0,
  async start() {
    if (!client) return;
    client.auth.onAuthStateChange((event, session) => {
      // เรียก Supabase ต่อใน callback นี้ตรง ๆ ไม่ได้ จึงเลื่อนไปทำทีหลัง
      if (event === 'SIGNED_IN' && session.user.id !== user?.id) setTimeout(refresh, 0);
      if (event === 'SIGNED_OUT' && user && navigator.onLine) { user = null; write('user', null); changed(); }
    });
    addEventListener('online', () => refresh());
    setInterval(sync, 60000);
    fetch(url + '/auth/v1/settings', {headers: {apikey: key}}).then(r => r.json()).then(s => { ready = !!s.external?.google; changed(); }).catch(() => {});
    await refresh();
  },
  refresh, logout,
  async login() {
    must(await client.auth.signInWithOAuth({provider: 'google', options: {redirectTo: location.origin + location.pathname, queryParams: {prompt: 'select_account'}}}));
  },
  async rename(name) {
    must(await client.from('profiles').update({full_name: name}).eq('id', user.id));
    user = {...user, name}; write('user', user); changed();
  },
  async joinRoom(code) {
    must(await client.rpc('join_room', {room_code: code}));
    await refresh();
  },
  submit(s) {
    const item = {id: uuid(), submitted_at: new Date().toISOString(), ...s};
    const ok = write(mine('queue'), [...read(mine('queue'), []), item]);
    changed(); sync();
    return ok;
  },
  // ส่วนของครู
  saveProblem: async p => must(await client.from('problems').upsert({...(p.id ? {id: p.id} : {}), position: p.position, title: p.title, body: p.text, input: p.input, output: p.output, samples: p.samples, tests: p.tests, time_python: p.time.python, time_c: p.time.c, published: p.published, updated_at: new Date().toISOString()}).select().single()),
  patchProblem: async (id, v) => must(await client.from('problems').update(v).eq('id', id)),
  deleteProblem: async id => must(await client.from('problems').delete().eq('id', id)),
  deleteStudent: async id => must(await client.rpc('delete_student', {student: id})),
  rooms: () => all(() => client.from('rooms').select('id, name, code, profiles(count)').order('name').order('id')),
  // ไม่มีตัวที่อ่านสับสน เช่น 0 กับ O หรือ 1 กับ I
  async saveRoom(room) {
    for (let i = 0; ; i++) {
      const code = Array.from(crypto.getRandomValues(new Uint8Array(6)), b => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[b % 31]).join('');
      const v = {...(room.name != null && {name: room.name}), ...(room.newCode && {code})};
      const r = await (room.id ? client.from('rooms').update(v).eq('id', room.id) : client.from('rooms').insert(v));
      if (r.error?.code === '23505' && i < 5) continue;
      return must(r);
    }
  },
  deleteRoom: async id => must(await client.from('rooms').delete().eq('id', id)),
  moveStudent: async (id, room) => must(await client.rpc('move_student', {student: id, room})),
  async scoreboard() {
    const [students, best, rooms] = await Promise.all([
      all(() => client.from('profiles').select('id, full_name, email, room_id').eq('role', 'student').order('full_name').order('id')),
      all(() => client.from('best_scores').select('*').order('user_id').order('problem_id')), DB.rooms()]);
    return {students, best, rooms};
  },
  history: async (uid, pid) => must(await client.from('submissions').select('id, lang, code, score, passed, total, submitted_at').eq('user_id', uid).eq('problem_id', pid).order('submitted_at', {ascending: false}).limit(30)),
};
