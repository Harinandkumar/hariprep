const TVER='t2';
const EVER='e1';
const ELINKS=[{o:1,t:'BPSC TRE 3.0 English (Class 11-12) question booklet, 22 July 2024, Set E (BPSC, PDF)',u:'https://bpsc.bihar.gov.in/wp-content/uploads/BPSC_content/QuestionBooklets/NB-2024-08-09-27.pdf'},{o:1,t:'BPSC TRE 3.0 provisional answer key, English, Class 11-12, 22 July 2024, sets E to H (BPSC, PDF)',u:'https://bpsc.bihar.gov.in/wp-content/uploads/BPSC_content/Notices/NB-2024-09-06-23.pdf'}];
const LINKS=[{o:0,t:'BPSC official site',u:'https://bpsc.bihar.gov.in/'},{o:0,t:'BPSC TRE 4.0 exam pattern: 150 questions, 150 marks, 2h30m, 1/3 negative marking (SkillUp Bihar)',u:'https://www.skillupbihar.in/syllabus/bpsc-tre-4-teacher-syllabus-exam-pattern-2026'},{o:0,t:'BPSC TRE 4.0 notice, Advertisement 15/2026 (ShikshaSphere)',u:'https://www.shikshasphere.com/exams/notifications/bpsc-tre-important-notice-advertisement-no-15-2026-school-teacher-recruitment-examination'},{o:0,t:'BPSC TRE 3.0 Computer Science final answer key, 22 July 2024 (BPSC, PDF)',u:'https://img.freejobalert.com/uploads/2024/10/Written-Objective-Re-Exam-Final-Answer-Key-Computer-Science-BPSC-School-Teacher-Class-11-12-Posts.pdf'},{o:0,t:'TRE 3.0 Computer Science topic weightage analysis (SarkariManzil)',u:'https://sarkarimanzil.com/bpsc-tre/computer-science-pyq/'}];
module.exports=async db=>{
 let qs;try{qs=require('./bpsc-tre4-cs.json')}catch(x){return}
 if(qs.length!==80||qs.some(q=>q.marks!==1)){console.log('tre check failed');return}
 const faqs=JSON.stringify([{q:'What is the BPSC TRE 4.0 pattern for Computer Science (Class 11-12)?',a:'150 MCQs for 150 marks in 2 hours 30 minutes: Part I Language 30 (qualifying), Part II General Studies 40, Part III Computer Science 80. Reported negative marking is one-third mark per wrong answer. Always confirm in the official BPSC notification.'},{q:'Is this a previous year paper?',a:'No. These 80 questions are new practice questions written for HariPrep, spread across topics in the same proportion as the verified TRE 3.0 Computer Science paper. No previous year question is claimed here.'},{q:'Does this mock include Language and General Studies?',a:'Not yet. This mock covers Part III (Computer Science, 80 marks) only.'}]);
 const desc='BPSC TRE 4.0 Computer Science teacher (Class 11-12) mock tests: Part III subject paper, 80 MCQs, one-third negative marking.';
 const pat='BPSC TRE 4.0 (Advertisement 15/2026): 150 MCQs, 150 marks, 2 hours 30 minutes. Part I Language 30 marks (qualifying), Part II General Studies 40 marks, Part III Concerned Subject 80 marks. Reported negative marking: one-third mark per wrong answer. Sources differ on whether a separate prelims stage applies, so check the official BPSC notification. This HariPrep mock covers Part III Computer Science only, with the one-third negative marking applied as 0.33.';
 const syl='BPSC has not published a topic-wise Computer Science syllabus; the paper tests undergraduate fundamentals. In TRE 3.0 the 80 subject questions were: data structures, algorithms, graphs and C programming 19; digital logic, number systems and computer organisation 17; operating systems 13; AI, IoT, e-commerce and multimedia 7; computer networks 6; DBMS 5; software engineering 5; OOP 4; web technology 2; theory of computation 2. This mock follows the same split.';
 const elig='Postgraduate or equivalent in Computer Science with B.Ed. for Class 11-12, as per BPSC Advertisement 15/2026. Check the official notification.';
 let e=await db.get("SELECT id FROM exams WHERE slug='bpsc-tre-4-computer-science'");
 if(!e){await db.run('INSERT INTO exams(slug,name,ui_type,description,pattern,syllabus,eligibility,faqs) VALUES(?,?,?,?,?,?,?,?)',['bpsc-tre-4-computer-science','BPSC TRE 4.0 Computer Science','ssc',desc,pat,syl,elig,faqs]);e=await db.get("SELECT id FROM exams WHERE slug='bpsc-tre-4-computer-science'")}
 await db.run('UPDATE exams SET name=?,links=?,faqs=?,pattern=?,syllabus=? WHERE id=?',['BPSC TRE',JSON.stringify(LINKS),faqs,pat,syl,e.id]);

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
