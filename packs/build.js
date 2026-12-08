const mkE=require('./engine.js'),mkD=require('./di.js');
const S={RS:'Reasoning & Computer Aptitude',GA:'General/Economy/Banking Awareness',EN:'English Language',DI:'Data Analysis & Interpretation'};
const SEC_TIMES={[S.RS]:60,[S.GA]:35,[S.EN]:40,[S.DI]:45};
function build(seed,content,avoid){const E0=mkE(seed),D=mkD(E0);const out=[];const seen=new Set(avoid||[]);const key=t=>t.toLowerCase().replace(/\s+/g,' ');
 const U=f=>(...a)=>{for(let k=0;k<50;k++){const q=f(...a);if(!seen.has(key(q.text))){seen.add(key(q.text));return q}}throw new Error('cannot dedupe')};
 const E=Object.assign({},E0);['inequality','syllogism','coding','blood','direction','ranking','series'].forEach(n=>E[n]=U(E0[n]));D.approx=U(D.approx);D.quad=U(D.quad);
 const add=(sec,q,m)=>out.push({section:sec,type:'MCQ',text:q.text,options:q.opts,answer:q.ans,marks:m,neg:m/4,exp:q.exp||''});
 // Reasoning: 15 x 2 marks, 30 x 1 mark
 E.puzzle().forEach(q=>add(S.RS,q,2));E.puzzle().forEach(q=>add(S.RS,q,2));for(let i=0;i<5;i++)add(S.RS,E.inequality(),2);
 for(let i=0;i<5;i++)add(S.RS,E.syllogism(),1);for(let i=0;i<3;i++)add(S.RS,E.coding(),1);for(let i=0;i<3;i++)add(S.RS,E.blood(i),1);
 for(let i=0;i<3;i++)add(S.RS,E.direction(),1);for(let i=0;i<3;i++)add(S.RS,E.ranking(i),1);for(let i=0;i<4;i++)add(S.RS,E.series(i),1);
 content.comp.forEach(q=>add(S.RS,{text:q[0],opts:q[1],ans:q[2],exp:q[3]},1));
 content.ga.forEach(q=>add(S.GA,{text:q[0],opts:q[1],ans:q[2],exp:q[3]},1));
 content.en2.forEach(q=>add(S.EN,{text:q[0],opts:q[1],ans:q[2],exp:q[3]},2));content.en1.forEach(q=>add(S.EN,{text:q[0],opts:q[1],ans:q[2],exp:q[3]},1));
 for(let i=0;i<5;i++){const set=i<3?D.tabular():D.percent();set.forEach(q=>add(S.DI,q,2))}
 for(let i=0;i<5;i++)add(S.DI,D.approx(),1);const TG=E0.shuf([0,1,2,3,4]);for(let i=0;i<5;i++)add(S.DI,D.quad(TG[i]),1);
 out.keys=out.map(q=>key(q.text));return out}
function check(qs){const by={};const bad=[];qs.forEach((q,i)=>{const b=by[q.section]=by[q.section]||{n:0,m:0};b.n++;b.m+=q.marks;if(q.options.length!==5||new Set(q.options).size!==5||q.answer<0||q.answer>4||!q.text)bad.push(i+':'+q.text.slice(0,50))});return{by,bad,total:qs.length,marks:qs.reduce((a,q)=>a+q.marks,0)}}
module.exports={build,check,S,SEC_TIMES};
