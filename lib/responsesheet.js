// Read a Bihar STET response sheet PDF (the "Candidate Response Report" exported
// from the BSEB portal) and turn it into per-question answers plus the question
// and option text, so the review can show the real content.
//
// The PDF is parsed in memory only: nothing is written to disk, the database or
// the logs, and candidate details (name, application no, roll no, centre) are
// never extracted, stored or returned.
//
// Layout of the report, one block per question:
//   Question No. N        <question code>  <question text, English>
//                         <question text, Hindi>
//   Option 1              <option text, English>
//                         <option text, Hindi>
//   ... Option 2..4 ...
//   Selected Answer       Option x
//   Correct Answer        Option y
// The text layer also carries a scattered watermark (BS, 19, 26, 66, 86 and
// fragments of the application number) drawn at a different size from the body
// text, and the answer value can sit a line or two below its label, so the
// reader walks lines, drops non-body-sized tokens and looks ahead for values.
const path = require('path');

let pdfjsPromise = null;
function getPdfjs() {
  if (!pdfjsPromise) pdfjsPromise = import('pdfjs-dist/legacy/build/pdf.mjs');
  return pdfjsPromise;
}

async function extractTokens(buf) {
  const pdfjs = await getPdfjs();
  const base = path.dirname(require.resolve('pdfjs-dist/package.json'));
  const doc = await pdfjs.getDocument({
    data: new Uint8Array(buf),
    useSystemFonts: false,
    isEvalSupported: false,
    disableFontFace: true,
    standardFontDataUrl: path.join(base, 'standard_fonts') + path.sep,
    cMapUrl: path.join(base, 'cmaps') + path.sep,
    cMapPacked: true,
    verbosity: 0,
  }).promise;
  const pages = [];
  try {
    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p);
      const tc = await page.getTextContent();
      const toks = [];
      for (const it of tc.items) {
        const s = (it.str || '').replace(/\u00a0/g, ' ').trim();
        if (!s) continue;
        const tr = it.transform || [];
        toks.push({
          x: Number(tr[4]) || 0,
          y: Number(tr[5]) || 0,
          w: Number(it.width) || 0,
          h: Math.round((Number(it.height) || 0) * 10) / 10,
          str: s,
        });
      }
      toks.sort((a, b) => b.y - a.y || a.x - b.x);
      pages.push(toks);
      page.cleanup();
    }
    return { pages, numPages: doc.numPages };
  } finally {
    try { await doc.destroy(); } catch (e) {}
  }
}

// Group the tokens of one page into lines (same baseline).
function toLines(toks) {
  const lines = [];
  for (const t of toks) {
    const last = lines[lines.length - 1];
    if (last && Math.abs(t.y - last.y) <= 2) last.t.push(t);
    else lines.push({ y: t.y, t: [t] });
  }
  for (const l of lines) l.t.sort((a, b) => a.x - b.x);
  return lines;
}

// The body font is by far the most common size on the page; watermark tokens and
// page headers are drawn at other sizes.
function bodySize(toks) {
  const c = new Map();
  for (const t of toks) {
    if (t.x < 150) continue;
    c.set(t.h, (c.get(t.h) || 0) + 1);
  }
  let best = 0, n = -1;
  for (const [h, k] of c) if (k > n) { n = k; best = h; }
  return best;
}

// Rebuild a line's text from word tokens, using the gap between them to decide
// where a space belongs, so "( A )." does not come out as "( A ) .".
function joinLine(toks) {
  const t = toks.slice().sort((a, b) => a.x - b.x);
  let s = '';
  let prev = null;
  for (const tok of t) {
    if (prev) {
      const gap = tok.x - (prev.x + prev.w);
      if (gap > 1.2 && !/\s$/.test(s) && !/^[,.;:)\]]/.test(tok.str)) s += ' ';
    }
    s += tok.str;
    prev = tok;
  }
  return s.replace(/\s+/g, ' ').trim();
}

const DEV = /[\u0900-\u097F]/;
const OPT = /^Option\s*([1-4])$/i;
const QNUM = /^(?:Question\s*No\.?)?\s*\.?\s*(\d{1,3})$/i;

// The label sits at the left margin, but watermark tokens can share its line and
// sort before it, so look for the label anywhere on the left side of the line.
function labelText(line) {
  for (const t of line.t) {
    if (t.x > 120) continue;
    const s = t.str.toLowerCase();
    if (/^question/.test(s) || /^selected/.test(s) || /^correct/.test(s) || /^option/.test(s)) return s;
  }
  return '';
}

function questionNumber(line) {
  let seenLabel = false;
  for (const t of line.t) {
    if (t.x > 200) continue;
    if (!seenLabel) {
      if (/^question/i.test(t.str)) seenLabel = true;
      continue;
    }
    const m = QNUM.exec(t.str);
    if (m) {
      const n = Number(m[1]);
      if (n >= 1 && n <= 300) return n;
    }
  }
  return 0;
}

// Index (1-4) of an "Option N" label at the left margin.
function optionLabel(line) {
  let seen = false;
  for (const t of line.t) {
    if (t.x > 120) continue;
    if (!seen) { if (/^option/i.test(t.str)) seen = true; continue; }
    if (/^[1-4]$/.test(t.str)) return Number(t.str);
  }
  return 0;
}

// Find "Option N" in a line, ignoring the left-margin option labels.
function optionValue(line) {
  const t = line.t;
  for (let i = 0; i < t.length; i++) {
    if (t[i].x < 120) continue;
    let m = OPT.exec(t[i].str);
    if (m) return Number(m[1]);
    if (/^Option$/i.test(t[i].str)) {
      for (let j = i + 1; j < Math.min(t.length, i + 4); j++) {
        if (/^Option$/i.test(t[j].str)) break;
        if (/^[1-4]$/.test(t[j].str) && t[j].x > t[i].x && t[j].x - t[i].x < 60) return Number(t[j].str);
      }
    }
  }
  return 0;
}

// Watermark tokens are drawn at another size; a few come through at body size,
// so drop the two shapes that are never real content ("BS" and long digit runs
// such as the application number).
function isBody(t, body) {
  if (t.str === 'BS') return false;
  if (/^\d{5,}$/.test(t.str)) return false;
  // other sizes carry the watermark fragments; real text at another size (a
  // symbol inside a formula, say) is kept
  if (Math.abs(t.h - body) > 0.3 && /^(?:BS|S\d?|\d{1,10})$/.test(t.str)) return false;
  return true;
}

function readReport(pages) {
  const found = new Map();
  let cur = null;
  for (const toks of pages) {
    const body = bodySize(toks);
    const lines = toLines(toks);
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const lab = labelText(line);
      // body-sized tokens in the text column only: drops watermark and headers
      const content = line.t.filter((t) => t.x >= 150 && isBody(t, body));
      if (lab.startsWith('question')) {
        const n = questionNumber(line);
        cur = n ? { n, sel: 0, cor: 0, q: [], opt: [[], [], [], []], oi: 0 } : null;
        if (cur) {
          found.set(n, cur);
          if (content.length) cur.q.push(joinLine(content));
        }
        continue;
      }
      if (!cur) continue;
      if (lab.startsWith('option')) {
        cur.oi = optionLabel(line) || cur.oi;
        continue;
      }
      if (lab.startsWith('selected') || lab.startsWith('correct')) {
        const key = lab.startsWith('selected') ? 'sel' : 'cor';
        let v = optionValue(line);
        for (let j = i + 1; !v && j < lines.length && j <= i + 6; j++) {
          const l2 = labelText(lines[j]);
          if (l2.startsWith('question') || l2.startsWith('selected') || l2.startsWith('correct')) break;
          v = optionValue(lines[j]);
        }
        if (v && !cur[key]) cur[key] = v;
        continue;
      }
      if (content.length) {
        const s = joinLine(content);
        if (!s) continue;
        const list = cur.oi >= 1 ? cur.opt[cur.oi - 1] : cur.q;
        if (list.includes(s) || list.some((x) => x.includes(s))) continue;
        list.push(s);
      }
    }
  }
  return found;
}

// Keep the English lines. The Devanagari lines come out of the text layer with
// broken matra ordering, so they are left out rather than shown mangled.
function english(lines) {
  const en = [];
  for (const s of lines) if (!DEV.test(s)) en.push(s);
  return tidy(en.join(' '));
}

// Small spacing fixes for word-token rejoining.
function tidy(s) {
  return s
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.;:!?])/g, '$1')
    .replace(/\(\s+/g, '(')
    .replace(/\s+\)/g, ')')
    .replace(/\s+/g, ' ')
    .trim();
}

// The paper name printed on the sheet (e.g. "Computer Science P2 7 Nov 2026").
// Only this one field is taken from the header: name, application no, roll no
// and centre are never read.
function readSubject(pages) {
  const first = pages[0] || [];
  for (const line of toLines(first)) {
    const hasLabel = line.t.some((t) => t.x < 120 && /^subject/i.test(t.str));
    if (!hasLabel) continue;
    const parts = line.t.filter((t) => t.x > 200).map((t) => t.str);
    const s = parts.join(' ').replace(/\s+/g, ' ').trim().replace(/\bP (\d)\b/g, 'P$1');
    if (s) return s.slice(0, 80);
  }
  return '';
}

async function parse(buf, fallbackKey, opts) {
  const withText = !opts || opts.withText !== false;
  const { pages, numPages } = await extractTokens(buf);
  const total = pages.reduce((a, p) => a + p.length, 0);
  if (!total) {
    return { error: 'no-text', message: 'This PDF has no selectable text, so it looks like a scan or an image. Please download the response sheet PDF from the BSEB portal again and upload that file.' };
  }
  const found = readReport(pages);
  const answers = [...found.values()].filter((q) => q.sel || q.cor);
  if (answers.length < 10) {
    return { error: 'format', message: 'We could not find the answer table in this PDF. It does not look like a BSEB STET response sheet (the "Candidate Response Report" file from the portal).' };
  }

  answers.sort((a, b) => a.n - b.n);
  const rows = [];
  let correct = 0, wrong = 0, unattempted = 0, unknown = 0;
  let keyCmp = 0, keyAgree = 0;
  for (const q of answers) {
    const yours = q.sel || 0;
    const key = q.cor || 0;
    let st;
    if (!yours) { st = 'unattempted'; unattempted++; }
    else if (!key) { st = 'unknown'; unknown++; }
    else if (yours === key) { st = 'correct'; correct++; }
    else { st = 'wrong'; wrong++; }
    if (fallbackKey && fallbackKey[q.n - 1] && key) {
      keyCmp++;
      if (fallbackKey[q.n - 1] === key) keyAgree++;
    }
    const row = { n: q.n, yours: yours || null, correct: key || null, st };
    if (withText) {
      row.q = english(q.q);
      row.o = q.opt.map((o) => english(o));
    }
    rows.push(row);
  }
  const max = answers.length;
  return {
    numPages,
    subject: readSubject(pages),
    max,
    rows,
    correct,
    wrong,
    unattempted,
    unknown,
    percent: max ? Math.round((correct / max) * 1000) / 10 : 0,
    attempted: correct + wrong,
    keyMatch: keyCmp ? { compared: keyCmp, agree: keyAgree } : null,
  };
}

module.exports = { parse, extractTokens, readReport, joinLine, english, tidy };
