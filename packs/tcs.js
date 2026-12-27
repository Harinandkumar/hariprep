const sync=require('./sync');
const V='c2';
const LINKS=[{o:0,t:'TCS NQT Advanced Coding practice on HariPrep (Python, runs in your browser)',u:'https://hariprep.onrender.com/tcs-coding'},{o:1,t:'TCS All India NQT Hiring (official, tcs.com)',u:'https://www.tcs.com/careers/india/tcs-all-india-nqt-hiring'},{o:0,t:'TCS NextStep portal',u:'https://nextstep.tcs.com/'},{o:0,t:'TCS NQT 2026 pattern, question counts (FACE Prep)',u:'https://faceprep.in/article/tcs-exam-pattern/'}];
module.exports=async db=>{
 let qs;try{qs=require('./tcs-nqt-mock1.json')}catch(x){return}
 const need={'Numerical Ability':20,'Verbal Ability':25,'Reasoning Ability':20,'Advanced Quantitative and Reasoning':15,'Advanced Coding':3};
 for(const k in need)if(qs.filter(q=>q.section===k).length!==need[k]){console.log('tcs check failed');return}
 const faqs=JSON.stringify([{q:'What is the TCS NQT pattern?',a:'One integrated test of 190 minutes. Part A Foundation (75 min): Numerical Ability, Verbal Ability and Reasoning Ability, 25 minutes each. Part B Advanced (115 min): Advanced Quantitative and Reasoning (25 min) and Advanced Coding (90 min). Advanced is needed for Digital and Prime offers. TCS publishes the section timings; the question counts (65 in Foundation, 15 + 3 coding in Advanced) come from preparation sites, so confirm on your admit card.'},{q:'Is there negative marking?',a:'Preparation sources report no negative marking in NQT. TCS does not state it on its careers page, so check your instructions on test day.'},{q:'Are these real TCS questions?',a:'No. All questions are new practice questions written for HariPrep. None is a real TCS question and none is labelled as a previous year question.'},{q:'How does the coding practice work?',a:'The coding section is inside the mock, in the Advanced Coding tab. Python runs in your browser against sample and hidden test cases. It is practice only: your code is not run on a server. The real NQT supports several languages.'}]);
 const desc='TCS NQT mock tests: Foundation (Numerical, Verbal, Reasoning) and Advanced Quantitative and Reasoning with separate section timers, plus in-browser Python coding practice.';
 const pat='TCS NQT (as published on tcs.com): one integrated test of 190 minutes in two mandatory parts. Part A Foundation, 75 minutes: Numerical Ability 25, Verbal Ability 25, Reasoning Ability 25 (minutes). Part B Advanced, 115 minutes: Advanced Quantitative and Reasoning 25, Advanced Coding 90. Advanced is mandatory for Digital and Prime. Question counts, reported by preparation sites (not stated by TCS): Numerical 20, Verbal 25, Reasoning 20, Advanced Quant and Reasoning 15, Coding 3. No negative marking is reported. This HariPrep mock is one test with all five sections and their real timings: 80 MCQs (1 mark each) and 3 coding problems (10 marks each, an arbitrary weight because TCS does not publish it).';
 const syl='Numerical: percentages, profit and loss, ratio, time and work, speed, interest, averages, probability, number series. Verbal: grammar, vocabulary, idioms, reading comprehension, para jumbles. Reasoning: series, coding-decoding, blood relations, directions, syllogisms, seating, puzzles. Advanced Quant and Reasoning: harder versions of the same topics. Coding: arrays, strings, basic algorithms.';
 const elig='See the official TCS NQT page for eligibility, batch years and the Prime, Digital and Ninja cadres.';
 let e=await db.get("SELECT id FROM exams WHERE slug='tcs-nqt'");
 if(!e){await db.run('INSERT INTO exams(slug,name,ui_type,description,pattern,syllabus,eligibility,faqs) VALUES(?,?,?,?,?,?,?,?)',['tcs-nqt','TCS NQT','tcs',desc,pat,syl,elig,faqs]);e=await db.get("SELECT id FROM exams WHERE slug='tcs-nqt'")}
 await db.run("UPDATE exams SET ui_type='tcs' WHERE id=?",[e.id]);
 await db.run('UPDATE exams SET links=?,faqs=?,pattern=?,syllabus=?,description=? WHERE id=?',[JSON.stringify(LINKS),faqs,pat,syl,desc,e.id]);
 const slug='tcs-nqt-mock-1',title='TCS NQT Mock 1 (Full test: Foundation + Advanced, 83 Qs)';
 const st=JSON.stringify({'Numerical Ability':25,'Verbal Ability':25,'Reasoning Ability':25,'Advanced Quantitative and Reasoning':25,'Advanced Coding':90});
 const ex=await db.get('SELECT id,ver FROM tests WHERE slug=?',[slug]);if(ex&&ex.ver===V)return;
 let tid;
 if(ex){tid=ex.id;await db.run('UPDATE tests SET ver=?,title=?,sec_times=?,duration=? WHERE id=?',[V,title,st,190,tid])}
 else{const t=await db.run('INSERT INTO tests(exam_id,slug,title,duration,sec_times,ver) VALUES(?,?,?,?,?,?)',[e.id,slug,title,190,st,V]);tid=t.id||t.lastID||(await db.get('SELECT id FROM tests WHERE slug=?',[slug])).id}
 const how=await sync(db,tid,qs,{neg:0});
 console.log('tcs '+(ex?how:'added'))};
