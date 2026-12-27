// Update a pack's question rows in place, keeping each question on its own row.
//
// An attempt stores its answers, and its per-question result detail, keyed by
// question id. So a re-seed must never move a question onto a different row:
// deleting the rows and inserting them again gives every question a new id (a
// student who started before the swap and submitted after it is then graded as if
// every answer was skipped), and rewriting the rows in pack order is just as bad,
// because the ids stay and the questions under them change. Either way a stored
// answer stops meaning what the student chose.
//
// So questions are matched to existing rows by their text, with a same-position
// fallback for a question whose text was edited; only genuinely new questions get
// new ids, and rows that no longer exist are removed. `ord` carries the paper
// order, which lets a pack reorder the paper without touching the rows at all.
const COLS=['section','type','text','options','answer','marks','neg','explanation'];

function vals(q,opt,i){
 return [
  q.section==null?null:q.section,
  q.type||opt.type||'MCQ',
  q.text,
  JSON.stringify(q.options),
  JSON.stringify(q.answer),
  q.marks==null?1:q.marks,
  opt.neg!=null?opt.neg:(q.neg==null?0:q.neg),
  opt.explanation!=null?(typeof opt.explanation==='function'?opt.explanation(q):opt.explanation):(q.explanation||q.exp||''),
  i
 ];
}

// opt: {type, neg, explanation} overrides for packs that hardcode a value.
// Returns 'updated' when every question kept its row, 'reconciled' when rows had
// to be added or removed.
module.exports=async function syncQuestions(db,testId,qs,opt){
 opt=opt||{};
 const rows=await db.all('SELECT id,text FROM questions WHERE test_id=? ORDER BY id',[testId]);
 const byText=new Map();
 for(const r of rows){const k=r.text||'';if(!byText.has(k))byText.set(k,[]);byText.get(k).push(r.id)}
 const used=new Set(),assign=new Array(qs.length).fill(null);
 qs.forEach((q,i)=>{const a=byText.get(q.text||'');if(a){const id=a.find(x=>!used.has(x));if(id!=null){assign[i]=id;used.add(id)}}});
 qs.forEach((q,i)=>{if(assign[i]!=null)return;const r=rows[i];if(r&&!used.has(r.id)){assign[i]=r.id;used.add(r.id)}});
 const ins='INSERT INTO questions(test_id,'+COLS.join(',')+',ord) VALUES(?,?,?,?,?,?,?,?,?,?)';
 const upd='UPDATE questions SET '+COLS.map(c=>c+'=?').join(',')+',ord=? WHERE id=?';
 let added=0;
 for(let i=0;i<qs.length;i++){
  const v=vals(qs[i],opt,i);
  if(assign[i]==null){const r=await db.run(ins,[testId].concat(v));added++;assign[i]=r&&r.id}
  else await db.run(upd,v.concat(assign[i]));
 }
 const keep=new Set(assign.filter(x=>x!=null));
 let removed=0;
 for(const r of rows)if(!keep.has(r.id)){await db.run('DELETE FROM questions WHERE id=?',[r.id]);removed++}
 return added||removed?'reconciled':'updated';
};
