// ทดสอบกับ Supabase ในเครื่อง: bash tests/supabase-up.sh แล้ว node tests/supabase.mjs
import {createClient} from '@supabase/supabase-js';
import {chromium} from 'playwright-core';
import {execFileSync} from 'node:child_process';
import http from 'node:http'; import {readFile} from 'node:fs/promises'; import {createHash,createHmac, randomUUID} from 'node:crypto';
const b64=o=>Buffer.from(JSON.stringify(o)).toString('base64url'),SEC='super-secret-jwt-token-with-at-least-32-characters';
const h=b64({alg:'HS256',typ:'JWT'})+'.'+b64({role:'anon',exp:4e9}),KEY=h+'.'+createHmac('sha256',SEC).update(h).digest('base64url'),URL_='http://localhost:8200';
const T={html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',css:'text/css'};let up=true;
// ใช้ฐานข้อมูลจำลองแทนของจริง จึงต้องแก้ค่าตรวจไฟล์ใน sw.js ให้ตรงกันด้วย
const sha=b=>createHash('sha256').update(b).digest('hex'),local=b=>String(b).replace(/globalThis.SUPABASE=\{.*?\}/,()=>`globalThis.SUPABASE=${JSON.stringify({url:URL_,key:KEY})}`);
http.createServer(async(q,r)=>{
 const m=/^\/(auth|rest)\/v1(\/.*)/.exec(q.url);
 if(m&&m[2]==='/settings'){r.writeHead(200,{'content-type':'application/json'});return r.end('{"external":{"google":true}}')}
 if(m){const cors={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*'};if(q.method==='OPTIONS'){r.writeHead(204,cors);return r.end()}
  const x=http.request({port:m[1]==='auth'?9999:3000,host:'127.0.0.1',path:m[2],method:q.method,headers:{...q.headers,host:'localhost'}},y=>{r.writeHead(y.statusCode,y.headers);y.pipe(r)});x.on('error',()=>{r.writeHead(502);r.end()});return q.pipe(x)}
 try{const p=q.url.split('?')[0].replace(/^\/$/,'/index.html');let b=await readFile('docs'+p);if(p==='/config.js')b=local(b);if(p==='/sw.js'){const c=await readFile('docs/config.js');b=String(b).replace(sha(c),sha(local(c)))}r.writeHead(200,{'content-type':T[p.split('.').pop()]||'application/octet-stream'});r.end(b)}catch{r.writeHead(404);r.end()}
}).listen(8200);
let bad=0;const ok=(n,c,x='')=>{if(!c)bad++;console.log(c?'ok  ':'FAIL',n,c?'':JSON.stringify(x))};
const run='t'+Date.now(),mk=async(n,name)=>{const c=createClient(URL_,KEY,{auth:{persistSession:false}});const {data,error}=await c.auth.signUp({email:`${run}${n}@school.ac.th`,password:'Passw0rd!x',options:{data:{full_name:name,role:'teacher'}}});if(error)throw error;return Object.assign(c,{id:data.user.id,email:data.user.email})};
const T1=await mk('t','ครูบอย'),A=await mk('a','=SUM(1)เด็กชายเอ'),B=await mk('b','เด็กหญิงบี');
const sql=s=>execFileSync('docker',['exec','-e','PGPASSWORD=pw','sdb','psql','-U','postgres','-h','127.0.0.1','-Atc',s,'postgres']).toString().trim();
sql(`update public.profiles set role='teacher' where id='${T1.id}'`);
const sub=(o={})=>({id:randomUUID(),problem_id:'01_sum',lang:'c',code:'x',passed:8,total:8,score:100,submitted_at:new Date().toISOString(),...o});
sql(`delete from public.problems where id !~ '^[0-9]{2}_'; delete from public.rooms; delete from auth.users where email like 't%@school.ac.th' and email not like '${run}%'`);
let r;
r=await A.from('profiles').select('*');ok('student sees only self, role forced to student',r.data?.length===1&&r.data[0].role==='student',r);
r=await A.from('profiles').update({role:'teacher'}).eq('id',A.id);ok('student cannot self-promote',r.error?.code==='42501',r);
r=await A.from('profiles').update({full_name:'x'}).eq('id',B.id).select();ok('student cannot rename others',!r.error&&r.data.length===0,r);
r=await A.from('problems').insert({title:'x'});ok('student cannot add problem',!!r.error,r);
r=await A.from('problems').update({title:'x'}).eq('id','01_sum').select();ok('student cannot edit problem',!!r.error||r.data.length===0,r);
r=await A.from('problems').delete().eq('id','01_sum').select();ok('student cannot delete problem',!!r.error||r.data.length===0,r);
r=await A.from('submissions').insert({...sub(),user_id:B.id});ok('student cannot submit as other',!!r.error,r);
r=await A.from('problems').select('id');ok('no problems before joining a room',r.data?.length===0,r);
r=await A.from('submissions').insert(sub());ok('no submitting before joining a room',!!r.error,r);
r=await A.from('rooms').insert({name:'x',code:'AAAAAA'});ok('student cannot create room',!!r.error,r);
r=await T1.from('rooms').insert([{name:'ม.4/1',code:'ROOMAA'},{name:'ม.4/2',code:'ROOMBB'}]).select();ok('teacher creates rooms',r.data?.length===2,r);const [R1,R2]=r.data;
r=await A.from('rooms').select('*');ok('student cannot list codes',r.data?.length===0,r);
r=await A.rpc('join_room',{room_code:'NOPE22'});ok('wrong code refused',r.error?.message==='bad_code',r);
r=await A.from('profiles').update({room_id:R1.id}).eq('id',A.id);ok('student cannot set room directly',!!r.error,r);
r=await B.rpc('join_room',{room_code:' roombb '});ok('join ignores case and spaces',r.data==='ม.4/2',r);
r=await B.rpc('join_room',{room_code:'ROOMAA'});ok('student cannot change room',r.error?.message==='has_room',r);
r=await B.rpc('move_student',{student:B.id,room:R1.id});ok('student cannot move self',!!r.error,r);
r=await B.from('rooms').select('name');ok('student sees only own room',r.data?.length===1&&r.data[0].name==='ม.4/2',r);
r=await B.from('submissions').insert(sub({score:50,passed:4}));ok('student submits',!r.error,r);
r=await A.from('submissions').select('*');ok('student cannot read others work',r.data?.length===0,r);
r=await A.from('best_scores').select('*');ok('view respects RLS',r.data?.length===0,r);
r=await A.rpc('delete_student',{student:B.id});ok('student cannot delete account',!!r.error,r);
r=await A.from('submissions').insert(sub({score:900}));ok('score range enforced',!!r.error,r);
const anon=createClient(URL_,KEY);for(const t of ['profiles','problems','submissions','best_scores']){r=await anon.from(t).select('*');ok('anon blocked: '+t,!!r.error,r)}
r=await T1.rpc('delete_student',{student:T1.id});ok('teacher account not deletable',sql(`select count(*) from public.profiles where id='${T1.id}'`)==='1',r);

const br=await chromium.launch({env:{...process.env,LANG:'C.UTF-8',LC_ALL:'C.UTF-8'},executablePath:process.env.CHROME||'/usr/bin/google-chrome',args:['--no-sandbox','--proxy-server=direct://']});
const open=async()=>{const cx=await br.newContext({viewport:{width:1280,height:900},acceptDownloads:true}),p=await cx.newPage();p.on('pageerror',e=>ok('page error',false,e.message));await p.goto(URL_);return [cx,p]};
const login=(p,e)=>p.evaluate(e=>DB.client.auth.signInWithPassword({email:e,password:'Passw0rd!x'}).then(r=>r.error?.message),e);
const code=(p,s)=>p.evaluate(s=>{const c=document.querySelector('.cm-content');c.focus();document.execCommand('selectAll');const d=new DataTransfer();d.setData('text/plain',s);c.dispatchEvent(new ClipboardEvent('paste',{clipboardData:d,bubbles:true,cancelable:true}))},s);
const send=async(p,s)=>{await code(p,s);await p.click('#send');await p.waitForFunction(()=>!document.getElementById('send').disabled,null,{timeout:60000})};
const until=(p,f,a)=>p.waitForFunction(f,a,{timeout:20000});
const [tc,t]=await open();
await until(t,()=>!document.getElementById('login').hidden);
ok('guest sees login button and all problems',await t.isVisible('#login')&&await t.locator('#list button').count()===53);
await login(t,T1.email);await until(t,()=>DB.teacher&&DB.problems());ok('teacher tabs shown',await t.isVisible('#views'));
await t.click('[data-view=manage]');await t.click('text=เพิ่มโจทย์');
await t.click('text=บันทึกและเผยแพร่');ok('empty form rejected',(await t.textContent('#emsg')).includes('ชื่อโจทย์'));
await t.fill('#etitle','คูณเลข <b>'+run);await t.fill('#etext','รับเลข 2 จำนวน แสดงผลคูณ');
const ins=t.locator('.cases fieldset');await ins.nth(0).locator('textarea').first().fill('2\n3');await ins.nth(1).locator('textarea').first().fill('4\n-5');
await t.click('text=เติมคำตอบอัตโนมัติ');await t.fill('#esol','print(int(input())*int(input()))');await t.click('text=รันด้วย Python');
await until(t,()=>document.getElementById('emsg').textContent.includes('เติมคำตอบแล้ว'));
ok('answers filled from solution',await ins.nth(1).locator('textarea').nth(1).inputValue()==='-20');
await t.screenshot({path:'shot-edit.png',fullPage:true});
await t.click('[data-view=scores]');ok('unsaved warning',await t.isVisible('#dlg'));await t.click('#dlg >> text=ยกเลิก');
await t.click('text=บันทึกเป็นฉบับร่าง');await until(t,()=>document.querySelectorAll('#manage li').length>=4);
const [sc,s]=await open();
await login(s,A.email);await until(s,()=>!document.getElementById('join').hidden);ok('asked for room code after login',!await s.isVisible('#practice'));
await s.screenshot({path:'shot-join.png'});
await s.fill('#jcode','zzzzzz');await s.click('#jok');await until(s,()=>document.getElementById('jmsg').textContent.includes('ไม่พบห้อง'));
await s.fill('#jcode','rooma a');await s.click('#jok');await until(s,()=>DB.user.room&&DB.problems()?.length===53&&document.getElementById('join').hidden);ok('joined, room shown',(await s.textContent('#who')).includes('ม.4/1'));
await until(s,()=>document.querySelectorAll('#list button').length>0);ok('draft hidden from student',await s.locator('#list button').count()===53,await s.innerText('#list'));ok('student has no teacher tabs',!await s.isVisible('#views'));
await t.locator('#manage li').last().locator('text=เผยแพร่').click();await until(t,()=>document.querySelector('#manage li:last-child').textContent.includes('นักเรียนเห็นแล้ว'));
await t.locator('#manage li').last().locator('text=ขึ้น').click();await until(t,()=>document.querySelector('#manage li:last-child').textContent.includes('สูงสุด'));ok('reorder',true);
await t.screenshot({path:'shot-manage.png'});
await s.reload();await until(s,()=>document.querySelectorAll('#list button').length===54);ok('published problem reaches student',true);
await s.locator('#list button',{hasText:'คูณเลข'}).click();await send(s,'print(int(input())*int(input()))');
await until(s,()=>DB.waiting()===0);ok('online submit saved',sql(`select count(*),max(score) from public.submissions where user_id='${A.id}'`)==='1|100');
await until(s,()=>document.getElementById('net').textContent.includes('พร้อมใช้ตอน'));
await sc.setOffline(true);await s.reload();await until(s,()=>document.querySelectorAll('#list button').length===54);ok('offline reload keeps login and problems',(await s.textContent('#who')).includes('เด็กชายเอ'));
await s.locator('#list button').first().click();await send(s,'print(int(input())+int(input()))');ok('offline submit queued',(await s.textContent('#net')).includes('รอส่งงาน 1'),await s.textContent('#net'));
await s.reload();await sc.setOffline(false);await until(s,()=>DB.waiting()===0);ok('queue sent when online',sql(`select count(*) from public.submissions where user_id='${A.id}'`)==='2');
await s.screenshot({path:'shot-student.png'});
await s.click('#logout');await until(s,()=>!DB.user);ok('logout hides account scores',(await s.textContent('#total')).startsWith('0/'));
await login(s,B.email);await until(s,()=>DB.user&&DB.problems()&&document.getElementById('total').textContent.startsWith('50/'));ok('second user on same machine gets own score from database',true);
await t.click('[data-view=scores]');await until(t,()=>document.querySelectorAll('#scores tbody tr').length>=2);
await t.selectOption('#roomf',{label:'ม.4/2'});await until(t,()=>{const b=document.querySelector('#scores tbody');return b&&b.rows.length===1&&b.textContent.includes('เด็กหญิงบี')});ok('scores filtered by room',true);
{const [d]=await Promise.all([t.waitForEvent('download'),t.click('text=ดาวน์โหลดเป็น CSV')]);const c=await readFile(await d.path(),'utf8');ok('csv only that room',d.suggestedFilename()==='คะแนน BoyTUGrader ม.4-2.csv',d.suggestedFilename());ok('csv rows',c.split('\r\n').length===2&&c.includes('ม.4/2'),c)}
await t.locator('#scores tbody select').selectOption({label:'ม.4/1'});await until(t,()=>document.querySelector('#scores')?.textContent.includes('ไม่มีนักเรียนในกลุ่มนี้'));ok('teacher moves student',sql(`select room_id from public.profiles where id='${B.id}'`)===R1.id);
await t.selectOption('#roomf','all');await until(t,()=>document.querySelectorAll('#scores tbody tr').length===2);
const row=t.locator('#scores tbody tr',{hasText:'เด็กชายเอ'});ok('scoreboard total',(await row.innerText()).includes('200'),await row.innerText());
await row.locator('.cell').first().click();await until(t,()=>document.querySelector('#detail pre'));ok('teacher sees code',(await t.textContent('#detail pre')).includes('int(input())'));
await t.screenshot({path:'shot-scores.png'});
const [dl]=await Promise.all([t.waitForEvent('download'),t.click('text=ดาวน์โหลดเป็น CSV')]);const csv=await readFile(await dl.path(),'utf8');ok('csv safe for Excel',csv.startsWith('\ufeff')&&csv.includes(`"'=SUM(1)`),csv.slice(0,300));
await row.locator('text=ลบ').click();await t.click('#dlgok');await until(t,()=>document.querySelector('#scores tbody')?.textContent.includes('เด็กชายเอ')===false);ok('teacher deletes student',sql(`select count(*) from auth.users where id='${A.id}'`)==='0');
await t.click('[data-view=rooms]');await until(t,()=>document.querySelectorAll('#rooms li').length===2);
await t.click('text=สร้างห้อง');await t.fill('#dlgi','ม.5/1');await t.click('#dlgok');await until(t,()=>document.querySelectorAll('#rooms li').length===3);ok('room gets a code',/^[A-Z2-9]{6}$/.test(await t.locator('#rooms li').last().locator('.code').textContent()));
const c0=await t.locator('#rooms li').first().locator('.code').textContent();await t.locator('#rooms li').first().locator('text=เปลี่ยนรหัส').click();await t.click('#dlgok');await until(t,c=>{const e=document.querySelector('#rooms li .code');return e&&e.textContent!==c},c0);ok('code changed',true);
await t.screenshot({path:'shot-rooms.png'});
await t.locator('#rooms li').first().locator('text=ลบห้อง').click();await t.click('#dlgok');await until(t,()=>document.querySelectorAll('#rooms li').length===2);ok('deleting room keeps student and scores',sql(`select count(*) from public.profiles p join public.submissions s on s.user_id=p.id where p.id='${B.id}' and p.room_id is null`)==='1');
await t.click('[data-view=scores]');await until(t,()=>document.querySelector('#scores tbody'));
await t.setViewportSize({width:380,height:800});ok('no sideways scroll on phone',await t.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
await br.close();sql(`delete from public.problems where title like '%${run}'`);console.log(bad?bad+' FAILED':'ALL OK');process.exit(bad?1:0);
