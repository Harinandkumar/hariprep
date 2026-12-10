// Paper library: keep the exam content of every response sheet that is uploaded,
// labelled with its subject, exam date and shift, and turn each new shift into a
// mock test.
//
// Only exam content is kept: question text, the four options, the correct answer
// printed on the sheet, the subject, the exam date and the shift/batch. The
// candidate's own answers, name, application number, roll number, centre, photo
// and the PDF itself are never stored.
//
// A paper is de-duplicated on exam date + shift + subject, so the same paper
// uploaded by many candidates creates one row and one mock. A paper only becomes
// a mock after the sanity checks in check() pass; otherwise it is kept as
// "pending" with the reasons, for an admin to look at.

const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const pad = (n) => String(n).padStart(2, '0');
const N = (v) => Number(v) || 0;

// Compare question text across the sheet and our own mocks: letters and digits
// only, so spacing and punctuation differences do not matter.
function norm(s) {
  return String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 70);
}

// The sheet prints the paper name in its header, e.g.
//   "Computer Science P2 7 Nov 2026 Batch 2"
// Read the subject, the exam date and the shift/batch out of that line.
function meta(subject) {
  const s = String(subject || '').replace(/\s+/g, ' ').trim();
  const m = s.match(/^(.*?)[\s,]*\b(\d{1,2})\s+([A-Za-z]{3,9})\.?,?\s+(\d{4})\b(.*)$/);
  let name = s, date = '', shift = '';
  if (m) {
    const mo = MONTHS[m[3].slice(0, 3).toLowerCase()];
    if (mo) {
      name = (m[1] || '').replace(/[\s,]+$/, '').trim();
      date = m[4] + '-' + pad(mo) + '-' + pad(Number(m[2]));
      shift = (m[5] || '').replace(/^[\s,\u2013\u2014-]+/, '').replace(/\s+/g, ' ').trim();
    }
  }
  if (!name) name = s;
  const key = [date || 'nodate', (shift || 'noshift').toLowerCase(), name.toLowerCase()].join('|');
  return { name, date, shift, key };
}

// Tell the admin when a paper is held back, so a bad parse is never silently
// dropped. Only works when ADMIN_EMAIL and the mail service are configured.
function notifyHeld(m, reasons) {
  const to = (process.env.ADMIN_EMAIL || '').trim();
  if (!to) return;
  const url = (process.env.BASE_URL || 'https://hariprep.onrender.com') + '/admin/papers';
  try {
    require('../mail')(to, 'HariPrep: a STET paper is held for review',
      'A response sheet was uploaded for ' + label(m) + ' and was not published as a mock.\n\n' +
      'Reasons: ' + reasons.join('; ') + '\n\nReview it at ' + url).catch(() => {});
  } catch (e) {}
}

function prettyDate(date) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date || '');
  if (!m) return '';
  return Number(m[3]) + ' ' + MON[Number(m[2]) - 1] + ' ' + m[1];
}

function label(m) {
  const parts = [m.name];
  const d = prettyDate(m.date);
  if (d) parts.push(d);
  if (m.shift) parts.push(m.shift);
  return parts.filter(Boolean).join(', ');
}

// Sanity checks before a paper is allowed to become a mock: the question count
// has to look like a whole paper, the numbering has to be complete, and every
// question needs its four options and a correct answer.
function check(rows) {
  const bad = [];
  if (!rows.length) return { ok: false, reasons: ['no questions were read'] };
  if (rows.length < 50) bad.push('only ' + rows.length + ' questions were read');
  const seen = new Set();
  const gaps = [];
  rows.forEach((r, i) => {
    if (r.n !== i + 1) gaps.push(r.n);
    if (!r.q || String(r.q).trim().length < 8) bad.push('Q' + r.n + ' has no question text');
    const o = (r.o || []).map((x) => String(x || '').trim());
    if (o.filter(Boolean).length !== 4) bad.push('Q' + r.n + ' does not have 4 options');
    if (!(r.correct >= 1 && r.correct <= 4)) bad.push('Q' + r.n + ' has no correct answer on the sheet');
    const k = norm(r.q);
    if (k && seen.has(k)) bad.push('Q' + r.n + ' repeats an earlier question');
    seen.add(k);
  });
  if (gaps.length) bad.push('question numbers are not complete (missing ' + gaps.slice(0, 6).join(', ') + ')');
  return { ok: !bad.length, reasons: bad.slice(0, 8) };
}

function content(rows) {
  return rows.map((r) => ({
    n: r.n,
    q: String(r.q || '').replace(/\s+/g, ' ').trim(),
    o: (r.o || []).map((x) => String(x || '').replace(/\s+/g, ' ').trim()),
    correct: r.correct || null,
  }));
}

// Is this paper already on the site as a mock? Compares question text, so the
// mock we seeded by hand for the same sheet is recognised instead of duplicated.
async function matchTest(db, examId, list) {
  const tests = await db.all('SELECT id, slug, title FROM tests WHERE exam_id=?', [examId]);
  const want = list.map((c) => norm(c.q)).filter(Boolean);
  if (!want.length) return null;
  const need = Math.max(20, Math.ceil(want.length * 0.6));
  for (const t of tests) {
    const qs = await db.all('SELECT text FROM questions WHERE test_id=?', [t.id]);
    if (qs.length < 20) continue;
    const have = new Set(qs.map((x) => norm(x.text)));
    let hit = 0;
    for (const w of want) if (have.has(w)) hit++;
    if (hit >= need) return t;
  }
  return null;
}

function slugify(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40) || 'paper';
}

async function makeTest(db, examId, list, m) {
  const year = (m.date || '').slice(0, 4);
  const d = prettyDate(m.date);
  const title = 'Bihar STET' + (year ? ' ' + year : '') + ' ' + m.name + (d ? ' (' + d + (m.shift ? ', ' + m.shift : '') + ')' : m.shift ? ' (' + m.shift + ')' : '');
  let slug = 'stet-' + slugify(m.name) + '-' + (m.date || 'undated') + '-' + slugify(m.shift || 'shift');
  const clash = await db.get('SELECT id FROM tests WHERE slug=?', [slug]);
  if (clash) slug = slug + '-' + Math.random().toString(36).slice(2, 6);
  const t = await db.run('INSERT INTO tests(exam_id,slug,title,duration,sec_times,ver) VALUES(?,?,?,?,?,?)', [examId, slug, title.slice(0, 120), 150, null, 'auto']);
  const tid = t.id || t.lastID || (await db.get('SELECT id FROM tests WHERE slug=?', [slug])).id;
  for (const c of list) {
    await db.run('INSERT INTO questions(test_id,section,type,text,options,answer,marks,neg,explanation) VALUES(?,?,?,?,?,?,?,?,?)',
      [tid, m.name, 'MCQ', c.q, JSON.stringify(c.o), JSON.stringify(N(c.correct) - 1), 1, 0, '']);
  }
  return { id: tid, slug, title };
}

async function publish(db, paper, list, m) {
  const e = await db.get("SELECT id FROM exams WHERE slug='bihar-stet'");
  if (!e) return { state: 'held', reason: 'the Bihar STET exam page is missing' };
  const found = await matchTest(db, e.id, list);
  let tid, slug, title;
  if (found) { tid = found.id; slug = found.slug; title = found.title; }
  else {
    const t = await makeTest(db, e.id, list, m);
    tid = t.id; slug = t.slug; title = t.title;
    console.log('papers: new mock', slug, list.length + ' questions');
  }
  await db.run("UPDATE papers SET status='published',reason='',test_id=?,nq=?,questions=?,updated=? WHERE id=?",
    [tid, list.length, JSON.stringify(list), Date.now(), paper.id]);
  return { state: found ? 'known' : 'added', test_id: tid, slug, title };
}

// Called after a sheet has been read. Returns {state, test_id?, slug?, label, reasons?}.
// state: 'added' (a new mock was created), 'known' (this paper was already on the
// site), 'held' (kept as pending, not published), 'none' (nothing to do).
async function save(db, rows, subject) {
  const m = meta(subject);
  const list = content(rows);
  const chk = check(list);
  const now = Date.now();
  const ex = await db.get('SELECT * FROM papers WHERE key=?', [m.key]);
  let id;
  if (ex) {
    await db.run('UPDATE papers SET uploads=?,updated=?,subject=?,exam_date=?,shift=? WHERE id=?',
      [N(ex.uploads) + 1, now, subject || '', m.date, m.shift, ex.id]);
    id = ex.id;
    if (ex.status === 'published') {
      const t = ex.test_id ? await db.get('SELECT slug FROM tests WHERE id=?', [ex.test_id]) : null;
      return { state: 'known', test_id: ex.test_id, slug: t ? t.slug : '', label: label(m) };
    }
    // still pending: keep the newer read, it may pass the checks
    await db.run('UPDATE papers SET questions=?,nq=? WHERE id=?', [JSON.stringify(list), list.length, id]);
  } else {
    const t = await db.run('INSERT INTO papers(key,subject,exam_date,shift,nq,questions,status,reason,test_id,uploads,created,updated) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)',
      [m.key, subject || '', m.date, m.shift, list.length, JSON.stringify(list), 'pending', '', null, 1, now, now]);
    id = t.id || t.lastID || (await db.get('SELECT id FROM papers WHERE key=?', [m.key])).id;
  }
  const paper = { id };
  if (!chk.ok) {
    await db.run("UPDATE papers SET status='pending',reason=?,updated=? WHERE id=?", [chk.reasons.join('; ').slice(0, 500), now, id]);
    console.log('papers: held for review', m.key, chk.reasons.join('; '));
    notifyHeld(m, chk.reasons);
    return { state: 'held', label: label(m), reasons: chk.reasons };
  }
  if (!m.date) {
    await db.run("UPDATE papers SET status='pending',reason=?,updated=? WHERE id=?", ['the exam date could not be read from the sheet header', now, id]);
    notifyHeld(m, ['the exam date could not be read from the sheet header']);
    return { state: 'held', label: label(m), reasons: ['the exam date could not be read from the sheet header'] };
  }
  const out = await publish(db, paper, list, m);
  return { ...out, label: label(m) };
}

// The first papers were published with the sheet's 1-4 key written straight into
// questions.answer, but the player and the scorer read answer as the option index
// (0-3), so every such mock marked the next option correct. This realigns a
// published mock with the key stored on its paper. Safe to run on every boot:
// it only touches questions whose text matches a question in the paper.
async function repairKeys(db) {
  let fixed = 0;
  const rows = await db.all("SELECT id,test_id,questions FROM papers WHERE status='published' AND test_id IS NOT NULL");
  for (const p of rows) {
    let list = [];
    try { list = JSON.parse(p.questions || '[]'); } catch (e) { continue; }
    const key = new Map();
    list.forEach((c) => { const k = norm(c.q); if (k && c.correct) key.set(k, N(c.correct) - 1); });
    if (!key.size) continue;
    const qs = await db.all('SELECT id,text,answer FROM questions WHERE test_id=?', [p.test_id]);
    for (const q of qs) {
      const want = key.get(norm(q.text));
      if (want === undefined || want < 0) continue;
      if (N(JSON.parse(q.answer)) === want) continue;
      await db.run('UPDATE questions SET answer=? WHERE id=?', [JSON.stringify(want), q.id]);
      fixed++;
    }
  }
  if (fixed) console.log('papers: realigned ' + fixed + ' answer keys');
  return fixed;
}

// Publish a pending paper from the admin page.
async function publishOne(db, paper) {
  let list = [];
  try { list = JSON.parse(paper.questions || '[]'); } catch (e) {}
  const chk = check(list);
  if (!chk.ok) return { state: 'held', reasons: chk.reasons };
  const m = meta(paper.subject);
  if (paper.exam_date) m.date = paper.exam_date;
  if (paper.shift) m.shift = paper.shift;
  return publish(db, paper, list, m);
}

module.exports = { save, publishOne, repairKeys, meta, check, norm, label, prettyDate };
