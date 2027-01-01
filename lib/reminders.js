// Planner reminders that reach a phone while the app is closed.
//
// A reminder is stored in Postgres, but the list of what is due is held in memory: the
// keep-alive ping that wakes Render every few minutes must not wake Neon, because Neon bills
// awake time (see docs/db-budget.md). So the database is read once at boot and then only when
// a student adds or removes a reminder, or when one is actually sent.
const push = require('../push');

let mem = [];            // [{id, user_id, title, due}] — pending, ordered by due
let loaded = false;

const on = () => !!process.env.FCM_SERVICE_ACCOUNT;
const pending = () => mem.length;

async function load(db) {
  if (!on()) { loaded = true; return 0; }
  try {
    const rows = await db.all('SELECT id,user_id,title,due FROM push_reminders WHERE sent IS NULL AND due>? ORDER BY due', [Date.now() - 36e5]);
    mem = rows.map(r => ({ id: r.id, user_id: r.user_id, title: r.title, due: Number(r.due) }));
    loaded = true;
  } catch (e) { console.error('reminders: load failed', e && e.message); }
  return mem.length;
}

// Replace a student's pending reminders with the list their browser just sent.
// Keys are stable per task ("<taskId>:<due date>"), so an unchanged list costs nothing.
async function replace(db, userId, items) {
  if (!on()) return 0;
  const now = Date.now(), horizon = now + 8 * 864e5;
  const keep = [];
  for (const it of items) {
    if (!it) continue;
    const key = String(it.key || '').slice(0, 80);
    const title = String(it.title || '').trim().slice(0, 120);
    const due = Math.round(Number(it.due));
    if (!key || !title) continue;
    if (!(due > now - 6e4) || due > horizon) continue;   // past or too far ahead: not ours to send
    keep.push({ key, title, due });
  }
  await db.run('DELETE FROM push_reminders WHERE user_id=? AND sent IS NULL', [userId]);
  for (const k of keep) {
    await db.run('INSERT INTO push_reminders(user_id,ckey,title,due,created) VALUES(?,?,?,?,?)', [userId, k.key, k.title, k.due, now]);
  }
  await load(db);
  return keep.length;
}

// Send everything that is due. Called every 30 s by the server and by the keep-alive ping.
async function tick(db, now) {
  if (!on()) return 0;
  now = now || Date.now();
  const due = mem.filter(x => x.due <= now);
  if (!due.length) return 0;
  let sent = 0;
  for (const r of due) {
    mem = mem.filter(x => x.id !== r.id);
    try {
      await push(db, r.user_id, 'Study reminder', r.title, '/todo');
      await db.run('UPDATE push_reminders SET sent=? WHERE id=?', [now, r.id]);
      sent++;
    } catch (e) { console.error('reminders: send failed', e && e.message); }
  }
  return sent;
}

module.exports = { on, pending, load, replace, tick, _mem: () => mem, _loaded: () => loaded };
