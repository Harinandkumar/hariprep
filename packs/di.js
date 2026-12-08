module.exports=function(E){const {ri,pick,shuf,mc}=E;
const gcd=(a,b)=>b?gcd(b,a%b):a;const frac=(a,b)=>{const g=gcd(a,b);return a/g+':'+b/g};
const near=(v,steps,dec)=>steps.map(s=>(v+s).toFixed(dec));
const THEMES=[{t:'The table shows the number of students (in hundreds) who joined five colleges in two years.',rows:['College P','College Q','College R','College S','College T'],cols:['Year 2021','Year 2022'],u:'hundred students'},
{t:'The table shows the production (in thousand units) of five plants in two years.',rows:['Plant A','Plant B','Plant C','Plant D','Plant E'],cols:['Year 2022','Year 2023'],u:'thousand units'},
{t:'The table shows the sales (in lakh Rs) of five branches of a bank in two quarters.',rows:['Branch 1','Branch 2','Branch 3','Branch 4','Branch 5'],cols:['Quarter I','Quarter II'],u:'lakh Rs'},
{t:'The table shows the number of loan accounts (in hundreds) opened in five cities in two financial years.',rows:['City W','City X','City Y','City Z','City V'],cols:['FY 2022-23','FY 2023-24'],u:'hundred accounts'}];
let th=0;
function tabular(){const T=THEMES[th++%THEMES.length];const A=T.rows.map(()=>ri(10,60)*10);const B=A.map(a=>Math.round(a*(1.1+ri(0,6)/10)/10)*10);
 const tbl='\n\n'+['Item | '+T.cols.join(' | ')].concat(T.rows.map((r,i)=>r+' | '+A[i]+' | '+B[i])).join('\n')+'\n\n';const head=T.t+tbl;
 const out=[];const sumA=A.reduce((x,y)=>x+y,0),sumB=B.reduce((x,y)=>x+y,0);
 out.push(mc(head+`What is the total of '${T.cols[1]}' for all five items (in ${T.u})?`,sumB,[sumB+10,sumB-10,sumB+30,sumB-20,sumB+50],'Add the second column.'));
 const r=ri(0,4);const pct=(B[r]-A[r])/A[r]*100;const pv=Math.round(pct*100)/100;out.push(mc(head+`What is the percentage increase of ${T.rows[r]} from '${T.cols[0]}' to '${T.cols[1]}'? (Round off to two decimals)`,pv.toFixed(2)+'%',near(pv,[3.2,-4.1,6.4,-7.3,9.9],2).map(x=>x+'%'),`(${B[r]} - ${A[r]}) / ${A[r]} x 100`));
 let r1=ri(0,4),r2;do{r2=ri(0,4)}while(r2===r1);out.push(mc(head+`What is the ratio of '${T.cols[0]}' of ${T.rows[r1]} to '${T.cols[1]}' of ${T.rows[r2]}?`,frac(A[r1],B[r2]),[frac(B[r2],A[r1]),frac(A[r1]+10,B[r2]),frac(A[r1],B[r2]+10),frac(A[r1]+20,B[r2]-10),frac(A[r2],B[r1])],'Divide both numbers by their highest common factor.'));
 const av=sumA/5;out.push(mc(head+`What is the average of '${T.cols[0]}' for the five items?`,av,[av+6,av-4,av+10,av-12,av+20],'Total divided by 5.'));
 const mx=Math.max(...B),mn=Math.min(...B);out.push(mc(head+`By how much is the highest value in '${T.cols[1]}' more than the lowest value in the same column?`,mx-mn,[mx-mn+10,mx-mn-10,mx-mn+20,mx-mn-20,mx-mn+30],'Highest minus lowest.'));
 return out}
const CATS=[['Salary','Rent','Food','Travel','Savings'],['Retail','Housing','Agriculture','Education','Vehicle'],['Cash','Cheque','UPI','Card','Net banking']];
let ci=0;
function percent(){const C=CATS[ci++%3];const total=ri(8,30)*100;let p;do{p=[0,0,0,0,0].map(()=>ri(2,8)*5)}while(p.reduce((x,y)=>x+y,0)!==100);
 const s=ci%3===1?`The table shows the percentage distribution of Rs ${total*100} (monthly income of a family).`:ci%3===2?`The table shows the percentage distribution of ${total} loans sanctioned by a bank across five sectors.`:`The table shows the percentage distribution of ${total} transactions by mode of payment in a week.`;
 const head=s+'\n\n'+['Item | Percentage'].concat(C.map((c,i)=>c+' | '+p[i]+'%')).join('\n')+'\n\n';const T=s.includes('Rs')?total*100:total;const nm=i=>Math.round(T*p[i]/100);
 const out=[];let a=ri(0,4);out.push(mc(head+`What is the value for '${C[a]}'?`,nm(a),[nm(a)+T/100*5,nm(a)-T/100*5>0?nm(a)-T/100*5:nm(a)+T/100*10,nm(a)+T/100*10,nm(a)+T/100*15,nm(a)+T/100*2],`${p[a]}% of ${T}`));
 let b=ri(0,4),c;do{c=ri(0,4)}while(c===b);const d=Math.abs(nm(b)-nm(c));out.push(mc(head+`What is the difference between the values for '${C[b]}' and '${C[c]}'?`,d,[d+T/100*5,d+T/100*10,Math.abs(d-T/100*5)||T/100*15,d+T/100*15,d+T/100*20],'Difference of the two percentages, applied to the total.'));
 out.push(mc(head+`What is the ratio of '${C[b]}' to '${C[c]}'?`,frac(p[b],p[c]),[frac(p[c],p[b]),frac(p[b]+5,p[c]),frac(p[b],p[c]+5),frac(p[b]+10,p[c]),frac(p[b]+5,p[c]+10)],'Compare the percentages and reduce.'));
 const mo=(p[b]-p[c])/p[c]*100;const mv=Math.round(mo*100)/100;out.push(mc(head+`'${C[b]}' is what percent ${p[b]>=p[c]?'more':'less'} than '${C[c]}'? (Round off to two decimals)`,Math.abs(mv).toFixed(2)+'%',near(Math.abs(mv),[4.5,-3.8,8.2,-6.1,12.4],2).map(x=>x+'%'),'Difference divided by the base value, times 100.'));
 let e=ri(0,4),f;do{f=ri(0,4)}while(f===e);const sm=nm(e)+nm(f);out.push(mc(head+`What is the combined value of '${C[e]}' and '${C[f]}'?`,sm,[sm+T/100*5,sm-T/100*5,sm+T/100*10,sm+T/100*15,sm-T/100*10],'Add the two percentages and apply to the total.'));
 return out}
function approx(){const x=ri(2,8)*5,y=ri(3,15)*20,z=ri(6,20),w=ri(5,25);const ans=x*y/100+z*w;const f=v=>(v+pick([-1,1])*ri(1,9)/100).toFixed(2);
 return mc(`What approximate value should come in place of the question mark (?) in the following question? (You are not expected to calculate the exact value.)\n\n${f(x)}% of ${(y+0.2).toFixed(1)} + ${f(z)} \u00d7 ${(w-0.1).toFixed(1)} = ?`,ans,[ans+7,ans-9,ans+16,ans-14,ans+25],`Round each number: ${x}% of ${y} + ${z} x ${w} = ${ans}.`)}
function quad(tg){const r=()=>ri(2,9);let p,q,u,v;const T=(a,b,c,d)=>{const X=[a,b],Y=[c,d];const f=(g)=>X.every(x=>Y.every(y=>g(x,y)));return f((x,y)=>x===y)?4:f((x,y)=>x>y)?0:f((x,y)=>x<y)?2:f((x,y)=>x>=y)?1:f((x,y)=>x<=y)?3:4};for(let k=0;k<2000;k++){p=r();q=r();u=r();v=r();if(p===q||u===v)continue;if(tg===undefined||T(p,q,u,v)===tg)break}const xs=[p,q],ys=[u,v];
 const eq=(n,a,b)=>`${n}\u00b2 - ${a+b}${n} + ${a*b} = 0`;const gt=xs.every(a=>ys.every(b=>a>b)),ge=xs.every(a=>ys.every(b=>a>=b)),lt=xs.every(a=>ys.every(b=>a<b)),le=xs.every(a=>ys.every(b=>a<=b)),eqq=xs.every(a=>ys.every(b=>a===b));
 let ans=eqq?4:gt?0:lt?2:ge?1:le?3:4;const opts=['x > y','x \u2265 y','x < y','x \u2264 y','x = y or no relation can be established'];
 return{text:`I. ${eq('x',p,q)}\nII. ${eq('y',u,v)}\n\nSolve both equations and select the correct relation between x and y.`,opts,ans,exp:`x can be ${p} or ${q}; y can be ${u} or ${v}.`}}
return{tabular,percent,approx,quad}};
