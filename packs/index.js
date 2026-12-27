const {build,check,SEC_TIMES}=require('./build.js');
const MOCKS=[{slug:'ibps-po-mains-pattern-mock-1',title:'IBPS PO Mains Pattern Mock 1',seed:101,file:'./content1.js'},
{slug:'ibps-po-mains-pattern-mock-2',title:'IBPS PO Mains Pattern Mock 2',seed:202,file:'./content2.js'}];
const LINKS=[{t:'IBPS PO Mains 2024 memory-based paper, 30 Nov shift 1 (PDF, Adda247)',u:'https://www.adda247.com/jobs/wp-content/uploads/2024/11/07173821/IBPS-PO-Mains-2024-Memory-Based-Paper-1st-shift.pdf'},
{t:'IBPS PO Mains 2024 memory-based paper, 30 Nov shift 1 (online practice, Aptitude360)',u:'https://aptitude360.online/quizzes/ibps-po-2024-mains-question-paper-30-nov-2024-shift-1'},
{t:'IBPS PO Mains 2023 memory-based paper, 5 Nov 2023 (YourMockTest)',u:'https://www.yourmocktest.com/pyq/ibps-po/ibps-po-mains-memory-based-paper-held-on-5-november-2023-previous-year-paper'},
{t:'IBPS PO previous year papers with solutions (Testbook)',u:'https://testbook.com/ibps-po/previous-year-papers'},
{t:'IBPS PO previous year question papers with solution PDFs (Bankersadda)',u:'https://www.bankersadda.com/ibps-po-previous-year-question-paper/'}];
const MAINS=' Mains (full-length pattern mocks on HariPrep): 155 objective questions, 200 marks, 3 hours, with separate section timers: Reasoning and Computer Aptitude 45 questions/60 marks/60 minutes, General/Economy/Banking Awareness 40/40/35, English Language 35/40/40, Data Analysis and Interpretation 35/60/45. Section A questions carry 2 marks and Section B questions 1 mark. A wrong answer costs one-fourth of that question\'s marks. The descriptive test (letter and essay, 25 marks) is separate and not included.';
const VER='4';
const GATE=[{slug:'gate-cse-2025-official-paper',title:'GATE CSE 2025 Official Paper (CS1)',file:'./gate2025.json'},{slug:'gate-cse-2024-official-paper',title:'GATE CSE 2024 Official Paper (CS1)',file:'./gate2024.json'}];
const GLINKS=[{o:1,t:'GATE 2025 master question papers and answer keys (IIT Roorkee)',u:'https://gate2025.iitr.ac.in/question-papers.html'},{o:1,t:'GATE 2025 CS1 question paper (PDF)',u:'https://gate2025.iitr.ac.in/doc/2025/2025_QP/CS1.pdf'},{o:1,t:'GATE 2025 CS1 answer key (PDF)',u:'https://gate2025.iitr.ac.in/doc/2025/2025_Key/CS1_Keys.pdf'},{o:1,t:'GATE 2024 CS1 question paper (PDF, GATE archive hosted by IIT Guwahati)',u:'https://gate2026.iitg.ac.in/doc/download/2024/CS124S5.pdf'},{o:1,t:'GATE 2024 CS1 final answer key (PDF, same archive)',u:'https://gate2026.iitg.ac.in/doc/download/2024/CS1FinalAnswerKey.pdf'}];
const GVER='g2';
async function gatePapers(db){const e=await db.get("SELECT id FROM exams WHERE slug='gate-cse'");if(!e)return;
 await db.run('UPDATE exams SET links=? WHERE id=?',[JSON.stringify(GLINKS),e.id]);
 for(const m of GATE){let qs;try{qs=require(m.file)}catch(x){continue}
  if(qs.length!==65||qs.reduce((a,q)=>a+q.marks,0)!==100){console.log('gate check failed',m.slug);continue}
  const ex=await db.get('SELECT id,ver FROM tests WHERE slug=?',[m.slug]);if(ex&&ex.ver===GVER)continue;
  if(ex){await db.run('DELETE FROM questions WHERE test_id=?',[ex.id]);await db.run('UPDATE tests SET ver=?,title=? WHERE id=?',[GVER,m.title,ex.id]);var tid=ex.id}
  else{const t=await db.run('INSERT INTO tests(exam_id,slug,title,duration,sec_times,ver) VALUES(?,?,?,?,?,?)',[e.id,m.slug,m.title,180,null,GVER]);tid=t.id||t.lastID||(await db.get('SELECT id FROM tests WHERE slug=?',[m.slug])).id}
  for(const q of qs)await db.run('INSERT INTO questions(test_id,section,type,text,options,answer,marks,neg,explanation) VALUES(?,?,?,?,?,?,?,?,?)',[tid,q.section,q.type,q.text,JSON.stringify(q.options),JSON.stringify(q.answer),q.marks,q.neg,'']);
  console.log('gate added',m.slug)}}

const SVER='s2';
const STLINKS=[{o:0,t:'Bihar STET 2026 exam pattern: 150 MCQs, 150 marks, 150 minutes, no negative marking (Shiksha)',u:'https://www.shiksha.com/exams/bihar-stet-exam-pattern'},{o:0,t:'Bihar STET 2026 notification (Times of India)',u:'https://timesofindia.indiatimes.com/education/news/bihar-stet-2026-notification-released-check-application-dates-eligibility-and-fees/articleshow/133310426.cms'},{o:0,t:'Bihar School Examination Board (official site)',u:'https://biharboardonline.bihar.gov.in/'}];
async function stetPaper(db){
 let qs;try{qs=require('./stet2026.json')}catch(x){return}
 if(qs.length!==150||qs.some(q=>q.marks!==1||q.neg!==0)){console.log('stet check failed');return}
 let e=await db.get("SELECT id FROM exams WHERE slug='bihar-stet'");
 const faqs=JSON.stringify([{q:'Is there negative marking in Bihar STET?',a:'No. Each correct answer carries 1 mark and a wrong or blank answer carries 0.'},{q:'How many questions and how much time?',a:'150 multiple-choice questions for 150 marks in 2 hours 30 minutes, computer based.'},{q:'Is this mock the real paper?',a:'The paper on this page is the Bihar STET 2026 Computer Science Paper 2 (7 November 2026) as shown in a candidate\'s official response sheet. Candidate details were removed. Questions are shown in English and Hindi.'}]);
 const desc='Bihar STET (Secondary Teacher Eligibility Test) mock tests for Paper 2 Computer Science: 150 single-correct MCQs, 1 mark each, no negative marking, 2.5 hours, questions in English and Hindi.';
 const pat='Bihar STET 2026 is a computer based test. 150 multiple-choice questions, 1 mark for each correct answer, no negative marking, 2 hours 30 minutes. Paper 2 is for higher secondary (classes 11 and 12). Questions are bilingual (English and Hindi). Check the official BSEB notification for the latest rules.';
 if(!e){await db.run('INSERT INTO exams(slug,name,ui_type,description,pattern,syllabus,eligibility,faqs) VALUES(?,?,?,?,?,?,?,?)',['bihar-stet','Bihar STET','ssc',desc,pat,'Paper 2 Computer Science: theory of computation, data structures, operating systems, databases, networks, programming, multimedia, plus teaching aptitude and general sections as in the real paper.','Postgraduate degree with B.Ed. in the subject, as per the BSEB notification for Paper 2. Check the official notification.',faqs]);e=await db.get("SELECT id FROM exams WHERE slug='bihar-stet'")}
 await db.run('UPDATE exams SET links=?,faqs=? WHERE id=?',[JSON.stringify(STLINKS),faqs,e.id]);
 const slug='bihar-stet-2026-cs-paper-2-7-nov-2026',title='Bihar STET 2026 CS Paper 2 (7 Nov 2026)';
 const ex=await db.get('SELECT id,ver FROM tests WHERE slug=?',[slug]);if(ex&&ex.ver===SVER)return;
 let tid;
 if(ex){await db.run('DELETE FROM questions WHERE test_id=?',[ex.id]);await db.run('UPDATE tests SET ver=?,title=? WHERE id=?',[SVER,title,ex.id]);tid=ex.id}
 else{const t=await db.run('INSERT INTO tests(exam_id,slug,title,duration,sec_times,ver) VALUES(?,?,?,?,?,?)',[e.id,slug,title,150,null,SVER]);tid=t.id||t.lastID||(await db.get('SELECT id FROM tests WHERE slug=?',[slug])).id}
 for(const q of qs)await db.run('INSERT INTO questions(test_id,section,type,text,options,answer,marks,neg,explanation) VALUES(?,?,?,?,?,?,?,?,?)',[tid,q.section,q.type,q.text,JSON.stringify(q.options),JSON.stringify(q.answer),q.marks,q.neg,'']);
 console.log('stet added')}
module.exports=async db=>{
 try{await db.exec('ALTER TABLE exams ADD COLUMN links TEXT')}catch(e){}
 try{await db.exec('ALTER TABLE tests ADD COLUMN ver TEXT')}catch(e){}
 await gatePapers(db);
 await stetPaper(db);
 await require("./bihar.js")(db);
 await require("./tre.js")(db);
 await require("./tcs.js")(db);
 await require("./cn.js")(db);
 const e=await db.get("SELECT id,pattern FROM exams WHERE slug='ibps-po'");if(!e)return;
 await db.run('UPDATE exams SET links=? WHERE id=?',[JSON.stringify(LINKS),e.id]);
 if(!/Mains \(full-length/.test(e.pattern||''))await db.run('UPDATE exams SET pattern=? WHERE id=?',[(e.pattern||'')+MAINS,e.id]);
 let AV=[];
 for(const m of MOCKS){let c;try{c=require(m.file)}catch(x){continue}
  const ex=await db.get('SELECT id,ver FROM tests WHERE slug=?',[m.slug]);const qs=build(m.seed,c,AV);AV=AV.concat(qs.keys);if(ex&&ex.ver===VER)continue;
  const ck=check(qs);if(ck.bad.length||ck.total!==155||ck.marks!==200){console.log('pack check failed',m.slug,JSON.stringify(ck));continue}
  if(ex){const ids=await db.all('SELECT id FROM questions WHERE test_id=? ORDER BY id',[ex.id]);if(ids.length===155){for(let i=0;i<155;i++){const q=qs[i];await db.run('UPDATE questions SET section=?,text=?,options=?,answer=?,marks=?,neg=?,explanation=? WHERE id=?',[q.section,q.text,JSON.stringify(q.options),JSON.stringify(q.answer),q.marks,q.neg,q.exp||'',ids[i].id])}await db.run('UPDATE tests SET ver=? WHERE id=?',[VER,ex.id]);console.log('updated',m.slug);continue}}
  const t=await db.run('INSERT INTO tests(exam_id,slug,title,duration,sec_times,ver) VALUES(?,?,?,?,?,?)',[e.id,m.slug,m.title,180,JSON.stringify(SEC_TIMES),VER]);
  for(const q of qs)await db.run('INSERT INTO questions(test_id,section,type,text,options,answer,marks,neg,explanation) VALUES(?,?,?,?,?,?,?,?,?)',[t.id,q.section,'MCQ',q.text,JSON.stringify(q.options),JSON.stringify(q.answer),q.marks,q.neg,q.exp||'']);
  console.log('added',m.slug,qs.length)}};
