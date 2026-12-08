const NOTE='These are pattern-based mocks with original questions written for HariPrep. Official papers of this exam are not published, so this is not a past paper and carries no year. ';
const SETS=[
{ex:{slug:'bihar-daroga',name:'Bihar Daroga (Police SI)',ui:'ssc',
 desc:'Bihar Police Sub-Inspector (Daroga) Prelims pattern mock: 100 MCQs, 200 marks, 2 hours, English and Hindi questions.',
 pat:NOTE+'Bihar Police SI (BPSSC) Prelims: one objective paper of 100 multiple-choice questions, 200 marks (2 marks for each correct answer), 2 hours, covering English, General Knowledge, Hindi, Reasoning and current events. The advertisement states no negative marking for the Prelims, and at least 30 percent marks are needed to qualify. Mains Paper 1 has 200 questions in 3 hours with 0.25 mark deducted per wrong answer, and Paper 2 is a 50-mark subjective paper. This mock follows the Prelims. The advertisement gives no section-wise split for the Prelims, so the split used here (General Knowledge 40, Reasoning 20, Hindi 20, English 20) is our own. Current-affairs questions are not included because they go out of date quickly.',
 syl:'General Knowledge (history, geography, polity, Bihar GK), Reasoning, Hindi language, English language and current events.',
 elig:'See the latest BPSSC advertisement for age, education and physical standards.',
 faqs:[{q:'Is there negative marking in the Bihar Daroga Prelims?',a:'The BPSSC advertisement (09/2026) gives 2 marks per correct answer and states no deduction for the Prelims. Mains Paper 1 deducts 0.25 mark per wrong answer.'},{q:'Is this mock a real past paper?',a:'No. It is a pattern mock with original questions. Official papers are not published.'},{q:'In which language are the questions?',a:'English and Hindi together. The Hindi and English language sections are in their own language.'}],
 links:[{o:0,t:'BPSSC Advertisement 09/2026, Police Sub-Inspector (official)',u:'https://bpssc.bihar.gov.in/Notices/Advt.%20No-09-2026%20Pdf.pdf'},{o:0,t:'BPSSC Advertisement 05/2025 (official)',u:'https://bpssc.bihar.gov.in/Notices/Advt.%2005-2025.pdf'},{o:0,t:'Bihar Police SI exam pattern (Testbook)',u:'https://testbook.com/bihar-police-si/syllabus-exam-pattern'}]},
 test:{slug:'bihar-daroga-pattern-mock-1',title:'Bihar Daroga Pattern Mock 1',dur:120,file:'./bihar-daroga.json',n:100,total:200}},
{ex:{slug:'bssc-cgl',name:'BSSC CGL (Graduate Level)',ui:'ssc',
 desc:'BSSC CGL Prelims pattern mock: 150 MCQs, 600 marks, 2 hours 15 minutes, 1 mark negative marking, English and Hindi questions.',
 pat:NOTE+'BSSC Prelims (same pattern for the Inter Level and Graduate Level combined exams): one objective paper of 150 questions in 2 hours 15 minutes. Each question carries 4 marks (600 in total) and 1 mark is deducted for each wrong answer. Sections: General Studies 50, General Science and Mathematics 50, Mental Ability (Comprehension and Reasoning) 50, with no sectional timing. The Mains has a Hindi paper and a General Knowledge paper and is advertised separately. Check the latest BSSC advertisement before you rely on these numbers.',
 syl:'General Studies (history, geography, polity, economy, Bihar GK), General Science and Mathematics (up to matric level), Mental Ability (reasoning).',
 elig:'See the latest BSSC advertisement for age and education rules.',
 faqs:[{q:'What is the negative marking in BSSC Prelims?',a:'4 marks per correct answer and 1 mark deducted per wrong answer, as quoted from the commission notice in public sources. Some coaching sites say one-fourth, so check the latest advertisement.'},{q:'Is this mock a real past paper?',a:'No. It is a pattern mock with original questions.'}],
 links:[{o:0,t:'Bihar Staff Selection Commission (official site)',u:'https://bssc.bihar.gov.in/'},{o:0,t:'BSSC Inter Level 2025 advertisement 02/23 (A) (copy of the commission notice)',u:'https://sarkarialert.net/wp-content/uploads/BSSC-inter-Level-Recruitment-2025.pdf'},{o:0,t:'BSSC Inter Level exam pattern (Jagran Josh)',u:'https://www.jagranjosh.com/articles/bssc-inter-level-syllabus-exam-pattern-download-pdf-1800003719-1'},{o:0,t:'BSSC CGL exam pattern (Oliveboard)',u:'https://www.oliveboard.in/blog/bssc-cgl-syllabus/'}]},
 test:{slug:'bssc-cgl-pattern-mock-1',title:'BSSC CGL Pattern Mock 1',dur:135,file:'./bssc-cgl.json',n:150,total:600}}];
const BVER='b1';
module.exports=async db=>{
 for(const S of SETS){let qs;try{qs=require(S.test.file)}catch(x){continue}
  if(qs.length!==S.test.n||qs.reduce((a,q)=>a+q.marks,0)!==S.test.total){console.log('bihar check failed',S.test.slug);continue}
  let e=await db.get('SELECT id FROM exams WHERE slug=?',[S.ex.slug]);const f=JSON.stringify(S.ex.faqs);
  if(!e){await db.run('INSERT INTO exams(slug,name,ui_type,description,pattern,syllabus,eligibility,faqs) VALUES(?,?,?,?,?,?,?,?)',[S.ex.slug,S.ex.name,S.ex.ui,S.ex.desc,S.ex.pat,S.ex.syl,S.ex.elig,f]);e=await db.get('SELECT id FROM exams WHERE slug=?',[S.ex.slug])}
  await db.run('UPDATE exams SET links=?,faqs=?,pattern=?,description=? WHERE id=?',[JSON.stringify(S.ex.links),f,S.ex.pat,S.ex.desc,e.id]);
  const t=S.test,ex=await db.get('SELECT id,ver FROM tests WHERE slug=?',[t.slug]);if(ex&&ex.ver===BVER)continue;let tid;
  if(ex){await db.run('DELETE FROM questions WHERE test_id=?',[ex.id]);await db.run('UPDATE tests SET ver=?,title=?,duration=? WHERE id=?',[BVER,t.title,t.dur,ex.id]);tid=ex.id}
  else{await db.run('INSERT INTO tests(exam_id,slug,title,duration,sec_times,ver) VALUES(?,?,?,?,?,?)',[e.id,t.slug,t.title,t.dur,null,BVER]);tid=(await db.get('SELECT id FROM tests WHERE slug=?',[t.slug])).id}
  for(const q of qs)await db.run('INSERT INTO questions(test_id,section,type,text,options,answer,marks,neg,explanation) VALUES(?,?,?,?,?,?,?,?,?)',[tid,q.section,q.type,q.text,JSON.stringify(q.options),JSON.stringify(q.answer),q.marks,q.neg,'']);
  console.log('bihar added',t.slug)}}
