import {chromium} from 'playwright-core';
import http from 'node:http'; import {readFile} from 'node:fs/promises'; import {resolve} from 'node:path';
const mode=process.argv[2]; const T={html:'text/html',js:'text/javascript',css:'text/css'};
const srv=http.createServer(async(q,r)=>{try{const p=q.url==='/'?'/index.html':q.url;const b=await readFile('docs'+p);r.writeHead(200,{'content-type':T[p.split('.').pop()]||'application/octet-stream'});r.end(b)}catch{r.writeHead(404);r.end()}}).listen({web:8123,file:8124,py:8125}[mode]);
const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox','--proxy-server=direct://']});
const cx=await b.newContext({viewport:{width:1360,height:860}});const p=await cx.newPage();
p.on('pageerror',e=>console.log('PAGEERR',e.message));p.on('console',m=>m.type()==='error'&&console.log('CONSOLE',m.text()));
if(mode!=='web')await cx.setOffline(true);
let t0=Date.now();
await p.goto(mode!=='web'?'file://'+resolve('dist/BoyTUGrader.html'):'http://localhost:8123/');
const eng=async s=>{await p.waitForFunction(s=>document.getElementById('eng').textContent.includes(s),s+' พร้อมใช้',{timeout:90000});};
await eng('Python');console.log('python ready',Date.now()-t0);
if(mode==='web'){await p.waitForFunction(()=>document.getElementById('net').textContent.includes('พร้อมใช้ตอน'),null,{timeout:60000});srv.close();srv.closeAllConnections();await cx.setOffline(true);await p.reload();await eng('Python');console.log('reloaded with server down:',await p.textContent('#net'));}
const sub=async(n,l,code,btn='#send')=>{await p.click(`#list button:nth-child(${n})`);await p.click(`[data-lang=${l}]`);await eng(l==='c'?'C':'Python');
 await p.click('.cm-content');await p.keyboard.press('Control+A');await p.evaluate(c=>{const d=new DataTransfer();d.setData('text/plain',c);document.querySelector('.cm-content').dispatchEvent(new ClipboardEvent('paste',{clipboardData:d,bubbles:true,cancelable:true}))},code);
 const t=Date.now();await p.click(btn);await p.waitForFunction(()=>!document.getElementById('send').disabled,null,{timeout:120000});
 console.log(`\n[${n} ${l}] ${Date.now()-t}ms:`,(await p.innerText('#res')).replace(/\s*\n\s*/g,' | ').slice(0,420));};
await sub(1,'python','print(int(input())+int(input()))');await sub(2,'python','n=input()\nl=input()\nprint("Hello",n,l)\nprint(n[:2]+l[:-3:-1])');await sub(3,'python','x=[int(input()) for _ in range(3)]\nprint("max =",max(x))\nprint("min =",min(x))');
if(mode==='py'){
await sub(1,'python','while True: pass');
await sub(1,'python','a=int(input())\nb=int(input())\nprint(a-b)');
await sub(1,'python','a=int(input()\nprint(a)');
await sub(1,'python','a,b=map(int,input().split())\nprint(a+b)');
await sub(1,'python','while True: print("x"*1000)');
await sub(1,'python','def f(n): return f(n+1)\nf(1)');
await sub(1,'python','import sys\nsys.setrecursionlimit(10**7)\ndef f(n): return f(n+1)\nf(1)');
await sub(1,'python','import sys\na,b=[int(x) for x in sys.stdin]\nprint(a+b)');
await sub(1,'python','print("สวัสดี",input("a? "))','#run');}
if(mode==='py')process.exit();
const C=s=>'#include <stdio.h>\n#include <string.h>\n'+s;
await sub(1,'c',C('int main(){int a,b;scanf("%d%d",&a,&b);printf("%d\\n",a+b);return 0;}'));
await p.screenshot({path:`shot-${mode}.png`});
await sub(2,'c',C('int main(){char a[60],b[60];scanf("%s%s",a,b);int n=strlen(b);printf("Hello %s %s\\n%c%c%c%c\\n",a,b,a[0],a[1],b[n-1],b[n-2]);}'));
await sub(3,'c',C('int main(){int a,b,c;scanf("%d%d%d",&a,&b,&c);int x=a,m=a;if(b>x)x=b;if(c>x)x=c;if(b<m)m=b;if(c<m)m=c;printf("max = %d\\nmin = %d",x,m);}'));
if(mode==='file'){
await sub(1,'c',C('int main(){while(1);}'));
await sub(1,'c',C('int main(){int a,b\nscanf("%d%d",&a,&b);}'));
await sub(1,'c',C('int main(){int a,b;scanf("%d%d",a,b);printf("%d",a+b);}'));
await sub(1,'c',C('int main(){int a,b;scanf("%d%d",&a,&b);printf("%d",a/(b-b));}'));
await sub(1,'c',C('int f(int n){int x[1000];x[n%1000]=n;return f(n+1)+x[n%1000];}int main(){printf("%d",f(1));}'));
await sub(1,'c',C('void main(){int a,b;scanf("%d%d",&a,&b);printf("%d",a+b);}'));
await sub(1,'c',C('#include <stdlib.h>\n#include <math.h>\nint main(){double x[100000];x[99999]=2;long double z=1.5L;long long q=1LL<<40;printf("%.3f %.2Lf %lld %d",sqrt(x[99999]),z,q,abs(-3));}'),'#run');
await sub(1,'c',C('int main(){while(1)printf("aaaaaaaaaaaaaaaaaaaaaaaaaa");}'));
await sub(1,'c',C('int main(){int a,b;while(scanf("%d%d",&a,&b)!=EOF)printf("%d\\n",a-b);}'));
await p.fill('#name','ทดสอบ');
await p.reload();await eng('C');console.log('\nafter reload:',await p.inputValue('#name'),await p.innerText('#sum'),(await p.innerText('.cm-content')).slice(0,60));
for(const [w,h,cs] of [[720,1000,'light'],[380,900,'dark'],[1360,860,'dark']]){await p.setViewportSize({width:w,height:h});await p.emulateMedia({colorScheme:cs});await p.click('#send');await p.waitForFunction(()=>!document.getElementById('send').disabled);console.log(w,'overflow',await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth));await p.screenshot({path:`shot-${w}-${cs}.png`,fullPage:w<1000});}}
await b.close();srv.close();
