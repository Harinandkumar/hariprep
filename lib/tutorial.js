// Loads the Django tutorial content and turns its blocks into HTML.
const fs = require('fs'), path = require('path');
let cache = null;
function data(){
  if (cache) return cache;
  const d = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'tutorial.json'), 'utf8'));
  const flat = [];
  d.sections.forEach(s => s.topics.forEach(t => {
    if (t.blocks && t.blocks.length) flat.push({ slug: t.slug, title: t.title, section: s.title, sectionId: s.id, blocks: t.blocks });
  }));
  d.flat = flat; cache = d; return d;
}
const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
function inline(s){
  return esc(s).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
}
// Terminal blocks show the real Windows prompt in front of each command.
function termLines(text){
  return String(text == null ? '' : text).split('\n').map(l => {
    const m = /^((?:\(venv\) )?[A-Za-z]:\\[^>\n]*> )/.exec(l);
    if (m) return '<span class="tp">' + esc(m[1]) + '</span>' + esc(l.slice(m[1].length));
    return esc(l);
  }).join('\n');
}
function blocks(list){
  return (list || []).map(b => {
    switch (b.t) {
      case 'p': return '<p>' + inline(b.x) + '</p>';
      case 'h2': return '<h2>' + inline(b.x) + '</h2>';
      case 'ul': return '<ul>' + (b.items || []).map(i => '<li>' + inline(i) + '</li>').join('') + '</ul>';
      case 'ol': return '<ol>' + (b.items || []).map(i => '<li>' + inline(i) + '</li>').join('') + '</ol>';
      case 'code': return '<figure class="tut-code"><figcaption>' + esc(b.lang || 'code') + '</figcaption><pre><code>' + esc(b.x) + '</code></pre></figure>';
      case 'out': return '<figure class="tut-out"><figcaption>Output</figcaption><pre>' + esc(b.x) + '</pre></figure>';
      case 'err': return '<figure class="tut-err"><figcaption>Error</figcaption><pre>' + esc(b.x) + '</pre></figure>';
      case 'term': return '<figure class="tut-term"><figcaption>Terminal</figcaption><pre>' + termLines(b.x) + '</pre></figure>';
      case 'note': return '<aside class="tut-note">' + inline(b.x) + '</aside>';
      default: return '';
    }
  }).join('\n');
}
function find(slug){
  const d = data();
  const i = d.flat.findIndex(t => t.slug === slug);
  if (i < 0) return null;
  return { t: d.flat[i], prev: d.flat[i - 1] || null, next: d.flat[i + 1] || null, index: i, data: d };
}
module.exports = { data, blocks, find, esc };
