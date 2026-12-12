// Loads the dated current-affairs pages stored as JSON files in data/current-affairs/.
// One file per day: YYYY-MM-DD.json. Nothing is generated at request time.
const fs = require('fs'), path = require('path');
const DIR = path.join(__dirname, '..', 'data', 'current-affairs');
const cache = new Map();
function days() {
  let f = [];
  try { f = fs.readdirSync(DIR).filter(x => /^\d{4}-\d{2}-\d{2}\.json$/.test(x)); } catch (e) { return []; }
  return f.map(x => x.slice(0, 10)).sort().reverse();
}
function load(date) {
  if (cache.has(date)) return cache.get(date);
  const p = path.join(DIR, date + '.json');
  let d = null;
  try { d = JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { d = null; }
  if (d) cache.set(date, d);
  return d;
}
function latest() { const all = days(); return all.length ? load(all[0]) : null; }
function index() { return days().map(d => { const x = load(d); return { date: d, count: x && x.items ? x.items.length : 0, lead: x && x.items && x.items[0] ? x.items[0] : null }; }); }
module.exports = { days, load, latest, index, DIR };
