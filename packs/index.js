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
module.exports=async db=>{
 try{await db.exec('ALTER TABLE exams ADD COLUMN links TEXT')}catch(e){}
 try{await db.exec('ALTER TABLE tests ADD COLUMN ver TEXT')}catch(e){}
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
