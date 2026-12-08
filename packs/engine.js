// Original practice-question generators in the style of IBPS PO Mains. Answers are computed, not typed.
function rng(seed){let a=seed>>>0;return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
module.exports=function(seed){
const R=rng(seed);const ri=(a,b)=>a+Math.floor(R()*(b-a+1));const pick=a=>a[Math.floor(R()*a.length)];
const shuf=a=>{a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(R()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
// build MCQ: correct value + distractors -> 5 options
function mc(text,correct,dis,exp){const d=[...new Set(dis.map(String))].filter(x=>x!==String(correct));let o=shuf([String(correct),...d.slice(0,4)]);if(o.length<5)throw new Error('need 5 options: '+text.slice(0,60));const num=x=>/^-?[0-9.]+%?$/.test(x);if(o.every(num))o.sort((a,b)=>parseFloat(a)-parseFloat(b));return{text,opts:o,ans:o.indexOf(String(correct)),exp}}
function fixed(text,opts,ans,exp){return{text,opts,ans,exp}}
const STD=['Only I is true','Only II is true','Either I or II is true','Neither I nor II is true','Both I and II are true'];
function stdAns(t1,t2,comp){if(t1&&t2)return 4;if(t1)return 0;if(t2)return 1;return comp?2:3}
// ---- inequalities
const OPS=['>','\u2265','<','\u2264','='];
function comb(ops){const ge=ops.every(o=>o==='>'||o==='\u2265'||o==='=');const le=ops.every(o=>o==='<'||o==='\u2264'||o==='=');if(ge&&le)return'=';if(ge)return ops.includes('>')?'>':'\u2265';if(le)return ops.includes('<')?'<':'\u2264';return null}
const implies=(d,s)=>d&&({'>':['>','\u2265'],'\u2265':['\u2265'],'<':['<','\u2264'],'\u2264':['\u2264'],'=':['=','\u2265','\u2264']}[d]).includes(s);
const NEG={'>':'\u2264','\u2265':'<','<':'\u2265','\u2264':'>'};
function inequality(){for(;;){const L=shuf('ABCDEFGHJKMNPQRSTW'.split('')).slice(0,5);const ops=Array.from({length:4},()=>pick(OPS));
 const rel=(i,j)=>i<j?comb(ops.slice(i,j)):(c=>c&&({'>':'<','\u2265':'\u2264','<':'>','\u2264':'\u2265','=':'='}[c]))(comb(ops.slice(j,i)));
 const i1=ri(0,4);let j1;do{j1=ri(0,4)}while(j1===i1);const comp=R()<0.35&&!['='].includes('x');
 const s1=pick(['>','\u2265','<','\u2264']);const c1=[i1,j1,s1];let c2;if(comp)c2=[i1,j1,NEG[s1]];else{let i2,j2;do{i2=ri(0,4);j2=ri(0,4)}while(i2===j2||(i2===i1&&j2===j1));c2=[i2,j2,pick(['>','\u2265','<','\u2264','='])]}
 const tv=c=>implies(rel(c[0],c[1]),c[2]);const t1=tv(c1),t2=tv(c2);if(comp&&(t1||t2))continue;if(!comp&&!t1&&!t2&&R()<0.5)continue;
 const st=L.map((x,k)=>k<4?x+' '+ops[k]+' ':x).join('');
 const text='In the following question, the symbols are used with the meanings shown: A > B means A is greater than B, A \u2265 B means A is greater than or equal to B, A < B means A is smaller than B, A \u2264 B means A is smaller than or equal to B, A = B means A is equal to B.\n\nStatement: '+st+'\n\nConclusions:\nI. '+L[c1[0]]+' '+c1[2]+' '+L[c1[1]]+'\nII. '+L[c2[0]]+' '+c2[2]+' '+L[c2[1]]+'\n\nWhich of the following is correct?';
 return fixed(text,STD,stdAns(t1,t2,comp),'Combine the symbols along the chain only where they point the same way. A conclusion is true only if it follows definitely.')}}
// ---- syllogism (model checking over Venn regions)
const WORDS=['pens','books','tables','chairs','lamps','clocks','boxes','bags','cups','keys','coins','maps'];
function syllogism(){for(;;){const [a,b,c]=shuf(WORDS).slice(0,3);const S=[a,b,c];
 const kinds=['All','Some','No','SomeNot'];const fmt=(k,x,y)=>k==='All'?'All '+x+' are '+y:k==='Some'?'Some '+x+' are '+y:k==='No'?'No '+x+' is '+y:'Some '+x+' are not '+y;
 const stmt=()=>{const k=pick(kinds);let x=ri(0,2),y;do{y=ri(0,2)}while(y===x);return[k,x,y]};
 const holds=(m,s)=>{const [k,x,y]=s;const occ=m;if(k==='All')return occ.every(r=>!((r>>x&1)&&!(r>>y&1)));if(k==='Some')return occ.some(r=>(r>>x&1)&&(r>>y&1));if(k==='No')return!occ.some(r=>(r>>x&1)&&(r>>y&1));return occ.some(r=>(r>>x&1)&&!(r>>y&1))};
 const models=[];for(let mask=0;mask<256;mask++){const occ=[];for(let r=0;r<8;r++)if(mask>>r&1)occ.push(r);models.push(occ)}
 const prem=[stmt(),stmt()];if(prem[0][1]===prem[1][1]&&prem[0][2]===prem[1][2])continue;
 const ok=models.filter(m=>prem.every(p=>holds(m,p)));if(ok.length<4)continue;
 const def=s=>ok.every(m=>holds(m,s));
 const comp=R()<0.35;const c1=stmt();const NG={All:'SomeNot',SomeNot:'All',Some:'No',No:'Some'};const c2=comp?[NG[c1[0]],c1[1],c1[2]]:stmt();
 if(!comp&&c1[0]===c2[0]&&c1[1]===c2[1]&&c1[2]===c2[2])continue;
 const t1=def(c1),t2=def(c2);if(comp&&(t1||t2))continue;if(!t1&&!t2&&!comp&&R()<0.4)continue;
 const text='Statements:\n'+prem.map(p=>fmt(p[0],S[p[1]],S[p[2]])).join('\n')+'\n\nConclusions:\nI. '+fmt(c1[0],S[c1[1]],S[c1[2]])+'\nII. '+fmt(c2[0],S[c2[1]],S[c2[2]])+'\n\nTake the given statements as true even if they differ from commonly known facts. Which conclusion(s) follow?';
 return fixed(text,STD,stdAns(t1,t2,comp),'Checked against every possible way the groups can overlap: a conclusion follows only if it holds in all of them.')}}
// ---- coding-decoding
const CW=['MONEY','TABLE','HOUSE','PLANT','RIVER','STONE','CLOUD','BREAD','LIGHT','WATER','GRAPE','SHARP','TRAIN','FIELD','POINT'];
const sh=(w,k)=>w.split('').map(c=>String.fromCharCode((c.charCodeAt(0)-65+k+26)%26+65)).join('');
function coding(){const [w1,w2]=shuf(CW).slice(0,2);const k=pick([2,3,4,-1,-2,5]);const e=sh(w2,k);
 const text='In a certain code language, '+w1+' is written as '+sh(w1,k)+'. How will '+w2+' be written in that code language?';
 return mc(text,e,[sh(w2,k+1),sh(w2,k-1),sh(w2,-k),w2.split('').reverse().join(''),sh(w2,k+2)],'Each letter moves '+(k>0?k+' step(s) forward':(-k)+' step(s) back')+' in the alphabet.')}
// ---- blood relations (fixed templates, correct by construction)
function blood(i){const M=shuf(['Ravi','Arun','Rohan','Vikram','Suresh','Anil']),F=shuf(['Meena','Sita','Neha','Divya','Anita','Kavita']);const m=()=>M.pop(),f=()=>F.pop();
 const T=[()=>{const P=m(),Q=f(),Rr=f(),S=pick([m(),f()]);return{t:`${P} is the father of ${Q}. ${Q} is the sister of ${Rr}. ${Rr} is the mother of ${S}. How is ${P} related to ${S}?`,a:'Maternal grandfather',d:['Paternal grandfather','Father','Uncle','Brother-in-law']}},
 ()=>{const Q=m(),P=f(),Rr=f(),S=m();return{t:`${Q} is the husband of ${P}. ${Rr} is their daughter. ${S} is ${Rr}'s brother. How is ${P} related to ${S}?`,a:'Mother',d:['Aunt','Sister','Grandmother','Mother-in-law']}},
 ()=>{const P=f(),Q=m(),Rr=m(),S=pick([m(),f()]);return{t:`${P} is the mother of ${Q}. ${Q} is the brother of ${Rr}. ${Rr} is the father of ${S}. How is ${P} related to ${S}?`,a:'Paternal grandmother',d:['Maternal grandmother','Mother','Aunt','Sister']}},
 ()=>{const P=m(),Q=f(),Rr=m(),S=pick([m(),f()]);return{t:`${P} is the son of ${Q}. ${Q} is the sister of ${Rr}. ${Rr} is the father of ${S}. How is ${P} related to ${S}?`,a:'Cousin',d:['Brother','Uncle','Nephew','Father']}}];
 const x=T[i%4]();return mc(x.t,x.a,x.d,'Follow the chain one step at a time.')}
// ---- direction sense
const DIRN={'1,1':'North-East','1,-1':'South-East','-1,1':'North-West','-1,-1':'South-West'};
function direction(){const tr=pick([[3,4,5],[6,8,10],[5,12,13],[9,12,15],[8,15,17]]);const dx=tr[0],dy=tr[1],c=ri(2,6);const a=dy+c;
 const text=`A man starts from a point and walks ${a} m towards the north. He turns right and walks ${dx} m. He then turns right again and walks ${c} m. Finally he turns left and walks ${dx*2} m... `;
 // simple version: north a, east dx, south c  -> dy=a-c, dx. keep text consistent:
 const t2=`A man starts from a point and walks ${a} m towards the north. He turns right and walks ${dx} m. He then turns right again and walks ${c} m. How far is he now from the starting point, and in which direction?`;
 const dist=tr[2];const d=`${dist} m, North-East`;
 return mc(t2,d,[`${dist} m, South-East`,`${dist} m, North-West`,`${dist+2} m, North-East`,`${dist-1} m, North-East`,`${dist} m, East`],`Net movement: ${dx} m east and ${dy} m north, so the distance is ${dist} m (Pythagoras).`)}
// ---- ranking
function ranking(i){if(i%3===0){const p=ri(7,20),q=ri(8,20);return mc(`In a class, Ravi ranks ${p}th from the top and ${q}th from the bottom. How many students are there in the class?`,p+q-1,[p+q,p+q-2,p+q+1,p+q-3,p+q+2],'Total = top rank + bottom rank - 1.')}
 if(i%3===1){const n=ri(30,50),p=ri(8,20);return mc(`In a class of ${n} students, Sonal ranks ${p}th from the top. What is her rank from the bottom?`,n-p+1,[n-p,n-p+2,n-p-1,n-p+3,n-p-2],'Rank from bottom = total - rank from top + 1.')}
 const n=ri(30,45),a=ri(6,12),b=ri(6,12);const bl=n-b+1;return mc(`In a row of ${n} persons, Arjun is ${a}th from the left end and Bela is ${b}th from the right end. How many persons are between them?`,bl-a-1>=0?bl-a-1:null,[bl-a,bl-a-2,bl-a+1,bl-a-3,bl-a+2],`Bela's position from the left is ${n}-${b}+1 = ${bl}.`)}
// ---- series
function series(i){let s=[],ex;if(i%4===0){const a=ri(2,9),d=ri(1,3);s=[a];let df=d;for(let k=0;k<5;k++){s.push(s[s.length-1]+df);df+=d}ex=`The differences grow by ${d} each time.`}
 else if(i%4===1){const a=ri(2,5);s=[a];for(let k=0;k<5;k++)s.push(s[s.length-1]*2+1);ex='Each term = previous term x 2 + 1.'}
 else if(i%4===2){const k=ri(2,6),b=ri(1,9);for(let n=k;n<k+6;n++)s.push(n*n+b);ex=`Terms are n squared + ${b}.`}
 else{const a=ri(3,7);s=[a];let m=2;for(let k=0;k<5;k++){s.push(s[s.length-1]*m+m);m++}ex='Multiply by 2, 3, 4... and add the same number.'}
 const nx=s.pop();const dd=[nx+2,nx-3,nx+5,nx-1,nx+9,nx-6];return mc(`What should come in place of the question mark (?) in the following series?\n${s.join(', ')}, ?`,nx,dd,ex)}
// ---- seating puzzle
function perms(a){if(a.length<=1)return[a];const r=[];a.forEach((x,i)=>perms(a.slice(0,i).concat(a.slice(i+1))).forEach(p=>r.push([x,...p])));return r}
function puzzle(){const names=shuf(['Amit','Bina','Chetan','Deepa','Esha','Farid','Gita','Harsh']).slice(0,6);const all=perms([0,1,2,3,4,5]);
 const target=shuf([0,1,2,3,4,5]);const pos={};target.forEach((p,i)=>pos[p]=i);
 const clueDefs=[(x,y)=>({t:`${names[x]} sits at one of the extreme ends of the row.`,f:P=>P[x]===0||P[x]===5}),
 (x,y)=>({t:`${names[x]} sits immediately to the left of ${names[y]}.`,f:P=>P[y]===P[x]+1}),
 (x,y)=>({t:`${names[x]} sits second to the right of ${names[y]}.`,f:P=>P[x]===P[y]+2}),
 (x,y)=>({t:`${names[x]} does not sit adjacent to ${names[y]}.`,f:P=>Math.abs(P[x]-P[y])>1}),
 (x,y)=>({t:`Exactly two persons sit between ${names[x]} and ${names[y]}.`,f:P=>Math.abs(P[x]-P[y])===3}),
 (x,y)=>({t:`${names[x]} sits somewhere to the left of ${names[y]}.`,f:P=>P[x]<P[y]})];
 let clues=[],cand=all.slice();let guard=0;
 while(cand.length>1&&guard++<200){const d=pick(clueDefs);const x=ri(0,5);let y;do{y=ri(0,5)}while(y===x);const c=d(x,y);if(!c.f(pos))continue;const nc=cand.filter(c.f);if(nc.length<cand.length){clues.push(c);cand=nc}}
 if(cand.length!==1||clues.length>7)return puzzle();
 const intro='Six friends, '+names.join(', ')+', sit in a row facing north (position 1 is the extreme left, position 6 the extreme right). The following facts are known:\n'+clues.map((c,i)=>(i+1)+'. '+c.t).join('\n')+'\n\n';
 const at=k=>names[target[k]];const between=(a,b)=>Math.abs(pos[a]-pos[b])-1;
 const nm=i=>names[i];const others=(c,n)=>shuf(names.filter(x=>x!==c)).slice(0,n);
 const q=[];
 let k1=ri(0,5);q.push(mc(intro+`Who sits at position ${k1+1} from the left end?`,at(k1),others(at(k1),5)));
 let a=ri(0,5),b;do{b=ri(0,5)}while(b===a);q.push(mc(intro+`How many persons sit between ${nm(a)} and ${nm(b)}?`,between(a,b),[0,1,2,3,4].filter(v=>v!==between(a,b)).concat([5])));
 let c1=ri(0,4);q.push(mc(intro+`Who sits immediately to the right of ${at(c1)}?`,at(c1+1),others(at(c1+1),5)));
 q.push(mc(intro+`Who sits at the extreme right end of the row?`,at(5),others(at(5),5)));
 let e=ri(1,4);q.push(mc(intro+`Which of the following sits exactly in the middle of ${at(e-1)} and ${at(e+1)}?`,at(e),others(at(e),5)));
 q.forEach(x=>x.exp='The clues together give one arrangement: '+target.map(p=>names[p]).join(', ')+' (left to right).');return q}
return{R,ri,pick,shuf,mc,fixed,inequality,syllogism,coding,blood,direction,ranking,series,puzzle,STD};
};
