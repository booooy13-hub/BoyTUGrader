// ตรวจเฉลยทุกข้อด้วยตัวตรวจจริงในเบราว์เซอร์: node tests/problems.mjs <โฟลเดอร์ที่มีไฟล์ <id>.py และ <id>.c>
// เฉลยไม่ได้อยู่ใน repo เพราะเป็นสาธารณะ
import {chromium} from 'playwright-core';
import {existsSync, readFileSync} from 'node:fs';
import {resolve} from 'node:path';
const dir = process.argv[2];
const b = await chromium.launch({executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox']});
const p = await b.newPage();
await p.goto('file://' + resolve('dist/BoyTUGrader.html'));
let bad = 0, done = 0, slow = {};
for (const id of await p.evaluate(() => PROBLEMS.map(x => x.id))) for (const [lang, ext] of [['python', 'py'], ['c', 'c']]) {
  const f = `${dir}/${id}.${ext}`;
  if (!existsSync(f)) { console.log('ไม่มีเฉลย', f); continue; }
  const g = await p.evaluate(([id, lang, code]) => Judge.grade(PROBLEMS.find(x => x.id === id), lang, code, () => {}), [id, lang, readFileSync(f, 'utf8')]);
  done++;
  const ms = Math.max(0, ...g.cases.map(c => c.ms || 0));
  if (ms > (slow[lang]?.ms || 0)) slow[lang] = {id, ms: Math.round(ms)};
  if (g.score !== 100) { bad++; console.log(id, lang, g.score, g.error || g.cases.map(c => c.status).join(' ')); }
}
console.log(`ตรวจ ${done} เฉลย ไม่ผ่าน ${bad} ช้าที่สุด`, slow);
await b.close(); process.exit(bad ? 1 : 0);
