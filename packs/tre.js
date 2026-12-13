const TVER='t2';
const EVER='e1';
const ELINKS=[{o:1,t:'BPSC TRE 3.0 English (Class 11-12) question booklet, 22 July 2024, Set E (BPSC, PDF)',u:'https://bpsc.bihar.gov.in/wp-content/uploads/BPSC_content/QuestionBooklets/NB-2024-08-09-27.pdf'},{o:1,t:'BPSC TRE 3.0 provisional answer key, English, Class 11-12, 22 July 2024, sets E to H (BPSC, PDF)',u:'https://bpsc.bihar.gov.in/wp-content/uploads/BPSC_content/Notices/NB-2024-09-06-23.pdf'}];
const LINKS=[{o:0,t:'BPSC official site',u:'https://bpsc.bihar.gov.in/'},{o:0,t:'BPSC TRE 4.0 exam pattern: 150 questions, 150 marks, 2h30m, 1/3 negative marking (SkillUp Bihar)',u:'https://www.skillupbihar.in/syllabus/bpsc-tre-4-teacher-syllabus-exam-pattern-2026'},{o:0,t:'BPSC TRE 4.0 notice, Advertisement 15/2026 (ShikshaSphere)',u:'https://www.shikshasphere.com/exams/notifications/bpsc-tre-important-notice-advertisement-no-15-2026-school-teacher-recruitment-examination'},{o:0,t:'BPSC TRE 3.0 Computer Science final answer key, 22 July 2024 (BPSC, PDF)',u:'https://img.freejobalert.com/uploads/2024/10/Written-Objective-Re-Exam-Final-Answer-Key-Computer-Science-BPSC-School-Teacher-Class-11-12-Posts.pdf'},{o:0,t:'TRE 3.0 Computer Science topic weightage analysis (SarkariManzil)',u:'https://sarkarimanzil.com/bpsc-tre/computer-science-pyq/'}];
module.exports=async db=>{
 let qs;try{qs=require('./bpsc-tre4-cs.json')}catch(x){return}
 if(qs.length!==80||qs.some(q=>q.marks!==1)){console.log('tre check failed');return}
 const faqs=JSON.stringify([{q:'Which BPSC TRE papers are on HariPrep so far?',a:'Two, both from the TRE 3.0 sitting of 22 July 2024 (Advertisement 22/2024), Class 11-12: English, 80 questions, and Computer Science, 78 questions.'},{q:'Are these papers written by HariPrep?',a:'No. The questions are BPSC\'s own, taken from its published question booklets. Each paper is scored against the answer key BPSC published: the final key for Computer Science, and the provisional key for English.'},{q:'Why is only part of a booklet here?',a:'Only the subject section is playable, questions 71 to 150 of the booklet. The Language and General Studies parts of the same booklet are not on HariPrep yet.'}]);
 const desc='BPSC TRE is the Bihar Public Service Commission\'s teacher recruitment examination. This page lists the official TRE previous year papers on HariPrep, each scored against BPSC\'s own answer key.';
 const pat='Each TRE 3.0 booklet published by BPSC is 150 marks in 2 hours 30 minutes, in three parts: Language (questions 1 to 30, qualifying), General Studies (31 to 70) and the concerned subject (71 to 150). Every question has five options, A to E, and all questions carry equal marks. This is taken from the TRE 3.0 booklets themselves; check BPSC\'s advertisement for the rules of any other sitting.';
 const syl='';
 const elig='';
 let e=await db.get("SELECT id FROM exams WHERE slug='bpsc-tre-4-computer-science'");
 if(!e){await db.run('INSERT INTO exams(slug,name,ui_type,description,pattern,syllabus,eligibility,faqs) VALUES(?,?,?,?,?,?,?,?)',['bpsc-tre-4-computer-science','BPSC TRE 4.0 Computer Science','ssc',desc,pat,syl,elig,faqs]);e=await db.get("SELECT id FROM exams WHERE slug='bpsc-tre-4-computer-science'")}
 await db.run('UPDATE exams SET name=?,links=?,faqs=?,pattern=?,syllabus=?,eligibility=?,description=? WHERE id=?',['BPSC TRE',JSON.stringify(LINKS),faqs,pat,syl,elig,desc,e.id]);

 let pq;try{pq=require('./bpsc-tre3-cs-pyq.json')}catch(x){pq=null}
 if(pq&&pq.length===78&&pq.every(q=>q.options.length===5)){
  const ps='bpsc-tre-3-computer-science-pyq-22-jul-2024-set-e',pt='BPSC TRE 3.0 Computer Science PYQ, 22 Jul 2024, Set E (Part III, 78 Qs)';
  const x2=await db.get('SELECT id,ver FROM tests WHERE slug=?',[ps]);
  if(!x2||x2.ver!==TVER){let id2;
   if(x2){await db.run('DELETE FROM questions WHERE test_id=?',[x2.id]);await db.run('UPDATE tests SET ver=?,title=? WHERE id=?',[TVER,pt,x2.id]);id2=x2.id}
   else{const t=await db.run('INSERT INTO tests(exam_id,slug,title,duration,sec_times,ver) VALUES(?,?,?,?,?,?)',[e.id,ps,pt,80,null,TVER]);id2=t.id||t.lastID||(await db.get('SELECT id FROM tests WHERE slug=?',[ps])).id}
   for(const q of pq)await db.run('INSERT INTO questions(test_id,section,type,text,options,answer,marks,neg,explanation) VALUES(?,?,?,?,?,?,?,?,?)',[id2,q.section,q.type,q.text,JSON.stringify(q.options),JSON.stringify(q.answer),1,0,'Official BPSC final answer key (Set E), original question no. '+q.qno+'.']);
   console.log('tre pyq added')}}

 let eq;try{eq=require('./bpsc-tre3-english-pyq.json')}catch(x){eq=null}
 if(eq&&eq.length===80&&eq.every(q=>q.options.length===5&&q.answer>=0&&q.answer<5)){
  const es='bpsc-tre-3-english-class-11-12-pyq-22-jul-2024-set-e';
  const et='BPSC TRE 3.0 English (Class 11-12) Previous Year Paper - 22 July 2024';
  const x3=await db.get('SELECT id,ver FROM tests WHERE slug=?',[es]);
  if(!x3||x3.ver!==EVER){let id3;
   if(x3){await db.run('DELETE FROM questions WHERE test_id=?',[x3.id]);await db.run('UPDATE tests SET ver=?,title=? WHERE id=?',[EVER,et,x3.id]);id3=x3.id}
   else{const t=await db.run('INSERT INTO tests(exam_id,slug,title,duration,sec_times,ver) VALUES(?,?,?,?,?,?)',[e.id,es,et,80,null,EVER]);id3=t.id||t.lastID||(await db.get('SELECT id FROM tests WHERE slug=?',[es])).id}
   for(const q of eq)await db.run('INSERT INTO questions(test_id,section,type,text,options,answer,marks,neg,explanation) VALUES(?,?,?,?,?,?,?,?,?)',[id3,q.section,q.type,q.text,JSON.stringify(q.options),JSON.stringify(q.answer),1,0,'Official BPSC provisional answer key (Set E), original question no. '+q.qno+'.']);
   console.log('tre english pyq added')}
  const cl=JSON.parse(e.links||'[]');
  for(const l of ELINKS)if(!cl.some(x=>x.u===l.u))cl.push(l);
  await db.run('UPDATE exams SET links=? WHERE id=?',[JSON.stringify(cl),e.id])}
 const slug='bpsc-tre-4-computer-science-part-3-mock-1',title='BPSC TRE 4.0 Computer Science Part III Mock 1 (80 Qs)';
 const ex=await db.get('SELECT id,ver FROM tests WHERE slug=?',[slug]);if(ex&&ex.ver===TVER)return;
 let tid;
 if(ex){await db.run('DELETE FROM questions WHERE test_id=?',[ex.id]);await db.run('UPDATE tests SET ver=?,title=? WHERE id=?',[TVER,title,ex.id]);tid=ex.id}
 else{const t=await db.run('INSERT INTO tests(exam_id,slug,title,duration,sec_times,ver) VALUES(?,?,?,?,?,?)',[e.id,slug,title,80,null,TVER]);tid=t.id||t.lastID||(await db.get('SELECT id FROM tests WHERE slug=?',[slug])).id}
 for(const q of qs)await db.run('INSERT INTO questions(test_id,section,type,text,options,answer,marks,neg,explanation) VALUES(?,?,?,?,?,?,?,?,?)',[tid,q.section,q.type,q.text,JSON.stringify(q.options),JSON.stringify(q.answer),q.marks,q.neg,'']);
 console.log('tre added')};
