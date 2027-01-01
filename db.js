// Tiny async DB layer: SQLite for local dev, Postgres when DATABASE_URL is set.
const isPg=!!process.env.DATABASE_URL;let impl;
let DIRECT_URL=null,POOLED_URL=null;
if(isPg){const pg=require('pg');pg.types.setTypeParser(20,Number);const{Pool}=pg;// pg-connection-string warns that pg v9 will change what sslmode=prefer/require/verify-ca mean.
// Pin today's behaviour explicitly (libpq semantics: encrypt, no certificate check, matching the ssl option below).
const cs=process.env.DATABASE_URL,cs2=/[?&]sslmode=(prefer|require|verify-ca)(&|$)/.test(cs)&&!/[?&]uselibpqcompat=/.test(cs)?cs+(cs.includes('?')?'&':'?')+'uselibpqcompat=true':cs;
// Connection budget: Neon's free plan bills compute hours, so the pool stays small, closes idle
// sockets quickly (that is what lets Neon scale to zero) and lets the process exit cleanly.
const poolCfg=u=>({connectionString:u,
 ssl:process.env.PGSSL==='0'?false:{rejectUnauthorized:false},
 max:Number(process.env.PG_POOL_MAX)||5,
 idleTimeoutMillis:Number(process.env.PG_IDLE_MS)||5000,
 connectionTimeoutMillis:Number(process.env.PG_CONNECT_TIMEOUT_MS)||10000,
 allowExitOnIdle:true});
// Neon serves a pooled (PgBouncer) host: ep-xxx-pooler.<region>.aws.neon.tech. Prefer it, because
// every app connection then multiplexes onto a few server connections, and fall back to the direct
// host if the pooled endpoint refuses us.
function pooledUrl(cs){
 try{const u=new URL(cs);
  if(!/\.neon\.tech$/i.test(u.hostname))return null;
  const parts=u.hostname.split('.');
  if(!/^ep-/.test(parts[0])||/-pooler$/.test(parts[0]))return null;
  parts[0]=parts[0]+'-pooler';
  u.hostname=parts.join('.');
  return u.toString();
 }catch(e){return null}
}
DIRECT_URL=cs2;POOLED_URL=pooledUrl(cs2);
let pool=new Pool(poolCfg(POOLED_URL||DIRECT_URL));
 const cv=s=>{let i=0;return s.replace(/\?/g,()=>'$'+(++i))};
 impl={all:async(s,p=[])=>(await pool.query(cv(s),p)).rows,get:async(s,p=[])=>(await pool.query(cv(s),p)).rows[0],
  run:async(s,p=[])=>{const ins=/^\s*insert/i.test(s)&&!/returning/i.test(s)&&!/into\s+(sessions|push_tokens)/i.test(s);const r=await pool.query(cv(s)+(ins?' RETURNING id':''),p);return{id:ins&&r.rows[0]?r.rows[0].id:null,changes:r.rowCount}},
  exec:async s=>{await pool.query(s)}}}
else{const D=require('better-sqlite3');const d=new D(process.env.DB||'hariprep.db');
 impl={all:async(s,p=[])=>d.prepare(s).all(...p),get:async(s,p=[])=>d.prepare(s).get(...p),run:async(s,p=[])=>{const r=d.prepare(s).run(...p);return{id:Number(r.lastInsertRowid),changes:r.changes}},exec:async s=>{d.exec(s)}}}
const PK=isPg?'SERIAL PRIMARY KEY':'INTEGER PRIMARY KEY',REAL=isPg?'DOUBLE PRECISION':'REAL';
impl.isPg=isPg;
const SCHEMA_VER='2027-01-01a';
impl.init=async()=>{
 // Skip the whole DDL round trip when this database already has the current schema: on Neon each
 // statement is a paid round trip, and a free Render service boots many times a day.
 try{const r=await impl.get("SELECT v FROM meta WHERE k='schema'");if(r&&String(r.v)===SCHEMA_VER)return}catch(e){}
 for(const s of [
`CREATE TABLE IF NOT EXISTS users(id ${PK},name TEXT,email TEXT UNIQUE,hash TEXT,role TEXT DEFAULT 'student')`,
`CREATE TABLE IF NOT EXISTS exams(id ${PK},slug TEXT UNIQUE,name TEXT,ui_type TEXT DEFAULT 'gate',description TEXT,pattern TEXT,syllabus TEXT,eligibility TEXT,faqs TEXT)`,
`CREATE TABLE IF NOT EXISTS tests(id ${PK},exam_id INT,slug TEXT UNIQUE,title TEXT,duration INT,sec_times TEXT,skip_opt INT)`,
`CREATE TABLE IF NOT EXISTS questions(id ${PK},test_id INT,section TEXT,type TEXT,text TEXT,options TEXT,answer TEXT,marks ${REAL},neg ${REAL},explanation TEXT)`,
`CREATE TABLE IF NOT EXISTS attempts(id ${PK},user_id INT,test_id INT,answers TEXT,score ${REAL},started BIGINT,submitted BIGINT,detail TEXT)`,
`CREATE TABLE IF NOT EXISTS resets(id ${PK},user_id INT,token_hash TEXT,exp BIGINT,used INT DEFAULT 0)`,
`CREATE TABLE IF NOT EXISTS posts(id ${PK},slug TEXT UNIQUE,title TEXT,excerpt TEXT,body TEXT,created BIGINT)`,
`CREATE TABLE IF NOT EXISTS blog_images(id ${PK},mime TEXT,bytes ${isPg?'BYTEA':'BLOB'},created BIGINT)`,
`CREATE TABLE IF NOT EXISTS articles(id ${PK},slug TEXT UNIQUE,title TEXT,topic TEXT,summary TEXT,body TEXT,cover TEXT,cover_alt TEXT,status TEXT DEFAULT 'draft',published BIGINT,updated BIGINT,created BIGINT)`,
`CREATE TABLE IF NOT EXISTS mock_requests(id ${PK},user_id INT,exam TEXT,note TEXT,filename TEXT,size INT,pdf ${isPg?'BYTEA':'BLOB'},status TEXT DEFAULT 'pending',created BIGINT,done_at BIGINT,mock_url TEXT)`,
`CREATE TABLE IF NOT EXISTS mock_messages(id ${PK},request_id INT,sender TEXT,body TEXT,created BIGINT)`,
`CREATE TABLE IF NOT EXISTS push_tokens(token TEXT PRIMARY KEY,user_id INT,created BIGINT)`,
`CREATE TABLE IF NOT EXISTS push_reminders(id ${PK},user_id INT,ckey TEXT,title TEXT,due BIGINT,sent BIGINT,created BIGINT)`,
`CREATE TABLE IF NOT EXISTS papers(id ${PK},key TEXT UNIQUE,subject TEXT,exam_date TEXT,shift TEXT,nq INT,questions TEXT,status TEXT DEFAULT 'pending',reason TEXT,test_id INT,uploads INT DEFAULT 1,created BIGINT,updated BIGINT)`,
`CREATE TABLE IF NOT EXISTS sessions(sid TEXT PRIMARY KEY,data TEXT,exp BIGINT)`,
`CREATE TABLE IF NOT EXISTS qreports(id ${PK},question_id INT,user_id INT,reason TEXT,note TEXT,status TEXT DEFAULT 'open',created BIGINT)`,
`CREATE TABLE IF NOT EXISTS meta(k TEXT PRIMARY KEY,v TEXT)`]) await impl.exec(s);
 // Indexes for the columns the app filters and sorts on. Each one is created once, not per boot.
 for(const ix of ['CREATE INDEX IF NOT EXISTS idx_attempts_user ON attempts(user_id,submitted)',
  'CREATE INDEX IF NOT EXISTS idx_attempts_test ON attempts(test_id)',
  'CREATE INDEX IF NOT EXISTS idx_questions_test ON questions(test_id)',
  'CREATE INDEX IF NOT EXISTS idx_tests_exam ON tests(exam_id)',
  'CREATE INDEX IF NOT EXISTS idx_posts_status ON posts(status,published)',
  'CREATE INDEX IF NOT EXISTS idx_articles_status ON articles(status,published)',
  'CREATE INDEX IF NOT EXISTS idx_papers_status ON papers(status)',
  'CREATE INDEX IF NOT EXISTS idx_papers_test ON papers(test_id)',
  'CREATE INDEX IF NOT EXISTS idx_mock_requests_user ON mock_requests(user_id)',
  'CREATE INDEX IF NOT EXISTS idx_mock_messages_req ON mock_messages(request_id)',
  'CREATE INDEX IF NOT EXISTS idx_sessions_exp ON sessions(exp)',
  'CREATE INDEX IF NOT EXISTS idx_qreports_status ON qreports(status)',
  'CREATE INDEX IF NOT EXISTS idx_push_tokens_user ON push_tokens(user_id)',
  'CREATE INDEX IF NOT EXISTS idx_push_reminders_due ON push_reminders(sent,due)',
  'CREATE UNIQUE INDEX IF NOT EXISTS idx_push_reminders_uk ON push_reminders(user_id,ckey)'])try{await impl.exec(ix)}catch(e){}
 for(const c of ['ALTER TABLE attempts ADD COLUMN times TEXT','ALTER TABLE attempts ADD COLUMN share TEXT','ALTER TABLE mock_requests ADD COLUMN lang TEXT','ALTER TABLE posts ADD COLUMN category TEXT','ALTER TABLE posts ADD COLUMN img_id INT','ALTER TABLE posts ADD COLUMN cover_alt TEXT','ALTER TABLE posts ADD COLUMN status TEXT','ALTER TABLE posts ADD COLUMN published BIGINT','ALTER TABLE posts ADD COLUMN updated BIGINT','ALTER TABLE posts ADD COLUMN lang TEXT','ALTER TABLE posts ADD COLUMN meta_title TEXT','ALTER TABLE posts ADD COLUMN meta_desc TEXT','ALTER TABLE tests ADD COLUMN skip_opt INT','ALTER TABLE questions ADD COLUMN ord INT'])try{await impl.exec(c)}catch(e){} try{await impl.exec("UPDATE posts SET status='published' WHERE status IS NULL")}catch(e){} try{await impl.exec('UPDATE posts SET published=created WHERE published IS NULL AND status=\'published\'')}catch(e){} try{await impl.exec("UPDATE posts SET lang='en' WHERE lang IS NULL")}catch(e){}
 try{await impl.run("INSERT INTO meta(k,v) VALUES('schema',?) ON CONFLICT(k) DO UPDATE SET v=?",[SCHEMA_VER,SCHEMA_VER])}catch(e){}
};
// Fall back to the direct (non-pooled) host when the pooled endpoint is not reachable.
impl.useDirect=()=>{if(!POOLED_URL)return false;pool=new Pool(poolCfg(DIRECT_URL));return true};
impl.pooled=!!POOLED_URL;
module.exports=impl;
