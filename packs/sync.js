// Keep question rows (and their ids) stable when a pack is re-seeded.
//
// An attempt stores its answers keyed by question id (see score() in server.js),
// so deleting the rows and inserting them again gives every question a new id.
// Any student who starts a paper before a deploy and submits after it then has
// every answer pointing at a row that no longer exists, and is graded as if they
// skipped everything. So: update the existing rows in place, and only replace
// them when the number of questions actually changed (a restructured paper).
const COLS=['section','type','text','options','answer','marks','neg','explanation'];

function row(q,opt){
 return [
  q.section==null?null:q.section,
  q.type||opt.type||'MCQ',
  q.text,
  JSON.stringify(q.options),
  JSON.stringify(q.answer),
  q.marks==null?1:q.marks,
  opt.neg!=null?opt.neg:(q.neg==null?0:q.neg),
  opt.explanation!=null?(typeof opt.explanation==='function'?opt.explanation(q):opt.explanation):(q.explanation||q.exp||'')
 ];
}

// opt: {type, neg, explanation} overrides for packs that hardcode a value.
// Returns 'updated' when the rows were kept and rewritten, 'replaced' when the
// question count changed and the rows had to be rebuilt.
module.exports=async function syncQuestions(db,testId,qs,opt){
 opt=opt||{};
 const rows=qs.map(q=>row(q,opt));
 const ids=await db.all('SELECT id FROM questions WHERE test_id=? ORDER BY id',[testId]);
 if(ids.length===rows.length){
  const sql='UPDATE questions SET '+COLS.map(c=>c+'=?').join(',')+' WHERE id=?';
  for(let i=0;i<rows.length;i++)await db.run(sql,rows[i].concat(ids[i].id));
  return 'updated';
 }
 await db.run('DELETE FROM questions WHERE test_id=?',[testId]);
 const ins='INSERT INTO questions(test_id,'+COLS.join(',')+') VALUES(?,?,?,?,?,?,?,?,?)';
 for(const r of rows)await db.run(ins,[testId].concat(r));
 return 'replaced';
};
