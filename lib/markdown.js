// Small, safe Markdown subset for Articles. No dependencies.
//
// Supported: fenced code blocks, ATX headings, pipe tables, images with alt
// text, links, inline code, bold, italic, blockquotes, ordered and unordered
// lists, rules, and paragraphs.
//
// Everything is HTML-escaped before any markup is applied, so a stray tag in the
// source renders as text. Links and images allow only http(s), root-relative
// (/path) and simple relative (img/pic.png) URLs. Anything else, including
// javascript:, data: and protocol-relative //host, is dropped and the link text
// or alt text is kept instead.
//
// Headings are normalised: the highest level used in the body becomes h2, since
// the article title is the page's h1. So a body written with ## sections renders
// them as h2, and one written with # sections also starts at h2.

// Relative asset paths (img/pic.png) are resolved against this base so an
// article renders the same on /articles/<slug> and on the admin preview URL.
let RELBASE = '/articles/';

function resolve(u){
  if (!u) return '';
  if (/^https?:\/\//i.test(u) || u.charAt(0) === '/') return u;
  return RELBASE + u.replace(/^\.\//, '');
}

function esc(s){
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function safeUrl(u){
  const t = String(u || '').trim();
  if (!t) return '';
  if (/^https?:\/\/[^\s]+$/i.test(t)) return t;
  if (/^\/[A-Za-z0-9\-._~!$&'()*+,;=:@%/?#\[\]]*$/.test(t)) return t;
  // Simple relative path: no scheme, no protocol-relative, no traversal.
  if (t.indexOf(':') >= 0) return '';
  if (t.slice(0, 2) === '//' || t.indexOf('..') >= 0) return '';
  if (/^[A-Za-z0-9._~\-/%?#&=+,!$'()*;@\[\]]+$/.test(t)) return t;
  return '';
}

// s is already escaped.
function inline(s){
  let out = s;

  // Pull inline code out first so its contents are not touched by later rules.
  const codes = [];
  out = out.replace(/`([^`]+)`/g, (m, c) => {
    codes.push(c);
    return '\u0000' + (codes.length - 1) + '\u0000';
  });

  // Images: ![alt](url)
  out = out.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (m, alt, url) => {
    const u = resolve(safeUrl(url));
    if (!u) return alt;
    const cap = alt ? '<figcaption>' + alt + '</figcaption>' : '';
    return '<figure class="art-fig"><a class="art-fig-link" href="' + u + '" target="_blank" rel="noopener noreferrer">' +
      '<img src="' + u + '" alt="' + alt + '" loading="lazy" decoding="async"></a>' + cap + '</figure>';
  });

  // Links: [text](url)
  out = out.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, text, url) => {
    const u = resolve(safeUrl(url));
    if (!u) return text;
    const ext = /^https?:\/\//i.test(u) ? ' target="_blank" rel="noopener noreferrer"' : '';
    return '<a href="' + u + '"' + ext + '>' + text + '</a>';
  });

  // Bold, then italic.
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  out = out.replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g, '$1<em>$2</em>');

  // Restore inline code.
  out = out.replace(/\u0000(\d+)\u0000/g, (m, i) => '<code>' + (codes[+i] || '') + '</code>');

  return out;
}

function isImageLine(s){
  return /^!\[[^\]]*\]\([^)\s]+\)$/.test(s.trim());
}

// A pipe table starts with a row containing | and is followed by a separator row.
function isTableStart(lines, i){
  const a = (lines[i] || '').trim(), b = (lines[i + 1] || '').trim();
  if (a.indexOf('|') < 0) return false;
  return /^\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?$/.test(b);
}

function cells(row){
  let s = row.trim();
  if (s.charAt(0) === '|') s = s.slice(1);
  if (s.charAt(s.length - 1) === '|') s = s.slice(0, -1);
  return s.split('|').map(c => c.trim());
}

function renderTable(lines, i){
  const head = cells(lines[i]);
  const align = cells(lines[i + 1]).map(c => {
    const l = c.charAt(0) === ':', r = c.charAt(c.length - 1) === ':';
    return l && r ? 'center' : r ? 'right' : l ? 'left' : '';
  });
  const rows = [];
  let j = i + 2;
  while (j < lines.length && lines[j].trim() && lines[j].trim().indexOf('|') >= 0) {
    rows.push(cells(lines[j]));
    j++;
  }
  const th = head.map((c, k) => {
    const a = align[k] ? ' style="text-align:' + align[k] + '"' : '';
    return '<th' + a + '>' + inline(esc(c)) + '</th>';
  }).join('');
  const body = rows.map(r => '<tr>' + head.map((h, k) => {
    const lab = String(h == null ? '' : h).trim().replace(/\s+/g, ' ');
    return '<td' + (lab ? ' data-label="' + esc(lab).replace(/"/g, '&quot;') + '"' : '') + '>' +
      inline(esc(r[k] == null ? '' : r[k])) + '</td>';
  }).join('') + '</tr>').join('');
  return { html: '<div class="art-table"><table><thead><tr>' + th + '</tr></thead><tbody>' + body + '</tbody></table></div>', next: j };
}

function render(src, opts){
  RELBASE = (opts && opts.base) || '/articles/';
  const lines = String(src == null ? '' : src).replace(/\r\n?/g, '\n').split('\n');

  // Highest heading level used in the body, so headings can start at h2.
  // Only real headings count: lines inside fenced code are skipped, because
  // code comments like "# blog/views.py" are not headings.
  let minH = 9, inFence = false;
  for (const l of lines) {
    if (/^\s*(```|~~~)/.test(l)) { inFence = !inFence; continue; }
    if (inFence) continue;
    const m = l.trim().match(/^(#{1,6})\s+/);
    if (m) minH = Math.min(minH, m[1].length);
  }
  const shift = minH === 9 ? 0 : (2 - minH);

  const out = [];
  let i = 0;

  while (i < lines.length) {
    const raw = lines[i];
    const line = raw.trim();

    if (!line) { i++; continue; }

    // Fenced code block.
    const fence = line.match(/^```([A-Za-z0-9+#._-]*)\s*$/);
    if (fence) {
      const lang = fence[1];
      i++;
      const buf = [];
      while (i < lines.length && !/^```\s*$/.test(lines[i].trim())) {
        buf.push(lines[i]);
        i++;
      }
      i++; // closing fence
      const cls = lang ? ' class="language-' + esc(lang) + '"' : '';
      out.push('<pre class="art-pre"><code' + cls + '>' + esc(buf.join('\n')) + '</code></pre>');
      continue;
    }

    // Pipe table.
    if (isTableStart(lines, i)) {
      const t = renderTable(lines, i);
      out.push(t.html);
      i = t.next;
      continue;
    }

    // Heading.
    const h = line.match(/^(#{1,6})\s+(.*)$/);
    if (h) {
      const level = Math.max(2, Math.min(h[1].length + shift, 6));
      out.push('<h' + level + '>' + inline(esc(h[2].trim())) + '</h' + level + '>');
      i++;
      continue;
    }

    // Horizontal rule.
    if (/^(---+|\*\*\*+)$/.test(line)) { out.push('<hr>'); i++; continue; }

    // Blockquote.
    if (/^>\s?/.test(line)) {
      const buf = [];
      while (i < lines.length && /^>\s?/.test(lines[i].trim())) {
        buf.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      out.push('<blockquote>' + inline(esc(buf.join(' '))) + '</blockquote>');
      continue;
    }

    // Unordered list.
    if (/^[-*+]\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^[-*+]\s+/.test(lines[i].trim())) {
        items.push('<li>' + inline(esc(lines[i].trim().replace(/^[-*+]\s+/, ''))) + '</li>');
        i++;
      }
      out.push('<ul>' + items.join('') + '</ul>');
      continue;
    }

    // Ordered list.
    if (/^\d+[.)]\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^\d+[.)]\s+/.test(lines[i].trim())) {
        items.push('<li>' + inline(esc(lines[i].trim().replace(/^\d+[.)]\s+/, ''))) + '</li>');
        i++;
      }
      out.push('<ol>' + items.join('') + '</ol>');
      continue;
    }

    // A line that is only an image becomes its own figure block.
    if (isImageLine(line)) {
      out.push(inline(esc(line)));
      i++;
      continue;
    }

    // Paragraph: consecutive non-blank lines that do not start a new block.
    const buf = [];
    while (i < lines.length) {
      const t = lines[i].trim();
      if (!t) break;
      if (/^```/.test(t) || /^#{1,6}\s+/.test(t) || /^>\s?/.test(t) ||
          /^[-*+]\s+/.test(t) || /^\d+[.)]\s+/.test(t) || /^(---+|\*\*\*+)$/.test(t) ||
          isImageLine(t) || isTableStart(lines, i)) break;
      buf.push(t);
      i++;
    }
    if (buf.length) out.push('<p>' + inline(esc(buf.join(' '))) + '</p>');
  }

  return out.join('\n');
}

// Plain-text rendering, for meta descriptions and list excerpts.
function plain(src){
  return String(src == null ? '' : src)
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^\s*\|.*$/gm, ' ')
    .replace(/[#>*_`]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

module.exports = { render, plain, esc, safeUrl };
