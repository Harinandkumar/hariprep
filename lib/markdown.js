// Small, safe Markdown subset for Articles. No dependencies.
//
// Supported: fenced code blocks, ATX headings, images with alt text, links,
// inline code, bold, italic, blockquotes, ordered and unordered lists, rules,
// and paragraphs.
//
// Everything is HTML-escaped before any markup is applied, so a stray tag in the
// source renders as text. Only http(s) and root-relative URLs are allowed in
// links and images; anything else (javascript:, data:, protocol-relative //host)
// is dropped and the link text or alt text is kept instead.

function esc(s){
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function safeUrl(u){
  const t = String(u || '').trim();
  if (/^https?:\/\/[^\s]+$/i.test(t)) return t;
  if (/^\/[A-Za-z0-9\-._~!$&'()*+,;=:@%/?#\[\]]*$/.test(t)) return t;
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
    const u = safeUrl(url);
    if (!u) return alt;
    const cap = alt ? '<figcaption>' + alt + '</figcaption>' : '';
    return '<figure class="art-fig"><img src="' + u + '" alt="' + alt + '" loading="lazy" decoding="async">' + cap + '</figure>';
  });

  // Links: [text](url)
  out = out.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, text, url) => {
    const u = safeUrl(url);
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

function render(src){
  const lines = String(src == null ? '' : src).replace(/\r\n?/g, '\n').split('\n');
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

    // Heading. # is reserved for the article title, so headings start at h2.
    const h = line.match(/^(#{1,6})\s+(.*)$/);
    if (h) {
      const level = Math.min(h[1].length + 1, 4);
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
          isImageLine(t)) break;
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
    .replace(/[#>*_`]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

module.exports = { render, plain, esc };
