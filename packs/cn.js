// BPSC TRE 4.0 Computer Science: Computer Networks mock.
// Five options per question like the BPSC paper, where E means "not attempting";
// tests.skip_opt tells the grader to score the last option as unattempted.
const VER='c1';
const SLUG='bpsc-tre-4-computer-science-computer-networks-mock-1';
const TITLE='BPSC TRE 4.0 Computer Science: Computer Networks Mock 1 (80 Qs)';
module.exports=async db=>{
 let qs;try{qs=require('./cn-networks.json')}catch(x){return}
 if(qs.length!==80||qs.some(q=>q.options.length!==5||q.marks!==1||q.neg!==0.33||q.answer>3)){console.log('cn pack check failed');return}
 const e=await db.get("SELECT id FROM exams WHERE slug='bpsc-tre-4-computer-science'");if(!e)return;
 const ex=await db.get('SELECT id,ver FROM tests WHERE slug=?',[SLUG]);if(ex&&ex.ver===VER)return;
 let tid;
 if(ex){await db.run('DELETE FROM questions WHERE test_id=?',[ex.id]);await db.run('UPDATE tests SET ver=?,title=?,duration=?,skip_opt=1 WHERE id=?',[VER,TITLE,80,ex.id]);tid=ex.id}
 else{const t=await db.run('INSERT INTO tests(exam_id,slug,title,duration,sec_times,ver,skip_opt) VALUES(?,?,?,?,?,?,?)',[e.id,SLUG,TITLE,80,null,VER,1]);tid=t.id||t.lastID||(await db.get('SELECT id FROM tests WHERE slug=?',[SLUG])).id}
 for(const q of qs)await db.run('INSERT INTO questions(test_id,section,type,text,options,answer,marks,neg,explanation) VALUES(?,?,?,?,?,?,?,?,?)',[tid,q.section,q.type,q.text,JSON.stringify(q.options),JSON.stringify(q.answer),q.marks,q.neg,q.explanation||'']);
 console.log('cn mock seeded',qs.length)};
