const B='http://localhost:3111';
function client(){let ck={};return{async f(p,o={}){const h={cookie:Object.entries(ck).map(([k,v])=>k+'='+v).join('; '),...(o.headers||{})};const r=await fetch(B+p,{redirect:'manual',...o,headers:h});
 (r.headers.getSetCookie?r.headers.getSetCookie():[]).forEach(c=>{const[kv]=c.split(';');const i=kv.indexOf('=');ck[kv.slice(0,i)]=kv.slice(i+1)});return r},
 async page(p){const r=await this.f(p);const t=await r.text();return{r,t}},
 async csrf(p='/register'){const{t}=await this.page(p);return(t.match(/name="_csrf" value="([a-f0-9]+)"/)||[])[1]},
 async post(p,data,csrf){const body=new URLSearchParams({...data,_csrf:csrf});return this.f(p,{method:'POST',body,headers:{'content-type':'application/x-www-form-urlencoded'}})},
 async json(p,data,csrf){return this.f(p,{method:'POST',body:JSON.stringify(data),headers:{'content-type':'application/json','x-csrf-token':csrf}})}}}
let fails=0;const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)fails++};
(async()=>{
 let a=client();let cs=await a.csrf();const adminC=()=>a;
 let r=await a.f('/register',{method:'POST',body:new URLSearchParams({name:'Admin',email:'adm@x.com',password:'password1'}),headers:{'content-type':'application/x-www-form-urlencoded'}});ok(r.status===403,'POST without CSRF rejected');
 r=await a.post('/register',{name:'Admin',email:'adm@x.com',password:'short'},cs);ok((await r.text()).includes('at least 8'),'weak password rejected');
 r=await a.post('/register',{name:'Fresh',email:'fresh@x.com',password:'password1'},cs);ok(r.status===302,'public signup ok');cs=await a.csrf('/dashboard');r=await a.f('/admin');ok(r.status===403,'fresh public signup (first user) is student, no admin access');
 const a0=a;const a1=client();let c1=await a1.csrf('/login');r=await a1.post('/login',{email:'adm@x.com',password:'adminpass1'},c1);ok(r.status===302,'env-provisioned admin can log in');a=a1;cs=await a.csrf("/dashboard");

 for(const p of ['/','/exams','/exams/gate-cse','/exams/ssc-cgl','/exams/ibps-po','/exams/jee-main','/exams/neet-ug','/blog','/blog/gate-cse-preparation-basics','/mock/gate-cse-mock-1','/about','/privacy','/terms','/contact','/robots.txt','/sitemap.xml','/admin']){const x=await a.page(p);ok(x.r.status===200,'GET '+p)}
 const sm=(await a.page('/sitemap.xml')).t;ok((sm.match(/<loc>/g)||[]).length>=16,'sitemap entries '+(sm.match(/<loc>/g)||[]).length);
 const ex=(await a.page('/exams/gate-cse')).t;ok(ex.includes('FAQPage')&&ex.includes('BreadcrumbList')&&ex.includes('<link rel="canonical"'),'exam page has FAQ+breadcrumb JSON-LD + canonical');
 // run each test with all-correct-first-option answers; compute via admin-free approach: answer everything with 0 and check score is a number
 const tests=['gate-cse-mock-1','gate-cse-mock-2','ssc-cgl-mock-1','ibps-po-prelims-mini-1','jee-main-mini-mock-1','neet-ug-mini-mock-1'];
 const exp={};
 for(const s of tests){r=await a.f('/mock/'+s+'/start');const loc=r.headers.get('location');const id=loc.split('/').pop();const pl=await a.page(loc);ok(pl.r.status===200&&pl.t.includes('calcBox'),'player renders '+s);
  const m=pl.t.match(/const QS=(\[.*?\]);QS\.forEach/s);const qs=JSON.parse(m[1]);const ans={};qs.forEach(q=>{ans[q.id]=q.type=='NAT'?'0':q.type=='MSQ'?[0]:0});
  r=await a.json('/attempt/'+id+'/submit',{answers:ans},cs);const j=await r.json();const res=(await a.page(j.url)).t;const sc=res.match(/Score: <b>([-\d.]+)<\/b> \/ ([\d.]+)/);ok(!!sc,s+' scored '+(sc&&sc[1]+'/'+sc[2]))}
 // exact check GATE mock 1 with known correct answers
 r=await a.f('/mock/gate-cse-mock-1/start');let loc=r.headers.get('location');// existing attempt submitted -> new
 let id=loc.split('/').pop();const pl=await a.page(loc);const qs=JSON.parse(pl.t.match(/const QS=(\[.*?\]);QS\.forEach/s)[1]);
 const key=[1,1,'42',0,1,[0,1,3],'28',2,0];const ans={};qs.forEach((q,i)=>ans[q.id]=key[i]);
 r=await a.json('/attempt/'+id+'/submit',{answers:ans},cs);const res=(await a.page((await r.json()).url)).t;ok(/Score: <b>7.67<\/b> \/ 13/.test(res),'known-answer score 7.67/13');
 // double submit idempotent
 r=await a.json('/attempt/'+id+'/submit',{answers:{}},cs);const res2=(await a.page((await r.json()).url)).t;ok(/Score: <b>7.67<\/b>/.test(res2),'resubmit does not change score');
 // another user cannot see
 const b=client();let cb=await b.csrf();await b.post('/register',{name:'Bob',email:'bob@x.com',password:'password2'},cb);cb=await b.csrf('/dashboard');
 r=await b.f('/result/'+id);ok(r.status===302,'other user cannot open result');r=await b.f('/admin');ok(r.status===403,'student cannot open admin');
 r=await b.post('/admin/exam',{slug:'x',name:'x',ui_type:'gate'},cb);ok(r.status===403,'student cannot post admin');
 // CSV import
 const csv='section,type,text,A,B,C,D,answer,marks,neg\nMaths,MCQ,"What is 2+2, really?",3,4,5,6,B,2,0.5\nMaths,MSQ,Pick primes,2,3,4,9,A;B,2,0\nMaths,NAT,7*6,,,,,42,1,0\nMaths,XX,bad,,,,,A,1,0\n';
 r=await a.post('/admin/import',{test_id:'2',csv},cs);ok(decodeURIComponent(r.headers.get('location')).includes('Imported 3')&&decodeURIComponent(r.headers.get('location')).includes('skipped rows: 5'),'CSV import 3 ok, 1 bad skipped: '+decodeURIComponent(r.headers.get('location')));
 // forgot / reset
 const c=client();let cc=await c.csrf('/forgot');r=await c.post('/forgot',{email:'bob@x.com'},cc);const ft=await r.text();const lk=ft.match(/href="(http[^"]*\/reset\/[a-f0-9]+)"/);ok(!!lk,'reset link produced in dev mode');
 const rp=new URL(lk[1]).pathname;cc=await c.csrf(rp);r=await c.post(rp,{password:'newpass99'},cc);ok((await r.text()).includes('Password updated'),'password reset');
 r=await c.post(rp,{password:'another99'},cc);ok((await r.text()).includes('invalid or expired'),'reset link single use');
 const d=client();let cd=await d.csrf('/login');r=await d.post('/login',{email:'bob@x.com',password:'newpass99'},cd);ok(r.status===302,'login with new password');
 r=await (client()).post('/forgot',{email:'nobody@x.com'},await client().csrf('/forgot')).catch(()=>null);
 // rate limit
 const e=client();let ce=await e.csrf('/login');let last;for(let i=0;i<12;i++){last=await e.post('/login',{email:'adm@x.com',password:'wrong'+i},ce)}ok(last.status===429,'login rate limited after repeated failures');
 console.log(fails?('FAILURES '+fails):'ALL PASS')})();
