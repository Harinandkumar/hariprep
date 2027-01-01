const express=require('express'),session=require('express-session'),bcrypt=require('bcryptjs'),crypto=require('crypto');
const db=require('./db'),sendMail=require('./mail'),seed=require('./seed');
const {L:langPack}=require('./i18n');
const PROD=process.env.NODE_ENV==='production';
const BASE=process.env.BASE_URL||(PROD?'https://hariprep.onrender.com':'http://localhost:'+(process.env.PORT||3000));
const SITE=process.env.SITE_NAME||'HariPrep';
const CONTACT=process.env.CONTACT_EMAIL||'harinandsingh57@gmail.com';
const app=express();app.set('view engine','ejs');app.set('trust proxy',1);app.disable('x-powered-by');
app.use((q,r,n)=>{r.set({'X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'strict-origin-when-cross-origin','Permissions-Policy':'camera=(), microphone=(), geolocation=()'});if(PROD)r.set('Strict-Transport-Security','max-age=31536000');n()});
app.use(express.urlencoded({extended:true,limit:'1mb'}));app.use(express.json({limit:'1mb'}));
// Sessions live in the database, so a database outage must not fail the request: reads fall
// back to "no session" and writes fail quietly. Every route that needs a session needs the
// database anyway, and those routes answer with the maintenance page while it is down.
class Store extends session.Store{constructor(){super()}
 get(sid,cb){let done=false;const fin=(v)=>{if(!done){done=true;cb(null,v)}};try{
  db.get('SELECT data,exp FROM sessions WHERE sid=?',[sid]).then(r=>{let s=null;try{s=r&&Number(r.exp)>Date.now()?JSON.parse(r.data):null}catch(e){s=null}fin(s)}).catch(()=>fin(null))}catch(e){fin(null)}}
 set(sid,s,cb){const exp=Date.now()+7*864e5;try{db.run('DELETE FROM sessions WHERE sid=?',[sid]).then(()=>db.run('INSERT INTO sessions(sid,data,exp) VALUES(?,?,?)',[sid,JSON.stringify(s),exp])).then(()=>cb&&cb()).catch(()=>cb&&cb())}catch(e){cb&&cb()}}
 destroy(sid,cb){try{db.run('DELETE FROM sessions WHERE sid=?',[sid]).then(()=>cb&&cb()).catch(()=>cb&&cb())}catch(e){cb&&cb()}}}
const SECRET=process.env.SESSION_SECRET||(PROD?crypto.randomBytes(32).toString('hex'):'dev-secret');
app.use(session({store:new Store(),secret:SECRET,resave:false,saveUninitialized:false,cookie:{maxAge:7*864e5,httpOnly:true,sameSite:'lax',secure:PROD}}));
const zlib=require('zlib');
// Text responses over ~1 KB go out gzipped: an exam page drops from ~13 KB to ~4 KB on the
// wire. Only res.send is wrapped, so express-session still saves the session on end.
app.use((q,r,n)=>{if(!/\bgzip\b/.test(q.get('accept-encoding')||''))return n();
 const send=r.send.bind(r);
 r.send=function(body){
  try{
   if(!r.get('Content-Encoding')&&typeof body==='string'&&body.length>1024){
    if(!r.get('Content-Type'))r.type('html');
    const buf=zlib.gzipSync(Buffer.from(body));
    r.set('Content-Encoding','gzip');r.set('Vary','Accept-Encoding');r.removeHeader('Content-Length');
    return send(buf);
   }
  }catch(e){}
  return send(body)};
 n()});
app.locals.ver=(process.env.RENDER_GIT_COMMIT||String(Date.now())).slice(0,10);app.use(express.static('public',{maxAge:PROD?'1d':0,setHeaders:(r,p)=>{if(/\.(css|js|html)$/.test(p)&&!p.includes('/gate/'))r.setHeader('Cache-Control','no-cache')}}));
const A=fn=>(q,r,n)=>Promise.resolve(fn(q,r,n)).catch(n);
// Run a database read, or fall back to an empty value when the database is unreachable.
// Used by the pages that must stay readable with no database (home, blog, articles).
const soft=async(fn,fb)=>{try{const v=await fn();return v==null?fb:v}catch(e){return fb}};
// ---- page cache: public pages are rendered once, then served from memory ----
// Neon bills compute time, so the cheapest query is the one we never send. Anonymous GETs of the
// public pages are cached per language for a few minutes; signed-in visitors and any write bypass it.
const PAGE_TTL=Number(process.env.PAGE_CACHE_MS)||10*60*1000;
const pageCache=new Map();
const CACHE_ROOTS=['/exams','/blog','/articles','/tutorial','/current-affairs','/previous-year-papers'];
const cacheable=p=>p==='/'||CACHE_ROOTS.some(x=>p===x||p.startsWith(x+'/'));
app.use((q,r,n)=>{
 if(q.method!=='GET'||!cacheable(q.path))return n();
 if(q.session&&q.session.user)return n();
 const key=q.path+'|'+(curLang(q));
 const hit=pageCache.get(key);
 if(hit&&Date.now()-hit.t<PAGE_TTL){r.set('X-Page-Cache','hit');try{return r.type('html').send(hit.body)}catch(e){}}
 const send=r.send.bind(r);
 r.send=function(body){
  try{if(typeof body==='string'&&r.statusCode===200&&body.length<400000)pageCache.set(key,{t:Date.now(),body})}catch(e){}
  return send(body)};
 n();
});
app.use((q,r,n)=>{if(q.method!=='GET'&&pageCache.size)pageCache.clear();n()});
// ---- the database is optional at boot ----
// Neon's free compute quota can run out, and the server used to exit when the first query
// failed, which took the whole site down. Now the server listens first, the database connects
// in the background and keeps retrying, and only the pages that truly need rows answer with a
// maintenance page. Everything else (home, planner, blog, articles, tutorial, legal pages)
// stays up.
let dbReady=false,dbErr='',dbTrying=null,dbLastTry=0;
// Bump this when seed.js or the packs change, so the one-off sync runs again exactly once.
const BOOT_VER='2026-12-30-1';
const DB_FREE=['/','/todo','/planner','/blog','/articles','/tutorial','/privacy','/terms','/contact','/about','/lang','/healthz','/robots.txt','/response-sheet','/answer-key','/tcs-coding','/current-affairs','/favicon.ico'];
const dbFreePath=p=>p==='/'||DB_FREE.some(x=>x!=='/'&&(p===x||p.startsWith(x+'/')));
app.use((q,r,n)=>{
 if(dbReady)return n();
 if(dbFreePath(q.path))return n();
 if(Date.now()-dbLastTry>15000)try{bootDb()}catch(e){}
 try{setLocals(q,r)}catch(e){}
 try{return r.status(503).render('maint',{title:'Back in a minute | '+SITE,desc:'HariPrep is briefly unavailable while its database reconnects. The study planner and the other pages still work.',canon:BASE+q.path,ld:null,path:q.originalUrl})}catch(e){}
 try{return r.status(503).type('text').send('HariPrep is briefly unavailable. Please try again in a minute.')}catch(e){}
});
// CSRF
function escHtml(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
// Turn bare URLs and site paths inside a message body into real links. Text is escaped first, then only the
// URL substrings become anchors, so nothing a sender types can inject markup.
function linkify(s){return escHtml(s).replace(/(^|[\s(])((?:https?:\/\/|\/(?!\/))[^\s<]*)/g,function(m,pre,u){
 var trail='';while(u.length&&/[.,;:!?)\]}'"'"'"]/.test(u.slice(-1))){trail=u.slice(-1)+trail;u=u.slice(0,-1)}
 if(!u||u==='/')return m;
 return pre+'<a href="'+u+'" target="_blank" rel="noopener noreferrer">'+u+'</a>'+trail})}
const tr=(q,k)=>langPack(curLang(q))[k];
// The language choice is kept in the session and also in a plain cookie, so the switch still
// works when the database (and with it the session store) is unavailable.
function cookieLang(q){try{const m=String((q.headers&&q.headers.cookie)||'').match(/(?:^|;\s*)lang=(en|hi)(?:;|$)/);return m?m[1]:null}catch(e){return null}}
function curLang(q){const s=(q.session&&q.session.lang)||cookieLang(q)||'en';return s==='hi'?'hi':'en'}
function setLocals(q,r){const L=r.locals;L.hasArticles=false;L.user=(q.session&&q.session.user)||null;L.base=BASE;L.site=SITE;L.title=SITE+' - Free Online Mock Tests';L.desc='Free online mock tests with real exam-style interface.';L.ld=null;L.canon=BASE+q.path;L.msg=null;L.num=Number;const lg=curLang(q);L.lang=lg;const pack=langPack(lg);pack.linkify=linkify;L.L=pack;L.csrf=q.session&&q.session.csrf}
app.use((q,r,n)=>{if(!q.session.csrf)q.session.csrf=crypto.randomBytes(16).toString('hex');r.locals.csrf=q.session.csrf;setLocals(q,r);
 if(['POST','PUT','DELETE'].includes(q.method)){const t=(q.body&&q.body._csrf)||q.get('x-csrf-token')||q.query.csrf||q.query._csrf;if(t!==q.session.csrf)return r.status(403).render('msg',{h:tr(q,'err_sess_h'),p:tr(q,'err_sess_p'),title:'Error',desc:'',ld:null,canon:BASE,user:null,msg:null,base:BASE,site:SITE})}n()});
// rate limit (in memory; use a shared store if you run several instances)
const hits=new Map();const rl=(name,max,win)=>(q,r,n)=>{const k=name+q.ip,now=Date.now();let a=(hits.get(k)||[]).filter(t=>now-t<win);if(a.length>=max)return r.status(429).render('msg',{h:tr(q,'err_rate_h'),p:tr(q,'err_rate_p')});a.push(now);hits.set(k,a);n()};
setInterval(()=>{const now=Date.now();for(const[k,a]of hits)if(!a.some(t=>now-t<9e5))hits.delete(k)},6e5).unref();
app.use((q,r,n)=>{setLocals(q,r);n()});
// Does the Articles section have anything published? Drives the nav link and keeps an empty section out of the index.
const artCache={n:0,t:0};
app.use(A(async(q,r,n)=>{if(q.method!=='GET')return n();try{if(Date.now()-artCache.t>600000){const c=await db.get("SELECT count(*) c FROM articles WHERE status='published'");artCache.n=Number(c&&c.c)||0;artCache.t=Date.now()}r.locals.hasArticles=artCache.n>0}catch(e){r.locals.hasArticles=false}n()}));
app.get('/lang/:code',(q,r)=>{const c=q.params.code==='hi'?'hi':'en';if(q.session)q.session.lang=c;
 try{r.cookie('lang',c,{maxAge:365*864e5,httpOnly:false,sameSite:'lax',path:'/'})}catch(e){}
 let back='/';try{const u=new URL(q.get('Referer')||'/',BASE);if(u.origin===new URL(BASE).origin)back=u.pathname+u.search}catch(e){}r.redirect(back)});
const need=(q,r,n)=>q.session.user?n():r.redirect('/login?next='+encodeURIComponent(q.originalUrl));
const adm=(q,r,n)=>q.session.user&&q.session.user.role==='admin'?n():r.status(403).render('msg',{h:tr(q,'err_admin_h')});
const THEMES={
 gate:{label:'GATE-style interface',head:'#2b2b2b',accent:'#1b5e9b',calc:'sci',nat:true},
 ssc:{label:'SSC-style interface',head:'#0b3d6b',accent:'#0b6fa4',calc:null},
 ibps:{label:'Banking exam style interface',head:'#12355b',accent:'#1f6f8b',calc:'basic',sectional:true},
 jee:{label:'JEE Main style interface',head:'#243b6b',accent:'#e8590c',calc:null},
 neet:{label:'NEET style interface',head:'#14532d',accent:'#157f4b',calc:null},
 tcs:{label:'TCS iON-style interface',head:'#14386b',accent:'#0f6cbd',calc:'basic'}};
const N=Number,fix=x=>Math.round(x*100)/100;
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const examsQ='SELECT e.*,(SELECT count(*) FROM tests t WHERE t.exam_id=e.id) n FROM exams e ORDER BY e.id';
app.get('/',A(async(q,r)=>{const exams=await soft(()=>db.all(examsQ),[]);const posts=await soft(()=>db.all("SELECT slug,title,excerpt FROM posts WHERE (status IS NULL OR status='published') ORDER BY COALESCE(published,created) DESC LIMIT 3"),[]);
 // one question a day: the day number picks the row, so it changes at midnight UTC with no deploy
 let dq=null;try{const tot=N((await db.get("SELECT count(*) c FROM questions WHERE type='MCQ' AND options IS NOT NULL")).c);
  if(tot>0){const day=Math.floor(Date.now()/864e5);const idx=(day*7919)%tot;
   dq=await db.get("SELECT q.id,q.text,q.options,q.answer,q.explanation,t.slug ts,t.title tt FROM questions q JOIN tests t ON t.id=q.test_id WHERE q.type='MCQ' AND q.options IS NOT NULL ORDER BY q.id LIMIT 1 OFFSET ?",[idx])}}catch(e){}
 let ticker=[];try{const d=ca.latest();if(d)ticker.push({t:'Current affairs for '+caPretty(d.date,'en')+': '+d.items.length+' items and a quiz',u:'/current-affairs/'+d.date});
  const nt=await db.all("SELECT slug,title FROM tests ORDER BY id DESC LIMIT 3");nt.forEach(x=>ticker.push({t:'New mock: '+x.title,u:'/mock/'+x.slug}))}catch(e){}
 r.render('home',{ticker,dq,dqDay:Math.floor(Date.now()/864e5),exams,posts,dbDown:!dbReady,title:`Free Online Mock Tests for GATE, SSC, IBPS, JEE, NEET | ${SITE}`,desc:'Practice free mock tests with exam-style interfaces, instant scoring with negative marking, and section-wise analysis.',ld:{"@context":"https://schema.org","@type":"WebSite","name":SITE,"url":BASE}})}));
app.get('/exams',A(async(q,r)=>r.render('exams',{exams:await db.all(examsQ),title:`All Exams - Free Mock Tests | ${SITE}`,desc:'Browse all exams and free mock tests.'})));
app.get('/exams/:slug',A(async(q,r)=>{const e=await db.get('SELECT * FROM exams WHERE slug=?',[q.params.slug]);if(!e)return r.status(404).render('msg',{h:'Exam not found'});
 const tests=await db.all('SELECT t.*,(SELECT count(*) FROM questions WHERE test_id=t.id) nq,(SELECT COALESCE(SUM(marks),0) FROM questions WHERE test_id=t.id) tm FROM tests t WHERE exam_id=? ORDER BY id',[e.id]);
 const faqs=JSON.parse(e.faqs||'[]');
 const papersRows=await db.all("SELECT p.subject,p.exam_date,p.shift,p.test_id,t.slug FROM papers p JOIN tests t ON t.id=p.test_id WHERE t.exam_id=? AND p.status='published' ORDER BY p.id DESC",[e.id]);
 const rows=tests.map(t=>{const pv=examMeta.kind(t,e.slug),src=examMeta.source(t);return Object.assign({},t,{pv:pv,srcBody:src?src.body:'',srcPaper:src?src.paper:''})});
 const related=await db.all('SELECT e.slug,e.name,e.description,(SELECT count(*) FROM tests t WHERE t.exam_id=e.id) n FROM exams e WHERE e.id<>? ORDER BY e.id LIMIT 8',[e.id]);
 const s2=examMeta.seo(e);
 const quizzes=rows.map(t=>({"@type":"Quiz",name:t.title,url:BASE+'/mock/'+t.slug,educationalLevel:e.name,provider:{"@type":"Organization",name:SITE,url:BASE}}));
 r.render('exam',{papers:papersRows,e,tests:rows,faqs,related,ui:(THEMES[e.ui_type]||THEMES.gate).label,
  title:s2.title,desc:s2.desc,canon:BASE+'/exams/'+e.slug,
  ld:[{"@context":"https://schema.org","@type":"Course","name":e.name+' mock tests',"description":e.description,"url":BASE+'/exams/'+e.slug,"provider":{"@type":"Organization","name":SITE,"url":BASE},"offers":{"@type":"Offer","price":"0","priceCurrency":"INR"},"hasCourseInstance":{"@type":"CourseInstance","courseMode":"online","courseWorkload":"PT3H"}},
  {"@context":"https://schema.org","@type":"BreadcrumbList","itemListElement":[{"@type":"ListItem","position":1,"name":"Home","item":BASE+'/'},{"@type":"ListItem","position":2,"name":"Exams","item":BASE+'/exams'},{"@type":"ListItem","position":3,"name":e.name,"item":BASE+'/exams/'+e.slug}]},
  ...(quizzes.length?[{"@context":"https://schema.org","@type":"ItemList","name":e.name+' mock tests',itemListElement:quizzes.map((z,ix)=>({"@type":"ListItem",position:ix+1,item:z}))}]:[]),
  ...(faqs.length?[{"@context":"https://schema.org","@type":"FAQPage","mainEntity":faqs.map(f=>({"@type":"Question",name:f.q,acceptedAnswer:{"@type":"Answer",text:f.a}}))}]:[])]})}));

app.get('/mock/:slug',A(async(q,r)=>{const t=await db.get('SELECT t.*,e.name en,e.slug es,e.ui_type FROM tests t JOIN exams e ON e.id=t.exam_id WHERE t.slug=?',[q.params.slug]);if(!t)return r.status(404).render('msg',{h:'Test not found'});
 const qs=await db.all('SELECT section,count(*) n,sum(marks) m FROM questions WHERE test_id=? GROUP BY section',[t.id]);
 r.render('mock',{t,qs,TH:THEMES[t.ui_type]||THEMES.gate,title:`${t.title} - ${t.en} Online Mock Test | ${SITE}`,desc:`Attempt ${t.title} free online with an exam-style ${t.en} interface and get instant results.`,
 ld:[{"@context":"https://schema.org","@type":"Quiz","name":t.title,"educationalLevel":t.en,"provider":{"@type":"Organization","name":SITE}}]})}));
// ---- STET response sheet checker: scores the candidate's own PDF, stores nothing ----
const rsRead=require('./lib/responsesheet');
const papers=require('./lib/papers');const examMeta=require('./lib/exam-meta');
let STETKEY=null;try{STETKEY=require('./packs/stet2026.json').map(x=>Number(x.answer)+1)}catch(e){}
const rlj=(name,max,win)=>(q,r,n)=>{const k=name+q.ip,now=Date.now();const a=(hits.get(k)||[]).filter(t=>now-t<win);if(a.length>=max)return r.status(429).json({error:'Too many uploads from this connection. Please try again in a few minutes.'});a.push(now);hits.set(k,a);n()};
const sheetRaw=express.raw({type:['application/pdf','application/octet-stream'],limit:10*1024*1024});
const sheetBody=(q,r,n)=>sheetRaw(q,r,e=>{if(e)return r.status(e.type==='entity.too.large'?413:400).json({error:e.type==='entity.too.large'?'That file is over 10 MB. Please upload the original response sheet PDF from the portal.':'We could not read the upload. Please try again.'});n()});
app.get('/tcs-coding',(q,r)=>{let probs=[];try{probs=require('./packs/tcs-coding.json')}catch(e){}r.render('coding',{probs,title:`TCS NQT Advanced Coding Practice (Python, runs in browser) | ${SITE}`,desc:'Practice TCS NQT style coding problems with sample and hidden test cases. Python runs in your browser, nothing is saved.',canon:BASE+'/tcs-coding',ld:null})});
app.get(['/response-sheet','/answer-key'],(q,r)=>r.render('response_sheet',{title:`Answer Key Checker: Score Any BSEB STET Sheet | ${SITE}`,desc:'The HariPrep Answer Key Checker reads the answer key printed on your own Bihar STET response sheet and shows how many answers are correct, how many wrong, how many unattempted, your percentage and a question-wise review. Free. The PDF is not stored; the questions on the sheet are kept, without any candidate details, to build a mock for that shift.',canon:BASE+'/response-sheet',
 ld:[{"@context":"https://schema.org","@type":"WebApplication","name":"Answer Key Checker","url":BASE+'/response-sheet',"applicationCategory":"EducationalApplication","operatingSystem":"Any","offers":{"@type":"Offer","price":"0","priceCurrency":"INR"},"provider":{"@type":"Organization","name":SITE,"url":BASE}},
 {"@context":"https://schema.org","@type":"BreadcrumbList","itemListElement":[{"@type":"ListItem","position":1,"name":"Home","item":BASE+'/'},{"@type":"ListItem","position":2,"name":"Bihar STET","item":BASE+'/exams/bihar-stet'},{"@type":"ListItem","position":3,"name":"Answer Key Checker","item":BASE+'/response-sheet'}]}]}));
app.post('/response-sheet/score',rlj('rsheet',20,36e5),sheetBody,A(async(q,r)=>{r.set('Cache-Control','no-store');
 const b=Buffer.isBuffer(q.body)?q.body:null;
 if(!b||!b.length)return r.status(400).json({error:'Please choose your response sheet PDF first.'});
 if(b.slice(0,5).toString('latin1')!=='%PDF-')return r.status(400).json({error:'That file is not a PDF. Please upload the response sheet PDF you downloaded from the BSEB portal.'});
 let res;try{res=await rsRead.parse(b,STETKEY)}catch(e){console.error('response-sheet: parse failed',e&&e.name);return r.status(400).json({error:'We could not read this PDF. Please download the response sheet again from the portal and upload that file.'})}
 if(res.error)return r.status(400).json({error:res.message});
 const km=res.keyMatch;
 let lib={state:'none'};try{lib=await papers.save(db,res.rows,res.subject)}catch(e){console.error('papers: save failed',e&&e.message)}
 const payload={ok:1,subject:res.subject,max:res.max,correct:res.correct,wrong:res.wrong,unattempted:res.unattempted,percent:res.percent,rows:res.rows,samePaper:!!(km&&km.compared>=100&&km.agree===km.compared),library:lib.state,paper:lib.label||'',mockSlug:lib.slug||'',reasons:lib.reasons||[]};
 const body=JSON.stringify(payload);
 if(body.length>20000&&/\bgzip\b/.test(q.get('accept-encoding')||'')){
  const buf=require('zlib').gzipSync(Buffer.from(body));
  return r.set('Content-Encoding','gzip').type('application/json').send(buf)}
 r.json(payload)}));
// blog
// ---- blog: written from the admin panel, server-rendered for search ----
const PUB="(status IS NULL OR status='published')";
function mpParse(buf,boundary){const out={fields:{},files:{}};const delim=Buffer.from('--'+boundary);
 let idx=buf.indexOf(delim);
 while(idx>=0){const start=idx+delim.length;if(buf.slice(start,start+2).toString()==='--')break;
  const headEnd=buf.indexOf('\r\n\r\n',start);if(headEnd<0)break;
  const head=buf.slice(start,headEnd).toString('utf8');
  const next=buf.indexOf(delim,headEnd);if(next<0)break;
  const body=buf.slice(headEnd+4,Math.max(headEnd+4,next-2));
  const nm=/name="([^"]+)"/.exec(head);const fn=/filename="([^"]*)"/.exec(head);
  const ct=/Content-Type:\s*([^\r\n]+)/i.exec(head);
  if(nm){if(fn){if(fn[1])out.files[nm[1]]={filename:fn[1],mime:(ct?ct[1]:'').trim(),data:body}}
   else out.fields[nm[1]]=body.toString('utf8')}
  idx=next}
 return out}
function postFields(q){const ct=q.headers['content-type']||'';
 if(/multipart\/form-data/i.test(ct)){const m=/boundary=(?:"([^"]+)"|([^;]+))/i.exec(ct);
  if(!m||!Buffer.isBuffer(q.body))return null;
  const r=mpParse(q.body,(m[1]||m[2]).trim());return {f:r.fields,cover:r.files.cover||null}}
 return {f:q.body||{},cover:null}}
app.get('/blog/img/:id',A(async(q,r)=>{const im=await db.get('SELECT mime,bytes FROM blog_images WHERE id=?',[q.params.id]);
 if(!im||!im.bytes)return r.status(404).send('Not found');
 const b=Buffer.isBuffer(im.bytes)?im.bytes:Buffer.from(im.bytes);
 r.set('Content-Type',im.mime||'image/jpeg');r.set('Cache-Control','public, max-age=31536000, immutable');r.send(b)}));
app.get('/blog',A(async(q,r)=>{const lang=(r.locals.L&&r.locals.L._lang)||'en';
 const rows=await soft(()=>db.all("SELECT * FROM posts WHERE "+PUB+" ORDER BY COALESCE(published,created) DESC",[]),[]);
 const posts=rows.map(p=>Object.assign({},p,{iso:new Date(Number(p.published||p.created)).toISOString(),pretty:artFmt(p.published||p.created,lang)}));
 r.render('blog',{posts,title:'Blog: exam preparation guides and notes | '+SITE,
  desc:'Guides, notes and practical advice for competitive exam preparation, written for students preparing at home.',canon:BASE+'/blog'})}));
app.get('/blog/:slug',A(async(q,r)=>{const lang=(r.locals.L&&r.locals.L._lang)||'en';
 const p=await db.get("SELECT * FROM posts WHERE slug=? AND "+PUB,[q.params.slug]);
 if(!p)return r.status(404).render('msg',{h:'Post not found',p:'That blog post does not exist or is not published.',title:'Post not found | '+SITE,desc:'',ld:null,canon:BASE+'/blog'});
 const pub=p.published||p.created, upd=p.updated||pub;
 const bodyHtml=md.render(p.body||'',{base:'/blog/'});
 const desc=(p.meta_desc||'').trim()||(p.excerpt||'').trim()||md.plain(p.body||'').slice(0,155);
 const cover=p.img_id?BASE+'/blog/img/'+p.img_id:'';
 const ld=[{"@context":"https://schema.org","@type":"Article",headline:p.meta_title||p.title,
   datePublished:new Date(Number(pub)).toISOString(),dateModified:new Date(Number(upd)).toISOString(),
   ...(cover?{image:cover}:{}),...(p.category?{articleSection:p.category}:{}),
   inLanguage:p.lang==='hi'?'hi-IN':'en-IN',
   publisher:{"@type":"Organization",name:SITE,url:BASE},mainEntityOfPage:BASE+'/blog/'+p.slug,
   ...(desc?{description:desc}:{})},
  {"@context":"https://schema.org","@type":"BreadcrumbList",itemListElement:[
   {"@type":"ListItem",position:1,name:'Home',item:BASE+'/'},
   {"@type":"ListItem",position:2,name:'Blog',item:BASE+'/blog'},
   {"@type":"ListItem",position:3,name:p.title,item:BASE+'/blog/'+p.slug}]}];
 r.render('post',{p,bodyHtml,title:(p.meta_title||p.title)+' | '+SITE,desc,canon:BASE+'/blog/'+p.slug,
  ogimg:cover,ogtype:'article',ld,iso:new Date(Number(pub)).toISOString(),pretty:artFmt(pub,lang),
  updatedPretty:(Number(upd)-Number(pub)>86400000)?artFmt(upd,lang):null})}));
// ---- articles: long-form pages, written and published from admin ----
const md=require('./lib/markdown');
const slugify=s=>String(s||'').toLowerCase().trim().replace(/[^a-z0-9\s-]/g,'').replace(/\s+/g,'-').replace(/-+/g,'-').replace(/^-+|-+$/g,'').slice(0,90)||'article';
const artFmt=(ms,lang)=>new Date(Number(ms||Date.now())).toLocaleDateString(lang==='hi'?'hi-IN':'en-GB',{day:'numeric',month:'long',year:'numeric',timeZone:'Asia/Kolkata'});
function artRender(r,a,draft){const lang=(r.locals.L&&r.locals.L._lang)||'en';const pub=a.published||a.created;
 const bodyHtml=md.render(a.body||'');
 const desc=(a.summary&&String(a.summary).trim())||md.plain(a.body||'').slice(0,155);
 const ld={"@context":"https://schema.org","@type":"Article",headline:a.title,datePublished:new Date(Number(pub)).toISOString(),dateModified:new Date(Number(a.updated||pub)).toISOString(),publisher:{"@type":"Organization",name:SITE},mainEntityOfPage:BASE+'/articles/'+a.slug};
 if(a.topic)ld.articleSection=a.topic;
 if(a.cover)ld.image=a.cover;
 r.render('article',{a,bodyHtml,draft:!!draft,title:a.title+' | '+SITE,desc,canon:BASE+'/articles/'+a.slug,ld,
  iso:new Date(Number(pub)).toISOString(),pretty:artFmt(pub,lang),
  updatedPretty:(a.updated&&Number(a.updated)-Number(pub)>86400000)?artFmt(a.updated,lang):null,
  updatedIso:new Date(Number(a.updated||pub)).toISOString()})}
app.get('/articles',A(async(q,r)=>{
 const rows=await soft(()=>db.all("SELECT * FROM articles WHERE status='published' ORDER BY COALESCE(published,created) DESC",[]),[]);
 if(!rows.length)return r.render('articles',{list:[],topics:[],cur:'',count:0,empty:true,title:'Articles: guides and explanations | '+SITE,desc:'Long-form articles on coding, exam strategy and preparation, each with a published date.',canon:BASE+'/articles'});
 const lang=(r.locals.L&&r.locals.L._lang)||'en';
 const cur=q.query.topic?String(q.query.topic):'';
 const all=rows.map(a=>Object.assign({},a,{iso:new Date(Number(a.published||a.created)).toISOString(),pretty:artFmt(a.published||a.created,lang)}));
 const list=cur?all.filter(a=>(a.topic||'')===cur):all;
 const tm=new Map();all.forEach(a=>{const k=a.topic||'';tm.set(k,(tm.get(k)||0)+1)});
 const topics=[...tm.entries()].map(([topic,n])=>({topic,n}));
 r.render('articles',{list,topics,cur,count:all.length,title:'Articles: guides and explanations | '+SITE,
  desc:'Long-form articles on coding, exam strategy and preparation, each with a published date.',canon:BASE+'/articles'+(cur?('?topic='+encodeURIComponent(cur)):'')})}));
app.get('/articles/:slug',A(async(q,r)=>{
 const a=await db.get("SELECT * FROM articles WHERE slug=? AND status='published'",[q.params.slug]);
 if(!a)return r.status(404).render('msg',{h:'Article not found',title:'Article not found | '+SITE,desc:'',ld:null,canon:BASE+'/articles'});
 artRender(r,a,false)}));
// ---- django tutorial ----
const tut=require('./lib/tutorial');
app.get('/tutorial',(q,r)=>{const d=tut.data();const f=(d.flat&&d.flat[0])?tut.find(d.flat[0].slug):null;
 if(!f)return r.status(404).render('msg',{h:'Topic not found',p:'That tutorial page does not exist yet.',title:'Django tutorial | '+SITE,desc:'',ld:null,canon:BASE+'/tutorial'});
 const t=f.t;
 r.render('tutorial',{d:f.data,cur:t,prev:f.prev,next:f.next,html:tut.blocks(t.blocks),
  title:t.title+' - Django tutorial | '+SITE,desc:t.summary||'',canon:BASE+'/tutorial'})});
app.get('/tutorial/:slug',(q,r)=>{const f=tut.find(q.params.slug);
 if(!f)return r.status(404).render('msg',{h:'Topic not found',p:'That tutorial page does not exist yet.',title:'Django tutorial | '+SITE,desc:'',ld:null,canon:BASE+'/tutorial'});
 const t=f.t;
 r.render('tutorial',{d:f.data,cur:t,prev:f.prev,next:f.next,html:tut.blocks(t.blocks),
  title:t.title+' - Django tutorial | '+SITE,desc:t.summary||'',canon:BASE+'/tutorial/'+t.slug})});
// auth
const validEmail=e=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e||'');
app.get('/register',(q,r)=>r.render('auth',{mode:'register',title:'Register | '+SITE,next:q.query.next||''}));
app.post('/register',rl('reg',10,9e5),A(async(q,r)=>{const{name,email,password}=q.body,next=q.body.next||'';const bad=m=>r.render('auth',{mode:'register',msg:m,title:'Register',next});
 if(!name||!validEmail(email)||!password||password.length<8)return bad('Enter name, a valid email and a password of at least 8 characters');
 if(await db.get('SELECT id FROM users WHERE email=?',[email.toLowerCase().trim()]))return bad('Email already registered');
 const role='student'; /* admin is never granted by public signup; see ADMIN_EMAIL */
 const i=await db.run('INSERT INTO users(name,email,hash,role) VALUES(?,?,?,?)',[name.trim().slice(0,80),email.toLowerCase().trim(),bcrypt.hashSync(password,10),role]);
 q.session.regenerate(()=>{q.session.user={id:i.id,name:name.trim(),email:email.toLowerCase().trim(),role};r.redirect(next.startsWith('/')&&!next.startsWith('//')?next:'/dashboard')})}));
app.get('/login',(q,r)=>r.render('auth',{mode:'login',title:'Login | '+SITE,next:q.query.next||''}));
app.post('/login',rl('login',10,9e5),A(async(q,r)=>{const u=await db.get('SELECT * FROM users WHERE email=?',[(q.body.email||'').toLowerCase().trim()]);const next=q.body.next||'';
 if(!u||!bcrypt.compareSync(q.body.password||'',u.hash))return r.render('auth',{mode:'login',msg:tr(q,'auth_wrong'),title:'Login',next});
 q.session.regenerate(()=>{q.session.user={id:u.id,name:u.name,email:u.email,role:u.role};r.redirect(next.startsWith('/')&&!next.startsWith('//')?next:'/dashboard')})}));
app.post('/logout',(q,r)=>q.session.destroy(()=>r.redirect('/')));
app.get('/forgot',(q,r)=>r.render('forgot',{title:'Forgot password | '+SITE,sent:false,devLink:null}));
app.post('/forgot',rl('forgot',5,9e5),A(async(q,r)=>{const email=(q.body.email||'').toLowerCase().trim();const u=await db.get('SELECT * FROM users WHERE email=?',[email]);let devLink=null;
 if(u){const tok=crypto.randomBytes(32).toString('hex');await db.run('INSERT INTO resets(user_id,token_hash,exp) VALUES(?,?,?)',[u.id,crypto.createHash('sha256').update(tok).digest('hex'),Date.now()+36e5]);
  const link=`${BASE}/reset/${tok}`;const m=await sendMail(u.email,`${SITE} password reset`,`Hi ${u.name},\n\nUse this link to set a new password (valid for 1 hour):\n${link}\n\nIf you did not ask for this, ignore this email.`);if(m.dev&&!PROD)devLink=link}
 r.render('forgot',{title:'Forgot password',sent:true,devLink})}));
async function resetRow(tok){return db.get('SELECT * FROM resets WHERE token_hash=? AND used=0 AND exp>?',[crypto.createHash('sha256').update(tok||'').digest('hex'),Date.now()])}
app.get('/reset/:tok',A(async(q,r)=>r.render('reset',{ok:!!await resetRow(q.params.tok),tok:q.params.tok,title:'Reset password',desc:''})));
app.post('/reset/:tok',rl('reset',10,9e5),A(async(q,r)=>{const row=await resetRow(q.params.tok);if(!row||!q.body.password||q.body.password.length<8)return r.render('reset',{ok:!!row,tok:q.params.tok,msg:row?tr(q,'auth_short'):null,title:'Reset password'});
 await db.run('UPDATE users SET hash=? WHERE id=?',[bcrypt.hashSync(q.body.password,10),row.user_id]);await db.run('UPDATE resets SET used=1 WHERE id=?',[row.id]);r.render('msg',{h:tr(q,'auth_done_h'),p:tr(q,'auth_done_p')})}));
app.get('/dashboard',need,A(async(q,r)=>{const uid=q.session.user.id;
 const a=await db.all('SELECT a.*,t.title,t.slug FROM attempts a JOIN tests t ON t.id=a.test_id WHERE user_id=? ORDER BY a.id DESC',[uid]);
 const reqs=await db.all('SELECT id,exam,lang,status,created,mock_url FROM mock_requests WHERE user_id=? ORDER BY id DESC LIMIT 20',[uid]);
 const mx={};(await db.all('SELECT test_id,SUM(marks) m,COUNT(*) c FROM questions GROUP BY test_id')).forEach(x=>{mx[x.test_id]={max:N(x.m),n:N(x.c)}});
 const done=a.filter(x=>x.submitted);
 let corr=0,wrong=0,skip=0,sumPct=0,best=null,timed=0;const secAgg={};
 done.forEach(x=>{let d=[];try{d=JSON.parse(x.detail||'[]')}catch(e){}
  d.forEach(o=>{const k=o.section||'General';secAgg[k]=secAgg[k]||{correct:0,wrong:0,skipped:0};if(secAgg[k][o.st]!=null)secAgg[k][o.st]++;
   if(o.st==='correct')corr++;else if(o.st==='wrong')wrong++;else skip++});
  const mm=(mx[x.test_id]||{}).max||0;x.pct=mm?Math.round(N(x.score)/mm*1000)/10:0;sumPct+=x.pct;
  if(best===null||x.pct>best)best=x.pct;timed+=Math.max(0,(N(x.submitted)-N(x.started))/1000)});
 // study streak: distinct IST days with a submitted attempt
 const dayKey=(ms)=>{try{return new Date(N(ms)).toLocaleDateString('en-CA',{timeZone:'Asia/Kolkata'})}catch(e){return new Date(N(ms)).toISOString().slice(0,10)}};
 const daySet=new Set(done.map(x=>dayKey(x.submitted)));
 const todayKey=dayKey(Date.now());
 const shift=(k,n)=>{const d=new Date(k+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)};
 let cur=0,anchor=todayKey;
 if(!daySet.has(anchor))anchor=shift(todayKey,-1);
 while(daySet.has(anchor)){cur++;anchor=shift(anchor,-1)}
 const sorted=[...daySet].sort();let longest=0,run=0,prev=null;
 sorted.forEach(k=>{run=(prev&&shift(prev,1)===k)?run+1:1;if(run>longest)longest=run;prev=k});
 const streak={cur,longest,doneToday:daySet.has(todayKey)};
 const stats={n:done.length,total:a.length,avg:done.length?Math.round(sumPct/done.length*10)/10:null,best,
  acc:(corr+wrong)?Math.round(corr/(corr+wrong)*1000)/10:null,corr,wrong,skip,mins:Math.round(timed/60)};
 const secs=Object.keys(secAgg).filter(k=>secAgg[k].correct+secAgg[k].wrong>0).map(k=>({name:k,...secAgg[k],acc:(secAgg[k].correct+secAgg[k].wrong)?Math.round(secAgg[k].correct/(secAgg[k].correct+secAgg[k].wrong)*100):null})).sort((x,y)=>(x.acc==null?101:x.acc)-(y.acc==null?101:y.acc));
 r.render('dashboard',{a,reqs,stats,secs,streak,title:'My Dashboard'})}));
// ---- practice my mistakes: wrong or skipped MCQs from the latest attempt of each mock ----
app.get('/practice/mistakes',need,A(async(q,r)=>{
 const atts=await db.all('SELECT id,test_id,detail,submitted FROM attempts WHERE user_id=? AND submitted IS NOT NULL ORDER BY submitted DESC',[q.session.user.id]);
 const seen=new Set(),ids=[];
 for(const a of atts){if(seen.has(a.test_id))continue;seen.add(a.test_id);let det=[];try{det=JSON.parse(a.detail||'[]')}catch(e){}
  det.forEach(d=>{if(d&&(d.st==='wrong'||d.st==='skipped'))ids.push(d.id)})}
 let qs=[];
 if(ids.length){const pick=ids.slice(0,400);const ph=pick.map(()=>'?').join(',');
  qs=(await db.all(`SELECT q.id,q.text,q.options,q.answer,q.explanation,q.type,t.title tt,t.slug ts FROM questions q JOIN tests t ON t.id=q.test_id WHERE q.id IN (${ph}) AND q.type='MCQ'`,pick)).map(x=>({...x,options:JSON.parse(x.options||'[]'),answer:JSON.parse(x.answer)}));
  qs.sort((a,b)=>pick.indexOf(a.id)-pick.indexOf(b.id))}
 const total=qs.length;qs=qs.slice(0,10);
 r.set('Cache-Control','no-store');
 r.render('mistakes',{qs,total,title:'Practice my mistakes | '+SITE,desc:'',canon:BASE+'/practice/mistakes',noindex:true})}));
// leaderboard for one mock
app.get('/mock/:slug/leaderboard',A(async(q,r)=>{
 const t=await db.get('SELECT t.*,e.name en FROM tests t JOIN exams e ON e.id=t.exam_id WHERE t.slug=?',[q.params.slug]);
 if(!t)return r.sendStatus(404);
 const mx=(await db.get('SELECT COALESCE(SUM(marks),0) m FROM questions WHERE test_id=?',[t.id])).m||0;
 const board=await db.all("SELECT user_id,score,ms,name,rn FROM (SELECT a.user_id,a.score,(a.submitted-a.started) ms,u.name,ROW_NUMBER() OVER (PARTITION BY a.user_id ORDER BY a.score DESC,(a.submitted-a.started) ASC) rn FROM attempts a JOIN users u ON u.id=a.user_id WHERE a.test_id=? AND a.submitted IS NOT NULL AND COALESCE(u.role,'student')<>'admin' AND u.email NOT LIKE '%@test.local' AND u.email NOT LIKE '%@example.com' AND u.email NOT LIKE '%@test.invalid') z WHERE rn=1 ORDER BY score DESC,ms ASC LIMIT 100",[t.id]);
 const me=q.session.user?q.session.user.id:null;
 const myRow=me?board.find(x=>x.user_id===me):null;
 r.render('leaderboard',{t,mx,board,me,myRow,title:'Leaderboard: '+t.title,desc:'Top scores on '+t.title+' on HariPrep, best attempt per candidate, score first then time.',canon:BASE+'/mock/'+t.slug+'/leaderboard'})}));
// attempts
app.get('/mock/:slug/start',need,A(async(q,r)=>{const t=await db.get('SELECT * FROM tests WHERE slug=?',[q.params.slug]);if(!t)return r.sendStatus(404);
 let a=await db.get('SELECT * FROM attempts WHERE user_id=? AND test_id=? AND submitted IS NULL',[q.session.user.id,t.id]);
 if(a&&Date.now()-N(a.started)>(t.duration*60+60)*1000){await finish(a);a=null}
 if(!a)a={id:(await db.run('INSERT INTO attempts(user_id,test_id,started) VALUES(?,?,?)',[q.session.user.id,t.id,Date.now()])).id};r.redirect('/attempt/'+a.id)}));
const own=(q,id)=>db.get('SELECT * FROM attempts WHERE id=? AND user_id=?',[id,q.session.user.id]);
app.get('/attempt/:id',need,A(async(q,r)=>{const a=await own(q,q.params.id);if(!a)return r.sendStatus(404);if(a.submitted)return r.redirect('/result/'+a.id);
 const t=await db.get('SELECT t.*,e.name en,e.ui_type FROM tests t JOIN exams e ON e.id=t.exam_id WHERE t.id=?',[a.test_id]);
 const qs=(await db.all('SELECT id,section,type,text,options,marks,neg FROM questions WHERE test_id=? ORDER BY COALESCE(ord,id),id',[t.id])).map(x=>({...x,options:JSON.parse(x.options||'[]')}));
 const left=Math.max(0,t.duration*60-Math.floor((Date.now()-N(a.started))/1000));
 r.render('player',{t,qs,a,left,saved:JSON.parse(a.answers||'{}'),TH:THEMES[t.ui_type]||THEMES.gate,secTimes:t.sec_times?JSON.parse(t.sec_times):null})}));
app.post('/attempt/:id/save',need,A(async(q,r)=>{const a=await own(q,q.params.id);if(!a||a.submitted)return r.sendStatus(400);await db.run('UPDATE attempts SET answers=?,times=? WHERE id=?',[JSON.stringify(q.body.answers||{}),q.body.times?JSON.stringify(q.body.times):(a.times||null),a.id]);r.json({ok:1})}));
async function score(testId,answers){const qs=await db.all('SELECT * FROM questions WHERE test_id=? ORDER BY COALESCE(ord,id),id',[testId]);const tr=await db.get('SELECT skip_opt FROM tests WHERE id=?',[testId]);const sk=tr&&N(tr.skip_opt)?1:0;let s=0;const det=qs.map(x=>{const g=answers[x.id];const ans=JSON.parse(x.answer);let st='skipped',m=0;
 const nopt=(()=>{try{return JSON.parse(x.options||'[]').length}catch(e){return 0}})();
 const noTry=sk&&nopt>1&&g!==undefined&&g!==null&&g!==''&&+g===nopt-1;
 if(!noTry&&g!==undefined&&g!==null&&g!==''&&!(Array.isArray(g)&&!g.length)){let ok=false;
  if(x.type==='CODE'){let tt=1;try{tt=JSON.parse(x.options).tests.length||1}catch(e){}const p=Math.max(0,Math.min(tt,Math.floor(N(g&&g.p)||0)));st=p===tt?'correct':'wrong';m=fix(N(x.marks)*p/tt);s+=m;return{id:x.id,section:x.section,st,m}}
  if(x.type==='MCQ')ok=+g===+ans;else if(x.type==='MSQ')ok=Array.isArray(g)&&JSON.stringify(g.map(Number).sort())===JSON.stringify(ans.map(Number).sort());else if(Array.isArray(ans)){const v=parseFloat(g);ok=!isNaN(v)&&v>=ans[0]-1e-9&&v<=ans[1]+1e-9}else ok=Math.abs(parseFloat(g)-parseFloat(ans))<1e-6;
  if(ok){st='correct';m=N(x.marks)}else{st='wrong';m=x.type==='MCQ'?-N(x.neg):0}}
 s+=m;return{id:x.id,section:x.section,st,m}});return{score:fix(s),det}}
async function finish(a,posted,times){const t=await db.get('SELECT * FROM tests WHERE id=?',[a.test_id]);const late=(Date.now()-N(a.started))/1000>t.duration*60+30;
 const use=late||!posted?JSON.parse(a.answers||'{}'):posted;const res=await score(a.test_id,use);const share=a.share||crypto.randomBytes(9).toString('hex');const tm=times?JSON.stringify(times):(a.times||null);
 await db.run('UPDATE attempts SET answers=?,score=?,submitted=?,detail=?,times=?,share=? WHERE id=?',[JSON.stringify(use),res.score,Date.now(),JSON.stringify(res.det),tm,share,a.id])}
app.post('/attempt/:id/submit',need,A(async(q,r)=>{const a=await own(q,q.params.id);if(!a)return r.sendStatus(404);if(!a.submitted)await finish(a,q.body.answers,q.body.times);r.json({ok:1,url:'/result/'+a.id})}));
app.get('/result/:id',need,A(async(q,r)=>{const a=await own(q,q.params.id);if(!a||!a.submitted)return r.redirect('/dashboard');const t=await db.get('SELECT * FROM tests WHERE id=?',[a.test_id]);
 const detAll=JSON.parse(a.detail);const qs=await db.all('SELECT * FROM questions WHERE test_id=? ORDER BY COALESCE(ord,id),id',[t.id]);const total=qs.reduce((s,x)=>s+N(x.marks),0);
 const detById={};detAll.forEach(d=>{detById[d.id]=d});
 const det=(detAll.length===qs.length&&qs.every(x=>detById[x.id]))?qs.map(x=>detById[x.id]):qs.map((x,i)=>detAll[i]||{id:x.id,section:x.section,st:'unknown',m:0});
 const sec={};det.forEach(d=>{sec[d.section]=sec[d.section]||{correct:0,wrong:0,skipped:0,score:0};sec[d.section][d.st]++;sec[d.section].score+=d.m});
 const rank=await db.get('SELECT count(*) c FROM attempts WHERE test_id=? AND submitted IS NOT NULL AND score>?',[t.id,a.score]);const tot=await db.get('SELECT count(*) c FROM attempts WHERE test_id=? AND submitted IS NOT NULL',[t.id]);
 const ag=await db.get('SELECT count(*) c, avg(score) av FROM attempts WHERE test_id=? AND submitted IS NOT NULL',[t.id]);
 let times={};try{times=JSON.parse(a.times||'{}')}catch(e){}
 r.render('result',{a,t,det,qs,total,sec,times,ans:JSON.parse(a.answers||'{}'),rank:N(rank.c)+1,tot:N(tot.c),nAtt:N(ag.c),avgScore:ag.av==null?null:Math.round(N(ag.av)*100)/100,mins:Math.round((N(a.submitted)-N(a.started))/6e3)/10,title:'Result - '+t.title})}));
// admin
function parseCSV(s){const rows=[];let row=[],f='',inq=false;for(let i=0;i<s.length;i++){const c=s[i];if(inq){if(c=='"'){if(s[i+1]=='"'){f+='"';i++}else inq=false}else f+=c}else if(c=='"')inq=true;else if(c==','){row.push(f);f=''}else if(c=='\n'||c=='\r'){if(c=='\r'&&s[i+1]=='\n')i++;row.push(f);f='';if(row.some(x=>x.trim()))rows.push(row);row=[]}else f+=c}row.push(f);if(row.some(x=>x.trim()))rows.push(row);return rows}
const LET='ABCDEF';

// ---- mock requests: login required; PDF (optional) stored in the database; per-request message thread; admin-only PDF ----
const MAXPDF=15*1024*1024;
const tooBig=(q,r,n)=>express.raw({type:'application/pdf',limit:MAXPDF})(q,r,e=>e&&e.type==='entity.too.large'?r.status(413).json({error:'File is too large. Maximum 15 MB.'}):n(e));
const uid=q=>q.session.user.id;
app.get('/request-mock',need,A(async(q,r)=>{const mine=await db.all('SELECT m.id,m.exam,m.status,m.created,m.mock_url,(SELECT count(*) FROM mock_messages x WHERE x.request_id=m.id) nm,(SELECT sender FROM mock_messages x WHERE x.request_id=m.id ORDER BY x.id DESC LIMIT 1) last FROM mock_requests m WHERE m.user_id=? ORDER BY m.id DESC LIMIT 30',[uid(q)]);r.render('request_mock',{mine,title:'Request a mock | '+SITE,desc:'Ask for a mock test with a PDF or a message.',canon:BASE+'/request-mock',noindex:true})}));
app.post('/request-mock',need,rl('reqmock',8,36e5),tooBig,A(async(q,r)=>{
 let exam,msg,pdf=null;const js=q.is('application/json');
 if(js){exam=String(q.body.exam||'');msg=String(q.body.message||'')}
 else{const b=Buffer.isBuffer(q.body)?q.body:null;exam=String(q.query.exam||'');msg=String(q.query.note||'');
  if(!b||!b.length)return r.status(400).json({error:'Please choose a PDF file or write a message.'});
  if(b.slice(0,5).toString('latin1')!=='%PDF-')return r.status(400).json({error:'Only PDF files are accepted.'});pdf=b}
 exam=exam.trim().slice(0,150);msg=msg.trim().slice(0,2000);
 if(!exam)return r.status(400).json({error:'Please enter the exam name.'});
 if(!pdf&&!msg)return r.status(400).json({error:'Please write a message or attach a PDF.'});
 const n=await db.get('SELECT count(*) c FROM mock_requests WHERE user_id=? AND created>?',[uid(q),Date.now()-864e5]);if(Number(n.c)>=10)return r.status(429).json({error:'Daily request limit reached. Please try again tomorrow.'});
 const fn=String(q.query.filename||'upload.pdf').replace(/[^\w.\- ]+/g,'_').slice(0,100),now=Date.now();
 const rawLang=js?(q.body&&q.body.lang):(q.query&&q.query.lang);const lv=String(rawLang||'').toLowerCase();const rqLang=lv==='hi'||lv==='hindi'?'Hindi':lv==='en'||lv==='english'?'English':(rawLang?String(rawLang).slice(0,40):null);
 const x=await db.run('INSERT INTO mock_requests(user_id,exam,note,filename,size,pdf,status,created,lang) VALUES(?,?,?,?,?,?,?,?,?)',[uid(q),exam,msg,pdf?fn:null,pdf?pdf.length:0,pdf,'pending',now,rqLang]);
 await db.run('INSERT INTO mock_messages(request_id,sender,body,created) VALUES(?,?,?,?)',[x.id,'user',msg||'(PDF attached)',now]);
 r.json({ok:1,id:x.id})}));
const myReq=async(q)=>db.get('SELECT id,exam,status,created,mock_url,filename,size FROM mock_requests WHERE id=? AND user_id=?',[N(q.params.id),uid(q)]);
app.get('/request-mock/:id',need,A(async(q,r)=>{const m=await myReq(q);if(!m)return r.status(404).render('msg',{h:'Not found'});const msgs=await db.all('SELECT sender,body,created FROM mock_messages WHERE request_id=? ORDER BY id',[m.id]);r.render('request_thread',{m,msgs,title:'Mock request | '+SITE,desc:'',canon:BASE+'/request-mock',noindex:true})}));
app.post('/request-mock/:id/message',need,rl('reqmsg',40,36e5),A(async(q,r)=>{const m=await myReq(q);if(!m)return r.status(404).render('msg',{h:'Not found'});const t=String(q.body.message||'').trim().slice(0,2000);
 const c=await db.get('SELECT count(*) c FROM mock_messages WHERE request_id=?',[m.id]);
 if(t&&Number(c.c)<200){await db.run('INSERT INTO mock_messages(request_id,sender,body,created) VALUES(?,?,?,?)',[m.id,'user',t,Date.now()]);if(m.status==='done')await db.run("UPDATE mock_requests SET status='pending',done_at=NULL WHERE id=?",[m.id])}
 r.redirect('/request-mock/'+m.id)}));
app.get('/admin/requests',need,adm,A(async(q,r)=>{const rows=await db.all("SELECT m.id,m.exam,m.filename,m.size,m.status,m.created,m.mock_url,u.name uname,u.email uemail,(SELECT count(*) FROM mock_messages x WHERE x.request_id=m.id) nm,(SELECT sender FROM mock_messages x WHERE x.request_id=m.id ORDER BY x.id DESC LIMIT 1) last,(SELECT body FROM mock_messages x WHERE x.request_id=m.id ORDER BY x.id DESC LIMIT 1) lastbody FROM mock_requests m LEFT JOIN users u ON u.id=m.user_id ORDER BY m.id DESC LIMIT 300");r.render('admin_requests',{rows,title:'Mock requests',flash:q.query.m||null})}));
app.get('/admin/requests/:id',need,adm,A(async(q,r)=>{const m=await db.get('SELECT m.id,m.exam,m.filename,m.size,m.status,m.created,m.mock_url,u.name uname,u.email uemail FROM mock_requests m LEFT JOIN users u ON u.id=m.user_id WHERE m.id=?',[N(q.params.id)]);if(!m)return r.status(404).render('msg',{h:'Not found'});const msgs=await db.all('SELECT sender,body,created FROM mock_messages WHERE request_id=? ORDER BY id',[m.id]);r.render('admin_request',{m,msgs,title:'Mock request #'+m.id,flash:q.query.m||null})}));
app.get('/admin/requests/:id/pdf',need,adm,A(async(q,r)=>{const m=await db.get('SELECT filename,pdf FROM mock_requests WHERE id=?',[N(q.params.id)]);if(!m||!m.pdf)return r.status(404).render('msg',{h:'No PDF attached'});
 r.set({'Content-Type':'application/pdf','Content-Disposition':'attachment; filename="'+String(m.filename||'request.pdf').replace(/"/g,'')+'"','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'});r.send(Buffer.from(m.pdf))}));
const push=require('./push');
const reminders=require('./lib/reminders');
app.get('/api/push/csrf',need,(q,r)=>r.json({csrf:q.session.csrf}));
app.post('/api/push/register',need,A(async(q,r)=>{const t=String(q.body.token||'').slice(0,400);if(t.length<20)return r.sendStatus(400);await db.run('DELETE FROM push_tokens WHERE token=?',[t]);await db.run('INSERT INTO push_tokens(token,user_id,created) VALUES(?,?,?)',[t,uid(q),Date.now()]);r.json({ok:1})}));
app.post('/api/push/unregister',need,A(async(q,r)=>{await db.run('DELETE FROM push_tokens WHERE token=?',[String(q.body.token||'')]);r.json({ok:1})}));
// Planner reminders, so a reminder can reach a signed-in student's phone while the page is
// closed. The browser sends its upcoming reminders; the server keeps them and a scheduler
// sends each one once. A no-op (push:false) when the server has no Firebase credentials.
app.post('/api/push/reminders',need,A(async(q,r)=>{
 const items=Array.isArray(q.body&&q.body.items)?q.body.items.slice(0,25):[];
 try{const n=await reminders.replace(db,uid(q),items);r.json({ok:1,push:reminders.on(),n})}
 catch(e){console.error('reminders: save failed',e&&e.message);r.json({ok:0,push:reminders.on(),n:0})}}));
// The scheduler tick. Called by the server's own timer and by the keep-alive ping, so a
// reminder still goes out when Render has been asleep. Safe to call as often as you like.
app.all('/api/push/tick',A(async(q,r)=>{let n=0;try{n=await reminders.tick(db)}catch(e){}r.json({ok:1,sent:n,pending:reminders.pending(),push:reminders.on()})}));
app.post('/admin/requests/:id/reply',need,adm,A(async(q,r)=>{const id=N(q.params.id),t=String(q.body.message||'').trim().slice(0,4000);if(!await db.get('SELECT id FROM mock_requests WHERE id=?',[id]))return r.status(404).render('msg',{h:'Not found'});
 if(t){await db.run('INSERT INTO mock_messages(request_id,sender,body,created) VALUES(?,?,?,?)',[id,'admin',t,Date.now()]);const o=await db.get('SELECT user_id FROM mock_requests WHERE id=?',[id]);if(o)push(db,o.user_id,'New reply on your mock request',t,'/request-mock/'+id).catch(()=>{})}r.redirect('/admin/requests/'+id+'?m=Reply sent')}));
app.post('/admin/requests/:id/status',need,adm,A(async(q,r)=>{const id=N(q.params.id),st=q.body.status==='pending'?'pending':'done';const u=String(q.body.mock_url||'').trim().slice(0,300);
 if(u&&!/^\/[A-Za-z0-9\/_\-.?=&]*$/.test(u)&&!/^https:\/\/[^\s]+$/.test(u))return r.redirect('/admin/requests/'+id+'?m='+encodeURIComponent('Mock link must start with / or https://'));
 await db.run('UPDATE mock_requests SET status=?,done_at=?,mock_url=? WHERE id=?',[st,st==='done'?Date.now():null,u||null,id]);{if(st==='done'){const o=await db.get('SELECT user_id FROM mock_requests WHERE id=?',[id]);if(o)push(db,o.user_id,'Your mock request is ready',u?'Tap to open your mock.':'Your request was marked done.',u&&u[0]==='/'?u:'/request-mock/'+id).catch(()=>{})}r.redirect('/admin/requests/'+id+'?m=Saved')}}));
async function cardData(token){const a=await db.get('SELECT * FROM attempts WHERE share=? AND submitted IS NOT NULL',[String(token||'')]);if(!a)return null;
 const t=await db.get('SELECT * FROM tests WHERE id=?',[a.test_id]);const qs=await db.all('SELECT marks FROM questions WHERE test_id=?',[t.id]);const total=qs.reduce((s,x)=>s+N(x.marks),0);
 const det=JSON.parse(a.detail||'[]');const T={correct:0,wrong:0,skipped:0};det.forEach(d=>{T[d.st]=(T[d.st]||0)+1});const att=T.correct+T.wrong;
 return{a,t,total,T,acc:att?Math.round(T.correct*1000/att)/10:0}}
const xe=(x)=>String(x).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
let _resvg=null;try{_resvg=require('@resvg/resvg-js')}catch(e){console.error('resvg missing',e&&e.message)}
app.get('/card/:token.png',A(async(q,r)=>{const c=await cardData(q.params.token);if(!c||!_resvg)return r.sendStatus(404);
 const path=require('path');const {a,t,total,T,acc}=c;
 let title=String(t.title);if(title.length>46){const cut=title.slice(0,46);title=cut.slice(0,cut.lastIndexOf(' ')>20?cut.lastIndexOf(' '):46)+'...'}
 const sc=String(Math.round(N(a.score)*100)/100);
 const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3f1010"/><stop offset="1" stop-color="#7a2a22"/></linearGradient></defs>
<rect width="1200" height="630" fill="url(#g)"/><rect width="14" height="630" fill="#f0ae06"/>
<text x="70" y="96" font-family="Rajdhani" font-weight="700" font-size="40" fill="#f0ae06" letter-spacing="4">HARIPREP SCORE CARD</text>
<text x="70" y="170" font-family="Rajdhani" font-weight="700" font-size="52" fill="#ffffff">${xe(title)}</text>
<text x="70" y="370" font-family="Rajdhani" font-weight="700" font-size="190" fill="#ffffff">${xe(sc)}</text>
<text x="${70+Math.max(1,sc.length)*98+20}" y="370" font-family="Rajdhani" font-weight="700" font-size="64" fill="#f0ae06">/ ${xe(Math.round(total*100)/100)}</text>
<text x="70" y="450" font-family="Inter" font-size="38" fill="#ecd9d5">${xe(acc)}% accuracy  |  ${T.correct} correct  |  ${T.wrong} wrong  |  ${T.skipped} skipped</text>
<rect x="70" y="520" width="1060" height="2" fill="#f0ae06" opacity=".6"/>
<text x="70" y="580" font-family="Inter" font-size="30" fill="#ecd9d5">Free mock tests at hariprep.onrender.com</text>
</svg>`;
 const png=new _resvg.Resvg(svg,{font:{fontFiles:[path.join(__dirname,'fonts','Rajdhani-Bold.ttf'),path.join(__dirname,'fonts','Inter.ttf')],loadSystemFonts:false,defaultFontFamily:'Inter'}}).render().asPng();
 r.set('Cache-Control','public, max-age=86400').type('png').send(Buffer.from(png))}));
app.get('/card/:token',A(async(q,r)=>{const a=await db.get('SELECT * FROM attempts WHERE share=? AND submitted IS NOT NULL',[String(q.params.token||'')]);
 if(!a)return r.status(404).render('msg',{h:'Card not found',p:'This score card link is not valid.'});
 const t=await db.get('SELECT * FROM tests WHERE id=?',[a.test_id]);const qs=await db.all('SELECT marks FROM questions WHERE test_id=?',[t.id]);const total=qs.reduce((s,x)=>s+N(x.marks),0);
 const det=JSON.parse(a.detail||'[]');const T={correct:0,wrong:0,skipped:0};det.forEach(d=>{T[d.st]=(T[d.st]||0)+1});const att=T.correct+T.wrong;
 r.render('card',{ogimg:BASE+'/card/'+a.share+'.png',t,total,a,T,acc:att?Math.round(T.correct*1000/att)/10:0,title:t.title+' score card | '+SITE,desc:'A HariPrep score card for '+t.title+'. No personal details.',canon:BASE+'/card/'+a.share})}));
app.get('/admin/papers/:id',need,adm,A(async(q,r)=>{
 const p=await db.get('SELECT * FROM papers WHERE id=?',[N(q.params.id)]);if(!p)return r.status(404).render('msg',{h:tr(q,'pg_404_h')});
 let list=[];try{list=JSON.parse(p.questions||'[]')}catch(e){}
 const chk=papers.check(list);const bad=new Set();
 chk.reasons.forEach(function(x){const m=/^Q(\d+)/.exec(x);if(m)bad.add(Number(m[1]))});
 const qs=list.filter(function(x){return bad.has(x.n)});
 r.render('admin_paper',{p,qs,chk,total:list.length,title:'Paper #'+p.id+' | '+SITE,desc:'',canon:BASE+'/admin/papers',noindex:true,flash:q.query.m||null})}));
app.post('/admin/papers/:id/fix',need,adm,A(async(q,r)=>{
 const p=await db.get('SELECT * FROM papers WHERE id=?',[N(q.params.id)]);if(!p)return r.redirect('/admin/papers?m=Paper not found');
 let list=[];try{list=JSON.parse(p.questions||'[]')}catch(e){}
 const n=N(q.body.qn);const item=list.filter(function(x){return x.n===n})[0];
 if(item){
  const o=[q.body.o1,q.body.o2,q.body.o3,q.body.o4].map(function(x){return String(x||'').replace(/\s+/g,' ').trim()});
  const c=N(q.body.correct);
  item.o=o;if(c>=1&&c<=4)item.correct=c;
  if(q.body.qtext)item.q=String(q.body.qtext).replace(/\s+/g,' ').trim();
  await db.run('UPDATE papers SET questions=?,nq=?,updated=? WHERE id=?',[JSON.stringify(list),list.length,Date.now(),p.id])}
 const chk=papers.check(list);
 if(!chk.ok)return r.redirect('/admin/papers/'+p.id+'?m='+encodeURIComponent('Still not publishable: '+chk.reasons.slice(0,4).join('; ')));
 const out=await papers.publishOne(db,Object.assign({},p,{questions:JSON.stringify(list)}));
 const msg=out.state==='held'?'Still cannot publish: '+((out.reasons||[]).join('; ')):'Published as a mock.';
 r.redirect('/admin/papers?m='+encodeURIComponent(msg))}));
app.get('/admin/papers',need,adm,A(async(q,r)=>r.render('admin_papers',{title:'Paper library | '+SITE,desc:'',canon:BASE+'/admin/papers',flash:q.query.m||null,papers:await db.all('SELECT id,key,subject,exam_date,shift,nq,status,reason,test_id,uploads,created,updated FROM papers ORDER BY id DESC'),tests:await db.all('SELECT t.id,t.slug,t.title FROM tests t JOIN exams e ON e.id=t.exam_id WHERE e.slug=? ORDER BY t.id',['bihar-stet'])})));
app.post('/admin/papers/:id/publish',need,adm,A(async(q,r)=>{const p=await db.get('SELECT * FROM papers WHERE id=?',[N(q.params.id)]);if(!p)return r.redirect('/admin/papers?m=Paper not found');const out=await papers.publishOne(db,p);const msg=out.state==='held'?'Still cannot publish: '+((out.reasons||[]).join('; ')):'Published.';return r.redirect('/admin/papers?m='+encodeURIComponent(msg))}));
app.post('/admin/push/test',need,adm,A(async(q,r)=>{
 await db.run('INSERT INTO push_reminders(user_id,ckey,title,due,created) VALUES(?,?,?,?,?)',[uid(q),'test-'+Date.now(),'HariPrep test reminder',Date.now()+120000,Date.now()]);
 await reminders.load(db);
 r.redirect('/admin?m='+encodeURIComponent('Test reminder scheduled for 2 minutes from now'))}));
app.get('/admin',need,adm,A(async(q,r)=>{
 const one=async(sql,args)=>{const x=await db.get(sql,args||[]);return x?N(Object.values(x)[0]):0};
 const st={users:await one('SELECT count(*) c FROM users'),active7:await one('SELECT count(DISTINCT user_id) c FROM attempts WHERE submitted IS NOT NULL AND submitted>?',[Date.now()-7*864e5]),
  attempts:await one('SELECT count(*) c FROM attempts WHERE submitted IS NOT NULL'),papers:await one('SELECT count(*) c FROM papers'),pending:await one("SELECT count(*) c FROM mock_requests WHERE status='pending'"),reqs:await one('SELECT count(*) c FROM mock_requests')};
 const pst={on:reminders.on(),pending:reminders.pending(),
  devices:await one('SELECT count(*) c FROM push_tokens').catch(()=>0),
  upcoming:await one('SELECT count(*) c FROM push_reminders WHERE sent IS NULL AND due>?',[Date.now()]).catch(()=>0)};
 r.render('admin',{exams:await db.all('SELECT * FROM exams'),st,push:pst,tests:await db.all('SELECT t.*,e.name en,(SELECT count(*) FROM questions WHERE test_id=t.id) nq,(SELECT count(*) FROM attempts WHERE test_id=t.id AND submitted IS NOT NULL) att FROM tests t JOIN exams e ON e.id=t.exam_id'),title:'Admin',themes:Object.keys(THEMES),flash:q.query.m||null})}));
// ---- report a question ----
app.post('/report-question',need,rl('qrep',12,36e5),A(async(q,r)=>{r.set('Cache-Control','no-store');
 const qid=N(q.body&&q.body.question_id);const reason=String((q.body&&q.body.reason)||'').trim().slice(0,60);
 const note=String((q.body&&q.body.note)||'').trim().slice(0,500);
 if(!qid)return r.status(400).json({error:'No question'});
 if(!reason)return r.status(400).json({error:'Pick a reason'});
 const qq=await db.get('SELECT id FROM questions WHERE id=?',[qid]);if(!qq)return r.status(404).json({error:'Question not found'});
 const dup=await db.get("SELECT id FROM qreports WHERE question_id=? AND user_id=? AND status='open'",[qid,q.session.user.id]);
 if(dup)return r.json({ok:1,already:1});
 await db.run('INSERT INTO qreports(question_id,user_id,reason,note,status,created) VALUES(?,?,?,?,?,?)',[qid,q.session.user.id,reason,note,'open',Date.now()]);
 r.json({ok:1})}));
app.get('/admin/reports',need,adm,A(async(q,r)=>{
 const rows=await db.all("SELECT rep.id,rep.reason,rep.note,rep.status,rep.created,rep.question_id,u.email ue,q.text qt,t.title tt,t.slug ts FROM qreports rep LEFT JOIN users u ON u.id=rep.user_id LEFT JOIN questions q ON q.id=rep.question_id LEFT JOIN tests t ON t.id=q.test_id ORDER BY rep.status='open' DESC, rep.id DESC LIMIT 300");
 r.render('admin_reports',{rows,title:'Question reports | Admin',desc:'',canon:BASE+'/admin/reports',noindex:true,flash:q.query.m||null})}));
app.post('/admin/report/:id/close',need,adm,A(async(q,r)=>{await db.run("UPDATE qreports SET status='closed' WHERE id=?",[N(q.params.id)]);r.redirect('/admin/reports?m=Report closed')}));
app.get('/admin/audit/attempts',need,adm,A(async(q,r)=>{
 const T0=Date.parse('2026-12-10T09:59:16Z'), T1=Date.parse('2026-12-10T10:01:30Z');
 const tests=await db.all("SELECT t.id,t.slug,t.title FROM tests t JOIN papers p ON p.test_id=t.id AND p.status='published' GROUP BY t.id,t.slug,t.title ORDER BY t.title");
 const rows=[];let total=0;
 for(const t of tests){
  const one=async(sql,args)=>{const x=await db.get(sql,args);return x?N(Object.values(x)[0]):0};
  const pre=await one('SELECT count(*) c FROM attempts WHERE test_id=? AND submitted IS NOT NULL AND submitted<?',[t.id,T0]);
  const mid=await one('SELECT count(*) c FROM attempts WHERE test_id=? AND submitted IS NOT NULL AND submitted>=? AND submitted<?',[t.id,T0,T1]);
  const post=await one('SELECT count(*) c FROM attempts WHERE test_id=? AND submitted IS NOT NULL AND submitted>=?',[t.id,T1]);
  const preNonAdmin=await one("SELECT count(*) c FROM attempts a JOIN users u ON u.id=a.user_id WHERE a.test_id=? AND a.submitted IS NOT NULL AND a.submitted<? AND u.role<>'admin'",[t.id,T0]);
  const preNonAdminUsers=await one("SELECT count(DISTINCT a.user_id) c FROM attempts a JOIN users u ON u.id=a.user_id WHERE a.test_id=? AND a.submitted IS NOT NULL AND a.submitted<? AND u.role<>'admin'",[t.id,T0]);
  const preUsers=await one('SELECT count(DISTINCT user_id) c FROM attempts WHERE test_id=? AND submitted IS NOT NULL AND submitted<?',[t.id,T0]);
  total+=pre+mid+post;
  rows.push({title:t.title,pre:pre,mid:mid,post:post,preNonAdmin:preNonAdmin,preNonAdminUsers:preNonAdminUsers,preUsers:preUsers})}
 r.render('admin_audit',{rows:rows,total:total,fixPush:'10 Dec 2026, 3:29 pm IST',fixLive:'10 Dec 2026, 3:31 pm IST',title:'Answer-key audit',desc:'',canon:BASE+'/admin',noindex:true,flash:null})}));
app.post('/admin/user/:id/delete',need,adm,A(async(q,r)=>{
 const id=N(q.params.id);if(!id)return r.redirect('/admin/users?m=No such account');
 const u=await db.get('SELECT id,email,role FROM users WHERE id=?',[id]);if(!u)return r.redirect('/admin/users?m=No such account');
 if(q.session.user&&N(q.session.user.id)===id)return r.redirect('/admin/users?m=You cannot delete the account you are signed in with');
 if(u.role==='admin'){const a=await db.get("SELECT count(*) c FROM users WHERE role='admin'");if(N(a.c)<=1)return r.redirect('/admin/users?m=That is the last admin account')}
 const reqs=await db.all('SELECT id FROM mock_requests WHERE user_id=?',[id]);
 for(const m of reqs)await db.run('DELETE FROM mock_messages WHERE request_id=?',[m.id]);
 await db.run('DELETE FROM mock_requests WHERE user_id=?',[id]);
 await db.run('DELETE FROM attempts WHERE user_id=?',[id]);
 await db.run('DELETE FROM push_tokens WHERE user_id=?',[id]);
 await db.run('DELETE FROM resets WHERE user_id=?',[id]);
 await db.run('DELETE FROM sessions WHERE data LIKE ?',['%"id":'+id+',%']);
 await db.run('DELETE FROM users WHERE id=?',[id]);
 console.log('admin: deleted account',id);
 r.redirect('/admin/users?m=Account deleted with its attempts and requests')}));
app.get('/admin/users',need,adm,A(async(q,r)=>{const rows=await db.all("SELECT u.id,u.name,u.email,u.role,(SELECT count(*) FROM attempts a WHERE a.user_id=u.id) att,(SELECT count(*) FROM attempts a WHERE a.user_id=u.id AND a.submitted IS NOT NULL) done,(SELECT max(CASE WHEN a.submitted IS NOT NULL THEN a.submitted ELSE a.started END) FROM attempts a WHERE a.user_id=u.id) last,(SELECT count(*) FROM mock_requests m WHERE m.user_id=u.id) reqs FROM users u");
 rows.sort((x,y)=>((y.last||0)-(x.last||0))||(x.id-y.id));
 const st={users:rows.length,active7:rows.filter(x=>x.last&&N(x.last)>Date.now()-7*864e5).length,withAttempts:rows.filter(x=>N(x.done)>0).length};
 r.render('admin_users',{rows,st,title:'Users | Admin',desc:'',canon:BASE+'/admin/users',noindex:true})}));
app.post('/admin/exam',need,adm,A(async(q,r)=>{const b=q.body;const faqs=(b.faqs||'').split('\n').map(l=>l.split('|')).filter(x=>x.length>1).map(x=>({q:x[0].trim(),a:x.slice(1).join('|').trim()}));
 await db.run('INSERT INTO exams(slug,name,ui_type,description,pattern,syllabus,eligibility,faqs) VALUES(?,?,?,?,?,?,?,?)',[b.slug.trim(),b.name,b.ui_type,b.description,b.pattern,b.syllabus,b.eligibility,JSON.stringify(faqs)]);r.redirect('/admin?m=Exam added')}));
app.post('/admin/test',need,adm,A(async(q,r)=>{const b=q.body;let st=null;if(b.sec_times){const o={};b.sec_times.split(',').forEach(p=>{const[k,v]=p.split(':');if(k&&v)o[k.trim()]=N(v)});st=JSON.stringify(o)}
 await db.run('INSERT INTO tests(exam_id,slug,title,duration,sec_times) VALUES(?,?,?,?,?)',[N(b.exam_id),b.slug.trim(),b.title,N(b.duration),st]);r.redirect('/admin?m=Test added')}));
function qrow(b){const opts=(b.options||'').split('\n').map(s=>s.trim()).filter(Boolean);let ans;if(b.type==='NAT')ans=String(b.answer).trim();else if(b.type==='MSQ')ans=String(b.answer).split(/[,;]/).map(x=>/^\d+$/.test(x.trim())?N(x):LET.indexOf(x.trim().toUpperCase()));else ans=/^\d+$/.test(String(b.answer).trim())?N(b.answer):LET.indexOf(String(b.answer).trim().toUpperCase());return{opts,ans}}
app.post('/admin/question',need,adm,A(async(q,r)=>{const b=q.body,x=qrow(b);await db.run('INSERT INTO questions(test_id,section,type,text,options,answer,marks,neg) VALUES(?,?,?,?,?,?,?,?)',[N(b.test_id),b.section,b.type,b.text,JSON.stringify(x.opts),JSON.stringify(x.ans),N(b.marks),N(b.neg)]);r.redirect('/admin?m=Question added')}));
// CSV: section,type,text,A,B,C,D,answer,marks,neg   (answer: letter for MCQ, letters like A;C for MSQ, number for NAT)
app.post('/admin/import',need,adm,A(async(q,r)=>{const rows=parseCSV(q.body.csv||'');let ok=0,bad=[];const tid=N(q.body.test_id);
 for(let i=0;i<rows.length;i++){const c=rows[i];if(i==0&&/^section$/i.test(c[0].trim()))continue;try{const type=(c[1]||'').trim().toUpperCase();if(!['MCQ','MSQ','NAT'].includes(type)||!c[2]||!c[0]||c[7]===undefined)throw 0;
  const x=qrow({type,options:c.slice(3,7).join('\n'),answer:c[7]});if(type!=='NAT'&&(x.opts.length<2||[].concat(x.ans).some(a=>a<0||a>=x.opts.length)))throw 0;
  await db.run('INSERT INTO questions(test_id,section,type,text,options,answer,marks,neg) VALUES(?,?,?,?,?,?,?,?)',[tid,c[0].trim(),type,c[2].trim(),JSON.stringify(x.opts),JSON.stringify(x.ans),N(c[8])||1,N(c[9])||0]);ok++}catch(e){bad.push(i+1)}}
 r.redirect('/admin?m='+encodeURIComponent(`Imported ${ok} questions`+(bad.length?`, skipped rows: ${bad.join(',')}`:'')))}));
app.get('/admin/test/:id',need,adm,A(async(q,r)=>{const t=await db.get('SELECT * FROM tests WHERE id=?',[q.params.id]);if(!t)return r.sendStatus(404);r.render('admin_test',{t,qs:await db.all('SELECT * FROM questions WHERE test_id=? ORDER BY COALESCE(ord,id),id',[t.id]),title:'Admin test'})}));
app.post('/admin/question/:id/delete',need,adm,A(async(q,r)=>{const x=await db.get('SELECT test_id FROM questions WHERE id=?',[q.params.id]);await db.run('DELETE FROM questions WHERE id=?',[q.params.id]);r.redirect('/admin/test/'+(x?x.test_id:''))}));
app.post('/admin/post',need,adm,A(async(q,r)=>{const b=q.body;await db.run('INSERT INTO posts(slug,title,excerpt,body,created) VALUES(?,?,?,?,?)',[b.slug.trim(),b.title,b.excerpt,b.body,Date.now()]);r.redirect('/admin?m=Post added')}));
// ---- blog admin ----
async function postSlug(base,id){const root=slugify(base)||'post';let s=root,i=1;
 for(;;){const row=await db.get('SELECT id FROM posts WHERE slug=?',[s]);if(!row||(id&&Number(row.id)===Number(id)))return s;s=root+'-'+(++i)}}
app.get('/admin/blog',need,adm,A(async(q,r)=>{const list=await db.all('SELECT * FROM posts ORDER BY COALESCE(updated,published,created) DESC');
 r.render('admin_blog',{list,flash:q.query.m||null,title:'Blog · admin',desc:'',ld:null})}));
app.get('/admin/blog/new',need,adm,(q,r)=>r.render('admin_blog_edit',{post:null,err:null,title:'New blog post · admin',desc:'',ld:null}));
app.get('/admin/blog/:id/edit',need,adm,A(async(q,r)=>{const post=await db.get('SELECT * FROM posts WHERE id=?',[q.params.id]);
 if(!post)return r.redirect('/admin/blog');r.render('admin_blog_edit',{post,err:null,title:'Edit blog post · admin',desc:'',ld:null})}));
async function savePost(q,r,id){
 const parsed=postFields(q);
 if(!parsed)return r.redirect('/admin/blog?m=Upload%20failed');
 const f=parsed.f, title=(f.title||'').trim(), body=f.body||'';
 const back=extra=>r.render('admin_blog_edit',{post:Object.assign({id:id||null},f),err:extra,title:'Blog post · admin',desc:'',ld:null});
 if(!title||!body.trim())return back('Title and body are required.');
 let imgId=Number(f.img_id)||null;
 if(parsed.cover&&parsed.cover.data&&parsed.cover.data.length){
  if(!/^image\/(png|jpe?g|webp|gif)$/i.test(parsed.cover.mime||''))return back('The cover must be a PNG, JPEG, WebP or GIF image.');
  if(parsed.cover.data.length>4*1024*1024)return back('The cover image must be under 4 MB.');
  const ins=await db.run('INSERT INTO blog_images(mime,bytes,created) VALUES(?,?,?)',[parsed.cover.mime,parsed.cover.data,Date.now()]);
  imgId=ins.id}
 const slug=await postSlug(f.slug||title,id||null);const now=Date.now();
 const wantPublish=f.action==='publish';
 const status=wantPublish?'published':(f.status==='published'?'published':'draft');
 const lang=(f.lang==='hi')?'hi':'en';
 if(id){
  const cur=await db.get('SELECT * FROM posts WHERE id=?',[id]);if(!cur)return r.redirect('/admin/blog');
  const pub=status==='published'?(cur.published||now):cur.published;
  await db.run('UPDATE posts SET slug=?,title=?,excerpt=?,body=?,category=?,img_id=?,cover_alt=?,lang=?,meta_title=?,meta_desc=?,status=?,published=?,updated=? WHERE id=?',
   [slug,title,(f.excerpt||'').trim(),body,(f.category||'').trim(),imgId,(f.cover_alt||'').trim(),lang,(f.meta_title||'').trim(),(f.meta_desc||'').trim(),status,pub,now,id]);
  return r.redirect('/admin/blog?m='+(status==='published'?'Published':'Saved')+'%20%C2%B7%20'+encodeURIComponent(title));
 }
 const ins2=await db.run('INSERT INTO posts(slug,title,excerpt,body,category,img_id,cover_alt,lang,meta_title,meta_desc,status,published,updated,created) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
  [slug,title,(f.excerpt||'').trim(),body,(f.category||'').trim(),imgId,(f.cover_alt||'').trim(),lang,(f.meta_title||'').trim(),(f.meta_desc||'').trim(),status,status==='published'?now:null,now,now]);
 return r.redirect('/admin/blog?m='+(status==='published'?'Published':'Draft%20saved'));
}
app.post('/admin/blog',need,adm,express.raw({type:'multipart/form-data',limit:'12mb'}),A(async(q,r)=>savePost(q,r,null)));
app.post('/admin/blog/:id',need,adm,express.raw({type:'multipart/form-data',limit:'12mb'}),A(async(q,r)=>savePost(q,r,q.params.id)));
app.post('/admin/blog/:id/publish',need,adm,A(async(q,r)=>{const p=await db.get('SELECT * FROM posts WHERE id=?',[q.params.id]);if(!p)return r.redirect('/admin/blog');
 const now=Date.now();await db.run("UPDATE posts SET status='published',published=COALESCE(published,?),updated=? WHERE id=?",[now,now,p.id]);
 r.redirect('/admin/blog?m=Published')}));
app.post('/admin/blog/:id/unpublish',need,adm,A(async(q,r)=>{await db.run("UPDATE posts SET status='draft',updated=? WHERE id=?",[Date.now(),q.params.id]);
 r.redirect('/admin/blog?m=Moved%20to%20draft')}));
app.post('/admin/blog/:id/delete',need,adm,A(async(q,r)=>{await db.run('DELETE FROM posts WHERE id=?',[q.params.id]);
 r.redirect('/admin/blog?m=Deleted')}));
// ---- articles admin ----
async function artSlug(base,id){const root=slugify(base);let s=root,i=1;for(;;){const row=await db.get('SELECT id FROM articles WHERE slug=?',[s]);if(!row||(id&&Number(row.id)===Number(id)))return s;s=root+'-'+(++i)}}
app.get('/admin/articles',need,adm,A(async(q,r)=>{const list=await db.all('SELECT * FROM articles ORDER BY COALESCE(published,created) DESC');r.render('admin_articles',{list,flash:q.query.m||null,title:'Articles · admin',desc:'',ld:null})}));
app.get('/admin/articles/new',need,adm,(q,r)=>r.render('admin_article',{a:null,err:null,title:'New article · admin',desc:'',ld:null}));
app.post('/admin/articles',need,adm,A(async(q,r)=>{const b=q.body;
 if(!b.title||!b.title.trim()||!b.body||!b.body.trim())return r.render('admin_article',{a:Object.assign({id:null},b),err:'Title and body are required.',title:'New article · admin',desc:'',ld:null});
 const slug=await artSlug(b.slug||b.title,null);const now=Date.now();
 await db.run('INSERT INTO articles(slug,title,topic,summary,body,cover,cover_alt,status,published,updated,created) VALUES(?,?,?,?,?,?,?,?,?,?,?)',[slug,b.title.trim(),(b.topic||'').trim(),(b.summary||'').trim(),b.body,b.cover||'',b.cover_alt||'','draft',null,now,now]);
 artCache.t=0;r.redirect('/admin/articles?m=Draft saved')}));
// Import a Markdown file as a draft: a file upload instead of the body text field.
function multipartFields(buf,boundary){const out={};const str=buf.toString('utf8');
 for(const p of str.split('--'+boundary)){const i=p.indexOf('\r\n\r\n');if(i<0)continue;
  const head=p.slice(0,i);const nm=/name="([^"]+)"/.exec(head);if(!nm)continue;
  let body=p.slice(i+4);body=body.replace(/\r\n$/,'').replace(/--$/,'').replace(/\r\n$/,'');
  const fn=/filename="([^"]*)"/.exec(head);out[nm[1]]={value:body,filename:fn?fn[1]:null};}
 return out;}
app.post('/admin/articles/import',need,adm,express.raw({type:'multipart/form-data',limit:'8mb'}),A(async(q,r)=>{
 const ct=q.headers['content-type']||'';const m=/boundary=(?:"([^"]+)"|([^;]+))/i.exec(ct);
 if(!m||!Buffer.isBuffer(q.body))return r.redirect('/admin/articles?m=Upload%20failed');
 const f=multipartFields(q.body,(m[1]||m[2]).trim());
 const up=f.file;if(!up||!up.value||!up.value.trim())return r.redirect('/admin/articles?m=No%20file%20read');
 let md=up.value.replace(/\r\n/g,'\n');
 let title=(f.title&&f.title.value||'').trim();
 const h=/^#\s+(.+)$/m.exec(md);
 if(!title&&h)title=h[1].trim();
 if(!title&&up.filename)title=up.filename.replace(/\.(md|markdown)$/i,'').replace(/[-_]+/g,' ').trim();
 if(h&&h[1].trim()===title)md=md.replace(/^#\s+.+\n+/,'');
 const topic=(f.topic&&f.topic.value||'').trim(),summary=(f.summary&&f.summary.value||'').trim();
 const slug=await artSlug((f.slug&&f.slug.value||'')||title,null);const now=Date.now();
 await db.run('INSERT INTO articles(slug,title,topic,summary,body,cover,cover_alt,status,published,updated,created) VALUES(?,?,?,?,?,?,?,?,?,?,?)',[slug,title,topic,summary,md,'','','draft',null,now,now]);
 artCache.t=0;r.redirect('/admin/articles?m=Draft%20imported')}));
app.get('/admin/articles/:id/edit',need,adm,A(async(q,r)=>{const a=await db.get('SELECT * FROM articles WHERE id=?',[q.params.id]);if(!a)return r.redirect('/admin/articles');r.render('admin_article',{a,err:null,title:'Edit article · admin',desc:'',ld:null})}));
app.post('/admin/articles/:id',need,adm,A(async(q,r)=>{const b=q.body;const a=await db.get('SELECT * FROM articles WHERE id=?',[q.params.id]);if(!a)return r.redirect('/admin/articles');
 if(!b.title||!b.title.trim()||!b.body||!b.body.trim())return r.render('admin_article',{a:Object.assign({},a,b),err:'Title and body are required.',title:'Edit article · admin',desc:'',ld:null});
 const slug=await artSlug(b.slug||b.title,a.id);
 await db.run('UPDATE articles SET slug=?,title=?,topic=?,summary=?,body=?,cover=?,cover_alt=?,updated=? WHERE id=?',[slug,b.title.trim(),(b.topic||'').trim(),(b.summary||'').trim(),b.body,b.cover||'',b.cover_alt||'',Date.now(),a.id]);
 artCache.t=0;r.redirect('/admin/articles?m=Saved')}));
app.post('/admin/articles/:id/publish',need,adm,A(async(q,r)=>{const a=await db.get('SELECT * FROM articles WHERE id=?',[q.params.id]);
 if(a){const now=Date.now();await db.run("UPDATE articles SET status='published',published=COALESCE(published,?),updated=? WHERE id=?",[now,now,a.id]);artCache.t=0}
 r.redirect('/admin/articles?m=Published')}));
app.post('/admin/articles/:id/unpublish',need,adm,A(async(q,r)=>{await db.run("UPDATE articles SET status='draft',updated=? WHERE id=?",[Date.now(),q.params.id]);artCache.t=0;r.redirect('/admin/articles?m=Moved back to draft')}));
app.post('/admin/articles/:id/delete',need,adm,A(async(q,r)=>{await db.run('DELETE FROM articles WHERE id=?',[q.params.id]);artCache.t=0;r.redirect('/admin/articles?m=Deleted')}));
app.get('/admin/articles/:id/preview',need,adm,A(async(q,r)=>{const a=await db.get('SELECT * FROM articles WHERE id=?',[q.params.id]);if(!a)return r.redirect('/admin/articles');artRender(r,a,a.status!=='published')}));
// seo + static pages
app.get('/robots.txt',(q,r)=>r.type('text').send(`User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /request-mock\nDisallow: /attempt/\nDisallow: /result/\nSitemap: ${BASE}/sitemap.xml\n`));
app.get('/sitemap.xml',A(async(q,r)=>{const arts=await db.all("SELECT slug FROM articles WHERE status='published'");const u=['/','/exams','/blog','/todo',...(arts.length?['/articles']:[]),'/response-sheet','/tcs-coding','/current-affairs','/current-affairs/archive','/previous-year-papers',...Object.keys(require('./lib/exam-meta').OFFICIAL).map(x=>'/previous-year-papers/'+x),...ca.days().map(d=>'/current-affairs/'+d),...arts.map(a=>'/articles/'+a.slug),...(await db.all('SELECT slug FROM exams')).map(e=>'/exams/'+e.slug),...(await db.all('SELECT slug FROM tests')).map(t=>'/mock/'+t.slug),...(await db.all("SELECT slug FROM posts WHERE (status IS NULL OR status='published')")).map(p=>'/blog/'+p.slug),'/tutorial',...require('./lib/tutorial').data().flat.map(t=>'/tutorial/'+t.slug)];
 r.type('xml').send('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+u.map(x=>`<url><loc>${BASE}${x}</loc></url>`).join('')+'</urlset>')}));
// ---- previous year papers: only papers listed as official in lib/exam-meta.js ----
const EM=require('./lib/exam-meta');
async function pyqList(){const out=[];for(const slug of Object.keys(EM.OFFICIAL)){const t=await db.get('SELECT t.id,t.slug,t.title,t.duration,e.name en,e.slug es FROM tests t JOIN exams e ON e.id=t.exam_id WHERE t.slug=?',[slug]);if(!t)continue;
 const st=await db.get('SELECT count(*) n,COALESCE(SUM(marks),0) m FROM questions WHERE test_id=?',[t.id]);out.push({...t,n:N(st.n),m:N(st.m),o:EM.OFFICIAL[slug]})}return out}
app.get('/previous-year-papers',A(async(q,r)=>{const list=await pyqList();const exams=await db.all('SELECT slug,name FROM exams ORDER BY name');
 const groups=exams.map(e=>({slug:e.slug,name:e.name,papers:list.filter(x=>x.es===e.slug)}));
 groups.sort((x,y)=>(y.papers.length>0)-(x.papers.length>0)||x.name.localeCompare(y.name));
 r.render('pyq-index',{groups,count:list.length,title:'Previous Year Question Papers with Answer Keys, Exam-wise | '+SITE,desc:'Exam-wise list of previous year papers you can attempt free, each with its conducting body and official answer key. Only papers published by the authority are listed.',canon:BASE+'/previous-year-papers',ld:null})}));
app.get('/previous-year-papers/:slug',A(async(q,r)=>{const o=EM.OFFICIAL[q.params.slug];if(!o)return r.status(404).render('msg',{h:tr(q,'pg_404_h')});
 const t=await db.get('SELECT t.*,e.name en,e.slug es FROM tests t JOIN exams e ON e.id=t.exam_id WHERE t.slug=?',[q.params.slug]);if(!t)return r.status(404).render('msg',{h:tr(q,'pg_404_h')});
 const qs=await db.all('SELECT id,section,type,marks,neg,answer FROM questions WHERE test_id=? ORDER BY COALESCE(ord,id),id',[t.id]);
 const L2='ABCDEF';const key=qs.map((x,i)=>{let a;try{a=JSON.parse(x.answer)}catch(e){a=null}let txt='';
  if(x.type==='MCQ')txt=L2[+a]||'';else if(x.type==='MSQ')txt=[].concat(a||[]).map(n=>L2[+n]).join(', ');else if(Array.isArray(a))txt=a[0]===a[1]?String(a[0]):a[0]+' to '+a[1];else txt=String(a==null?'':a);
  return{n:i+1,sec:x.section,type:x.type,ans:txt}});
 const secs={};qs.forEach(x=>{const k=x.section||'General';secs[k]=secs[k]||{n:0,m:0};secs[k].n++;secs[k].m+=N(x.marks)});
 const tot=qs.reduce((a,x)=>a+N(x.marks),0);
 r.render('pyq',{t,o,key,secs,tot,title:t.title+' with official answer key | '+SITE,desc:t.title+': '+qs.length+' questions, '+Math.round(tot*100)/100+' marks, '+t.duration+' minutes. Source: '+o.body+'. Attempt it free with the official answer key and see the full key here.',canon:BASE+'/previous-year-papers/'+t.slug,
  ld:[{'@context':'https://schema.org','@type':'WebPage','name':t.title,'url':BASE+'/previous-year-papers/'+t.slug,'isPartOf':{'@type':'WebSite','name':SITE,'url':BASE}}]})}));
// ---- current affairs ----
const ca=require('./lib/current-affairs');
const caPretty=(d,lang)=>{const [y,m,dd]=String(d).split('-').map(Number);const dt=new Date(Date.UTC(y,m-1,dd));return dt.toLocaleDateString(lang==='hi'?'hi-IN':'en-GB',{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'UTC'})};
function caPage(q,r,day){
 const lang=(r.locals&&r.locals.L&&r.locals.L._lang)||'en';
 const d=ca.load(day);
 if(!d)return r.status(404).render('msg',{h:tr(q,'pg_404_h')});
 const all=ca.days(),i=all.indexOf(day);
 const newer=i>0?all[i-1]:null, older=i>=0&&i<all.length-1?all[i+1]:null;
 r.render('current-affairs',{d,day,lang,pretty:caPretty(day,lang),newer,older,archive:ca.index().slice(0,8),
  title:'Current Affairs: '+caPretty(day,'en')+' | '+SITE,
  desc:'Daily current affairs for '+caPretty(day,'en')+': '+d.items.length+' short, sourced items with the source and its date, plus a five-question quiz. Updated every day.',
  canon:BASE+'/current-affairs/'+day,
  ld:[{'@context':'https://schema.org','@type':'CollectionPage','name':'Current Affairs: '+caPretty(day,'en'),'datePublished':day,'dateModified':day,'url':BASE+'/current-affairs/'+day,'isPartOf':{'@type':'WebSite','name':SITE,'url':BASE}}]})}
app.get('/current-affairs',A(async(q,r)=>{const d=ca.latest();if(!d)return r.status(404).render('msg',{h:tr(q,'pg_404_h')});caPage(q,r,d.date)}));
app.get('/current-affairs/archive',A(async(q,r)=>{const list=ca.index();
 r.render('ca-archive',{list,pretty:(x)=>caPretty(x,'en'),title:'Current Affairs archive | '+SITE,
  desc:'Every daily current affairs page on HariPrep, newest first, with the source and date of each item.',
  canon:BASE+'/current-affairs/archive',ld:null})}));
app.get('/current-affairs/:date',A(async(q,r)=>{const day=String(q.params.date||'');if(!/^\d{4}-\d{2}-\d{2}$/.test(day))return r.sendStatus(404);caPage(q,r,day)}));
app.get('/about',(q,r)=>r.render('msg',{h:tr(q,'pg_about_h'),p:tr(q,'pg_about_p')}));
app.get('/contact',(q,r)=>r.render('contact',{contact:CONTACT,title:tr(q,'pg_contact_h')+' | '+SITE,desc:tr(q,'ct_lead'),canon:BASE+'/contact',ld:null}));
app.get('/privacy',(q,r)=>r.render('privacy',{contact:CONTACT,title:tr(q,'pg_privacy_h')+' | '+SITE,desc:tr(q,'prv_lead'),canon:BASE+'/privacy',ld:null}));
app.get('/terms',(q,r)=>r.render('terms',{contact:CONTACT,title:tr(q,'pg_terms_h')+' | '+SITE,desc:tr(q,'trm_lead'),canon:BASE+'/terms',ld:null}));
// ---- study planner: a per-browser todo list ----
// No database and no login: the list is kept in the browser's localStorage, so the page works
// for every visitor and stays up even while the database is down.
app.get(['/todo','/planner'],(q,r)=>r.render('todo',{signed:!!(q.session&&q.session.user),title:'Study Planner: daily study todo list | '+SITE,desc:'Plan your study day: add tasks, tick each one off as you finish and see what is left. Free, no account needed. Your list stays in your own browser.',canon:BASE+'/todo',ld:null}));
app.get('/healthz',(q,r)=>r.send('ok '+(dbReady?'db=up':'db=down')+' push='+(reminders.on()?'on':'off')+' rem='+reminders.pending()));
app.use((q,r)=>r.status(404).render('msg',{h:tr(q,'pg_404_h')}));
// Error page: set the shared locals first, so head.ejs cannot throw when the error
// happened before the normal locals middleware ran (e.g. a body-parser error).
// Client errors keep their own status and a message instead of a 500.
app.use((e,q,r,n)=>{console.error(e);try{setLocals(q,r)}catch(x){}
 const code=N(e&&(e.status||e.statusCode))||500;
 if(code===413)return r.status(413).render('msg',{h:tr(q,'err_big_h'),p:tr(q,'err_big_p')});
 if(code<500)return r.status(code).render('msg',{h:tr(q,'err_bad_h'),p:tr(q,'err_bad_p')});
 r.status(500).render('msg',{h:tr(q,'pg_500_h'),p:tr(q,'pg_500_p')})});
async function ensureAdmin(){const e=(process.env.ADMIN_EMAIL||'').toLowerCase().trim(),p=process.env.ADMIN_PASSWORD;if(!e||!p)return console.log('No ADMIN_EMAIL/ADMIN_PASSWORD set: no admin account provisioned');
 if(p.length<8)throw new Error('ADMIN_PASSWORD must be at least 8 characters');const u=await db.get('SELECT id FROM users WHERE email=?',[e]);
 if(u)await db.run("UPDATE users SET role='admin',hash=? WHERE id=?",[bcrypt.hashSync(p,10),u.id]);else await db.run("INSERT INTO users(name,email,hash,role) VALUES(?,?,?,'admin')",['Admin',e,bcrypt.hashSync(p,10)])}
// Last resort: a broken template must never take the whole site down.
app.use((err,q,r,n)=>{try{console.error('request failed',q.method,q.originalUrl,err&&err.message)}catch(e){}
 if(r.headersSent)return
 try{return r.status(500).type('text').send('Something went wrong on this page. Please try again.')}catch(e){try{r.end()}catch(e2){}}});
process.on('unhandledRejection',e=>{try{console.error('unhandledRejection',e&&e.message)}catch(x){}});
process.on('uncaughtException',e=>{try{console.error('uncaughtException',e&&e.stack||e)}catch(x){}});
// Boot order: listen first, then connect the database in the background. A database that is
// down (for example Neon's free compute quota ran out) leaves the site up in read-mostly mode
// instead of killing the process, and the connection is retried until it comes back.
function bootDb(){
 if(dbTrying)return dbTrying;
 dbLastTry=Date.now();
 dbTrying=(async()=>{
  try{
   try{await db.init()}catch(e){
    // The pooled endpoint is preferred, but it must never keep the site down.
    if(db.useDirect&&db.useDirect()){console.log('pooled endpoint unavailable, retrying on the direct host');await db.init()}
    else throw e}
   dbReady=true;dbErr='';
   // Seeding, pack sync, the admin account and the answer-key repair only need to run when this
   // code version changes: they are the expensive part of a cold boot and Neon charges for them.
   let bootDone='';
   try{const r=await db.get("SELECT v FROM meta WHERE k='boot'");bootDone=r?String(r.v):''}catch(e){}
   if(bootDone!==BOOT_VER){
    try{await seed()}catch(e){console.error('seed failed',e&&e.message)}
    try{await require('./packs')(db)}catch(e){console.error('packs failed',e&&e.message)}
    try{await ensureAdmin()}catch(e){console.error('ensureAdmin failed',e&&e.message)}
    try{await papers.repairKeys(db)}catch(e){console.error('papers: key repair failed',e&&e.message)}
    try{await db.run("INSERT INTO meta(k,v) VALUES('boot',?) ON CONFLICT(k) DO UPDATE SET v=?",[BOOT_VER,BOOT_VER])}catch(e){}
   }else console.log('boot work skipped (already done for '+BOOT_VER+')');
   console.log('db ready');
   reminders.load(db).catch(()=>{});
   return true;
  }catch(e){
   dbReady=false;dbErr=(e&&e.message)||'database unavailable';
   console.error('db not ready:',dbErr);
   return false;
  }finally{dbTrying=null;dbLastTry=Date.now()}
 })();
 return dbTrying;
}
app.listen(process.env.PORT||3000,()=>console.log('up '+(db.isPg?'postgres':'sqlite')+' db='+(dbReady?'ready':'connecting')));
bootDb();
setInterval(()=>{if(!dbReady)bootDb()},60000).unref();
// Sends due reminders while the server is awake; the keep-alive ping covers the rest.
setInterval(()=>{if(dbReady)reminders.tick(db).catch(()=>{})},30000).unref();
